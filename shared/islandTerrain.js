import {
  ID,
  SEA,
  MAIN_BASES,
  SECTORS,
  DEPOTS,
  TOWNS,
  FIELDS,
  ROADS,
  coastDistance,
  runwayDistance,
} from './island.js';
export { MAIN_BASES, SECTORS, TOWNS, FIELDS, ROADS };
export const HALF = 2048;
export const ACTIVE_MAP = ID;
export const CAPTURE_CHAIN = null;
export const RIVER_HALF_W = 11;
const RIVER_BANK = 32;
export const CELL = 4;
export const N = (HALF * 2) / CELL + 1;

function hash2(cellX, cellZ, seed) {
  let hash =
    Math.imul(cellX, 374761393) ^ Math.imul(cellZ, 668265263) ^ Math.imul(seed, 2147483647);
  hash = Math.imul(hash ^ (hash >>> 13), 1274126177);
  hash ^= hash >>> 16;
  return (hash >>> 0) / 4294967296;
}
const smooth = (progress) => progress * progress * (3 - 2 * progress);
function vnoise(positionX, positionZ, seed) {
  const cellX = Math.floor(positionX);
  const cellZ = Math.floor(positionZ);
  const fractionX = smooth(positionX - cellX);
  const fractionZ = smooth(positionZ - cellZ);
  const cornerA = hash2(cellX, cellZ, seed);
  const cornerB = hash2(cellX + 1, cellZ, seed);
  const cornerC = hash2(cellX, cellZ + 1, seed);
  const cornerD = hash2(cellX + 1, cellZ + 1, seed);
  return (
    cornerA +
    (cornerB - cornerA) * fractionX +
    (cornerC - cornerA) * fractionZ +
    (cornerA - cornerB - cornerC + cornerD) * fractionX * fractionZ
  );
}
export function fbm(positionX, positionZ, oct = 4, seed = 7) {
  let sector = 0;
  let amplitude = 0.5;
  let spline = 1;
  for (let index = 0; index < oct; index++) {
    sector += amplitude * vnoise(positionX * spline, positionZ * spline, seed + index * 31);
    spline *= 2.03;
    amplitude *= 0.5;
  }
  return sector / (1 - Math.pow(0.5, oct));
}
export function rng(seed) {
  let cornerA = seed >>> 0 || 1;
  return () => {
    cornerA = (Math.imul(cornerA, 1664525) + 1013904223) >>> 0;
    return cornerA / 4294967296;
  };
}

function subdivide(points, step = 12) {
  const out = [];
  const pointAt = (clampedIndex) => points[Math.max(0, Math.min(points.length - 1, clampedIndex))];
  for (let pointIndex = 0; pointIndex < points.length - 1; pointIndex++) {
    const previousPoint = pointAt(pointIndex - 1);
    const startPoint = pointAt(pointIndex);
    const endPoint = pointAt(pointIndex + 1);
    const nextPoint = pointAt(pointIndex + 2);
    const length = Math.hypot(endPoint[0] - startPoint[0], endPoint[1] - startPoint[1]);
    const count = Math.max(1, Math.ceil(length / step));
    for (let sampleIndex = 0; sampleIndex < count; sampleIndex++) {
      const progress = sampleIndex / count;
      const squaredT = progress * progress;
      const cubedT = squaredT * progress;
      const spline = (cornerA, cornerB, cornerC, cornerD) =>
        0.5 *
        (2 * cornerB +
          (-cornerA + cornerC) * progress +
          (2 * cornerA - 5 * cornerB + 4 * cornerC - cornerD) * squaredT +
          (-cornerA + 3 * cornerB - 3 * cornerC + cornerD) * cubedT);
      out.push([
        spline(previousPoint[0], startPoint[0], endPoint[0], nextPoint[0]),
        spline(previousPoint[1], startPoint[1], endPoint[1], nextPoint[1]),
      ]);
    }
  }
  out.push(points[points.length - 1]);
  return out;
}

function segDist(pointX, pointZ, startX, startZ, endX, endZ) {
  const deltaX = endX - startX;
  const deltaZ = endZ - startZ;
  const lengthSquared = deltaX * deltaX + deltaZ * deltaZ || 1;
  const progress = Math.max(
    0,
    Math.min(1, ((pointX - startX) * deltaX + (pointZ - startZ) * deltaZ) / lengthSquared),
  );
  const closestX = startX + deltaX * progress;
  const closestZ = startZ + deltaZ * progress;
  return [Math.hypot(pointX - closestX, pointZ - closestZ), progress];
}

const gauss = (positionX, positionZ, centerX, centerZ, radius) =>
  Math.exp(-((positionX - centerX) ** 2 + (positionZ - centerZ) ** 2) / (radius * radius));
function baseHeight(east, north, shore) {
  if (shore < 0) return SEA - Math.min(21, -shore * 0.14);
  const ridge = 1 - Math.abs(fbm(east / 370, north / 370, 4, 31) * 2 - 1);
  const peaks =
    175 * gauss(east, north, 620, -645, 370) +
    69 * gauss(east, north, -112, 855, 245) +
    98 * gauss(east, north, -795, -1255, 285) +
    103 * gauss(east, north, 1165, 715, 335) +
    64 * gauss(east, north, -372, -266, 224) +
    68 * gauss(east, north, 390, 234, 176);
  const interior =
    13 +
    32 * fbm(east / 460, north / 460, 4, 19) +
    peaks * (0.55 + ridge * 0.58) +
    8 * (fbm(east / 96, north / 96, 3, 44) - 0.5);
  const airport = Math.max(Math.abs(east + 1030) - 437, Math.abs(north + 570) - 147);
  const inland = 16 + (interior - 16) * smooth(Math.max(0, Math.min(1, airport / 175)));
  const blend = smooth(Math.min(1, shore / 245));
  const natural = SEA + shore * 0.087 * (1 - blend) + inland * blend;
  const apron = smooth(Math.max(0, Math.min(1, airport / 85)));
  return SEA + 16 + (natural - SEA - 16) * apron;
}

const SURF = {
  grass: 0,
  field: 1,
  forest: 2,
  rock: 3,
  sand: 4,
  water: 5,
  dirt: 6,
  asphalt: 7,
  concrete: 8,
};
export { SURF };
export const SURF_NAMES = Object.keys(SURF);

function generate() {
  const high = new Float32Array(N * N);
  const surf = new Uint8Array(N * N);
  const water = new Float32Array(N * N).fill(-1e9);
  const gridIndex = (index, innerIndex) => innerIndex * N + index;
  const worldX = (index) => -HALF + index * CELL;
  const toGridIndex = (positionX) => Math.round((positionX + HALF) / CELL);
  const rDist = new Float32Array(N * N);
  // Sample the outline at 16 m and add small-scale variation on the terrain grid.
  const stride = 4;
  const side = (N - 1) / stride + 1;
  const coast = new Float32Array(side * side);
  for (let row = 0; row < side; row++) {
    for (let col = 0; col < side; col++) {
      coast[row * side + col] = coastDistance(worldX(col * stride), worldX(row * stride));
    }
  }
  for (let row = 0; row < N; row++) {
    const baseRow = Math.min(side - 2, Math.floor(row / stride));
    const vertical = row / stride - baseRow;
    for (let col = 0; col < N; col++) {
      const baseCol = Math.min(side - 2, Math.floor(col / stride));
      const horizontal = col / stride - baseCol;
      const start = baseRow * side + baseCol;
      const east = worldX(col);
      const north = worldX(row);
      const outline =
        (coast[start] * (1 - horizontal) + coast[start + 1] * horizontal) * (1 - vertical) +
        (coast[start + side] * (1 - horizontal) + coast[start + side + 1] * horizontal) * vertical;
      const shore =
        outline +
        (fbm(east / 104, north / 104, 4, 95) - 0.5) * Math.min(55, 8 + Math.abs(east + 470) * 0.22);
      const key = gridIndex(col, row);
      high[key] = baseHeight(east, north, shore);
      rDist[key] = shore + RIVER_HALF_W;
      if (shore <= CELL) water[key] = SEA;
    }
  }
  const sample = (positionX, positionZ) => {
    const fractionX = Math.max(0, Math.min(N - 1.001, (positionX + HALF) / CELL));
    const fractionZ = Math.max(0, Math.min(N - 1.001, (positionZ + HALF) / CELL));
    const index = Math.floor(fractionX);
    const innerIndex = Math.floor(fractionZ);
    const fraction = fractionX - index;
    const blendZ = fractionZ - innerIndex;
    const cornerA = high[gridIndex(index, innerIndex)];
    const cornerB = high[gridIndex(index + 1, innerIndex)];
    const cornerC = high[gridIndex(index, innerIndex + 1)];
    const cornerD = high[gridIndex(index + 1, innerIndex + 1)];
    return (
      cornerA +
      (cornerB - cornerA) * fraction +
      (cornerC - cornerA) * blendZ +
      (cornerA - cornerB - cornerC + cornerD) * fraction * blendZ
    );
  };

  const river = [
    [-750, 385],
    [-470, 388],
    [-200, 380],
  ];
  const plateau = (centerX, centerZ, radius, blend, strength = 1) => {
    let sector = 0;
    let count = 0;
    for (let cornerA = 0; cornerA < 16; cornerA++) {
      const angle = (cornerA / 16) * Math.PI * 2;
      for (const ringRadius of [0, radius * 0.5, radius]) {
        sector += sample(
          centerX + Math.cos(angle) * ringRadius,
          centerZ + Math.sin(angle) * ringRadius,
        );
        count++;
      }
    }
    const target = sector / count;
    const outerRadius = radius + blend;
    for (
      let innerIndex = Math.max(0, toGridIndex(centerZ - outerRadius));
      innerIndex <= Math.min(N - 1, toGridIndex(centerZ + outerRadius));
      innerIndex++
    ) {
      for (
        let index = Math.max(0, toGridIndex(centerX - outerRadius));
        index <= Math.min(N - 1, toGridIndex(centerX + outerRadius));
        index++
      ) {
        const cornerD = Math.hypot(worldX(index) - centerX, worldX(innerIndex) - centerZ);
        if (cornerD > outerRadius) {
          continue;
        }
        const id = gridIndex(index, innerIndex);
        if (rDist[id] < RIVER_BANK) {
          continue;
        }
        const falloff = cornerD < radius ? 1 : 1 - smooth((cornerD - radius) / blend);
        const coastBlend = smooth(Math.min(1, (rDist[id] - RIVER_BANK) / 95));
        high[id] += (target - high[id]) * falloff * strength * coastBlend;
      }
    }
    return target;
  };
  const plateaus = {};

  for (const cornerB of MAIN_BASES) {
    plateaus[`base${cornerB.team}`] = plateau(cornerB.x, cornerB.z, cornerB.r * 1.2, 60);
  }
  for (const progress of TOWNS) {
    plateaus[`town:${progress.name}`] = plateau(progress.x, progress.z, progress.r * 0.8, 50, 0.95);
  }
  for (const sector of SECTORS) {
    if (sector.kind !== 'hill') {
      plateaus[`sector:${sector.id}`] = plateau(sector.x, sector.z, sector.r * 0.95, 40, 0.97);
    }
  }
  for (const sector of SECTORS.filter((sector) => sector.kind === 'hill')) {
    plateaus[`sector:${sector.id}`] = plateau(sector.x, sector.z, sector.r * 0.82, 98);
  }
  for (const supplyPoint of DEPOTS) {
    plateaus[`sp:${supplyPoint.id}`] = plateau(
      supplyPoint.x,
      supplyPoint.z,
      supplyPoint.r + 10,
      30,
    );
  }

  const roads = ROADS.map((roadDefinition) => {
    const points = subdivide(roadDefinition.pts, 6);
    const halfWidth = roadDefinition.kind === 'asphalt' ? 4.2 : 3.0;
    let prof = points.map(([positionX, positionZ]) => sample(positionX, positionZ));
    const riverAt = points.map(([positionX, positionZ]) => {
      const fractionX = Math.min(N - 1, Math.max(0, toGridIndex(positionX)));
      const fractionZ = Math.min(N - 1, Math.max(0, toGridIndex(positionZ)));
      return rDist[gridIndex(fractionX, fractionZ)] < RIVER_HALF_W + 9;
    });
    const bridges = [];
    for (let pointIndex = 0; pointIndex < points.length; pointIndex++) {
      if (!riverAt[pointIndex] || (pointIndex > 0 && riverAt[pointIndex - 1])) {
        continue;
      }
      let endIndex = pointIndex;
      while (endIndex < points.length - 1 && riverAt[endIndex + 1]) {
        endIndex++;
      }
      const cornerA = Math.max(0, pointIndex - 2);
      const cornerB = Math.min(points.length - 1, endIndex + 2);
      const deck = Math.max(prof[cornerA], prof[cornerB], SEA + 4.2);
      for (let neighbor = cornerA; neighbor <= cornerB; neighbor++) {
        prof[neighbor] = deck;
      }
      bridges.push({ a: cornerA, b: cornerB, deck });
    }
    const win = roadDefinition.kind === 'asphalt' ? 9 : 6;
    for (let pass = 0; pass < 3; pass++) {
      const nextProfile = prof.slice();
      for (let pointIndex = 0; pointIndex < prof.length; pointIndex++) {
        if (bridges.some((bridge) => pointIndex >= bridge.a && pointIndex <= bridge.b)) {
          continue;
        }
        let sector = 0;
        let count = 0;
        for (let neighbor = -win; neighbor <= win; neighbor++) {
          const fractionZ = prof[Math.max(0, Math.min(prof.length - 1, pointIndex + neighbor))];
          sector += fractionZ;
          count++;
        }
        nextProfile[pointIndex] = sector / count;
      }
      prof = nextProfile;
    }
    return { ...roadDefinition, pts: points, prof, hw: halfWidth, bridges, riverAt };
  });
  // Reserve a level landing across the full width of each deck end.
  const landings = roads.flatMap((road) =>
    road.bridges.flatMap(({ a, b, deck }) =>
      [road.pts[a - 1] ?? road.pts[a], road.pts[b + 1] ?? road.pts[b]].map(([x, z]) => ({
        x,
        z,
        deck,
      })),
    ),
  );
  const roadD = new Float32Array(N * N).fill(1e9);
  const roadH = new Float32Array(N * N);
  const roadK = new Uint8Array(N * N);
  for (const road of roads) {
    const reachR = road.hw + 9;
    for (let pointIndex = 0; pointIndex < road.pts.length - 1; pointIndex++) {
      if (road.riverAt[pointIndex] && road.riverAt[pointIndex + 1]) {
        continue;
      }
      const [startX, startZ] = road.pts[pointIndex];
      const [endX, endZ] = road.pts[pointIndex + 1];
      for (
        let innerIndex = Math.max(0, toGridIndex(Math.min(startZ, endZ) - reachR));
        innerIndex <= Math.min(N - 1, toGridIndex(Math.max(startZ, endZ) + reachR));
        innerIndex++
      ) {
        for (
          let index = Math.max(0, toGridIndex(Math.min(startX, endX) - reachR));
          index <= Math.min(N - 1, toGridIndex(Math.max(startX, endX) + reachR));
          index++
        ) {
          const [cornerD, progress] = segDist(
            worldX(index),
            worldX(innerIndex),
            startX,
            startZ,
            endX,
            endZ,
          );
          const id = gridIndex(index, innerIndex);
          if (cornerD < roadD[id]) {
            roadD[id] = cornerD;
            roadH[id] =
              road.prof[pointIndex] +
              (road.prof[pointIndex + 1] - road.prof[pointIndex]) * progress;
            roadK[id] = road.kind === 'asphalt' ? 2 : 1;
          }
        }
      }
    }
  }
  // Propagate the grade out from both edges of the road. A large cut or fill
  // needs a wider slope than a road crossing level ground.
  const floor = new Float32Array(high.length).fill(-Infinity);
  const ceiling = new Float32Array(high.length).fill(Infinity);
  const pinned = new Uint8Array(high.length);
  function propagate(grade) {
    // Two sweeps cover all eight directions, including diagonal roads.
    const rise = CELL * grade;
    const diagonal = rise * Math.SQRT2;
    function extend(id, from, step) {
      floor[id] = Math.max(floor[id], floor[from] - step);
      ceiling[id] = Math.min(ceiling[id], ceiling[from] + step);
    }
    for (const dir of [1, -1]) {
      for (let row = dir > 0 ? 0 : N - 1; row >= 0 && row < N; row += dir) {
        for (let col = dir > 0 ? 0 : N - 1; col >= 0 && col < N; col += dir) {
          const id = gridIndex(col, row);
          if (col - dir >= 0 && col - dir < N) extend(id, id - dir, rise);
          if (row - dir < 0 || row - dir >= N) continue;
          const prev = id - dir * N;
          extend(id, prev, rise);
          if (col > 0) extend(id, prev - 1, diagonal);
          if (col < N - 1) extend(id, prev + 1, diagonal);
        }
      }
    }
  }

  // First constrain the entire pavement network together. The lower and
  // upper envelopes are continuous even where the nearest road changes.
  const roadGrade = 0.135;
  const pavement = [];
  for (let id = 0; id < high.length; id++) {
    const x = worldX(id % N);
    const z = worldX(Math.floor(id / N));
    const runway = runwayDistance(x, z) < 4;
    const shore = rDist[id] <= RIVER_HALF_W + 3;
    if (shore || runway) {
      if (runway) high[id] = SEA + 16;
      pinned[id] = 2;
      continue;
    }
    const width = roadK[id] === 2 ? 4.2 : 3;
    // Include the neighbouring height samples used by the road ribbon.
    if (roadD[id] > width + CELL) continue;
    pavement.push(id);
    pinned[id] = 1;
    floor[id] = ceiling[id] = roadH[id] - 0.08;
  }
  propagate(roadGrade);
  // Round crests and dips across the whole envelope before clipping it
  // to the pavement. This also smooths the change in camber at junctions.
  for (let id = 0; id < high.length; id++) {
    ceiling[id] = ceiling[id] * 0.75 + floor[id] * 0.25;
  }
  for (const id of pavement) {
    let sum = 0;
    for (let dz = -2; dz <= 2; dz++) {
      for (let dx = -2; dx <= 2; dx++) {
        sum += ceiling[id + dz * N + dx] * (3 - Math.abs(dx)) * (3 - Math.abs(dz));
      }
    }
    roadH[id] = sum / 81;
  }
  floor.fill(-Infinity);
  ceiling.fill(Infinity);
  for (const id of pavement) {
    const x = worldX(id % N);
    const z = worldX(Math.floor(id / N));
    // Both limits vary continuously, including across junctions. Match
    // the runway terrace and the extra collision boxes at bridge ends.
    const runwayRise = Math.max(0, runwayDistance(x, z) - 16) * roadGrade;
    let low = SEA + 16 - runwayRise;
    let upper = SEA + 16 + runwayRise;
    for (const landing of landings) {
      const rise = Math.max(0, Math.hypot(x - landing.x, z - landing.z) - 14) * roadGrade;
      low = Math.max(low, landing.deck - rise);
      upper = Math.min(upper, landing.deck + rise);
    }
    high[id] = Math.max(low, Math.min(upper, roadH[id]));
  }
  // Use the finished road heights as the boundary for gentler verges.
  for (let id = 0; id < high.length; id++) {
    if (pinned[id]) floor[id] = ceiling[id] = high[id];
  }
  propagate(0.31);
  for (let id = 0; id < high.length; id++) {
    if (pinned[id]) continue;
    high[id] =
      floor[id] > ceiling[id]
        ? (floor[id] + ceiling[id]) * 0.5
        : Math.max(floor[id], Math.min(ceiling[id], high[id]));
  }
  for (const road of roads) {
    road.prof = road.pts.map(
      ([x, z], i) => road.bridges.find(({ a, b }) => i >= a && i <= b)?.deck ?? sample(x, z),
    );
  }
  // Round the transition without moving the pavement, runway or shoreline.
  for (let pass = 0; pass < 4; pass++) {
    for (let row = 1; row < N - 1; row++) {
      for (let col = 1; col < N - 1; col++) {
        const id = gridIndex(col, row);
        if (pinned[id]) continue;
        floor[id] =
          high[id] * 0.5 + (high[id - 1] + high[id + 1] + high[id - N] + high[id + N]) * 0.125;
      }
    }
    for (let id = N; id < high.length - N; id++) {
      if (!pinned[id] && id % N !== 0 && id % N !== N - 1) high[id] = floor[id];
    }
  }

  const inField = (positionX, positionZ) =>
    FIELDS.some(
      ([fieldMinX, fieldMinZ, fieldMaxX, fieldMaxZ]) =>
        positionX > fieldMinX &&
        positionX < fieldMaxX &&
        positionZ > fieldMinZ &&
        positionZ < fieldMaxZ,
    );
  const forestMask = (positionX, positionZ) =>
    fbm(positionX / 260 + 40, positionZ / 260 - 12, 4, 77);
  const nearAny = (positionX, positionZ, list, pad) =>
    list.some(
      (otherRoad) =>
        Math.hypot(positionX - otherRoad.x, positionZ - otherRoad.z) < (otherRoad.r || 0) + pad,
    );
  for (let innerIndex = 0; innerIndex < N; innerIndex++) {
    for (let index = 0; index < N; index++) {
      const id = gridIndex(index, innerIndex);
      const positionX = worldX(index);
      const positionZ = worldX(innerIndex);
      let sector = SURF.grass;
      const slopeX =
        (high[gridIndex(Math.min(N - 1, index + 1), innerIndex)] -
          high[gridIndex(Math.max(0, index - 1), innerIndex)]) /
        (2 * CELL);
      const slopeZ =
        (high[gridIndex(index, Math.min(N - 1, innerIndex + 1))] -
          high[gridIndex(index, Math.max(0, innerIndex - 1))]) /
        (2 * CELL);
      const slope = Math.hypot(slopeX, slopeZ);
      if (runwayDistance(positionX, positionZ) < 4) {
        sector = SURF.asphalt;
        roadD[id] = Math.min(roadD[id], Math.max(0, runwayDistance(positionX, positionZ)));
      } else if (water[id] > high[id] + 0.05) {
        sector = SURF.water;
      } else if (rDist[id] < RIVER_HALF_W + 6) {
        sector = SURF.sand;
      } else if (roadD[id] < (roadK[id] === 2 ? 4.2 : 3.0)) {
        sector = roadK[id] === 2 ? SURF.asphalt : SURF.dirt;
      } else if (nearAny(positionX, positionZ, MAIN_BASES, -25)) {
        sector = SURF.concrete;
      } else if (slope > 0.75 || high[id] > 175) {
        sector = SURF.rock;
      } else if (inField(positionX, positionZ)) {
        sector = SURF.field;
      } else if (
        forestMask(positionX, positionZ) > 0.575 &&
        !nearAny(positionX, positionZ, TOWNS, 10) &&
        !nearAny(positionX, positionZ, SECTORS, 5) &&
        !nearAny(positionX, positionZ, DEPOTS, 15) &&
        !nearAny(positionX, positionZ, MAIN_BASES, 30) &&
        roadD[id] > 9
      ) {
        sector = SURF.forest;
      }
      surf[id] = sector;
    }
  }
  return { H: high, surf, water, roads, river, plat: plateaus, rDist, roadD };
}

export const TERRAIN = generate();
export function roadDistanceAt(positionX, positionZ) {
  const size = Math.round(Math.sqrt(TERRAIN.roadD.length));
  const index = Math.max(0, Math.min(size - 1, Math.round((positionX + HALF) / 4)));
  const innerIndex = Math.max(0, Math.min(size - 1, Math.round((positionZ + HALF) / 4)));
  return TERRAIN.roadD[innerIndex * size + index];
}
export function selectTerrain() {
  return ACTIVE_MAP;
}
const { H: heights, surf, water } = TERRAIN;
export function heightAt(positionX, positionZ) {
  const fractionX = Math.max(0, Math.min(N - 1, (positionX + HALF) / CELL));
  const fractionZ = Math.max(0, Math.min(N - 1, (positionZ + HALF) / CELL));
  const index = Math.min(N - 2, fractionX | 0);
  const innerIndex = Math.min(N - 2, fractionZ | 0);
  const fraction = fractionX - index;
  const currentFractionZ = fractionZ - innerIndex;
  const currentIndex = innerIndex * N + index;
  const cornerA = heights[currentIndex];
  const cornerB = heights[currentIndex + 1];
  const cornerC = heights[currentIndex + N];
  const cornerD = heights[currentIndex + N + 1];
  if (fraction + currentFractionZ <= 1) {
    return cornerA + (cornerB - cornerA) * fraction + (cornerC - cornerA) * currentFractionZ;
  }
  return (
    cornerD + (cornerC - cornerD) * (1 - fraction) + (cornerB - cornerD) * (1 - currentFractionZ)
  );
}

export function normalAt(positionX, positionZ) {
  const endIndex = 1.5;
  const deltaX =
    heightAt(positionX + endIndex, positionZ) - heightAt(positionX - endIndex, positionZ);
  const deltaZ =
    heightAt(positionX, positionZ + endIndex) - heightAt(positionX, positionZ - endIndex);
  const distance = Math.hypot(deltaX, 2 * endIndex, deltaZ);
  return [-deltaX / distance, (2 * endIndex) / distance, -deltaZ / distance];
}

const cellOf = (positionX, positionZ) => {
  const index = Math.max(0, Math.min(N - 1, Math.round((positionX + HALF) / CELL)));
  const innerIndex = Math.max(0, Math.min(N - 1, Math.round((positionZ + HALF) / CELL)));
  return innerIndex * N + index;
};
export const surfaceAt = (positionX, positionZ) => surf[cellOf(positionX, positionZ)];
export function waterDepth(positionX, positionZ) {
  const width = water[cellOf(positionX, positionZ)];
  if (width < -1e8) {
    return 0;
  }
  return Math.max(0, width - heightAt(positionX, positionZ));
}
export function waterLevel(positionX, positionZ) {
  const width = water[cellOf(positionX, positionZ)];
  return width < -1e8 ? null : width;
}
export function waterAt(positionX, positionY, positionZ) {
  const width = water[cellOf(positionX, positionZ)];
  if (width < -1e8 || positionY > width - 0.2) {
    return 0;
  }
  return Math.max(0, width - heightAt(positionX, positionZ));
}
export const inBounds = (positionX, positionZ, pad = 0) =>
  Math.abs(positionX) < HALF - pad && Math.abs(positionZ) < HALF - pad;

export function gridRef(positionX, positionZ) {
  const blockX = Math.floor((positionX + HALF) / 100);
  const blockZ = Math.floor((positionZ + HALF) / 100);
  const subX = Math.floor(((positionX + HALF) % 100) / 10);
  const subZ = Math.floor(((positionZ + HALF) % 100) / 10);
  return `${String(blockX).padStart(2, '0')}${subX}-${String(blockZ).padStart(2, '0')}${subZ}`;
}

export function rayTerrain(otherRoad, cornerD, maxT) {
  let progress = 0;
  let prevT = 0;
  let prevAbove = otherRoad[1] - heightAt(otherRoad[0], otherRoad[2]);
  if (prevAbove < 0) {
    return 0;
  }
  while (progress < maxT) {
    const step = Math.max(0.6, Math.min(12, prevAbove * 0.6));
    progress = Math.min(maxT, progress + step);
    const positionX = otherRoad[0] + cornerD[0] * progress;
    const positionY = otherRoad[1] + cornerD[1] * progress;
    const positionZ = otherRoad[2] + cornerD[2] * progress;
    if (Math.abs(positionX) > HALF + 200 || Math.abs(positionZ) > HALF + 200) {
      return null;
    }
    const above = positionY - heightAt(positionX, positionZ);
    if (above < 0) {
      let cornerA = prevT;
      let cornerB = progress;
      for (let index = 0; index < 10; index++) {
        const middle = (cornerA + cornerB) / 2;
        if (
          otherRoad[1] +
            cornerD[1] * middle -
            heightAt(otherRoad[0] + cornerD[0] * middle, otherRoad[2] + cornerD[2] * middle) <
          0
        ) {
          cornerB = middle;
        } else {
          cornerA = middle;
        }
      }
      return cornerB;
    }
    prevT = progress;
    prevAbove = above;
    if (progress >= maxT) {
      break;
    }
  }
  return null;
}
