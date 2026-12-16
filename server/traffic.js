const stop = { thr: 0, steer: 0, brake: true };

// Measure bumper clearance along the direction of travel, including sideways trucks.
export function traffic(room, vehicle, types, rayWorld, reverse = false) {
  const def = types[vehicle.type];
  const sign = reverse ? -1 : 1;
  const forwardX = -Math.sin(vehicle.yaw) * sign;
  const forwardZ = -Math.cos(vehicle.yaw) * sign;
  const speed = Math.max(0, sign * vehicle.v);
  const reach = 2 + speed * 0.45 + (speed * speed) / (2 * def.brake);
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
    if (other === vehicle || !other.alive || Math.abs(other.y - vehicle.y) > 4) {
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
  for (const side of [-def.wid / 2, 0, def.wid / 2]) {
    const hit = rayWorld(
      room.mil.world,
      [vehicle.x - forwardZ * side, vehicle.y + 0.9, vehicle.z + forwardX * side],
      [forwardX, 0, forwardZ],
      def.len / 2 + reach,
      {
        noTerrain: true,
        skip: (box) => box.soft || box.floor || box.bridge || box.mat === 'edge',
      },
    );
    const gap = hit?.t - def.len / 2;
    if (hit?.box && (!nearest || gap < nearest.gap)) {
      nearest = { gap, side: side * sign, kind: 'wall', other: hit.box };
    }
  }
  return nearest;
}

export function maneuver(room, vehicle, state, now, types, rayWorld, bridgeSteer = null) {
  const def = types[vehicle.type];
  const bridge = bridgeSteer !== null;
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
  if (state.obstacle !== hit?.other) {
    state.obstacle = hit?.other;
    state.waitAt = now;
  }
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
  if (!bridge && state.passUntil > now && hit.gap > 1.3) {
    return { thr: 0.38, steer: state.passSide, brake: false };
  }
  if (vehicle.v > 0.35 || now - state.waitAt < 950) {
    return stop;
  }
  if (bridge && hit.kind === 'opposing' && vehicle.id < hit.other.id) {
    return stop;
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
