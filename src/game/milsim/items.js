import * as THREE from 'three';
import { box, mat, SKIN, SLEEVE, DARK, BLACK, WOOD, BUILDERS, buildLauncher } from '../guns.js';

const OLIVE = mat(0x4b5532, 0.8, 0.1);
const WHITE = mat(0xeae6dc, 0.95, 0);
const RED = mat(0xb02020, 0.7, 0);
const PAPER = mat(0xe8e0c4, 0.95, 0);
const STEELB = mat(0x6d7378, 0.45, 0.6);

function hands(group, withLeft, leftZ = -0.3, leftY = -0.045) {
  group.add(box(0.05, 0.06, 0.1, SKIN, 0.0, -0.1, 0.03));
  group.add(box(0.075, 0.075, 0.45, SLEEVE, 0.04, -0.14, 0.3, 0.1));
  if (withLeft) {
    group.add(box(0.055, 0.05, 0.1, SKIN, -0.01, leftY, leftZ));
    group.add(box(0.075, 0.075, 0.45, SLEEVE, -0.08, leftY - 0.075, leftZ + 0.3, 0.25));
  }
}

function buildRpg(height = true) {
  return buildLauncher(height ? hands : null);
}

function buildBandage(height = true) {
  const group = new THREE.Group();
  const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.07, 14), WHITE);
  roll.rotation.z = Math.PI / 2;
  roll.position.set(-0.04, -0.04, -0.1);
  group.add(roll);
  const tail = box(0.06, 0.004, 0.12, WHITE, -0.04, -0.075, -0.03);
  group.add(tail);
  if (height) {
    hands(group, true, -0.1, -0.06);
  }
  return {
    group: group,
    muzzle: new THREE.Vector3(0, 0, -0.2),
    base: new THREE.Vector3(0.1, -0.16, -0.32),
    item: true,
    roll,
  };
}

function buildMedkit(height = true) {
  const group = new THREE.Group();
  group.add(box(0.2, 0.12, 0.08, RED, -0.04, -0.03, -0.12));
  group.add(box(0.07, 0.022, 0.082, WHITE, -0.04, -0.03, -0.12));
  group.add(box(0.022, 0.07, 0.082, WHITE, -0.04, -0.03, -0.12));
  group.add(box(0.1, 0.02, 0.02, BLACK, -0.04, 0.04, -0.12));
  if (height) {
    hands(group, true, -0.12, -0.05);
  }
  return {
    group: group,
    muzzle: new THREE.Vector3(0, 0, -0.2),
    base: new THREE.Vector3(0.12, -0.17, -0.34),
    item: true,
  };
}

function buildShovel(height = true) {
  const group = new THREE.Group();
  group.add(box(0.03, 0.03, 0.55, WOOD, 0, -0.06, -0.2));
  const outline = new THREE.Shape();
  outline.moveTo(-0.046, 0);
  outline.lineTo(-0.067, 0.043);
  outline.lineTo(-0.064, 0.148);
  outline.lineTo(0, 0.191);
  outline.lineTo(0.064, 0.148);
  outline.lineTo(0.067, 0.043);
  outline.lineTo(0.046, 0);
  outline.closePath();
  const scoop = new THREE.Mesh(
    new THREE.ExtrudeGeometry(outline, {
      depth: 0.006,
      bevelSize: 0.002,
      bevelThickness: 0.002,
      bevelSegments: 1,
    }),
    STEELB,
  );
  scoop.rotation.x = -Math.PI / 2;
  scoop.position.set(0, -0.063, -0.452);
  group.add(scoop, box(0.019, 0.014, 0.121, DARK, 0, -0.056, -0.504));
  for (const z of [-0.439, -0.416, 0.051]) group.add(box(0.034, 0.035, 0.012, DARK, 0, -0.06, z));
  group.add(box(0.07, 0.03, 0.03, DARK, 0, -0.06, 0.08));
  if (height) {
    hands(group, false);
  }
  return {
    group: group,
    muzzle: new THREE.Vector3(0, -0.06, -0.6),
    base: new THREE.Vector3(0.18, -0.18, -0.34),
    melee: true,
  };
}

export function registerMilBuilders() {
  BUILDERS.rpg ||= buildRpg;
  BUILDERS.bandage ||= buildBandage;
  BUILDERS.medkit ||= buildMedkit;
  BUILDERS.shovel ||= buildShovel;
}
export const MIL_BUILDERS = {
  rpg: buildRpg,
  bandage: buildBandage,
  medkit: buildMedkit,
  shovel: buildShovel,
};

const BINO_BODY = mat(0x2a3326, 0.85, 0.1);
const BINO_RUB = mat(0x121412, 0.95, 0);
const BINO_GLASS = new THREE.MeshStandardMaterial({
  color: 0x1d3550,
  roughness: 0.08,
  metalness: 0.6,
  emissive: 0x0a1424,
});
function tube(topRadius, bottomRadius, length, material, positionX, positionY, positionZ) {
  const mesh = new THREE.Mesh(
    new THREE.CylinderGeometry(topRadius, bottomRadius, length, 18),
    material,
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(positionX, positionY, positionZ);
  return mesh;
}
export function buildBinos(height = true) {
  const group = new THREE.Group();
  for (const side of [-1, 1]) {
    const positionX = side * 0.034;
    group.add(tube(0.021, 0.019, 0.1, BINO_BODY, positionX, 0, 0.0));
    group.add(tube(0.027, 0.022, 0.035, BINO_BODY, positionX, 0, -0.065));
    group.add(tube(0.028, 0.028, 0.008, BINO_RUB, positionX, 0, -0.085));
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.023, 18), BINO_GLASS);
    lens.position.set(positionX, 0, -0.0895);
    lens.rotation.y = Math.PI;
    group.add(lens);
    group.add(tube(0.017, 0.018, 0.028, BINO_RUB, positionX, 0, 0.062));
    const eye = new THREE.Mesh(new THREE.CircleGeometry(0.011, 14), BINO_GLASS);
    eye.position.set(positionX, 0, 0.0765);
    group.add(eye);
  }
  group.add(box(0.05, 0.012, 0.03, BINO_BODY, 0, 0.012, -0.02));
  group.add(box(0.05, 0.012, 0.03, BINO_BODY, 0, -0.012, 0.03));
  const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.022, 14), BINO_RUB);
  knob.rotation.z = Math.PI / 2;
  knob.position.set(0, 0.016, 0.035);
  group.add(knob);
  if (height) {
    for (const side of [-1, 1]) {
      group.add(box(0.045, 0.06, 0.075, SKIN, side * 0.062, -0.012, 0.0));
      group.add(box(0.07, 0.07, 0.4, SLEEVE, side * 0.1, -0.075, 0.23, 0.35));
    }
  }
  return group;
}
export function buildPaperMap() {
  const group = new THREE.Group();
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.3), PAPER);
  sheet.rotation.x = -1.0;
  group.add(sheet);
  return group;
}

export { attachGear } from '../weaponAccessories.js';
