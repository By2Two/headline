import * as THREE from 'three';

const material = (color, roughness = 0.8, metalness = 0) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness });

const SHIRT = material(0xf2f0ea, 0.7);
const SHOE = material(0x1b1b1e, 0.4, 0.15);
const SOLE = material(0x0e0e10, 0.8);
const BUTTON = material(0x0c0d10, 0.4, 0.3);
const SASH_GREEN = material(0x2f9a3f, 0.75);
const SASH_YELLOW = material(0xf2c21b, 0.7);
const GOLD = material(0xd4a93a, 0.35, 0.8);
const SEAL_BLUE = material(0x2347a0, 0.5);
const EYE_WHITE = material(0xf2efe8, 0.5);
const PUPIL = material(0x101214, 0.3);
const TEETH = material(0xf6f3ea, 0.4);
const LIPS = material(0x7e3f33, 0.8);

const STYLES = {
  president: {
    suit: material(0x1d2b4c, 0.7),
    lapel: material(0x16213b, 0.7),
    tie: material(0xd8467c, 0.6),
    hair: material(0xc8c8c4, 0.95),
    beard: true,
    pin: false,
    belly: 0.06,
    wide: 0.05,
    arms: [0.135, 0.115],
  },
  deputy: {
    suit: material(0x18191e, 0.65),
    lapel: material(0x0f1013, 0.65),
    tie: material(0x1b2338, 0.6),
    hair: material(0x2a1c13, 0.9),
    beard: false,
    pin: true,
    belly: 0,
    wide: 0,
    arms: [0.12, 0.1],
  },
};

export const POLITICIAN_VIEWMODEL = {
  president: { sleeve: 0x1d2b4c },
  deputy: { sleeve: 0x18191e },
};

const SASH_TILT = -0.727;
const SASH_DIRECTION = new THREE.Vector2(-Math.sin(SASH_TILT), Math.cos(SASH_TILT));

function legs(pelvis, spread, build) {
  return [-1, 1].map((side) => {
    const thigh = new THREE.Group();
    thigh.position.set(side * spread, -0.05, 0);
    const knee = new THREE.Group();
    knee.position.y = -0.45;
    build(thigh, knee, side);
    thigh.add(knee);
    pelvis.add(thigh);
    return { thigh, knee };
  });
}

function tilted(mesh, angle = SASH_TILT) {
  mesh.rotation.z = angle;
  return mesh;
}

function fronts(style) {
  return { chest: -0.13 - style.belly * 0.3, belly: -0.13 - style.belly };
}

function spanZ(front, back = 0.142) {
  return { z: (front + back) / 2, depth: back - front };
}

function addJacket(torso, block, style, skin) {
  const front = fronts(style);
  const halfWidth = 0.23 + style.wide / 2;
  const chest = spanZ(front.chest, 0.13);
  torso.add(block(halfWidth * 2, 0.5, chest.depth, style.suit, 0, 0.3, chest.z));
  if (style.belly > 0) {
    const belly = spanZ(front.belly, 0.1);
    torso.add(block(halfWidth * 2 - 0.02, 0.28, belly.depth, style.suit, 0, 0.18, belly.z));
  }
  const hem = spanZ(front.chest - style.belly * 0.4, 0.135);
  torso.add(block(halfWidth * 2 + 0.01, 0.14, hem.depth, style.suit, 0, 0.04, hem.z));
  torso.add(block(0.12, 0.08, 0.12, skin, 0, 0.58, 0));
  torso.add(block(0.2, 0.05, 0.2, SHIRT, 0, 0.555, 0));
  torso.add(block(0.13, 0.15, 0.01, SHIRT, 0, 0.475, front.chest - 0.001));
  torso.add(block(0.05, 0.035, 0.022, style.tie, 0, 0.535, front.chest - 0.007));
  torso.add(block(0.042, 0.19, 0.018, style.tie, 0, 0.43, front.chest - 0.009));
  for (const side of [-1, 1]) {
    const lapel = block(0.06, 0.2, 0.012, style.lapel, side * 0.08, 0.45, front.chest - 0.006);
    torso.add(tilted(lapel, -side * 0.3));
    torso.add(block(0.15, 0.14, 0.21, style.suit, side * (halfWidth + 0.04), 0.46, 0));
  }
  for (const height of [0.3, 0.2]) {
    torso.add(block(0.025, 0.025, 0.01, BUTTON, 0, height, front.belly - 0.004));
  }
  torso.add(block(0.08, 0.012, 0.01, style.lapel, -0.13, 0.38, front.chest - 0.002));
  if (style.pin) {
    torso.add(block(0.018, 0.018, 0.01, GOLD, -0.15, 0.49, front.chest - 0.006));
  }
}

function addSashBand(torso, block, { offset, length, surface, facing }) {
  const x = SASH_DIRECTION.x * offset;
  const y = 0.3 + SASH_DIRECTION.y * offset;
  torso.add(tilted(block(0.11, length, 0.02, SASH_GREEN, x, y, surface + facing * 0.005)));
  torso.add(tilted(block(0.04, length, 0.008, SASH_YELLOW, x, y, surface + facing * 0.017)));
}

function addSash(torso, block, style) {
  const front = fronts(style);
  const halfWidth = 0.23 + style.wide / 2;
  addSashBand(torso, block, { offset: 0.155, length: 0.32, surface: front.chest, facing: -1 });
  addSashBand(torso, block, { offset: -0.155, length: 0.32, surface: front.belly, facing: -1 });
  addSashBand(torso, block, { offset: 0, length: 0.62, surface: 0.13, facing: 1 });
  const strap = spanZ(front.chest - 0.012);
  torso.add(block(0.11, 0.02, strap.depth, SASH_GREEN, 0.17, 0.556, strap.z));
  const wrap = spanZ(front.belly - 0.012);
  torso.add(block(0.02, 0.12, wrap.depth, SASH_GREEN, -halfWidth - 0.005, 0.08, wrap.z));

  const sealX = SASH_DIRECTION.x * 0.12;
  const sealY = 0.3 + SASH_DIRECTION.y * 0.12;
  const sealZ = front.chest - 0.024;
  torso.add(block(0.075, 0.075, 0.012, GOLD, sealX, sealY, sealZ));
  torso.add(tilted(block(0.075, 0.075, 0.012, GOLD, sealX, sealY, sealZ), Math.PI / 4));
  torso.add(block(0.028, 0.028, 0.006, SEAL_BLUE, sealX, sealY, sealZ - 0.008));

  const rosetteX = -0.17 - style.wide / 2;
  const rosetteY = 0.1;
  const rosetteZ = front.belly;
  torso.add(block(0.13, 0.13, 0.02, SASH_GREEN, rosetteX, rosetteY, rosetteZ - 0.028));
  torso.add(tilted(block(0.13, 0.13, 0.02, SASH_GREEN, rosetteX, rosetteY, rosetteZ - 0.028), Math.PI / 4));
  torso.add(block(0.085, 0.085, 0.01, SASH_YELLOW, rosetteX, rosetteY, rosetteZ - 0.042));
  torso.add(block(0.05, 0.05, 0.008, SASH_GREEN, rosetteX, rosetteY, rosetteZ - 0.048));
  torso.add(block(0.028, 0.028, 0.008, GOLD, rosetteX, rosetteY, rosetteZ - 0.054));
  for (const offset of [-0.03, 0.03]) {
    torso.add(block(0.05, 0.17, 0.012, SASH_GREEN, rosetteX + offset, -0.03, rosetteZ - 0.022));
    torso.add(block(0.02, 0.17, 0.006, SASH_YELLOW, rosetteX + offset, -0.03, rosetteZ - 0.03));
  }
  torso.add(block(0.12, 0.025, 0.014, GOLD, rosetteX, -0.125, rosetteZ - 0.022));
}

function buildPoliticianBody(style, { pelvis, torso, block, teamMat, m }) {
  const pelvisSpan = spanZ(-0.12 - style.belly * 0.5, 0.12);
  pelvis.add(block(0.42 + style.wide, 0.2, pelvisSpan.depth, style.suit, 0, -0.03, pelvisSpan.z));
  const thick = style.wide / 2;
  const legPairs = legs(pelvis, 0.12 + style.wide / 4, (thigh, knee) => {
    thigh.add(block(0.17 + thick, 0.47, 0.2 + thick, style.suit, 0, -0.22, 0));
    knee.add(block(0.16 + thick, 0.4, 0.19 + thick, style.suit, 0, -0.19, 0));
    knee.add(block(0.18, 0.08, 0.3, SHOE, 0, -0.43, -0.05));
    knee.add(block(0.19, 0.025, 0.31, SOLE, 0, -0.47, -0.05));
  });
  addJacket(torso, block, style, m.skin);
  addSash(torso, block, style);
  const padX = 0.29 + style.wide / 2;
  const pads = [-1, 1].map((side) => block(0.17, 0.11, 0.21, teamMat, side * padX, 0.53, 0));
  return { legs: legPairs, pads, armMat: style.suit, gloveMat: m.skin, armW: style.arms };
}

export const POLITICIAN_BODIES = {
  president: (context) => buildPoliticianBody(STYLES.president, context),
  deputy: (context) => buildPoliticianBody(STYLES.deputy, context),
};

function addFace(group, part, style, skin, width, height, front) {
  const eyeY = height * 0.6;
  for (const side of [-1, 1]) {
    const white = part(width * 0.2, height * 0.09, 0.012, EYE_WHITE, side * width * 0.22, eyeY, front - 0.004);
    const pupil = part(width * 0.09, height * 0.09, 0.014, PUPIL, side * width * 0.19, eyeY, front - 0.006);
    white.userData.eye = pupil.userData.eye = true;
    group.add(white, pupil);
    group.add(part(width * 0.26, height * 0.045, 0.018, style.hair, side * width * 0.22, height * 0.7, front - 0.006));
  }
  group.add(part(width * 0.14, height * 0.18, 0.035, skin, 0, height * 0.45, front - 0.015));
  group.add(part(width * 0.3, height * 0.055, 0.012, TEETH, 0, height * 0.26, front - 0.016));
  group.add(part(width * 0.34, height * 0.03, 0.012, LIPS, 0, height * 0.22, front - 0.014));
}

function addHair(group, part, style, skin, width, height, depth, front) {
  group.add(part(width * 1.08, height * 0.2, depth * 1.06, style.hair, 0, height * 0.98, depth * 0.01));
  group.add(part(width * 1.08, height * 0.62, depth * 0.3, style.hair, 0, height * 0.68, depth * 0.4));
  group.add(part(width * 1.04, height * 0.1, 0.04, style.hair, 0, height * 0.88, front + 0.01));
  for (const side of [-1, 1]) {
    group.add(part(0.02, height * 0.3, depth * 0.6, style.hair, side * width * 0.53, height * 0.8, depth * 0.15));
    group.add(part(0.025, height * 0.22, depth * 0.22, skin, side * (width / 2 + 0.012), height * 0.5, 0));
  }
}

function addBeard(group, part, style, width, height, depth, front) {
  group.add(part(width * 1.12, height * 0.34, depth * 0.55, style.hair, 0, height * 0.08, front + depth * 0.24));
  group.add(part(width * 0.44, height * 0.06, 0.02, style.hair, 0, height * 0.33, front - 0.012));
  for (const side of [-1, 1]) {
    group.add(part(0.025, height * 0.4, depth * 0.6, style.hair, side * width * 0.55, height * 0.3, front + depth * 0.3));
  }
}

export function buildPoliticianHead(char, width, height, depth, mats, part) {
  const style = STYLES[char];
  const group = new THREE.Group();
  const front = -depth / 2;
  group.add(part(width, height, depth, mats.skin, 0, height / 2, 0));
  addFace(group, part, style, mats.skin, width, height, front);
  addHair(group, part, style, mats.skin, width, height, depth, front);
  if (style.beard) {
    addBeard(group, part, style, width, height, depth, front);
  }
  group.userData.eyeY = height * 0.6;
  return group;
}
