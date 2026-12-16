import * as THREE from 'three';
import { SEA } from '../../shared/island.js';

// Carry water past the playable square. UV.x encodes shallows for the coastal foam.
export function seaGeometry(half, heightAt) {
  const geometry = new THREE.PlaneGeometry(half * 3, half * 3, 384, 384);
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(0, SEA, 0);
  const { position, uv } = geometry.attributes;
  for (let index = 0; index < position.count; index++) {
    const east = position.getX(index);
    const north = position.getZ(index);
    const depth = SEA - heightAt(east, north);
    uv.setXY(index, 0.5 + 0.42 * Math.max(0, Math.min(1, 1 - depth / 9)), (east + north) / 24);
  }
  return geometry;
}

export function drawRunway(context, width, height) {
  context.fillStyle = '#515758';
  context.fillRect(0, 0, width, height);
  context.fillStyle = '#ece7ce';
  for (const fraction of [0.055, 0.93])
    context.fillRect(0, height * fraction, width, height * 0.015);
  for (let index = 0; index < 20; index++) {
    context.fillRect(width * (0.1 + index * 0.04), height * 0.485, width * 0.02, height * 0.03);
  }
  for (const side of [0, 1]) {
    context.save();
    if (side) {
      context.translate(width, height);
      context.rotate(Math.PI);
    }
    for (let index = 0; index < 10; index++) {
      context.fillRect(
        width * 0.012,
        height * (0.12 + index * 0.08),
        width * 0.029,
        height * 0.043,
      );
    }
    context.translate(width * 0.066, height / 2);
    context.rotate(Math.PI / 2);
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.font = 'bold ' + height * 0.31 + 'px sans-serif';
    context.fillText(side ? '27' : '09', 0, 0);
    context.restore();
  }
}

export function airstrip(group) {
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = 144;
  const context = canvas.getContext('2d');
  drawRunway(context, canvas.width, canvas.height);
  for (let index = 0; index < 2400; index++) {
    context.fillStyle = 'rgba(28,26,23,0.09)';
    context.fillRect(
      Math.random() * canvas.width,
      Math.random() * canvas.height,
      Math.random() * 22,
      1,
    );
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(818, 56),
    new THREE.MeshStandardMaterial({
      map: texture,
      roughness: 0.92,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(-1030, SEA + 16.055, -622);
  mesh.receiveShadow = true;
  group.add(mesh);
}
