// Both modes use the same boarding rules, with their own vehicle definitions and ranks.
export function boardingRules(types, ranks, rankOf, freeSeat, walkTo, takeWheel) {
  function available(room, bot, vehicle, now) {
    if (
      !vehicle?.alive ||
      vehicle.team !== bot.team ||
      vehicle.logiBot ||
      vehicle.flipped ||
      vehicle.comp?.engine <= 0.02 ||
      (bot.bot.skipRide === vehicle.id && now < bot.bot.skipUntil)
    ) {
      return false;
    }
    const def = types[vehicle.type];
    if (
      (def.cargo && room.players.get(vehicle.driver)?.isBot !== false) ||
      vehicle.hp < def.hp * 0.15 ||
      (vehicle.botFly && vehicle.botFly.phase !== 'board')
    ) {
      return false;
    }
    if (
      def.kind === 'heli'
        ? !vehicle.onGround || Math.hypot(vehicle.vx, vehicle.vz) > 2
        : Math.abs(vehicle.v) > 2
    ) {
      return false;
    }
    if (
      !vehicle.driver &&
      (vehicle.stuckUntil > now ||
        vehicle.dropUntil > now ||
        rankOf(bot.xp) < (ranks[vehicle.type] || 0))
    ) {
      return false;
    }
    return !vehicle.seats.some((id) => id && room.players.get(id)?.team !== bot.team);
  }

  function approaching(room, vehicle, except) {
    let count = 0;
    for (const other of room.players.values()) {
      if (
        other !== except &&
        other.isBot &&
        other.alive &&
        !other.downed &&
        !other.veh &&
        other.bot?.targetVehicle === vehicle.id &&
        other.team === vehicle.team
      ) {
        count++;
      }
    }
    return count;
  }

  function findRide(room, bot, now, radius, humanOnly = false, need = 1, preferred = null) {
    if (bot.bot.noCarUntil > now || bot.role === 'logi') {
      return null;
    }
    let best = null;
    let score = Infinity;
    for (const vehicle of preferred ? [preferred] : room.mil.vehicles.values()) {
      const distance = Math.hypot(vehicle.x - bot.pos[0], vehicle.z - bot.pos[2]);
      if (distance > radius || !available(room, bot, vehicle, now)) {
        continue;
      }
      const driver = room.players.get(vehicle.driver);
      const human = driver && !driver.isBot;
      if (humanOnly && !human) {
        continue;
      }
      if (vehicle.driver && freeSeat(vehicle, bot) < 1) {
        continue;
      }
      const depart = vehicle.botDrive?.departAt ?? vehicle.botFly?.departAt;
      if (driver?.isBot && depart && distance > Math.max(10, (depart + 9500 - now) * 0.0045)) {
        continue;
      }
      const incoming = approaching(room, vehicle, bot);
      const remaining = vehicle.seats.filter((id) => !id).length - incoming;
      if (remaining < 1) {
        continue;
      }
      // Fill a waiting transport before starting another one. Prefer room for the squad.
      const cost =
        distance +
        Math.max(0, need - remaining) * 18 -
        (human ? 45 : driver ? 30 : incoming ? 18 : 0);
      if (cost < score) {
        best = vehicle;
        score = cost;
      }
    }
    return best;
  }

  function board(room, bot, now, api, out) {
    const state = bot.bot;
    const vehicle = room.mil.vehicles.get(state.targetVehicle);
    const cancel = () => {
      state.skipRide = state.targetVehicle;
      state.skipUntil = now + 10000;
      state.targetVehicle = null;
      state.approach = null;
      state.orderAt = 0;
      return false;
    };
    if (!available(room, bot, vehicle, now)) {
      return cancel();
    }
    const seat = vehicle.driver ? freeSeat(vehicle, bot) : 0;
    if (seat < 0) {
      return cancel();
    }
    const distance = Math.hypot(vehicle.x - bot.pos[0], vehicle.z - bot.pos[2]);
    if (distance <= types[vehicle.type].len / 2 + 3.4 && Math.abs(vehicle.y - bot.pos[1]) <= 4) {
      if (!api.enter(room, bot, { id: vehicle.id, s: seat })) {
        return cancel();
      }
      state.rideSince = now;
      state.stopT = 0;
      state.stoppedSince = null;
      state.targetVehicle = null;
      state.approach = null;
      state.route = null;
      state.driveDir = 1;
      state.driveDirUntil = 0;
      state.escape = state.lastEscape = null;
      state.unstickUntil = 0;
      state.wallAhead = false;
      state.passSide = 0;
      state.progress = null;
      state.reverseUntil = state.passUntil = 0;
      state.obstacle = state.bridgeBlock = null;
      if (seat === 0) {
        takeWheel(room, bot, vehicle, now);
      }
      if (vehicle.botDrive || vehicle.botFly) {
        state.goal = vehicle.botDrive?.goal ?? vehicle.botFly?.goal ?? state.goal;
      }
      state.hasPath = false;
      state.footPathPending = null;
      return true;
    }
    if (state.approach?.id !== vehicle.id || distance < state.approach.distance - 1) {
      state.approach = { id: vehicle.id, distance, at: now };
    }
    if (now - state.approach.at > 6500) {
      return cancel();
    }
    walkTo(room, bot, now, vehicle.x, vehicle.z, out, true);
    out.sprint = distance > 10 && bot.ms.st > 0.2;
    return true;
  }
  return { findRide, board, approaching };
}
