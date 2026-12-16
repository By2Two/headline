import * as THREE from 'three';
import { diskTilt, flightModel } from '../../shared/helicopter.js';

import {
  Parts,
  teams,
  black,
  graphite,
  steel,
  rubber,
  ivory,
  amber,
  red,
  green,
  light,
  glazing,
} from './vehicleParts.js';

// Stations: longitudinal position, half-beam, keel, window sill, eave, crown.
// The cuts for the doors and windshield are part of the hull itself.
const carrier = [
  [-5.18, 0.32, 1.01, 1.16, 1.32, 1.37],
  [-4.88, 0.88, 0.77, 1.26, 1.78, 1.89],
  [-4.22, 1.16, 0.59, 1.28, 2.26, 2.53],
  [-3.88, 1.23, 0.55, 1.28, 2.36, 2.65],
  [-2.68, 1.27, 0.53, 1.28, 2.38, 2.68],
  [-2.28, 1.28, 0.53, 0.82, 2.37, 2.68],
  [1.16, 1.28, 0.53, 0.82, 2.37, 2.68],
  [1.49, 1.23, 0.58, 1.26, 2.32, 2.64],
  [2.13, 1.06, 0.91, 1.36, 2.27, 2.52],
  [2.95, 0.57, 1.54, 1.78, 2.23, 2.41],
  [4.48, 0.36, 1.84, 2, 2.26, 2.39],
  [6.65, 0.22, 2.06, 2.17, 2.37, 2.45],
  [7.88, 0.15, 2.22, 2.28, 2.43, 2.51],
];
const tandem = [
  [-5.28, 0.21, 0.94, 1.07, 1.19, 1.29],
  [-4.74, 0.49, 0.8, 1.17, 1.36, 1.48],
  [-4.12, 0.56, 0.78, 1.43, 1.6, 1.71],
  [-3.25, 0.64, 0.74, 1.51, 2.29, 2.47],
  [-2.22, 0.66, 0.68, 1.52, 2.34, 2.53],
  [-1.56, 0.68, 0.67, 1.78, 2.59, 2.82],
  [-0.37, 0.73, 0.68, 1.8, 2.61, 2.83],
  [0.31, 0.87, 0.65, 1.58, 2.41, 2.74],
  [1.65, 0.91, 0.72, 1.5, 2.39, 2.67],
  [2.53, 0.74, 1.08, 1.59, 2.25, 2.48],
  [3.32, 0.42, 1.53, 1.84, 2.19, 2.34],
  [6.42, 0.21, 1.92, 2.1, 2.26, 2.33],
  [7.95, 0.14, 2.07, 2.15, 2.29, 2.36],
];
function section([z, w, bottom, sill, eave, top]) {
  return [
    [0, bottom, z],
    [w * 0.68, bottom + 0.05, z],
    [w * 0.98, sill, z],
    [w, eave, z],
    [w * 0.72, top - 0.035, z],
    [0, top, z],
    [-w * 0.72, top - 0.035, z],
    [-w, eave, z],
    [-w * 0.98, sill, z],
    [-w * 0.68, bottom + 0.05, z],
  ];
}

function hull(body, glass, paint, attack) {
  const rings = (attack ? tandem : carrier).map(section);
  const windows = attack ? [2, 3, 4, 5] : [0, 1, 2, 3, 7];
  for (let i = 0; i < rings.length - 1; i++) {
    const a = rings[i],
      b = rings[i + 1];
    for (let j = 0; j < a.length; j++) {
      const k = (j + 1) % a.length;
      const side = j === 2 || j === 7;
      const roof = j === 4 || j === 5;
      if (!attack && i === 5 && side) continue;
      const clear =
        windows.includes(i) &&
        (side || ((j === 3 || j === 6) && i !== 7) || (roof && (attack || i < 3)));
      const shade =
        j === 0 || j === 9
          ? paint.dark
          : j === 1 || j === 8
            ? paint.panel
            : roof
              ? paint.light
              : paint.base;
      (clear ? glass : body).face(shade, a[j], a[k], b[k], b[j]);
    }
    if (windows.includes(i)) {
      for (const j of [2, 3, 7, 8]) body.rod(black, a[j], b[j], 0.029);
      if (!attack && i < 3) body.rod(graphite, a[5], b[5], 0.034);
    }
  }
  for (const i of attack ? [2, 4, 6] : [0, 3, 4, 7, 8]) {
    const ring = rings[i];
    for (let j = 2; j < 8; j++) body.rod(graphite, ring[j], ring[j + 1], 0.037);
  }
  // Wrap contrasting identification bands around the taper, including its underside.
  const from = rings.at(-3),
    to = rings.at(-2);
  const bandPoint = (j, t) => {
    const [x, y, z] = from[j].map((value, k) => value + (to[j][k] - value) * t);
    return [x * 1.035, y + (j < 2 || j === 9 ? -0.009 : 0.009), z];
  };
  for (const [start, end, color] of [
    [0.22, 0.33, paint.dark],
    [0.34, 0.41, ivory],
    [0.47, 0.52, ivory],
  ]) {
    for (let j = 0; j < from.length; j++) {
      const k = (j + 1) % from.length;
      body.face(
        color,
        bandPoint(j, start),
        bandPoint(k, start),
        bandPoint(k, end),
        bandPoint(j, end),
      );
    }
  }
  for (const ring of [rings[0], rings.at(-1)]) {
    for (let j = 1; j < 9; j++) body.face(paint.panel, ring[0], ring[j], ring[j + 1]);
  }
}

// Thin vector markings follow the sides of the tapered tail.
function markings(body, attack, side) {
  const masks = attack ? [0x3f, 0x07] : [0x5b, 0x66];
  const lines = [
    [0, 0, 1, 0],
    [1, 0, 1, 1],
    [1, 1, 1, 2],
    [0, 2, 1, 2],
    [0, 1, 0, 2],
    [0, 0, 0, 1],
    [0, 1, 1, 1],
  ];
  const point = (x, y) => [side * 0.078, 3.56 - y * 0.16, 7.66 + side * x * 0.15];
  masks.forEach((mask, i) =>
    lines.forEach(([x, y, u, v], bit) => {
      if (mask & (1 << bit)) {
        const offset = i * 1.52 - 1.26;
        body.rod(ivory, point(offset + x, y), point(offset + u, v), 0.02, 0.02, 6);
      }
    }),
  );
}

function tail(body, lights, paint, attack) {
  const fin = (color, outline) =>
    body.slab(
      color,
      outline.map(([z, y]) => [-0.071, y, z]),
      [0.142, 0, 0],
    );
  fin(paint.base, [
    [6.66, 2.13],
    [7.43, 3.88],
    [8.1, 3.88],
    [8.04, 2.18],
    [7.65, 1.99],
  ]);
  fin(paint.dark, [
    [7.43, 3.88],
    [7.48, 4.02],
    [8.11, 4.02],
    [8.1, 3.88],
  ]);
  fin(amber, [
    [7.35, 3.69],
    [7.43, 3.88],
    [8.1, 3.88],
    [8.09, 3.69],
  ]);
  lights.box(red, [0, 4.045, 7.82], [0.105, 0.065, 0.14]);
  for (const side of [-1, 1]) {
    markings(body, attack, side);
    const span = attack ? 1.46 : 1.08;
    const y = attack ? 2.12 : 2.28;
    body.slab(
      paint.panel,
      [
        [0, y, 5.62],
        [side * span, y + 0.08, 6.03],
        [side * span, y + 0.08, 6.5],
        [0, y, 6.42],
      ],
      [0, 0.078, 0],
    );
    body.box(amber, [side * span, y + 0.12, 6.26], [0.1, 0.082, 0.48]);
  }
  body.rod(graphite, [-0.14, 2.79, 7.7], [0.26, 2.79, 7.7], 0.145, 0.105);
  body.rod(black, [0, 2.1, 7.23], [0, 1.64, 7.84], 0.034);
}

function engines(body, paint, attack) {
  const y = attack ? 2.21 : 2.72;
  const offset = attack ? 0.86 : 0.53;
  const start = attack ? -0.03 : -1.98;
  const r = attack ? 0.405 : 0.33;
  for (const s of [-1, 1]) {
    const x = s * offset;
    const end = attack ? 2.06 : 1.13;
    body.rod(paint.panel, [x, y, start], [x, y, start + 0.47], r * 0.78, r, 14);
    body.rod(paint.base, [x, y, start + 0.47], [x, y, end], r, r * 0.9, 14);
    body.rod(black, [x, y, start - 0.018], [x, y, start], r * 0.66);
    for (let j = -2; j <= 2; j++) {
      body.box(
        graphite,
        [x + j * r * 0.2, y, start - 0.025],
        [0.021, r * (1.19 - 0.08 * Math.abs(j)), 0.02],
      );
    }
    const exit = [x + s * 0.19, y + 0.055, end + 0.58];
    body.rod(graphite, [x, y, end - 0.1], exit, r * 0.84, r * 0.69, 14);
    body.rod(black, exit, [exit[0], exit[1], exit[2] + 0.024], r * 0.59);
    for (let j = 0; j < 7; j++)
      body.box(
        black,
        [x + s * r * 0.93, y, end - 0.64 + j * 0.085],
        [0.032, r * 0.61, 0.041],
        0.25,
      );
  }
}

function cabin(body, lights, seats, attack) {
  for (const [i, [x, y, z]] of seats.entries()) {
    const base = y - 0.18;
    body.box(graphite, [x, base - 0.17, z], [0.37, 0.3, 0.39]);
    body.box(black, [x, base, z], [0.52, 0.105, 0.47]);
    body.box(graphite, [x, base + 0.3, z + 0.23], [0.5, 0.64, 0.09], 0.105);
    for (const side of [-1, 1])
      body.box(0x55543e, [x + side * 0.15, base + 0.32, z + 0.165], [0.053, 0.55, 0.02], 0.105);
    if (i > 1) continue;
    const panelY = y + 0.16;
    const panelZ = z - 0.63;
    body.box(black, [x, panelY, panelZ], [0.85, 0.32, 0.18]);
    body.box(graphite, [x, panelY + 0.17, panelZ], [0.9, 0.038, 0.26]);
    for (const side of [-1, 1]) {
      const center = x + side * 0.192;
      body.box(0x111817, [center, panelY, panelZ + 0.098], [0.31, 0.224, 0.023]);
      lights.box(0x19534e, [center, panelY, panelZ + 0.112], [0.26, 0.18, 0.005]);
      for (let j = -2; j <= 2; j++) {
        lights.box(
          0x77daa6,
          [center, panelY + j * 0.03, panelZ + 0.117],
          [j === 0 ? 0.18 : 0.06, 0.006, 0.003],
        );
      }
      for (let j = 0; j < 4; j++)
        lights.box(
          j === 0 ? amber : green,
          [center - 0.084 + j * 0.055, panelY - 0.126, panelZ + 0.102],
          [0.019, 0.013, 0.01],
        );
    }
    body.rod(black, [x, base, z - 0.29], [x, y + 0.12, z - 0.36], 0.029);
    body.rod(graphite, [x, y + 0.12, z - 0.36], [x, y + 0.21, z - 0.36], 0.044);
  }
  if (attack) body.box(black, [0, 1.01, -1.93], [1, 0.09, 3.91]);
  else body.box(graphite, [0, 0.775, -1.43], [2.4, 0.09, 5.2]);
}

function carrierGear(body, lights, paint) {
  for (const s of [-1, 1]) {
    const x = s * 1.22;
    body.rod(graphite, [x, 0.077, -3.38], [x, 0.077, 1.72], 0.077);
    body.rod(graphite, [x, 0.077, -3.38], [x, 0.29, -3.93], 0.077, 0.047);
    body.rod(steel, [x, 0.077, 1.72], [x, 0.127, 1.97], 0.077, 0.065);
    for (const z of [-2.49, 0.92]) {
      body.rod(paint.dark, [s * 0.67, 0.65, z], [x, 0.08, z + 0.12], 0.092, 0.067);
      body.rod(steel, [s * 1.08, 0.96, z], [x, 0.08, z + 0.12], 0.046);
      body.box(black, [x, 0.089, z + 0.12], [0.175, 0.145, 0.21]);
    }
    // Open bay, tracks for the sliding panels, folded steps and hand rails.
    for (const z of [-2.28, 1.16]) {
      body.rod(paint.dark, [s * 1.245, 0.78, z], [s * 1.28, 2.4, z], 0.063);
      body.rod(steel, [s * 1.32, 1.08, z], [s * 1.32, 1.71, z], 0.026);
    }
    body.box(graphite, [s * 1.265, 2.39, -0.31], [0.077, 0.092, 4.15]);
    body.box(black, [s * 1.225, 0.81, -0.56], [0.106, 0.073, 3.47]);
    for (const z of [-1.77, 0.69])
      body.rod(graphite, [s * 1.12, 0.79, z], [s * 1.38, 0.49, z], 0.038);
    body.box(paint.dark, [s * 1.34, 0.49, -0.53], [0.35, 0.065, 2.75]);
    for (let j = 0; j < 12; j++)
      body.box(steel, [s * 1.36, 0.527, -1.79 + j * 0.226], [0.26, 0.012, 0.032]);
    body.box(black, [s * 1.24, 1.2, -2.98], [0.06, 0.06, 0.27]);
    lights.box(s < 0 ? red : green, [s * 1.3, 2.39, 1.12], [0.096, 0.089, 0.14]);
    body.rod(black, [s * 0.52, 1.08, -4.91], [s * 0.52, 1.08, -5.03], 0.123);
    lights.rod(ivory, [s * 0.52, 1.08, -5.03], [s * 0.52, 1.08, -5.041], 0.097);
  }
}

function tandemGear(body, lights, paint) {
  for (const s of [-1, 1]) {
    // Swept roots and clipped tips.
    body.slab(
      paint.base,
      [
        [s * 0.63, 1.69, -0.55],
        [s * 2.48, 1.56, 0.13],
        [s * 2.48, 1.56, 0.73],
        [s * 0.63, 1.69, 0.81],
      ],
      [0, 0.117, 0],
    );
    body.box(paint.dark, [s * 2.48, 1.69, 0.42], [0.068, 0.3, 0.63]);
    lights.box(s < 0 ? red : green, [s * 2.51, 1.73, 0.16], [0.072, 0.068, 0.13]);
    body.rod(paint.panel, [s * 1.72, 1.35, -0.43], [s * 1.72, 1.35, 1.01], 0.23, 0.205, 12);
    body.rod(graphite, [s * 1.72, 1.35, -0.44], [s * 1.72, 1.35, -0.46], 0.196);
    body.box(graphite, [s * 1.72, 1.57, 0.32], [0.12, 0.19, 0.44]);
    body.rod(graphite, [s * 0.68, 1.09, -0.66], [s * 1.14, 0.33, -1.02], 0.074);
    body.rod(steel, [s * 0.71, 1.01, -1.31], [s * 1.14, 0.33, -1.02], 0.04);
    body.rod(rubber, [s * 1.09, 0.33, -1.02], [s * 1.32, 0.33, -1.02], 0.33, 0.33, 18);
    body.rod(steel, [s * 1.32, 0.33, -1.02], [s * 1.34, 0.33, -1.02], 0.174);
    body.rod(black, [s * 1.34, 0.33, -1.02], [s * 1.36, 0.33, -1.02], 0.083);
    body.rod(graphite, [s * 0.17, 1.96, 5.42], [s * 0.06, 0.19, 5.83], 0.052);
    body.rod(steel, [s * 0.19, 1.99, 6.18], [s * 0.06, 0.19, 5.83], 0.038);
    body.rod(paint.panel, [s * 0.52, 1.25, -3.76], [s * 0.71, 1.31, -0.19], 0.09, 0.16);
    body.rod(black, [s * 0.23, 1.12, -5.16], [s * 0.23, 1.12, -5.32], 0.103);
    lights.rod(ivory, [s * 0.23, 1.12, -5.32], [s * 0.23, 1.12, -5.33], 0.076);
  }
  body.rod(rubber, [-0.08, 0.19, 5.83], [0.08, 0.19, 5.83], 0.19, 0.19, 16);
  body.rod(steel, [-0.09, 0.19, 5.83], [0.09, 0.19, 5.83], 0.093);
}

// Cache rigid parts only. Each helicopter owns its animation and opacity.
const templates = new Map();
function buildTemplate(type, team, seats) {
  const attack = type === 'gunship';
  const paint = teams[team] ?? teams[1];
  const body = new Parts(),
    glass = new Parts(),
    lights = new Parts();
  hull(body, glass, paint, attack);
  engines(body, paint, attack);
  tail(body, lights, paint, attack);
  cabin(body, lights, seats, attack);
  if (attack) tandemGear(body, lights, paint);
  else carrierGear(body, lights, paint);
  const mast = attack ? 0.24 : -0.6;
  body.rod(paint.dark, [0, 2.52, mast], [0, 3.06, mast], 0.48, 0.26);
  body.rod(steel, [0, 3, mast], [0, 3.37, mast], 0.111);
  body.rod(graphite, [0, 3.14, mast], [0, 3.19, mast], 0.235);
  const hub = new Parts(),
    blades = new Parts(),
    fan = new Parts();
  const radius = flightModel(type).radius;
  hub.rod(steel, [0, -0.08, 0], [0, 0.095, 0], 0.25);
  hub.rod(paint.dark, [0, 0.095, 0], [0, 0.16, 0], 0.218, 0.13);
  const count = attack ? 4 : 5;
  for (let i = 0; i < count; i++) {
    const angle = (i * Math.PI * 2) / count;
    const point = (r, x = 0, y = 0) => [
      r * Math.sin(angle) + x * Math.cos(angle),
      y,
      r * Math.cos(angle) - x * Math.sin(angle),
    ];
    hub.rod(graphite, point(0.13), point(0.72), 0.087, 0.061);
    hub.rod(steel, point(0.25, 0.09, -0.14), point(0.58, 0.075), 0.024);
    blades.slab(
      black,
      [
        point(0.64, -0.11),
        point(0.64, 0.11),
        point(radius - 0.45, 0.17),
        point(radius - 0.17, 0.09),
        point(radius - 0.17, -0.22),
        point(radius - 0.45, -0.15),
      ],
      [0, 0.037, 0],
    );
    blades.slab(
      amber,
      [
        point(radius - 0.17, -0.22),
        point(radius - 0.17, 0.09),
        point(radius, 0.04),
        point(radius, -0.27),
      ],
      [0, 0.037, 0],
    );
  }
  fan.rod(steel, [-0.04, 0, 0], [0.084, 0, 0], 0.097);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const pos = (r) => [0, r * Math.cos(a), r * Math.sin(a)];
    fan.rod(black, pos(0.06), pos(0.74), 0.062, 0.05, 6);
    fan.rod(ivory, pos(0.74), pos(0.83), 0.05, 0.047, 6);
  }
  const parts = {
    shell: body.mesh(),
    glass: glass.mesh(glazing),
    lights: lights.mesh(light),
    hub: hub.mesh(),
    blades: blades.mesh(),
    fan: fan.mesh(),
    disc: rotorBlur(radius, count),
    mast,
  };
  if (attack) {
    const chin = new Parts(),
      pivot = new Parts();
    chin.rod(graphite, [0, 0.22, 0], [0, -0.11, 0], 0.27, 0.185);
    pivot.rod(black, [0, -0.05, 0], [0, -0.05, -1.05], 0.103, 0.058);
    pivot.rod(steel, [0, -0.05, -0.87], [0, -0.05, -0.94], 0.08);
    parts.chin = chin.mesh();
    parts.pivot = pivot.mesh();
  }
  return parts;
}

// Angular streaks and narrow tip rings soften the transition to high RPM.
function rotorBlur(radius, count) {
  const size = 128;
  const pixels = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const u = ((x + 0.5) / size) * 2 - 1,
        v = ((y + 0.5) / size) * 2 - 1;
      const r = Math.hypot(u, v);
      const streak = (0.5 + 0.5 * Math.cos(Math.atan2(v, u) * count - r * 0.42)) ** 3;
      const tip = r > 0.972;
      pixels.set(
        [
          tip ? 203 : 23,
          tip ? 154 : 31,
          tip ? 68 : 34,
          r < 0.09 ? 0 : 45 + streak * 102 + (tip ? 47 : 0),
        ],
        (y * size + x) * 4,
      );
    }
  const map = new THREE.DataTexture(pixels, size, size);
  map.needsUpdate = true;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearFilter;
  const disc = new THREE.Mesh(
    new THREE.CircleGeometry(radius, 72),
    new THREE.MeshBasicMaterial({
      map,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  disc.rotation.x = -Math.PI / 2;
  return disc;
}

export function buildHelicopter(out, team, seats) {
  const key = out.type + team;
  if (!templates.has(key)) templates.set(key, buildTemplate(out.type, team, seats));
  const parts = templates.get(key);
  out.group.add(parts.shell.clone(), parts.glass.clone(), parts.lights.clone());
  out.rotor = new THREE.Group();
  out.rotor.position.set(0, 3.35, parts.mast);
  out.blades = parts.blades.clone();
  out.disc = parts.disc.clone();
  out.disc.material = parts.disc.material.clone();
  out.rotor.add(parts.hub.clone(), out.blades, out.disc);
  out.tailRotor = parts.fan.clone();
  out.tailRotor.position.set(0.27, 2.79, 7.7);
  out.group.add(out.rotor, out.tailRotor);
  if (parts.chin) {
    out.turret = parts.chin.clone();
    out.turret.position.set(0, 0.7, -3.9);
    out.gunPivot = parts.pivot.clone();
    out.gunTip = new THREE.Object3D();
    out.gunTip.position.set(0, -0.05, -1.05);
    out.gunPivot.add(out.gunTip);
    out.turret.add(out.gunPivot);
    out.group.add(out.turret);
  }
  return out;
}

export function animateHelicopter(model, state, dt) {
  const power = state.rotor || 0;
  const angle = ((power * flightModel(model.type).rpm * Math.PI) / 30) * dt;
  model.rotor.rotation.x = diskTilt(state.pitch || 0);
  model.rotor.rotation.y += angle;
  model.tailRotor.rotation.x += angle * 3.6;
  model.blades.visible = power < 0.68;
  model.disc.material.opacity = 0.58 * THREE.MathUtils.smoothstep(power, 0.38, 0.83);
}
