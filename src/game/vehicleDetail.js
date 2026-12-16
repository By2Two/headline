import * as THREE from 'three';
import {
  Parts,
  teams,
  black,
  graphite,
  rubber,
  steel,
  ivory,
  amber,
  red,
  light,
  glazing,
} from './vehicleParts.js';

const sides = [-1, 1];
const lens = 0x233e46,
  canvas = 0x484a39,
  leather = 0x393732;
const windows = glazing.clone();
windows.side = THREE.DoubleSide;
windows.opacity = 0.27;

// Connect hexagonal stations along Z. Each has independent shoulder width,
// roof width and slope, so the silhouette survives at any viewing distance.
function shell(part, paint, stations, cabin) {
  let last;
  for (const [z, w, bottom, belt, top, cap] of stations) {
    const ring = [
      [-w * 0.75, bottom, z],
      [w * 0.75, bottom, z],
      [w, belt, z],
      [cap, top, z],
      [-cap, top, z],
      [-w, belt, z],
    ];
    if (last) {
      for (let i = 0; i < 6; i++) {
        if (i === 3 && cabin && last[i][2] === cabin.start && z === cabin.end) {
          // Leave a recessed floor under the seats and keep both deck edges.
          for (const s of sides) {
            const k = s > 0 ? 3 : 4;
            const a = [s * cabin.width, top, cabin.start];
            const b = [s * cabin.width, top, z];
            part.face(paint.light, last[k], ring[k], b, a);
            part.face(paint.dark, a, b, [b[0], cabin.floor, z], [a[0], cabin.floor, cabin.start]);
          }
          for (const edge of [cabin.start, z]) {
            part.face(
              paint.dark,
              [-cabin.width, top, edge],
              [cabin.width, top, edge],
              [cabin.width, cabin.floor, edge],
              [-cabin.width, cabin.floor, edge],
            );
          }
          part.box(
            graphite,
            [0, cabin.floor - 0.03, (cabin.start + z) / 2],
            [2 * cabin.width, 0.06, z - cabin.start],
          );
          continue;
        }
        const j = (i + 1) % 6;
        part.face(
          [paint.dark, paint.panel, paint.base, paint.light, paint.base, paint.panel][i],
          last[i],
          last[j],
          ring[j],
          ring[i],
        );
      }
    } else seal(ring);
    last = ring;
  }
  seal(last);
  function seal(ring) {
    for (let i = 1; i < ring.length - 1; i++) part.face(paint.panel, ring[0], ring[i], ring[i + 1]);
  }
}

function chevron(part, x, y, z, size, side) {
  for (const dir of sides) {
    part.rod(
      ivory,
      [side * x, y + dir * size, z + size * 0.6],
      [side * x, y, z - size * 0.6],
      size * 0.16,
      size * 0.16,
      5,
    );
  }
}

function seat(part, [x, y, z]) {
  part.box(black, [x, y - 0.24, z], [0.4, 0.34, 0.4]);
  part.box(leather, [x, y - 0.066, z], [0.54, 0.13, 0.5]);
  part.box(leather, [x, y + 0.224, z + 0.254], [0.51, 0.56, 0.11], 0.1);
  for (const s of sides)
    part.box(canvas, [x + s * 0.184, y + 0.228, z + 0.192], [0.065, 0.49, 0.028], 0.1);
}

function controls(model) {
  const { body, lamps, seats, paint } = model;
  const [x, y, z] = seats[0];
  const panelZ = z - 0.61;
  body.box(black, [x, y + 0.19, panelZ], [0.74, 0.28, 0.15]);
  body.box(graphite, [x, y + 0.34, panelZ], [0.81, 0.046, 0.24]);
  for (let i = -2; i <= 2; i++) {
    const cx = x + i * 0.133;
    const r = i === 0 ? 0.073 : 0.05;
    body.rod(steel, [cx, y + 0.21, panelZ + 0.078], [cx, y + 0.21, panelZ + 0.09], r, r, 16);
    body.rod(black, [cx, y + 0.21, panelZ + 0.09], [cx, y + 0.21, panelZ + 0.093], r * 0.84);
    lamps.rod(
      0xbbe8ba,
      [cx, y + 0.21, panelZ + 0.096],
      [cx + i * 0.012, y + 0.21 + r * 0.61, panelZ + 0.096],
      0.004,
    );
  }
  body.box(paint.dark, [0, y + 0.11, panelZ - 0.024], [0.29, 0.25, 0.18]);
  for (let i = 0; i < 4; i++)
    lamps.box(
      i === 0 ? amber : 0x7eac8e,
      [-0.09 + i * 0.06, y + 0.14, panelZ + 0.072],
      [0.036, 0.026, 0.013],
    );
  const wheel = new Parts();
  wheel.add(new THREE.TorusGeometry(0.176, 0.019, 6, 24), rubber);
  for (let j = 0; j < 3; j++) {
    const angle = (j * 2 * Math.PI) / 3;
    wheel.rod(graphite, [0, 0, 0], [Math.sin(angle) * 0.17, -Math.cos(angle) * 0.17, 0], 0.015);
  }
  wheel.rod(black, [0, 0, -0.08], [0, 0, 0.026], 0.048);
  const pivot = new THREE.Group();
  pivot.position.set(x, y + 0.155, z - 0.388);
  pivot.rotation.x = -0.45;
  model.steerWheel = wheel.mesh();
  pivot.add(model.steerWheel);
  model.group.add(pivot);
  body.rod(graphite, [x, y - 0.08, panelZ], [x, y + 0.155, z - 0.388], 0.037);
}

function cabDoor(model, side, index, start, end, bottom, sill, roof) {
  const { paint } = model;
  const panel = new Parts();
  const length = end - start;
  const h = sill - bottom;
  panel.box(paint.base, [0, h / 2, length / 2], [0.076, h, length]);
  panel.box(paint.panel, [side * 0.048, h * 0.46, length / 2], [0.022, h * 0.55, length * 0.85]);
  panel.box(black, [side * 0.071, h - 0.085, length - 0.19], [0.052, 0.035, 0.19]);
  for (const y of [0.1, h - 0.1])
    panel.box(paint.dark, [side * 0.056, y, 0.052], [0.042, 0.05, 0.12]);
  if (index === 0 || index === 1) chevron(panel, 0.066, h * 0.44, length * 0.47, 0.115, side);
  const g = new THREE.Group();
  g.position.set(side * model.sideX, bottom, start);
  if (roof) {
    for (const z of [0, length])
      panel.box(paint.dark, [0, (roof + sill) / 2 - bottom, z], [0.057, roof - sill, 0.046]);
    const pane = new Parts();
    pane.face(
      0xffffff,
      [0, h, 0],
      [0, h, length],
      [0, roof - bottom, length],
      [0, roof - bottom, 0],
    );
    g.add(pane.mesh(windows));
  }
  g.add(panel.mesh());
  model.group.add(g);
  if (index >= 0) model.doors.push({ seat: index, sx: side, g, a: 0 });
}

function windshield(model, front, top, sill, roof, w) {
  const { body, glass, paint } = model;
  glass.face(0xffffff, [-w, sill, front], [-w, roof, top], [w, roof, top], [w, sill, front]);
  for (const x of [-w, 0, w])
    body.rod(paint.dark, [x, sill, front], [x, roof, top], x ? 0.047 : 0.022);
  for (const s of sides) {
    body.rod(
      black,
      [s * w * 0.76, sill + 0.03, front - 0.02],
      [s * w * 0.31, sill + 0.098, front - 0.008],
      0.014,
    );
    body.rod(paint.dark, [s * w, sill, front], [s * (w + 0.2), sill + 0.24, front + 0.12], 0.022);
    body.box(black, [s * (w + 0.2), sill + 0.32, front + 0.12], [0.143, 0.24, 0.058]);
    body.box(steel, [s * (w + 0.2), sill + 0.32, front + 0.154], [0.116, 0.211, 0.014]);
  }
  body.box(graphite, [0, sill, front], [2 * w, 0.065, 0.08]);
  body.box(paint.base, [0, roof, top], [2 * w + 0.08, 0.079, 0.08]);
}

function ends(model, front, rear, y, w) {
  const { body, lamps, paint } = model;
  for (const s of sides) {
    const x = s * w;
    body.box(paint.dark, [x, y, front], [0.366, 0.244, 0.116]);
    body.rod(black, [x, y, front - 0.05], [x, y, front - 0.1], 0.104);
    lamps.rod(ivory, [x, y, front - 0.1], [x, y, front - 0.112], 0.079);
    lamps.box(amber, [x + s * 0.134, y, front - 0.062], [0.061, 0.082, 0.029]);
    body.box(black, [x, y, rear], [0.277, 0.142, 0.093]);
    lamps.box(red, [x, y, rear + 0.052], [0.191, 0.091, 0.026]);
    lamps.box(amber, [x + s * 0.105, y, rear + 0.052], [0.048, 0.09, 0.027]);
    body.add(
      new THREE.TorusGeometry(0.062, 0.018, 6, 10).translate(s * w * 0.7, y - 0.248, front - 0.068),
      steel,
    );
  }
}

function scout(model) {
  const { body, paint, type, seats } = model;
  const patrol = type === 'mjeep';
  model.sideX = 0.941;
  shell(body, paint, [
    [-2.22, 0.81, 0.58, 0.83, 1.14, 0.72],
    [-1.93, 0.92, 0.47, 0.83, 1.23, 0.78],
    [-0.87, 0.935, 0.47, 0.84, 1.31, 0.84],
  ]);
  body.box(graphite, [0, 0.687, 0.58], [1.88, 0.188, 3.03]);
  body.box(paint.base, [0, 1.015, 1.986], [1.85, 0.623, 0.126]);
  body.box(black, [0, 0.88, -2.224], [1, 0.45, 0.05]);
  for (let i = -4; i <= 4; i++)
    body.box(paint.base, [i * 0.11, 0.884, -2.256], [0.052, 0.405, 0.033]);
  for (let i = 0; i < 6; i++)
    body.box(paint.dark, [0, 1.286 + i * 0.006, -1.44 + i * 0.071], [0.65, 0.016, 0.035], -0.075);
  body.box(graphite, [0, 0.567, -2.23], [2, 0.173, 0.172]);
  body.box(graphite, [0, 0.564, 2.104], [1.98, 0.165, 0.146]);
  windshield(model, -0.86, -0.565, 1.315, 2.047, 0.903);
  for (const s of sides) {
    cabDoor(model, s, s < 0 ? 0 : patrol ? 2 : 1, -0.835, 0.264, 0.776, 1.315);
    cabDoor(model, s, s < 0 ? (patrol ? -1 : 2) : 3, 0.312, 1.285, 0.797, 1.337);
    body.box(paint.panel, [s * 0.913, 1.14, 1.665], [0.117, 0.446, 0.74]);
    body.box(graphite, [s * 0.944, 0.53, 0], [0.212, 0.07, 1.63]);
    for (const z of [-1.45, 1.45]) {
      body.slab(
        paint.panel,
        [
          [s * 0.71, 0.826, z - 0.6],
          [s * 0.71, 1.025, z - 0.39],
          [s * 0.71, 1.025, z + 0.39],
          [s * 0.71, 0.826, z + 0.6],
        ],
        [s * 0.383, 0, 0],
      );
    }
    body.rod(graphite, [s * 0.91, 0.78, 0.292], [s * 0.91, 2.056, 0.292], 0.046);
    body.rod(graphite, [s * 0.91, 2.056, 0.292], [s * 0.9, 1.262, 1.91], 0.046);
    body.rod(graphite, [s * 0.91, 2.056, 0.292], [s * 0.91, 2.056, -0.565], 0.043);
  }
  body.rod(graphite, [-0.91, 2.056, 0.292], [0.91, 2.056, 0.292], 0.043);
  if (!patrol) {
    body.box(canvas, [0, 2.105, -0.1], [1.9, 0.058, 1.062]);
    body.rod(graphite, [-0.923, 2.055, 1.49], [0.923, 2.055, 1.49], 0.045);
    for (const s of sides)
      body.rod(graphite, [s * 0.91, 1.23, 1.67], [s * 0.91, 2.055, 1.49], 0.044);
    body.box(canvas, [0, 2.102, 0.995], [1.9, 0.055, 1.29]);
  } else {
    body.rod(paint.dark, [0, 0.758, 0.85], [0, 1.85, 0.85], 0.082);
    body.box(paint.panel, [-0.568, 1.18, 1.594], [0.493, 0.54, 0.473]);
  }
  seats.forEach((p, i) => {
    if (!patrol || i !== 1) seat(body, p);
  });
  controls(model);
  body.rod(rubber, [0, 1.227, 2.017], [0, 1.227, 2.324], 0.419, 0.419, 20);
  body.rod(paint.panel, [0, 1.227, 2.32], [0, 1.227, 2.344], 0.234);
  body.rod(black, [-0.834, 1.27, 1.81], [-0.834, 2.566, 1.93], 0.014);
  ends(model, -2.214, 2.051, 0.959, 0.664);
}

function cargoBed(model, start, end, w) {
  const { body, paint } = model;
  const span = end - start;
  const crate = new Parts();
  crate.box(0x91754c, [0, 0, 0], [0.944, 0.602, 1.172]);
  for (const s of sides) {
    crate.box(0x564d34, [s * 0.31, 0, 0], [0.067, 0.636, 1.197]);
    for (const y of [-0.251, 0.251]) crate.box(0xb09264, [0, y, s * 0.59], [0.94, 0.072, 0.035]);
  }
  crate.box(ivory, [0, 0, 0.591], [0.243, 0.122, 0.016]);
  model.cargo = new THREE.Group();
  const pack = crate.mesh();
  for (let layer = 0; layer < 2; layer++)
    for (let i = 0; i < 3; i++)
      for (const s of sides) {
        const load = pack.clone();
        load.position.set(s * 0.524, 1.572 + layer * 0.644, start + (span * (i + 0.5)) / 3);
        model.cargo.add(load);
      }
  model.group.add(model.cargo);
  for (const s of sides) {
    for (let row = 0; row < 3; row++)
      body.box(
        row === 1 ? paint.panel : paint.base,
        [s * w, 1.36 + row * 0.21, (start + end) / 2],
        [0.084, 0.193, span],
      );
    for (let i = 0; i <= 4; i++)
      body.box(paint.dark, [s * (w + 0.051), 1.59, start + (span * i) / 4], [0.054, 0.733, 0.089]);
  }
  body.box(paint.base, [0, 1.52, end], [2 * w, 0.585, 0.076]);
}

function troopBed(model, start, end, w) {
  const { body, paint } = model;
  const cloth = paint.dark;
  for (const s of sides) {
    body.box(paint.base, [s * w, 1.481, (start + end) / 2], [0.09, 0.49, end - start]);
    body.box(leather, [s * 0.884, 1.53, 0.988], [0.535, 0.15, 4.249]);
    body.box(canvas, [s * 1.134, 1.847, 0.988], [0.086, 0.568, 4.251]);
    body.box(graphite, [s * 0.37, 0.817, end + 0.05], [0.053, 0.919, 0.065]);
  }
  for (const h of [0.452, 0.823, 1.165])
    body.box(steel, [0, h, end + 0.058], [0.788, 0.054, 0.092]);
  // Arched canvas with rolled sides and a clear rear opening.
  const hoop = (z) => [
    [-w, 1.63, z],
    [-w, 2.74, z],
    [-w * 0.74, 3.01, z],
    [0, 3.147, z],
    [w * 0.74, 3.01, z],
    [w, 2.74, z],
    [w, 1.63, z],
  ];
  for (let i = 0; i <= 4; i++) {
    const z = start + ((end - start) * i) / 4;
    const frame = hoop(z);
    for (let j = 0; j < 6; j++) {
      body.rod(graphite, frame[j], frame[j + 1], 0.027);
      if (i < 4 && j > 0 && j < 5) {
        const next = hoop(z + (end - start) / 4);
        body.face(i % 2 ? cloth : canvas, frame[j], frame[j + 1], next[j + 1], next[j]);
      }
    }
  }
  for (const s of sides) body.rod(cloth, [s * w, 2.686, start], [s * w, 2.686, end], 0.103);
}

function hauler(model) {
  const { body, paint, glass, lamps, def, seats } = model;
  const w = def.wid / 2 - 0.098,
    front = -def.len / 2,
    end = -front - 0.131;
  const back = front + 2.129;
  model.sideX = w;
  body.box(paint.dark, [0, 0.93, front + 1.12], [2 * w, 0.378, 2.124]);
  shell(body, paint, [
    [front + 0.04, w * 0.834, 0.68, 1.087, 1.766, w * 0.93],
    [front + 0.278, w, 0.66, 1.16, 1.79, w],
    [front + 0.456, w, 0.677, 1.14, 1.784, w],
  ]);
  body.box(black, [0, 1.254, front + 0.03], [1.352, 0.798, 0.064]);
  for (let j = 0; j < 7; j++)
    body.box(graphite, [0, 0.951 + j * 0.105, front - 0.017], [1.326, 0.038, 0.051]);
  body.box(paint.dark, [0, 0.643, front + 0.04], [2 * w + 0.162, 0.271, 0.173]);
  windshield(model, front + 0.183, front + 0.479, 1.781, 2.667, w - 0.064);
  body.box(paint.base, [0, 2.72, front + 1.202], [2 * w + 0.081, 0.122, 1.941]);
  body.box(paint.panel, [0, 1.906, back], [2 * w, 1.587, 0.103]);
  for (const s of sides) {
    cabDoor(model, s, s < 0 ? 0 : 1, front + 0.486, front + 1.633, 1.168, 1.832, 2.666);
    body.box(paint.panel, [s * w, 1.881, back - 0.236], [0.083, 1.579, 0.477]);
    body.box(paint.base, [s * w, 1.475, front + 0.337], [0.115, 0.689, 0.258]);
    glass.face(
      0xffffff,
      [s * (w - 0.064), 1.781, front + 0.183],
      [s * w, 1.832, front + 0.486],
      [s * w, 2.667, front + 0.486],
      [s * (w - 0.064), 2.667, front + 0.479],
    );
    body.box(paint.panel, [s * (w - 0.1), 1.171, front + 1.201], [0.51, 0.083, 1.35]);
    for (const y of [0.59, 0.865])
      body.box(graphite, [s * (w + 0.026), y, front + 1.969], [0.204, 0.063, 0.339]);
    for (const z of [end - 2.46, end + 0.027])
      body.box(rubber, [s * (w - 0.14), 0.762, z], [0.473, 0.736, 0.055]);
    body.rod(graphite, [s * 0.929, 0.804, back + 0.231], [s * 0.929, 2.962, back + 0.231], 0.079);
    body.rod(steel, [s * 0.929, 2.962, back + 0.231], [s * 0.929, 3.038, back + 0.427], 0.074);
    lamps.box(amber, [s * (w - 0.14), 2.735, front + 0.213], [0.18, 0.068, 0.06]);
  }
  seats.slice(0, 2).forEach((p) => seat(body, p));
  controls(model);
  const start = back + 0.397;
  body.box(paint.dark, [0, 1.17, (start + end) / 2], [2 * w + 0.05, 0.166, end - start]);
  body.box(paint.panel, [0, 1.675, start], [2 * w, 0.86, 0.114]);
  if (model.type === 'truck') cargoBed(model, start, end, w);
  else troopBed(model, start, end, w);
  ends(model, front + 0.012, end, 0.979, w - 0.277);
}

// Keep the existing animated attachment origins and camera clearances.
function rotatingTop(model) {
  const { type, paint, body } = model;
  const scout = type === 'mjeep',
    tank = type === 'tank',
    apc = type === 'apc';
  const upper = new Parts(),
    moving = new Parts();
  const mount = scout
    ? [0, 1.85, 0.85]
    : apc
      ? [0, 2.6, -0.5]
      : tank
        ? [0, 1.95, 0.2]
        : [0, 2.25, -0.3];
  const pivot = scout ? [0, 0.12, 0] : [0, 0.05, apc ? -0.6 : tank ? -1.6 : -1.1];
  const length = scout ? 1.42 : apc ? 1.65 : tank ? 4.5 : 2.7;
  if (scout) {
    upper.rod(graphite, [0, -0.16, 0], [0, 0.17, 0], 0.093);
    moving.box(paint.panel, [0, 0.12, -0.42], [0.75, 0.42, 0.059]);
  } else {
    const w = tank ? 1.348 : apc ? 0.63 : 0.932;
    const back = tank ? 2.32 : apc ? 0.56 : 1.136;
    const h = tank ? 0.412 : apc ? 0.189 : 0.296;
    body.rod(
      paint.dark,
      [0, mount[1] - h - 0.22, mount[2]],
      [0, mount[1] - h + 0.06, mount[2]],
      w * 0.86,
      w * 0.797,
      18,
    );
    shell(upper, paint, [
      [pivot[2] - 0.091, w * 0.5, -h * 0.59, 0, h * 0.51, w * 0.386],
      [pivot[2] + w * 0.58, w, -h, -h * 0.31, h, w * 0.763],
      [back * 0.69, w * 0.985, -h, -h * 0.22, h, w * 0.813],
      [back, w * 0.788, -h * 0.855, 0, h * 0.842, w * 0.728],
    ]);
    for (const s of sides) {
      upper.rod(
        graphite,
        [s * w * 0.53, h, back * 0.29],
        [s * w * 0.53, h * 1.23, back * 0.29],
        w * 0.192,
      );
      upper.rod(
        paint.base,
        [s * w * 0.53, h * 1.23, back * 0.29],
        [s * w * 0.53, h * 1.23 + 0.05, back * 0.29],
        w * 0.215,
      );
      upper.box(lens, [s * w * 0.52, h + 0.06, -0.22], [0.212, 0.134, 0.186]);
      if (!apc) {
        upper.rod(
          graphite,
          [s * w * 0.618, h * 0.811, back * 0.86],
          [s * w * 0.692, h + 0.967, back * 0.9],
          0.016,
          0.008,
        );
        upper.box(paint.dark, [s * w, 0, back * 0.43], [0.146, 0.366, back * 0.612]);
        chevron(upper, w + 0.083, 0, back * 0.427, 0.13, s);
      }
    }
    if (tank) {
      for (let i = -2; i <= 2; i++)
        upper.box(i % 2 ? paint.dark : canvas, [i * 0.406, 0, back + 0.087], [0.382, 0.423, 0.326]);
      upper.rod(graphite, [-1.16, 0, back + 0.275], [1.16, 0, back + 0.275], 0.034);
    }
  }
  const r = tank ? 0.096 : scout ? 0.027 : 0.048;
  const dy = scout ? 0.02 : 0;
  moving.box(graphite, [0, 0, -0.067], [r * 5 + 0.054, r * 4 + 0.07, 0.475]);
  moving.rod(black, [0, dy, 0], [0, dy, -length], r, r * 0.91, 12);
  if (tank) moving.rod(graphite, [0, 0, -2.21], [0, 0, -2.78], 0.144);
  model.turret = upper.mesh();
  model.turret.position.set(...mount);
  model.gunPivot = moving.mesh();
  model.gunPivot.position.set(...pivot);
  model.gunTip = new THREE.Object3D();
  model.gunTip.position.set(0, dy, -length);
  model.gunPivot.add(model.gunTip);
  model.turret.add(model.gunPivot);
  model.group.add(model.turret);
}

function armor(model) {
  const { type, def, body, glass, paint, seats } = model;
  const tank = type === 'tank',
    apc = type === 'apc';
  const w = def.wid / 2,
    end = def.len / 2,
    front = -end;
  const deck = tank ? 1.535 : 1.654;
  const shoulder = apc ? 1.237 : 1.113;
  const bottom = w - (apc ? 0.45 : 0.59);
  const cabin = { start: front + 1.451, end: end - 0.56, width: w * 0.78, floor: 0.927 };
  shell(
    body,
    paint,
    [
      [front + 0.01, w * 0.803, 0.907, 0.998, 1.081, w * 0.766],
      [front + 0.77, w - 0.042, 0.446, shoulder, deck - 0.179, w * 0.873],
      [cabin.start, w - 0.032, 0.43, shoulder, deck, w * 0.876],
      [cabin.end, w - 0.032, 0.43, shoulder, deck, w * 0.88],
      [end - 0.039, w - 0.161, 0.661, shoulder, deck - 0.039, w * 0.805],
    ],
    tank ? null : cabin,
  );
  body.box(paint.dark, [0, 0.601, 0], [2 * bottom, 0.609, def.len - 1.36]);
  if (!tank) {
    // Raised crew compartment with a strip of glazing above the sloping bow.
    const y = apc ? 2.266 : 2.045,
      x = w * 0.822;
    const lip = front + 1.654;
    const rear = end - 0.16;
    body.box(paint.panel, [0, y, (lip + rear) / 2], [2 * x, 0.094, rear - lip]);
    body.box(paint.dark, [0, (y + deck) / 2, rear], [2 * x, y - deck, 0.068]);
    const passengers = seats.slice(apc ? 2 : 3);
    const rows = [...new Set(passengers.map((seat) => seat[2]))].sort((a, b) => a - b);
    const eye = passengers[0][1] + 0.62;
    const low = eye - 0.113;
    const high = Math.min(y - 0.058, eye + 0.113);
    const start = rows[0] - 0.41;
    for (const s of sides) {
      body.slab(
        paint.base,
        [
          [s * x, deck, lip - 0.526],
          [s * x, y, lip],
          [s * x, y, start],
          [s * x, deck, start],
        ],
        [-s * 0.071, 0, 0],
      );
      const panel = (a, b, bottom, top) =>
        body.box(
          paint.base,
          [s * (x - 0.0355), (bottom + top) / 2, (a + b) / 2],
          [0.071, top - bottom, b - a],
        );
      panel(start, rear, deck, low);
      panel(start, rear, high, y);
      let previous = start;
      for (const z of rows) {
        const a = z - 0.28,
          b = z + 0.28;
        panel(previous, a, low, high);
        glass.face(0xffffff, [s * x, low, a], [s * x, high, a], [s * x, high, b], [s * x, low, b]);
        for (const edge of [low, high]) body.box(black, [s * x, edge, z], [0.045, 0.026, b - a]);
        for (const edge of [a, b]) body.box(black, [s * x, eye, edge], [0.045, 0.246, 0.026]);
        previous = b;
      }
      panel(previous, rear, low, high);
      body.rod(paint.dark, [s * x, deck, lip - 0.526], [s * x, y, lip], 0.077);
      body.box(paint.panel, [s * 0.386, 1.287, end], [0.743, 1.119, 0.109]);
      body.box(graphite, [s * 0.132, 1.329, end + 0.067], [0.058, 0.237, 0.059]);
      body.box(graphite, [s * 0.68, 0.623, end], [0.143, 0.111, 0.242]);
      body.rod(
        graphite,
        [s * x * 0.82, y + 0.05, 1.59],
        [s * x * 0.82, y + 0.05, rear - 0.174],
        0.03,
      );
    }
    glass.face(
      0xffffff,
      [-x, deck, lip - 0.526],
      [-x, y, lip],
      [x, y, lip],
      [x, deck, lip - 0.526],
    );
    body.rod(paint.dark, [0, deck, lip - 0.526], [0, y, lip], 0.053);
    seat(body, seats[0]);
    for (const p of passengers) seat(body, p);
    // Raised driver hatch forward of the crew compartment.
    body.box(paint.panel, [seats[0][0], 1.712, seats[0][2]], [0.656, 0.204, 0.782]);
    body.box(lens, [seats[0][0], 1.799, seats[0][2] - 0.371], [0.476, 0.107, 0.113]);
  } else {
    body.box(paint.panel, [0, 1.512, -2.646], [1.127, 0.225, 0.902]);
    for (const s of sides) body.box(lens, [s * 0.266, 1.66, -2.939], [0.348, 0.1, 0.129]);
    for (let i = 0; i < 10; i++)
      body.box(graphite, [0, 1.555, end - 1.106 + i * 0.088], [1.992, 0.045, 0.046]);
  }
  for (const s of sides) {
    const n = tank ? 7 : apc ? 4 : 6;
    const length = (def.len - 1.202) / n;
    body.box(paint.dark, [s * (w - 0.203), shoulder, 0], [0.46, 0.109, def.len - 0.35]);
    for (let i = 0; i < n; i++) {
      const z = front + 0.601 + (i + 0.5) * length;
      const h = apc ? 0.313 : tank ? 0.593 : 0.487;
      const y = apc ? 1.396 : 1.139;
      body.box(
        i % 3 === 1 ? paint.panel : paint.base,
        [s * (w - 0.032), y, z],
        [0.099, h, length - 0.024],
      );
      for (const dir of sides)
        body.box(
          paint.dark,
          [s * (w + 0.03), y + h * 0.295, z + dir * length * 0.36],
          [0.032, 0.067, 0.096],
        );
      if (i === n - 2) chevron(body, w + 0.032, y, z, 0.123, s);
    }
    body.rod(
      black,
      [s * (w - 0.34), 1.212, end - 0.246],
      [s * (w - 0.34), 1.212, end + 0.005],
      0.127,
    );
    body.box(graphite, [s * w * 0.745, 0.961, front + 0.269], [0.484, 0.141, 0.466]);
  }
  ends(model, front + 0.047, end - 0.018, 1.095, w * 0.673);
  rotatingTop(model);
}

// One geometry per wheel style, shared by both axles and all vehicles of that team.
function wheelMesh(radius, width, paint, tracked) {
  const wheel = new Parts();
  const half = width / 2;
  wheel.rod(rubber, [-half, 0, 0], [half, 0, 0], radius * 0.934, radius * 0.934, 20);
  for (const side of sides) {
    const cylinder = (color, a, b, r) =>
      wheel.rod(color, [a * side, 0, 0], [b * side, 0, 0], r * radius, r * radius, 16);
    cylinder(graphite, half - 0.024, half + 0.004, tracked ? 0.862 : 0.657);
    cylinder(paint.panel, half + 0.004, half + 0.02, tracked ? 0.741 : 0.549);
    cylinder(paint.dark, half + 0.02, half + 0.063, 0.266);
    for (let j = 0; j < 6; j++) {
      const theta = (j * Math.PI) / 3;
      wheel.box(
        steel,
        [side * (half + 0.03), Math.sin(theta) * radius * 0.388, Math.cos(theta) * radius * 0.388],
        [0.021, 0.036, 0.036],
      );
    }
  }
  if (!tracked)
    for (let j = 0; j < 22; j++) {
      const a = (j * Math.PI) / 11;
      wheel.box(
        rubber,
        [0, Math.cos(a) * radius * 0.941, Math.sin(a) * radius * 0.941],
        [width * 1.022, radius * 0.118, radius * 0.211],
        a,
      );
    }
  return wheel.mesh();
}

function undercarriage(model) {
  const { type, body, paint, def } = model;
  const jeep = type === 'jeep' || type === 'mjeep',
    tracked = !!def.tracks;
  const w = def.wid / 2,
    end = def.len / 2;
  const r = tracked ? 0.41 : jeep ? 0.42 : 0.55;
  const width = tracked ? 0.453 : jeep ? 0.329 : 0.397;
  const x = w - width / 2 - (tracked ? 0.069 : 0.021);
  const n = type === 'tank' ? 7 : 6;
  const axles = tracked
    ? Array.from({ length: n }, (_, i) => (end - 0.941) * ((2 * i) / (n - 1) - 1))
    : jeep
      ? [-1.45, 1.45]
      : type === 'apc'
        ? [-2.401, -1.064, 1.064, 2.401]
        : [-end + 1.194, end - 2.04, end - 0.787];
  const tire = wheelMesh(r, width, paint, tracked);
  const guide = tracked ? wheelMesh(0.325, width, paint, true) : null;
  const addWheel = (mesh, x, y, z, r, turn) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, z);
    const spin = mesh.clone();
    pivot.add(spin);
    model.group.add(pivot);
    model.wheels.push({ pivot, spin, y, z, r, turn, off: 0 });
  };
  for (const z of axles) {
    body.rod(black, [-x, r, z], [x, r, z], r * 0.241);
    for (const s of sides)
      addWheel(
        tire,
        s * x,
        tracked ? 0.452 : r,
        z,
        r,
        tracked || z >= 0 ? 0 : type === 'apc' && z > -2 ? 0.5 : 1,
      );
  }
  for (const s of sides) {
    if (tracked) {
      for (const dir of sides) addWheel(guide, s * x, 0.611, dir * (end - 0.419), 0.325, 0);
      body.box(black, [s * x, 0.581, 0], [0.41, 0.573, def.len - 0.814]);
    } else {
      body.box(black, [s * 0.534, 0.567, 0], [0.117, 0.204, def.len - 0.384]);
    }
  }
}

const cache = new Map();
function template(type, team, def, seats) {
  const model = {
    type,
    def,
    seats,
    group: new THREE.Group(),
    body: new Parts(),
    glass: new Parts(),
    lamps: new Parts(),
    wheels: [],
    doors: [],
    paint: teams[team] ?? teams[1],
  };
  undercarriage(model);
  if (type === 'jeep' || type === 'mjeep') {
    scout(model);
    if (type === 'mjeep') rotatingTop(model);
  } else if (type === 'truck' || type === 'transport') hauler(model);
  else armor(model);
  model.group.add(model.body.mesh(), model.lamps.mesh(light));
  if (model.glass.positions.length) model.group.add(model.glass.mesh(windows));
  // Tag local roots before cloning. Share buffers, never suspension or door state.
  for (const name of ['turret', 'gunPivot', 'gunTip', 'cargo', 'steerWheel'])
    if (model[name]) model[name].name = name;
  model.wheels.forEach((wheel, i) => (wheel.pivot.name = 'axle' + i));
  model.doors.forEach((door, i) => (door.g.name = 'door' + i));
  return { group: model.group, wheels: model.wheels, doors: model.doors };
}

export function buildGroundVehicle(type, team, def, seats) {
  const key = type + team;
  if (!cache.has(key)) cache.set(key, template(type, team, def, seats));
  const base = cache.get(key);
  const group = base.group.clone();
  const model = { group, type, def };
  for (const name of ['turret', 'gunPivot', 'gunTip', 'cargo', 'steerWheel'])
    model[name] = group.getObjectByName(name);
  model.wheels = base.wheels.map((wheel, i) => {
    const pivot = group.getObjectByName('axle' + i);
    return { ...wheel, pivot, spin: pivot.children[0] };
  });
  model.doors = base.doors.map((door, i) => ({ ...door, g: group.getObjectByName('door' + i) }));
  return model;
}
