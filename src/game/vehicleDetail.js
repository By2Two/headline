import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Second pass over the vehicle models: everything that makes a hull read as a machine instead of
// a stack of boxes (lights, grilles, fenders, skirts, stowage, exhausts, antennas, weapon detail).
// All of it is merged into one mesh per material and parent, so it costs a handful of draw calls.

const material = (color, roughness = 0.75, metalness = 0.15) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness });
const DARK = material(0x1e2022, 0.6, 0.3);
const STEEL = material(0x6f747a, 0.45, 0.7);
const RUBBER = material(0x151515, 0.95, 0);
const CANVAS = material(0x4a4f38, 0.97, 0);
const WOOD = material(0x6a4a2a, 0.9, 0);
const LENS = material(0x16242c, 0.1, 0.8);
const lamp = (color, glow) =>
  new THREE.MeshStandardMaterial({
    color,
    emissive: color,
    emissiveIntensity: glow,
    roughness: 0.4,
  });
const HEADLIGHT = lamp(0xfff2c8, 0.9);
const TAILLIGHT = lamp(0xc21a14, 0.8);
const BEACON = lamp(0xff3b2e, 1.4);

class Detail {
  constructor() {
    this.buckets = new Map();
  }

  add(parent, mat, source) {
    // Boxes and cylinders are indexed, extruded plates are not; merging needs them all alike.
    const geometry = source.index ? source.toNonIndexed() : source;
    const key = `${parent.uuid}|${mat.uuid}`;
    if (!this.buckets.has(key)) {
      this.buckets.set(key, { parent, mat, list: [] });
    }
    this.buckets.get(key).list.push(geometry);
  }

  box(parent, mat, size, at, turn = [0, 0, 0]) {
    const geometry = new THREE.BoxGeometry(size[0], size[1], size[2]);
    if (turn[0] || turn[1] || turn[2]) {
      geometry.applyMatrix4(
        new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(turn[0], turn[1], turn[2])),
      );
    }
    geometry.translate(at[0], at[1], at[2]);
    this.add(parent, mat, geometry);
  }

  // A slab cut to a side outline: points are [z, y] pairs, extruded across x and centred on it.
  // This is what gives a hull its sloped nose and stern instead of a brick's.
  plate(parent, mat, thickness, points) {
    const shape = new THREE.Shape();
    points.forEach(([positionZ, positionY], index) => {
      if (index === 0) {
        shape.moveTo(-positionZ, positionY);
      } else {
        shape.lineTo(-positionZ, positionY);
      }
    });
    shape.closePath();
    const geometry = new THREE.ExtrudeGeometry(shape, {
      depth: thickness - 0.08,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.04,
      bevelOffset: -0.04,
      bevelSegments: 1,
    });
    geometry.translate(0, 0, -(thickness - 0.08) / 2);
    geometry.rotateY(Math.PI / 2);
    this.add(parent, mat, geometry);
  }

  // A cylinder lying along the given axis ('x', 'y' or 'z').
  tube(parent, mat, radius, length, at, axis = 'z', endRadius = radius) {
    const geometry = new THREE.CylinderGeometry(endRadius, radius, length, 10);
    if (axis === 'z') {
      geometry.rotateX(Math.PI / 2);
    } else if (axis === 'x') {
      geometry.rotateZ(Math.PI / 2);
    }
    geometry.translate(at[0], at[1], at[2]);
    this.add(parent, mat, geometry);
  }

  finish() {
    for (const { parent, mat, list } of this.buckets.values()) {
      const mesh = new THREE.Mesh(mergeGeometries(list), mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      parent.add(mesh);
      list.forEach((geometry) => geometry.dispose());
    }
  }
}

function truck(detail, group, paint, length, width, canvasTop) {
  const nose = -length / 2 - 0.7;
  const cabBack = -length / 2 + 2.25;
  const cabFront = -length / 2 + 0.15;
  detail.plate(group, paint, width * 0.96, [
    [cabFront - 0.84, 0.95],
    [cabFront - 0.84, 1.56],
    [cabFront - 0.6, 1.72],
    [cabFront + 0.05, 1.8],
    [cabFront + 0.05, 0.95],
  ]);
  // Bumper, grille, headlights.
  detail.box(group, DARK, [width * 0.98, 0.22, 0.2], [0, 0.75, nose - 0.08]);
  for (const side of [-1, 1]) {
    detail.box(group, STEEL, [0.08, 0.14, 0.16], [side * 0.7, 0.75, nose - 0.2]);
    detail.box(group, HEADLIGHT, [0.24, 0.2, 0.06], [side * (width / 2 - 0.32), 1.38, nose + 0.01]);
    detail.box(group, DARK, [0.3, 0.26, 0.05], [side * (width / 2 - 0.32), 1.38, nose + 0.04]);
    // Wing mirrors, steps, fuel tanks, mud flaps.
    detail.box(group, DARK, [0.3, 0.04, 0.04], [side * (width / 2 + 0.16), 2.1, cabBack - 1.75]);
    detail.box(group, DARK, [0.05, 0.34, 0.2], [side * (width / 2 + 0.3), 2.02, cabBack - 1.75]);
    detail.box(group, DARK, [0.26, 0.05, 0.7], [side * (width / 2 + 0.05), 0.72, cabBack - 1.1]);
    detail.tube(group, DARK, 0.27, 1.3, [side * (width / 2 - 0.3), 0.74, cabBack + 0.95]);
    detail.box(group, RUBBER, [0.5, 0.42, 0.04], [side * (width / 2 - 0.3), 0.5, length / 2 - 0.2]);
    detail.box(
      group,
      TAILLIGHT,
      [0.2, 0.12, 0.05],
      [side * (width / 2 - 0.25), 1.0, length / 2 + 0.02],
    );
    // Arched fenders over the front wheels.
    detail.box(
      group,
      paint,
      [0.52, 0.08, 0.5],
      [side * (width / 2 - 0.12), 1.2, -length / 2 + 0.75],
      [0.5, 0, 0],
    );
    detail.box(
      group,
      paint,
      [0.52, 0.08, 0.5],
      [side * (width / 2 - 0.12), 1.2, -length / 2 + 1.65],
      [-0.5, 0, 0],
    );
  }
  detail.box(group, DARK, [width * 0.62, 0.5, 0.05], [0, 1.32, nose + 0.02]);
  for (let index = 0; index < 6; index++) {
    detail.box(group, paint, [width * 0.6, 0.03, 0.03], [0, 1.12 + index * 0.08, nose - 0.01]);
  }
  // Exhaust stack and marker lights on the cab roof.
  detail.tube(group, DARK, 0.07, 1.5, [width / 2 - 0.16, 2.3, cabBack + 0.08], 'y');
  detail.tube(group, STEEL, 0.085, 0.3, [width / 2 - 0.16, 2.95, cabBack + 0.08], 'y');
  for (const offset of [-0.6, 0, 0.6]) {
    detail.box(group, HEADLIGHT, [0.12, 0.05, 0.05], [offset, 2.58, -length / 2 + 0.25]);
  }
  // Spare wheel under the bed and ribs along the sideboards.
  detail.tube(group, RUBBER, 0.5, 0.3, [0, 0.72, 0.6], 'y');
  for (let positionZ = cabBack + 0.5; positionZ < length / 2 - 0.2; positionZ += 0.8) {
    for (const side of [-1, 1]) {
      detail.box(group, paint, [0.05, 0.52, 0.07], [side * (width / 2 + 0.01), 1.43, positionZ]);
    }
  }
  if (canvasTop) {
    // Canvas tilt over the hoops, with the sides rolled up so the squad can see out.
    const bedLength = length / 2 - 0.05 - (cabBack + 0.1);
    const bedCenter = cabBack + 0.1 + bedLength / 2;
    detail.box(group, CANVAS, [width - 0.02, 0.05, bedLength], [0, 2.77, bedCenter]);
    for (const side of [-1, 1]) {
      detail.box(
        group,
        CANVAS,
        [0.05, 0.34, bedLength],
        [side * (width / 2 - 0.03), 2.58, bedCenter],
      );
      detail.tube(group, CANVAS, 0.09, bedLength, [side * (width / 2 + 0.02), 2.4, bedCenter]);
    }
    detail.box(group, CANVAS, [width - 0.04, 0.9, 0.05], [0, 2.3, cabBack + 0.14]);
  }
}

function jeep(detail, group, paint, length, width, out) {
  const nose = -length / 2;
  // Slatted grille between round headlights, bumpers and a winch.
  detail.box(group, DARK, [width * 0.5, 0.42, 0.05], [0, 1.05, nose + 0.03]);
  for (let index = 0; index < 7; index++) {
    detail.box(group, paint, [0.05, 0.38, 0.04], [-0.42 + index * 0.14, 1.05, nose + 0.01]);
  }
  for (const side of [-1, 1]) {
    detail.tube(group, HEADLIGHT, 0.12, 0.06, [side * (width / 2 - 0.28), 1.1, nose + 0.01]);
    detail.tube(group, DARK, 0.15, 0.04, [side * (width / 2 - 0.28), 1.1, nose + 0.04]);
    detail.box(group, HEADLIGHT, [0.1, 0.07, 0.04], [side * (width / 2 - 0.28), 0.86, nose + 0.01]);
    detail.box(
      group,
      TAILLIGHT,
      [0.14, 0.1, 0.04],
      [side * (width / 2 - 0.2), 0.95, length / 2 - 0.1],
    );
    // Mirrors, door hinges, side steps.
    detail.box(group, DARK, [0.22, 0.03, 0.03], [side * (width / 2 + 0.1), 1.55, nose + 1.6]);
    detail.box(group, DARK, [0.04, 0.2, 0.14], [side * (width / 2 + 0.2), 1.5, nose + 1.6]);
    detail.box(group, DARK, [0.22, 0.04, 1.3], [side * (width / 2 + 0.06), 0.56, 0.2]);
    detail.box(group, STEEL, [0.03, 0.06, 0.05], [side * (width / 2 + 0.01), 1.22, nose + 1.52]);
  }
  detail.box(group, DARK, [width * 1.02, 0.16, 0.14], [0, 0.66, nose - 0.08]);
  detail.box(group, DARK, [width * 1.0, 0.14, 0.12], [0, 0.66, length / 2 + 0.04]);
  detail.tube(group, STEEL, 0.09, 0.4, [0, 0.72, nose - 0.2], 'x');
  detail.box(group, DARK, [0.5, 0.2, 0.2], [0, 0.72, nose - 0.2]);
  // Raised hood centre with latches, and a cowl vent.
  detail.box(group, paint, [width * 0.46, 0.05, 1.25], [0, 1.43, nose + 0.8]);
  for (const side of [-1, 1]) {
    detail.box(group, DARK, [0.05, 0.03, 0.12], [side * (width * 0.36), 1.41, nose + 0.5]);
  }
  detail.box(group, DARK, [width * 0.5, 0.02, 0.1], [0, 1.4, nose + 1.4]);
  // Jerry can, whip antenna, pioneer tools on the flank.
  detail.box(group, paint, [0.18, 0.46, 0.34], [width / 2 - 0.24, 1.15, length / 2 + 0.12]);
  detail.box(group, DARK, [0.08, 0.05, 0.1], [width / 2 - 0.24, 1.41, length / 2 + 0.12]);
  detail.tube(group, DARK, 0.012, 1.7, [-(width / 2 - 0.1), 2.1, length / 2 - 0.3], 'y');
  detail.box(group, WOOD, [0.04, 0.04, 0.9], [-(width / 2 + 0.04), 1.1, 0.75]);
  detail.box(group, STEEL, [0.04, 0.2, 0.16], [-(width / 2 + 0.04), 1.1, 0.26]);
  if (out.gunPivot) {
    // Ammunition box and spade grips on the pintle gun.
    detail.box(out.gunPivot, DARK, [0.2, 0.2, 0.3], [-0.2, -0.02, -0.05]);
    detail.box(out.gunPivot, STEEL, [0.26, 0.03, 0.03], [0, 0.0, 0.3]);
    detail.tube(out.gunPivot, STEEL, 0.045, 0.14, [0, 0.02, -1.36]);
  }
}

function tracked(detail, group, paint, length, width, out, tank) {
  const hullTop = tank ? 1.6 : 2.0;
  // Upper hull with a raked glacis and a sloped stern, and the belly between the tracks.
  detail.plate(
    group,
    paint,
    width - 0.06,
    tank
      ? [
          [-length / 2 + 0.05, 1.16],
          [-length / 2 + 1.5, 1.62],
          [length / 2 - 0.9, 1.62],
          [length / 2 - 0.05, 1.3],
          [length / 2 - 0.05, 1.16],
        ]
      : [
          [-length / 2 + 0.05, 1.2],
          [-length / 2 + 1.3, 2.04],
          [length / 2 - 0.3, 2.04],
          [length / 2 - 0.02, 1.7],
          [length / 2 - 0.02, 1.2],
        ],
  );
  detail.plate(group, paint, width - 1.25, [
    [-length / 2 + 0.02, 1.16],
    [-length / 2 + 0.55, 0.45],
    [length / 2 - 0.5, 0.45],
    [length / 2 - 0.02, 1.0],
    [length / 2 - 0.02, 1.16],
  ]);
  // Wedge turret.
  detail.plate(
    out.turret,
    paint,
    tank ? 2.56 : 1.76,
    tank
      ? [
          [-1.95, -0.3],
          [-1.2, 0.4],
          [1.9, 0.4],
          [2.4, 0.1],
          [2.4, -0.36],
          [-1.6, -0.38],
        ]
      : [
          [-1.5, -0.2],
          [-0.9, 0.3],
          [0.9, 0.3],
          [1.05, 0],
          [1.05, -0.28],
          [-1.3, -0.28],
        ],
  );
  for (const side of [-1, 1]) {
    // Side skirts in panels, mudguards front and rear.
    const skirt = (length * 0.9) / 5;
    for (let index = 0; index < 5; index++) {
      detail.box(
        group,
        paint,
        [0.06, 0.46, skirt - 0.06],
        [side * (width / 2 + 0.02), 0.95, -length * 0.45 + skirt * (index + 0.5)],
      );
    }
    detail.box(
      group,
      paint,
      [0.72, 0.06, 0.7],
      [side * (width / 2 - 0.31), 1.02, -length / 2 + 0.1],
      [0.7, 0, 0],
    );
    detail.box(
      group,
      RUBBER,
      [0.68, 0.4, 0.04],
      [side * (width / 2 - 0.31), 0.75, length / 2 + 0.05],
    );
    // Headlights behind guards, tail lights, exhausts.
    detail.box(
      group,
      HEADLIGHT,
      [0.2, 0.16, 0.06],
      [side * (width / 2 - 0.85), 1.5, -length / 2 + 0.55],
    );
    detail.box(
      group,
      DARK,
      [0.3, 0.03, 0.2],
      [side * (width / 2 - 0.85), 1.62, -length / 2 + 0.55],
    );
    detail.box(
      group,
      TAILLIGHT,
      [0.16, 0.1, 0.05],
      [side * (width / 2 - 0.6), 1.2, length / 2 + 0.03],
    );
    detail.tube(group, DARK, 0.11, 0.7, [side * (width / 2 - 0.45), 1.25, length / 2 - 0.2]);
    // Tool stowage along the fenders.
    detail.box(group, DARK, [0.5, 0.2, 0.9], [side * (width / 2 - 0.32), 1.28, length * 0.18]);
    detail.box(group, WOOD, [0.05, 0.05, 1.1], [side * (width / 2 - 0.5), 1.2, -length * 0.12]);
  }
  // Spare track links across the nose, tow shackles, engine-deck grilles.
  for (let index = 0; index < 6; index++) {
    detail.box(
      group,
      RUBBER,
      [0.3, 0.07, 0.2],
      [-0.9 + index * 0.36, tank ? 1.5 : 1.72, -length / 2 + 0.9],
      [0.5, 0, 0],
    );
  }
  for (const side of [-1, 1]) {
    detail.box(group, STEEL, [0.1, 0.16, 0.14], [side * 0.7, 0.9, -length / 2 - 0.02]);
    detail.box(group, STEEL, [0.1, 0.16, 0.14], [side * 0.7, 0.95, length / 2 + 0.02]);
  }
  for (let index = 0; index < 6; index++) {
    detail.box(
      group,
      DARK,
      [width * 0.5, 0.03, 0.09],
      [0, hullTop + 0.02, length / 2 - 1.5 + index * 0.18],
    );
  }
  if (tank) {
    // External fuel drums on the stern.
    for (const side of [-1, 1]) {
      detail.tube(group, paint, 0.3, 1.1, [side * 0.75, 1.55, length / 2 + 0.18], 'x');
      detail.box(group, DARK, [0.05, 0.66, 0.66], [side * 0.75, 1.55, length / 2 + 0.18]);
    }
  } else {
    // Troop door frame, vision blocks.
    detail.box(group, STEEL, [0.08, 0.2, 0.06], [0.45, 1.5, length / 2 + 0.06]);
    for (const side of [-1, 1]) {
      for (const positionZ of [0.4, 1.3, 2.2]) {
        detail.box(group, LENS, [0.03, 0.08, 0.2], [side * (width / 2 - 0.02), 1.86, positionZ]);
      }
    }
  }
  const turret = out.turret;
  const reach = tank ? 1.31 : 0.91;
  for (const side of [-1, 1]) {
    // Reactive armour tiles (tank) or appliqué plates, and smoke dischargers.
    for (let index = 0; index < (tank ? 5 : 3); index++) {
      detail.box(
        turret,
        paint,
        [0.08, tank ? 0.34 : 0.28, 0.42],
        [side * (reach + 0.03), 0.02, (tank ? -0.9 : -0.6) + index * 0.5],
      );
    }
    for (let index = 0; index < 4; index++) {
      detail.tube(
        turret,
        DARK,
        0.05,
        0.26,
        [
          side * (reach - 0.05 + index * 0.02),
          0.18 + (index % 2) * 0.12,
          (tank ? -1.25 : -0.85) - index * 0.03,
        ],
        'z',
      );
    }
  }
  // Stowage basket on the turret rear, gunner's sight, antennas.
  const rear = tank ? 2.5 : 1.15;
  detail.box(turret, DARK, [tank ? 2.0 : 1.4, 0.04, 0.5], [0, -0.2, rear]);
  detail.box(turret, DARK, [tank ? 2.0 : 1.4, 0.04, 0.04], [0, 0.2, rear + 0.24]);
  for (const side of [-1, 1]) {
    detail.box(turret, DARK, [0.04, 0.42, 0.04], [side * (tank ? 0.98 : 0.68), 0.0, rear + 0.24]);
    detail.box(turret, DARK, [0.04, 0.04, 0.5], [side * (tank ? 0.98 : 0.68), 0.2, rear]);
  }
  detail.box(turret, CANVAS, [tank ? 1.4 : 0.9, 0.26, 0.36], [0, -0.03, rear]);
  detail.box(turret, DARK, [0.3, 0.24, 0.34], [-0.55, tank ? 0.5 : 0.4, -0.55]);
  detail.box(turret, LENS, [0.22, 0.14, 0.02], [-0.55, tank ? 0.52 : 0.42, -0.73]);
  detail.tube(turret, DARK, 0.014, 2.2, [-(reach - 0.25), 1.4, tank ? 1.5 : 0.7], 'y');
  detail.tube(turret, DARK, 0.014, 1.5, [reach - 0.3, 1.05, tank ? 1.7 : 0.8], 'y');
  if (tank) {
    // Commander's machine gun on the cupola.
    detail.box(turret, DARK, [0.12, 0.14, 0.5], [0.6, 0.82, 0.25]);
    detail.tube(turret, DARK, 0.022, 0.8, [0.6, 0.84, -0.4]);
    detail.box(turret, DARK, [0.16, 0.16, 0.2], [0.76, 0.8, 0.2]);
    detail.tube(turret, DARK, 0.03, 0.2, [0.6, 0.7, 0.3], 'y');
  } else {
    // Missile launcher box on the turret flank.
    detail.box(turret, paint, [0.34, 0.36, 1.1], [reach + 0.3, 0.2, -0.1]);
    detail.box(turret, DARK, [0.3, 0.3, 0.04], [reach + 0.3, 0.2, -0.66]);
  }
  const pivot = out.gunPivot;
  const barrel = tank ? 4.4 : 2.6;
  if (tank) {
    // Thermal sleeve bands and a muzzle reference collar.
    for (const along of [0.25, 0.42, 0.75]) {
      detail.tube(pivot, DARK, 0.105, 0.14, [0, 0, -barrel * along]);
    }
    detail.tube(pivot, DARK, 0.12, 0.3, [0, 0, -barrel + 0.15]);
    detail.tube(pivot, DARK, 0.03, 1.2, [0.22, 0.05, -0.8]);
  } else {
    // Slotted muzzle brake on the autocannon, coaxial machine gun beside it.
    detail.tube(pivot, DARK, 0.07, 0.34, [0, 0, -barrel + 0.17]);
    detail.box(pivot, STEEL, [0.16, 0.03, 0.2], [0, 0, -barrel + 0.17]);
    detail.tube(pivot, DARK, 0.022, 1.0, [0.2, 0.04, -0.7]);
  }
}

function apc(detail, group, paint, length, width, out) {
  const nose = -length / 2;
  for (const side of [-1, 1]) {
    detail.box(group, HEADLIGHT, [0.22, 0.18, 0.06], [side * (width / 2 - 0.4), 1.55, nose - 0.62]);
    detail.box(group, DARK, [0.3, 0.03, 0.2], [side * (width / 2 - 0.4), 1.68, nose - 0.6]);
    detail.box(
      group,
      TAILLIGHT,
      [0.16, 0.1, 0.05],
      [side * (width / 2 - 0.3), 1.3, length / 2 + 0.03],
    );
    // Side hatch, vision blocks, stowage, wheel arches.
    detail.box(group, DARK, [0.04, 0.9, 0.8], [side * (width / 2 + 0.01), 1.3, 0.2]);
    detail.box(group, STEEL, [0.05, 0.06, 0.2], [side * (width / 2 + 0.03), 1.3, -0.1]);
    for (const positionZ of [-1.4, -0.7, 1.1, 1.8]) {
      detail.box(group, LENS, [0.03, 0.09, 0.22], [side * (width * 0.425 + 0.01), 2.12, positionZ]);
    }
    detail.box(group, CANVAS, [0.3, 0.3, 1.4], [side * (width * 0.425 + 0.16), 1.95, 1.4]);
    detail.box(group, WOOD, [0.05, 0.05, 1.2], [side * (width / 2 + 0.04), 1.7, -1.2]);
    detail.tube(group, DARK, 0.09, 0.9, [side * (width / 2 - 0.2), 1.95, length / 2 - 0.6]);
  }
  // Trim vane on the bow, tow hooks, antenna, engine grille.
  detail.box(group, paint, [width * 0.8, 0.05, 0.9], [0, 1.72, nose - 0.4], [0.6, 0, 0]);
  for (const side of [-1, 1]) {
    detail.box(group, STEEL, [0.1, 0.16, 0.14], [side * 0.8, 0.85, nose - 0.75]);
  }
  for (let index = 0; index < 5; index++) {
    detail.box(group, DARK, [1.0, 0.03, 0.09], [-0.5, 2.37, 1.6 + index * 0.18]);
  }
  detail.tube(group, DARK, 0.014, 2.2, [width * 0.35, 3.4, length / 2 - 1.0], 'y');
  detail.box(out.turret, LENS, [0.22, 0.12, 0.02], [0.3, 0.1, -0.66]);
  detail.box(out.turret, DARK, [0.3, 0.2, 0.3], [0.3, 0.33, -0.3]);
  for (let index = 0; index < 3; index++) {
    detail.tube(out.turret, DARK, 0.045, 0.24, [-0.62, 0.05 + index * 0.1, -0.55]);
  }
  detail.tube(out.gunPivot, DARK, 0.075, 0.2, [0, 0, -1.5]);
}

function transportHeli(detail, group, paint) {
  // Rotor mast and hub, twin exhausts, intake screens on the engine housing.
  detail.tube(group, DARK, 0.14, 0.5, [0, 3.3, -0.6], 'y');
  detail.tube(group, STEEL, 0.3, 0.1, [0, 3.38, -0.6], 'y');
  for (const side of [-1, 1]) {
    detail.tube(group, DARK, 0.16, 0.7, [side * 0.55, 2.95, 1.25], 'z', 0.2);
    detail.box(group, DARK, [0.04, 0.36, 0.9], [side * 0.71, 2.9, -1.3]);
    // Door rails and steps, wheel-less skid fairings, position lights.
    detail.box(group, DARK, [0.06, 0.05, 3.4], [side * 1.2, 0.72, -0.4]);
    detail.box(group, STEEL, [0.3, 0.04, 0.9], [side * 1.3, 0.4, -1.4]);
    detail.box(group, DARK, [0.1, 0.1, 0.3], [side * 1.15, 0.14, -3.25], [0.5, 0, 0]);
    detail.box(group, side < 0 ? BEACON : HEADLIGHT, [0.06, 0.06, 0.1], [side * 1.2, 1.7, 1.2]);
    // Aft cabin windows.
    detail.box(group, LENS, [0.03, 0.5, 0.7], [side * 1.23, 1.9, 1.75]);
  }
  // Nose: landing light, pitot tubes, wire cutter.
  detail.tube(group, HEADLIGHT, 0.12, 0.06, [0, 0.7, -4.68]);
  for (const side of [-1, 1]) {
    detail.tube(group, STEEL, 0.015, 0.4, [side * 0.5, 0.95, -4.8]);
  }
  detail.box(group, STEEL, [0.04, 0.5, 0.3], [0, 2.95, -3.6], [0.6, 0, 0]);
  // Tail: fin cap, tail skid, gearbox, anti-collision beacon, whip antennas.
  detail.box(group, paint, [0.14, 0.3, 0.7], [0, 3.75, 7.7]);
  detail.box(group, DARK, [0.05, 0.6, 0.05], [0, 1.75, 7.3], [0.6, 0, 0]);
  detail.box(group, DARK, [0.26, 0.26, 0.3], [0.1, 3.0, 7.75]);
  detail.box(group, BEACON, [0.1, 0.1, 0.1], [0, 3.95, 7.7]);
  detail.box(group, BEACON, [0.1, 0.08, 0.1], [0, 0.18, -1.0]);
  detail.tube(group, DARK, 0.012, 1.3, [0, 2.9, 3.6], 'y');
  detail.box(group, DARK, [0.03, 0.03, 2.2], [0.3, 2.55, 4.4]);
}

function gunship(detail, group, paint, out) {
  // Engine nacelles with intakes and exhaust diffusers.
  for (const side of [-1, 1]) {
    detail.tube(group, paint, 0.32, 2.2, [side * 0.62, 2.55, 1.1]);
    detail.tube(group, DARK, 0.26, 0.1, [side * 0.62, 2.55, -0.02]);
    detail.tube(group, DARK, 0.22, 0.5, [side * 0.78, 2.6, 2.35], 'z', 0.3);
    // Rocket pod faces, missile rails on the wingtips, pylons.
    detail.tube(group, STEEL, 0.19, 0.04, [side * 1.6, 1.5, -0.11]);
    for (let index = 0; index < 4; index++) {
      detail.tube(group, DARK, 0.05, 1.3, [
        side * (1.95 + (index % 2) * 0.14),
        1.62 - Math.floor(index / 2) * 0.16,
        0.5,
      ]);
    }
    detail.box(group, DARK, [0.3, 0.05, 0.9], [side * 2.02, 1.72, 0.55]);
    detail.box(group, paint, [0.08, 0.26, 0.5], [side * 1.6, 1.68, 0.6]);
    detail.box(group, side < 0 ? BEACON : HEADLIGHT, [0.06, 0.06, 0.1], [side * 1.95, 1.8, 0.6]);
    // Armour plates beside the cockpits.
    detail.box(group, paint, [0.05, 0.36, 1.0], [side * 0.66, 1.52, -2.7]);
    detail.box(group, paint, [0.05, 0.36, 1.0], [side * 0.66, 1.52, -0.95]);
  }
  // Mast, sensor turret on the nose, chin gun fairing.
  detail.tube(group, DARK, 0.13, 0.45, [0, 3.2, 0.7], 'y');
  detail.tube(group, STEEL, 0.28, 0.1, [0, 3.36, 0.7], 'y');
  detail.tube(group, DARK, 0.2, 0.3, [0, 0.72, -4.75], 'y');
  detail.box(group, LENS, [0.18, 0.12, 0.03], [0, 0.72, -4.96]);
  detail.box(group, DARK, [0.5, 0.2, 0.9], [0, 0.6, -3.7]);
  // Tail: wheel, fin tip, beacon, antennas.
  detail.box(group, DARK, [0.06, 0.6, 0.06], [0, 1.45, 6.9], [0.4, 0, 0]);
  detail.tube(group, RUBBER, 0.16, 0.1, [0, 1.15, 7.05], 'x');
  detail.box(group, paint, [0.12, 0.26, 0.7], [0, 3.5, 7.95]);
  detail.box(group, BEACON, [0.1, 0.1, 0.1], [0, 3.68, 7.95]);
  detail.tube(group, DARK, 0.012, 1.2, [0, 2.8, 3.8], 'y');
  // Shroud and feed chute on the rotary gun.
  detail.tube(out.gunPivot, DARK, 0.085, 0.3, [0, -0.05, -0.25]);
  detail.tube(out.gunPivot, STEEL, 0.07, 0.05, [0, -0.05, -0.98]);
  detail.box(out.turret, DARK, [0.14, 0.3, 0.2], [0.18, 0.2, 0.1]);
}

export function detailVehicle(type, out, paint, definition) {
  const detail = new Detail();
  const group = out.group;
  if (type === 'truck' || type === 'transport') {
    truck(detail, group, paint, definition.len, definition.wid, type === 'transport');
  } else if (type === 'jeep' || type === 'mjeep') {
    jeep(detail, group, paint, definition.len, definition.wid, out);
  } else if (type === 'ifv' || type === 'tank') {
    tracked(detail, group, paint, definition.len, definition.wid, out, type === 'tank');
  } else if (type === 'apc') {
    apc(detail, group, paint, definition.len, definition.wid, out);
  } else if (type === 'heli') {
    transportHeli(detail, group, paint);
  } else if (type === 'gunship') {
    gunship(detail, group, paint, out);
  }
  detail.finish();
}
