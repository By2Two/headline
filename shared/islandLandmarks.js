import { SECTORS } from './island.js';

export function islandLandmarks({
  boxes,
  lots,
  add,
  free,
  roadFree,
  house,
  warehouse,
  container,
  guardTower,
  commTower,
  bunker,
  cylinder,
  fenceRect,
  random,
}) {
  // The strip, apron and hangars share one level terrace.
  lots.push({ x: -1030, z: -622, w: 854, d: 86 });
  for (const east of [-1310, -1235, -1160, -1085]) {
    add(warehouse(boxes, east, -531, 0, 46, 34, 10));
  }
  add(house(boxes, -985, -526, 0, 22, 15, 2, 'concrete', false, random));
  guardTower(boxes, -1008, -532, 0);
  lots.push({ x: -1008, z: -532, w: 8, d: 8 });
  for (const east of [-895, -858, -821]) {
    add(warehouse(boxes, east, -533, 0, 28, 22, 7));
  }
  fenceRect(boxes, -739, -556, -665, -503, 's');
  for (const east of [-724, -707, -690]) add(cylinder(boxes, east, -537, 6, 9, 'silo'));
  lots.push({ x: -702, z: -530, w: 75, d: 54 });
  for (const sector of SECTORS) {
    const { x: east, z: north, kind } = sector;
    function pad(offsetX, offsetZ, width, depth, build) {
      const centerX = east + offsetX;
      const centerZ = north + offsetZ;
      if (
        !free(centerX, centerZ, width, depth, 3) ||
        !roadFree(centerX, centerZ, width + 4, depth + 4)
      )
        return;
      build(centerX, centerZ);
      lots.push({ x: centerX, z: centerZ, w: width, d: depth });
    }
    if (kind === 'hill') {
      const sign = sector.id === 'C' ? 1 : -1;
      pad(18 * sign, -35, 10, 10, (centerX, centerZ) => commTower(boxes, centerX, centerZ, 50));
      pad(-23, 34, 18, 12, (centerX, centerZ) =>
        house(boxes, centerX, centerZ, 0, 16, 10, 2, 'concrete', false, random),
      );
      for (const side of [-1, 1])
        pad(52 * side, -24, 14, 12, (centerX, centerZ) =>
          bunker(boxes, centerX, centerZ, side > 0 ? 1 : 3),
        );
    }
    if (kind === 'village') {
      for (const side of [-1, 1]) {
        pad(49 * side, 23, 18, 14, (centerX, centerZ) =>
          house(boxes, centerX, centerZ, 0, 16, 12, 2, 'stone', false, random),
        );
        pad(25 * side, -51, 18, 14, (centerX, centerZ) =>
          house(boxes, centerX, centerZ, 2, 16, 12, 2, 'brick', false, random),
        );
      }
    }
    if (kind === 'industrial') {
      for (const row of [-60, -16, 28, 72]) {
        pad(57, row, 38, 26, (centerX, centerZ) =>
          warehouse(boxes, centerX, centerZ, 0, 36, 24, 8),
        );
        pad(-46, row, 22, 18, (centerX, centerZ) => {
          for (let index = 0; index < 4; index++)
            container(boxes, centerX - 7 + index * 4, centerZ, 0, 1 + (index % 2), index);
        });
      }
      for (const offset of [0, 16, 32])
        pad(92, offset, 13, 13, (centerX, centerZ) =>
          cylinder(boxes, centerX, centerZ, 5, 18, 'silo'),
        );
    }
  }
}

export function flagSites(free, roadFree, roadDist) {
  const sites = {};
  for (const sector of SECTORS) {
    search: for (let radius = 12; radius <= 36; radius += 4) {
      for (let step = 0; step < 16; step++) {
        const angle = (step * Math.PI) / 8;
        const x = sector.x + radius * Math.cos(angle);
        const z = sector.z + radius * Math.sin(angle);
        if (roadDist(x, z) < 10 || !roadFree(x, z, 4, 4) || !free(x, z, 3, 3)) continue;
        sites[sector.id] = { x, z };
        break search;
      }
    }
  }
  return sites;
}
