const stop = { thr: 0, steer: 0, brake: true };

// Measure bumper clearance along the direction of travel, including sideways trucks.
export function traffic(room, vehicle, types, rayWorld, reverse = false, minReach = 0) {
  const def = types[vehicle.type];
  const sign = reverse ? -1 : 1;
  const forwardX = -Math.sin(vehicle.yaw) * sign;
  const forwardZ = -Math.cos(vehicle.yaw) * sign;
  const speed = Math.max(0, sign * vehicle.v);
  const reach = Math.max(minReach, 2 + speed * 0.45 + (speed * speed) / (2 * def.brake));
  let nearest = null;
  function check(positionX, positionZ, width, length, kind, other) {
    const deltaX = positionX - vehicle.x;
    const deltaZ = positionZ - vehicle.z;
    const along = deltaX * forwardX + deltaZ * forwardZ;
    const side = (deltaZ * forwardX - deltaX * forwardZ) * sign;
    const gap = along - length - def.len / 2;
    if (
      along <= 0 ||
      gap > reach ||
      Math.abs(side) > width + def.wid / 2 + 0.2 ||
      (nearest && gap >= nearest.gap)
    ) {
      return;
    }
    nearest = { gap, side, kind, other, width };
  }
  for (const person of room.players.values()) {
    if (person.alive && !person.veh && Math.abs(person.pos[1] - vehicle.y) < 3) {
      check(person.pos[0], person.pos[2], 0.4, 0.4, 'person', person);
    }
  }
  for (const other of room.mil.vehicles.values()) {
    if (other.id === vehicle.id || !other.alive || Math.abs(other.y - vehicle.y) > 4) {
      continue;
    }
    const size = types[other.type];
    if (size.kind === 'heli' && !other.onGround) {
      continue;
    }
    const cos = Math.cos(other.yaw - vehicle.yaw);
    const cosine = Math.abs(cos);
    const sine = Math.abs(Math.sin(other.yaw - vehicle.yaw));
    const kind =
      cos > 0.6 && other.v > 0.5
        ? 'leader'
        : cos < -0.6 && other.seats?.[0]
          ? 'opposing'
          : 'blocked';
    check(
      other.x,
      other.z,
      (cosine * size.wid + sine * size.len) / 2,
      (cosine * size.len + sine * size.wid) / 2,
      kind,
      other,
    );
  }
  // Start at the end collision circle. A wall touching the cab must
  // not also register as an obstacle behind the truck.
  const offset = Math.max(0, (def.len - def.wid) / 2);
  const nose = def.len / 2 - offset;
  for (const side of [-def.wid / 2, 0, def.wid / 2]) {
    const hit = rayWorld(
      room.mil.world,
      [
        vehicle.x + forwardX * offset - forwardZ * side,
        vehicle.y + 0.9,
        vehicle.z + forwardZ * offset + forwardX * side,
      ],
      [forwardX, 0, forwardZ],
      nose + reach,
      {
        noTerrain: true,
        skip: (box) =>
          box.soft || (box.floor && !box.stair) || box.bridge || (box.tree && def.tracks),
      },
    );
    const gap = hit?.t - nose;
    if (hit?.box && (!nearest || gap < nearest.gap)) {
      nearest = { gap, side: side * sign, kind: 'wall', other: hit.box };
    }
  }
  return nearest;
}

// Plan from the bumper, not a fixed reverse timer. Long vehicles need room
// for the outside front corner to sweep past the wall on the forward turn.
function startEscape(vehicle, state, def, hit, now) {
  const radius = def.tracks ? def.len / 2 : def.wheelbase / Math.tan(def.steer);
  const previous = state.lastEscape;
  const retry =
    previous &&
    now - previous.at < 24000 &&
    Math.hypot(previous.x - vehicle.x, previous.z - vehicle.z) < radius * 2 + def.len;
  state.escape = {
    x: vehicle.x,
    z: vehicle.z,
    yaw: vehicle.yaw,
    radius,
    distance: Math.max(3, radius + def.wid / 2 + (retry ? 2 : 0) - Math.max(0, hit?.gap ?? 0)),
    preferred: retry ? -previous.side : hit?.side > 0 ? -1 : 1,
    retry,
    phase: 'reverse',
    progress: 0,
    movedAt: now,
  };
  state.reverseUntil = state.passUntil = 0;
  state.passSide = 0;
  state.driveDir = 1;
}

function chooseExit(room, vehicle, plan, types, rayWorld) {
  // Compare both forward arcs from the expected turning point.
  const score = (side) => {
    let value = side === plan.preferred ? (plan.retry ? 8 : 0.5) : 0;
    const probe = { ...vehicle, v: 0 };
    for (const fraction of [0.25, 0.5, 0.75, 1]) {
      const turn = (fraction * Math.PI) / 2;
      const forward = plan.radius * Math.sin(turn);
      const lateral = side * plan.radius * (1 - Math.cos(turn));
      probe.x = vehicle.x - Math.sin(vehicle.yaw) * forward + Math.cos(vehicle.yaw) * lateral;
      probe.z = vehicle.z - Math.cos(vehicle.yaw) * forward - Math.sin(vehicle.yaw) * lateral;
      probe.yaw = vehicle.yaw - side * turn;
      const hit = traffic(room, probe, types, rayWorld, false, 6);
      if (hit && hit.gap < 0.6) return value - 12;
      value += Math.min(6, hit?.gap ?? 6);
    }
    return value;
  };
  return score(1) > score(-1) ? 1 : -1;
}

function escapeWall(room, vehicle, state, now, types, rayWorld) {
  const plan = state.escape;
  const def = types[vehicle.type];
  const moved = Math.hypot(vehicle.x - plan.x, vehicle.z - plan.z);
  if (moved > plan.progress + 0.2) {
    plan.progress = moved;
    plan.movedAt = now;
  }
  if (plan.phase === 'reverse') {
    const remaining = plan.distance - moved;
    const rear = traffic(room, vehicle, types, rayWorld, true, remaining);
    if (rear && rear.gap < remaining + 0.65 && !plan.side) {
      const retreat = Math.max(0, rear.gap - 0.65);
      plan.side = chooseExit(
        room,
        {
          ...vehicle,
          x: vehicle.x + Math.sin(vehicle.yaw) * retreat,
          z: vehicle.z + Math.cos(vehicle.yaw) * retreat,
        },
        plan,
        types,
        rayWorld,
      );
    }
    if (
      (rear?.kind === 'person' || rear?.kind === 'leader') &&
      rear.gap < 2 + vehicle.v ** 2 / (2 * def.brake)
    ) {
      plan.movedAt = now;
      return stop;
    }
    const roomLeft = Math.min(remaining, (rear?.gap ?? Infinity) - 0.65);
    const braking = vehicle.v ** 2 / (2 * def.brake) + 0.25;
    if (roomLeft > braking && now - plan.movedAt < 2200) {
      if (vehicle.v > 0.25) return stop;
      // Straighten the wheels before pulling away from the contact point.
      // Use the same low gear as a human driver for torque on slopes.
      // In a tight yard use the second half of the reverse stroke to
      // turn the nose, keeping the same exit side on the forward stroke.
      const pivot = plan.side && moved > 1.25 && Math.abs(vehicle.yaw - plan.yaw) < 0.65;
      return {
        gear: -1,
        thr: vehicle.v > -3.2 ? 1 : 0,
        steer: pivot ? -plan.side * 0.8 : 0,
        brake: vehicle.v < -3.8,
        boost: true,
      };
    }
    plan.phase = 'stop';
  }
  if (plan.phase === 'stop') {
    if (Math.abs(vehicle.v) > 0.25) return stop;
    plan.side ??= chooseExit(room, vehicle, plan, types, rayWorld);
    state.lastEscape = { x: plan.x, z: plan.z, side: plan.side, at: now };
    plan.phase = 'turn';
    plan.progress = 0;
    plan.x = vehicle.x;
    plan.z = vehicle.z;
    plan.movedAt = now;
  }
  const angle = (plan.yaw - vehicle.yaw) * plan.side;
  const front = traffic(room, vehicle, types, rayWorld);
  if (front?.kind === 'person' || front?.kind === 'leader') {
    plan.movedAt = now;
    return stop;
  }
  const blocked = front && front.gap < 0.55 + vehicle.v ** 2 / (2 * def.brake);
  if (blocked || angle >= 1.5 || now - plan.movedAt > 2400) {
    state.escape = null;
    state.route = null;
    state.obstacle = null;
    state.wallAhead = false;
    state.driveDirUntil = now + 1500;
    return stop;
  }
  return { thr: vehicle.v < 3.5 ? 0.65 : 0, steer: plan.side, brake: vehicle.v > 4.2 };
}

export function maneuver(room, vehicle, state, now, types, rayWorld, bridgeSteer = null) {
  const def = types[vehicle.type];
  const bridge = bridgeSteer !== null;
  if (bridge) state.escape = null;
  // A low obstacle can stop the wheels below the height of the rays.
  if (!bridge && !state.escape && state.unstickUntil > now) {
    startEscape(vehicle, state, def, null, now);
  }
  state.unstickUntil = 0;
  if (state.escape) return escapeWall(room, vehicle, state, now, types, rayWorld);
  const back = () => {
    if (traffic(room, vehicle, types, rayWorld, true)) {
      return stop;
    }
    return {
      thr: vehicle.v < -3 ? 0 : -0.85,
      steer: bridge ? bridgeSteer : -(state.passSide || 0) * 0.65,
      brake: false,
    };
  };
  if (state.reverseUntil > now) {
    return back();
  }
  const hit = traffic(room, vehicle, types, rayWorld);
  if (state.obstacle !== hit?.other && !(state.wallAhead && hit?.kind === 'wall')) {
    state.obstacle = hit?.other;
    state.waitAt = now;
  }
  state.wallAhead = hit?.kind === 'wall';
  if (!hit) {
    if (!bridge && state.passUntil > now && state.passSide) {
      return { thr: 0.5, steer: state.passSide * 0.65, brake: false };
    }
    return null;
  }
  if (hit.kind === 'leader' && hit.gap > 1.5 && vehicle.v <= hit.other.v + 0.5) {
    return null;
  }
  if (hit.kind === 'person' || hit.kind === 'leader') {
    return stop;
  }
  if (!bridge && hit.kind !== 'wall' && state.passUntil > now && hit.gap > 1.3) {
    return { thr: 0.38, steer: state.passSide, brake: false };
  }
  if (vehicle.v > 0.35 || now - state.waitAt < 950) {
    return stop;
  }
  if (bridge && hit.kind === 'opposing' && vehicle.id < hit.other.id) {
    return stop;
  }
  if (!bridge && hit.kind === 'wall') {
    startEscape(vehicle, state, def, hit, now);
    return escapeWall(room, vehicle, state, now, types, rayWorld);
  }
  state.passSide = hit.side > 0.15 ? -1 : 1;
  if (bridge && hit.kind !== 'wall') {
    state.bridgeBlock = hit.other.id;
  }
  const duration = bridge ? (def.len > 6 ? 5100 : 3900) : def.len > 6 ? 3100 : 2150;
  state.reverseUntil = now + duration;
  state.passUntil = bridge ? 0 : state.reverseUntil + 2400;
  state.waitAt = state.reverseUntil;
  state.route = null;
  state.driveDir = 1;
  state.driveDirUntil = state.passUntil;
  return back();
}

// Keep the chosen lane until the entire truck has passed the obstruction.
export function bridgeLane(room, state, vehicle, types, bridge, dirX, dirZ, now) {
  const half = types[vehicle.type].wid / 2;
  const limit = Math.max(0, bridge.hw - half - 0.45);
  const normal = Math.min(limit, 1.5);
  const jam = room.mil.vehicles.get(state.bridgeBlock);
  if (!jam?.alive) {
    state.bridgeBlock = null;
    return normal;
  }
  if (state.reverseUntil > now) {
    return normal;
  }
  const ahead = (jam.x - vehicle.x) * dirX + (jam.z - vehicle.z) * dirZ;
  const size = types[jam.type];
  const gap = (size.len + types[vehicle.type].len) / 2;
  const offset = (jam.z - bridge.pts[0][1]) * dirX - (jam.x - bridge.pts[0][0]) * dirZ;
  if (ahead < -gap - 2 || Math.abs(offset) > bridge.hw + size.wid) {
    state.bridgeBlock = null;
    return normal;
  }
  const width =
    half +
    0.55 +
    (Math.abs(Math.cos(jam.yaw - vehicle.yaw)) * size.wid +
      Math.abs(Math.sin(jam.yaw - vehicle.yaw)) * size.len) /
      2;
  if (offset + width <= normal || offset - width >= normal) {
    return normal;
  }
  if (offset + width <= limit) {
    return offset + width;
  }
  if (offset - width >= -limit) {
    return offset - width;
  }
  return null;
}
