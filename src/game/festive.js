import * as THREE from 'three';

const material = (color, roughness = 0.85, metalness = 0) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness });
const glowing = (color, intensity = 1) =>
  new THREE.MeshStandardMaterial({
    color,
    emissive: color,
    emissiveIntensity: intensity,
    roughness: 0.4,
  });

const SANTA_RED = material(0xb3121b, 0.85);
const FUR = material(0xf3f1ea, 1);
const BELT = material(0x141414, 0.5, 0.2);
const GOLD = material(0xd4af37, 0.3, 0.9);
const BOOT = material(0x161616, 0.6, 0.1);
const SACK = material(0x7a5a3a, 0.95);
const NOSE = material(0xd9776b, 0.7);
const EYE_WHITE = material(0xf2efe8, 0.5);
const PUPIL = material(0x101214, 0.3);

const NEEDLES = material(0x1f6b35, 0.9);
const NEEDLES_DARK = material(0x154d26, 0.95);
const TRUNK = material(0x5a3a1e, 0.95);
const POT = material(0xa3161d, 0.7);
const BAUBLE_RED = material(0xc8102e, 0.25, 0.6);
const BAUBLE_GOLD = material(0xe0b23a, 0.25, 0.8);
const STAR = glowing(0xffd75e, 1.4);

export const LIGHT_COLORS = [0xff3b3b, 0xffd24a, 0x3fa0ff, 0x4dff7a];
const LIGHT_ON = 2.4;
const LIGHT_OFF = 0.15;

export const makeLightMats = () => LIGHT_COLORS.map((color) => glowing(color, LIGHT_ON));

export function blinkLights(lights, time) {
  const step = Math.floor(time * 3);
  lights.forEach((light, index) => {
    light.emissiveIntensity = (step + index) % 4 < 2 ? LIGHT_ON : LIGHT_OFF;
  });
}

const TREE_TIERS = [
  { width: 0.78, depth: 0.62, y: 0.13, height: 0.22 },
  { width: 0.64, depth: 0.52, y: 0.31, height: 0.2 },
  { width: 0.5, depth: 0.42, y: 0.48, height: 0.18 },
];
const HEAD_TIERS = [
  { width: 0.38, depth: 0.32, y: 0.07, height: 0.16 },
  { width: 0.26, depth: 0.22, y: 0.21, height: 0.14 },
  { width: 0.14, depth: 0.12, y: 0.33, height: 0.12 },
];

function addTier(group, block, tier) {
  const { width, depth, y, height } = tier;
  group.add(block(width, height, depth, NEEDLES, 0, y, 0));
  group.add(block(width + 0.04, 0.05, depth + 0.04, NEEDLES_DARK, 0, y - height / 2 + 0.025, 0));
}

function addBulbs(group, block, tier, lights, offset = 0) {
  const { width, depth, y, height } = tier;
  const bulbY = y - height / 2 + 0.075;
  const spots = [];
  for (const share of [-0.3, 0, 0.3]) {
    spots.push([width * share, -depth / 2 - 0.012], [width * share, depth / 2 + 0.012]);
    spots.push([-width / 2 - 0.012, depth * share], [width / 2 + 0.012, depth * share]);
  }
  spots.forEach(([positionX, positionZ], index) => {
    const light = lights[(index + offset) % lights.length];
    group.add(block(0.035, 0.05, 0.035, light, positionX, bulbY, positionZ));
  });
}

function addBaubles(group, block, tier) {
  const { width, depth, y } = tier;
  const baubleY = y + 0.03;
  [
    [-width * 0.2, -depth / 2 - 0.015, BAUBLE_RED],
    [width * 0.22, -depth / 2 - 0.015, BAUBLE_GOLD],
    [width * 0.1, depth / 2 + 0.015, BAUBLE_RED],
    [-width / 2 - 0.015, depth * 0.15, BAUBLE_GOLD],
    [width / 2 + 0.015, -depth * 0.1, BAUBLE_RED],
  ].forEach(([positionX, positionZ, bauble]) =>
    group.add(block(0.06, 0.06, 0.06, bauble, positionX, baubleY, positionZ)),
  );
}

function legs(pelvis, build) {
  return [-1, 1].map((side) => {
    const thigh = new THREE.Group();
    thigh.position.set(side * 0.12, -0.05, 0);
    const knee = new THREE.Group();
    knee.position.y = -0.45;
    build(thigh, knee, side);
    thigh.add(knee);
    pelvis.add(thigh);
    return { thigh, knee };
  });
}

export function buildSantaBody({ pelvis, torso, block, teamMat }) {
  pelvis.add(block(0.42, 0.2, 0.26, SANTA_RED, 0, -0.03, 0));
  const legPairs = legs(pelvis, (thigh, knee) => {
    thigh.add(block(0.17, 0.47, 0.2, SANTA_RED, 0, -0.22, 0));
    knee.add(block(0.16, 0.24, 0.19, SANTA_RED, 0, -0.12, 0));
    knee.add(block(0.21, 0.06, 0.23, FUR, 0, -0.21, 0));
    knee.add(block(0.19, 0.22, 0.22, BOOT, 0, -0.33, -0.01));
    knee.add(block(0.19, 0.1, 0.3, BOOT, 0, -0.41, -0.05));
    knee.add(block(0.2, 0.035, 0.31, BOOT, 0, -0.465, -0.05));
  });

  torso.add(block(0.5, 0.5, 0.3, SANTA_RED, 0, 0.3, 0));
  torso.add(block(0.46, 0.26, 0.14, SANTA_RED, 0, 0.23, -0.17));
  torso.add(block(0.09, 0.26, 0.03, FUR, 0, 0.23, -0.25));
  torso.add(block(0.09, 0.16, 0.03, FUR, 0, 0.45, -0.165));
  torso.add(block(0.52, 0.07, 0.41, BELT, 0, 0.12, -0.045));
  torso.add(block(0.11, 0.09, 0.02, GOLD, 0, 0.12, -0.262));
  torso.add(block(0.54, 0.06, 0.46, FUR, 0, 0.05, -0.04));
  torso.add(block(0.26, 0.06, 0.26, FUR, 0, 0.555, 0));
  torso.add(block(0.3, 0.34, 0.18, SACK, 0, 0.36, 0.25));
  torso.add(block(0.08, 0.06, 0.08, GOLD, 0, 0.55, 0.25));
  for (const side of [-1, 1]) {
    torso.add(block(0.15, 0.14, 0.2, SANTA_RED, side * 0.27, 0.46, 0));
  }
  const pads = [-1, 1].map((side) => block(0.17, 0.11, 0.21, teamMat, side * 0.29, 0.53, 0));
  return { legs: legPairs, pads, armMat: SANTA_RED, gloveMat: FUR, armW: [0.13, 0.11] };
}

export function buildTreeBody({ pelvis, torso, block, teamMat, lights }) {
  pelvis.add(block(0.34, 0.18, 0.22, TRUNK, 0, -0.03, 0));
  const legPairs = legs(pelvis, (thigh, knee) => {
    thigh.add(block(0.14, 0.47, 0.16, TRUNK, 0, -0.22, 0));
    knee.add(block(0.13, 0.36, 0.15, TRUNK, 0, -0.18, 0));
    knee.add(block(0.2, 0.15, 0.26, POT, 0, -0.395, -0.03));
    knee.add(block(0.22, 0.04, 0.28, GOLD, 0, -0.32, -0.03));
  });

  TREE_TIERS.forEach((tier, index) => {
    addTier(torso, block, tier);
    addBulbs(torso, block, tier, lights, index);
    addBaubles(torso, block, tier);
  });
  const pads = [TREE_TIERS[0], TREE_TIERS[1]].map(({ width, depth, y }) =>
    block(width + 0.03, 0.035, depth + 0.03, teamMat, 0, y + 0.04, 0),
  );
  return { legs: legPairs, pads, armMat: NEEDLES, gloveMat: BAUBLE_GOLD, armW: [0.13, 0.11] };
}

function eyePair(group, part, { y, front, spread, size, brows }) {
  for (const side of [-1, 1]) {
    const white = part(size, size * 0.8, 0.012, EYE_WHITE, side * spread, y, front - 0.004);
    const pupil = part(size * 0.5, size * 0.8, 0.014, PUPIL, side * spread * 0.86, y, front - 0.006);
    white.userData.eye = pupil.userData.eye = true;
    group.add(white, pupil);
    if (brows) {
      group.add(part(size * 1.2, size * 0.35, 0.02, brows, side * spread, y + size * 0.6, front - 0.008));
    }
  }
}

export function buildSantaHead(width, height, depth, mats, part) {
  const group = new THREE.Group();
  const front = -depth / 2;
  group.add(part(width, height, depth, mats.skin, 0, height / 2, 0));
  eyePair(group, part, {
    y: height * 0.6,
    front,
    spread: width * 0.22,
    size: width * 0.24,
    brows: FUR,
  });
  group.add(part(width * 0.16, height * 0.14, 0.04, NOSE, 0, height * 0.47, front - 0.015));
  group.add(part(width * 0.62, height * 0.09, 0.04, FUR, 0, height * 0.38, front - 0.02));
  group.add(part(width * 1.1, height * 0.55, depth * 0.35, FUR, 0, height * 0.12, front + depth * 0.12));
  group.add(part(width * 1.06, height * 0.5, depth * 0.3, FUR, 0, height * 0.55, depth * 0.38));
  for (const side of [-1, 1]) {
    group.add(part(0.02, height * 0.5, depth * 0.6, FUR, side * width * 0.52, height * 0.45, 0));
  }
  group.add(part(width * 1.14, height * 0.16, depth * 1.14, FUR, 0, height * 0.92, 0));
  group.add(part(width * 1.02, height * 0.24, depth, SANTA_RED, 0, height * 1.1, 0.005));
  group.add(part(width * 0.78, height * 0.22, depth * 0.76, SANTA_RED, 0, height * 1.29, depth * 0.08));
  group.add(part(width * 0.52, height * 0.2, depth * 0.5, SANTA_RED, 0, height * 1.44, depth * 0.2));
  group.add(part(width * 0.32, height * 0.16, depth * 0.4, SANTA_RED, 0, height * 1.48, depth * 0.48));
  group.add(part(width * 0.3, height * 0.24, depth * 0.3, FUR, 0, height * 1.42, depth * 0.72));
  group.userData.eyeY = height * 0.6;
  return group;
}

export function buildTreeHead(width, height, depth, lights, part) {
  const group = new THREE.Group();
  HEAD_TIERS.forEach((tier, index) => {
    addTier(group, part, tier);
    if (index < 2) {
      addBulbs(group, part, tier, lights, index + 1);
    }
  });
  const eyeY = HEAD_TIERS[0].y + 0.01;
  eyePair(group, part, {
    y: eyeY,
    front: -HEAD_TIERS[0].depth / 2,
    spread: 0.06,
    size: 0.055,
    brows: null,
  });
  const starY = HEAD_TIERS[2].y + 0.13;
  group.add(part(0.12, 0.12, 0.035, STAR, 0, starY, 0));
  const tilted = part(0.12, 0.12, 0.035, STAR, 0, starY, 0);
  tilted.rotation.z = Math.PI / 4;
  group.add(tilted);
  group.userData.eyeY = eyeY;
  return group;
}

export const FESTIVE_VIEWMODEL = {
  santa: { sleeve: 0xb3121b, hand: 0xf3f1ea },
  tree: { sleeve: 0x1f6b35, hand: 0x5a3a1e },
};
