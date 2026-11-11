import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

// Metals only look like metal when they have something to reflect. A small studio environment
// (soft boxes + dark room) gives chrome, steel and gunmetal highlights and reflections.
// Applied per scene (weapons, previews), never to the world, so the map lighting is unchanged.
const cache = new WeakMap();

export function applyMetalEnv(scene, renderer, intensity = 1) {
  if (scene.userData.metalEnv) {
    return;
  }
  let texture = cache.get(renderer);
  if (!texture) {
    const pmrem = new THREE.PMREMGenerator(renderer);
    texture = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
    cache.set(renderer, texture);
  }
  scene.environment = texture;
  scene.environmentIntensity = intensity;
  scene.userData.metalEnv = true;
}
