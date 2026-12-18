import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { outfitOf, skinOf, DEFAULT_LOOK } from '../../shared/look.js';
import {
  buildSantaBody,
  buildTreeBody,
  buildSantaHead,
  buildTreeHead,
  makeLightMats,
  blinkLights,
} from './festive.js';
import { POLITICIAN_BODIES, buildPoliticianHead } from './politicians.js';
import { WEAPONS } from '../../shared/weapons.js';
import { BUILDERS } from './guns.js';
import { applySkin } from './skins.js';
import { slash, thrust as stabCurve } from './knifeAnims.js';
import { animateMagParts, resetMagParts, reachOf } from './reloadAnim.js';

const createMaterial = (color, roughness = 0.8, metalness = 0) =>
  new THREE.MeshStandardMaterial({ color: color, roughness: roughness, metalness: metalness });
const DARK = createMaterial(0x0d0f12, 0.15, 0.7);
const HAIR = createMaterial(0x2a1d14, 0.9, 0);
const BOOT = createMaterial(0x18191b, 0.8, 0.1);
const KNIT = createMaterial(0x1b1c1e, 0.97, 0);
const RUBBER = createMaterial(0x2b2d2f, 0.7, 0.05);
const BONE = createMaterial(0xe6e0d0, 0.6, 0);
const GLASS = new THREE.MeshStandardMaterial({ color: 0x1c2a33, roughness: 0.1, metalness: 0.6 });
const NVG_LENS = new THREE.MeshStandardMaterial({
  color: 0x0b1a0d,
  emissive: 0x2aff55,
  emissiveIntensity: 0.55,
  roughness: 0.2,
});

let glintTex = null;
function glintMaterial() {
  if (!glintTex) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 64;
    const context = canvas.getContext('2d');
    const gradient = context.createRadialGradient(32, 32, 0, 32, 32, 32);
    gradient.addColorStop(0, 'rgba(255,255,255,1)');
    gradient.addColorStop(0.2, 'rgba(200,230,255,0.8)');
    gradient.addColorStop(1, 'rgba(160,200,255,0)');
    context.fillStyle = gradient;
    context.fillRect(0, 0, 64, 64);
    context.fillStyle = 'rgba(255,255,255,0.7)';
    context.fillRect(0, 30, 64, 4);
    glintTex = new THREE.CanvasTexture(canvas);
  }
  return new THREE.SpriteMaterial({
    map: glintTex,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    opacity: 0,
  });
}
const GLOVE = createMaterial(0x1d1f22, 0.8, 0);
const EYE_WHITE = createMaterial(0xe9e6de, 0.5, 0);
const MOUTH = createMaterial(0x6e4034, 0.9, 0);

// Blocky digital camouflage: a small grid of light and dark cells that multiplies the outfit colour.
let camoTex = null;
function camoTexture() {
  if (camoTex) {
    return camoTex;
  }
  const cells = 8;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = cells;
  const context = canvas.getContext('2d');
  let state = 4242;
  const random = () => ((state = (state * 16807) % 2147483647) - 1) / 2147483646;
  const tones = [255, 255, 226, 226, 196, 168];
  const grid = [];
  for (let index = 0; index < cells * cells; index++) {
    // Reuse a neighbour's tone half the time so cells clump into patches instead of static.
    const left = index % cells ? grid[index - 1] : null;
    const above = index >= cells ? grid[index - cells] : null;
    const roll = random();
    grid.push(
      roll < 0.3 && left !== null
        ? left
        : roll < 0.55 && above !== null
          ? above
          : tones[Math.floor(random() * tones.length)],
    );
  }
  grid.forEach((tone, index) => {
    context.fillStyle = `rgb(${tone},${tone},${tone})`;
    context.fillRect(index % cells, Math.floor(index / cells), 1, 1);
  });
  camoTex = new THREE.CanvasTexture(canvas);
  camoTex.colorSpace = THREE.SRGBColorSpace;
  camoTex.magFilter = THREE.NearestFilter;
  camoTex.minFilter = THREE.NearestFilter;
  camoTex.generateMipmaps = false;
  return camoTex;
}
const TEAM_HEX = [0xe08a2e, 0x3b82d6];

export function makeLookMats() {
  const suit = createMaterial(0, 0.9);
  suit.map = camoTexture();
  return {
    suit,
    vest: createMaterial(0, 0.75),
    pouch: createMaterial(0),
    gear: createMaterial(0, 0.55, 0.25),
    skin: createMaterial(0, 0.85),
  };
}

export function applyLookColors(metalness, look) {
  const object = outfitOf(look);
  metalness.suit.color.setHex(object.suit);
  metalness.vest.color.setHex(object.vest);
  metalness.pouch.color.setHex(object.pouch);
  metalness.gear.color.setHex(object.gear);
  metalness.skin.color.setHex(skinOf(look).color);
}

// Bevelled blocks cost nine times the triangles of plain ones. Rigs built while this is off
// (lower graphics presets) use plain boxes; the lobby figure is always built with it on.
let fineDetail = true;
export function setCharacterDetail(fine) {
  fineDetail = !!fine;
}
export const characterDetail = () => fineDetail;

// Collapses the static meshes directly under `parent` into one mesh per material. A soldier is
// dozens of little blocks; drawn one by one they were most of the frame's draw calls.
export function mergeStatic(parent, skip = () => false) {
  const buckets = new Map();
  for (const child of [...parent.children]) {
    if (!child.isMesh || child.children.length || child.userData.keep || skip(child)) {
      continue;
    }
    child.updateMatrix();
    const geometry = child.geometry.index ? child.geometry.toNonIndexed() : child.geometry.clone();
    geometry.applyMatrix4(child.matrix);
    for (const name of Object.keys(geometry.attributes)) {
      if (name !== 'position' && name !== 'normal' && name !== 'uv') {
        geometry.deleteAttribute(name);
      }
    }
    const key = `${child.material.uuid}|${child.castShadow}|${child.visible}`;
    if (!buckets.has(key)) {
      buckets.set(key, {
        material: child.material,
        shadow: child.castShadow,
        visible: child.visible,
        list: [],
      });
    }
    buckets.get(key).list.push(geometry);
    parent.remove(child);
    if (child.geometry !== UNIT && child.geometry !== UNIT_PLAIN) {
      child.geometry.dispose();
    }
  }
  for (const bucket of buckets.values()) {
    const mesh = new THREE.Mesh(mergeGeometries(bucket.list), bucket.material);
    mesh.castShadow = bucket.shadow;
    mesh.visible = bucket.visible;
    parent.add(mesh);
    bucket.list.forEach((geometry) => geometry.dispose());
  }
}

function part(width, height, depth, material, positionX, positionY, positionZ) {
  const bevel = Math.min(0.012, Math.min(width, height, depth) * 0.3);
  const mesh = new THREE.Mesh(
    fineDetail
      ? new RoundedBoxGeometry(width, height, depth, 1, bevel)
      : new THREE.BoxGeometry(width, height, depth),
    material,
  );
  mesh.position.set(positionX, positionY, positionZ);
  mesh.castShadow = true;
  return mesh;
}

export function buildHeadgear(look, width, height, depth, metalness) {
  const group = new THREE.Group();
  const front = -depth / 2;
  // Eyes are tagged so the rig can blink them.
  const eyes = (brows = true) => {
    for (const side of [-1, 1]) {
      const white = part(
        width * 0.24,
        height * 0.14,
        0.012,
        EYE_WHITE,
        side * width * 0.22,
        height * 0.6,
        front - 0.003,
      );
      const pupil = part(
        width * 0.12,
        height * 0.14,
        0.014,
        DARK,
        side * width * 0.19,
        height * 0.6,
        front - 0.005,
      );
      white.userData.eye = pupil.userData.eye = true;
      group.add(white, pupil);
      if (brows) {
        group.add(
          part(
            width * 0.26,
            height * 0.045,
            0.016,
            HAIR,
            side * width * 0.22,
            height * 0.71,
            front - 0.005,
          ),
        );
      }
    }
  };
  const nose = () =>
    group.add(
      part(width * 0.15, height * 0.2, 0.03, metalness.skin, 0, height * 0.46, front - 0.01),
    );
  const hair = () => {
    group.add(
      part(width * 1.05, height * 0.16, depth * 1.05, HAIR, 0, height * 0.97, depth * 0.02),
    );
    group.add(part(width * 1.05, height * 0.5, depth * 0.3, HAIR, 0, height * 0.74, depth * 0.4));
    for (const side of [-1, 1]) {
      group.add(
        part(0.014, height * 0.3, depth * 0.5, HAIR, side * width * 0.5, height * 0.8, depth * 0.2),
      );
    }
  };
  const helmet = () => {
    group.add(
      part(
        width * 1.23,
        height * 0.52,
        depth * 1.2,
        metalness.gear,
        0,
        height * 1.08,
        depth * 0.04,
      ),
    );
    group.add(
      part(
        width * 1.32,
        height * 0.12,
        depth * 1.29,
        metalness.gear,
        0,
        height * 0.84,
        depth * 0.04,
      ),
    );
    // Retention band, side rails and chin straps break up the plain dome.
    group.add(part(width * 1.26, height * 0.07, depth * 1.23, DARK, 0, height * 1.0, depth * 0.04));
    for (const side of [-1, 1]) {
      group.add(
        part(0.02, height * 0.12, depth * 0.5, DARK, side * width * 0.63, height * 1.12, 0),
      );
      group.add(
        part(0.012, height * 0.6, 0.03, DARK, side * width * 0.515, height * 0.5, depth * 0.06),
      );
    }
  };
  const fullFace = look.face === 'balaclava' || look.face === 'gasmask';

  switch (look.head) {
    case 'helmet':
      helmet();
      break;
    case 'nvg':
      helmet();
      group.add(
        part(width * 0.3, height * 0.16, 0.03, DARK, 0, height * 1.02, front - depth * 0.12),
      );
      group.add(
        part(width * 0.12, height * 0.1, 0.05, DARK, 0, height * 1.12, front - depth * 0.2),
      );
      for (const side of [-1, 1]) {
        const tube = new THREE.Mesh(
          new THREE.CylinderGeometry(width * 0.12, width * 0.13, depth * 0.55, 12),
          DARK,
        );
        tube.rotation.x = Math.PI / 2 - 0.5;
        tube.position.set(side * width * 0.17, height * 1.18, front - depth * 0.32);
        group.add(tube);
        const lens = new THREE.Mesh(new THREE.CircleGeometry(width * 0.1, 12), NVG_LENS);
        lens.position.set(side * width * 0.17, height * 1.3, front - depth * 0.55);
        lens.rotation.x = 0.5 + Math.PI;
        group.add(lens);
      }
      group.add(
        part(
          width * 0.16,
          height * 0.1,
          depth * 0.1,
          metalness.pouch,
          0,
          height * 1.1,
          depth * 0.62,
        ),
      );
      break;
    case 'cap':
      group.add(
        part(width * 1.08, height * 0.3, depth * 1.06, metalness.gear, 0, height * 0.95, 0),
      );
      group.add(
        part(
          width * 0.92,
          height * 0.05,
          depth * 0.6,
          metalness.gear,
          0,
          height * 0.82,
          front - depth * 0.22,
        ),
      );
      break;
    case 'beanie':
      group.add(part(width * 1.1, height * 0.42, depth * 1.1, metalness.vest, 0, height * 0.93, 0));
      group.add(
        part(width * 1.15, height * 0.13, depth * 1.15, metalness.pouch, 0, height * 0.74, 0),
      );
      break;
    case 'boonie':
      group.add(part(width * 1.1, height * 0.3, depth * 1.1, metalness.gear, 0, height * 1.0, 0));
      group.add(
        part(width * 1.75, height * 0.04, depth * 1.75, metalness.gear, 0, height * 0.86, 0),
      );
      group.add(
        part(width * 1.12, height * 0.06, depth * 1.12, metalness.vest, 0, height * 0.9, 0),
      );
      break;
    case 'headset':
      if (!fullFace) {
        hair();
      }
      group.add(part(width * 0.16, height * 0.08, depth * 0.5, DARK, 0, height * 1.08, 0));
      for (const side of [-1, 1]) {
        group.add(
          part(
            width * 0.14,
            height * 0.3,
            depth * 0.36,
            DARK,
            side * width * 0.58,
            height * 0.6,
            0,
          ),
        );
      }
      group.add(
        part(
          width * 0.04,
          height * 0.04,
          depth * 0.42,
          DARK,
          -width * 0.44,
          height * 0.42,
          front + depth * 0.12,
        ),
      );
      break;
    default:
      if (!fullFace) {
        hair();
      }
  }

  switch (look.face) {
    case 'mask':
      group.add(part(width * 0.95, height * 0.22, 0.03, DARK, 0, height * 0.62, front - 0.012));
      group.add(
        part(width * 0.92, height * 0.34, 0.02, metalness.vest, 0, height * 0.2, front - 0.008),
      );
      break;
    case 'glasses':
      group.add(part(width * 0.9, height * 0.12, 0.02, DARK, 0, height * 0.62, front - 0.01));
      nose();
      break;
    case 'balaclava':
      group.add(part(width * 1.06, height * 0.4, depth * 1.06, KNIT, 0, height * 0.86, 0));
      group.add(part(width * 1.06, height * 0.52, depth * 1.06, KNIT, 0, height * 0.24, 0));
      group.add(
        part(width * 1.06, height * 0.18, depth * 0.86, KNIT, 0, height * 0.58, depth * 0.1),
      );
      eyes(false);
      break;
    case 'skull':
      group.add(part(width * 0.98, height * 0.8, 0.04, BONE, 0, height * 0.45, front - 0.016));
      for (const side of [-1, 1]) {
        group.add(
          part(
            width * 0.24,
            height * 0.17,
            0.02,
            DARK,
            side * width * 0.21,
            height * 0.6,
            front - 0.04,
          ),
        );
      }
      group.add(part(width * 0.1, height * 0.1, 0.02, DARK, 0, height * 0.42, front - 0.04));
      for (let index = -3; index <= 3; index++) {
        group.add(
          part(
            width * 0.035,
            height * 0.12,
            0.02,
            DARK,
            index * width * 0.09,
            height * 0.18,
            front - 0.04,
          ),
        );
      }
      group.add(part(width * 0.7, height * 0.02, 0.02, DARK, 0, height * 0.18, front - 0.042));
      break;
    case 'gasmask': {
      group.add(part(width * 1.0, height * 0.78, 0.05, RUBBER, 0, height * 0.42, front - 0.02));
      group.add(
        part(
          width * 1.05,
          height * 0.62,
          depth * 0.55,
          RUBBER,
          0,
          height * 0.4,
          front + depth * 0.26,
        ),
      );
      for (const side of [-1, 1]) {
        const ring = new THREE.Mesh(
          new THREE.CylinderGeometry(width * 0.15, width * 0.15, 0.03, 16),
          RUBBER,
        );
        ring.rotation.x = Math.PI / 2;
        ring.position.set(side * width * 0.22, height * 0.6, front - 0.05);
        group.add(ring);
        const glass = new THREE.Mesh(new THREE.CircleGeometry(width * 0.115, 16), GLASS);
        glass.position.set(side * width * 0.22, height * 0.6, front - 0.066);
        glass.rotation.y = Math.PI;
        group.add(glass);
      }
      const filter = new THREE.Mesh(
        new THREE.CylinderGeometry(width * 0.17, width * 0.15, depth * 0.38, 16),
        metalness.gear,
      );
      filter.rotation.x = Math.PI / 2;
      filter.position.set(0, height * 0.2, front - depth * 0.22);
      group.add(filter);
      group.add(part(width * 1.08, height * 0.08, depth * 1.08, RUBBER, 0, height * 0.62, 0));
      if (!['helmet', 'nvg', 'cap', 'beanie', 'boonie'].includes(look.head)) {
        group.add(part(width * 1.06, height * 0.3, depth * 1.06, RUBBER, 0, height * 0.9, 0));
      }
      break;
    }
    case 'bandana':
      eyes();
      group.add(
        part(width * 1.04, height * 0.42, depth * 1.04, metalness.pouch, 0, height * 0.24, 0),
      );
      group.add(
        part(width * 0.5, height * 0.14, 0.03, metalness.pouch, 0, height * 0.0, front - 0.01),
      );
      break;
    case 'goggles':
      group.add(part(width * 1.02, height * 0.18, 0.05, DARK, 0, height * 0.62, front - 0.02));
      for (const side of [-1, 1]) {
        group.add(
          part(
            width * 0.36,
            height * 0.12,
            0.02,
            GLASS,
            side * width * 0.22,
            height * 0.62,
            front - 0.048,
          ),
        );
      }
      group.add(part(width * 1.06, height * 0.07, depth * 1.06, DARK, 0, height * 0.62, 0));
      break;
    case 'respirator':
      eyes();
      group.add(part(width * 0.7, height * 0.36, 0.06, RUBBER, 0, height * 0.26, front - 0.025));
      for (const side of [-1, 1]) {
        const mesh = new THREE.Mesh(
          new THREE.CylinderGeometry(width * 0.11, width * 0.11, 0.05, 14),
          metalness.gear,
        );
        mesh.rotation.x = Math.PI / 2;
        mesh.rotation.z = side * 0.5;
        mesh.position.set(side * width * 0.36, height * 0.24, front - 0.03);
        group.add(mesh);
      }
      group.add(part(width * 1.06, height * 0.05, depth * 1.06, RUBBER, 0, height * 0.34, 0));
      break;
    default:
      eyes();
      nose();
      group.add(part(width * 0.34, height * 0.035, 0.01, MOUTH, 0, height * 0.24, front - 0.003));
  }
  for (const side of [-1, 1]) {
    if (!fullFace) {
      group.add(
        part(
          0.03,
          height * 0.26,
          depth * 0.2,
          metalness.skin,
          side * width * 0.52,
          height * 0.5,
          0.01,
        ),
      );
    }
  }
  return group;
}

export function disposeGroup(group) {
  group.traverse((object) => {
    if (object.isMesh && object.geometry !== UNIT && object.geometry !== UNIT_PLAIN) {
      object.geometry.dispose();
    }
  });
}

const UNIT = new RoundedBoxGeometry(1, 1, 1, 1, 0.075);
const UNIT_PLAIN = new THREE.BoxGeometry(1, 1, 1);
const AXIS_Z = new THREE.Vector3(0, 0, 1);
const GRIP = new THREE.Vector3(0, -0.1, 0.03);
const MELEE_GRIP = new THREE.Vector3(0, -0.06, 0.02);
const NADE_GRIP = new THREE.Vector3(0, -0.02, -0.06);
const SUPPORT_Z = { rifle: -0.35, m4: -0.36, smg: -0.25, awp: -0.4, scout: -0.36, shotgun: -0.36 };
const CHEST = new THREE.Vector3(0, 0.46, 0);
const SH_R = new THREE.Vector3(0.27, 0.48, 0);
const SH_L = new THREE.Vector3(-0.27, 0.48, 0);
const LOW = {
  grenade: {
    q: new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.2, 0.3, 0, 'YXZ')),
    grip: new THREE.Vector3(0.12, 0.24, -0.27),
  },
  primary: {
    q: new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.5, 0.95, 0.25, 'YXZ')),
    grip: new THREE.Vector3(0.17, 0.16, -0.24),
  },
  secondary: {
    q: new THREE.Quaternion().setFromEuler(new THREE.Euler(-1.05, 0.25, 0, 'YXZ')),
    grip: new THREE.Vector3(0.06, 0.1, -0.3),
  },
  melee: {
    q: new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, -0.2, 0, 'YXZ')),
    grip: new THREE.Vector3(0.3, 0.1, -0.2),
  },
};
const clamp = (value, minimum, maximum) => Math.min(maximum, Math.max(minimum, value));
const KNEE_MAX_FOLD = -2.4;
const HIP_BACK = -1.1;
const HIP_FORWARD = 1.7;
const lerp = (from, to, amount) => from + (to - from) * amount;

function block(width, height, depth, material, positionX, positionY, positionZ) {
  const mesh = new THREE.Mesh(fineDetail ? UNIT : UNIT_PLAIN, material);
  mesh.scale.set(width, height, depth);
  mesh.position.set(positionX, positionY, positionZ);
  mesh.castShadow = true;
  return mesh;
}

const scratchDirection = new THREE.Vector3();
function stretch(metalness, start, end, thickness) {
  scratchDirection.subVectors(end, start);
  const length = scratchDirection.length() || 1e-4;
  metalness.position.copy(start).addScaledVector(scratchDirection, 0.5);
  metalness.scale.set(thickness, thickness, length + thickness * 0.4);
  metalness.quaternion.setFromUnitVectors(AXIS_Z, scratchDirection.multiplyScalar(1 / length));
}

function soldierBody({ pelvis, torso, head, m, teamMat, tactical }) {
  const { suit, vest, pouch, skin } = m;
  pelvis.add(block(0.42, 0.2, 0.24, suit, 0, -0.03, 0));
  pelvis.add(block(0.44, 0.05, 0.26, BOOT, 0, 0.03, 0));
  pelvis.add(block(0.08, 0.06, 0.03, BOOT, 0, 0.03, -0.13));
  const legs = [-1, 1].map((side) => {
    const thigh = new THREE.Group();
    thigh.position.set(side * 0.12, -0.05, 0);
    thigh.add(block(0.17, 0.47, 0.2, suit, 0, -0.22, 0));
    thigh.add(block(0.18, 0.12, 0.17, pouch, 0, -0.3, -0.03));
    const knee = new THREE.Group();
    knee.position.y = -0.45;
    knee.add(block(0.16, 0.42, 0.19, suit, 0, -0.2, 0));
    knee.add(block(0.19, 0.13, 0.29, BOOT, 0, -0.4, -0.04));
    knee.add(block(0.2, 0.035, 0.3, BOOT, 0, -0.465, -0.04));
    knee.add(block(0.175, 0.1, 0.205, BOOT, 0, -0.3, 0));
    knee.add(block(0.14, 0.13, 0.05, BOOT, 0, -0.03, -0.095));
    if (tactical && fineDetail) {
      knee.add(block(0.11, 0.095, 0.024, suit, 0, -0.03, -0.12));
      for (const height of [-0.09, -0.17]) {
        knee.add(block(0.17, 0.024, 0.2, BOOT, 0, height, 0));
      }
      thigh.add(block(0.18, 0.04, 0.215, pouch, 0, -0.256, 0));
      knee.add(block(0.18, 0.069, 0.094, BOOT, 0, -0.405, -0.16));
    }
    if (side === 1) {
      thigh.add(block(0.05, 0.17, 0.11, BOOT, 0.105, -0.2, 0));
      thigh.add(block(0.19, 0.03, 0.215, BOOT, 0, -0.14, 0));
    }
    thigh.add(knee);
    pelvis.add(thigh);
    return { thigh, knee };
  });

  torso.add(block(0.44, 0.5, 0.24, suit, 0, 0.3, 0));
  torso.add(block(0.5, 0.42, 0.31, vest, 0, 0.3, 0));
  for (const positionX of [-0.14, 0, 0.14]) {
    torso.add(block(0.11, 0.13, 0.06, pouch, positionX, 0.18, -0.17));
  }
  torso.add(block(0.12, 0.08, 0.12, skin, 0, 0.58, 0));
  torso.add(block(0.2, 0.05, 0.2, suit, 0, 0.555, 0));
  for (const side of [-1, 1]) {
    torso.add(block(0.14, 0.13, 0.19, suit, side * 0.27, 0.46, 0));
    torso.add(block(0.07, 0.05, 0.33, vest, side * 0.14, 0.525, 0));
    torso.add(block(0.05, 0.15, 0.17, pouch, side * 0.262, 0.2, 0.01));
  }
  torso.add(block(0.34, 0.24, 0.04, vest, 0, 0.38, -0.165));
  torso.add(block(0.38, 0.32, 0.05, vest, 0, 0.32, 0.165));
  torso.add(block(0.09, 0.15, 0.05, pouch, -0.13, 0.4, 0.2));
  torso.add(block(0.14, 0.035, 0.02, pouch, 0.09, 0.44, -0.19));
  if (tactical && fineDetail) {
    for (const offset of [-0.14, 0, 0.14]) {
      torso.add(block(0.116, 0.044, 0.022, vest, offset, 0.224, -0.201));
      torso.add(block(0.026, 0.068, 0.014, pouch, offset, 0.2, -0.215));
    }
    for (const side of [-1, 1]) {
      const strap = block(0.055, 0.24, 0.022, pouch, side * 0.158, 0.406, -0.19);
      strap.rotation.z = side * 0.16;
      torso.add(strap);
      for (const height of [0.34, 0.365]) {
        torso.add(block(0.069, 0.012, 0.014, vest, side * 0.167, height, -0.205));
      }
    }
    for (const height of [0.21, 0.26, 0.31]) {
      torso.add(block(0.35, 0.023, 0.014, pouch, 0, height, 0.193));
    }
  }
  const pads = [
    block(0.17, 0.11, 0.21, teamMat, 0.29, 0.53, 0),
    block(0.17, 0.11, 0.21, teamMat, -0.29, 0.53, 0),
  ];
  head.add(block(0.22, 0.25, 0.24, skin, 0, 0.13, 0));
  return { legs, pads, armMat: suit, gloveMat: GLOVE, armW: [0.12, 0.1] };
}

const FESTIVE_BODIES = { santa: buildSantaBody, tree: buildTreeBody, ...POLITICIAN_BODIES };

export class CharacterRig {
  constructor(look = DEFAULT_LOOK, { lowReady = false, tactical = false } = {}) {
    this.lowReady = lowReady;
    this.tactical = tactical;
    this.m = makeLookMats();
    this.teamMat = createMaterial(0x888888, 0.7, 0.1);
    this.root = new THREE.Group();
    this.tilt = new THREE.Group();
    this.root.add(this.tilt);
    this.weaponHolder = new THREE.Group();
    this.char = null;
    this.team = -1;
    this.lights = [];

    this.weaponId = null;
    this.mode = 'primary';
    this.lookKey = '';
    this.eyes = [];
    this.land = 0;
    this.wasAir = false;
    this.t = Math.random() * 10;
    this.phase = 0;
    this.cr = 0;
    this.air = 0;
    this.kick = 0;
    this.swingT = 0;
    this.swingDir = 1;
    this.aimT = 0;
    this.aimHold = 0;
    this.scopeT = 0;
    this.relT = 0;
    this.relElapsed = 0;
    this.dead = false;
    this.skinId = 'default';
    this.setLook(look);
  }

  buildBody(char) {
    if (this.pelvis) {
      this.torso.remove(this.weaponHolder);
      this.tilt.remove(this.pelvis);
      disposeGroup(this.pelvis);
    }
    this.char = char;
    this.lights = char === 'tree' ? makeLightMats() : [];
    const pelvis = (this.pelvis = new THREE.Group());
    pelvis.position.y = 0.95;
    const torso = (this.torso = new THREE.Group());
    const head = (this.head = new THREE.Group());
    head.position.y = 0.6;
    const context = {
      pelvis,
      torso,
      head,
      block,
      m: this.m,
      teamMat: this.teamMat,
      tactical: this.tactical,
      lights: this.lights,
    };
    const body = (FESTIVE_BODIES[char] || soldierBody)(context);
    this.legs = body.legs;
    this.pads = body.pads;
    this.pads.forEach((pad) => {
      pad.visible = false;
      pad.userData.keep = true;
      torso.add(pad);
    });
    this.gear = new THREE.Group();
    this.gear.position.y = 0.005;
    head.add(this.gear);
    torso.add(head);

    this.arm = [0, 1, 2, 3].map((index) => {
      const mesh = new THREE.Mesh(fineDetail ? UNIT : UNIT_PLAIN, body.armMat);
      mesh.castShadow = true;
      mesh.userData.keep = true;
      mesh.userData.w = body.armW[index % 2];
      torso.add(mesh);
      return mesh;
    });
    this.gloves = [0, 1].map(() => {
      const glove = block(0.08, 0.08, 0.1, body.gloveMat, 0, 0, 0);
      glove.userData.keep = true;
      torso.add(glove);
      return glove;
    });
    torso.add(this.weaponHolder);
    pelvis.add(torso);
    this.tilt.add(pelvis);
    // Everything that never moves relative to its bone becomes one mesh per material.
    mergeStatic(pelvis);
    mergeStatic(torso);
    mergeStatic(head);
    for (const { thigh, knee } of this.legs) {
      mergeStatic(thigh);
      mergeStatic(knee);
    }
    this.vestOn = undefined;
    this.setTeam(this.team, true);
  }

  buildHead(look) {
    if (this.char === 'santa') {
      return buildSantaHead(0.22, 0.25, 0.24, this.m, part);
    }
    if (this.char === 'tree') {
      return buildTreeHead(0.22, 0.25, 0.24, this.lights, part);
    }
    if (POLITICIAN_BODIES[this.char]) {
      return buildPoliticianHead(this.char, 0.22, 0.25, 0.24, this.m, part);
    }
    return buildHeadgear(look, 0.22, 0.25, 0.24, this.m);
  }

  setLook(look) {
    const key = JSON.stringify(look);
    if (key === this.lookKey) {
      return;
    }
    this.lookKey = key;
    const char = look.char || 'soldier';
    if (char !== this.char) {
      this.buildBody(char);
    }
    applyLookColors(this.m, look);
    disposeGroup(this.gear);
    this.gear.clear();
    const headgear = this.buildHead(look);
    this.gear.add(headgear);
    // Eyes stay separate so they can blink, but as one mesh per colour pivoting at eye height.
    const eyeHeight = headgear.userData.eyeY ?? 0.25 * 0.6;
    const eyeParts = headgear.children.filter((object) => object.userData.eye);
    const lids = new THREE.Group();
    lids.position.y = eyeHeight;
    for (const eye of eyeParts) {
      eye.position.y -= eyeHeight;
      lids.add(eye);
    }
    mergeStatic(lids);
    mergeStatic(headgear);
    headgear.add(lids);
    this.eyes = [lids];
    this.blinkAt = this.t + 1 + Math.random() * 3;
  }

  setTeam(team, force = false) {
    if (team === this.team && !force) {
      return;
    }
    this.team = team;
    const on = team === 0 || team === 1;
    this.pads.forEach((pad) => {
      pad.visible = on;
    });
    if (on) {
      this.teamMat.color.setHex(TEAM_HEX[team]);
    }
  }

  setWeapon(id, build = BUILDERS[id], definition = WEAPONS.find((weapon) => weapon.id === id)) {
    if (!build || id === this.weaponId) {
      return;
    }
    this.weaponId = id;
    disposeGroup(this.weaponHolder);
    this.weaponHolder.clear();
    const built = build(false, this.lowReady && fineDetail, this.tactical);
    const group = built.group;
    this.built = built;
    this.relElapsed = 0;
    this.muzzle = built.muzzle.clone();
    this.supportZ = built.support ?? SUPPORT_Z[id] ?? null;
    this.supportY = built.supportY ?? -0.045;
    this.leftGrip = built.leftGrip || null;
    this.muzzle2 = built.muzzle2 || null;
    this.altSide = false;
    group.traverse((object) => {
      if (object.isMesh) {
        object.castShadow = true;
      }
    });
    if (definition?.grenade) {
      group.scale.setScalar(1.6);
    }
    this.weapon = group;
    this.weaponHolder.add(group);
    applySkin(group, this.skinId);
    this.slot = definition?.tool
      ? 'melee'
      : definition?.slot === 'launcher'
        ? 'primary'
        : definition?.slot || 'primary';
    this.reloadTime = definition?.reloadTime || 2.5;
    this.mode = this.lowReady
      ? 'low'
      : this.slot === 'c4' || id === 'defkit'
        ? 'secondary'
        : this.slot;
    this.swingT = 0;
    this.glint = null;
    if (definition?.scope) {
      this.glint = new THREE.Sprite(glintMaterial());
      this.glint.position.set(0, 0.074, -0.3);
      this.glint.scale.setScalar(0.22);
      group.add(this.glint);
    }
  }

  die(deltaX = 0, deltaZ = 1, strength = 1) {
    if (this.dead) {
      return;
    }
    this.dead = true;
    const distance = Math.hypot(deltaX, deltaZ) || 1;
    this.fallAxis = new THREE.Vector3(deltaZ / distance, 0, -deltaX / distance);
    this.fallA = 0;
    this.fallV = 0.8 + strength * 1.2;
    const roughness = () => Math.random() - 0.5;
    this.limp = {
      thigh: [0.5 + roughness() * 0.8, 0.3 + roughness() * 0.8],
      knee: [-1.1 + roughness() * 0.8, -0.6 + roughness() * 0.8],
      torso: roughness() * 0.6,
      headX: roughness() * 1.2,
      headZ: roughness() * 1.4,
      handR: new THREE.Vector3(
        0.45 + roughness() * 0.3,
        0.2 + roughness() * 0.4,
        roughness() * 0.5,
      ),
      handL: new THREE.Vector3(
        -0.45 + roughness() * 0.3,
        0.2 + roughness() * 0.4,
        roughness() * 0.5,
      ),
    };
    const makeSpring = (positionX) => ({ x: positionX, v: 0 });
    this.spr = {
      thigh: this.legs.map((group) => makeSpring(group.thigh.rotation.x)),
      knee: this.legs.map((group) => makeSpring(group.knee.rotation.x)),
      pelvis: makeSpring(this.pelvis.position.y),
      torso: makeSpring(this.torso.rotation.x),
      headX: makeSpring(this.head.rotation.x),
      headZ: makeSpring(this.head.rotation.z),
      hand: [this.gloves[0].position.clone(), this.gloves[1].position.clone()],
      handV: [new THREE.Vector3(), new THREE.Vector3()],
    };
    this.weaponHolder.visible = false;
  }

  setVest(on) {
    if (this.vestOn === on) {
      return;
    }
    this.vestOn = on;
    for (const color of this.torso.children) {
      if (!color.isMesh) {
        continue;
      }
      if (color.material === this.m.vest || color.material === this.m.pouch) {
        color.visible = on;
      }
    }
  }

  twitch() {
    const springs = this.spr;
    if (!springs) {
      return;
    }
    const roughness = () => (Math.random() - 0.5) * 9;
    springs.thigh.forEach((object) => (object.v += roughness()));
    springs.knee.forEach((object) => (object.v += roughness()));
    springs.torso.v += roughness() * 0.5;
    springs.headX.v += roughness();
    springs.headZ.v += roughness();
  }

  revive() {
    this.dead = false;
    this.tilt.quaternion.identity();
    this.weaponHolder.visible = true;
  }

  updateDead(deltaTime) {
    const LYING = 1.45;
    this.fallV += 7 * Math.sin(this.fallA + 0.2) * deltaTime;
    this.fallA += this.fallV * deltaTime;
    if (this.fallA >= LYING) {
      this.fallA = LYING;
      this.fallV = Math.abs(this.fallV) > 0.6 ? -this.fallV * 0.25 : 0;
    }
    this.tilt.quaternion.setFromAxisAngle(this.fallAxis, this.fallA);

    const spring = (object, target, stiffness = 70, damp = 9) => {
      object.v += (target - object.x) * stiffness * deltaTime;
      object.v *= Math.exp(-damp * deltaTime);
      object.x += object.v * deltaTime;
      return object.x;
    };
    const limp = this.limp;
    const springs = this.spr;
    this.legs.forEach(({ thigh, knee }, index) => {
      thigh.rotation.x = spring(springs.thigh[index], limp.thigh[index]);
      knee.rotation.x = clamp(spring(springs.knee[index], limp.knee[index]), KNEE_MAX_FOLD, 0);
    });
    this.pelvis.position.y = spring(
      springs.pelvis,
      0.95 - 0.3 * Math.min(1, this.fallA / LYING),
      40,
      7,
    );
    this.torso.rotation.x = spring(springs.torso, limp.torso, 40, 6);
    this.head.rotation.x = spring(springs.headX, limp.headX, 50, 5);
    this.head.rotation.z = spring(springs.headZ, limp.headZ, 50, 5);
    this.head.rotation.y = 0;

    const targets = [limp.handR, limp.handL];
    const shoulders = [SH_R, SH_L];
    for (let index = 0; index < 2; index++) {
      const height = springs.hand[index];
      const handVelocity = springs.handV[index];
      handVelocity
        .addScaledVector(targets[index].clone().sub(height), 60 * deltaTime)
        .multiplyScalar(Math.exp(-7 * deltaTime));
      height.addScaledVector(handVelocity, deltaTime);
      const element = shoulders[index]
        .clone()
        .lerp(height, 0.5)
        .add(new THREE.Vector3(index ? -0.08 : 0.08, -0.06, 0.06));
      stretch(this.arm[index * 2], shoulders[index], element, this.arm[index * 2].userData.w);
      stretch(this.arm[index * 2 + 1], element, height, this.arm[index * 2 + 1].userData.w);
      this.gloves[index].position.copy(height);
    }
  }

  setSkin(id = 'default') {
    if (id === this.skinId) {
      return;
    }
    this.skinId = id;
    applySkin(this.weapon, id);
  }

  recoil() {
    this.kick = 1;
    if (this.muzzle2) {
      this.altSide = !this.altSide;
    }
    this.aimHold = 1.2;
    this.aimT = 1;
    this.update(0, this.lastO);
  }

  muzzleWorld() {
    if (!this.weapon || this.mode === 'melee') {
      return null;
    }
    this.weapon.updateWorldMatrix(true, false);
    return this.weapon.localToWorld(
      (this.muzzle2 && this.altSide ? this.muzzle2 : this.muzzle).clone(),
    );
  }

  swing() {
    this.swingT = 1;
    this.swingDir = -this.swingDir;
  }

  stab() {
    this.stabT = 1;
  }

  update(deltaTime, object = {}) {
    this.lastO = object;
    if (this.lights.length) {
      this.lightT = (this.lightT || 0) + deltaTime;
      blinkLights(this.lights, this.lightT);
    }
    if (this.dead) {
      this.updateDead(deltaTime);
      return;
    }
    this.t += deltaTime;
    const rate = (roughness) => Math.min(1, deltaTime * roughness);
    this.cr += ((object.crouch ? 1 : 0) - this.cr) * rate(10);
    this.air += ((object.air ? 1 : 0) - this.air) * rate(8);
    this.kick = Math.max(0, this.kick - deltaTime * 8);
    this.swingT = Math.max(0, this.swingT - deltaTime * 3.5);
    this.aimHold = Math.max(0, this.aimHold - deltaTime);
    this.relT += ((object.reloading ? 1 : 0) - this.relT) * rate(8);
    this.relElapsed = object.reloading ? this.relElapsed + deltaTime : 0;
    const release = this.relT;
    this.aimT +=
      ((!object.reloading && (object.aiming || this.aimHold > 0) ? 1 : 0) - this.aimT) * rate(9);
    this.scopeT +=
      ((!object.reloading && object.aiming && this.mode === 'primary' ? 1 : 0) - this.scopeT) *
      rate(7);
    const aim = this.aimT;
    const scopeAmount = this.scopeT;
    if (this.glint) {
      this.glint.material.opacity =
        scopeAmount > 0.6 ? (scopeAmount - 0.6) * 2.5 * (0.75 + Math.sin(this.t * 7) * 0.25) : 0;
    }
    const crouchAmount = this.cr;
    const air = this.air;
    const speed = object.speed || 0;

    const run = Math.min(1, speed / 6) * (1 - air);
    const still = 1 - Math.min(1, speed / 1.5);
    const amplitude = run * 0.55;
    this.phase += speed * deltaTime * 2.1;
    const stride = Math.sin(this.phase);

    // Landing: the knees soak up the drop for a quarter of a second.
    if (this.wasAir && !object.air) {
      this.land = 1;
    }
    this.wasAir = !!object.air;
    this.land = clamp(this.land - Math.max(0, deltaTime) * 4, 0, 1);
    const dip = Math.sin(this.land * Math.PI) * 0.09 * (1 - crouchAmount);

    this.legs.forEach(({ thigh, knee }, index) => {
      const stepPhase = this.phase + (index ? Math.PI : 0);
      thigh.rotation.x =
        lerp(0, 1.25, crouchAmount) +
        Math.sin(stepPhase) * amplitude * (1 - crouchAmount * 0.5) +
        air * (index ? 0.85 : 0.3) +
        dip * 5;
      // A knee only folds one way: never let any blend of poses push it past straight.
      knee.rotation.x = clamp(
        lerp(0, -2.2, crouchAmount) -
          Math.max(0, -Math.cos(stepPhase)) * amplitude * 1.2 -
          air * (index ? 1.25 : 0.7) -
          dip * 10,
        KNEE_MAX_FOLD,
        0,
      );
      thigh.rotation.x = clamp(thigh.rotation.x, HIP_BACK, HIP_FORWARD);
    });
    const sway = Math.sin(this.t * 0.6) * still;
    this.pelvis.position.y =
      lerp(0.95, 0.45, crouchAmount) - Math.abs(stride) * 0.06 * amplitude - dip;
    this.pelvis.position.x = sway * 0.012;
    // Hips swing with the stride and the shoulders counter-rotate, which is what makes a run read
    // as a run instead of a glide.
    this.pelvis.rotation.y = stride * 0.14 * amplitude;
    this.pelvis.rotation.z = sway * 0.014 + Math.cos(this.phase) * 0.035 * amplitude;
    const steady = 1 - this.aimT * 0.75;
    this.torso.rotation.y = -stride * 0.26 * amplitude * steady;
    this.torso.rotation.z = -this.pelvis.rotation.z * 0.8;
    this.torso.position.y = Math.sin(this.t * 1.6) * 0.004 * still;

    if (this.t >= this.blinkAt) {
      this.blinkAt = this.t + 2 + Math.random() * 4;
      this.blinkT = 0.11;
    }
    this.blinkT = Math.max(0, (this.blinkT || 0) - deltaTime);
    for (const eye of this.eyes) {
      eye.scale.y = this.blinkT > 0 ? 0.12 : 1;
    }

    if (object.typing) {
      this.kick = 0.25 + Math.sin(this.t * 15) * 0.25;
    }
    const pitch = clamp(object.typing ? -1.1 : object.pitch || 0, -1.3, 1.3);
    const breathe = Math.sin(this.t * 1.6);
    this.torso.rotation.x =
      pitch * 0.25 -
      crouchAmount * 0.3 +
      breathe * 0.01 * (1 - scopeAmount) -
      scopeAmount * 0.12 -
      run * 0.1 * (1 - this.aimT) +
      this.kick * 0.025;
    const pitchDelta = pitch - this.torso.rotation.x;
    this.head.rotation.x = clamp(pitchDelta * 0.8, -0.8, 0.8);
    // The head stays on target while the shoulders twist, and drifts a little when idle.
    this.head.rotation.y =
      (object.headYaw || 0) -
      this.torso.rotation.y -
      this.pelvis.rotation.y +
      Math.sin(this.t * 0.37) * 0.07 * still * (1 - this.aimT);
    const cheek = this.mode === 'primary' ? aim : 0;
    this.head.rotation.x -= cheek * 0.12 + scopeAmount * 0.1;
    this.head.rotation.z = cheek * 0.15 + scopeAmount * 0.2;
    if (this.tactical) {
      this.head.rotation.z += 0.014 * breathe * still * (1 - aim) - this.kick * 0.032;
    }
    if (!this.weapon) {
      return;
    }

    const parts = this.built;
    let reloadMag = null;
    let reloadProgress = -1;
    if (parts?.mags?.length) {
      if (object.reloading && this.mode !== 'melee') {
        reloadProgress = Math.min(1, this.relElapsed / this.reloadTime);
        reloadMag = animateMagParts(parts, reloadProgress);
        for (const slide of parts.slides ?? []) {
          slide.position.z = reloadMag.rack * 0.03;
        }
        this.partsMoved = true;
      } else if (this.partsMoved) {
        resetMagParts(parts);
        for (const slide of parts.slides ?? []) {
          slide.position.z = 0;
        }
        this.partsMoved = false;
      }
    }

    const width = this.weapon;
    const quaternion = new THREE.Quaternion();
    let gripLocal = GRIP;
    if (this.mode === 'low') {
      const pose = LOW[this.slot] || LOW.primary;
      gripLocal = this.slot === 'melee' ? MELEE_GRIP : this.slot === 'grenade' ? NADE_GRIP : GRIP;
      quaternion.copy(pose.q);
      width.quaternion.copy(quaternion);
      width.position.copy(pose.grip).sub(gripLocal.clone().applyQuaternion(quaternion));
      width.position.y += breathe * 0.006;
    } else if (this.mode === 'grenade') {
      const swing = this.swingT > 0 ? 1 - this.swingT : 0;
      const ready = new THREE.Vector3(0.14, 0.4 + pitchDelta * 0.12, -0.3);
      const back = new THREE.Vector3(0.27, 0.76, 0.12);
      const forward = new THREE.Vector3(0.1, 0.5 + pitchDelta * 0.15, -0.6);
      const hand =
        swing === 0
          ? ready
          : swing < 0.35
            ? ready.clone().lerp(back, swing / 0.35)
            : back.clone().lerp(forward, (swing - 0.35) / 0.65);
      hand.y += breathe * 0.004;
      width.quaternion.setFromEuler(new THREE.Euler(-0.3 - swing * 1.4, 0.2, 0, 'YXZ'));
      gripLocal = NADE_GRIP;
      width.position.copy(hand).sub(NADE_GRIP.clone().applyQuaternion(width.quaternion));
    } else if (this.mode === 'melee') {
      const swing = this.swingT > 0 ? 1 - this.swingT : 0;
      const sweep = slash(swing);
      const yaw = 0.15 - this.swingDir * sweep * 0.93;
      this.stabT = Math.max(0, (this.stabT || 0) - deltaTime * 2.3);
      const thrust = this.stabT > 0 ? stabCurve(1 - this.stabT) : 0;
      quaternion.setFromEuler(
        new THREE.Euler(pitchDelta - sweep * 0.4, yaw * (1 - thrust), 0, 'YXZ'),
      );
      const hand = new THREE.Vector3(
        0.18 - 0.1 * thrust,
        -0.12 + 0.1 * thrust,
        -0.38 - 0.32 * thrust,
      )
        .applyQuaternion(quaternion)
        .add(CHEST);
      width.quaternion
        .copy(quaternion)
        .multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0.9 - sweep * 0.7, 0, 0)));
      gripLocal = MELEE_GRIP;
      width.position.copy(hand).sub(MELEE_GRIP.clone().applyQuaternion(width.quaternion));
    } else {
      const down = (1 - aim) * 0.45 + release * 0.5;
      quaternion.setFromEuler(
        new THREE.Euler(
          pitchDelta * (1 - release * 0.7) - down + this.kick * 0.12,
          (1 - aim) * 0.25 + release * 0.35,
          release * 0.7,
          'YXZ',
        ),
      );
      const sec = this.mode === 'secondary';
      const off = sec
        ? new THREE.Vector3(
            lerp(0.06, 0.04, aim),
            lerp(-0.06, 0.1, aim),
            lerp(-0.38, -0.48, aim) + this.kick * 0.05,
          )
        : new THREE.Vector3(
            lerp(0.15, 0.12, aim) - scopeAmount * 0.03,
            lerp(-0.02, 0.12, aim) + scopeAmount * 0.05,
            -0.27 + scopeAmount * 0.06 + this.kick * 0.06,
          );
      off.lerp(
        sec ? new THREE.Vector3(0.05, -0.08, -0.3) : new THREE.Vector3(0.08, -0.06, -0.22),
        release,
      );
      width.quaternion.copy(quaternion);
      width.position.copy(off.applyQuaternion(quaternion)).add(CHEST);
    }

    if (this.leftGrip) {
      width.position.add(new THREE.Vector3(0.12, 0, 0).applyQuaternion(width.quaternion));
    }
    // The weapon rides the stride: it dips on each footfall unless the shooter is aiming.
    width.position.y -= Math.abs(stride) * 0.016 * amplitude * steady;
    width.position.x += stride * 0.01 * amplitude * steady;

    const handR = gripLocal.clone().applyQuaternion(width.quaternion).add(width.position);
    let handL;
    const holdsLongGun =
      this.mode === 'primary' || (this.mode === 'low' && this.slot === 'primary')
        ? this.supportZ
        : null;
    if (this.mode === 'low' && (this.slot === 'melee' || this.slot === 'grenade')) {
      handL = new THREE.Vector3(-0.27, 0.04 + breathe * 0.006, -0.04);
    } else if (this.mode === 'grenade') {
      handL =
        this.swingT > 0
          ? new THREE.Vector3(-0.2, 0.44, -0.42)
          : new THREE.Vector3(-0.02, 0.43 + pitchDelta * 0.12, -0.31);
    } else if (this.mode === 'melee') {
      handL = new THREE.Vector3(
        -0.26,
        0.14 + Math.abs(Math.sin(this.phase)) * 0.03 * amplitude,
        -0.1,
      );
    } else if (this.leftGrip) {
      handL = this.leftGrip.clone().applyQuaternion(width.quaternion).add(width.position);
    } else if ((holdsLongGun ?? null) !== null) {
      handL = new THREE.Vector3(-0.01, this.supportY, holdsLongGun);
      if (parts?.supportOffset) handL.add(parts.supportOffset);
      handL.applyQuaternion(width.quaternion).add(width.position);
    } else {
      handL = new THREE.Vector3(-0.045, -0.1, 0.05)
        .applyQuaternion(width.quaternion)
        .add(width.position);
    }
    if (reloadMag?.direction && release > 0.01) {
      const spot = parts.handTo
        ? new THREE.Vector3(-0.01, this.supportY, parts.support).add(parts.handTo)
        : parts.mags[0].userData.bottom.clone().add(new THREE.Vector3(0, -0.02, 0));
      spot.x += reloadMag.lateral;
      const magnitude = spot
        .addScaledVector(reloadMag.direction, reloadMag.out)
        .applyQuaternion(width.quaternion)
        .add(width.position);
      handL.lerp(magnitude, release * reachOf(reloadProgress));
    } else if (release > 0.01 && this.mode !== 'melee') {
      const magnitude = new THREE.Vector3(
        -0.02,
        -0.16 + Math.sin(this.t * 9) * 0.03 * release,
        this.mode === 'secondary' ? 0.0 : -0.15,
      )
        .applyQuaternion(width.quaternion)
        .add(width.position);
      handL.lerp(magnitude, release);
    }
    const elR = SH_R.clone()
      .lerp(handR, 0.5)
      .add(new THREE.Vector3(0.1, -0.1, 0.08));
    const elL = SH_L.clone()
      .lerp(handL, 0.5)
      .add(new THREE.Vector3(-0.1, -0.1, 0.05));
    const [firstUpperArm, firstForearm, secondUpperArm, secondForearm] = this.arm;
    stretch(firstUpperArm, SH_R, elR, firstUpperArm.userData.w);
    stretch(firstForearm, elR, handR, firstForearm.userData.w);
    stretch(secondUpperArm, SH_L, elL, secondUpperArm.userData.w);
    stretch(secondForearm, elL, handL, secondForearm.userData.w);
    this.gloves[0].position.copy(handR);
    this.gloves[1].position.copy(handL);
  }

  setWeaponVisible(visible) {
    this.weaponHolder.visible = visible && !this.dead;
  }

  dispose() {
    disposeGroup(this.root);
    Object.values(this.m).forEach((metalness) => metalness.dispose());
    this.lights.forEach((light) => light.dispose());
    this.teamMat.dispose();
  }
}
