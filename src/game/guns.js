import * as THREE from 'three';
import { registerMounts } from './weaponMounts.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

// Beveled box: the small chamfer catches light like machined metal instead of a hard cube edge.
// Weapons carried by other players are small on screen, so they are built with plain boxes and
// coarse cylinders; the one in your own hands (and the lobby figure's) gets the full detail.
let fine = true;
const bevelBox = (width, height, depth) => {
  if (!fine) {
    return new THREE.BoxGeometry(width, height, depth);
  }
  const radius = Math.min(0.0035, Math.min(width, height, depth) * 0.45);
  return new RoundedBoxGeometry(width, height, depth, 1, radius);
};
const roundSegments = () => (fine ? 16 : 7);

export const mat = (config, row = 0.6, metalness = 0.2) =>
  new THREE.MeshStandardMaterial({ color: config, roughness: row, metalness: metalness });
export const box = (
  width,
  height,
  depth,
  material,
  positionX = 0,
  positionY = 0,
  positionZ = 0,
  rotationX = 0,
) => {
  const metalness = new THREE.Mesh(bevelBox(width, height, depth), material);
  metalness.position.set(positionX, positionY, positionZ);
  metalness.rotation.x = rotationX;
  return metalness;
};
export const cyl = (row, length, material, positionX, positionY, positionZ) => {
  const metalness = new THREE.Mesh(
    new THREE.CylinderGeometry(row, row, length, roundSegments()),
    material,
  );
  metalness.rotation.x = Math.PI / 2;
  metalness.position.set(positionX, positionY, positionZ);
  return metalness;
};

export const METAL = mat(0x3a3f46, 0.34, 0.9);
export const DARK = mat(0x24272b, 0.42, 0.85);
export const WOOD = mat(0x7a4f2a, 0.8, 0);
export const SKIN = mat(0xd2a27a, 0.9, 0);
export const SLEEVE = mat(0x3a4a3a, 0.9, 0);
export const GREEN = mat(0x3b4a3a, 0.6, 0.3);
export const TAN = mat(0x8c7a5b, 0.7, 0.1);
export const STEEL = mat(0xc4cbd2, 0.2, 1);
export const BLACK = mat(0x121315, 0.6, 0.3);
export const GUNMETAL = mat(0x2a2e33, 0.38, 0.88);
export const CHROME = mat(0xdde3e8, 0.12, 1);
export const POLY = mat(0x16171a, 0.65, 0.2);
export const GREEN_STOCK = mat(0x3b4a3a, 0.6, 0.3);
export const TAN_STOCK = mat(0x8c7a5b, 0.7, 0.1);

const SKIN_UV_SCALE = 1 / 0.22;
// Glass and bare steel that weapon skins never repaint.
// Dark coated glass. As a polished mirror it reflected the studio lighting as a white disc.
const LENS_GLASS = new THREE.MeshStandardMaterial({
  color: 0x0b161c,
  roughness: 0.3,
  metalness: 0.15,
  envMapIntensity: 0.2,
});
const BARREL_STEEL = mat(0x8d9299, 0.28, 0.95);

// A part cut from its side silhouette: `points` are [z, y] pairs in gun space (the muzzle points
// toward -z) extruded across x, with bevelled edges. A point may be ['q', cz, cy, z, y] for a
// curve. This is what lets a receiver, stock, grip or magazine have its real outline.
function plate(material, thickness, points, { offsetX = 0, holes = [], bevel = 0.003 } = {}) {
  const trace = (path, list) => {
    list.forEach((point, index) => {
      if (point[0] === 'q') {
        path.quadraticCurveTo(-point[1], point[2], -point[3], point[4]);
      } else if (index === 0) {
        path.moveTo(-point[0], point[1]);
      } else {
        path.lineTo(-point[0], point[1]);
      }
    });
    path.closePath();
  };
  const shape = new THREE.Shape();
  trace(shape, points);
  for (const hole of holes) {
    const path = new THREE.Path();
    trace(path, hole);
    shape.holes.push(path);
  }
  const edge = fine ? Math.min(bevel, thickness * 0.3) : 0;
  const depth = thickness - edge * 2;
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: fine,
    bevelThickness: edge,
    bevelSize: edge,
    bevelOffset: -edge,
    bevelSegments: 1,
    curveSegments: fine ? 8 : 3,
  });
  geometry.translate(0, 0, -depth / 2);
  geometry.rotateY(Math.PI / 2);
  const coords = geometry.attributes.uv;
  for (let index = 0; index < coords.count; index++) {
    coords.setXY(index, coords.getX(index) * SKIN_UV_SCALE, coords.getY(index) * SKIN_UV_SCALE);
  }
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.x = offsetX;
  return mesh;
}

// The off hand cradling a handguard or pump from below: palm underneath, fingers up the far
// side, thumb on the near side.
function supportHand(target, positionZ, positionY = -0.05) {
  target.add(
    mergedBoxes(SKIN, [
      [0.064, 0.03, 0.095, 0, positionY, positionZ],
      ...[0, 1, 2, 3].map((index) => [
        0.018,
        0.05,
        0.02,
        0.037,
        positionY + 0.03,
        positionZ - 0.034 + index * 0.023,
      ]),
      [0.018, 0.042, 0.045, -0.039, positionY + 0.03, positionZ + 0.012],
      [0.056, 0.05, 0.06, -0.035, positionY - 0.012, positionZ + 0.07, 0.25],
    ]),
  );
  target.add(box(0.075, 0.075, 0.45, SLEEVE, -0.08, positionY - 0.07, positionZ + 0.3, 0.25));
  target.add(box(0.087, 0.087, 0.05, SLEEVE, -0.08, positionY - 0.022, positionZ + 0.108, 0.25));
}

// The firing hand wrapped around a grip: palm on the side, three fingers around the front,
// index on the trigger, thumb over the far side.
function hands(group, withLeft, leftZ = -0.3, gripZ = 0.01) {
  const gripY = -0.095;
  group.add(
    mergedBoxes(SKIN, [
      [0.03, 0.078, 0.052, 0.028, gripY, gripZ + 0.022],
      [0.05, 0.034, 0.03, 0.004, gripY + 0.03, gripZ + 0.05],
      ...[0, 1, 2].map((index) => [
        0.068,
        0.021,
        0.024,
        0,
        gripY + 0.012 - index * 0.023,
        gripZ - 0.01 + index * 0.007,
      ]),
      [0.017, 0.017, 0.05, 0.02, gripY + 0.046, gripZ - 0.03],
      [0.02, 0.022, 0.05, -0.027, gripY + 0.034, gripZ + 0.012],
      [0.056, 0.058, 0.06, 0.032, gripY - 0.014, gripZ + 0.078, 0.1],
    ]),
  );
  const arm = box(0.075, 0.075, 0.45, SLEEVE, 0.04, -0.14, gripZ + 0.29, 0.1);
  group.add(arm);
  group.add(box(0.087, 0.087, 0.05, SLEEVE, 0.04, -0.12, gripZ + 0.092, 0.1));
  if (withLeft) {
    const left = new THREE.Group();
    supportHand(left, leftZ);
    group.add(left);
    group.userData.reloadHand = left;
  }
  return arm;
}

function buildR8(withHands = true) {
  const group = new THREE.Group();
  // Solid frame with the cylinder window cut through it and a full underlug below the barrel.
  group.add(
    plate(
      METAL,
      0.036,
      [
        [-0.112, 0.054],
        [0.03, 0.054],
        [0.046, 0.034],
        [0.042, -0.004],
        [0.022, -0.032],
        [-0.02, -0.036],
        [-0.086, -0.032],
        [-0.112, -0.014],
      ],
      {
        holes: [
          [
            [-0.087, 0.046],
            [-0.013, 0.046],
            [-0.013, -0.019],
            [-0.087, -0.019],
          ],
        ],
        bevel: 0.005,
      },
    ),
  );
  group.add(cyl(0.0125, 0.2, DARK, 0, 0.022, -0.21));
  group.add(
    plate(
      METAL,
      0.024,
      [
        [-0.11, 0.012],
        [-0.11, -0.014],
        [-0.285, -0.014],
        [-0.3, -0.002],
        [-0.3, 0.012],
      ],
      { bevel: 0.005 },
    ),
  );
  group.add(
    shell(METAL, [
      [-0.31, 0.016, 0.03, 0.044],
      [-0.28, 0.022, 0.026, 0.046],
      [-0.131, 0.022, 0.026, 0.046],
      [-0.107, 0.024, 0.024, 0.049],
    ]),
  );
  inset(group, 0.024, -0.205, 0, 0.139, 0.017, DARK, 5);
  group.add(
    plate(
      DARK,
      0.006,
      [
        [-0.27, 0.044],
        [-0.305, 0.044],
        [-0.3, 0.058],
      ],
      { bevel: 0.001 },
    ),
  );
  group.add(cyl(0.006, 0.008, BLACK, 0, 0.022, -0.311));
  const cylinder = new THREE.Group();
  cylinder.position.set(0, 0.014, -0.05);
  cylinder.add(cyl(0.03, 0.07, DARK, 0, 0, 0));
  for (let index = 0; index < 6; index++) {
    const angle = (index / 6) * Math.PI * 2;
    const flute = cyl(0.009, 0.05, BLACK, Math.cos(angle) * 0.027, Math.sin(angle) * 0.027, -0.012);
    cylinder.add(flute);
  }
  group.add(cylinder);
  const hammer = new THREE.Group();
  hammer.position.set(0, 0.04, 0.03);
  hammer.add(
    plate(
      DARK,
      0.012,
      [
        [-0.006, -0.012],
        [-0.004, 0.024],
        [0.014, 0.03],
        [0.012, 0.02],
        [0.006, 0.016],
        [0.008, -0.012],
      ],
      { bevel: 0.002 },
    ),
  );
  group.add(hammer);
  // Rounded combat grip.
  group.add(
    plate(
      WOOD,
      0.036,
      [
        [0.01, -0.024],
        [0.0, -0.052],
        [0.012, -0.128],
        [0.06, -0.134],
        [0.07, -0.112],
        [0.054, -0.055],
        [0.05, -0.012],
      ],
      { bevel: 0.009 },
    ),
  );
  group.add(cyl(0.005, 0.038, BARREL_STEEL, 0, -0.07, 0.03));
  group.children[group.children.length - 1].rotation.set(0, Math.PI / 2, 0);
  addTriggerGuard(group, -0.05, -0.064);
  if (withHands) {
    hands(group, false, 0, 0.022);
  }
  return {
    group: group,
    muzzle: new THREE.Vector3(0, 0.022, -0.315),
    base: new THREE.Vector3(0.17, -0.17, -0.3),
    hammer,
    cylinder,
  };
}

const boxGeometry = ([
  sizeX,
  sizeY,
  sizeZ,
  positionX = 0,
  positionY = 0,
  positionZ = 0,
  rotationX = 0,
  rotationY = 0,
  rotationZ = 0,
]) =>
  bevelBox(sizeX, sizeY, sizeZ).applyMatrix4(
    new THREE.Matrix4().compose(
      new THREE.Vector3(positionX, positionY, positionZ),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rotationX, rotationY, rotationZ)),
      new THREE.Vector3(1, 1, 1),
    ),
  );
const mergedBoxes = (material, specs) =>
  new THREE.Mesh(mergeGeometries(specs.map(boxGeometry)), material);

const sight = (mesh) => {
  mesh.userData.sight = true;
  return mesh;
};

const tube = (
  topRadius,
  bottomRadius,
  length,
  material,
  positionX,
  positionY,
  positionZ,
  segments = roundSegments(),
) => {
  const mesh = new THREE.Mesh(
    new THREE.CylinderGeometry(topRadius, bottomRadius, length, segments),
    material,
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(positionX, positionY, positionZ);
  return mesh;
};

function addRail(group, { y: positionY, fromZ, toZ, width = 0.02, material = BLACK }) {
  const length = toZ - fromZ;
  const specs = [[width, 0.006, length, 0, positionY, (fromZ + toZ) / 2]];
  for (let positionZ = fromZ + 0.006; positionZ < toZ - 0.004; positionZ += 0.012) {
    specs.push([width + 0.004, 0.004, 0.006, 0, positionY + 0.004, positionZ]);
  }
  group.add(mergedBoxes(material, specs));
}

function addRifleGrip(group, { z: positionZ, material, rake = 0.3, length = 0.1 }) {
  // Raked pistol grip with a finger swell and a flared base.
  const lean = Math.sin(rake) * length;
  const foot = -0.04 - Math.cos(rake) * length;
  group.add(
    plate(
      material,
      0.036,
      [
        [positionZ - 0.024, -0.036],
        [positionZ - 0.018, -0.07],
        [positionZ - 0.02 + lean * 0.5, foot * 0.72],
        [positionZ - 0.02 + lean, foot],
        [positionZ + 0.03 + lean, foot + 0.006],
        [positionZ + 0.032 + lean * 0.45, -0.085],
        [positionZ + 0.036, -0.05],
        [positionZ + 0.046, -0.036],
      ],
      { bevel: 0.006 },
    ),
  );
  // Trigger guard as a real loop, and the trigger inside it.
  const guardFront = positionZ - 0.085;
  group.add(
    plate(
      DARK,
      0.012,
      [
        [positionZ - 0.02, -0.034],
        [guardFront - 0.006, -0.034],
        [guardFront - 0.006, -0.066],
        [guardFront + 0.004, -0.076],
        [positionZ - 0.02, -0.076],
      ],
      {
        holes: [
          [
            [positionZ - 0.024, -0.04],
            [guardFront, -0.04],
            [guardFront, -0.064],
            [guardFront + 0.006, -0.07],
            [positionZ - 0.024, -0.07],
          ],
        ],
        bevel: 0.002,
      },
    ),
  );
  group.add(box(0.007, 0.024, 0.006, DARK, 0, -0.052, positionZ - 0.045, 0.35));
}

function addMagazine(
  group,
  { z: positionZ, height, curve = 0, material = DARK, width = 0.032, depth = 0.058, top = -0.04 },
) {
  // A curved magazine is one continuous arc sweeping toward the muzzle, not two bent boxes.
  const sweep = Math.abs(curve) * height * 0.62;
  const offsetAt = (along) => -sweep * along * along;
  const steps = 6;
  const frontEdge = [];
  const backEdge = [];
  for (let step = 0; step <= steps; step++) {
    const along = step / steps;
    const taper = depth * (0.5 - 0.02 * along);
    frontEdge.push([offsetAt(along) - taper, -height * along]);
    backEdge.unshift([offsetAt(along) + taper, -height * along]);
  }
  const magazine = new THREE.Group();
  magazine.position.set(0, top, positionZ);
  magazine.add(plate(material, width, [...frontEdge, ...backEdge], { bevel: 0.004 }));
  const ribs = [0.3, 0.52, 0.74].map((along) => [
    width + 0.003,
    0.004,
    depth * 0.8,
    0,
    -height * along,
    offsetAt(along),
    -curve * along * 0.9,
  ]);
  magazine.add(mergedBoxes(BLACK, ribs));
  magazine.add(
    mergedBoxes(BLACK, [
      [width + 0.005, 0.011, depth + 0.008, 0, -height, offsetAt(1), -curve * 0.9],
    ]),
  );
  magazine.userData.extension = { height, depth, width, offset: offsetAt(1) };
  magazine.userData.dir = new THREE.Vector3(0, -1, -Math.abs(curve) * 0.45).normalize();
  magazine.userData.bottom = new THREE.Vector3(0, top - height, positionZ + offsetAt(1));
  group.add(magazine);
  return magazine;
}

function addScope(group, { z: positionZ, size }) {
  const firstPart = group.children.length;
  const big = size === 'big';
  const tubeLength = big ? 0.2 : 0.11;
  const radius = big ? 0.017 : 0.014;
  const positionY = 0.072;
  group.add(cyl(radius, tubeLength, DARK, 0, positionY, positionZ));
  group.add(
    tube(
      big ? 0.029 : 0.021,
      radius,
      big ? 0.07 : 0.035,
      DARK,
      0,
      positionY,
      positionZ - tubeLength / 2 - (big ? 0.03 : 0.015),
    ),
  );
  group.add(
    tube(radius, big ? 0.022 : 0.018, 0.04, DARK, 0, positionY, positionZ + tubeLength / 2 + 0.018),
  );
  group.add(
    tube(
      big ? 0.026 : 0.019,
      big ? 0.026 : 0.019,
      0.004,
      BLACK,
      0,
      positionY,
      positionZ - tubeLength / 2 - (big ? 0.065 : 0.033),
    ),
  );
  const turret = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.016, 10), BLACK);
  turret.position.set(0, positionY + radius + 0.006, positionZ - 0.01);
  group.add(turret);
  const side = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.016, 10), BLACK);
  side.rotation.z = Math.PI / 2;
  side.position.set(radius + 0.006, positionY, positionZ - 0.01);
  group.add(side);
  for (const ringZ of [positionZ - tubeLength * 0.32, positionZ + tubeLength * 0.32]) {
    group.add(
      mergedBoxes(BLACK, [
        [radius * 2 + 0.008, 0.008, 0.012, 0, positionY + radius + 0.002, ringZ],
        [0.012, positionY - radius - 0.03, 0.012, 0, (positionY - radius + 0.03) / 2, ringZ],
      ]),
    );
  }
  // Coated glass at both ends, which is most of what makes a scope read as a scope.
  const objective = new THREE.Mesh(new THREE.CircleGeometry(big ? 0.025 : 0.018, 20), LENS_GLASS);
  objective.rotation.y = Math.PI;
  objective.position.set(0, positionY, positionZ - tubeLength / 2 - (big ? 0.062 : 0.031));
  group.add(objective);
  const ocular = new THREE.Mesh(new THREE.CircleGeometry(big ? 0.019 : 0.016, 20), LENS_GLASS);
  ocular.position.set(0, positionY, positionZ + tubeLength / 2 + 0.036);
  group.add(ocular);
  for (const part of group.children.slice(firstPart)) {
    part.traverse((object) => (object.userData.modelScope = true));
  }
}

function addMuzzleDevice(group, { kind, z: positionZ, y: positionY = 0.012, radius = 0.011 }) {
  if (kind === 'brake') {
    group.add(box(radius * 2.6, radius * 2.4, 0.05, DARK, 0, positionY, positionZ - 0.025));
    group.add(
      mergedBoxes(
        BLACK,
        [0, 1, 2].map((index) => [
          radius * 2.8,
          radius * 1.2,
          0.006,
          0,
          positionY,
          positionZ - 0.01 - index * 0.013,
        ]),
      ),
    );
    return positionZ - 0.05;
  }
  if (kind === 'flash') {
    group.add(cyl(radius * 1.45, 0.05, DARK, 0, positionY, positionZ - 0.025));
    group.add(
      mergedBoxes(
        BLACK,
        [-1, 1].flatMap((side) => [
          [0.003, radius * 1.6, 0.03, side * radius * 1.3, positionY, positionZ - 0.032],
          [radius * 1.6, 0.003, 0.03, 0, positionY + side * radius * 1.3, positionZ - 0.032],
        ]),
      ),
    );
    return positionZ - 0.05;
  }
  return positionZ;
}

function addSuppressor(
  group,
  { z: positionZ, y: positionY = 0.012, radius = 0.024, length = 0.26 },
) {
  group.add(cyl(radius, length, BLACK, 0, positionY, positionZ - length / 2));
  group.add(cyl(radius + 0.0015, 0.012, DARK, 0, positionY, positionZ - 0.008));
  group.add(cyl(radius + 0.0015, 0.012, DARK, 0, positionY, positionZ - length + 0.008));
  group.add(
    mergedBoxes(
      DARK,
      [0, 1, 2, 3].map((index) => [
        radius * 2 + 0.002,
        0.004,
        0.004,
        0,
        positionY + radius - 0.001,
        positionZ - 0.05 - index * 0.05,
      ]),
    ),
  );
  return positionZ - length;
}

function addStock(group, { kind, z: positionZ, length = 0.24, material, bullpup = false }) {
  if (bullpup || kind === 'none') {
    return;
  }
  const back = positionZ + length;
  if (kind === 'collapsible') {
    // Buffer tube with the adjustable stock body riding on it.
    const body = positionZ + length * 0.42;
    group.add(cyl(0.015, length * 0.92, BLACK, 0, 0.006, positionZ + length * 0.46));
    group.add(
      plate(
        material,
        0.044,
        [
          [body, 0.034],
          [body, -0.018],
          [body + 0.03, -0.03],
          [back - 0.03, -0.082],
          [back, -0.082],
          [back, 0.036],
        ],
        {
          holes: [
            [
              [body + 0.05, -0.024],
              [back - 0.03, -0.062],
              [back - 0.022, -0.024],
            ],
          ],
          bevel: 0.005,
        },
      ),
    );
    group.add(box(0.012, 0.01, 0.03, BLACK, 0, -0.026, body + 0.02));
    group.add(box(0.046, 0.122, 0.012, BLACK, 0, -0.023, back + 0.005));
  } else if (kind === 'thin') {
    group.add(
      mergedBoxes(
        BLACK,
        [-1, 1].map((side) => [0.006, 0.006, length, side * 0.016, 0.002, positionZ + length / 2]),
      ),
    );
    group.add(
      plate(
        BLACK,
        0.042,
        [
          [back - 0.006, 0.02],
          [back - 0.006, -0.05],
          [back + 0.008, -0.056],
          [back + 0.008, 0.024],
        ],
        { bevel: 0.004 },
      ),
    );
  } else if (kind === 'skeleton') {
    group.add(
      plate(
        material,
        0.03,
        [
          [positionZ, 0.03],
          [positionZ, -0.012],
          [back - 0.02, -0.07],
          [back, -0.07],
          [back, 0.03],
        ],
        {
          holes: [
            [
              [positionZ + 0.035, 0.012],
              [back - 0.03, -0.045],
              [back - 0.018, 0.012],
            ],
          ],
          bevel: 0.004,
        },
      ),
    );
    group.add(box(0.034, 0.108, 0.012, BLACK, 0, -0.02, back + 0.005));
  } else if (kind === 'wood') {
    // Slim stock that drops below the bore line, steel butt plate and sling loop.
    group.add(
      plate(
        material,
        0.042,
        [
          [positionZ, 0.024],
          [positionZ, -0.04],
          [positionZ + length * 0.35, -0.062],
          [back, -0.098],
          [back, 0.002],
          [positionZ + length * 0.5, 0.02],
        ],
        { bevel: 0.007 },
      ),
    );
    group.add(box(0.044, 0.104, 0.008, DARK, 0, -0.048, back + 0.003));
    group.add(box(0.008, 0.016, 0.022, DARK, 0.024, -0.03, positionZ + length * 0.62));
  } else if (kind === 'sniper') {
    // Thumbhole stock with a raised cheek piece and a thick recoil pad.
    group.add(
      plate(
        material,
        0.046,
        [
          [positionZ, 0.03],
          [positionZ, -0.04],
          [positionZ + 0.05, -0.085],
          [positionZ + length * 0.55, -0.075],
          [back, -0.09],
          [back, 0.03],
        ],
        {
          holes: [
            [
              [positionZ + 0.04, -0.004],
              [positionZ + 0.065, -0.058],
              [positionZ + length * 0.5, -0.05],
              [positionZ + length * 0.5, -0.004],
            ],
          ],
          bevel: 0.007,
        },
      ),
    );
    group.add(box(0.036, 0.018, length * 0.42, BLACK, 0, 0.04, back - length * 0.3));
    group.add(box(0.05, 0.124, 0.016, BLACK, 0, -0.03, back + 0.007));
  } else {
    // Fixed polymer stock.
    group.add(
      plate(
        material,
        0.044,
        [
          [positionZ, 0.026],
          [positionZ, -0.044],
          [back, -0.084],
          [back, 0.03],
        ],
        { bevel: 0.007 },
      ),
    );
    group.add(box(0.046, 0.116, 0.012, BLACK, 0, -0.027, back + 0.005));
  }
}

// Cross sections in viewmodel space. One surface wraps around the shoulders
// and tapers towards both ends, with continuous UVs along the long faces.
function shell(material, sections) {
  const positions = [],
    uv = [];
  function tri(a, b, c) {
    for (const p of [a, b, c]) {
      positions.push(...p);
      uv.push(p[2] * SKIN_UV_SCALE, (p[1] + p[0]) * SKIN_UV_SCALE);
    }
  }
  let prev;
  for (const [z, width, low, high, shoulder = 0.62] of sections) {
    const x = width / 2;
    const edge = Math.min(0.006, (high - low) * 0.19, x * 0.26);
    const ring = [
      [-x + edge, low],
      [x - edge, low],
      [x, low + edge],
      [x, high - edge * 1.55],
      [x * shoulder, high],
      [-x * shoulder, high],
      [-x, high - edge * 1.55],
      [-x, low + edge],
    ].map(([a, b]) => [a, b, z]);
    if (prev) {
      for (let i = 0; i < 8; i++) {
        const next = (i + 1) % 8;
        tri(prev[i], prev[next], ring[next]);
        tri(prev[i], ring[next], ring[i]);
      }
    } else for (let i = 1; i < 7; i++) tri(ring[0], ring[i + 1], ring[i]);
    prev = ring;
  }
  for (let i = 1; i < 7; i++) tri(prev[0], prev[i], prev[i + 1]);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.computeVertexNormals();
  return new THREE.Mesh(geometry, material);
}

const brassTrim = mat(0xc79755, 0.34, 0.75);
const slate = mat(0x525d64, 0.46, 0.72);
function inset(group, width, z, y, length, h, material, count = 3) {
  const a = z - length / 2,
    b = z + length / 2,
    bevel = Math.min(length * 0.16, h * 0.42);
  for (const sign of [-1, 1]) {
    group.add(
      plate(
        material,
        0.003,
        [
          [a, y],
          [a + bevel, y + h / 2],
          [b, y + h / 2],
          [b - bevel, y - h / 2],
          [a, y - h / 2],
        ],
        { offsetX: (sign * width) / 2, bevel: 0.0008 },
      ),
    );
    if (!fine) continue;
    for (const t of [0.14, 0.86]) {
      const pin = cyl(
        Math.min(h * 0.13, 0.003),
        0.002,
        slate,
        sign * (width / 2 + 0.002),
        y,
        a + length * t,
      );
      pin.rotation.set(0, Math.PI / 2, 0);
      group.add(pin);
    }
    for (let i = 0; i < count; i++)
      group.add(
        box(
          0.0016,
          h * 0.51,
          0.003,
          i === 0 ? brassTrim : BLACK,
          sign * (width / 2 + 0.0018),
          y,
          z + (i - count / 2) * 0.007,
          -0.37,
        ),
      );
  }
}

function addReceiver(group, { style, body, width: w, height: h, front: a, rear: b, magZ }) {
  const top = h * 0.48,
    low = -h * 0.475,
    mid = h * 0.04;
  const ar = style === 'ar',
    stamped = style === 'ak';
  const span = b - a;
  const shoulder = stamped ? 0.42 : ar ? 0.71 : 0.82;
  group.add(
    shell(body, [
      [a, w * 0.76, mid - 0.004, top * 0.65],
      [a + 0.024, w * 0.94, mid - 0.004, top, shoulder],
      [b - 0.035, w * 0.94, mid - 0.004, top, shoulder],
      [b, w * 0.7, mid - 0.004, top * 0.65],
    ]),
  );
  group.add(
    plate(
      stamped ? GUNMETAL : body,
      w,
      [
        [a, mid],
        [a + 0.008, low * 0.53],
        [a + span * 0.12, low * 0.88],
        [b - span * 0.22, low],
        [b - 0.009, low * 0.57],
        [b, mid],
      ],
      { bevel: 0.004 },
    ),
  );
  if (ar)
    group.add(
      plate(body, w * 0.92, [
        [magZ - 0.049, -0.012],
        [magZ - 0.044, low - 0.021],
        [magZ + 0.039, low - 0.015],
        [magZ + 0.053, -0.012],
      ]),
    );
  const center = (a + b) / 2;
  inset(
    group,
    w,
    center,
    low * 0.45,
    span * 0.49,
    h * 0.27,
    stamped ? METAL : DARK,
    stamped ? 2 : 4,
  );
  group.add(box(w * 0.95, h * 0.14, span * 0.32, BLACK, 0, h * 0.235, center - span * 0.07));
  group.add(box(w * 0.968, h * 0.082, span * 0.15, slate, 0, h * 0.235, center));
  for (const s of [-1, 1]) {
    group.add(box(0.009, 0.012, 0.029, DARK, s * w * 0.48, -0.006, b - span * 0.2, 0.19));
    if (stamped)
      group.add(box(0.005, 0.009, span * 0.28, DARK, s * w * 0.47, 0.012, b - span * 0.25, 0.09));
  }
  if (fine)
    for (let i = 0; i < 4; i++)
      group.add(box(w * 0.952, h * 0.21, 0.004, DARK, 0, top * 0.47, a + 0.034 + i * 0.009, -0.28));
}

function addHandguard(group, { kind, z: b, length, material }) {
  const a = b - length;
  const wood = kind === 'wood',
    rail = kind === 'rail',
    round = kind === 'tube';
  const top = wood ? 0.034 : round ? 0.03 : 0.025;
  const low = wood ? -0.043 : round ? -0.029 : -0.035;
  const w = rail ? 0.056 : 0.059;
  group.add(
    shell(material, [
      [a, w * 0.82, low + 0.009, top - 0.005],
      [a + length * 0.13, w, low, top, round ? 0.38 : 0.63],
      [a + length * 0.78, w, low, top, round ? 0.38 : 0.63],
      [b, w * 0.86, low + 0.004, top - 0.003],
    ]),
  );
  for (const z of [a + 0.005, b - 0.005])
    group.add(
      shell(DARK, [
        [z - 0.005, w + 0.003, low - 0.001, top + 0.001],
        [z + 0.005, w + 0.003, low - 0.001, top + 0.001],
      ]),
    );
  if (rail) addRail(group, { y: top + 0.002, fromZ: a + 0.009, toZ: b - 0.009 });
  if (wood) {
    group.add(box(w + 0.002, 0.004, length * 0.8, DARK, 0, 0.01, (a + b) / 2));
    inset(group, w, (a + b) / 2, -0.011, length * 0.6, 0.019, WOOD, 0);
  } else {
    const n = Math.max(2, Math.floor(length / (kind === 'ribbed' ? 0.017 : 0.03)));
    const step = (length * 0.72) / n;
    for (let i = 0; i < n; i++) {
      const z = a + length * 0.14 + step * (i + 0.5);
      group.add(box(w + 0.001, 0.012, step * 0.66, BLACK, 0, 0.005, z, rail ? 0 : -0.28));
      if (fine) group.add(box(w + 0.002, 0.011, step * 0.28, DARK, 0, low + 0.012, z, 0.25));
    }
  }
  return {
    side: [w / 2, 0, a + Math.min(0.049, length * 0.35)],
    lower: [low, a + length * 0.46],
    front: [a + 0.016, top],
  };
}

function rifleLike(config, withHands) {
  const group = new THREE.Group();
  const body = config.body ?? GUNMETAL;
  const furn = config.furn ?? POLY;
  const length = config.len ?? 0.46;
  const height = config.hgt ?? 0.08;
  const width = config.wid ?? 0.056;
  const baseZ = config.bullpup ? 0.04 : -0.1;
  const front = baseZ - length / 2;
  const rear = baseZ + length / 2;

  const style =
    config.style ??
    (config.handguard === 'wood'
      ? 'ak'
      : config.handguard === 'rail' && !config.bullpup
        ? 'ar'
        : 'box');
  addReceiver(group, {
    style,
    body,
    width,
    height,
    front,
    rear,
    magZ: config.bullpup ? baseZ + length * 0.3 : baseZ - 0.06,
  });
  if (config.topRail) {
    addRail(group, { y: height * 0.48 + 0.003, fromZ: front + 0.02, toZ: rear - 0.03 });
  }
  let top = height * 0.48 + (config.topRail ? 0.009 : 0);
  if (config.carry) {
    const a = baseZ - length * 0.27,
      b = baseZ + length * 0.27;
    const y = height * 0.48;
    group.add(
      plate(DARK, 0.024, [
        [a, y - 0.006],
        [a + 0.024, y + 0.036],
        [b - 0.014, y + 0.036],
        [b, y - 0.006],
        [b - 0.018, y - 0.006],
        [b - 0.029, y + 0.022],
        [a + 0.034, y + 0.022],
        [a + 0.019, y - 0.006],
      ]),
    );
    top = y + 0.036;
  }
  const hgLength = config.hg ?? 0.24;
  const hgFront = front + 0.03 - hgLength;
  const sockets =
    hgLength > 0
      ? addHandguard(group, {
          kind: config.handguard ?? 'tube',
          z: front + 0.03,
          length: hgLength,
          material: furn,
        })
      : {
          side: [width / 2, 0, front + 0.045],
          lower: [-height * 0.4, front + 0.052],
          front: [front + 0.028, top],
        };
  const opticZ = config.carry ? baseZ : Math.max(front + 0.075, Math.min(-0.076, baseZ));
  sockets.sight = [
    top,
    opticZ,
    config.carry ? baseZ + length * 0.18 : rear - 0.049,
    ...sockets.front,
  ];
  const barrelLength = config.barrel ?? 0.3;
  const barrelRadius = config.br ?? 0.011;
  const barrelBack = hgLength > 0 ? hgFront + 0.05 : front + 0.02;
  group.add(cyl(barrelRadius, barrelLength, DARK, 0, 0.012, barrelBack - barrelLength / 2));
  // Heavier profile near the chamber and a crown at the muzzle.
  group.add(
    cyl(barrelRadius * 1.3, barrelLength * 0.3, DARK, 0, 0.012, barrelBack - barrelLength * 0.15),
  );
  let muzzleZ = barrelBack - barrelLength;
  if (hgLength > 0 && !config.suppressor && config.handguard !== 'none') {
    group.add(box(0.026, 0.03, 0.02, DARK, 0, 0.018, hgFront - 0.012));
  }
  if (!config.scope && !config.carry) {
    const [z, y] = sockets.front;
    const post = top + 0.017 - y;
    group.add(sight(box(0.005, post + 0.003, 0.006, DARK, 0, y + post / 2, z)));
    group.add(
      sight(
        mergedBoxes(
          DARK,
          [-1, 1].map((side) => [0.004, 0.026, 0.012, side * 0.011, y + 0.011, z]),
        ),
      ),
    );
    group.add(
      sight(
        mergedBoxes(
          DARK,
          [-1, 1].map((side) => [0.006, 0.016, 0.01, side * 0.007, top + 0.007, sockets.sight[2]]),
        ),
      ),
    );
  }
  if (config.suppressor) {
    muzzleZ = addSuppressor(group, { z: muzzleZ + 0.01 });
  } else {
    muzzleZ = addMuzzleDevice(group, {
      kind: config.muzzle ?? 'flash',
      z: muzzleZ,
      radius: barrelRadius,
    });
  }

  const magZ = config.bullpup ? baseZ + length * 0.3 : baseZ - 0.06;
  const mags = [];
  let magSpot = null;
  if (config.mag === 'box') {
    const drum = new THREE.Group();
    drum.userData.dir = new THREE.Vector3(0, -1, 0);
    drum.add(box(0.08, 0.12, 0.13, DARK, 0.015, -0.1, magZ));
    drum.add(
      mergedBoxes(BLACK, [
        [0.082, 0.006, 0.132, 0.015, -0.1, magZ],
        [0.006, 0.08, 0.06, 0.056, -0.1, magZ],
      ]),
    );
    group.add(drum);
    mags.push(drum);
    group.add(box(0.02, 0.03, 0.12, mat(0xb08a3a, 0.4, 0.7), 0.04, -0.02, magZ - 0.1));
    magSpot = { y: -0.1, z: magZ };
  } else if (config.mag === 'top') {
    const belt = new THREE.Group();
    belt.userData.dir = new THREE.Vector3(0, 1, 0.15);
    belt.add(box(0.05, 0.03, length * 0.85, BLACK, 0, height / 2 + 0.016, baseZ));
    belt.add(
      box(0.044, 0.006, length * 0.7, mat(0x3a3d42, 0.3, 0.4), 0, height / 2 + 0.033, baseZ),
    );
    group.add(belt);
    mags.push(belt);
    magSpot = { y: 0.06, z: baseZ };
  } else if (config.mag !== 'none' && config.mag !== 'grip') {
    if (style !== 'ar') {
      group.add(box(0.04, 0.024, 0.07, body, 0, -0.04, magZ));
    }
    mags.push(
      addMagazine(group, {
        z: magZ,
        height: config.magH ?? 0.15,
        curve: config.magCurve ?? (style === 'ar' ? -0.12 : 0),
        top: -0.05,
      }),
    );
    magSpot = { y: -0.11, z: magZ };
  }

  const gripZ = config.bullpup ? baseZ - length * 0.2 : baseZ + length * 0.28;
  addRifleGrip(group, {
    z: gripZ - 0.02,
    material: furn,
    rake: config.mag === 'grip' ? 0.15 : 0.3,
    length: 0.1,
  });
  if (config.mag === 'grip') {
    mags.push(
      addMagazine(group, {
        z: gripZ - 0.01,
        height: config.magH ?? 0.15,
        top: -0.13,
        width: 0.028,
        depth: 0.04,
      }),
    );
    magSpot = { y: -0.2, z: gripZ - 0.01 };
  }
  const stockSupport = new THREE.Group();
  if (config.foregrip) {
    stockSupport.add(box(0.026, 0.077, 0.03, BLACK, 0, sockets.lower[0] - 0.031, sockets.lower[1]));
  }

  addStock(group, {
    kind: config.stock ?? 'full',
    z: rear - 0.02,
    length: config.stockLen ?? 0.24,
    material: furn,
    bullpup: config.bullpup,
  });
  if (config.bullpup) {
    group.add(box(width + 0.004, height * 1.1, 0.014, BLACK, 0, -0.01, rear + 0.006));
  }
  if (config.scope) {
    addScope(group, { z: baseZ - 0.03, size: config.scope });
  }
  let boltHandle = null;
  if (config.bolt) {
    boltHandle = new THREE.Group();
    boltHandle.position.set(width / 2, 0.02, baseZ + length * 0.2);
    const lever = cyl(0.004, 0.04, DARK, 0.018, 0, 0);
    lever.rotation.set(0, 0, Math.PI / 2);
    boltHandle.add(lever);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.009, 10, 8), DARK);
    knob.position.set(0.04, -0.008, 0);
    boltHandle.add(knob);
    group.add(boltHandle);
  }
  if (config.bipod) {
    const [y, z] = sockets.lower;
    stockSupport.add(box(0.065, 0.014, 0.026, DARK, 0, y, z));
    for (const side of [-1, 1]) {
      stockSupport.add(box(0.011, 0.131, 0.013, DARK, side * 0.028, y - 0.056, z - 0.03, 0.5));
      stockSupport.add(box(0.017, 0.012, 0.022, BLACK, side * 0.028, y - 0.114, z - 0.061));
    }
  }
  if (stockSupport.children.length) group.add(stockSupport);
  const support = hgLength > 0 ? front + 0.03 - hgLength / 2 : baseZ - length * 0.3;
  if (withHands) {
    hands(group, true, support, gripZ - 0.01);
  }
  return {
    group: group,
    muzzle: new THREE.Vector3(0, 0.012, muzzleZ),
    base: new THREE.Vector3(0.2, -0.2, -0.34),
    support,
    sockets,
    stockSupport,
    silenced: !!config.suppressor,
    mags,
    boltHandle,
    reloadHand: withHands ? group.userData.reloadHand : null,
    handTo: magSpot ? new THREE.Vector3(0.015, magSpot.y + 0.045, magSpot.z - support) : null,
  };
}

function buildRifle(height = true) {
  return rifleLike(
    {
      len: 0.46,
      hgt: 0.085,
      body: METAL,
      furn: WOOD,
      handguard: 'wood',
      hg: 0.26,
      barrel: 0.36,
      br: 0.012,
      muzzle: 'brake',
      magH: 0.17,
      magCurve: -0.42,
      stock: 'wood',
      stockLen: 0.27,
    },
    height,
  );
}

function buildM4(height = true) {
  return rifleLike(
    {
      len: 0.44,
      hgt: 0.08,
      handguard: 'rail',
      hg: 0.28,
      barrel: 0.14,
      suppressor: true,
      topRail: true,
      magH: 0.16,
      stock: 'collapsible',
      stockLen: 0.24,
    },
    height,
  );
}

function buildSmg(height = true) {
  return rifleLike(
    {
      len: 0.34,
      hgt: 0.078,
      handguard: 'ribbed',
      hg: 0.13,
      barrel: 0.08,
      suppressor: true,
      magH: 0.15,
      magCurve: -0.3,
      stock: 'thin',
      stockLen: 0.2,
    },
    height,
  );
}

// The AWP is a single moulded chassis: forend, action bed, thumbhole grip and butt in one piece,
// with a black action, a heavy fluted barrel and a big scope on top.
function buildAwp(withHands = true) {
  const group = new THREE.Group();
  group.add(
    plate(
      GREEN,
      0.05,
      [
        [-0.56, 0.02],
        [-0.34, 0.02],
        [-0.34, 0.034],
        [0.12, 0.034],
        [0.16, 0.042],
        [0.45, 0.042],
        [0.45, -0.112],
        [0.3, -0.106],
        [0.09, -0.136],
        [0.04, -0.132],
        [0.022, -0.046],
        [-0.21, -0.046],
        [-0.3, -0.04],
        [-0.56, -0.026],
      ],
      {
        holes: [
          [
            [0.078, -0.012],
            [0.106, -0.088],
            [0.24, -0.078],
            [0.272, -0.032],
            [0.2, -0.006],
          ],
        ],
        bevel: 0.008,
      },
    ),
  );
  // Black action sitting in the chassis, with the scope rail on top.
  group.add(
    shell(DARK, [
      [-0.346, 0.029, 0.024, 0.054],
      [-0.303, 0.04, 0.028, 0.056],
      [0.078, 0.04, 0.029, 0.056],
      [0.112, 0.032, 0.03, 0.051],
    ]),
  );
  inset(group, 0.05, -0.398, -0.006, 0.22, 0.027, GREEN_STOCK, 5);
  inset(group, 0.05, 0.353, -0.04, 0.119, 0.047, GUNMETAL);
  group.add(
    shell(GREEN_STOCK, [
      [-0.562, 0.045, -0.023, 0.012],
      [-0.522, 0.052, -0.036, 0.015],
      [-0.333, 0.052, -0.039, 0.018],
      [-0.31, 0.05, -0.033, 0.016],
    ]),
  );
  addRail(group, { y: 0.059, fromZ: -0.3, toZ: 0.06 });
  group.add(cyl(0.014, 0.05, DARK, 0, 0.044, 0.128));
  group.add(box(0.005, 0.016, 0.085, BLACK, 0.0245, 0.02, -0.12));
  group.add(box(0.005, 0.009, 0.05, BARREL_STEEL, 0.025, 0.02, -0.11));
  group.add(
    mergedBoxes(
      DARK,
      [-0.5, -0.38, -0.02, 0.33, 0.41].map((positionZ) => [
        0.004,
        0.011,
        0.011,
        0.0245,
        positionZ > 0.2 ? -0.05 : -0.004,
        positionZ,
      ]),
    ),
  );
  group.add(box(0.008, 0.016, 0.012, DARK, 0, -0.03, -0.5));
  // Cheek piece and the thick recoil pad with its spacer.
  group.add(box(0.042, 0.022, 0.15, BLACK, 0, 0.052, 0.3));
  group.add(box(0.05, 0.156, 0.008, DARK, 0, -0.035, 0.454));
  group.add(box(0.052, 0.16, 0.022, BLACK, 0, -0.035, 0.468));
  // Trigger guard and trigger.
  group.add(
    plate(
      DARK,
      0.012,
      [
        [0.03, -0.042],
        [-0.062, -0.042],
        [-0.062, -0.076],
        [-0.052, -0.084],
        [0.03, -0.084],
      ],
      {
        holes: [
          [
            [0.022, -0.048],
            [-0.054, -0.048],
            [-0.054, -0.073],
            [-0.048, -0.078],
            [0.022, -0.078],
          ],
        ],
        bevel: 0.002,
      },
    ),
  );
  group.add(box(0.007, 0.024, 0.006, DARK, 0, -0.06, -0.012, 0.35));
  // Heavy fluted barrel and the muzzle brake.
  group.add(cyl(0.0145, 0.63, DARK, 0, 0.044, -0.655));
  group.add(cyl(0.019, 0.06, DARK, 0, 0.044, -0.37));
  group.add(
    mergedBoxes(BLACK, [
      [0.004, 0.004, 0.34, 0, 0.0585, -0.72],
      [0.004, 0.004, 0.34, 0.0145, 0.044, -0.72],
      [0.004, 0.004, 0.34, -0.0145, 0.044, -0.72],
    ]),
  );
  const muzzleZ = addMuzzleDevice(group, { kind: 'brake', z: -0.97, y: 0.044, radius: 0.0145 });
  // The long, fat scope is half the silhouette, so it is built larger than the stock one.
  const scope = new THREE.Group();
  addScope(scope, { z: -0.09, size: 'big' });
  scope.scale.setScalar(1.32);
  group.add(scope);
  const magazine = addMagazine(group, {
    z: -0.15,
    height: 0.085,
    top: -0.044,
    width: 0.034,
    depth: 0.07,
  });
  const boltHandle = new THREE.Group();
  boltHandle.position.set(0.02, 0.04, 0.07);
  const lever = cyl(0.0045, 0.045, BARREL_STEEL, 0.02, -0.006, 0);
  lever.rotation.set(0, 0, Math.PI / 2 - 0.5);
  boltHandle.add(lever);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.011, 12, 10), BLACK);
  knob.position.set(0.04, -0.018, 0);
  boltHandle.add(knob);
  group.add(boltHandle);
  const support = -0.42;
  if (withHands) {
    hands(group, true, support, 0.036);
  }
  return {
    group: group,
    muzzle: new THREE.Vector3(0, 0.044, muzzleZ),
    base: new THREE.Vector3(0.2, -0.2, -0.34),
    support,
    silenced: false,
    mags: [magazine],
    boltHandle,
    reloadHand: withHands ? group.userData.reloadHand : null,
    handTo: new THREE.Vector3(0.015, -0.065, -0.15 - support),
  };
}

function buildScout(height = true) {
  return rifleLike(
    {
      len: 0.46,
      hgt: 0.062,
      wid: 0.046,
      body: TAN,
      furn: TAN_STOCK,
      handguard: 'tube',
      hg: 0.18,
      barrel: 0.46,
      br: 0.011,
      muzzle: 'flash',
      magH: 0.07,
      stock: 'sniper',
      stockLen: 0.28,
      scope: 'small',
      bolt: true,
    },
    height,
  );
}

function shotgunLike(config, height) {
  const group = new THREE.Group();
  const body = config.body ?? METAL;
  const furn = config.furn ?? WOOD;
  const barrelLength = config.barrel ?? 0.6;
  group.add(
    shell(body, [
      [-0.202, 0.046, -0.024, 0.036],
      [-0.179, 0.054, -0.034, 0.044],
      [0.059, 0.054, -0.034, 0.044],
      [0.085, 0.05, -0.028, 0.04],
      [0.104, 0.042, -0.012, 0.026],
    ]),
  );
  inset(group, 0.054, -0.052, -0.014, 0.17, 0.023, DARK, 4);
  group.add(box(0.005, 0.02, 0.075, BARREL_STEEL, 0.0265, 0.012, -0.07));
  group.add(box(0.004, 0.022, 0.07, BLACK, 0.027, 0.012, -0.07));
  group.add(box(0.02, 0.006, 0.26, DARK, 0, 0.047, -0.05));
  group.add(cyl(0.016, barrelLength, DARK, 0, 0.022, -0.2 - barrelLength / 2));
  group.add(cyl(0.011, 0.012, BLACK, 0, 0.022, -0.2 - barrelLength - 0.004));
  group.add(sight(new THREE.Mesh(new THREE.SphereGeometry(0.004, 8, 6), STEEL)));
  group.children[group.children.length - 1].position.set(0, 0.042, -0.2 - barrelLength + 0.02);
  const mags = [];
  if (config.mag === 'box') {
    group.add(box(0.042, 0.022, 0.08, body, 0, -0.04, -0.06));
    mags.push(addMagazine(group, { z: -0.06, height: 0.11, width: 0.04, depth: 0.07, top: -0.05 }));
  } else {
    group.add(cyl(0.014, barrelLength * 0.78, DARK, 0, -0.018, -0.2 - barrelLength * 0.39));
    group.add(cyl(0.016, 0.014, BLACK, 0, -0.018, -0.2 - barrelLength * 0.78));
    group.add(box(0.03, 0.03, 0.012, DARK, 0, 0.002, -0.2 - barrelLength * 0.76));
  }
  if (config.stock !== 'none') {
    addStock(group, { kind: 'full', z: 0.1, length: 0.27, material: furn });
  }
  addRifleGrip(group, { z: 0.06, material: furn, rake: 0.32, length: 0.1 });
  const pump = new THREE.Group();
  pump.add(
    shell(furn, [
      [-0.405, 0.04, -0.041, 0.002],
      [-0.391, 0.053, -0.048, 0.006],
      [-0.26, 0.053, -0.048, 0.006],
      [-0.235, 0.042, -0.036, 0.004],
    ]),
  );
  inset(pump, 0.053, -0.321, -0.018, 0.109, 0.023, DARK, 6);
  const grooves = [];
  for (let positionZ = -0.39; positionZ < -0.25; positionZ += 0.018) {
    grooves.push([0.054, 0.004, 0.006, 0, -0.045, positionZ]);
  }
  pump.add(mergedBoxes(DARK, grooves));
  group.add(pump);
  if (height) {
    hands(group, false, 0, 0.05);
    const left = new THREE.Group();
    supportHand(left, -0.32, -0.062);
    pump.add(left);
    group.userData.reloadHand = left;
  }
  return {
    group: group,
    muzzle: new THREE.Vector3(0, 0.022, -0.21 - barrelLength),
    base: new THREE.Vector3(0.2, -0.2, -0.34),
    pump: config.pump ? pump : null,
    supportY: -0.062,
    reloadHand: group.userData.reloadHand,
    handTo: new THREE.Vector3(-0.014, -0.065, 0.26),
    sockets: {
      sight: [0.05, -0.068, 0.04, -0.2 - barrelLength + 0.029, 0.038],
      side: [0.015, 0.022, -0.2 - barrelLength + 0.058],
      lower: [-0.047, -0.35],
    },
    mags,
    shells: config.mag !== 'box',
    support: -0.32,
  };
}

const P90_MAG = new THREE.MeshStandardMaterial({
  color: 0x6a5a48,
  roughness: 0.25,
  transparent: true,
  opacity: 0.6,
});
const P90_ROUNDS = mat(0xc9a24c, 0.35, 0.9);

// The P90 shares nothing with a conventional rifle: one moulded shell with two hand loops, the
// magazine lying flat along the top and a sight bridge over the front of it.
function buildP90(withHands = true) {
  const group = new THREE.Group();
  group.add(
    plate(
      POLY,
      0.056,
      [
        [0.2, 0.004],
        [0.2, -0.09],
        [0.088, -0.09],
        [0.062, -0.076],
        [0.048, -0.15],
        [0.004, -0.15],
        [-0.006, -0.102],
        [-0.032, -0.088],
        [-0.058, -0.136],
        [-0.1, -0.136],
        [-0.126, -0.1],
        [-0.2, -0.066],
        [-0.2, 0.004],
      ],
      {
        holes: [
          [
            [0.056, -0.022],
            [0.086, -0.022],
            [0.082, -0.07],
            [0.062, -0.064],
          ],
          [
            [-0.008, -0.03],
            [-0.01, -0.078],
            [-0.03, -0.07],
            [-0.054, -0.03],
          ],
          [
            [-0.07, -0.03],
            [-0.066, -0.106],
            [-0.098, -0.106],
            [-0.118, -0.062],
            [-0.11, -0.03],
          ],
        ],
        bevel: 0.009,
      },
    ),
  );
  group.add(
    plate(
      GUNMETAL,
      0.05,
      [
        [0.2, 0.0],
        [0.2, 0.04],
        [0.13, 0.05],
        [-0.19, 0.05],
        [-0.2, 0.04],
        [-0.2, 0.0],
      ],
      { bevel: 0.006 },
    ),
  );
  group.add(
    shell(BLACK, [
      [0.198, 0.056, -0.091, 0.042],
      [0.208, 0.062, -0.094, 0.038],
      [0.216, 0.055, -0.081, 0.031],
    ]),
  );
  inset(group, 0.056, 0.146, -0.034, 0.096, 0.059, GUNMETAL, 4);
  inset(group, 0.056, -0.151, -0.026, 0.076, 0.042, DARK, 2);
  group.add(box(0.007, 0.024, 0.006, DARK, 0, -0.05, -0.03, 0.35));
  group.add(box(0.016, 0.012, 0.022, DARK, 0.03, 0.03, -0.1));
  group.add(box(0.005, 0.012, 0.06, BLACK, 0.0255, 0.02, 0.02));
  // Sight bridge with its rail, standing over the front of the magazine.
  group.add(
    plate(
      DARK,
      0.034,
      [
        [-0.192, 0.05],
        [-0.192, 0.102],
        [-0.062, 0.102],
        [-0.04, 0.084],
        [-0.04, 0.05],
      ],
      {
        holes: [
          [
            [-0.172, 0.05],
            [-0.172, 0.086],
            [-0.072, 0.086],
            [-0.062, 0.05],
          ],
        ],
        bevel: 0.004,
      },
    ),
  );
  addRail(group, { y: 0.105, fromZ: -0.186, toZ: -0.068 });
  group.add(cyl(0.009, 0.1, DARK, 0, 0.014, -0.25));
  group.add(cyl(0.0135, 0.04, DARK, 0, 0.014, -0.285));
  group.add(
    mergedBoxes(
      BLACK,
      [-1, 1].flatMap((side) => [
        [0.003, 0.014, 0.024, side * 0.0125, 0.014, -0.288],
        [0.014, 0.003, 0.024, 0, 0.014 + side * 0.0125, -0.288],
      ]),
    ),
  );
  const magazine = new THREE.Group();
  magazine.userData.dir = new THREE.Vector3(0, 0.16, 1).normalize();
  magazine.userData.bottom = new THREE.Vector3(0, 0.062, 0.09);
  magazine.add(box(0.05, 0.022, 0.27, P90_MAG, 0, 0.062, 0.0));
  magazine.add(box(0.036, 0.01, 0.23, P90_ROUNDS, 0, 0.06, 0.0));
  magazine.add(box(0.052, 0.024, 0.02, BLACK, 0, 0.062, 0.14));
  group.add(magazine);
  const support = -0.09;
  let reloadHand = null;
  if (withHands) {
    hands(group, false, 0, 0.018);
    // The off hand makes a fist around the front loop, thumb through it.
    reloadHand = new THREE.Group();
    reloadHand.add(
      mergedBoxes(SKIN, [
        [0.03, 0.072, 0.05, -0.03, -0.086, -0.086],
        ...[0, 1, 2].map((index) => [0.068, 0.021, 0.024, 0, -0.068 - index * 0.023, -0.118]),
        [0.02, 0.02, 0.046, 0.03, -0.05, -0.09],
        [0.056, 0.058, 0.06, -0.045, -0.105, -0.04, 0.2],
      ]),
    );
    reloadHand.add(box(0.075, 0.075, 0.45, SLEEVE, -0.1, -0.16, 0.16, 0.2));
    reloadHand.add(box(0.087, 0.087, 0.05, SLEEVE, -0.1, -0.122, -0.03, 0.2));
    group.add(reloadHand);
  }
  return {
    group: group,
    muzzle: new THREE.Vector3(0, 0.014, -0.306),
    base: new THREE.Vector3(0.2, -0.2, -0.34),
    support,
    supportY: -0.1,
    silenced: false,
    mags: [magazine],
    boltHandle: null,
    reloadHand,
    handTo: new THREE.Vector3(0.02, 0.15, 0.1),
  };
}

// The AUG: a one-piece polymer stock with the magazine behind the grip, a hand guard that loops
// from the bottom of the grip up to the fore-end, a folding vertical foregrip, and the scope
// built into the carry handle.
function buildAug(withHands = true) {
  const group = new THREE.Group();
  group.add(
    plate(
      GREEN_STOCK,
      0.05,
      [
        [-0.21, 0.04],
        [-0.21, -0.02],
        [-0.1, -0.035],
        [-0.062, -0.04],
        [-0.078, -0.136],
        [-0.03, -0.142],
        [-0.012, -0.05],
        [0.06, -0.05],
        [0.1, -0.076],
        [0.3, -0.096],
        [0.3, 0.05],
        [0.05, 0.05],
        [-0.05, 0.04],
      ],
      { bevel: 0.008 },
    ),
  );
  // Hand guard from the heel of the grip up to the fore-end, and the trigger inside it.
  group.add(box(0.022, 0.013, 0.15, GREEN_STOCK, 0, -0.085, -0.127, Math.PI / 4));
  group.add(box(0.007, 0.024, 0.006, DARK, 0, -0.055, -0.085, 0.35));
  const stockSupport = new THREE.Group();
  stockSupport.add(
    shell(GREEN_STOCK, [
      [-0.2, 0.016, -0.127, -0.018],
      [-0.192, 0.03, -0.141, -0.018],
      [-0.167, 0.03, -0.141, -0.018],
      [-0.16, 0.02, -0.119, -0.018],
    ]),
  );
  group.add(stockSupport, box(0.034, 0.02, 0.05, DARK, 0, -0.022, -0.18));
  // Aluminium receiver riding on top of the stock, ejection port on the right.
  group.add(
    shell(GUNMETAL, [
      [-0.21, 0.034, 0.033, 0.057],
      [-0.191, 0.042, 0.033, 0.067],
      [0.032, 0.042, 0.033, 0.067],
      [0.064, 0.035, 0.031, 0.055],
    ]),
  );
  inset(group, 0.05, 0.164, -0.017, 0.196, 0.045, GREEN, 4);
  inset(group, 0.05, -0.122, 0.006, 0.129, 0.032, GREEN, 3);
  group.add(box(0.005, 0.02, 0.07, BLACK, 0.0255, 0.026, 0.16));
  group.add(box(0.005, 0.011, 0.04, BARREL_STEEL, 0.026, 0.026, 0.168));
  group.add(box(0.012, 0.012, 0.03, DARK, 0.026, 0.0, -0.02));
  // Carry handle arch with the optic on top of it.
  group.add(
    plate(
      DARK,
      0.022,
      [
        [-0.17, 0.062],
        [-0.15, 0.108],
        [0.0, 0.108],
        [0.032, 0.062],
        [0.012, 0.062],
        [-0.008, 0.092],
        [-0.136, 0.092],
        [-0.15, 0.062],
      ],
      { bevel: 0.004 },
    ),
  );
  const optic = new THREE.Group();
  optic.position.y = 0.05;
  addScope(optic, { z: -0.07, size: 'small' });
  group.add(optic);
  // Barrel with its chamber sleeve and gas block, and the flash hider.
  group.add(cyl(0.011, 0.37, DARK, 0, 0.014, -0.39));
  group.add(cyl(0.017, 0.1, DARK, 0, 0.014, -0.255));
  group.add(box(0.02, 0.026, 0.05, DARK, 0.014, 0.022, -0.3));
  group.add(cyl(0.006, 0.09, DARK, 0.016, 0.03, -0.25));
  const muzzleZ = addMuzzleDevice(group, { kind: 'flash', z: -0.575, y: 0.014, radius: 0.011 });
  // Butt pad and sling swivel.
  group.add(box(0.052, 0.15, 0.014, BLACK, 0, -0.022, 0.307));
  group.add(box(0.008, 0.02, 0.024, DARK, 0.027, 0.03, 0.26));
  // Charging handle on the left of the receiver; the reload racks it.
  const boltHandle = new THREE.Group();
  boltHandle.position.set(-0.024, 0.052, -0.15);
  boltHandle.add(box(0.022, 0.012, 0.014, DARK, -0.008, 0, 0));
  group.add(boltHandle);
  // See-through waffle magazine with the rounds visible inside.
  const magazine = new THREE.Group();
  magazine.position.set(0, -0.07, 0.2);
  magazine.add(
    plate(
      P90_MAG,
      0.03,
      [
        [-0.03, 0.03],
        [-0.042, -0.15],
        [0.02, -0.156],
        [0.03, 0.03],
      ],
      { bevel: 0.004 },
    ),
  );
  magazine.add(
    plate(
      P90_ROUNDS,
      0.016,
      [
        [-0.02, 0.02],
        [-0.03, -0.13],
        [0.008, -0.134],
        [0.018, 0.02],
      ],
      { bevel: 0.002 },
    ),
  );
  magazine.add(
    mergedBoxes(BLACK, [
      ...[0, 1, 2, 3, 4].map((index) => [
        0.032,
        0.004,
        0.058,
        0,
        -0.02 - index * 0.026,
        -0.006 - index * 0.002,
      ]),
      [0.036, 0.012, 0.07, 0, -0.156, -0.011],
    ]),
  );
  magazine.userData.dir = new THREE.Vector3(0, -1, 0);
  magazine.userData.extension = { height: 0.156, width: 0.03, depth: 0.062, offset: -0.011 };
  magazine.userData.bottom = new THREE.Vector3(0, -0.23, 0.19);
  group.add(magazine);
  const support = -0.18;
  let reloadHand = null;
  if (withHands) {
    hands(group, false, 0, -0.05);
    // The off hand holds the foregrip as a fist.
    reloadHand = new THREE.Group();
    reloadHand.add(
      mergedBoxes(SKIN, [
        [0.03, 0.072, 0.05, -0.03, -0.09, -0.176],
        ...[0, 1, 2].map((index) => [0.068, 0.021, 0.024, 0, -0.07 - index * 0.023, -0.206]),
        [0.02, 0.02, 0.046, 0.03, -0.052, -0.176],
        [0.056, 0.058, 0.06, -0.045, -0.108, -0.13, 0.2],
      ]),
    );
    reloadHand.add(box(0.075, 0.075, 0.45, SLEEVE, -0.1, -0.165, 0.07, 0.2));
    reloadHand.add(box(0.087, 0.087, 0.05, SLEEVE, -0.1, -0.126, -0.12, 0.2));
    group.add(reloadHand);
  }
  return {
    group: group,
    muzzle: new THREE.Vector3(0, 0.014, muzzleZ),
    base: new THREE.Vector3(0.2, -0.2, -0.34),
    support,
    supportY: -0.09,
    stockSupport,
    silenced: false,
    mags: [magazine],
    boltHandle,
    reloadHand,
    // From the foregrip back to the magazine well behind the grip.
    handTo: new THREE.Vector3(0.02, -0.11, 0.37),
    // A bullpup reload: roll the rifle over and push it forward so the magazine behind the grip
    // comes into view, slap the fresh one home, then tug the charging handle.
    reloadPose(root, seg, pulse) {
      const show = seg(0.04, 0.2) * (1 - seg(0.8, 0.96));
      root.rotation.z += show * 0.5;
      root.rotation.y += show * 0.38;
      root.position.z -= show * 0.11;
      root.position.x -= show * 0.03;
      root.position.y += show * 0.035;
      const slap = pulse(0.72, 0.8);
      root.position.y += slap * 0.014;
      root.rotation.x -= slap * 0.035;
      const tug = pulse(0.86, 0.96);
      root.position.z += tug * 0.016;
      root.rotation.y -= tug * 0.07;
    },
  };
}

function buildShotgun(height = true) {
  return shotgunLike({ barrel: 0.62, pump: true, body: METAL, furn: WOOD }, height);
}

// ---- Melee. Blades are cut from their side outline; handles lie along z around y = -0.06 with
// the blade toward -z, which is the frame the rest poses and animations assume.

function knifeHandle(group, { length, material, z: positionZ = 0 }) {
  // Contoured grip: arched back, three shallow grooves underneath, steel pommel.
  const front = positionZ - length / 2;
  const back = positionZ + length / 2;
  group.add(
    plate(
      material,
      0.028,
      [
        [front, -0.043],
        ['q', positionZ, -0.038, back - 0.008, -0.043],
        [back, -0.05],
        [back, -0.076],
        [back - 0.012, -0.08],
        ['q', positionZ + length * 0.26, -0.07, positionZ + length * 0.13, -0.079],
        ['q', positionZ, -0.07, positionZ - length * 0.13, -0.079],
        ['q', positionZ - length * 0.3, -0.07, front, -0.078],
      ],
      { bevel: 0.007 },
    ),
  );
  group.add(box(0.03, 0.042, 0.012, DARK, 0, -0.061, back + 0.005));
  for (const z of [back - 0.01, front + 0.009]) {
    group.add(box(0.029, 0.039, 0.004, brassTrim, 0, -0.061, z));
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i < 6; i++)
      group.add(
        box(
          0.002,
          0.026,
          0.003,
          DARK,
          side * 0.014,
          -0.06,
          front + 0.021 + (i * (length - 0.042)) / 5,
          0.36,
        ),
      );
  }
}

// Each section follows the silhouette in the Y/Z plane. Taper the faces
// towards the tip and split the polished bevel from the skinnable flats.
function blade(group, stations, width = 0.007) {
  const faces = [[], [], []];
  const add = (target, ...points) => {
    for (const point of points) target.push(...point);
  };
  let prev;
  for (const [z, spine, edge, scale = 1] of stations) {
    const r = (width * scale) / 2;
    const at = (f) => spine + (edge - spine) * f;
    const ring = [
      [0, spine, z],
      [-r, at(0.19), z],
      [-r, at(0.67), z],
      [0, edge, z],
      [r, at(0.67), z],
      [r, at(0.19), z],
    ];
    if (prev) {
      for (let i = 0; i < 6; i++) {
        const j = (i + 1) % 6;
        const out = faces[[1, 0, 2, 2, 0, 1][i]];
        add(out, prev[i], ring[i], ring[j], prev[i], ring[j], prev[j]);
      }
    } else for (let i = 1; i < 5; i++) add(faces[0], ring[0], ring[i], ring[i + 1]);
    prev = ring;
  }
  for (let i = 1; i < 5; i++) add(faces[0], prev[0], prev[i + 1], prev[i]);
  faces.forEach((positions, index) => {
    const geo = new THREE.BufferGeometry();
    const uv = [];
    for (let i = 0; i < positions.length; i += 3)
      uv.push(-positions[i + 2] * SKIN_UV_SCALE, positions[i + 1] * SKIN_UV_SCALE);
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.computeVertexNormals();
    group.add(new THREE.Mesh(geo, [STEEL, slate, CHROME][index]));
  });
}

// Cross guard between handle and blade.
const guard = (group, positionZ, top, bottom, thickness = 0.03) =>
  group.add(
    plate(
      DARK,
      thickness,
      [
        [positionZ + 0.007, top + 0.004],
        [positionZ - 0.007, top],
        [positionZ - 0.007, bottom],
        [positionZ + 0.007, bottom - 0.004],
      ],
      { bevel: 0.003 },
    ),
  );

// A plain closed fist: the hand does not need individual fingers to read at this size.
function meleeHands(group, positionZ = 0, dynamicArm = false) {
  group.add(box(0.064, 0.084, 0.08, SKIN, 0, -0.06, positionZ));
  group.add(box(0.018, 0.04, 0.042, SKIN, 0.039, -0.046, positionZ - 0.016));
  const arm = box(0.075, 0.075, 0.45, SLEEVE, 0.03, -0.085, positionZ + 0.27, 0.06);
  group.add(arm);
  return dynamicArm ? arm : null;
}

function meleeResult(group, height, muzzleZ, base = new THREE.Vector3(0.16, -0.14, -0.3)) {
  const result = { group: group, muzzle: new THREE.Vector3(0, -0.05, muzzleZ), base, melee: true };
  if (height) {
    result.arm = meleeHands(group, 0, true);
  }
  return result;
}

// Combat knife: clip point, fuller along the flat, short double guard.
function buildKnife(height = true) {
  const group = new THREE.Group();
  knifeHandle(group, { length: 0.12, material: BLACK });
  guard(group, -0.066, -0.03, -0.094);
  blade(group, [
    [-0.07, -0.042, -0.079],
    [-0.093, -0.041, -0.085],
    [-0.173, -0.042, -0.086],
    [-0.21, -0.051, -0.083, 0.88],
    [-0.252, -0.058, -0.073, 0.56],
    [-0.279, -0.058, -0.059, 0.08],
  ]);
  group.add(box(0.008, 0.004, 0.078, slate, 0, -0.055, -0.137));
  return meleeResult(group, height, -0.3);
}

// Machete: long blade that widens toward a heavy, rounded tip.
function buildMachete(height = true) {
  const group = new THREE.Group();
  knifeHandle(group, { length: 0.15, material: BLACK });
  group.add(
    plate(
      BLACK,
      0.028,
      [
        [0.07, -0.074],
        [0.092, -0.07],
        [0.096, -0.092],
        [0.07, -0.09],
      ],
      { bevel: 0.005 },
    ),
  );
  blade(
    group,
    [
      [-0.074, -0.038, -0.079],
      [-0.128, -0.038, -0.092],
      [-0.31, -0.032, -0.103],
      [-0.46, -0.022, -0.123],
      [-0.511, -0.027, -0.119, 0.93],
      [-0.548, -0.044, -0.101, 0.72],
      [-0.566, -0.064, -0.08, 0.38],
      [-0.569, -0.071, -0.072, 0.1],
    ],
    0.009,
  );
  group.add(box(0.01, 0.005, 0.278, slate, 0, -0.052, -0.31));
  return meleeResult(group, height, -0.6, new THREE.Vector3(0.16, -0.12, -0.32));
}

// Axe: shaped haft with a flared knob, bearded head with a hammer poll.
function buildAxe(height = true) {
  const group = new THREE.Group();
  group.add(
    plate(
      WOOD,
      0.03,
      [
        [0.1, -0.04],
        [0.108, -0.06],
        [0.1, -0.084],
        [0.02, -0.078],
        [-0.47, -0.076],
        [-0.47, -0.044],
        [0.02, -0.042],
      ],
      { bevel: 0.007 },
    ),
  );
  group.add(
    mergedBoxes(
      BLACK,
      [0, 1, 2, 3].map((index) => [0.034, 0.04, 0.008, 0, -0.06, 0.02 + index * 0.02]),
    ),
  );
  group.add(
    plate(
      STEEL,
      0.018,
      [
        [-0.392, -0.086],
        [-0.388, -0.03],
        [-0.34, 0.07],
        ['q', -0.43, 0.125, -0.525, 0.078],
        [-0.472, -0.03],
        [-0.468, -0.086],
        [-0.455, -0.108],
        [-0.405, -0.108],
      ],
      { bevel: 0.0045 },
    ),
  );
  group.add(box(0.036, 0.05, 0.082, DARK, 0, -0.06, -0.43));
  group.add(
    plate(
      CHROME,
      0.021,
      [
        [-0.34, 0.07],
        ['q', -0.43, 0.125, -0.525, 0.078],
        [-0.514, 0.056],
        ['q', -0.429, 0.092, -0.351, 0.048],
      ],
      { bevel: 0.002 },
    ),
  );
  inset(group, 0.018, -0.431, 0.014, 0.087, 0.031, GUNMETAL, 3);
  for (const z of [-0.38, -0.36, 0.085])
    group.add(box(0.033, 0.036, 0.008, brassTrim, 0, -0.06, z));
  if (height) {
    meleeHands(group, 0.01);
  }
  return {
    group: group,
    muzzle: new THREE.Vector3(0, 0.1, -0.45),
    base: new THREE.Vector3(0.17, -0.16, -0.3),
    melee: true,
  };
}

// Karambit: hooked claw blade on a curved grip with a finger ring at the back.
function buildKarambit(height = true) {
  const group = new THREE.Group();
  group.add(
    plate(
      BLACK,
      0.026,
      [
        [-0.058, -0.04],
        [0.02, -0.036],
        [0.062, -0.046],
        [0.062, -0.072],
        [0.02, -0.08],
        [-0.058, -0.085],
      ],
      { bevel: 0.007 },
    ),
  );
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.006, 8, 20), DARK);
  ring.position.set(0, -0.06, 0.084);
  ring.rotation.y = Math.PI / 2;
  group.add(ring);
  group.add(box(0.03, 0.05, 0.01, DARK, 0, -0.062, -0.058));
  blade(group, [
    [-0.055, -0.041, -0.084],
    [-0.096, -0.035, -0.084],
    [-0.132, -0.024, -0.07],
    [-0.159, -0.006, -0.049, 0.89],
    [-0.178, 0.013, -0.022, 0.62],
    [-0.19, 0.033, 0.012, 0.4],
    [-0.194, 0.045, 0.044, 0.05],
  ]);
  const trim = new THREE.Mesh(new THREE.TorusGeometry(0.0165, 0.0018, 6, 24), brassTrim);
  trim.rotation.y = Math.PI / 2;
  trim.position.copy(ring.position);
  group.add(trim);
  inset(group, 0.026, 0, -0.059, 0.095, 0.027, GUNMETAL, 5);
  return meleeResult(group, height, -0.18);
}

// Butterfly knife: two skeletonised handles around a slim blade, on a pivot the animation spins.
function buildButterfly(height = true) {
  const group = new THREE.Group();
  const spin = new THREE.Group();
  spin.position.set(0, -0.06, 0);
  const knife = new THREE.Group();
  knife.position.set(0, 0.06, 0);
  spin.add(knife);
  const slot = (start) => [
    [start, -0.054],
    [start + 0.022, -0.054],
    [start + 0.022, -0.066],
    [start, -0.066],
  ];
  const hinge = new THREE.Group();
  hinge.position.set(0, -0.06, -0.056);
  const swinging = new THREE.Group();
  swinging.position.copy(hinge.position).negate();
  hinge.add(swinging);
  knife.add(hinge);
  for (const side of [-1, 1]) {
    const handle = side === 1 ? swinging : knife;
    handle.add(
      plate(
        METAL,
        0.011,
        [
          [-0.062, -0.047],
          [0.062, -0.047],
          [0.067, -0.06],
          [0.062, -0.073],
          [-0.062, -0.073],
        ],
        { offsetX: side * 0.0105, holes: [slot(-0.05), slot(-0.012), slot(0.026)], bevel: 0.0025 },
      ),
    );
  }
  knife.add(box(0.034, 0.012, 0.012, DARK, 0, -0.06, -0.056));
  for (const [side, parent] of [
    [-1, knife],
    [1, swinging],
  ])
    parent.add(box(0.013, 0.028, 0.008, DARK, side * 0.01, -0.06, 0.066));
  blade(
    knife,
    [
      [-0.056, -0.047, -0.073],
      [-0.092, -0.043, -0.074],
      [-0.157, -0.041, -0.079],
      [-0.198, -0.046, -0.078, 0.88],
      [-0.229, -0.055, -0.071, 0.58],
      [-0.249, -0.063, -0.064, 0.08],
    ],
    0.006,
  );
  const pivot = cyl(0.006, 0.037, brassTrim, 0, -0.06, -0.056);
  pivot.rotation.set(0, Math.PI / 2, 0);
  knife.add(pivot);
  group.add(spin);
  const result = meleeResult(group, height, -0.26);
  result.spin = spin;
  result.hinge = hinge;
  return result;
}

// Bayonet: wooden grip, muzzle ring on the guard, long spear-point blade with a fuller.
function buildBayonet(height = true) {
  const group = new THREE.Group();
  knifeHandle(group, { length: 0.13, material: WOOD });
  guard(group, -0.072, -0.03, -0.094, 0.034);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.012, 0.004, 8, 16), DARK);
  ring.position.set(0, -0.02, -0.072);
  group.add(ring);
  blade(group, [
    [-0.076, -0.043, -0.082],
    [-0.116, -0.042, -0.084],
    [-0.247, -0.042, -0.084],
    [-0.298, -0.046, -0.08, 0.83],
    [-0.325, -0.053, -0.073, 0.61],
    [-0.354, -0.062, -0.063, 0.08],
  ]);
  group.add(box(0.008, 0.004, 0.173, slate, 0, -0.059, -0.193));
  return meleeResult(group, height, -0.37, new THREE.Vector3(0.16, -0.14, -0.32));
}

// M9: wide clip point with saw teeth cut into the spine.
function buildM9(height = true) {
  const group = new THREE.Group();
  knifeHandle(group, { length: 0.13, material: BLACK });
  guard(group, -0.073, -0.026, -0.1, 0.036);
  const sections = [
    [-0.078, -0.039, -0.083],
    [-0.094, -0.039, -0.095],
  ];
  for (let i = 0; i < 7; i++) {
    const z = -0.098 - i * 0.018;
    sections.push([z, -0.04, -0.095], [z - 0.008, -0.033, -0.095]);
  }
  blade(
    group,
    [
      ...sections,
      [-0.235, -0.038, -0.095],
      [-0.263, -0.052, -0.092, 0.91],
      [-0.306, -0.061, -0.081, 0.48],
      [-0.333, -0.064, -0.065, 0.08],
    ],
    0.009,
  );
  group.add(box(0.01, 0.005, 0.119, slate, 0, -0.057, -0.168));
  return meleeResult(group, height, -0.36, new THREE.Vector3(0.16, -0.14, -0.32));
}

// Katana: gently curved blade, round guard, gold collar, cord-wrapped grip.
function buildKatana(height = true) {
  const group = new THREE.Group();
  group.add(box(0.03, 0.036, 0.22, BLACK, 0, -0.06, 0.02));
  const wrap = [];
  for (let index = 0; index < 8; index++) {
    wrap.push([0.032, 0.038, 0.01, 0, -0.06, -0.07 + index * 0.025, 0, 0, index % 2 ? 0.5 : -0.5]);
  }
  group.add(mergedBoxes(mat(0x6b1f1f, 0.8, 0), wrap));
  group.add(box(0.034, 0.04, 0.016, DARK, 0, -0.06, 0.135));
  group.add(cyl(0.04, 0.008, DARK, 0, -0.06, -0.095));
  group.add(box(0.034, 0.044, 0.02, mat(0xb08a3a, 0.4, 0.7), 0, -0.058, -0.108));
  const curve = Array.from({ length: 17 }, (_, i) => {
    const t = i / 16;
    const y = -0.043 - 0.016 * t + 0.031 * t * t;
    return [-0.109 - 0.593 * t, y, y - 0.034 + 0.006 * t, 1 - 0.2 * t];
  });
  blade(group, [...curve, [-0.731, -0.026, -0.047, 0.62], [-0.755, -0.023, -0.024, 0.08]], 0.0065);
  group.add(cyl(0.041, 0.003, brassTrim, 0, -0.06, -0.098));
  const result = meleeResult(group, false, -0.75, new THREE.Vector3(0.17, -0.13, -0.34));
  if (height) {
    const grip = (positionZ) => {
      const hand = new THREE.Group();
      hand.add(box(0.06, 0.072, 0.07, SKIN, 0, -0.06, positionZ));
      hand.add(box(0.016, 0.04, 0.036, SKIN, 0.036, -0.05, positionZ - 0.012));
      return hand;
    };
    group.add(grip(-0.03));
    result.leftHand = grip(0.09);
    group.add(result.leftHand);
    result.arm = box(0.075, 0.075, 0.45, SLEEVE, 0, 0, 0);
    result.arm2 = box(0.075, 0.075, 0.45, SLEEVE, 0, 0, 0);
    group.add(result.arm, result.arm2);
  }
  return result;
}

const SLIDE_BACK_Z = 0.035;

function addPistolGrip(group, { gripMat, panelMat, rake, gripLength, gripTopZ, extendedMag }) {
  const centerY = -0.03 - (gripLength / 2) * Math.cos(rake);
  const centerZ = gripTopZ + (gripLength / 2) * Math.sin(rake);
  // Grip cut to a real outline: straight front strap, humped backstrap, beavertail on top.
  const down = [Math.sin(rake), -Math.cos(rake)];
  const fore = [-Math.cos(rake), -Math.sin(rake)];
  const at = (along, across) => [
    gripTopZ + down[0] * gripLength * along + fore[0] * across,
    -0.03 + down[1] * gripLength * along + fore[1] * across,
  ];
  group.add(
    plate(
      gripMat,
      0.03,
      [
        at(-0.05, 0.023),
        at(0.35, 0.02),
        at(1, 0.022),
        at(1, -0.025),
        at(0.55, -0.029),
        at(0.12, -0.024),
        at(-0.02, -0.036),
        at(-0.12, -0.03),
      ],
      { bevel: 0.006 },
    ),
  );
  if (panelMat !== gripMat) {
    group.add(box(0.034, gripLength * 0.72, 0.034, panelMat, 0, centerY + 0.006, centerZ, -rake));
  } else {
    // Moulded grip texture.
    group.add(
      mergedBoxes(
        DARK,
        [0.3, 0.44, 0.58, 0.72, 0.86].map((along) => [
          0.032,
          0.004,
          0.03,
          0,
          -0.03 + down[1] * gripLength * along,
          gripTopZ + down[0] * gripLength * along,
          -rake,
        ]),
      ),
    );
  }
  const bottomY = centerY - (gripLength / 2) * Math.cos(rake);
  const bottomZ = centerZ + (gripLength / 2) * Math.sin(rake);
  const plateDepth = extendedMag ? 0.05 : 0.009;
  const mag = new THREE.Group();
  mag.userData.dir = new THREE.Vector3(0, -Math.cos(rake), Math.sin(rake));
  mag.userData.bottom = new THREE.Vector3(0, bottomY, bottomZ);
  mag.add(box(0.024, gripLength * 0.9, 0.038, DARK, 0, centerY + 0.005, centerZ, -rake));
  mag.add(
    box(
      0.032,
      plateDepth,
      0.048,
      DARK,
      0,
      bottomY - plateDepth / 2 + 0.004,
      bottomZ + (plateDepth / 2) * Math.sin(rake),
      -rake,
    ),
  );
  group.add(mag);
  return mag;
}

function addTriggerGuard(group, frontZ, bottomY = -0.052) {
  // A closed loop with the trigger inside, rather than two loose bars.
  group.add(
    plate(
      DARK,
      0.012,
      [
        [0.008, -0.028],
        [frontZ - 0.006, -0.028],
        [frontZ - 0.006, bottomY + 0.004],
        [frontZ + 0.002, bottomY - 0.004],
        [0.004, bottomY - 0.004],
        [0.008, bottomY + 0.004],
      ],
      {
        holes: [
          [
            [0.002, -0.032],
            [frontZ, -0.032],
            [frontZ, bottomY + 0.004],
            [frontZ + 0.004, bottomY + 0.001],
            [0.002, bottomY + 0.001],
          ],
        ],
        bevel: 0.002,
      },
    ),
  );
  group.add(box(0.006, 0.019, 0.005, DARK, 0, -0.04, frontZ * 0.4, 0.3));
}

function buildSlide({ length, material, height = 0.034, width = 0.031, slideCut = false }) {
  const slide = new THREE.Group();
  const frontZ = SLIDE_BACK_Z - length;
  const topY = 0.008 + height / 2;
  if (slideCut) {
    const rearLength = length * 0.56;
    slide.add(
      shell(material, [
        [SLIDE_BACK_Z - rearLength, width, 0.008 - height / 2, topY],
        [SLIDE_BACK_Z - 0.008, width, 0.008 - height / 2, topY],
        [SLIDE_BACK_Z, width * 0.78, 0.012 - height / 2, topY - 0.005],
      ]),
    );
    const frontLength = length - rearLength;
    const frontCenterZ = frontZ + frontLength / 2;
    for (const side of [-1, 1]) {
      slide.add(
        box(0.006, height * 0.82, frontLength, material, side * 0.0125, 0.004, frontCenterZ),
      );
    }
    slide.add(box(width, 0.012, 0.014, material, 0, topY - 0.006, frontZ + 0.007));
    slide.add(cyl(0.0085, frontLength, DARK, 0, 0.008, frontCenterZ));
  } else {
    const low = 0.008 - height / 2;
    slide.add(
      shell(material, [
        [frontZ, width * 0.74, low + 0.005, topY - 0.005],
        [frontZ + 0.012, width, low, topY, 0.53],
        [SLIDE_BACK_Z - 0.068, width, low, topY, 0.55],
        [SLIDE_BACK_Z - 0.007, width, low, topY, 0.78],
        [SLIDE_BACK_Z, width * 0.83, low + 0.003, topY - 0.006],
      ]),
    );
    slide.add(
      box(0.014, 0.004, 0.034, BARREL_STEEL, 0.004, topY - 0.0005, SLIDE_BACK_Z - length * 0.42),
    );
  }
  // Raked cocking serrations at the back and a shorter set at the front.
  for (let index = 0; index < 6; index++) {
    slide.add(
      box(
        width + 0.002,
        height * 0.6,
        0.0028,
        DARK,
        0,
        0.006,
        SLIDE_BACK_Z - 0.011 - index * 0.006,
        0.3,
      ),
    );
  }
  if (!slideCut) {
    for (let index = 0; index < 4; index++) {
      slide.add(
        box(
          width + 0.002,
          height * 0.5,
          0.0028,
          DARK,
          0,
          0.004,
          frontZ + 0.022 + index * 0.006,
          0.3,
        ),
      );
    }
  }
  slide.add(box(0.004, 0.012, 0.03, BLACK, width / 2, topY - 0.008, SLIDE_BACK_Z - length * 0.42));
  slide.add(sight(box(0.005, 0.008, 0.006, DARK, 0, topY + 0.004, frontZ + 0.009)));
  for (const side of [-1, 1]) {
    slide.add(
      sight(box(0.009, 0.008, 0.006, DARK, side * 0.0085, topY + 0.004, SLIDE_BACK_Z - 0.006)),
    );
  }
  slide.add(cyl(0.0068, 0.008, DARK, 0, 0.006, frontZ - 0.002));
  slide.add(cyl(0.0042, 0.01, BLACK, 0, 0.006, frontZ - 0.003));
  return { slide, frontZ };
}

function pistolLike(config, height) {
  const group = new THREE.Group();
  const length = config.length ?? 0.19;
  const slideMat = config.slideMat ?? METAL;
  const frameMat = config.frameMat ?? POLY;
  const gripMat = config.gripMat ?? frameMat;
  const pistols = [];
  const slides = [];
  const mags = [];
  let muzzleZ = 0;
  const buildOne = (positionX) => {
    const pistol = new THREE.Group();
    pistol.position.x = positionX;
    const { slide, frontZ } = buildSlide({
      length,
      material: slideMat,
      height: config.slideHeight,
      slideCut: config.slideCut,
    });
    pistol.add(slide);
    const frameFrontZ = frontZ + length * 0.1;
    const frameLength = SLIDE_BACK_Z - 0.006 - frameFrontZ;
    pistol.add(
      shell(frameMat, [
        [frameFrontZ, 0.026, -0.027, -0.008],
        [frameFrontZ + 0.016, 0.03, -0.031, -0.008],
        [frameFrontZ + frameLength * 0.76, 0.032, -0.03, -0.008],
        [SLIDE_BACK_Z, 0.027, -0.024, -0.008],
      ]),
    );
    inset(pistol, 0.031, -0.032, -0.019, 0.043, 0.013, DARK, 2);
    pistol.add(box(0.012, 0.008, 0.008, DARK, 0.016, -0.014, -0.012));
    pistol.add(box(0.006, 0.008, 0.022, DARK, -0.016, -0.012, 0.012));
    if (config.rail) {
      pistol.add(box(0.024, 0.008, 0.05, frameMat, 0, -0.033, frameFrontZ + 0.03));
      for (let index = 0; index < 3; index++) {
        pistol.add(box(0.026, 0.004, 0.005, DARK, 0, -0.037, frameFrontZ + 0.012 + index * 0.014));
      }
    }
    addTriggerGuard(pistol, config.slideCut ? -0.058 : -0.05);
    mags.push(
      addPistolGrip(pistol, {
        gripMat,
        panelMat: config.panelMat ?? gripMat,
        rake: config.rake ?? 0.22,
        gripLength: config.gripLength ?? 0.1,
        gripTopZ: 0.016,
        extendedMag: config.extendedMag,
      }),
    );
    if (config.hammer) {
      pistol.add(box(0.01, 0.017, 0.01, DARK, 0, 0.02, SLIDE_BACK_Z + 0.004, -0.35));
    }
    if (config.frontMag) {
      pistol.add(box(0.024, 0.075, 0.03, DARK, 0, -0.068, frameFrontZ + 0.03, 0.3));
      pistol.add(box(0.027, 0.009, 0.036, DARK, 0, -0.105, frameFrontZ + 0.018, 0.3));
    }
    muzzleZ = frontZ - 0.006;
    group.add(pistol);
    pistols.push(pistol);
    slides.push(slide);
  };
  buildOne(0);
  if (config.dual) {
    buildOne(-0.24);
  }
  if (config.suppressor) {
    group.add(cyl(0.008, 0.014, DARK, 0, 0.006, muzzleZ - 0.004));
    group.add(cyl(0.017, 0.15, BLACK, 0, 0.006, muzzleZ - 0.085));
    for (const positionZ of [muzzleZ - 0.014, muzzleZ - 0.156]) {
      group.add(cyl(0.0185, 0.008, DARK, 0, 0.006, positionZ));
    }
    muzzleZ -= 0.162;
  }
  let reloadHand = null;
  if (height) {
    hands(group, false);
    if (config.dual) {
      pistols[1].add(box(0.05, 0.06, 0.1, SKIN, 0, -0.1, 0.03));
      pistols[1].add(box(0.075, 0.075, 0.45, SLEEVE, -0.04, -0.14, 0.3, 0.1));
    } else {
      reloadHand = new THREE.Group();
      reloadHand.add(box(0.055, 0.05, 0.1, SKIN, 0, 0, 0));
      reloadHand.add(box(0.075, 0.075, 0.45, SLEEVE, -0.04, -0.03, 0.3, 0.25));
      reloadHand.visible = false;
      group.add(reloadHand);
    }
  }
  return {
    group: group,
    muzzle: new THREE.Vector3(0, 0.006, muzzleZ),
    base: new THREE.Vector3(config.dual ? 0.12 : 0.17, -0.17, -0.3),
    silenced: !!config.suppressor,
    mags,
    reloadHand,
    slides,
    sockets: {
      pistol: true,
      sightParents: slides,
      sight: [
        0.008 + (config.slideHeight ?? 0.034) / 2,
        -0.055,
        0.026,
        SLIDE_BACK_Z - length + 0.014,
        0.008 + (config.slideHeight ?? 0.034) / 2,
      ],
      side: [0.014, -0.019, SLIDE_BACK_Z - length * 0.9 + 0.031],
    },
    ...(config.dual
      ? {
          leftGrip: new THREE.Vector3(-0.24, -0.1, 0.03),
          muzzle2: new THREE.Vector3(-0.24, 0.006, muzzleZ),
          pistols,
        }
      : null),
  };
}

function buildPistol(height = true) {
  return pistolLike(
    { length: 0.19, slideMat: METAL, frameMat: POLY, hammer: true, rail: true, gripLength: 0.106 },
    height,
  );
}

function buildTec9(height = true) {
  const group = new THREE.Group();
  group.add(
    shell(GUNMETAL, [
      [-0.12, 0.031, -0.016, 0.02],
      [-0.106, 0.036, -0.021, 0.024],
      [0.022, 0.036, -0.021, 0.024],
      [0.031, 0.03, -0.015, 0.019],
    ]),
  );
  inset(group, 0.036, -0.05, -0.005, 0.091, 0.019, METAL);
  const bolt = new THREE.Group();
  bolt.add(cyl(0.005, 0.014, DARK, -0.022, 0.014, -0.06));
  bolt.children[0].rotation.set(0, 0, Math.PI / 2);
  group.add(bolt);
  const shroudCenterZ = -0.163;
  group.add(cyl(0.016, 0.086, BLACK, 0, 0.004, shroudCenterZ));
  for (let index = 0; index < 5; index++) {
    for (const side of [-1, 1]) {
      group.add(
        box(0.004, 0.008, 0.01, DARK, side * 0.015, 0.004, shroudCenterZ - 0.034 + index * 0.017),
      );
    }
  }
  group.add(cyl(0.0065, 0.012, DARK, 0, 0.004, -0.211));
  group.add(cyl(0.004, 0.014, BLACK, 0, 0.004, -0.212));
  group.add(sight(box(0.005, 0.009, 0.006, DARK, 0, 0.024, -0.198)));
  group.add(sight(box(0.02, 0.01, 0.008, DARK, 0, 0.028, 0.022)));
  const tecMag = new THREE.Group();
  tecMag.userData.dir = new THREE.Vector3(0, -1, 0);
  tecMag.userData.bottom = new THREE.Vector3(0, -0.14, -0.082);
  tecMag.add(box(0.024, 0.12, 0.03, DARK, 0, -0.078, -0.082));
  tecMag.add(box(0.027, 0.01, 0.034, DARK, 0, -0.14, -0.082));
  group.add(tecMag);
  addTriggerGuard(group, -0.06);
  addPistolGrip(group, {
    gripMat: POLY,
    panelMat: POLY,
    rake: 0.28,
    gripLength: 0.095,
    gripTopZ: 0.012,
  });
  if (height) {
    hands(group, false);
  }
  return {
    group: group,
    muzzle: new THREE.Vector3(0, 0.004, -0.22),
    base: new THREE.Vector3(0.17, -0.17, -0.3),
    mags: [tecMag],
    slides: [bolt],
  };
}

function buildDeagle(height = true) {
  const group = new THREE.Group();
  // The fixed barrel block with its ribbed top, which is what makes the silhouette.
  group.add(
    shell(CHROME, [
      [-0.229, 0.03, 0.004, 0.042],
      [-0.214, 0.04, -0.011, 0.047],
      [-0.141, 0.04, -0.011, 0.047],
      [-0.105, 0.038, -0.011, 0.044],
    ]),
  );
  inset(group, 0.04, -0.165, 0.012, 0.079, 0.022, GUNMETAL);
  group.add(box(0.016, 0.007, 0.2, DARK, 0, 0.05, -0.125));
  group.add(
    mergedBoxes(
      BLACK,
      [0, 1, 2, 3, 4].map((index) => [0.018, 0.003, 0.004, 0, 0.054, -0.2 + index * 0.02]),
    ),
  );
  group.add(cyl(0.0085, 0.008, BLACK, 0, 0.016, -0.228));
  group.add(sight(box(0.005, 0.012, 0.006, DARK, 0, 0.058, -0.218)));
  const slide = new THREE.Group();
  slide.add(
    plate(
      CHROME,
      0.042,
      [
        [0.042, -0.012],
        [0.042, 0.03],
        [0.034, 0.04],
        [-0.106, 0.04],
        [-0.106, -0.012],
      ],
      { bevel: 0.006 },
    ),
  );
  for (let index = 0; index < 6; index++) {
    slide.add(box(0.044, 0.03, 0.003, DARK, 0, 0.012, 0.032 - index * 0.007, 0.3));
  }
  slide.add(box(0.005, 0.014, 0.036, BLACK, 0.0195, 0.024, -0.062));
  slide.add(box(0.005, 0.008, 0.02, BARREL_STEEL, 0.02, 0.024, -0.056));
  for (const side of [-1, 1]) {
    slide.add(box(0.006, 0.01, 0.014, DARK, side * 0.023, 0.03, 0.03));
  }
  slide.add(sight(box(0.014, 0.008, 0.008, DARK, 0, 0.044, 0.034)));
  group.add(slide);
  group.add(
    plate(
      DARK,
      0.034,
      [
        [0.04, -0.012],
        [0.04, -0.036],
        [-0.03, -0.038],
        [-0.2, -0.03],
        [-0.214, -0.012],
      ],
      { bevel: 0.005 },
    ),
  );
  group.add(box(0.012, 0.022, 0.012, DARK, 0, 0.036, 0.05, -0.4));
  group.add(box(0.008, 0.008, 0.024, DARK, -0.02, -0.02, 0.012));
  addTriggerGuard(group, -0.068, -0.062);
  const deagleMag = addPistolGrip(group, {
    gripMat: POLY,
    panelMat: POLY,
    rake: 0.25,
    gripLength: 0.115,
    gripTopZ: 0.02,
  });
  if (height) {
    hands(group, false, 0, 0.014);
  }
  return {
    group: group,
    muzzle: new THREE.Vector3(0, 0.016, -0.236),
    base: new THREE.Vector3(0.17, -0.17, -0.3),
    mags: [deagleMag],
    slides: [slide],
  };
}

export function buildLauncher(addHands) {
  const group = new THREE.Group();
  group.add(cyl(0.032, 0.95, GREEN, 0, 0.03, -0.12));
  group.add(tube(0.032, 0.052, 0.128, DARK, 0, 0.03, 0.295));
  group.add(cyl(0.043, 0.194, WOOD, 0, 0.03, 0.085));
  for (const z of [-0.529, -0.284, -0.022, 0.183, 0.348]) {
    group.add(cyl(z === 0.348 ? 0.054 : 0.044, 0.016, BLACK, 0, 0.03, z));
  }
  group.add(tube(0.056, 0.03, 0.116, GREEN, 0, 0.03, -0.595));
  group.add(tube(0.034, 0.056, 0.137, GREEN_STOCK, 0, 0.03, -0.721));
  group.add(tube(0.006, 0.034, 0.11, DARK, 0, 0.03, -0.844));
  group.add(cyl(0.056, 0.009, brassTrim, 0, 0.03, -0.654));
  group.add(
    shell(DARK, [
      [-0.237, 0.03, -0.026, 0.016],
      [-0.223, 0.042, -0.037, 0.021],
      [0.032, 0.042, -0.037, 0.021],
      [0.056, 0.028, -0.018, 0.014],
    ]),
  );
  inset(group, 0.042, -0.092, -0.017, 0.142, 0.024, slate);
  for (const z of [0.02, -0.2]) group.add(box(0.034, 0.111, 0.04, BLACK, 0, -0.067, z, -0.14));
  group.add(box(0.024, 0.059, 0.062, DARK, -0.034, 0.073, -0.113));
  if (addHands) addHands(group, true, -0.2);
  return compactGun({
    group,
    launcher: true,
    muzzle: new THREE.Vector3(0, 0.03, -0.9),
    base: new THREE.Vector3(0.18, -0.16, -0.36),
    support: -0.2,
  });
}

export function buildC4(height = true) {
  const group = new THREE.Group();
  const CLAY = mat(0xb9a57a, 0.85, 0);
  const TAPE = mat(0x2a2b2e, 0.7, 0.1);
  for (const positionX of [-0.055, 0, 0.055]) {
    group.add(box(0.05, 0.045, 0.26, CLAY, positionX, 0, -0.13));
  }
  group.add(box(0.17, 0.05, 0.03, TAPE, 0, 0, -0.04));
  group.add(box(0.17, 0.05, 0.03, TAPE, 0, 0, -0.22));
  group.add(box(0.11, 0.025, 0.13, BLACK, 0, 0.034, -0.13));
  group.add(box(0.08, 0.004, 0.035, mat(0x7dbb6a, 0.4, 0), 0, 0.048, -0.09));
  group.add(
    shell(DARK, [
      [-0.222, 0.111, 0.022, 0.035],
      [-0.21, 0.126, 0.022, 0.045],
      [-0.053, 0.126, 0.022, 0.045],
      [-0.042, 0.105, 0.022, 0.033],
    ]),
  );
  for (let i = 0; i < 4; i++)
    group.add(box(0.012, 0.002, 0.02, GUNMETAL, -0.028 + i * 0.018, 0.051, -0.09));
  const keys = [];
  const KEY = mat(0x8c8f94, 0.5, 0.3);
  for (let row = 0; row < 3; row++) {
    for (let config = 0; config < 3; config++) {
      const keyButton = box(
        0.018,
        0.006,
        0.014,
        KEY,
        -0.025 + config * 0.025,
        0.049,
        -0.125 - row * 0.02,
      );
      keys.push(keyButton);
      group.add(keyButton);
    }
  }
  const led = new THREE.Mesh(
    new THREE.SphereGeometry(0.007, 8, 6),
    new THREE.MeshBasicMaterial({ color: 0x400000 }),
  );
  led.position.set(0.042, 0.05, -0.065);
  group.add(led);
  group.add(cyl(0.004, 0.12, mat(0xc0392b, 0.6, 0), 0.07, 0.03, -0.13));
  group.add(cyl(0.004, 0.12, mat(0x2a6fd6, 0.6, 0), -0.07, 0.03, -0.13));
  let finger = null;
  if (height) {
    group.add(box(0.09, 0.05, 0.12, SKIN, 0.02, -0.05, -0.1));
    group.add(box(0.075, 0.075, 0.45, SLEEVE, 0.06, -0.1, 0.18, 0.1));
    finger = new THREE.Group();
    finger.add(box(0.045, 0.035, 0.07, SKIN, -0.05, 0.075, -0.08));
    finger.add(box(0.016, 0.016, 0.05, SKIN, -0.02, 0.07, -0.13));
    finger.add(box(0.075, 0.075, 0.4, SLEEVE, -0.13, 0.04, 0.12, 0.2));
    group.add(finger);
  }
  return {
    group: group,
    muzzle: new THREE.Vector3(0, 0.05, -0.26),
    base: new THREE.Vector3(0.17, -0.25, -0.52),
    bomb: true,
    led,
    keys,
    finger,
  };
}

function nadeHands(group) {
  group.add(box(0.072, 0.048, 0.078, SKIN, 0.006, -0.048, -0.058));
  group.add(box(0.022, 0.03, 0.055, SKIN, -0.036, -0.012, -0.068));
  group.add(box(0.03, 0.03, 0.05, SKIN, 0.034, -0.006, -0.05));
  group.add(box(0.075, 0.075, 0.42, SLEEVE, 0.045, -0.105, 0.17, 0.25));
  const left = new THREE.Group();
  left.add(box(0.045, 0.04, 0.07, SKIN, -0.075, 0.035, -0.04));
  left.add(box(0.016, 0.016, 0.045, SKIN, -0.04, 0.045, -0.062));
  const arm = box(0.065, 0.065, 0.36, SLEEVE, -0.16, -0.07, 0.12, 0.55);
  arm.rotation.y = -0.5;
  left.add(arm);
  group.add(left);
  return left;
}

function nadeModel(height, buildBody, ringPos) {
  const group = new THREE.Group();
  const body = new THREE.Group();
  buildBody(body);
  group.add(body);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.013, 0.0025, 6, 14), STEEL);
  ring.position.copy(ringPos);
  group.add(ring);
  const left = height ? nadeHands(group) : null;
  return {
    group: group,
    body,
    ring,
    ringBase: ringPos.clone(),
    left,
    muzzle: new THREE.Vector3(0, 0, -0.1),
    base: new THREE.Vector3(0.1, -0.1, -0.28),
    nade: true,
  };
}

// Fuse assembly shared by both grenades: threaded neck, striker body, safety lever down the side.
function addFuse(group, positionY, leverLength, bodyRadius) {
  const upright = (radius, tall, material, height) => {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, tall, 12), material);
    mesh.position.set(0, height, -0.06);
    group.add(mesh);
  };
  upright(0.013, 0.012, DARK, positionY);
  group.add(box(0.03, 0.008, 0.03, STEEL, 0, positionY + 0.008, -0.06));
  upright(0.0105, 0.026, DARK, positionY + 0.024);
  const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.0018, 0.0018, 0.034, 6), STEEL);
  pin.rotation.z = Math.PI / 2;
  pin.position.set(0, positionY + 0.028, -0.06);
  group.add(pin);
  group.add(
    // Painted safety lever.
    mergedBoxes(DARK, [
      [0.03, 0.004, 0.014, 0.012, positionY + 0.039, -0.06],
      [0.004, 0.02, 0.014, 0.027, positionY + 0.03, -0.06, 0, 0, -0.5],
      [
        0.004,
        leverLength,
        0.014,
        bodyRadius + 0.004,
        positionY + 0.016 - leverLength / 2,
        -0.06,
        0,
        0,
        -0.08,
      ],
    ]),
  );
}

function buildHe(height = true) {
  return nadeModel(
    height,
    (group) => {
      const shell = mat(0x47562f, 0.72, 0.15);
      const profile = [
        [0, -0.036],
        [0.021, -0.032],
        [0.032, -0.021],
        [0.036, -0.008],
        [0.035, 0.009],
        [0.029, 0.023],
        [0.017, 0.034],
        [0, 0.035],
      ].map(([r, y]) => new THREE.Vector2(r, y));
      const body = new THREE.Mesh(new THREE.LatheGeometry(profile, fine ? 20 : 10), shell);
      body.scale.set(1, 1.08, 1);
      body.position.set(0, -0.02, -0.06);
      group.add(body);
      const ring = (radius, tube, height, material) => {
        const mesh = new THREE.Mesh(new THREE.TorusGeometry(radius, tube, 6, 24), material);
        mesh.rotation.x = Math.PI / 2;
        mesh.position.set(0, height, -0.06);
        group.add(mesh);
      };
      ring(0.0362, 0.0026, -0.02, mat(0x38452a, 0.8, 0.1));
      ring(0.0318, 0.0026, -0.002, mat(0xd6b63a, 0.6, 0));
      group.add(box(0.016, 0.01, 0.016, shell, 0, -0.06, -0.06));
      addFuse(group, 0.022, 0.07, 0.034);
    },
    new THREE.Vector3(-0.024, 0.05, -0.06),
  );
}

function buildSmokeNade(height = true) {
  return nadeModel(
    height,
    (group) => {
      const upright = (radius, tall, material, positionY) => {
        const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, tall, 18), material);
        mesh.position.set(0, positionY, -0.06);
        group.add(mesh);
      };
      const wrap = new THREE.Mesh(
        new THREE.LatheGeometry(
          [
            [0, -0.055],
            [0.029, -0.055],
            [0.03, -0.047],
            [0.03, 0.043],
            [0.027, 0.056],
            [0.016, 0.061],
            [0, 0.061],
          ].map(([r, y]) => new THREE.Vector2(r, y)),
          fine ? 24 : 10,
        ),
        slate,
      );
      wrap.position.z = -0.06;
      group.add(wrap);
      upright(0.0315, 0.007, DARK, 0.053);
      upright(0.0315, 0.007, DARK, -0.053);
      upright(0.0305, 0.022, mat(0xd8d8d8, 0.6, 0), 0.018);
      upright(0.0305, 0.008, mat(0x4f8a3c, 0.6, 0), -0.008);
      for (let index = 0; index < 4; index++) {
        const angle = (index / 4) * Math.PI * 2 + 0.4;
        group.add(
          box(
            0.008,
            0.004,
            0.008,
            BLACK,
            Math.cos(angle) * 0.018,
            0.058,
            -0.06 + Math.sin(angle) * 0.018,
          ),
        );
      }
      addFuse(group, 0.062, 0.085, 0.03);
    },
    new THREE.Vector3(-0.024, 0.09, -0.06),
  );
}

export function buildDefuseKit(height = true) {
  const group = new THREE.Group();
  const YEL = mat(0xe0b52a, 0.55, 0.1);
  group.add(box(0.05, 0.03, 0.11, YEL, 0, -0.02, -0.07));
  group.add(box(0.046, 0.012, 0.04, mat(0x1b1d20, 0.4, 0.3), 0, -0.001, -0.06));
  group.add(box(0.008, 0.008, 0.05, STEEL, -0.012, -0.02, -0.15));
  group.add(box(0.008, 0.008, 0.05, STEEL, 0.012, -0.02, -0.15));
  group.add(cyl(0.003, 0.08, mat(0xc0392b, 0.6, 0), 0.02, -0.03, -0.17));
  group.add(cyl(0.003, 0.08, mat(0x2a6fd6, 0.6, 0), -0.02, -0.03, -0.17));
  if (height) {
    hands(group, false);
  }
  return {
    group: group,
    muzzle: new THREE.Vector3(0, -0.02, -0.18),
    base: new THREE.Vector3(0.1, -0.2, -0.32),
    kit: true,
  };
}

function compactGroup(group, skip) {
  group.updateMatrixWorld(true);
  const toLocal = new THREE.Matrix4().copy(group.matrixWorld).invert();
  const byMaterial = new Map();
  const merged = [];
  group.traverse((object) => {
    if (!object.isMesh) {
      return;
    }
    for (let node = object; node && node !== group; node = node.parent) {
      if (skip.has(node)) {
        return;
      }
    }
    const geometry = object.geometry.index
      ? object.geometry.toNonIndexed()
      : object.geometry.clone();
    geometry.applyMatrix4(new THREE.Matrix4().multiplyMatrices(toLocal, object.matrixWorld));
    for (const name of Object.keys(geometry.attributes)) {
      if (name !== 'position' && name !== 'normal' && name !== 'uv') {
        geometry.deleteAttribute(name);
      }
    }
    geometry.clearGroups();
    const key = object.userData.sight
      ? `sight:${object.material.uuid}`
      : object.userData.modelScope
        ? `scope:${object.material.uuid}`
        : object.material.uuid;
    if (!byMaterial.has(key)) {
      byMaterial.set(key, {
        material: object.material,
        isSight: !!object.userData.sight,
        isScope: !!object.userData.modelScope,
        geometries: [],
      });
    }
    byMaterial.get(key).geometries.push(geometry);
    merged.push(object);
  });
  for (const object of merged) {
    object.parent.remove(object);
    object.geometry.dispose();
  }
  for (const { material, isSight, isScope, geometries } of byMaterial.values()) {
    const mesh = new THREE.Mesh(mergeGeometries(geometries), material);
    mesh.castShadow = true;
    mesh.userData.sight = isSight;
    mesh.userData.modelScope = isScope;
    group.add(mesh);
    geometries.forEach((geometry) => geometry.dispose());
  }
}

function compactGun(built) {
  const animated = [
    ...(built.slides ?? []),
    ...(built.mags ?? []),
    built.reloadHand,
    built.stockSupport,
    built.boltHandle,
    ...(built.pistols ?? []),
    ...(built.keys ?? []),
    built.pump,
    built.hammer,
    built.cylinder,
    built.body,
    built.ring,
    built.left,
    built.finger,
    built.led,
    built.arm,
    built.arm2,
    built.leftHand,
    built.spin,
    built.hinge,
  ].filter(Boolean);
  const skip = new Set(animated);
  compactGroup(built.group, skip);
  for (const part of animated) {
    if (part.isGroup) {
      compactGroup(part, new Set(animated.filter((other) => other !== part)));
    }
  }
  return built;
}

// [deck Y, optic Z, rear Z, front Z, front Y], [side X,Y,Z], [underside Y,Z].
const SPECIAL_MOUNTS = {
  awp: {
    sight: [0.065, -0.113, 0.03, -0.53, 0.02],
    side: [0.025, 0, -0.51],
    lower: [-0.03, -0.49],
  },
  aug: {
    sight: [0.108, -0.07, -0.01, -0.14, 0.108],
    side: [0.025, 0.012, -0.164],
    lower: [-0.029, -0.18],
  },
  p90: {
    sight: [0.111, -0.125, -0.08, -0.176, 0.111],
    side: [0.027, 0.0, -0.16],
    lower: [-0.071, -0.166],
  },
  tec9: { pistol: true, sight: [0.024, -0.05, 0.022, -0.198, 0.02], side: [0.015, 0.004, -0.161] },
  deagle: {
    pistol: true,
    sight: [0.04, -0.05, 0.029, -0.218, 0.054],
    side: [0.019, 0.006, -0.156],
  },
  r8: { pistol: true, sight: [0.054, -0.05, 0.016, -0.295, 0.045], side: [0.012, 0.002, -0.238] },
};

const RAW_BUILDERS = {
  rifle: buildRifle,
  m4: buildM4,
  smg: buildSmg,
  awp: buildAwp,
  scout: buildScout,
  pistol: buildPistol,
  deagle: buildDeagle,
  knife: buildKnife,
  machete: buildMachete,
  axe: buildAxe,
  katana: buildKatana,
  shotgun: buildShotgun,
  r8: buildR8,
  c4: buildC4,
  defkit: buildDefuseKit,
  he: buildHe,
  smoke: buildSmokeNade,
  karambit: buildKarambit,
  butterfly: buildButterfly,
  bayonet: buildBayonet,
  m9: buildM9,
  m4a4: (height = true) =>
    rifleLike(
      {
        len: 0.44,
        handguard: 'rail',
        hg: 0.26,
        barrel: 0.22,
        carry: true,
        magH: 0.15,
        stock: 'collapsible',
        stockLen: 0.22,
      },
      height,
    ),
  famas: (height = true) =>
    rifleLike(
      {
        bullpup: true,
        len: 0.5,
        carry: true,
        handguard: 'ribbed',
        hg: 0.12,
        barrel: 0.26,
        magH: 0.13,
      },
      height,
    ),
  aug: buildAug,
  sg553: (height = true) =>
    rifleLike(
      {
        len: 0.44,
        body: TAN,
        furn: TAN_STOCK,
        handguard: 'ribbed',
        scope: 'small',
        magH: 0.15,
        magCurve: -0.3,
        stock: 'skeleton',
        stockLen: 0.24,
      },
      height,
    ),
  scar20: (height = true) =>
    rifleLike(
      {
        len: 0.5,
        handguard: 'rail',
        hg: 0.3,
        barrel: 0.42,
        muzzle: 'brake',
        scope: 'big',
        magH: 0.1,
        stock: 'sniper',
        stockLen: 0.28,
      },
      height,
    ),
  g3sg1: (height = true) =>
    rifleLike(
      {
        len: 0.5,
        body: METAL,
        furn: GREEN_STOCK,
        handguard: 'ribbed',
        hg: 0.3,
        barrel: 0.42,
        scope: 'big',
        magH: 0.12,
        magCurve: -0.1,
        stockLen: 0.28,
      },
      height,
    ),
  mp9: (height = true) =>
    rifleLike(
      {
        len: 0.3,
        hgt: 0.07,
        hg: 0,
        barrel: 0.08,
        muzzle: 'none',
        mag: 'grip',
        magH: 0.15,
        stock: 'thin',
        stockLen: 0.18,
        foregrip: true,
        topRail: true,
      },
      height,
    ),
  mac10: (height = true) =>
    rifleLike(
      {
        len: 0.24,
        hgt: 0.09,
        wid: 0.06,
        hg: 0,
        barrel: 0.08,
        muzzle: 'none',
        mag: 'grip',
        magH: 0.17,
        stock: 'none',
      },
      height,
    ),
  p90: buildP90,
  mp7: (height = true) =>
    rifleLike(
      {
        len: 0.3,
        hgt: 0.075,
        handguard: 'rail',
        hg: 0.08,
        barrel: 0.1,
        mag: 'grip',
        magH: 0.14,
        stock: 'thin',
        stockLen: 0.2,
        foregrip: true,
        topRail: true,
      },
      height,
    ),
  xm1014: (height = true) => shotgunLike({ barrel: 0.58, furn: POLY, body: GUNMETAL }, height),
  mag7: (height = true) =>
    shotgunLike({ barrel: 0.36, mag: 'box', stock: 'none', furn: POLY, body: GUNMETAL }, height),
  sawedoff: (height = true) => shotgunLike({ barrel: 0.3, pump: true, stock: 'none' }, height),
  m249: (height = true) =>
    rifleLike(
      {
        len: 0.5,
        hgt: 0.1,
        handguard: 'ribbed',
        hg: 0.26,
        barrel: 0.4,
        br: 0.014,
        mag: 'box',
        stockLen: 0.26,
        bipod: true,
        carry: true,
      },
      height,
    ),
  negev: (height = true) =>
    rifleLike(
      {
        len: 0.48,
        hgt: 0.09,
        handguard: 'rail',
        hg: 0.3,
        barrel: 0.38,
        br: 0.014,
        mag: 'box',
        furn: BLACK,
        stock: 'skeleton',
        stockLen: 0.24,
        bipod: true,
        carry: true,
      },
      height,
    ),
  glock: (height = true) =>
    pistolLike(
      {
        length: 0.18,
        slideMat: GUNMETAL,
        frameMat: POLY,
        rail: true,
        rake: 0.3,
        gripLength: 0.098,
      },
      height,
    ),
  usp: (height = true) =>
    pistolLike(
      {
        length: 0.19,
        slideMat: GUNMETAL,
        frameMat: POLY,
        hammer: true,
        rail: true,
        suppressor: true,
      },
      height,
    ),
  tec9: buildTec9,
  cz75: (height = true) =>
    pistolLike(
      {
        length: 0.19,
        slideMat: METAL,
        frameMat: METAL,
        panelMat: WOOD,
        slideHeight: 0.03,
        hammer: true,
        frontMag: true,
        rake: 0.2,
      },
      height,
    ),
  dualies: (height = true) =>
    pistolLike(
      {
        length: 0.21,
        slideMat: STEEL,
        frameMat: STEEL,
        panelMat: BLACK,
        slideCut: true,
        hammer: true,
        dual: true,
      },
      height,
    ),
};

// Tactical cosmetics use the same palette and bevels as the other handheld props.
function styleThrowable(built, id) {
  const smoke = id === 'smoke';
  const paint = mat(smoke ? 0x324853 : 0x36422e, 0.58, 0.25);
  const accent = mat(smoke ? 0x72d2c4 : 0xe6ab42, 0.48, 0.18);
  const band = (radius, height, level, material) => {
    const strip = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, height, 32), material);
    strip.position.set(0, level, -0.06);
    built.body.add(strip);
  };
  if (smoke) {
    band(0.0309, 0.043, -0.026, paint);
    band(0.031, 0.01, 0.036, paint);
    band(0.0312, 0.004, -0.008, accent);
    band(0.0312, 0.002, -0.015, accent);
    for (const level of [-0.045, 0.045]) band(0.032, 0.003, level, GUNMETAL);
    for (let index = 0; index < 3; index++) {
      const mark = box(0.003, 0.013, 0.002, paint, 0.004 - index * 0.006, 0.018, -0.029);
      mark.rotation.z = -0.34;
      built.body.add(mark);
    }
  } else {
    for (let index = 0; index < 12; index++) {
      const angle = (index * Math.PI) / 6;
      const panel = box(
        0.016,
        0.022,
        0.005,
        paint,
        Math.sin(angle) * 0.034,
        -0.017,
        -0.06 + Math.cos(angle) * 0.034,
      );
      panel.rotation.y = angle;
      built.body.add(panel);
    }
    band(0.037, 0.003, -0.011, accent);
    band(0.035, 0.004, -0.034, GUNMETAL);
  }
}

export const BUILDERS = Object.fromEntries(
  Object.entries(RAW_BUILDERS).map(([id, build]) => [
    id,
    (height = true, detailed = height, tactical = false) => {
      fine = detailed;
      try {
        const built = build(height);
        if (tactical && built.nade) {
          styleThrowable(built, id);
        }
        const sockets = built.sockets ?? SPECIAL_MOUNTS[id];
        if (sockets) registerMounts(built, id, sockets);
        return compactGun(built);
      } finally {
        fine = true;
      }
    },
  ]),
);
