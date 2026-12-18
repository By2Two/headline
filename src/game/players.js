import * as THREE from 'three';
import { playerHitboxes } from '../../shared/raycast.js';
import { MOVE } from '../../shared/constants.js';
import { WEAPONS } from '../../shared/weapons.js';
import { decodeLook } from '../../shared/look.js';
import { SKINS } from '../../shared/skins.js';
import { CharacterRig } from './character.js';

const unit = new THREE.BoxGeometry(1, 1, 1);
const HITBOX_MAT = new THREE.MeshBasicMaterial({
  color: 0xff3b3b,
  wireframe: true,
  depthTest: false,
  transparent: true,
  opacity: 0.8,
});

const MEAT = new THREE.MeshStandardMaterial({ color: 0x7a0c10, roughness: 0.55 });
const MEAT_DARK = new THREE.MeshStandardMaterial({ color: 0x3f0507, roughness: 0.6 });
const BONE = new THREE.MeshStandardMaterial({ color: 0xe2dccb, roughness: 0.6 });
const NEAR_BLAST_M = 3.6;

export class RemotePlayer {
  constructor(scene, id) {
    this.id = id;
    this.scene = scene;
    this.root = new THREE.Group();
    this.rig = new CharacterRig(undefined, { tactical: true });
    this.rig.root.scale.setScalar(0.96);
    this.root.add(this.rig.root);

    this.parts = {};
    for (const part of ['head', 'body', 'legs']) {
      const mesh = new THREE.Mesh(unit, HITBOX_MAT);
      mesh.visible = false;
      mesh.renderOrder = 5;
      this.parts[part] = mesh;
      this.root.add(mesh);
    }

    this.team = -1;
    this.lk = null;
    this.px = null;
    this.py = 0;
    this.pz = 0;
    this.speed = 0;
    this.vy = 0;
    this.stepT = 0;
    this.nameSprite = null;
    this.name = '';
    this.wounds = [];
    this.flyOff = new THREE.Vector3();
    this.fly = null;
    this.gibbed = [];
    this.stumps = [];
    this.ground = () => 0;
    scene.add(this.root);
  }

  setLook(code) {
    if (code === this.lk) {
      return;
    }
    this.lk = code;
    const look = decodeLook(code);
    if (look.char !== this.rig.char) {
      this.clearWounds();
      this.stumps = [];
      this.gibbed = [];
    }
    this.rig.setLook(look);
  }

  get festive() {
    return this.rig.char === 'tree';
  }

  sparkle(point, effects, count = 4, power = 1) {
    effects.twinkle(point, count, this, power);
  }

  setSkin(skin) {
    this.sk = skin || 0;
  }

  setTeam(team) {
    if (team === this.team) {
      return;
    }
    this.team = team;
    this.rig.setTeam(team);
  }

  setName(name, show) {
    if (name !== this.name) {
      this.name = name;
      if (this.nameSprite) {
        this.nameSprite.material.map.dispose();
        this.nameSprite.material.dispose();
        this.root.remove(this.nameSprite);
        this.nameSprite = null;
      }
      const canvas = document.createElement('canvas');
      canvas.width = 256;
      canvas.height = 64;
      const context = canvas.getContext('2d');
      context.font = 'bold 34px system-ui, sans-serif';
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      context.lineWidth = 6;
      context.strokeStyle = 'rgba(0,0,0,0.85)';
      context.strokeText(name, 128, 32);
      context.fillStyle = '#ffffff';
      context.fillText(name, 128, 32);
      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      const sprite = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: texture, depthTest: false, transparent: true }),
      );
      sprite.scale.set(1.2, 0.3, 1);
      sprite.renderOrder = 10;
      this.nameSprite = sprite;
      this.root.add(sprite);
    }
    if (this.nameSprite) {
      this.nameSprite.visible = show;
    }
  }

  setDebug(on) {
    for (const factor of ['head', 'body', 'legs']) {
      this.parts[factor].visible = on;
    }
  }

  addWound(point, shotDir, effects) {
    if (this.festive) {
      this.sparkle(point, effects, 3);
      return null;
    }
    const rig = this.rig;
    this.root.updateMatrixWorld(true);
    const meshes = [];
    rig.root.traverse((object) => {
      if (object.isMesh && !object.userData.wound && object.visible) {
        meshes.push(object);
      }
    });
    const weapon = new Set();
    rig.weaponHolder.traverse((object) => weapon.add(object));
    const targets = meshes.filter((object) => !weapon.has(object));
    const ray = new THREE.Raycaster();
    const tryRay = (from, direction) => {
      ray.set(from, direction);
      ray.far = 2;
      return ray.intersectObjects(targets, false)[0] || null;
    };
    const currentDirection = shotDir.clone().normalize();
    let hit = tryRay(point.clone().addScaledVector(currentDirection, -0.4), currentDirection);
    if (!hit) {
      const center = rig.torso.localToWorld(new THREE.Vector3(0, 0.3, 0));
      if (point.y > center.y + 0.3) {
        rig.head.localToWorld(center.set(0, 0.13, 0));
      }
      hit = tryRay(point, center.sub(point).normalize());
    }
    if (!hit || !hit.face) {
      return null;
    }

    const place = (impact, options) => {
      const parent = impact.object.parent;
      const nWorld = impact.face.normal.clone().transformDirection(impact.object.matrixWorld);
      const inv = new THREE.Matrix4().copy(parent.matrixWorld).invert();
      const local = parent.worldToLocal(impact.point.clone());
      const mesh = effects.wound(parent, local, nWorld.transformDirection(inv), options);
      mesh.userData.wound = true;
      this.wounds.push(mesh);
      return mesh;
    };
    const entry = place(hit);
    // The round comes out the other side, and leaves a bigger hole there.
    const exit = tryRay(
      hit.point.clone().addScaledVector(currentDirection, 0.8),
      currentDirection.clone().negate(),
    );
    if (exit?.face && exit.point.distanceTo(hit.point) > 0.1) {
      place(exit, { exit: true });
    }
    while (this.wounds.length > 28) {
      this.dropWound(this.wounds.shift());
    }
    return entry;
  }

  dropWound(wound) {
    wound.parent?.remove(wound);
    for (const extra of wound.userData.extras || []) {
      extra.parent?.remove(extra);
    }
  }

  clearWounds() {
    for (const wound of this.wounds) {
      this.dropWound(wound);
    }
    this.wounds = [];
  }

  // Raw flesh and bone left where a limb was torn off.
  addStump(limb) {
    const stump = new THREE.Group();
    stump.position.set(limb.at[0], limb.at[1], limb.at[2]);
    const meat = new THREE.Mesh(unit, MEAT);
    meat.scale.set(limb.size[0], limb.size[1], limb.size[2]);
    const core = new THREE.Mesh(unit, MEAT_DARK);
    core.scale.set(limb.size[0] * 0.7, limb.size[1] * 0.7, limb.size[2] * 0.7);
    core.position.set(limb.bone[0] * 0.012, limb.bone[1] * 0.012, limb.bone[2] * 0.012);
    const bone = new THREE.Mesh(unit, BONE);
    bone.scale.set(0.035, 0.035, 0.035);
    bone.position.set(limb.bone[0] * 0.03, limb.bone[1] * 0.03, limb.bone[2] * 0.03);
    stump.add(meat, core, bone);
    stump.traverse((object) => (object.userData.wound = true));
    limb.parent.add(stump);
    this.stumps.push(stump);
    return stump;
  }

  // Tears a limb off as flying gore and leaves a bleeding stump. Returns false if it is gone.
  sever(effects, limb, center, factor) {
    const live = limb.parts.filter((part) => part && part.visible);
    if (!live.length) {
      return false;
    }
    for (const part of live) {
      part.updateWorldMatrix(true, true);
      const clone = part.clone(true);
      part.matrixWorld.decompose(clone.position, clone.quaternion, clone.scale);
      const away = clone.position.clone().sub(center).setY(0).normalize();
      effects.gib(
        clone,
        new THREE.Vector3(
          away.x * (5 + Math.random() * 7) * factor,
          (5 + Math.random() * 6) * factor,
          away.z * (5 + Math.random() * 7) * factor,
        ),
        new THREE.Vector3(
          (Math.random() - 0.5) * 18,
          (Math.random() - 0.5) * 18,
          (Math.random() - 0.5) * 18,
        ),
        this,
        { clean: this.festive },
      );
      part.visible = false;
      this.gibbed.push(part);
    }
    this.gibFx = effects;
    if (this.festive) {
      this.sparkle(limb.parent.localToWorld(new THREE.Vector3(...limb.at)), effects, 8, factor);
      return true;
    }
    const scratch = new THREE.Vector3();
    const stump = this.addStump(limb);
    effects.gush(() => (stump.parent ? stump.getWorldPosition(scratch) : null), 2.4, 0.9);
    return true;
  }

  limbs() {
    const rig = this.rig;
    return [
      {
        parts: [rig.head],
        parent: rig.torso,
        at: [0, 0.625, 0],
        size: [0.13, 0.035, 0.13],
        bone: [0, 1, 0],
      },
      {
        parts: [rig.arm[0], rig.arm[1], rig.gloves[0]],
        parent: rig.torso,
        at: [0.325, 0.47, 0],
        size: [0.035, 0.12, 0.13],
        bone: [1, 0, 0],
      },
      {
        parts: [rig.arm[2], rig.arm[3], rig.gloves[1]],
        parent: rig.torso,
        at: [-0.325, 0.47, 0],
        size: [0.035, 0.12, 0.13],
        bone: [-1, 0, 0],
      },
      {
        parts: [rig.legs[0].thigh],
        parent: rig.pelvis,
        at: [-0.12, -0.085, 0],
        size: [0.17, 0.035, 0.19],
        bone: [0, -1, 0],
      },
      {
        parts: [rig.legs[1].thigh],
        parent: rig.pelvis,
        at: [0.12, -0.085, 0],
        size: [0.17, 0.035, 0.19],
        bone: [0, -1, 0],
      },
    ];
  }

  // A heavy round to the head takes it off: the head bursts instead of flying away whole.
  popHead(effects) {
    const head = this.limbs()[0];
    if (!this.rig.head.visible) {
      return;
    }
    if (this.festive) {
      const center = this.rig.torso.getWorldPosition(new THREE.Vector3());
      this.sever(effects, head, center, 0.8);
      return;
    }
    const at = this.rig.head.getWorldPosition(new THREE.Vector3());
    at.y += 0.12;
    this.rig.head.visible = false;
    this.gibbed.push(this.rig.head);
    const scratch = new THREE.Vector3();
    const stump = this.addStump(head);
    effects.gush(() => (stump.parent ? stump.getWorldPosition(scratch) : null), 2.2, 1.1);
    effects.bloodBurst(at, 0.7);
    for (let index = 0; index < 7; index++) {
      const chunk = new THREE.Mesh(unit, index % 3 ? MEAT : BONE);
      chunk.scale.setScalar(0.03 + Math.random() * 0.045);
      chunk.position.copy(at);
      effects.gib(
        chunk,
        new THREE.Vector3(
          (Math.random() - 0.5) * 6,
          2 + Math.random() * 4,
          (Math.random() - 0.5) * 6,
        ),
        new THREE.Vector3(Math.random() * 14, Math.random() * 14, Math.random() * 14),
        this,
      );
    }
    this.gibFx = effects;
  }

  bleedPoint(head) {
    const bodyPart = head ? this.rig.head : this.rig.torso;
    return bodyPart.localToWorld(new THREE.Vector3(0, head ? 0.05 : 0.35, -0.1));
  }

  bodyPoint() {
    const point = this.rig.torso.localToWorld(new THREE.Vector3(0, 0.25, 0));
    return new THREE.Vector3(point.x, this.root.position.y, point.z);
  }

  muzzleWorld() {
    return this.rig.muzzleWorld();
  }

  die(fromX, fromZ, head) {
    let deltaX = this.root.position.x - fromX;
    let deltaZ = this.root.position.z - fromZ;
    if (!Number.isFinite(deltaX) || Math.hypot(deltaX, deltaZ) < 0.01) {
      deltaX = Math.sin(this.rig.root.rotation.y);
      deltaZ = Math.cos(this.rig.root.rotation.y);
    }
    const yaw = this.rig.root.rotation.y;
    const localX = deltaX * Math.cos(yaw) - deltaZ * Math.sin(yaw);
    const localZ = deltaX * Math.sin(yaw) + deltaZ * Math.cos(yaw);
    this.rig.die(localX, localZ, head ? 1.6 : 1);
    const distance = Math.hypot(deltaX, deltaZ) || 1;
    const push = head ? 2.4 : 1.7;
    this.fly = { v: new THREE.Vector3((deltaX / distance) * push, 0, (deltaZ / distance) * push) };
  }

  explode(center, power, effects) {
    const point = this.root.position;
    const vector = new THREE.Vector3(point.x - center.x, 0, point.z - center.z);
    const distance = vector.length() || 0.5;
    vector.normalize();
    const factor = power * Math.max(0.35, 1 - distance / 14);
    this.fly = { v: new THREE.Vector3(vector.x * 9 * factor, 5.5 * factor, vector.z * 9 * factor) };
    const near = distance < NEAR_BLAST_M;
    if (!effects || (!near && factor < 0.45)) {
      return;
    }
    // Close to the blast the body comes apart; further out it may lose a limb.
    const limbs = this.limbs();
    const chance = near ? 0.8 : 0.5 * factor;
    let torn = limbs.filter(() => Math.random() < chance);
    if (near && !torn.length) {
      torn = [limbs[Math.floor(Math.random() * limbs.length)]];
    }
    const strength = Math.max(factor, near ? 0.75 : 0);
    let count = 0;
    for (const limb of torn) {
      if (this.sever(effects, limb, center, strength)) {
        count++;
      }
    }
    if (count && this.festive) {
      const chest = this.rig.torso.getWorldPosition(new THREE.Vector3());
      chest.y += 0.35;
      this.sparkle(chest, effects, 6 + count * 4, 1.4);
    } else if (count) {
      const chest = this.rig.torso.getWorldPosition(new THREE.Vector3());
      chest.y += 0.35;
      effects.bloodBurst(chest, Math.min(1.4, 0.6 + count * 0.2));
      effects.pool(this.bodyPoint());
    }
  }

  corpseHit(direction) {
    const velocity = this.fly ? this.fly.v : new THREE.Vector3();
    velocity.x += direction.x * 0.9;
    velocity.z += direction.z * 0.9;
    this.fly = { v: velocity };
    this.rig.twitch?.();
  }

  shot(melee, heavy = false) {
    if (melee && heavy) {
      this.rig.stab();
    } else if (melee) {
      this.rig.swing();
    } else {
      this.rig.recoil();
    }
  }

  update(state, deltaTime, weapons = WEAPONS, builders) {
    if (state.s !== this.spawnSeen) {
      if ((this.spawnSeen ?? null) !== null && this.rig.dead) {
        this.rig.revive();
        this.clearWounds();
        this.flyOff.set(0, 0, 0);
        this.fly = null;
        for (const point of this.gibbed) {
          point.visible = true;
        }
        this.gibbed = [];
        for (const stump of this.stumps) {
          stump.parent?.remove(stump);
        }
        this.stumps = [];
        this.gibFx?.removeGibsOf(this);
      }
      this.spawnSeen = state.s;
    }
    const alive = !!state.a && !this.rig.dead;
    this.root.position.set(state.x, state.y, state.z);
    if (this.rig.dead && this.fly) {
      const velocity = this.fly.v;
      velocity.y -= 20 * deltaTime;
      this.flyOff.addScaledVector(velocity, deltaTime);
      const worldX = state.x + this.flyOff.x;
      const worldZ = state.z + this.flyOff.z;
      const groundY = this.ground(worldX, worldZ);
      if (state.y + this.flyOff.y <= groundY) {
        this.flyOff.y = groundY - state.y;
        velocity.y = Math.abs(velocity.y) > 3 ? Math.abs(velocity.y) * 0.2 : 0;
        const decay = Math.exp(-deltaTime * 7);
        velocity.x *= decay;
        velocity.z *= decay;
        if (Math.hypot(velocity.x, velocity.z) < 0.05 && velocity.y === 0) {
          this.fly = null;
        }
      }
    }
    if (this.rig.dead) {
      this.root.position.add(this.flyOff);
    }
    const hitboxes = playerHitboxes([0, 0, 0], !!state.c);
    for (const hitbox of hitboxes) {
      const mesh = this.parts[hitbox.part];
      mesh.scale.set(
        hitbox.max[0] - hitbox.min[0],
        hitbox.max[1] - hitbox.min[1],
        hitbox.max[2] - hitbox.min[2],
      );
      mesh.position.set(
        (hitbox.max[0] + hitbox.min[0]) / 2,
        (hitbox.max[1] + hitbox.min[1]) / 2,
        (hitbox.max[2] + hitbox.min[2]) / 2,
      );
    }

    let stepped = false;
    if (this.px !== null) {
      const deltaX = state.x - this.px;
      const deltaZ = state.z - this.pz;
      const deltaY = state.y - this.py;
      const distance = Math.hypot(deltaX, deltaZ);
      const idt = 1 / Math.max(deltaTime, 1e-3);
      if (distance < 1.5) {
        const factor = Math.min(1, deltaTime * 12);
        this.speed += (distance * idt - this.speed) * factor;
        this.vy += (deltaY * idt - this.vy) * factor;
      }
      if (distance < 1.5 && alive) {
        this.stepT += distance;
        if (
          this.stepT > 2.3 &&
          distance * idt > MOVE.walk + 0.6 &&
          !state.c &&
          Math.abs(deltaY) < 0.02
        ) {
          this.stepT = 0;
          stepped = true;
        }
      }
    }
    this.px = state.x;
    this.py = state.y;
    this.pz = state.z;

    if (!state.a && !this.rig.dead) {
      this.die(NaN, NaN, false);
    }
    const weapon = weapons[state.w];
    const defusing = alive && !!state.pl && state.tm === 1;
    if (defusing) {
      this.rig.setWeapon('defkit');
    } else if (weapon) {
      this.rig.setWeapon(weapon.id, builders?.[weapon.id], weapon);
    }
    this.busyTick = false;
    if (alive && state.pl) {
      this.busyT = (this.busyT || 0) + deltaTime;
      if (this.busyT > 0.45) {
        this.busyT = 0;
        this.busyTick = defusing ? 'defuse' : 'plant';
      }
    } else {
      this.busyT = 0.3;
    }
    this.rig.setSkin(SKINS[this.sk || 0]?.id || 'default');
    this.rig.setWeaponVisible(alive);
    if (alive) {
      this.rig.root.rotation.y = state.yaw;
    }
    this.rig.update(deltaTime, {
      pitch: alive ? state.pitch : 0,
      crouch: !!state.c,
      speed: alive ? this.speed : 0,
      air: alive && Math.abs(this.vy) > 1.2,
      aiming: alive && !!state.ad,
      reloading: alive && !!state.rl,
      typing: alive && !!state.pl,
    });
    this.reloadStarted = alive && !!state.rl && !this.wasReloading;
    this.wasReloading = alive && !!state.rl;

    if (this.nameSprite) {
      this.nameSprite.position.set(0, (state.c ? 1.3 : 1.8) + 0.4, 0);
      if (!alive) {
        this.nameSprite.visible = false;
      }
    }
    return stepped;
  }

  dispose() {
    this.gibFx?.removeGibsOf(this);
    this.scene.remove(this.root);
    this.rig.dispose();
    if (this.nameSprite) {
      this.nameSprite.material.map.dispose();
      this.nameSprite.material.dispose();
    }
  }
}
