import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { characterDetail, mergeStatic } from './character.js';

// Class-specific equipment worn on top of the base soldier, so a medic, an engineer, a machine
// gunner and a marksman are told apart by silhouette and colour before the name tag is readable.

const material = (color, roughness = 0.85, metalness = 0) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness });
const WHITE = material(0xe6e3da, 0.8);
const RED = material(0xc22620, 0.7);
const ORANGE = material(0xe07a1c, 0.7);
const OLIVE = material(0x3b4527, 0.8);
const OLIVE_DARK = material(0x262e1a, 0.8);
const BRASS = material(0xc9a24c, 0.35, 0.9);
const STEEL = material(0x9aa1a8, 0.35, 0.9);
const BLACK = material(0x141517, 0.6, 0.3);
const STRAP = material(0x1d1f1c);
const SCARF = material(0x8d7b55, 0.95);
const SCARF_DARK = material(0x5d5238, 0.95);
const LENS = material(0x16242c, 0.1, 0.8);
const PAINT = material(0x2c3a22, 0.95);
const LEAF = [0x4a5a2c, 0x5c6b34, 0x6b6a3a, 0x3d4a24, 0x7a7244].map((color) => material(color, 1));

const BACK_OF_PACK = { none: 0.195, small: 0.36, large: 0.46 };
const FRONT_OF_VEST = { none: -0.125, light: -0.19, heavy: -0.26 };

function piece(width, height, depth, mat, positionX, positionY, positionZ, rotation) {
  const bevel = Math.min(0.012, Math.min(width, height, depth) * 0.28);
  const mesh = new THREE.Mesh(
    characterDetail()
      ? new RoundedBoxGeometry(width, height, depth, 1, bevel)
      : new THREE.BoxGeometry(width, height, depth),
    mat,
  );
  mesh.position.set(positionX, positionY, positionZ);
  if (rotation) {
    mesh.rotation.set(rotation[0], rotation[1], rotation[2]);
  }
  mesh.castShadow = true;
  return mesh;
}

function cross(target, positionX, positionY, positionZ, size, facing = 0) {
  const group = new THREE.Group();
  group.position.set(positionX, positionY, positionZ);
  group.rotation.y = facing;
  group.add(piece(size * 1.5, size * 1.5, 0.008, WHITE, 0, 0, 0));
  group.add(piece(size, size * 0.32, 0.01, RED, 0, 0, -0.004));
  group.add(piece(size * 0.32, size, 0.01, RED, 0, 0, -0.004));
  target.add(group);
}

function assault(torso, front, back) {
  // Frag grenades on the chest and the squad radio with its whip antenna.
  for (const positionX of [-0.16, -0.095]) {
    torso.add(piece(0.05, 0.065, 0.05, OLIVE, positionX, 0.45, front - 0.03));
    torso.add(piece(0.024, 0.026, 0.024, STEEL, positionX, 0.495, front - 0.03));
    torso.add(piece(0.012, 0.05, 0.03, STEEL, positionX + 0.02, 0.475, front - 0.03));
  }
  torso.add(piece(0.075, 0.15, 0.055, BLACK, -0.17, 0.44, back - 0.02));
  torso.add(piece(0.012, 0.34, 0.012, BLACK, -0.19, 0.68, back - 0.02, [0.12, 0, 0.06]));
  torso.add(piece(0.07, 0.17, 0.15, OLIVE_DARK, -0.285, 0.07, 0.02));
  torso.add(piece(0.1, 0.05, 0.012, WHITE, 0.11, 0.455, front - 0.008));
}

function medic(torso, front, back, gear, legs) {
  cross(torso, 0.12, 0.43, front - 0.008, 0.075);
  if (gear.pack === 'none') {
    torso.add(piece(0.32, 0.28, 0.13, WHITE, 0, 0.34, back + 0.06));
    torso.add(piece(0.28, 0.06, 0.14, STRAP, 0, 0.44, back + 0.06));
    cross(torso, 0, 0.3, back + 0.13, 0.11, Math.PI);
  } else {
    cross(torso, 0, 0.36, back + 0.008, 0.13, Math.PI);
  }
  // White bands under the shoulders read as armbands from either side.
  for (const side of [-1, 1]) {
    torso.add(piece(0.155, 0.045, 0.205, WHITE, side * 0.272, 0.405, 0));
    torso.add(piece(0.01, 0.04, 0.04, RED, side * 0.352, 0.405, 0));
    torso.add(piece(0.01, 0.013, 0.1, RED, side * 0.352, 0.405, 0));
  }
  const pouch = new THREE.Group();
  pouch.add(piece(0.06, 0.15, 0.13, WHITE, -0.108, -0.2, 0));
  pouch.add(piece(0.008, 0.07, 0.022, RED, -0.141, -0.2, 0));
  pouch.add(piece(0.008, 0.022, 0.07, RED, -0.141, -0.2, 0));
  legs[0].thigh.add(pouch);
  return [pouch];
}

function engineer(torso, front, back, gear, legs, head) {
  // Tool belt, wrench and spare warheads; orange tape marks the sapper.
  for (const positionX of [-0.17, 0.17]) {
    torso.add(piece(0.09, 0.11, 0.07, OLIVE_DARK, positionX, 0.05, -0.15));
  }
  torso.add(piece(0.026, 0.2, 0.014, STEEL, 0.275, 0.0, -0.03, [0, 0, 0.18]));
  torso.add(piece(0.055, 0.045, 0.016, STEEL, 0.292, 0.1, -0.03, [0, 0, 0.18]));
  torso.add(piece(0.12, 0.03, 0.01, ORANGE, -0.1, 0.5, front - 0.006));
  torso.add(piece(0.22, 0.035, 0.01, ORANGE, 0, 0.5, back + 0.006));
  for (const positionX of [-0.22, -0.14]) {
    torso.add(piece(0.05, 0.26, 0.05, OLIVE, positionX, 0.3, back + 0.04));
    torso.add(piece(0.07, 0.1, 0.07, OLIVE_DARK, positionX, 0.47, back + 0.04));
    torso.add(piece(0.035, 0.05, 0.035, OLIVE_DARK, positionX, 0.545, back + 0.04));
  }
  if (gear.pack === 'none') {
    const mine = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.045, 12), OLIVE);
    mine.rotation.x = Math.PI / 2;
    mine.position.set(0.09, 0.3, back + 0.03);
    mine.castShadow = true;
    torso.add(mine);
    torso.add(piece(0.05, 0.05, 0.02, OLIVE_DARK, 0.09, 0.3, back + 0.06));
  }
  // Dust goggles pushed up on the helmet.
  const goggles = new THREE.Group();
  goggles.add(piece(0.3, 0.035, 0.31, BLACK, 0, 0.275, 0.01));
  for (const side of [-1, 1]) {
    goggles.add(piece(0.085, 0.06, 0.03, BLACK, side * 0.055, 0.275, -0.158));
    goggles.add(piece(0.065, 0.04, 0.01, LENS, side * 0.055, 0.275, -0.176));
  }
  head.add(goggles);
  return [goggles];
}

function support(torso, front, back) {
  // A belt of linked rounds across the chest and heavier armour on the shoulders and neck.
  const belt = new THREE.Group();
  belt.position.set(0, 0.32, front - 0.012);
  belt.rotation.z = -0.72;
  belt.add(piece(0.075, 0.56, 0.012, STRAP, 0, 0, 0.006));
  for (let index = 0; index < 11; index++) {
    belt.add(piece(0.06, 0.026, 0.024, BRASS, 0, -0.25 + index * 0.05, -0.006));
  }
  torso.add(belt);
  for (const side of [-1, 1]) {
    torso.add(piece(0.2, 0.075, 0.25, STRAP, side * 0.285, 0.505, 0));
    torso.add(piece(0.17, 0.05, 0.22, OLIVE_DARK, side * 0.3, 0.44, 0));
  }
  torso.add(piece(0.27, 0.1, 0.06, OLIVE_DARK, 0, 0.61, 0.125));
  torso.add(piece(0.2, 0.14, 0.04, OLIVE_DARK, 0, 0.0, -0.145));
  // Ammunition can on the hip and a spare belt hanging out of it.
  torso.add(piece(0.1, 0.17, 0.22, OLIVE, -0.3, 0.06, 0.03));
  torso.add(piece(0.105, 0.02, 0.225, OLIVE_DARK, -0.3, 0.15, 0.03));
  torso.add(piece(0.04, 0.012, 0.03, STEEL, -0.3, 0.165, 0.03));
  for (let index = 0; index < 4; index++) {
    torso.add(piece(0.012, 0.03, 0.05, BRASS, -0.355, 0.11 - index * 0.032, -0.03));
  }
  torso.add(piece(0.24, 0.05, 0.03, OLIVE_DARK, 0, 0.19, back + 0.01));
}

function sniper(torso, front, back, gear, legs, head) {
  // Neck wrap, rangefinder, a few loose rounds and a rolled shooting mat.
  torso.add(piece(0.27, 0.1, 0.26, SCARF, 0, 0.575, 0));
  torso.add(piece(0.2, 0.13, 0.025, SCARF, 0.02, 0.49, front - 0.006, [0, 0, 0.12]));
  torso.add(piece(0.1, 0.07, 0.02, SCARF_DARK, -0.03, 0.46, front - 0.016, [0, 0, -0.2]));
  torso.add(piece(0.11, 0.065, 0.075, BLACK, -0.11, 0.37, front - 0.04));
  for (const positionX of [-0.135, -0.085]) {
    torso.add(piece(0.035, 0.035, 0.012, LENS, positionX, 0.37, front - 0.08));
  }
  for (let index = 0; index < 5; index++) {
    torso.add(piece(0.016, 0.055, 0.016, BRASS, 0.07 + index * 0.024, 0.4, front - 0.012));
  }
  torso.add(piece(0.14, 0.02, 0.02, STRAP, 0.118, 0.39, front - 0.012));
  const mat = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.42, 10), OLIVE_DARK);
  mat.position.set(0.24, 0.34, gear.pack === 'none' ? 0.19 : back - 0.12);
  mat.castShadow = true;
  torso.add(mat);
  for (const positionY of [0.22, 0.46]) {
    torso.add(piece(0.125, 0.025, 0.125, STRAP, 0.24, positionY, mat.position.z));
  }
  // Loose scrim on the shoulders breaks the outline even without the full ghillie suit.
  let seed = 19;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  if (!gear.ghillie) {
    for (let index = 0; index < 14; index++) {
      const side = index % 2 ? 1 : -1;
      torso.add(
        piece(
          0.03 + random() * 0.02,
          0.07 + random() * 0.07,
          0.012,
          LEAF[Math.floor(random() * LEAF.length)],
          side * (0.2 + random() * 0.14),
          0.47 + random() * 0.08,
          (random() - 0.5) * 0.24,
          [(random() - 0.5) * 1.2, random() * 3, side * (0.5 + random() * 0.7)],
        ),
      );
    }
  }
  const paint = new THREE.Group();
  for (const side of [-1, 1]) {
    paint.add(piece(0.07, 0.022, 0.004, PAINT, side * 0.065, 0.105, -0.123, [0, 0, side * 0.25]));
    paint.add(piece(0.05, 0.018, 0.004, PAINT, side * 0.07, 0.07, -0.123, [0, 0, side * 0.25]));
  }
  head.add(paint);
  return [paint];
}

const KITS = { assault, medic, engineer, support, sniper };

// Adds the class kit to `torsoGroup` (which the caller owns and disposes) and returns the extra
// groups it hung on the head and legs, so the caller can remove those when the kit changes.
export function addClassKit(rig, gear, torsoGroup) {
  const build = KITS[gear.cls];
  if (!build) {
    return [];
  }
  const front = FRONT_OF_VEST[gear.vest] ?? FRONT_OF_VEST.light;
  const back = BACK_OF_PACK[gear.pack] ?? BACK_OF_PACK.none;
  const extras = build(torsoGroup, front, back, gear, rig.legs, rig.head) || [];
  // Flatten small groups (the medic cross, the ammo belt) so everything merges by material.
  for (const holder of [torsoGroup, ...extras]) {
    for (const child of [...holder.children]) {
      if (child.isGroup) {
        child.updateMatrix();
        for (const inner of [...child.children]) {
          inner.applyMatrix4(child.matrix);
          holder.add(inner);
        }
        holder.remove(child);
      }
    }
  }
  extras.forEach((extra) => mergeStatic(extra));
  return extras;
}

export function removeClassKit(extras) {
  for (const extra of extras || []) {
    extra.parent?.remove(extra);
    extra.traverse((object) => object.geometry?.dispose());
  }
}
