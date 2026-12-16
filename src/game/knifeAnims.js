import { inspectKatana } from './katanaFx.js';

// First-person melee animation. Every blade has four parts: `hold` (how it sits in the hand and
// breathes), `swing` (light attack, alternating sides), `stab` (heavy attack) and `inspect` (F).
// Each receives the viewmodel root already at its rest pose and adds its motion on top.

const TAU = Math.PI * 2;
const ease = (value) => value * value * (3 - 2 * value);
const seg = (progress, start, end) =>
  ease(Math.min(1, Math.max(0, (progress - start) / (end - start))));
const env = (progress) => Math.sin(progress * Math.PI);
const inOut = (progress) => seg(progress, 0, 0.16) * (1 - seg(progress, 0.84, 1));
const hop = (progress, start, end) =>
  progress > start && progress < end ? Math.sin(((progress - start) / (end - start)) * Math.PI) : 0;

// A cut has three beats: a short wind-up the other way, a fast strike, a slower recovery.
export const slash = (t) =>
  -0.26 * seg(t, 0, 0.18) +
  1.26 * seg(t, 0.18, 0.43) -
  1.06 * seg(t, 0.46, 0.89) +
  0.06 * seg(t, 0.89, 1);

export const thrust = (t) =>
  -0.28 * seg(t, 0, 0.24) +
  1.28 * seg(t, 0.24, 0.46) -
  1.035 * seg(t, 0.53, 0.92) +
  0.035 * seg(t, 0.92, 1);

// The hand is never perfectly still.
const breathe = (pose, time, amount = 1) => {
  pose.position.y += Math.sin(time * 1.7) * 0.003 * amount;
  pose.rotation.z += Math.sin(time * 1.1) * 0.012 * amount;
  pose.rotation.x += Math.sin(time * 0.9 + 1) * 0.008 * amount;
};

// Sideways cut across the screen. `direction` flips each swing so cuts alternate.
const makeSlash =
  ({ across, forward, yaw, roll, pitch, dip = 0.03 }) =>
  (pose, progress, direction) => {
    const stage = slash(progress);
    const strike = Math.max(0, stage);
    pose.position.x -= stage * across * direction;
    pose.position.z -= strike * forward;
    const arc = hop(progress, 0.13, 0.72);
    pose.position.y += dip * (hop(progress, 0, 0.31) - arc);
    pose.position.z -= arc * 0.05;
    pose.rotation.x += 0.14 * hop(progress, 0.52, 0.98);
    pose.rotation.y += stage * yaw * direction;
    pose.rotation.z += stage * roll * direction;
    pose.rotation.x -= strike * pitch;
  };

// Straight thrust, optionally twisting the blade on the way in.
const makeStab =
  ({ reach, drop = 0, twist = 0, pitch = 0.3, yaw = 0.2 }) =>
  (pose, progress) => {
    const stage = thrust(progress);
    const strike = Math.max(0, stage);
    pose.position.z -= stage * reach;
    pose.position.y -= stage * drop;
    pose.position.x -= strike * 0.05;
    pose.rotation.x -= stage * pitch;
    pose.rotation.y += stage * yaw;
    pose.rotation.z += strike * twist - 0.16 * hop(progress, 0.54, 0.95);
    pose.position.y += 0.026 * hop(progress, 0.1, 0.46);
  };

// Overhead chop: raise, bring down hard, recover.
const makeChop =
  ({ raise, fall, lift, drive, lean = 0.2 }) =>
  (pose, progress, direction = 1) => {
    const lifted = seg(progress, 0, 0.32);
    const down = seg(progress, 0.32, 0.5);
    const back = seg(progress, 0.62, 1);
    pose.rotation.x += raise * lifted - fall * down + (fall - raise) * back;
    pose.position.y += lift * lifted - (lift + 0.08) * down + 0.08 * back;
    pose.position.z -= drive * down * (1 - back);
    const side = typeof direction === 'number' ? direction : 1;
    pose.rotation.z += lean * side * (down - back);
    pose.position.x -= side * 0.054 * (lifted - back);
    pose.rotation.y += side * 0.23 * hop(progress, 0.22, 0.92);
    pose.rotation.x += 0.07 * hop(progress, 0.52, 0.73);
  };

// Bring the blade up in front of the face for a look.
const present = (pose, progress, side = 0.12) => {
  const eased = inOut(progress);
  pose.position.x -= side * eased;
  pose.position.y += 0.05 * eased;
  pose.position.z += 0.047 * eased;
  pose.rotation.y += 0.22 * hop(progress, 0, 0.31) - 0.14 * hop(progress, 0.73, 1);
  pose.position.y -= 0.011 * hop(progress, 0.72, 1);
  pose.rotation.x += 0.2 * eased;
  return eased;
};
// Turn it one way, flip to the other face, come back.
const bothSides = (pose, progress, turn = 1.1) => {
  pose.rotation.y +=
    turn * seg(progress, 0.14, 0.34) -
    turn * 1.9 * seg(progress, 0.46, 0.66) +
    turn * 0.9 * seg(progress, 0.82, 1);
  pose.rotation.z +=
    0.4 * seg(progress, 0.14, 0.34) -
    0.8 * seg(progress, 0.46, 0.66) +
    0.4 * seg(progress, 0.82, 1);
};

export const KNIFE_ANIMS = {
  knife: {
    swingRate: 3.3,
    stabRate: 2.3,
    inspectDur: 2.8,
    hold: (pose, time) => breathe(pose, time),
    swing: makeSlash({ across: 0.13, forward: 0.11, yaw: 0.95, roll: 0.25, pitch: 0.4 }),
    stab: makeStab({ reach: 0.26, pitch: 0.35, yaw: 0.25, twist: 0.35 }),
    inspect(pose, progress) {
      present(pose, progress);
      bothSides(pose, progress);
      // A quick roll through the fingers between the two looks.
      pose.rotation.z += TAU * seg(progress, 0.36, 0.5);
      pose.position.y += 0.02 * hop(progress, 0.36, 0.5);
    },
  },

  karambit: {
    swingRate: 4.2,
    stabRate: 2.6,
    inspectDur: 3.0,
    hold(pose, time) {
      // Claw forward, edge out.
      pose.rotation.z += 0.3;
      pose.rotation.x -= 0.15;
      breathe(pose, time, 1.2);
    },
    swing: makeSlash({ across: 0.1, forward: 0.09, yaw: 0.6, roll: 1.4, pitch: 0.3, dip: 0.04 }),
    // The heavy attack hooks and rips downward.
    stab: makeStab({ reach: 0.18, drop: 0.06, pitch: 0.95, yaw: 0.1, twist: 0.7 }),
    inspect(pose, progress) {
      present(pose, progress, 0.1);
      // Spin on the finger ring, twice out and once back.
      pose.rotation.z += TAU * 2 * seg(progress, 0.16, 0.52) - TAU * seg(progress, 0.6, 0.82);
      pose.rotation.y += 0.5 * env(seg(progress, 0.1, 0.9));
      pose.position.y += 0.015 * (hop(progress, 0.16, 0.52) + hop(progress, 0.6, 0.82));
    },
  },

  butterfly: {
    swingRate: 4.2,
    stabRate: 2.6,
    inspectDur: 4.4,
    hold(pose, time, spin) {
      breathe(pose, time);
      if (spin) {
        spin.rotation.z += Math.sin(time * 2.1) * 0.035;
      }
    },
    swing(pose, progress, direction, spin) {
      const stage = slash(progress);
      const strike = Math.max(0, stage);
      pose.position.x -= stage * 0.1 * direction;
      pose.position.z -= strike * 0.08;
      pose.rotation.y += stage * 0.5 * direction;
      // The wrist snaps the blade around as it cuts.
      spin.rotation.z += stage * 0.9 * direction;
      spin.rotation.x -= strike * 0.3;
    },
    stab(pose, progress, spin) {
      const stage = thrust(progress);
      pose.position.z -= stage * 0.22;
      pose.position.y += stage * 0.02;
      pose.rotation.y += stage * 0.15;
      spin.rotation.x -= stage * 0.4;
      spin.rotation.z += Math.max(0, stage) * 0.5;
    },
    inspect(pose, progress, viewmodel, spin) {
      present(pose, progress, 0.08);
      // Fan it open, close, open again, then an aerial and a horizontal spin.
      spin.rotation.x +=
        TAU * seg(progress, 0.1, 0.28) +
        TAU * seg(progress, 0.3, 0.48) -
        TAU * seg(progress, 0.82, 0.96);
      spin.rotation.y += TAU * seg(progress, 0.5, 0.66);
      spin.position.z -= 0.044 * hop(progress, 0.46, 0.83);
      pose.rotation.z -= 0.29 * hop(progress, 0.49, 0.72);
      spin.rotation.z += TAU * seg(progress, 0.66, 0.82);
      spin.position.y +=
        0.035 *
        (hop(progress, 0.1, 0.28) +
          hop(progress, 0.3, 0.48) +
          hop(progress, 0.5, 0.66) +
          hop(progress, 0.66, 0.82));
    },
  },

  bayonet: {
    swingRate: 3.2,
    stabRate: 2.2,
    inspectDur: 2.6,
    hold(pose, time) {
      pose.rotation.x -= 0.1;
      breathe(pose, time);
    },
    swing: makeSlash({ across: 0.1, forward: 0.12, yaw: 0.8, roll: 0.5, pitch: 0.5 }),
    // A long, straight lunge.
    stab: makeStab({ reach: 0.36, pitch: 0.2, yaw: 0.15, twist: 0.15 }),
    inspect(pose, progress) {
      present(pose, progress, 0.13);
      bothSides(pose, progress, 1.2);
      // Point straight up for a moment, like checking the edge against the light.
      pose.rotation.x += 0.7 * env(seg(progress, 0.34, 0.5));
    },
  },

  m9: {
    swingRate: 3.0,
    stabRate: 2.2,
    inspectDur: 3.0,
    hold(pose, time) {
      pose.position.y -= 0.01;
      pose.rotation.z -= 0.1;
      breathe(pose, time);
    },
    swing: makeSlash({ across: 0.18, forward: 0.1, yaw: 1.15, roll: 0.4, pitch: 0.35 }),
    stab: makeStab({ reach: 0.3, pitch: 0.3, yaw: 0.3, twist: 0.55 }),
    inspect(pose, progress) {
      present(pose, progress);
      // One slow full turn to show the sawback, then a short toss and catch.
      pose.rotation.y += TAU * seg(progress, 0.16, 0.6);
      pose.rotation.z += 0.4 * env(seg(progress, 0.1, 0.9));
      pose.rotation.x -= TAU * seg(progress, 0.64, 0.8);
      pose.position.y += 0.06 * hop(progress, 0.64, 0.8);
    },
  },

  katana: {
    swingRate: 2.3,
    stabRate: 1.0,
    inspectDur: 7.0,
    hold: (pose, time) => breathe(pose, time, 0.7),
    // Diagonal cuts from the shoulder, alternating sides.
    swing(pose, progress, direction) {
      const stage = slash(progress);
      const strike = Math.max(0, stage);
      pose.position.x -= stage * 0.17 * direction;
      pose.position.y += 0.07 * Math.max(0, -stage) * 3 - strike * 0.13;
      pose.position.z -= strike * 0.14;
      pose.rotation.y += stage * 0.75 * direction;
      pose.rotation.z += stage * 1.1 * direction;
      pose.rotation.x -= strike * 0.55;
    },
    // Overhead cut straight down.
    stab(pose, progress) {
      const raise = seg(progress, 0, 0.4);
      const cut = seg(progress, 0.42, 0.56);
      const back = seg(progress, 0.66, 1);
      pose.rotation.x += 0.9 * raise - 1.9 * cut + 1.0 * back;
      pose.position.y += 0.14 * raise - 0.2 * cut + 0.06 * back;
      pose.position.z += -0.05 * raise - 0.14 * cut + 0.19 * back;
      pose.rotation.z += 0.12 * (raise - cut);
    },
    inspect(pose, progress, viewmodel) {
      inspectKatana(viewmodel, pose, progress);
    },
  },

  machete: {
    swingRate: 2.6,
    stabRate: 1.6,
    inspectDur: 3.0,
    hold(pose, time) {
      // Carried lower and more level than a knife.
      pose.position.y -= 0.02;
      pose.rotation.x -= 0.25;
      breathe(pose, time);
    },
    // Wide horizontal hack.
    swing: makeSlash({ across: 0.2, forward: 0.12, yaw: 1.2, roll: 0.7, pitch: 0.2, dip: 0.06 }),
    stab: makeChop({ raise: 0.7, fall: 1.5, lift: 0.1, drive: 0.16, lean: 0.35 }),
    inspect(pose, progress) {
      present(pose, progress);
      // A figure-of-eight flourish, then a look down the edge.
      pose.rotation.z += TAU * seg(progress, 0.18, 0.52);
      pose.rotation.x += 0.45 * Math.sin(seg(progress, 0.18, 0.52) * TAU);
      pose.rotation.y +=
        0.8 * seg(progress, 0.56, 0.68) -
        1.3 * seg(progress, 0.72, 0.86) +
        0.5 * seg(progress, 0.88, 1);
    },
  },

  axe: {
    swingRate: 2.1,
    stabRate: 1.1,
    inspectDur: 3.2,
    hold(pose, time) {
      pose.rotation.x += 0.1;
      breathe(pose, time, 0.8);
    },
    swing: makeChop({ raise: 0.7, fall: 1.6, lift: 0.1, drive: 0.12, lean: 0.25 }),
    // The heavy attack winds up further and buries the head.
    stab: makeChop({ raise: 1.1, fall: 2.3, lift: 0.16, drive: 0.24, lean: 0.1 }),
    inspect(pose, progress) {
      const eased = inOut(progress);
      pose.position.x -= 0.1 * eased;
      pose.position.y += 0.08 * eased;
      pose.position.z += 0.08 * eased;
      // Toss it end over end, catch it, then turn the head to the light.
      pose.rotation.x += TAU * seg(progress, 0.2, 0.5);
      pose.position.y += 0.12 * hop(progress, 0.2, 0.5);
      pose.rotation.y += 0.8 * seg(progress, 0.56, 0.7) - 0.8 * seg(progress, 0.8, 0.96);
      pose.rotation.z += 0.5 * env(seg(progress, 0.56, 0.96));
    },
  },
};

export const knifeAnim = (id) => KNIFE_ANIMS[id] || KNIFE_ANIMS.knife;
