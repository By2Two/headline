import { flightModel } from '../../shared/helicopter.js';
import { surfaceAt, waterLevel, SURF } from '../../shared/islandTerrain.js';

// Use the existing sprite pool and budget. Emit in world space so the
// helicopter can fly away from its own wake.
export function rotorWash(game, vehicle, state, distance, dt) {
  const quality = game.gfx?.particles ?? 1;
  if (distance > 240 || state.rotor < 0.32) return;
  const model = flightModel(state.type);
  const ground = game.groundFn(state.x, state.z, state.y);
  const surface = Math.max(ground, waterLevel(state.x, state.z) ?? ground);
  const height = Math.max(0, state.y - surface);
  const proximity = Math.max(0, 1 - height / (model.radius * 3));
  const force = proximity * state.rotor ** 2 * (0.25 + 0.95 * (state.coll ?? 0));
  if (force < 0.04) return;
  // Short overlapping gusts fade naturally if the helicopter leaves.
  const listenerDistance = Math.hypot(distance, game.camera.position.y - surface);
  if (listenerDistance < 38) {
    vehicle.gustIn = (vehicle.gustIn ?? 0) - dt;
    if (vehicle.gustIn <= 0) {
      vehicle.gustIn = 0.14 + Math.random() * 0.07;
      game.audio._noise({
        type: 'bandpass',
        freq: 320 + force * 370,
        q: 0.55,
        attack: 0.12,
        dur: 0.6,
        gain: 0.19 * force * (1 - listenerDistance / 38),
      });
    }
  }
  if (!quality) return;
  vehicle.wash =
    (vehicle.wash ?? 0) + Math.min(dt, 0.08) * 65 * force * quality * (1 - distance / 280);
  while (vehicle.wash >= 1) {
    vehicle.wash--;
    if (game.puffs.length >= 120 * quality) continue;
    const angle = Math.random() * Math.PI * 2;
    const dx = Math.cos(angle),
      dz = Math.sin(angle);
    const radius = model.radius * (0.45 + Math.random() * 0.55) + height * 0.18;
    const x = state.x + dx * radius;
    const z = state.z + dz * radius;
    const floor = game.groundFn(x, z, state.y);
    const level = waterLevel(x, z);
    const wet = level != null && level > floor;
    const y = wet ? level : floor;
    if (Math.abs(y - surface) > 3) continue;
    const kind = surfaceAt(x, z);
    const hard = kind === SURF.concrete || kind === SURF.asphalt || kind === SURF.rock;
    const sand = kind === SURF.sand || kind === SURF.dirt;
    const sp = game.puffSprite('dust');
    const size = 1.2 + Math.random() * 1.6;
    sp.material.color.setHex(wet ? 0xdaf3ff : hard ? 0xadaba6 : sand ? 0xd6bc90 : 0xb0ad80);
    sp.position.set(x, y + 0.2, z);
    sp.material.opacity = 0;
    sp.scale.setScalar(size);
    const speed = (6 + force * 12) * (0.75 + Math.random() * 0.5);
    game.puffs.push({
      sp,
      t: 0,
      s0: size,
      grow: wet ? 1.3 : 2.1,
      life: wet ? 0.78 : 1.18,
      op: (wet ? 0.52 : hard ? 0.15 : sand ? 0.48 : 0.27) * force,
      rise: 0.6 + Math.random() * 1.2,
      driftX: dx * speed,
      driftZ: dz * speed,
    });
  }
}

export function moveWash(puff, dt, age) {
  const pos = puff.sp.position;
  pos.x += puff.driftX * dt * (1 - age);
  pos.z += puff.driftZ * dt * (1 - age);
  puff.sp.material.opacity *= Math.min(1, age * 7);
}
