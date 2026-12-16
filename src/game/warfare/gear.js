import * as THREE from 'three';
import { decodeGear } from '../../../shared/warfare/config.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { applyLookColors, mergeStatic } from '../character.js';
import { addClassKit, removeClassKit } from '../classKit.js';

const createMaterial = (color, roughness = 0.85, metalness = 0) =>
  new THREE.MeshStandardMaterial({ color: color, roughness: roughness, metalness: metalness });
const STRAP = createMaterial(0x1d1f1c);
const PLATE_EDGE = createMaterial(0x232622, 0.7);
export { attachOptic, SCOPE_VIEW, setScopeTexture } from '../weaponOptics.js';

function blk(width, height, depth, material, positionX, positionY, positionZ) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material);
  mesh.position.set(positionX, positionY, positionZ);
  mesh.castShadow = true;
  return mesh;
}

const HEAD_OF = { none: 'cap', light: 'helmet', heavy: 'nvg' };

const GHILLIE_HEX = [0x4a5a2c, 0x5c6b34, 0x6b6a3a, 0x3d4a24, 0x7a7244, 0x4a3f26];
const GHILLIE_MAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });

export function applyMilGear(rig, code, baseLook) {
  const key = `${code}|${JSON.stringify(baseLook)}`;
  if (rig.milGearKey === key) {
    return;
  }
  rig.milGearKey = key;
  const gear = decodeGear(code);
  rig.setLook({ ...baseLook, head: HEAD_OF[gear.helmet] || 'cap', outfit: gear.uniform });
  if (rig.milGear) {
    rig.torso.remove(rig.milGear);
    rig.milGear.traverse((object) => object.geometry?.dispose());
  }
  const group = new THREE.Group();
  rig.milGear = group;
  rig.torso.add(group);
  const metalness = rig.m;
  for (const color of rig.torso.children) {
    if (!color.isMesh) {
      continue;
    }
    if (color.material === metalness.vest) {
      color.visible = gear.vest !== 'none';
    }
    if (color.material === metalness.pouch) {
      color.visible = gear.vest !== 'none';
    }
  }
  if (gear.vest === 'light') {
    group.add(blk(0.46, 0.06, 0.29, STRAP, 0, 0.5, 0));
  }
  if (gear.vest === 'heavy') {
    group.add(blk(0.42, 0.4, 0.06, metalness.vest, 0, 0.32, -0.17));
    group.add(blk(0.42, 0.4, 0.06, metalness.vest, 0, 0.32, 0.17));
    group.add(blk(0.44, 0.02, 0.07, PLATE_EDGE, 0, 0.53, -0.17));
    for (const positionX of [-0.13, 0, 0.13]) {
      group.add(blk(0.1, 0.16, 0.07, metalness.pouch, positionX, 0.2, -0.22));
    }
    group.add(blk(0.14, 0.1, 0.05, metalness.pouch, -0.12, 0.42, -0.21));
    for (const side of [-1, 1]) {
      group.add(blk(0.07, 0.3, 0.32, metalness.vest, side * 0.25, 0.3, 0));
      group.add(blk(0.09, 0.05, 0.36, STRAP, side * 0.15, 0.53, 0));
    }
    group.add(blk(0.3, 0.08, 0.3, metalness.vest, 0, 0.58, 0.02));
  }
  for (const tuft of rig.milGhillie || []) {
    tuft.parent?.remove(tuft);
    tuft.geometry?.dispose();
  }
  rig.milGhillie = [];
  const lookNow = { ...baseLook, head: HEAD_OF[gear.helmet] || 'cap', outfit: gear.uniform };
  applyLookColors(rig.m, lookNow);
  if (gear.ghillie) {
    rig.m.suit.color.setHex(0x3a4422);
    let seed = 7;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const cover = (
      parent,
      currentColor,
      size,
      strips,
      { front = true, len: length = 0.2 } = {},
    ) => {
      const geometries = [];
      const paint = (geometry, color) => {
        const vertexCount = geometry.attributes.position.count;
        const arr = new Float32Array(vertexCount * 3);
        for (let index = 0; index < vertexCount; index++) {
          arr[index * 3] = color.r;
          arr[index * 3 + 1] = color.g;
          arr[index * 3 + 2] = color.b;
        }
        geometry.setAttribute('color', new THREE.BufferAttribute(arr, 3));
        return geometry;
      };
      const shell = new THREE.BoxGeometry(size[0], size[1], size[2]);
      shell.translate(currentColor[0], currentColor[1], currentColor[2]);
      geometries.push(paint(shell, new THREE.Color(0x2e3818)));
      const [halfX, halfY, halfZ] = [size[0] / 2, size[1] / 2, size[2] / 2];
      const vector = new THREE.Vector3(0, 1, 0);
      for (let index = 0; index < strips; index++) {
        const areas = [halfY * halfZ, halfY * halfZ, halfX * halfZ, halfX * halfY, halfX * halfY];
        const normals = [
          [1, 0, 0],
          [-1, 0, 0],
          [0, 1, 0],
          [0, 0, 1],
          [0, 0, -1],
        ];
        let roughness = random() * areas.reduce((accumulator, area) => accumulator + area, 0);
        let faceIndex = 0;
        while (faceIndex < 4 && roughness > areas[faceIndex]) {
          roughness -= areas[faceIndex++];
        }
        if (!front && faceIndex === 4) {
          faceIndex = 3;
        }
        const normal = normals[faceIndex];
        const currentVector = new THREE.Vector3(
          normal[0] ? normal[0] * halfX : (random() * 2 - 1) * halfX,
          normal[1] ? normal[1] * halfY : (random() * 2 - 1) * halfY,
          normal[2] ? normal[2] * halfZ : (random() * 2 - 1) * halfZ,
        );
        const out = new THREE.Vector3(normal[0], 0, normal[2]);
        if (normal[1]) {
          out.set(random() - 0.5, 0, random() - 0.5).normalize();
        }
        const tilt = 0.15 + random() * 0.55;
        const direction = new THREE.Vector3(0, -Math.cos(tilt), 0).addScaledVector(
          out,
          Math.sin(tilt),
        );
        const leafLength = length * (0.5 + random() * 0.9);
        const width = 0.03 + random() * 0.035;
        const strip = new THREE.BoxGeometry(width, leafLength, 0.012);
        const matrix = new THREE.Matrix4()
          .makeRotationAxis(direction, random() * Math.PI)
          .multiply(
            new THREE.Matrix4().makeRotationFromQuaternion(
              new THREE.Quaternion().setFromUnitVectors(vector, direction),
            ),
          );
        matrix.setPosition(
          currentColor[0] + currentVector.x + direction.x * leafLength * 0.5,
          currentColor[1] + currentVector.y + direction.y * leafLength * 0.5,
          currentColor[2] + currentVector.z + direction.z * leafLength * 0.5,
        );
        strip.applyMatrix4(matrix);
        const color = new THREE.Color(GHILLIE_HEX[Math.floor(random() * GHILLIE_HEX.length)]);
        color.multiplyScalar(0.75 + random() * 0.5);
        geometries.push(paint(strip, color));
      }
      const mesh = new THREE.Mesh(mergeGeometries(geometries), GHILLIE_MAT);
      geometries.forEach((geometry) => geometry.dispose());
      mesh.castShadow = true;
      parent.add(mesh);
      rig.milGhillie.push(mesh);
    };
    cover(rig.torso, [0, 0.3, 0], [0.54, 0.5, 0.34], 230, { len: 0.24 });
    cover(rig.head, [0, 0.17, 0], [0.26, 0.17, 0.27], 70, { front: false, len: 0.14 });
    for (const { thigh, knee } of rig.legs) {
      cover(thigh, [0, -0.22, 0], [0.21, 0.46, 0.24], 80, { len: 0.2 });
      cover(knee, [0, -0.18, 0], [0.2, 0.36, 0.23], 65, { len: 0.18 });
    }
  }
  removeClassKit(rig.milClassKit);
  rig.milClassKit = addClassKit(rig, gear, group);
  if (gear.pack !== 'none') {
    const big = gear.pack === 'large';
    group.add(
      blk(
        big ? 0.4 : 0.34,
        big ? 0.55 : 0.38,
        big ? 0.24 : 0.16,
        metalness.pouch,
        0,
        big ? 0.3 : 0.35,
        big ? 0.3 : 0.24,
      ),
    );
    group.add(
      blk(big ? 0.36 : 0.3, 0.1, 0.05, metalness.vest, 0, big ? 0.18 : 0.27, big ? 0.43 : 0.33),
    );
    if (big) {
      const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.44, 10), metalness.gear);
      roll.rotation.z = Math.PI / 2;
      roll.position.set(0, 0.62, 0.3);
      group.add(roll);
    }
    for (const side of [-1, 1]) {
      group.add(
        blk(0.05, 0.4, 0.03, STRAP, side * 0.13, 0.33, -0.15 + (gear.vest === 'heavy' ? -0.06 : 0)),
      );
    }
  }
  mergeStatic(group);
}
