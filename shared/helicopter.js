import { HALF, waterLevel } from './islandTerrain.js';

const gravity = 9.81;
const degree = Math.PI / 180;
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const unit = (x) => clamp(x, 0, 1);
const approach = (x, target, tau, dt) => x + (target - x) * -Math.expm1(-dt / tau);
const near = [];

// Game tuning. Rotor dimensions match the two existing meshes.
const transport = {
  mass: 4300,
  thrust: 73500,
  radius: 7.2,
  rpm: 310,
  spool: 2.6,
  pitch: 18 * degree,
  cruisePitch: 10 * degree,
  roll: 30 * degree,
  response: 3.65,
  pedal: 0.9,
  drag: [0.008, 0.016, 0.00062],
};
const attack = {
  mass: 3450,
  thrust: 65200,
  radius: 6.4,
  rpm: 355,
  spool: 2.1,
  pitch: 21 * degree,
  cruisePitch: 12 * degree,
  roll: 36 * degree,
  response: 4.6,
  pedal: 1.12,
  drag: [0.007, 0.014, 0.00051],
};
export const flightModel = (type) => (type === 'gunship' ? attack : transport);

// Ease the nose back up as airspeed builds. Keep full aft cyclic for braking.
export function pitchLimit(model, along, command) {
  const t = command > 0 ? unit((along - 12) / 38) : 0;
  return model.pitch + (model.cruisePitch - model.pitch) * t * t * (3 - 2 * t);
}

// Part of the cyclic deflection belongs to the disk rather than the cabin.
const diskTravel = 4 * degree;
export function diskTilt(pitch) {
  return diskTravel * clamp(pitch / (10 * degree), -1, 1);
}

export function pitchInput(model, along, desiredTilt) {
  const limit = pitchLimit(model, along, desiredTilt);
  const body =
    Math.abs(desiredTilt) <= 10 * degree + diskTravel
      ? desiredTilt / 1.4
      : desiredTilt - Math.sign(desiredTilt) * diskTravel;
  return clamp(body / limit, -1, 1);
}

export function longitudinalDrag(model, along) {
  const drag = along < 0 ? 0.004 : model.drag[2];
  return along * (0.018 + drag * Math.abs(along));
}

// Height of the rotor hub in rotor radii. Interpolate the guide's efficiency curve.
const groundCurve = [
  [0.25, 1.25],
  [0.5, 1.15],
  [0.75, 1.07],
  [1, 1.03],
  [1.5, 1.01],
  [2, 1],
];
function groundGain(ratio) {
  for (let i = 1; i < groundCurve.length; i++) {
    const [h, g] = groundCurve[i];
    if (ratio <= h) {
      const [prev, base] = groundCurve[i - 1];
      return base + (g - base) * unit((ratio - prev) / (h - prev));
    }
  }
  return 1;
}

// Manual collective is a lever, not a vertical velocity command. Only
// the autopilot and explicit auto-hover supply a climb target.
function collective(v, input, dt, grounded, available, dragY) {
  if (!input.engine) {
    v.coll = approach(v.coll, 0, 1.5, dt);
    return;
  }
  if (input.climb == null) {
    // Slow the lever near hover power so a short tap can trim the lift.
    const rate = 0.18 + 0.28 * unit((Math.abs(v.coll - 0.55) - 0.1) / 0.18);
    v.coll = unit(v.coll + (input.coll || 0) * dt * rate);
    return;
  }
  const idle = grounded && input.climb <= 0;
  const demand = gravity + clamp((input.climb - v.vy) * 1.65, -7, 6) + dragY;
  const target = idle ? 0 : unit(demand / Math.max(available, gravity * 0.75));
  v.coll = approach(v.coll, target, 0.24, dt);
}

function integrate(v, input, dt, world, groundFor) {
  const model = flightModel(v.type);
  const comp = v.comp ?? { engine: 1, rotor: 1, tail: 1 };
  const powered = input.engine && comp.engine > 0;
  const ground = groundFor(world, v.x, v.z, v.y);
  const agl = Math.max(0, v.y - Math.max(ground, waterLevel(v.x, v.z) ?? ground));
  const grounded = v.y <= ground + 0.03 && v.vy <= 0;
  const horizontal = Math.hypot(v.vx, v.vz);
  const flow = unit((-v.vy - 3) / 12) * (1 - v.coll);
  const rpmTarget = powered ? 1 - 0.045 * unit((v.coll - 0.72) / 0.28) : flow * 0.92;
  v.rotor = approach(
    v.rotor,
    comp.rotor > 0 ? rpmTarget : 0,
    powered ? model.spool : 4.5 - 2 * v.coll,
    dt,
  );
  const rpm2 = v.rotor * v.rotor;
  const sin = Math.sin(v.yaw),
    cos = Math.cos(v.yaw);
  const along = -v.vx * sin - v.vz * cos;
  const side = v.vx * cos - v.vz * sin;
  const hover = v.autoHover && powered && !grounded;
  const cyclic = hover ? pitchInput(model, along, -along * 0.063) : input.pitch || 0;
  const pitch = -cyclic * pitchLimit(model, along, cyclic);
  const roll = hover ? clamp(side * 0.064, -0.46, 0.46) : -(input.roll || 0) * model.roll;
  const authority = rpm2 * unit(comp.rotor * 2) * (v.burning ? 0.18 : 1);
  const response = model.response;
  // Damped angular acceleration, with independent rate state on each axis.
  const steer = (angle, rate, target, gain) => {
    const torque = (grounded ? -angle : (target - angle) * authority) * gain * gain;
    return rate + clamp(torque - 1.75 * gain * rate, -5.2, 5.2) * dt;
  };
  v.pitchRate = steer(v.pitch, v.pitchRate || 0, pitch, response);
  v.rollRate = steer(v.roll, v.rollRate || 0, roll, response * 1.14);
  if (v.burning && !grounded) {
    v.rollRate += Math.cos((v.burnSeed || 1) * 4.1) * dt * 2;
    v.pitchRate += Math.sin((v.burnSeed || 1) * 7.3) * dt * 2;
  }
  v.pitch = clamp(v.pitch + v.pitchRate * dt, -1.32, 1.32);
  v.roll = clamp(v.roll + v.rollRate * dt, -1.42, 1.42);
  const bankTurn = input.assist
    ? (gravity * Math.tan(clamp(v.roll, -1, 1)) * unit(along / 14)) / Math.max(14, along)
    : 0;
  const tail = unit(comp.tail * 2);
  const torque = powered ? rpm2 * v.coll * 1.8 : 0;
  const yawTarget = grounded
    ? 0
    : ((input.yaw || 0) * model.pedal + bankTurn) * authority * tail +
      torque * (1 - tail) +
      (v.burning ? 1.35 : 0);
  v.yawRate = approach(v.yawRate || 0, yawTarget, 0.32, dt);
  v.yaw += v.yawRate * dt;

  let passengers = v.passengers ?? 0;
  if (v.seats) for (let i = 1; i < v.seats.length; i++) if (v.seats[i]) passengers++;
  const mass = model.mass + passengers * 90;
  const groundEffect = groundGain((agl + 3.35) / model.radius);
  const translation = 1 + 0.025 * unit((horizontal - 5) / 8);
  const vortex =
    unit((-v.vy - 5) / 6) * unit(1 - horizontal / 9) * unit(agl / 12) * unit(v.coll * 2);
  const flare = unit((along * Math.sin(v.pitch)) / 18) * unit(along / 25);
  const thrust =
    (model.thrust / mass) *
    rpm2 *
    groundEffect *
    translation *
    (1 + 0.13 * flare) *
    unit(comp.rotor * 2) *
    (powered ? 0.78 + 0.22 * comp.engine : 1) *
    (v.burning ? 0.3 : 1);
  // Apply disk tilt in local space before the airframe's YXZ rotation.
  const tilt = diskTilt(v.pitch);
  const diskY = Math.cos(tilt) * Math.cos(v.roll);
  const diskZ = Math.sin(tilt);
  const up = Math.cos(v.pitch) * diskY - Math.sin(v.pitch) * diskZ;
  const forward = -Math.sin(v.pitch) * diskY - Math.cos(v.pitch) * diskZ;
  const right = -Math.sin(v.roll) * Math.cos(tilt);
  const [dx, dy] = model.drag;
  const verticalDrag = v.vy * (0.13 + dy * Math.abs(v.vy));
  collective(v, powered ? input : { engine: false }, dt, grounded, thrust * up, verticalDrag);
  const lift = thrust * v.coll * (1 - 0.3 * vortex);
  const ax = right * lift - side * (0.085 + dx * Math.abs(side));
  const az = forward * lift - longitudinalDrag(model, along);
  v.vx += (ax * cos - az * sin) * dt;
  v.vz += (-ax * sin - az * cos) * dt;
  v.vy += (up * lift - gravity - verticalDrag) * dt;
  v.loadFactor = lift / gravity;
  v.x = clamp(v.x + v.vx * dt, -HALF + 10, HALF - 10);
  v.z = clamp(v.z + v.vz * dt, -HALF + 10, HALF - 10);
  v.y += v.vy * dt;
  if (v.y > 900) {
    v.y = 900;
    v.vy = Math.min(v.vy, 0);
  }
  v.v = Math.hypot(v.vx, v.vz);
  let impact = 0;
  const groundHeight = groundFor(world, v.x, v.z, v.y);
  if (v.y <= groundHeight) {
    const sinkSpeed = Math.max(0, -v.vy);
    const tilt = Math.max(Math.abs(v.pitch), Math.abs(v.roll));
    if (sinkSpeed > 5 || v.v > 12 || tilt > 0.6) {
      impact = sinkSpeed + v.v * 0.6 + tilt * 15;
    }
    v.y = groundHeight;
    if (v.vy < 0) {
      v.vy = 0;
    }
    const smoothing = Math.exp(-dt * 6);
    v.vx *= smoothing;
    v.vz *= smoothing;
    v.onGround = true;
  } else {
    v.onGround = false;
  }
  if (world && v.v + Math.abs(v.vy) > 3) {
    world.grid.query(v.x - 4, v.z - 4, v.x + 4, v.z + 4, near);
    for (const farEdge of near) {
      if (farEdge.soft || farEdge.mat === 'edge') {
        continue;
      }
      if (
        v.x > farEdge.min[0] - 3.5 &&
        v.x < farEdge.max[0] + 3.5 &&
        v.z > farEdge.min[2] - 3.5 &&
        v.z < farEdge.max[2] + 3.5 &&
        v.y + 3 > farEdge.min[1] &&
        v.y + 0.5 < farEdge.max[1] &&
        !farEdge.floor
      ) {
        impact = Math.max(impact, (v.v + Math.abs(v.vy)) * 1.5);
        v.vx *= -0.3;
        v.vz *= -0.3;
      }
    }
  }
  return impact;
}

// Bound the step for identical controls at render and server tick rates.
export function simulateHelicopter(v, input, dt, world, groundFor) {
  const steps = Math.max(1, Math.ceil(dt * 90));
  let hit = 0;
  for (let i = 0; i < steps; i++) {
    hit = Math.max(hit, integrate(v, input, dt / steps, world, groundFor));
  }
  return hit;
}
