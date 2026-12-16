// Grid coordinates are relative to the point where the cloud starts.
export const GRID = 25;
export const CELL = 0.4;
const middle = (GRID - 1) / 2;
const plane = GRID * GRID;
const offset = (col, row, layer) => col + GRID * row + plane * layer;

export function terrainSmokeField(origin, world, heightAt) {
  const [positionX, , positionZ] = origin;
  const boxes = world.grid.query(positionX - 5, positionZ - 5, positionX + 5, positionZ + 5);
  return smokeField(
    origin,
    boxes.filter((box) => !box.soft && box.mat !== 'edge'),
    heightAt,
  );
}

export function smokeField(origin, solids, heightAt = null) {
  const field = new Uint8Array(plane * GRID);
  const blocked = new Uint8Array(field.length);
  const center = [origin[0], origin[1] + 1.2, origin[2]];
  const indexOf = (value, axis) => middle + (value - center[axis]) / CELL;
  for (const box of solids) {
    const low = box.min.map((value, axis) => Math.max(0, Math.ceil(indexOf(value, axis) - 0.5)));
    const high = box.max.map((value, axis) =>
      Math.min(GRID - 1, Math.floor(indexOf(value, axis) + 0.5)),
    );
    if (low.some((value, axis) => value > high[axis])) {
      continue;
    }
    for (let layer = low[2]; layer <= high[2]; layer++) {
      for (let row = low[1]; row <= high[1]; row++) {
        blocked.fill(1, offset(low[0], row, layer), offset(high[0], row, layer) + 1);
      }
    }
  }
  if (heightAt) {
    for (let layer = 0; layer < GRID; layer++) {
      for (let col = 0; col < GRID; col++) {
        const floor = heightAt(
          center[0] + (col - middle) * CELL,
          center[2] + (layer - middle) * CELL,
        );
        const limit = Math.min(GRID, indexOf(floor, 1));
        for (let row = 0; row < limit; row++) {
          blocked[offset(col, row, layer)] = 1;
        }
      }
    }
  }
  // The source can share a cell with the floor or an adjacent wall.
  let start = -1;
  let best = Infinity;
  for (let row = middle - 3; row <= middle; row++) {
    for (let col = middle - 1; col <= middle + 1; col++) {
      for (let layer = middle - 1; layer <= middle + 1; layer++) {
        const index = offset(col, row, layer);
        const dist = (col - middle) ** 2 + (layer - middle) ** 2 + (row - middle + 3) ** 2;
        if (!blocked[index] && dist < best) {
          start = index;
          best = dist;
        }
      }
    }
  }
  if (start < 0) {
    return field;
  }
  const queue = new Uint16Array(field.length);
  const steps = new Uint8Array(field.length);
  queue[0] = start;
  steps[start] = 1;
  let count = 1;
  const neighbors = [1, -1, GRID, -GRID, plane, -plane];
  for (let head = 0; head < count; head++) {
    const index = queue[head];
    const height = ((Math.floor(index / GRID) % GRID) - middle) * CELL;
    if (!heightAt && center[1] + height < 0) {
      continue;
    }
    const radius = Math.hypot(
      ((index % GRID) - middle) * CELL,
      height * 1.32,
      (Math.floor(index / plane) - middle) * CELL,
    );
    const reach = Math.max(radius / 4.2, (steps[index] - 1) / 22);
    if (reach >= 1) {
      continue;
    }
    field[index] = Math.max(1, Math.round(255 * (1 - reach)));
    for (const delta of neighbors) {
      const next = index + delta;
      if (!blocked[next] && !steps[next]) {
        steps[next] = steps[index] + 1;
        queue[count++] = next;
      }
    }
  }
  return field;
}

export function smokePhase(age, duration) {
  const growth = Math.min(1, Math.max(0, age / 1.15));
  return 1 - (1 - growth) ** 3 - Math.max(0, 1 - (duration - age) / 2.6) * 0.82;
}

export function smokeBlocks(smokes, from, to, now = performance.now()) {
  if (!smokes.length) {
    return false;
  }

  const delta = to.map((value, axis) => value - from[axis]);
  const length = Math.hypot(...delta);
  for (const smoke of smokes) {
    const phase = smokePhase((now - smoke.start) / 1000, (smoke.until - smoke.start) / 1000);
    if (phase <= 0) {
      continue;
    }
    const local = from.map((value, axis) => value - smoke.p[axis] - (axis === 1 ? 1.2 : 0));
    const closest =
      -local.reduce((sum, value, axis) => sum + value * delta[axis], 0) / (length || 1);
    let depth = 0;
    for (
      let distance = Math.max(0, closest - 4.5);
      distance <= Math.min(length, closest + 4.5);
      distance += CELL * 0.6
    ) {
      const ratio = distance / (length || 1);
      const col = Math.round((local[0] + ratio * delta[0]) / CELL) + middle;
      const row = Math.round((local[1] + ratio * delta[1]) / CELL) + middle;
      const layer = Math.round((local[2] + ratio * delta[2]) / CELL) + middle;
      if (col < 0 || row < 0 || layer < 0 || col >= GRID || row >= GRID || layer >= GRID) {
        continue;
      }
      const density = smoke.field[offset(col, row, layer)] / 255 + phase - 1;
      depth += Math.min(1, Math.max(0, density * 5));
      if (depth >= 2) {
        return true;
      }
    }
  }
  return false;
}
