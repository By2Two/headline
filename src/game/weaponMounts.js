// Rest-space coordinates belong to the source mesh. Never measure an animated
// pose, a merged bounding box, or a previously decorated model.
const sockets = new WeakMap();
export function registerMounts(model, id, layout) {
  const { group, muzzle, mags, pistols, pump } = model;
  sockets.set(group, {
    ...layout,
    id,
    tip: muzzle.clone(),
    magazine: mags?.[0],
    model,
    pistols,
    pump,
    optics: [],
    accessories: [],
  });
}
export const mountsOf = (group) => sockets.get(group);

export function clearMounts(parts) {
  for (const part of parts) {
    part.removeFromParent();
    part.traverse((node) => node.geometry?.dispose());
  }
  parts.length = 0;
}
export function mount(parts, parent, part) {
  parts.push(part);
  parent.add(part);
  part.traverse((node) => {
    node.userData.optic = true;
    if (node.isMesh) node.castShadow = !node.material.transparent;
  });
}
