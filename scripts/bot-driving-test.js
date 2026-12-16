import assert from 'node:assert/strict';
for (const mode of ['milsim', 'warfare']) {
  const { MAPDATA, createWorld } = await import('../shared/' + mode + '/world.js');
  const { createVehicle, stepCar } = await import('../shared/' + mode + '/vehicle.js');
  const { drive } = await import('../server/' + mode + '/botdrive.js');
  const world = createWorld();
  const bridge = MAPDATA.bridges[0];
  const first = bridge.pts[0];
  const last = bridge.pts.at(-1);
  const yaw = Math.atan2(first[0] - last[0], first[1] - last[1]);
  const dirX = -Math.sin(yaw);
  const dirZ = -Math.cos(yaw);
  const startX = (first[0] + last[0]) / 2 - dirZ * 1.5;
  const startZ = (first[1] + last[1]) / 2 + dirX * 1.5;
  const make = (number, offset) => ({
    ...createVehicle(number, 'truck', 1, startX + dirX * offset, startZ + dirZ * offset, yaw),
    y: bridge.deck,
    engine: 2,
  });
  const truck = make(1, 0);
  const parked = make(2, 8);
  const vehicles = new Map([[1, truck]]);
  const room = { mil: { vehicles, world }, players: new Map() };
  const bot = { bot: {} };
  const tick = (now) => {
    drive(room, bot, truck, last, now);
    return truck.botInput;
  };
  assert.ok(tick(100).thr > 0);
  vehicles.set(2, parked);
  assert.ok(tick(200).brake);
  vehicles.set(3, make(3, -8));
  assert.ok(tick(1300).brake);
  vehicles.delete(3);
  assert.ok(tick(1400).thr < 0);
  let minimum = 0;
  for (let frame = 0; frame < 1200; frame++) {
    const input = tick(1500 + (frame * 1000) / 60);
    stepCar(truck, input, 1 / 60, world, [truck, parked]);
    const progress = (truck.x - startX) * dirX + (truck.z - startZ) * dirZ;
    minimum = Math.min(minimum, progress);
    assert.ok(
      Math.abs((truck.z - startZ) * dirX - (truck.x - startX) * dirZ + 1.5) < bridge.hw - 1.25,
    );
    if (progress > 31) {
      break;
    }
  }
  assert.ok(Math.abs((truck.z - startZ) * dirX - (truck.x - startX) * dirZ) < 1);
  assert.ok(minimum < -3);
  assert.ok((truck.x - startX) * dirX + (truck.z - startZ) * dirZ > 16);
  assert.equal(parked.x, make(2, 8).x);
  assert.equal(parked.z, make(2, 8).z);

  // A truck across the whole deck leaves no passing lane.
  Object.assign(truck, make(1, 0));
  Object.assign(parked, make(2, 6), { yaw: yaw + Math.PI / 2 });
  bot.bot = {};
  assert.ok(tick(30000).brake);
  assert.ok(tick(31200).thr < 0);
  assert.ok(tick(37000).thr < 0);
  const entrance = Math.hypot(startX - first[0], startZ - first[1]);
  Object.assign(truck, make(1, 4 - entrance));
  assert.ok(tick(39000).brake);
  vehicles.delete(2);
  assert.ok(tick(40000).thr > 0);
}
