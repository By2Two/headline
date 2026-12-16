import * as THREE from 'three';
import { VEHICLES, SEATS } from '../../../shared/warfare/config.js';
import { placeStructureModel, setStructModelMaterials, structureModel } from './structModels.js';
import { createVehicleModel } from '../vehicleModels.js';
export { animateVehicle, wreckVehicle } from '../vehicleModels.js';

export function buildVehicle(type, team) {
  return createVehicleModel(type, team, VEHICLES[type], SEATS[type]);
}

export function setStructMaterials(metalness) {
  setStructModelMaterials(metalness);
}

export function buildStructure(type, positionX, positionY, positionZ, rotation, team) {
  const group = placeStructureModel(
    structureModel(type),
    positionX,
    positionY,
    positionZ,
    rotation,
  );
  group.userData.team = team;
  return group;
}

const GHOST_OK = new THREE.MeshBasicMaterial({
  color: 0x6fdc7a,
  transparent: true,
  opacity: 0.38,
  depthWrite: false,
});
const GHOST_BAD = new THREE.MeshBasicMaterial({
  color: 0xe0563f,
  transparent: true,
  opacity: 0.38,
  depthWrite: false,
});
export function buildGhost(type, rotation = 0) {
  const group = structureModel(type);
  const meshes = [];
  group.traverse((object) => {
    if (object.isMesh) {
      object.material = GHOST_OK;
      object.castShadow = false;
      object.receiveShadow = false;
      meshes.push(object);
    }
  });
  group.rotation.y = rotation * (Math.PI / 2);
  group.userData.meshes = meshes;
  return group;
}
export function setGhostOk(group, ok) {
  for (const mesh of group.userData.meshes) {
    mesh.material = ok ? GHOST_OK : GHOST_BAD;
  }
}
