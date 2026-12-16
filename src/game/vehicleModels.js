import * as THREE from 'three';
import { buildHelicopter, animateHelicopter } from './helicopterModel.js';
import { buildGroundVehicle } from './vehicleDetail.js';
import { Parts, graphite, rubber, steel } from './vehicleParts.js';

const link = new Parts();
link.box(graphite, [0, 0, 0], [0.552, 0.074, 0.193]);
link.box(rubber, [0, -0.046, 0], [0.439, 0.027, 0.153]);
link.rod(steel, [-0.284, 0, 0.086], [0.284, 0, 0.086], 0.028, 0.028, 6);
const pad = link.mesh();
const matrix = new THREE.Matrix4();

function createTrack(model, side) {
  const straight = model.def.len - 0.974;
  const radius = 0.435;
  const loop = 2 * (straight + Math.PI * radius);
  const count = Math.round(loop / 0.204);
  const mesh = new THREE.InstancedMesh(pad.geometry, pad.material, count);
  mesh.position.x = side * (model.def.wid / 2 - 0.295);
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  model.group.add(mesh);
  const track = { mesh, straight, radius, loop, phase: 0 };
  advanceTrack(track, 0);
  return track;
}

// The bottom run travels rearwards. Each side advances independently on a pivot.
function advanceTrack(track, travel) {
  const { mesh, straight, radius, loop } = track;
  const pitch = loop / mesh.count;
  track.phase = THREE.MathUtils.euclideanModulo(track.phase + travel, pitch);
  for (let i = 0; i < mesh.count; i++) {
    const distance = i * pitch + track.phase;
    const top = distance >= loop / 2;
    const run = top ? distance - loop / 2 : distance;
    const sign = top ? -1 : 1;
    const arc = Math.max(0, run - straight) / radius;
    const z = sign * (Math.min(run, straight) - straight / 2 + radius * Math.sin(arc));
    const y = 0.495 - sign * radius * Math.cos(arc);
    matrix.makeRotationX(-arc - (top ? Math.PI : 0)).setPosition(0, y, z);
    mesh.setMatrixAt(i, matrix);
  }
  mesh.instanceMatrix.needsUpdate = true;
}

export function createVehicleModel(type, team, def, seats) {
  if (def.kind === 'heli') {
    return buildHelicopter(
      { group: new THREE.Group(), wheels: [], doors: [], type, def },
      team,
      seats,
    );
  }
  const model = buildGroundVehicle(type, team, def, seats);
  if (def.tracks) {
    model.tracks = [createTrack(model, -1), createTrack(model, 1)];
    model.group.addEventListener('removed', () => {
      for (const { mesh } of model.tracks) mesh.dispose();
    });
  }
  return model;
}
const scratchWorldPosition = new THREE.Vector3();
const TRAVEL = {
  jeep: 0.24,
  mjeep: 0.24,
  truck: 0.28,
  transport: 0.28,
  apc: 0.22,
  ifv: 0.12,
  tank: 0.1,
};
function suspension(vehicleModel, state, deltaTime, ground) {
  const travel = TRAVEL[vehicleModel.type] ?? 0.2;
  const group = vehicleModel.group;
  group.updateMatrix();
  const elements = group.matrix.elements;
  const upY = Math.max(0.3, elements[5]);
  const blend = Math.min(1, deltaTime * 18);
  for (const wheel of vehicleModel.wheels) {
    if (vehicleModel.tracks && wheel.y > 0.5) continue;
    let travelled = 0;
    if (state.alive && !state.flipped) {
      scratchWorldPosition.set(wheel.pivot.position.x, wheel.y, wheel.z).applyMatrix4(group.matrix);
      const groundY = ground(
        scratchWorldPosition.x,
        scratchWorldPosition.z,
        scratchWorldPosition.y + 0.5,
      );
      travelled = Math.max(
        -travel,
        Math.min(travel, (groundY + wheel.y - scratchWorldPosition.y) / upY),
      );
    }
    wheel.off += (travelled - wheel.off) * blend;
    wheel.pivot.position.y = wheel.y + wheel.off;
  }
}

export function animateVehicle(vehicleModel, state, deltaTime, ground) {
  const definition = vehicleModel.def;
  if (vehicleModel.wheels.length) {
    const distance = (state.v || 0) * deltaTime;
    const yaw = state.yaw ?? 0;
    const delta = yaw - (vehicleModel.lastYaw ?? yaw);
    const turn = definition.tracks ? Math.atan2(Math.sin(delta), Math.cos(delta)) : 0;
    vehicleModel.lastYaw = yaw;
    for (const wheel of vehicleModel.wheels) {
      const travel = distance + turn * wheel.pivot.position.x;
      wheel.spin.rotation.x = (wheel.spin.rotation.x - travel / wheel.r) % (Math.PI * 2);
      wheel.pivot.rotation.y = -wheel.turn * (state.steer || 0);
    }
    if (
      vehicleModel.tracks &&
      (distance || turn) &&
      vehicleModel.group.userData.lodNear !== false
    ) {
      for (const track of vehicleModel.tracks)
        advanceTrack(track, distance + turn * track.mesh.position.x);
    }
    if (ground && vehicleModel.group.userData.lodNear !== false) {
      suspension(vehicleModel, state, deltaTime, ground);
    }
  }
  if (vehicleModel.steerWheel) {
    vehicleModel.steerWheel.rotation.z = -(state.steer || 0) * 3;
  }
  if (vehicleModel.turret) {
    vehicleModel.turret.rotation.y = state.tyaw || 0;
    vehicleModel.gunPivot.rotation.x = state.tp || 0;
  }
  for (const door of vehicleModel.doors || []) {
    const open = ((state.doors || 0) >> door.seat) & 1;
    door.a += ((open ? 1.15 : 0) - door.a) * Math.min(1, deltaTime * 8);
    door.g.rotation.y = door.sx * door.a;
  }
  if (vehicleModel.rotor && !vehicleModel.wrecked) {
    animateHelicopter(vehicleModel, state, deltaTime);
  }
  if (vehicleModel.cargo) {
    const count = Math.ceil(
      ((state.cargo || 0) / (definition.cargo || 1)) * vehicleModel.cargo.children.length,
    );
    vehicleModel.cargo.children.forEach((crate, index) => {
      crate.visible = index < count;
    });
  }
}

const WRECK = new THREE.MeshStandardMaterial({
  color: 0x1c1a18,
  roughness: 1,
  side: THREE.DoubleSide,
});
export function wreckVehicle(vehicleModel) {
  vehicleModel.group.traverse((object) => {
    if (object.isMesh) {
      object.material = WRECK;
    }
  });
  vehicleModel.wrecked = true;
  if (vehicleModel.rotor) {
    vehicleModel.rotor.rotation.z = 0.3;
    for (const blade of vehicleModel.rotor.children) {
      blade.visible = true;
    }
    if (vehicleModel.disc) {
      vehicleModel.disc.visible = false;
    }
  }
}
