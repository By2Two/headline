import { raycastWorld } from './raycast.js';

export const NADE = {
  dt: 1 / 60,
  gravity: 16,
  throwSpeed: 17,
  lobSpeed: 8,
  radius: 0.07,
  bounce: 0.42,
  friction: 0.72,
  heFuseMs: 1600,
  heRadius: 9,
  heDmg: 98,
  // Inside this distance of any part of the body the blast kills outright, armour or not.
  heLethal: 2.4,
  heKill: 250,
  smokeMaxMs: 2500,
  smokeMs: 18000,
  smokeRadius: 4.2,
};

export function nadeStart(origin, direction, lob = false, solids = []) {
  const speed = lob ? NADE.lobSpeed : NADE.throwSpeed;
  const start = [origin[0], origin[1] - 0.1, origin[2]];
  const hit = sweep(start, direction, 0.4, solids);
  const reach = hit ? Math.max(0, hit.t - 0.001) : 0.4;
  return {
    x: origin[0] + direction[0] * reach,
    y: origin[1] + direction[1] * reach - 0.1,
    z: origin[2] + direction[2] * reach,
    vx: direction[0] * speed,
    vy: direction[1] * speed + 2.2,
    vz: direction[2] * speed,
    rest: false,
  };
}

// Sweep the game object's center against padded level geometry. The map
// replaces its solids array when a door breaks, invalidating this cache.
const paddedMaps = new WeakMap();
function sweep(point, direction, distance, solids) {
  let padded = paddedMaps.get(solids);
  if (!padded) {
    padded = solids.map((box) => ({
      min: box.min.map((value) => value - NADE.radius),
      max: box.max.map((value) => value + NADE.radius),
    }));
    paddedMaps.set(solids, padded);
  }
  const hit = raycastWorld(point, direction, distance, padded);
  if (direction[1] < -1e-6) {
    const floor = Math.max(0, point[1] - NADE.radius) / -direction[1];
    if (floor <= (hit?.t ?? distance)) {
      return { t: floor, normal: [0, 1, 0] };
    }
  }
  return hit;
}

export function stepNade(grenade, solids) {
  if (grenade.rest) {
    return false;
  }
  let remaining = NADE.dt;
  grenade.vy -= NADE.gravity * remaining;
  let bounced = false;
  for (let pass = 0; pass < 4 && remaining > 1e-6; pass++) {
    const speed = Math.hypot(grenade.vx, grenade.vy, grenade.vz);
    if (speed < 1e-6) {
      break;
    }
    const direction = [grenade.vx / speed, grenade.vy / speed, grenade.vz / speed];
    const hit = sweep([grenade.x, grenade.y, grenade.z], direction, speed * remaining, solids);
    const travel = hit ? hit.t / speed : remaining;
    grenade.x += grenade.vx * travel;
    grenade.y += grenade.vy * travel;
    grenade.z += grenade.vz * travel;
    if (!hit) {
      break;
    }
    remaining -= travel;
    const [normalX, normalY, normalZ] = hit.normal;
    const impact = -(grenade.vx * normalX + grenade.vy * normalY + grenade.vz * normalZ);
    if (impact <= 0) {
      grenade.rest = true;
      break;
    }
    grenade.x += normalX * 0.0005;
    grenade.y += normalY * 0.0005;
    grenade.z += normalZ * 0.0005;
    const rolling = normalY > 0.7 && impact < 1.25;
    const friction = rolling ? 0.944 : NADE.friction;
    const impulse = impact * (friction + (rolling ? 0 : NADE.bounce));
    grenade.vx = grenade.vx * friction + normalX * impulse;
    grenade.vy = grenade.vy * friction + normalY * impulse;
    grenade.vz = grenade.vz * friction + normalZ * impulse;
    bounced ||= impact > 2;
    if (rolling && Math.hypot(grenade.vx, grenade.vz) < 0.32) {
      grenade.rest = true;
      break;
    }
  }
  if (grenade.rest) {
    grenade.vx = grenade.vy = grenade.vz = 0;
  }
  return bounced;
}
