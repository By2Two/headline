import * as THREE from 'three';
import { clearMounts, mount, mountsOf } from './weaponMounts.js';
const DARK = new THREE.MeshStandardMaterial({ color: 0x101113, roughness: 0.4, metalness: 0.6 });
const LENS = new THREE.MeshStandardMaterial({
  color: 0x1b2a33,
  roughness: 0.05,
  metalness: 0.8,
  transparent: true,
  opacity: 0.35,
});
const OBJ_LENS = new THREE.MeshStandardMaterial({
  color: 0x0e1a22,
  roughness: 0.05,
  metalness: 0.9,
  transparent: true,
  opacity: 0.92,
});
const TUBE = DARK.clone();
TUBE.side = THREE.DoubleSide;
export const SCOPE_VIEW = new THREE.MeshBasicMaterial({ color: 0xffffff });
export function setScopeTexture(texture) {
  SCOPE_VIEW.map = texture;
  SCOPE_VIEW.needsUpdate = true;
}
const reticleCache = {};
const reticles = new Map();
function reticleTexture(kind) {
  if (reticleCache[kind]) {
    return reticleCache[kind];
  }
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const context = canvas.getContext('2d');
  const halfSize = size / 2;
  context.translate(halfSize, halfSize);
  const line = (startX, startY, endX, endY, lineWidth, color = '#0a0a0a') => {
    context.strokeStyle = color;
    context.lineWidth = lineWidth;
    context.beginPath();
    context.moveTo(startX, startY);
    context.lineTo(endX, endY);
    context.stroke();
  };
  if (kind === 'x2') {
    line(-halfSize, 0, -10, 0, 1.6);
    line(10, 0, halfSize, 0, 1.6);
    line(0, -halfSize, 0, -10, 1.6);
    line(0, 10, 0, halfSize, 1.6);
    context.fillStyle = '#e02020';
    context.beginPath();
    context.arc(0, 0, 2, 0, Math.PI * 2);
    context.fill();
  } else if (kind === 'acog') {
    context.fillStyle = '#ff6a2a';
    context.beginPath();
    context.moveTo(0, 0);
    context.lineTo(-9, 16);
    context.lineTo(9, 16);
    context.closePath();
    context.fill();
    line(0, 18, 0, 100, 1.4, '#ff6a2a');
    for (let step = 1; step <= 5; step++) {
      line(-(14 - step * 1.5), 18 + step * 17, 14 - step * 1.5, 18 + step * 17, 1.4, '#ff6a2a');
    }
  } else if (kind === 'scope8') {
    line(-halfSize, 0, -14, 0, 1.4);
    line(14, 0, halfSize, 0, 1.4);
    line(0, -halfSize, 0, -14, 1.4);
    line(0, 14, 0, halfSize, 1.4);
    context.fillStyle = '#0a0a0a';
    for (const step of [-4, -3, -2, -1, 1, 2, 3, 4]) {
      context.beginPath();
      context.arc(step * 24, 0, 2.2, 0, Math.PI * 2);
      context.fill();
      context.beginPath();
      context.arc(0, step * 24, 2.2, 0, Math.PI * 2);
      context.fill();
    }
    context.fillStyle = '#e02020';
    context.beginPath();
    context.arc(0, 0, 2, 0, Math.PI * 2);
    context.fill();
  } else {
    for (const [startX, startY, endX, endY] of [
      [-halfSize, 0, -50, 0],
      [50, 0, halfSize, 0],
      [0, -halfSize, 0, -50],
      [0, 50, 0, halfSize],
    ]) {
      line(startX, startY, endX, endY, 4);
    }
    line(-50, 0, 50, 0, 0.9);
    line(0, -50, 0, 50, 0.9);
    for (let step = -4; step <= 4; step++) {
      if (step) {
        line(step * 12, -3, step * 12, 3, 0.9);
        line(-3, step * 12, 3, step * 12, 0.9);
      }
    }
    context.fillStyle = '#e02020';
    context.beginPath();
    context.arc(0, 0, 1.8, 0, Math.PI * 2);
    context.fill();
  }
  const gradient = context.createRadialGradient(0, 0, halfSize * 0.88, 0, 0, halfSize);
  gradient.addColorStop(0, 'rgba(0,0,0,0)');
  gradient.addColorStop(0.55, 'rgba(0,0,0,0.75)');
  gradient.addColorStop(1, 'rgba(0,0,0,1)');
  context.fillStyle = gradient;
  context.beginPath();
  context.arc(0, 0, halfSize, 0, Math.PI * 2);
  context.fill();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  reticleCache[kind] = texture;
  return texture;
}
function scopeLens(group, kind, radius, positionZ, positionY) {
  const mesh = new THREE.Mesh(new THREE.CircleGeometry(radius, 36), LENS);
  mesh.position.set(0, positionY, positionZ);
  group.add(mesh);
  if (!reticles.has(kind))
    reticles.set(
      kind,
      new THREE.MeshBasicMaterial({
        map: reticleTexture(kind),
        transparent: true,
        depthWrite: false,
        toneMapped: false,
      }),
    );
  const reticle = new THREE.Mesh(new THREE.CircleGeometry(radius, 36), reticles.get(kind));
  reticle.position.set(0, positionY, positionZ + 0.0006);
  const rim = new THREE.Mesh(new THREE.RingGeometry(radius * 0.97, radius * 1.32, 28), DARK);
  rim.position.set(0, positionY, positionZ + 0.001);
  group.add(rim);
  reticle.visible = false;
  group.add(reticle);
  return { mesh, reticle, glass: LENS, z: positionZ, kind };
}
const RED = new THREE.MeshBasicMaterial({ color: 0xff2020, depthTest: false });
const RED_GLOW = new THREE.MeshBasicMaterial({
  color: 0xff3a3a,
  transparent: true,
  opacity: 0.85,
  depthTest: false,
});

function blk(width, height, depth, material, positionX, positionY, positionZ) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material);
  mesh.position.set(positionX, positionY, positionZ);
  mesh.castShadow = true;
  return mesh;
}

function irons(layout, parent, top, rear, front, frontY, sightY) {
  const group = new THREE.Group();
  const h = sightY - top;
  group.add(blk(0.018, h * 0.45, 0.011, DARK, 0, top + h * 0.2, rear));
  for (const side of [-1, 1]) {
    group.add(blk(0.004, h + 0.003, 0.009, DARK, side * 0.006, top + h / 2, rear));
    group.add(blk(0.002, 0.002, 0.001, MILK, side * 0.006, sightY - 0.002, rear + 0.005));
  }
  const post = sightY - frontY;
  group.add(blk(0.004, post + 0.001, 0.006, DARK, 0, frontY + post / 2, front));
  group.add(blk(0.002, 0.002, 0.001, MILK, 0, sightY - 0.001, front + 0.003));
  if (!layout.pistol)
    for (const side of [-1, 1]) {
      group.add(blk(0.003, post, 0.01, DARK, side * 0.009, frontY + post / 2, front));
    }
  mount(layout.optics, parent, group);
  return group;
}
const MILK = new THREE.MeshBasicMaterial({ color: 0xe1eed0 });

export function attachOptic(gun, optic = 'iron') {
  const layout = mountsOf(gun);
  if (!layout) return { sightY: 0.072, sightZ: -0.12 };
  clearMounts(layout.optics);
  gun.traverse((node) => {
    if (node.userData.sight || node.userData.modelScope) node.visible = false;
  });
  const [top, opticZ, rear, front, frontY] = layout.sight;
  if (optic === 'iron' || layout.pistol) {
    const sightY = Math.max(top, frontY) + (layout.pistol ? 0.011 : 0.021);
    let group;
    for (const parent of layout.sightParents ?? [gun]) {
      group = irons(layout, parent, top, rear, front, frontY, sightY);
    }
    return { group, sightY, sightZ: opticZ, lens: null };
  }
  const group = new THREE.Group();
  let sightY = top + 0.036;
  let scopeLensInfo = null;
  // Close the bottom of the mount down to the model's declared deck.
  group.add(blk(0.03, 0.006, 0.048, DARK, 0, top + 0.001, opticZ));
  if (optic === 'reddot') {
    sightY = top + 0.036;
    group.add(blk(0.026, 0.019, 0.05, DARK, 0, top + 0.009, opticZ));
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.019, 0.06, 16, 1, true), DARK);
    tube.rotation.x = Math.PI / 2;
    tube.position.set(0, sightY, opticZ);
    tube.material = TUBE;
    group.add(tube);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.018, 16), LENS);
    lens.position.set(0, sightY, opticZ - 0.028);
    group.add(lens);
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.0009, 8, 6), RED);
    dot.position.set(0, sightY, opticZ - 0.03);
    dot.renderOrder = 20;
    group.add(dot);
  } else if (optic === 'holo') {
    sightY = top + 0.038;
    group.add(blk(0.034, 0.02, 0.07, DARK, 0, top + 0.009, opticZ));
    for (const side of [-1, 1]) {
      group.add(blk(0.004, 0.04, 0.05, DARK, side * 0.017, sightY, opticZ - 0.005));
    }
    group.add(blk(0.038, 0.005, 0.05, DARK, 0, sightY + 0.022, opticZ - 0.005));
    const lens = new THREE.Mesh(new THREE.PlaneGeometry(0.03, 0.034), LENS);
    lens.position.set(0, sightY, opticZ - 0.03);
    group.add(lens);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.0042, 0.0049, 24), RED_GLOW);
    ring.position.set(0, sightY, opticZ - 0.032);
    ring.renderOrder = 20;
    group.add(ring);
    const dot = new THREE.Mesh(new THREE.CircleGeometry(0.0007, 8), RED);
    dot.position.set(0, sightY, opticZ - 0.033);
    dot.renderOrder = 21;
    group.add(dot);
  } else if (optic === 'acog' || optic === 'scope8' || optic === 'x2') {
    const big = optic === 'scope8';
    const compact = optic === 'x2';
    const roughness = big ? 0.024 : 0.02;
    sightY = top + roughness + 0.014;
    group.add(blk(0.024, 0.014, big ? 0.14 : compact ? 0.06 : 0.08, DARK, 0, top + 0.007, opticZ));
    const tube = new THREE.Mesh(
      new THREE.CylinderGeometry(
        roughness,
        roughness,
        big ? 0.3 : compact ? 0.1 : 0.15,
        14,
        1,
        true,
      ),
      TUBE,
    );
    tube.rotation.x = Math.PI / 2;
    tube.position.set(0, sightY, opticZ);
    group.add(tube);
    const cap = new THREE.Mesh(new THREE.CircleGeometry(roughness * 1.04, 20), OBJ_LENS);
    cap.rotation.y = Math.PI;
    cap.position.set(0, sightY, opticZ - (big ? 0.15 : compact ? 0.05 : 0.075) + 0.006);
    group.add(cap);
    for (const deltaZ of [-1, 1]) {
      const bell = new THREE.Mesh(
        new THREE.CylinderGeometry(roughness * 1.08, roughness * 1.04, 0.04, 14, 1, true),
        TUBE,
      );
      bell.rotation.x = Math.PI / 2;
      bell.position.set(
        0,
        sightY,
        opticZ + deltaZ * ((big ? 0.15 : compact ? 0.05 : 0.075) - 0.02),
      );
      group.add(bell);
    }
    scopeLensInfo = scopeLens(
      group,
      optic,
      roughness * 0.98,
      opticZ + (big ? 0.15 : compact ? 0.05 : 0.075) - 0.012,
      sightY,
    );
  } else if (optic === 'scope12') {
    const roughness = 0.017;
    const length = 0.36;
    sightY = top + 0.042;
    for (const deltaZ of [-0.07, 0.06]) {
      group.add(
        blk(
          0.026,
          sightY - top - roughness,
          0.024,
          DARK,
          0,
          top + (sightY - top - roughness) / 2,
          opticZ + deltaZ,
        ),
      );
      const ring = new THREE.Mesh(
        new THREE.CylinderGeometry(roughness + 0.004, roughness + 0.004, 0.022, 16, 1, true),
        TUBE,
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.set(0, sightY, opticZ + deltaZ);
      group.add(ring);
    }
    const tube = new THREE.Mesh(
      new THREE.CylinderGeometry(roughness, roughness, length, 16, 1, true),
      TUBE,
    );
    tube.rotation.x = Math.PI / 2;
    tube.position.set(0, sightY, opticZ);
    group.add(tube);
    const bell = new THREE.Mesh(
      new THREE.CylinderGeometry(roughness, 0.03, 0.07, 18, 1, true),
      TUBE,
    );
    bell.rotation.x = Math.PI / 2;
    bell.position.set(0, sightY, opticZ - length / 2 - 0.02);
    group.add(bell);
    const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.031, 0.031, 0.06, 18, 1, true), DARK);
    shade.rotation.x = Math.PI / 2;
    shade.position.set(0, sightY, opticZ - length / 2 - 0.085);
    group.add(shade);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.028, 18), LENS);
    lens.rotation.y = Math.PI;
    lens.position.set(0, sightY, opticZ - length / 2 - 0.056);
    group.add(lens);
    const eye = new THREE.Mesh(
      new THREE.CylinderGeometry(0.022, roughness, 0.06, 16, 1, true),
      TUBE,
    );
    eye.rotation.x = Math.PI / 2;
    eye.position.set(0, sightY, opticZ + length / 2 + 0.02);
    group.add(eye);
    const turret = (positionX, positionY, rotationX, rotationZ) => {
      const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.026, 12), DARK);
      knob.rotation.set(rotationX, 0, rotationZ);
      knob.position.set(positionX, positionY, opticZ - 0.01);
      group.add(knob);
    };
    turret(0, sightY + roughness + 0.012, 0, 0);
    turret(roughness + 0.012, sightY, 0, Math.PI / 2);
    turret(-roughness - 0.01, sightY, 0, Math.PI / 2);
    scopeLensInfo = scopeLens(group, 'scope12', 0.0215, opticZ + length / 2 + 0.04, sightY);
  }

  mount(layout.optics, gun, group);
  return { group, sightY, sightZ: opticZ, lens: scopeLensInfo };
}
