import { flightModel, longitudinalDrag, pitchInput } from '../shared/helicopter.js';
import { heightAt, waterDepth } from '../shared/islandTerrain.js';

const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const surface = (x, z) => heightAt(x, z) + waterDepth(x, z);

// Reserve actual pad coordinates, not the centre of the requisition tent.
export function returnPad(vehicles, vehicle, tent) {
  const fleet = [...vehicles.values()].filter((v) => v !== vehicle && v.alive);
  const available = ([x, z]) =>
    !fleet.some(
      (other) =>
        (Math.hypot(other.x - x, other.z - z) < 13 && other.y < surface(x, z) + 14) ||
        (other.botFly?.phase === 'return' &&
          other.botFly.pad?.[0] === x &&
          other.botFly.pad?.[1] === z),
    );
  const flight = vehicle.botFly;
  if (!flight.pad || !available(flight.pad)) {
    flight.pad = tent.spots
      .filter(available)
      .sort(
        ([x, z], [u, w]) =>
          Math.hypot(x - vehicle.x, z - vehicle.z) - Math.hypot(u - vehicle.x, w - vehicle.z),
      )[0];
  }
  const [x, z, face] = flight.pad ?? tent.spots[0];
  return { x, z, face, land: !!flight.pad, alt: flight.pad ? 70 : 48, speed: 42 };
}

// The autopilot only produces flight controls. It never moves the airframe.
export function flyTo(v, target) {
  const m = flightModel(v.type);
  const dx = target.x - v.x,
    dz = target.z - v.z;
  const dist = Math.hypot(dx, dz);
  const speed = Math.hypot(v.vx, v.vz);
  const sx = dx / Math.max(dist, 0.01),
    sz = dz / Math.max(dist, 0.01);
  const ground = surface(v.x, v.z);
  const height = v.y - ground;
  const final = target.land && dist < 32;
  const touchdown = final && dist < 3.5 && speed < 1.6;
  let ahead = ground;
  if (!final) {
    for (const seconds of [1, 2, 3, 4, 5, 6]) {
      const look = Math.min(dist, Math.max(15, speed) * seconds);
      ahead = Math.max(
        ahead,
        surface(v.x + sx * look, v.z + sz * look),
        surface(v.x + v.vx * seconds, v.z + v.vz * seconds),
      );
    }
  }
  const clearance = target.land ? clamp(dist * 0.32, 21, target.alt) : target.alt;
  const goalY = touchdown ? ground - 1 : ahead + clearance;
  const climb = clamp(
    (goalY - v.y) * 0.62,
    touchdown && height < 6 ? -1.4 : speed < 12 ? -3.6 : -7,
    9,
  );
  // Brake early enough to shed momentum, then translate sideways onto the pad.
  const cruise = Math.min(target.speed, Math.sqrt(4.8 * dist), dist * 0.33);
  const wanted = cruise * clamp((height - 5) / 13, 0, 1) * clamp((v.y - ahead + 10) / 20, 0.15, 1);
  const sin = Math.sin(v.yaw),
    cos = Math.cos(v.yaw);
  const forward = -v.vx * sin - v.vz * cos;
  const side = v.vx * cos - v.vz * sin;
  const gain = final ? 0.82 : 0.64;
  const af = ((-sx * sin - sz * cos) * wanted - forward) * gain + longitudinalDrag(m, forward);
  const ar =
    ((sx * cos - sz * sin) * wanted - side) * gain + side * (0.085 + m.drag[0] * Math.abs(side));
  const heading = final || dist < 2 ? (target.face ?? v.yaw) : Math.atan2(-dx, -dz);
  const error = heading - v.yaw;
  return {
    engine: true,
    climb,
    dist,
    yaw: clamp(Math.atan2(Math.sin(error), Math.cos(error)) * 1.55, -1, 1),
    pitch: pitchInput(m, forward, Math.atan2(af, 9.81)),
    roll: clamp(Math.atan2(ar, Math.hypot(9.81, clamp(af, -8, 8))) / m.roll, -0.72, 0.72),
  };
}
