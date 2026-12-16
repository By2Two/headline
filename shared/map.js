const makeBox = (
  positionX,
  positionZ,
  width,
  depth,
  height = 3,
  positionY = 0,
  material = 'wall',
) => ({
  min: [positionX - width / 2, positionY, positionZ - depth / 2],
  max: [positionX + width / 2, positionY + height, positionZ + depth / 2],
  mat: material,
});

const makeDoor = (positionX, positionZ, width, depth, height = 2.6, health = 200) => ({
  ...makeBox(positionX, positionZ, width, depth, height, 0, 'door'),
  hp: health,
});

function car(positionX, positionZ, axis = 'z', baseY = 0) {
  const alongZ = axis === 'z';
  const addBox = (offsetX, offsetZ, width, depth, height, positionY, material) =>
    alongZ
      ? makeBox(
          positionX + offsetX,
          positionZ + offsetZ,
          width,
          depth,
          height,
          positionY + baseY,
          material,
        )
      : makeBox(
          positionX + offsetZ,
          positionZ + offsetX,
          depth,
          width,
          height,
          positionY + baseY,
          material,
        );
  return [
    addBox(0, 0, 1.9, 4.3, 0.75, 0.25, 'car'),
    addBox(0, 0.3, 1.7, 2.1, 0.55, 1.0, 'car'),
    addBox(0.95, 1.35, 0.3, 0.7, 0.55, 0, 'tire'),
    addBox(-0.95, 1.35, 0.3, 0.7, 0.55, 0, 'tire'),
    addBox(0.95, -1.35, 0.3, 0.7, 0.55, 0, 'tire'),
    addBox(-0.95, -1.35, 0.3, 0.7, 0.55, 0, 'tire'),
  ];
}

const outer = (halfX, halfZ, height = 6) => [
  makeBox(0, -halfZ - 0.5, halfX * 2 + 2, 1, height),
  makeBox(0, halfZ + 0.5, halfX * 2 + 2, 1, height),
  makeBox(-halfX - 0.5, 0, 1, halfZ * 2, height),
  makeBox(halfX + 0.5, 0, 1, halfZ * 2, height),
];

// Paired structures keep the two approaches to the small maps equally long.
function paired(...pieces){
  return pieces.flatMap(piece=>[piece,{...piece,
    min:[-piece.max[0],piece.min[1],-piece.max[2]],
    max:[-piece.min[0],piece.max[1],-piece.min[2]],
  }]);
}

function arcade(east,north,width,base=0){
  return [
    makeBox(east-width/2+0.4,north,0.8,1.2,3.55,base),
    makeBox(east+width/2-0.4,north,0.8,1.2,3.55,base),
    makeBox(east,north,width,1.25,0.7,base+3.55,'roof'),
    makeBox(east,north,width+0.3,1.5,0.18,base+4.25,'roof'),
  ];
}

const ARENA = {
  id: 'arena',
  name: 'Arena',
  desc: 'A customs court with two arcades, loading terraces and a central pavilion.',
  hx: 30,
  hz: 30,
  theme: {
    sky: 0xa9bfd3,
    fog: [40, 140],
    floor: ['#76806d', '#626b5a'],
    wall: ['#cfc6b3', '#a89e8a'],
    hemi: 1.0,
    sun: 2.4,
  },
  boxes: [
    ...outer(30, 30),
    makeBox(-6, -19, 1, 8, 4),
    makeBox(6, -19, 1, 8, 4),
    makeBox(0, -15, 13, 1, 4),
    makeBox(-6, 19, 1, 8, 4),
    makeBox(6, 19, 1, 8, 4),
    makeBox(0, 15, 13, 1, 4),
    ...paired(
      makeBox(-15,-12,9,1,4.2),
      makeBox(-19,-8,1,7,4.2),
      makeBox(16,-11,7,1,2.8),
      makeBox(12,-13,1,5,2.8),
      makeBox(-8,2,2.6,4,2.5,0,'crate'),
      makeBox(3,7,4,1.3,1.15,0,'crate'),
      makeBox(-24,4,2.8,4.5,2.5,0,'crate'),
      makeBox(24,19,8,8,1.2),
      makeBox(19.5,19,1,8,0.9),
      makeBox(18.5,19,1,8,0.6),
      makeBox(17.5,19,1,8,0.3),
      ...arcade(-14,6,8)
    ),
    makeBox(0,0,4.5,4.5,1.1),
    makeBox(0,0,1.7,1.7,5),
    makeBox(0,0,6,6,0.45,5,'roof'),
  ],
  spawn: {
    T: { x: [-5, 5], z: [16.5, 28.5], yaw: 0 },
    CT: { x: [-5, 5], z: [-28.5, -16.5], yaw: Math.PI },
  },
};

const makeRegion = (minX, maxX, minZ, maxZ) => ({ x0: minX, x1: maxX, z0: minZ, z1: maxZ });

const makeFloor = (minX, maxX, minZ, maxZ, height) => ({
  min: [minX, 0, minZ],
  max: [maxX, height, maxZ],
  mat: 'ground',
  floor: true,
});

function ramp(minX, maxX, minZ, maxZ, direction, startHeight, endHeight, steps) {
  const out = [];
  const alongX = direction[1] === 'x';
  const length = alongX ? maxX - minX : maxZ - minZ;
  for (let step = 0; step < steps; step++) {
    const height = startHeight + ((step + 1) * (endHeight - startHeight)) / steps;
    if (height <= 0.01) {
      continue;
    }
    const start =
      direction[0] === '+' ? step * (length / steps) : length - (step + 1) * (length / steps);
    const end = start + length / steps;
    out.push(
      alongX
        ? makeFloor(minX + start, minX + end, minZ, maxZ, height)
        : makeFloor(minX, maxX, minZ + start, minZ + end, height),
    );
  }
  return out;
}

function carve(halfX, halfZ, open, height = 7) {
  const isOpen = (positionX, positionZ) =>
    open.some(
      (margin) =>
        positionX > margin.x0 &&
        positionX < margin.x1 &&
        positionZ > margin.z0 &&
        positionZ < margin.z1,
    );
  const out = [];
  let previous = new Map();
  for (let positionZ = -halfZ; positionZ < halfZ; positionZ++) {
    const current = new Map();
    let positionX = -halfX;
    while (positionX < halfX) {
      if (isOpen(positionX + 0.5, positionZ + 0.5)) {
        positionX++;
        continue;
      }
      let maxX = positionX;
      while (maxX < halfX && !isOpen(maxX + 0.5, positionZ + 0.5)) {
        maxX++;
      }
      const key = `${positionX},${maxX}`;
      let existing = previous.get(key);
      if (existing) {
        existing.max[2] = positionZ + 1;
      } else {
        out.push(
          (existing = {
            min: [positionX, 0, positionZ],
            max: [maxX, height, positionZ + 1],
            mat: 'wall',
          }),
        );
      }
      current.set(key, existing);
      positionX = maxX;
    }
    previous = current;
  }
  return out;
}

const DUST_OPEN = [
  makeRegion(-14, 14, 40, 52),
  makeRegion(-3, 3, 28, 40),
  makeRegion(-9, 9, 14, 29),
  makeRegion(-2, 2, 12, 14),
  makeRegion(-22, -14, 42, 48),
  makeRegion(-26, -20, 45, 51),
  makeRegion(-28, -26, 46, 50),
  makeRegion(-44, -28, 36, 52),
  makeRegion(-47, -44, 44, 48),
  makeRegion(-44, -34, 14, 36),
  makeRegion(-42, -32, -4, 16),
  makeRegion(-14, -9, 18, 22),
  makeRegion(-18, -14, -4, 22),
  makeRegion(-14, -12, -4, 12),
  makeRegion(-26, -18, -4, 0),
  makeRegion(-44, -22, -26, -4),
  makeRegion(-22, -12, -12, -6),
  makeRegion(-12, 14, -16, 12),
  makeRegion(-3, 3, -32, -16),
  makeRegion(-8, 8, -46, -32),
  makeRegion(-30, -8, -40, -36),
  makeRegion(-30, -26, -36, -26),
  makeRegion(8, 28, -40, -36),
  makeRegion(24, 28, -36, -28),
  makeRegion(14, 24, 44, 49),
  makeRegion(21, 26, 30, 46),
  makeRegion(22, 32, 2, 30),
  makeRegion(9, 22, 20, 24),
  makeRegion(27, 34, -8, 2),
  makeRegion(22, 36, -28, -8),
  makeRegion(14, 19, -5, -1),
  makeRegion(17, 21, -16, -1),
  makeRegion(21, 22, -16, -13),
  makeRegion(21, 22, -11, -9),
];

const DUST = {
  id: 'dust',
  name: 'Dunes',
  desc: 'Sunlit sandstone streets, a high walk to A and covered passages to B.',
  hx: 48,
  hz: 54,
  theme: {
    sky: 0xe8d4ad,
    fog: [60, 190],
    floor: ['#c9a76a', '#b08f57'],
    wall: ['#dcc293', '#b99d6c'],
    hemi: 1.1,
    sun: 2.7,
  },
  boxes: [
    ...outer(48, 54, 7),
    ...carve(48, 54, DUST_OPEN),
    makeFloor(-14, 14, 40, 52, 1.0),
    makeFloor(-3, 3, 37, 40, 1.0),
    ...ramp(-3, 3, 33, 37, '-z', 1.0, 0.5, 2),
    makeFloor(-3, 3, 28, 33, 0.5),
    makeBox(-10, 47, 2, 2, 1.1, 1.0, 'crate'),
    makeBox(9, 45, 2.5, 1.5, 1.2, 1.0, 'crate'),
    makeFloor(-9, 9, 14, 29, 0.5),
    makeFloor(-2, 2, 13, 14, 0.5),
    makeFloor(-2, 2, 12, 13, 0.25),
    makeBox(-4, 21, 2, 2, 1.1, 0.5, 'crate'),
    makeBox(-4, 21, 1.6, 1.6, 1.0, 1.6, 'crate'),
    makeBox(4.5, 24, 1.6, 1.6, 1.0, 0.5, 'crate'),
    makeBox(3, 17, 2, 1.4, 1.2, 0.5, 'crate'),
    makeFloor(-22, -14, 42, 48, 1.0),
    makeFloor(-26, -20, 45, 51, 1.15),
    makeFloor(-28, -26, 46, 50, 1.3),
    makeFloor(-44, -28, 36, 52, 1.3),
    makeFloor(-47, -44, 44, 48, 1.3),
    makeBox(-31, 39.5, 2.5, 2.5, 1.5, 1.3, 'crate'),
    ...ramp(-44, -34, 26, 36, '-z', 1.3, 0.5, 4),
    makeFloor(-44, -34, 14, 26, 0.5),
    makeFloor(-42, -32, 5, 16, 0.5),
    ...ramp(-42, -32, -4, 5, '-z', 0.5, 2.0, 6),
    ...arcade(-39,16.8,10,0.5),
    ...arcade(-16,10,4,1.6),
    makeBox(-43.1,24,1.6,3.2,1.18,0.5,'crate'),
    makeBox(-34.1,17,1.65,2.2,1.15,0.5,'crate'),
    ...car(-38, 22, 'z', 0.5),
    makeBox(-35.5, 8, 2, 2, 1.2, 0.5, 'crate'),
    ...ramp(-14, -9, 18, 22, '-x', 0.5, 1.6, 5),
    makeFloor(-18, -14, -4, 22, 1.6),
    makeBox(-13, 4, 2, 16, 2.6),
    ...ramp(-22, -18, -4, 0, '-x', 1.6, 2.0, 2),
    makeFloor(-26, -22, -4, 0, 2.0),
    makeFloor(-44, -22, -26, -4, 2.0),
    makeFloor(-42, -31, -26, -22, 2.6),
    ...ramp(-42, -31, -22, -20, '-z', 2.0, 2.6, 3),
    makeBox(-40, -7, 3, 3, 1.6, 2.0, 'crate'),
    makeBox(-33, -14, 2, 2, 1.1, 2.0, 'crate'),
    makeBox(-33, -14, 1.6, 1.6, 1.0, 3.1, 'crate'),
    makeBox(-26.5, -6.5, 2, 2, 1.1, 2.0, 'crate'),
    makeBox(-29, -19, 4, 0.8, 1.2, 2.0),
    makeBox(-24.5, -9, 1.5, 1.5, 3, 2.0),
    ...ramp(-20, -12, -12, -6, '-x', 0, 2.0, 8),
    makeFloor(-22, -20, -12, -6, 2.0),
    ...ramp(-30, -26, -36, -26, '+z', 0, 2.0, 8),
    makeBox(-0.9,-12,5.2,3,4),
    makeBox(2.6,-12,1.8,3,1.25),
    ...arcade(0,-23,6),
    makeBox(30.7,14,1.8,3.5,1.3,1.25,'crate'),
    makeBox(-42.75,-15,2.3,6,1.05,2),
    makeBox(-42.75,-15,2.5,6.2,0.2,5.3,'roof'),
    makeBox(-43.4,-17.6,0.3,0.3,2.25,3.05),
    makeBox(-43.4,-12.4,0.3,0.3,2.25,3.05),
    makeBox(8, 3, 5, 0.8, 1.3),
    makeBox(-7, 6, 2, 2, 1.1, 0, 'crate'),
    makeBox(10, -10, 2, 2, 1.4, 0, 'crate'),
    makeBox(-3, -40, 2, 2, 1.1, 0, 'crate'),
    makeFloor(14, 24, 44, 49, 1.25),
    makeFloor(21, 26, 30, 46, 1.25),
    makeFloor(22, 32, 2, 30, 1.25),
    makeBox(19, 46.5, 10, 5, 0.4, 4.25, 'roof'),
    makeBox(23.5, 38, 5, 16, 0.4, 4.25, 'roof'),
    makeBox(27, 16, 10, 28, 0.4, 4.6, 'roof'),
    makeBox(30.5, 24, 2, 3, 1.1, 1.25, 'crate'),
    makeBox(23.5, 10, 2.5, 2, 1.3, 1.25, 'crate'),
    ...ramp(17, 22, 20, 24, '-x', 1.25, 0.5, 3),
    makeFloor(9, 17, 20, 24, 0.5),
    makeBox(15.5, 22, 13, 4, 0.4, 3.7, 'roof'),
    ...ramp(27, 34, -8, 2, '-z', 1.25, 0, 5),
    makeFloor(30, 36, -28, -24, 1.0),
    ...ramp(30, 36, -24, -21, '-z', 0, 1.0, 3),
    makeBox(30.5, -11, 2.5, 2, 1.5, 0, 'crate'),
    makeBox(34, -10.5, 4, 1, 5),
    makeBox(28, -18, 2, 2, 1.1, 0, 'crate'),
    makeBox(28, -18, 1.6, 1.6, 1.0, 1.1, 'crate'),
    makeBox(24.5, -21, 2, 2, 1.2, 0, 'crate'),
    makeBox(21.5, -10, 1, 2, 1.5),
    makeBox(21.5, -10, 1, 2, 3.6, 3.4),
    makeBox(19.8, -10, 1.6, 1.6, 1.0, 0, 'crate'),
  ],
  doors: [
    makeDoor(-1.1, 12.5, 1.8, 0.3, 2.9, 250),
    makeDoor(1.85, 13, 0.3, 2, 2.9, 250),
    makeDoor(-27.5, 47, 0.3, 2, 3.9, 250),
    makeDoor(-26.2, 49.8, 1.6, 0.3, 3.9, 250),
    makeDoor(21.5, -15.2, 0.3, 1.6, 2.8, 220),
  ],
  sites: { A: { x: [-40, -27], z: [-19, -7] }, B: { x: [24, 34], z: [-25, -13] } },
  lanes: [
    [-38, 20],
    [-16, 8],
    [0, 20],
    [27, 16],
    [15, 22],
  ],
  stage: {
    A: [
      [-38, 16],
      [-16, 6],
    ],
    B: [
      [27, 12],
      [16, -3],
    ],
  },
  ctPeek: [
    [0, 4],
    [-36, 6],
    [24, 2],
  ],
  spawn: {
    T: { x: [-10, 10], z: [44, 50], yaw: 0 },
    CT: { x: [-6, 6], z: [-44, -36], yaw: Math.PI },
  },
};

// A doorway in a wall running along x: solid on both sides, a breakable door in the gap and a
// lintel over it. `base` is the floor height the door stands on.
function doorwayX(centerX, positionZ, span, gap, base = 0, health = 250) {
  const side = (span - gap) / 2;
  return {
    boxes: [
      makeBox(centerX - gap / 2 - side / 2, positionZ, side, 0.5, 4.2, base),
      makeBox(centerX + gap / 2 + side / 2, positionZ, side, 0.5, 4.2, base),
      makeBox(centerX, positionZ, gap, 0.5, 1.4, base + 2.8),
    ],
    door: makeDoor(centerX, positionZ, gap, 0.3, base + 2.8, health),
  };
}

// The same for a wall running along z.
function doorwayZ(positionX, centerZ, span, gap, base = 0, health = 250) {
  const side = (span - gap) / 2;
  return {
    boxes: [
      makeBox(positionX, centerZ - gap / 2 - side / 2, 0.5, side, 4.2, base),
      makeBox(positionX, centerZ + gap / 2 + side / 2, 0.5, side, 4.2, base),
      makeBox(positionX, centerZ, 0.5, gap, 1.4, base + 2.8),
    ],
    door: makeDoor(positionX, centerZ, 0.3, gap, base + 2.8, health),
  };
}

const crateStack = (positionX, positionZ, base = 0) => [
  makeBox(positionX, positionZ, 2, 2, 1.1, base, 'crate'),
  makeBox(positionX + 0.1, positionZ - 0.1, 1.6, 1.6, 1.0, base + 1.1, 'crate'),
];

// Bazaar: three lanes. A is a raised plaza reached by the long ramp or over the palace balcony,
// B is a courtyard behind the apartments, and mid cuts between them through a breakable gate.
const BAZAAR_OPEN = [
  makeRegion(-10, 10, 38, 46),
  makeRegion(10, 36, 40, 44),
  makeRegion(18, 26, 18, 40),
  makeRegion(30, 36, 34, 40),
  makeRegion(28, 36, 20, 34),
  makeRegion(30, 36, 14, 20),
  makeRegion(16, 38, -14, 18),
  // A dogleg through the market and a covered cut from the apartments.
  makeRegion(-4,4,26,38),
  makeRegion(-11,5,18,28),
  makeRegion(-11,0,8,21),
  makeRegion(-8,8,-8,12),
  makeRegion(-4,4,-28,-6),
  makeRegion(-22,-10,10,15),
  makeRegion(4,16,7,12),
  makeRegion(-16,-4,-23,-18),
  makeRegion(9,16,-24,-18),
  makeRegion(4,10,-24,-20),
  makeRegion(4, 16, -2, 4),
  makeRegion(-18, -4, -6, 0),
  makeRegion(-26, -10, 40, 44),
  makeRegion(-32, -24, 26, 44),
  makeRegion(-34, -22, 8, 26),
  makeRegion(-32, -24, 2, 8),
  makeRegion(-38, -16, -22, 4),
  makeRegion(-24, -10, -34, -22),
  makeRegion(-10, 14, -42, -28),
  makeRegion(16, 24, -30, -14),
  makeRegion(14, 24, -34, -22),
];
const BAZAAR_MID_GATE = doorwayX(0, -12, 8, 2.2, 0, 260);
const BAZAAR_FLAT_DOOR = doorwayX(-28, 17, 12, 2, 1.5, 220);
const BAZAAR_PALACE_DOOR = doorwayX(32, 27, 8, 2, 2.0, 220);

const BAZAAR = {
  id: 'bazaar',
  name: 'Bazaar',
  desc: 'A hillside souk with a shaded market, an apartment stair and a palace overlooking A.',
  hx: 44,
  hz: 48,
  theme: {
    sky: 0xbcd4e6,
    fog: [60, 190],
    floor: ['#b8a98c', '#9c8d72'],
    wall: ['#e6d9bd', '#c2b08a'],
    hemi: 1.1,
    sun: 2.6,
  },
  boxes: [
    ...outer(44, 48, 7),
    ...carve(44, 48, BAZAAR_OPEN),
    // A: long ramp up to the plaza.
    ...ramp(18, 26, 18, 24, '-z', 0, 1.0, 4),
    makeFloor(16, 38, -14, 18, 1.0),
    // Palace: stairs up from the east hall, balcony room, steps down onto the plaza.
    ...ramp(30, 36, 34, 40, '-z', 0, 2.0, 8),
    makeFloor(28, 36, 20, 34, 2.0),
    ...ramp(30, 36, 14, 20, '-z', 2.0, 1.0, 4),
    makeBox(32, 27, 9, 15, 0.4, 5.4, 'roof'),
    ...BAZAAR_PALACE_DOOR.boxes,
    // Connector from mid up to the plaza.
    ...ramp(8, 16, -2, 4, '+x', 0, 1.0, 4),
    makeBox(10, 1, 13, 7, 0.4, 4.4, 'roof'),
    // A site cover.
    ...crateStack(24, -2, 1.0),
    makeBox(30, 3, 2.5, 2, 1.4, 1.0, 'crate'),
    makeBox(21, 9, 5, 0.8, 1.2, 1.0),
    makeBox(35, 10, 2, 2, 1.1, 1.0, 'crate'),
    ...car(34, -8, 'z', 1.0),
    makeBox(27, -11, 1.4, 1.4, 5, 1.0),
    // Way down from A toward the CT spawn.
    ...ramp(16, 24, -22, -14, '-z', 1.0, 0, 4),
    makeBox(20, -27, 2, 2, 1.2, 0, 'crate'),
    // Mid.
    makeBox(2.4, 26, 2, 2, 1.1, 0, 'crate'),
    makeBox(-1.4, 14, 1.8, 1.8, 1.3, 0, 'crate'),
    ...car(-4.6, 5.4, 'z'),
    ...arcade(-5,19,10),
    ...arcade(0,-7,8),
    makeBox(-7.8,24,2.7,2.4,1.3,0,'crate'),
    makeBox(-9.8,12.5,1.4,3.5,1.2),
    makeBox(4.8,7.2,1.4,6,3.6),
    makeBox(0,2,2.6,2.6,1.05),
    makeBox(0,2,0.9,0.9,3.4,1.05),
    makeBox(0,2,4,4,0.28,4.45,'roof'),
    makeFloor(-22,-20,10,15,1.5),
    ...ramp(-20,-12,10,15,'+x',1.5,0,6),
    makeBox(-16.5,12.5,12,5,0.3,4.6,'roof'),
    ...ramp(8,16,7,12,'+x',0,1,4),
    makeBox(12,9.5,8,5,0.32,4,'roof'),
    makeBox(-11,-20.5,2,1.6,1.3,0,'crate'),
    makeBox(11,-20,1.3,3,1.3),
    ...arcade(33,5.5,9,1),
    ...arcade(-31,-8,10),
    makeBox(-37,-10,2,8,1.1),
    makeBox(-37,-10,2.5,8,0.28,3.8,'roof'),
    makeBox(-37,-13.5,0.3,0.3,2.7,1.1),
    makeBox(-37,-6.5,0.3,0.3,2.7,1.1),
    ...BAZAAR_MID_GATE.boxes,
    makeBox(2.6, -20, 1.6, 1.6, 1.1, 0, 'crate'),
    makeBox(-11, -3, 2, 2, 1.2, 0, 'crate'),
    // Apartments: ramp up, the flat with its door, steps down into the B courtyard.
    ...ramp(-32, -24, 26, 34, '-z', 0, 1.5, 6),
    makeFloor(-34, -22, 8, 26, 1.5),
    ...ramp(-32, -24, 2, 8, '-z', 1.5, 0, 6),
    makeBox(-28, 17, 13, 19, 0.4, 4.9, 'roof'),
    ...BAZAAR_FLAT_DOOR.boxes,
    makeBox(-32.5, 12, 1.6, 1.6, 1.0, 1.5, 'crate'),
    // B site cover.
    ...car(-30, -14, 'x'),
    ...crateStack(-23.5, -8),
    makeBox(-35.5, -4, 2, 2, 1.2, 0, 'crate'),
    makeBox(-19.5, -19, 3, 3, 2.2, 0, 'crate'),
    makeBox(-28, -1.5, 1.5, 1.5, 5),
    makeBox(-36, -18, 2.5, 2, 1.4, 0, 'crate'),
    makeBox(-17, -28, 2, 2, 1.1, 0, 'crate'),
    // Spawns.
    makeBox(-7, 40, 2, 2, 1.1, 0, 'crate'),
    makeBox(8, -30, 2, 2, 1.2, 0, 'crate'),
    makeBox(-7, -40, 3, 1.2, 1.3, 0),
  ],
  doors: [BAZAAR_MID_GATE.door, BAZAAR_FLAT_DOOR.door, BAZAAR_PALACE_DOOR.door],
  sites: { A: { x: [20, 32], z: [-8, 6] }, B: { x: [-34, -22], z: [-18, -6] } },
  lanes: [
    [22, 30],
    [-5, 16],
    [-15,12],
    [-28, 36],
    [33, 37],
    [10, 1],
  ],
  stage: {
    A: [
      [22, 28],
      [33, 37],
    ],
    B: [
      [-28, 36],
      [-13, -3],
    ],
  },
  ctPeek: [
    [0, -8],
    [22, 12],
    [-26, 0],
  ],
  spawn: {
    T: { x: [-8, 8], z: [39.5, 45], yaw: 0 },
    CT: { x: [-6, 10], z: [-40, -31], yaw: Math.PI },
  },
};

// Depot: a rail yard full of containers in the middle, A up on the loading dock, B inside the
// warehouse under a catwalk, and a shutter door on the short way through.
const DEPOT_OPEN = [
  makeRegion(-8, 8, 40, 48),
  makeRegion(-6, 6, 30, 40),
  makeRegion(-12,12,0,30),
  // Maintenance gallery behind the freight yard, and a west dispatch office.
  makeRegion(12,32,21,27),
  makeRegion(17,24,12,23),
  makeRegion(-30,-12,26,32),
  makeRegion(-30,-24,12,27),
  makeRegion(-18,-5,-24,-20),
  makeRegion(5,20,-25,-20),
  makeRegion(12, 16, 4, 12),
  makeRegion(16, 38, -16, 12),
  makeRegion(8, 40, 36, 42),
  makeRegion(32, 40, 12, 36),
  makeRegion(-40, -8, 36, 42),
  makeRegion(-38, -30, 12, 36),
  makeRegion(-40, -16, -18, 12),
  makeRegion(-20, -12, 16, 22),
  makeRegion(-24, -20, 12, 22),
  makeRegion(-5, 5, -32, 0),
  makeRegion(-16, -5, -12, -8),
  makeRegion(5, 16, -12, -8),
  makeRegion(20, 30, -30, -16),
  makeRegion(10, 30, -36, -24),
  makeRegion(-34, -22, -30, -18),
  makeRegion(-34, -10, -38, -30),
  makeRegion(-10, 10, -44, -32),
];
const DEPOT_SHUTTER = doorwayX(0, -6, 10, 3, 0, 300);
const DEPOT_SIDE_DOOR = doorwayZ(-10.5, -10, 4, 1.6, 0, 220);

const DEPOT = {
  id: 'depot',
  name: 'Depot',
  desc: 'Freight terminal with a gantry yard, a maintenance gallery and a raised loading dock.',
  hx: 46,
  hz: 50,
  theme: {
    sky: 0x9aa7b3,
    fog: [40, 150],
    floor: ['#7d7f80', '#676a6c'],
    wall: ['#a9a39a', '#86817a'],
    hemi: 1.05,
    sun: 2.0,
  },
  boxes: [
    ...outer(46, 50, 7),
    ...carve(46, 50, DEPOT_OPEN),
    // The yard: containers to fight around, and a parked truck.
    makeBox(-6.6,18.5,3,9,2.65,0,'crate'),
    makeBox(5.7,10,3,9,2.65,0,'crate'),
    makeBox(1,24,7.5,3,2.65,0,'crate'),
    makeBox(-7.5,6,3,3,1.2,0,'crate'),
    makeBox(9,17,4,1.8,1.15,0,'crate'),
    ...car(-1.5,11,'x'),
    makeBox(21.5,24,21,6,0.35,4.7,'roof'),
    makeBox(15,26,2.5,1.8,1.45,0,'crate'),
    makeBox(28,22.1,2.8,2.2,2.4,0,'crate'),
    ...ramp(17,24,12,20,'-z',0,1.5,6),
    makeBox(-21,29,18,6,0.35,4.1,'roof'),
    makeBox(-18,30.7,4.5,2.3,1.1,0,'crate'),
    makeBox(-26.6,19,2.5,5,2.6,0,'crate'),
    makeBox(-10.5,-22,11,4,0.32,3.5,'roof'),
    makeBox(12,-24,3.5,2,1.25,0,'crate'),
    makeBox(9,-21,2,1.7,2,0,'crate'),
    // Overhead gantry spanning the yard.
    makeBox(0,16,24,1,0.85,5.1,'roof'),
    ...[-11.4,11.4].map(east=>makeBox(east,16,0.75,1,5.1)),
    // A: the loading dock, reached by the yard steps or the long ramp from the east street.
    ...ramp(12, 16, 4, 12, '+x', 0, 1.5, 6),
    makeFloor(16, 38, -16, 12, 1.5),
    ...ramp(32, 40, 12, 20, '-z', 0, 1.5, 6),
    ...crateStack(24, -2, 1.5),
    makeBox(31, 4, 2.5, 2, 1.4, 1.5, 'crate'),
    makeBox(19, 7, 0.8, 5, 1.2, 1.5),
    ...car(34, -8, 'z', 1.5),
    makeBox(27, -13, 3, 3, 2.4, 1.5, 'crate'),
    makeBox(36, 22, 2, 2, 1.2, 0, 'crate'),
    makeBox(24, 39, 2.5, 2, 1.3, 0, 'crate'),
    // Stairs from the short passage up to the dock, and the dock's ramp down to the CT side.
    ...ramp(10, 16, -12, -8, '+x', 0, 1.5, 6),
    ...ramp(20, 30, -24, -16, '-z', 1.5, 0, 6),
    makeBox(14, -30, 2, 2, 1.2, 0, 'crate'),
    // B: tunnel into the warehouse, catwalk overhead.
    makeBox(-34, 24, 9, 25, 0.4, 3.4, 'roof'),
    makeBox(-28, -3, 25, 31, 0.4, 5.6, 'roof'),
    ...ramp(-20, -12, 16, 22, '-x', 0, 2.0, 8),
    makeFloor(-24, -20, 0, 22, 2.0),
    ...ramp(-24, -20, -8, 0, '-z', 2.0, 0, 8),
    ...car(-33, 5, 'x'),
    ...crateStack(-28, -4),
    makeBox(-36.5, -10, 2.5, 2, 1.4, 0, 'crate'),
    makeBox(-31, -15, 3, 3, 2.4, 0, 'crate'),
    makeBox(-18.5, -14, 2, 2, 1.2, 0, 'crate'),
    makeBox(-34, 30, 2, 2, 1.1, 0, 'crate'),
    makeBox(-20, 39, 2.5, 2, 1.3, 0, 'crate'),
    makeBox(-26, -34, 2, 2, 1.2, 0, 'crate'),
    // Short: the shutter and the side door.
    ...DEPOT_SHUTTER.boxes,
    ...DEPOT_SIDE_DOOR.boxes,
    makeBox(3.2, -20, 1.6, 1.6, 1.1, 0, 'crate'),
    // Spawns.
    makeBox(6, 45, 2, 2, 1.1, 0, 'crate'),
    makeBox(-7, -36, 3, 1.2, 1.3, 0),
    makeBox(8, -42, 2, 2, 1.2, 0, 'crate'),
  ],
  doors: [DEPOT_SHUTTER.door, DEPOT_SIDE_DOOR.door],
  sites: { A: { x: [20, 34], z: [-10, 6] }, B: { x: [-38, -26], z: [-12, 0] } },
  lanes: [
    [0, 16],
    [36, 26],
    [20,24],
    [-22,28],
    [-34, 26],
    [-22, 12],
    [0, -18],
  ],
  stage: {
    A: [
      [36, 26],
      [9, 14],
    ],
    B: [
      [-34, 26],
      [-10, 20],
    ],
  },
  ctPeek: [
    [0, -12],
    [26, -12],
    [-28, -16],
  ],
  spawn: {
    T: { x: [-6, 6], z: [41, 47], yaw: 0 },
    CT: { x: [-8, 8], z: [-43, -34], yaw: Math.PI },
  },
};

const WAREHOUSE = {
  id: 'warehouse',
  name: 'Warehouse',
  desc: 'A skylit distribution hall with staggered freight aisles and raised loading bays.',
  hx: 26,
  hz: 22,
  theme: {
    sky: 0x2c3036,
    fog: [28, 90],
    floor: ['#7a7d82', '#5f6266'],
    wall: ['#959aa1', '#767b82'],
    hemi: 0.95,
    sun: 1.9,
  },
  boxes: [
    ...outer(26, 22, 7),
    ...paired(
      makeBox(17,0,1,10,4.5),
      makeBox(13,-5,7,1,4.5),
      makeBox(9,7,9,2.8,3.1,0,'crate'),
      makeBox(-5,12,8,3,2.7,0,'crate'),
      makeBox(0,17.5,2.8,2.5,1.2,0,'crate'),
      makeBox(19,14,2.6,7,2.65,0,'crate'),
      makeBox(10,-1,2.8,3.4,1.25,0,'crate'),
      makeBox(4,-4,3,3,2.4,0,'crate'),
      makeFloor(-24,-12,14,20,1.5),
      ...ramp(-12,-6,14,20,'-x',0,1.5,6),
      makeBox(-18,14.25,7,0.5,1.05,1.5),
      makeBox(0,8,52,0.6,0.7,6.2,'roof'),
      makeBox(0,15,52,12,0.25,7,'roof')
    ),
    makeBox(0,0,7,2,1.25,0,'crate'),
    makeBox(0,0,0.9,16,0.65,6.2,'roof'),
  ],
  spawn: {
    T: { x: [19, 24], z: [-6, 6], yaw: Math.PI / 2 },
    CT: { x: [-24, -19], z: [-6, 6], yaw: -Math.PI / 2 },
  },
};

const STREETS = {
  id: 'streets',
  name: 'Streets',
  desc: 'A tram district with a covered arcade and offset streets around two city blocks.',
  hx: 22,
  hz: 36,
  theme: {
    sky: 0x9fb3c8,
    fog: [40, 130],
    floor: ['#4b4e53', '#d8c66a'],
    wall: ['#b8a894', '#8f7f6c'],
    hemi: 1.0,
    sun: 2.3,
  },
  boxes: [
    ...outer(22, 36),
    ...paired(
      makeBox(-3,-21,12,9,7.5),
      makeBox(4,-18,3,3,4.6),
      makeBox(-19,-9,6,14,8.5),
      makeBox(18,-22,8,8,6.5),
      makeBox(-11,-29,5,1,2.5),
      makeBox(-8,0,5,13,6),
      makeBox(-3,-6,5,1,4),
      makeBox(-3,-4,1.7,2.2,1.25,0,'crate'),
      makeBox(0,-12,2.5,2.5,1.05),
      ...car(-12.7,-17,'z'),
      ...car(10,-12,'z'),
      ...car(14,3,'z'),
      ...arcade(0,7,10)
    ),
    makeBox(0,0,11,4,0.42,4.6,'roof'),
  ],
  spawn: {
    T: { x: [-8, 8], z: [31, 35], yaw: 0 },
    CT: { x: [-8, 8], z: [-35, -31], yaw: Math.PI },
  },
};

const pillarBoxes = paired(
  ...arcade(-7,7,10),
  ...arcade(6,13,7),
  makeBox(-13,0,2.5,2.5,5),
  makeBox(-5,-4,2.5,2.5,4.2),
  makeBox(0,8,3,2,1.15,0,'crate'),
  makeBox(15,-7,4,2.6,1.2,0,'crate'),
  makeBox(12,-13,6,1.2,2.8),
  makeBox(-9,14,4,2.5,2.2,0,'crate'),
  makeBox(9,1,1.5,5,1.05),
);
pillarBoxes.push(makeBox(0,0,4,4,1.1),makeBox(0,0,2,2,4.5,1.1),makeBox(0,0,4,4,0.35,5.6,'roof'));
const PILLARS = {
  id: 'pillars',
  name: 'Pillars',
  desc: 'Snowy courtyard full of pillars. Small and fast.',
  hx: 20,
  hz: 20,
  theme: {
    sky: 0xdfe8f0,
    fog: [30, 110],
    floor: ['#e9eef2', '#cdd6dd'],
    wall: ['#c6ced6', '#9fa9b3'],
    hemi: 1.15,
    sun: 2.0,
  },
  boxes: [
    ...outer(20, 20, 5),
    ...pillarBoxes,
    makeBox(10, 15, 1, 6, 2.5),
    makeBox(15, 10, 6, 1, 2.5),
    makeBox(-10, -15, 1, 6, 2.5),
    makeBox(-15, -10, 6, 1, 2.5),
  ],
  spawn: {
    T: { x: [12, 18], z: [12, 18], yaw: Math.PI / 4 },
    CT: { x: [-18, -12], z: [-18, -12], yaw: (-3 * Math.PI) / 4 },
  },
};

export function groundAt(map, positionX, positionZ) {
  let positionY = 0;
  for (const box of map.boxes) {
    if (
      box.floor &&
      positionX >= box.min[0] &&
      positionX <= box.max[0] &&
      positionZ >= box.min[2] &&
      positionZ <= box.max[2]
    ) {
      positionY = Math.max(positionY, box.max[1]);
    }
  }
  return positionY;
}

function openPoints(map) {
  const points = [];
  for (let positionX = -map.hx + 3; positionX <= map.hx - 3; positionX += 3) {
    for (let positionZ = -map.hz + 3; positionZ <= map.hz - 3; positionZ += 3) {
      const margin = 0.9;
      const ground = groundAt(map, positionX, positionZ);
      const blocked = map.boxes.some(
        (box) =>
          box.min[1] < ground + 1.8 &&
          box.max[1] > ground + 0.05 &&
          positionX + margin > box.min[0] &&
          positionX - margin < box.max[0] &&
          positionZ + margin > box.min[2] &&
          positionZ - margin < box.max[2],
      );
      if (!blocked) {
        points.push([positionX, positionZ]);
      }
    }
  }
  return points;
}

export const MAPS = [ARENA, DUST, BAZAAR, DEPOT, WAREHOUSE, STREETS, PILLARS];
for (const map of MAPS) {
  map.doors = (map.doors || []).map((depth, index) => ({ ...depth, door: index }));
  map.openPoints = openPoints(map);
}

export const solidsOf = (map, broken) =>
  map.doors.length
    ? [...map.boxes, ...map.doors.filter((depth) => !broken?.has(depth.door))]
    : map.boxes;
export const DEFAULT_MAP = 'arena';
export const getMap = (id) => MAPS.find((map) => map.id === id) || ARENA;

export const TEST_SPAWN = { T: { x: -14, z: 4, yaw: 0 }, CT: { x: -14, z: -4, yaw: Math.PI } };
