import * as THREE from 'three';
import { box, cyl, BLACK, DARK, METAL } from './guns.js';
import { mountsOf, clearMounts, mount } from './weaponMounts.js';

const glow = new THREE.MeshBasicMaterial({ color: 0xff3328 });
const lamp = new THREE.MeshBasicMaterial({ color: 0xfff3d9 });

function endCap(anchor, kind, small) {
  const group = new THREE.Group();
  group.position.copy(anchor);
  const long = kind === 'suppressor';
  const length = long ? (small ? 0.13 : 0.2) : kind === 'comp' ? 0.07 : 0.06;
  const r = small ? 0.017 : 0.022;
  group.add(cyl(r, length, long ? BLACK : METAL, 0, 0, 0.006 - length / 2));
  for (const z of [0, 0.012 - length]) group.add(cyl(r + 0.0015, 0.012, DARK, 0, 0, z));
  if (long) {
    for (let i = 0; i < 5; i++) group.add(cyl(r + 0.0008, 0.003, METAL, 0, 0, -0.016 - i * 0.007));
  } else {
    for (let i = 0; i < 3; i++) {
      const z = -0.011 - i * 0.011;
      if (kind === 'comp') group.add(box(0.019, 0.005, 0.006, BLACK, 0, r - 0.001, z));
      else group.add(box(r * 2 + 0.001, 0.017, 0.006, BLACK, 0, 0, z));
    }
  }
  group.add(cyl(r * 0.61, 0.004, BLACK, 0, 0, 0.005 - length));
  return { group, tip: anchor.clone().setZ(anchor.z + 0.003 - length) };
}

function sideModule(layout, kind) {
  const [x, y, z] = layout.side;
  const group = new THREE.Group();
  group.position.set(x, y, z);
  const laser = kind === 'laser';
  const r = laser ? 0.011 : 0.015;
  // A separate saddle keeps side and underside cosmetics independent.
  group.add(box(0.016, 0.022, 0.045, BLACK, 0.005, 0, 0));
  const cx = r + 0.01;
  if (laser) group.add(box(0.024, 0.025, 0.056, DARK, cx, 0, 0));
  else {
    group.add(cyl(r, 0.076, DARK, cx, 0, 0));
    group.add(cyl(r + 0.003, 0.023, METAL, cx, 0, -0.031));
  }
  const front = laser ? -0.029 : -0.043;
  group.add(cyl(r, 0.005, BLACK, cx, 0, front));
  group.add(cyl(laser ? 0.003 : 0.012, 0.002, laser ? glow : lamp, cx, 0, front - 0.003));
  return group;
}

function lowerModule(layout, kind) {
  const group = new THREE.Group();
  const [y, z] = layout.lower;
  group.position.set(0, y, z);
  group.add(box(0.033, 0.016, 0.055, DARK, 0, -0.003, 0));
  if (kind === 'bipod') {
    for (const s of [-1, 1]) {
      const leg = new THREE.Group();
      leg.position.set(s * 0.013, -0.006, 0);
      leg.rotation.z = s * 0.37;
      leg.rotation.x = 0.28;
      leg.add(box(0.013, 0.138, 0.016, METAL, 0, -0.066, 0));
      leg.add(box(0.02, 0.016, 0.029, BLACK, 0, -0.137, 0));
      group.add(leg);
    }
  } else {
    const handle = new THREE.Group();
    handle.position.y = -0.008;
    handle.rotation.x = kind === 'angled' ? -0.86 : -0.07;
    handle.add(box(0.029, 0.087, 0.033, BLACK, 0, -0.04, 0));
    for (let i = 1; i <= 5; i++) handle.add(box(0.031, 0.004, 0.035, DARK, 0, -0.014 * i, 0));
    group.add(handle);
  }
  return group;
}

export function attachGear(gun, kit, muzzle) {
  const layout = mountsOf(gun);
  if (!layout) return muzzle.clone();
  const { accessories, magazine, tip, pistols, pump } = layout;
  clearMounts(accessories);
  const result = tip.clone();
  if (['suppressor', 'comp', 'brake'].includes(kit?.muzzle)) {
    const cap = endCap(tip, kit.muzzle, layout.pistol);
    mount(accessories, gun, cap.group);
    result.copy(cap.tip);
  }
  if (layout.side && ['laser', 'light'].includes(kit?.rail)) {
    for (const parent of pistols ?? [gun]) mount(accessories, parent, sideModule(layout, kit.rail));
  }
  const custom = layout.lower && ['grip', 'angled', 'bipod'].includes(kit?.grip);
  const { model } = layout;
  const stock = model.stockSupport;
  model.supportOffset = null;
  if (custom && kit.grip !== 'bipod') {
    const [y, z] = layout.lower;
    const angled = kit.grip === 'angled';
    model.supportOffset = new THREE.Vector3(
      0,
      y - (angled ? 0.043 : 0.062) - (model.supportY ?? -0.05),
      z + (angled ? 0.036 : 0.003) - model.support,
    );
  }
  if (stock) stock.visible = !custom;
  if (custom) mount(accessories, pump ?? gun, lowerModule(layout, kit.grip));
  if (magazine && kit?.mag === 'ext' && (layout.id === 'p90' || magazine.userData.extension)) {
    const ext = new THREE.Group();
    if (layout.id === 'p90') {
      ext.position.set(0, 0.062, 0.158);
      ext.add(box(0.05, 0.023, 0.036, DARK), box(0.053, 0.025, 0.008, BLACK, 0, 0, 0.016));
    } else {
      const { height, depth, width, offset } = magazine.userData.extension;
      ext.position.set(0, -height, offset);
      ext.add(box(width, 0.044, depth, DARK, 0, -0.021, 0));
      ext.add(box(width + 0.004, 0.009, depth + 0.004, BLACK, 0, -0.043, 0));
    }
    mount(accessories, magazine, ext);
  }
  return result;
}
