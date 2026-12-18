import * as THREE from 'three';
import { WEAPONS } from '../../shared/weapons.js';
import { BUILDERS, SKIN, SLEEVE, buildDefuseKit } from './guns.js';
import { applyMetalEnv } from './envMap.js';
import { muzzleTexture } from './effects.js';
import { outfitOf, skinOf } from '../../shared/look.js';
import { FESTIVE_VIEWMODEL } from './festive.js';
import { POLITICIAN_VIEWMODEL } from './politicians.js';
import { applySkin } from './skins.js';
import { knifeAnim } from './knifeAnims.js';
import {
  animateMagParts,
  resetMagParts,
  reachOf,
  seg as segment,
  pulse as pulseOf,
} from './reloadAnim.js';
import {
  buildKatanaFx,
  katanaRestQuat,
  katanaArmDir,
  katanaArm2Dir,
  knifeRestQuat,
  knifeArmDir,
  KNIFE_REST,
  KATANA_REST,
} from './katanaFx.js';

const SLIDE_KICK_M = 0.022;
const SLIDE_RETURN_RATE = 22;
const FLASH_TIME = 0.05;
const CASING_COUNT = 8;
const CASING_LIFE = 0.6;
const CASING_GRAVITY = 5;

// Keep the original materials as skin lookup keys. Only the first-person copies
// receive the fine variation in roughness under moving highlights.
function brushedFinish() {
  const data = new Uint8Array(128 * 128 * 4);
  for (let index = 0; index < data.length; index += 4) {
    const row = Math.floor(index / 512);
    data[index + 1] = 194 + 20 * Math.sin(row * 21.3) + Math.random() * 40;
  }
  const grain = new THREE.DataTexture(data, 128, 128);
  grain.wrapS = grain.wrapT = THREE.RepeatWrapping;
  grain.generateMipmaps = true;
  grain.minFilter = THREE.LinearMipmapLinearFilter;
  grain.magFilter = THREE.LinearFilter;
  grain.needsUpdate = true;
  const finishes = new Map();
  return (mesh) => {
    if (!mesh.isMesh || !(mesh.material.metalness > 0.55) || !mesh.geometry.attributes.uv) {
      return;
    }
    const base = (mesh.userData.baseMat ??= mesh.material);
    if (!finishes.has(base)) {
      const finish = base.clone();
      finish.roughnessMap = grain;
      finish.roughness *= 1.1;
      finishes.set(base, finish);
    }
    mesh.material = finishes.get(base);
  };
}

export class Viewmodel {
  constructor(tactical = false) {
    this.tactical = tactical;
    this.shotAge = Infinity;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(58, 1, 0.01, 5);
    this.scene.add(new THREE.AmbientLight(0xffffff, 1.3));
    const light = new THREE.DirectionalLight(0xffffff, 2);
    light.position.set(0.5, 1, 0.8);
    this.scene.add(light);
    if (tactical) {
      const rim = new THREE.DirectionalLight(0xbad7ff, 1.45);
      rim.position.set(-1, 0.65, -0.85);
      this.scene.add(rim);
      light.color.setHex(0xffedd8);
    }

    this.root = new THREE.Group();
    this.scene.add(this.root);
    this.guns = WEAPONS.map((weapon) =>
      (BUILDERS[weapon.id] || BUILDERS.rifle)(true, true, tactical),
    );
    this.guns.forEach((gun, gunIndex) => {
      if (!gun.melee) {
        return;
      }
      const rotation = (positionX, positionY, positionZ, angle) =>
        new THREE.Quaternion().setFromAxisAngle(
          new THREE.Vector3(positionX, positionY, positionZ),
          angle,
        );
      if (WEAPONS[gunIndex].id === 'axe') {
        gun.group.quaternion
          .copy(rotation(0, 1, 0, Math.PI))
          .multiply(rotation(1, 0, 0, Math.PI / 2 - 0.6));
        gun.base.set(0.18, -0.27, -0.55);
      } else {
        gun.group.quaternion.copy(knifeRestQuat());
        gun.base.copy(KNIFE_REST);
      }
      gun.group.scale.setScalar(0.85);
    });
    const kat = WEAPONS.findIndex((weapon) => weapon.id === 'katana');
    if (kat >= 0) {
      const katanaGun = this.guns[kat];
      katanaGun.group.quaternion.copy(katanaRestQuat());
      katanaGun.base.copy(KATANA_REST);
      this.katanaArm = katanaGun.arm;
      this.katanaArm2 = katanaGun.arm2;
      this.katanaLeft = katanaGun.leftHand;
    }
    this.katanaFx = buildKatanaFx();
    this.scene.add(this.katanaFx.group);
    this.kitG = buildDefuseKit();
    this.kitG.group.visible = false;
    this.scene.add(this.kitG.group);
    this.kit = false;
    this.guns.forEach((gun) => {
      if (gun.bomb) {
        gun.group.scale.setScalar(0.8);
      }
      gun.group.visible = false;
      this.root.add(gun.group);
    });

    this.flash = new THREE.Mesh(
      new THREE.PlaneGeometry(0.3, 0.3),
      new THREE.MeshBasicMaterial({
        map: muzzleTexture(),
        transparent: true,
        opacity: 0.95,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      }),
    );
    this.flash.visible = false;
    this.root.add(this.flash);
    // Lights the gun and hands for the instant of the shot. Always present so it never recompiles.
    this.flashLight = new THREE.PointLight(0xffa850, 0, 1.6, 2);
    this.root.add(this.flashLight);

    const brass = new THREE.MeshStandardMaterial({ color: 0xc9a24c, roughness: 0.3, metalness: 1 });
    const hull = new THREE.MeshStandardMaterial({ color: 0xa3261e, roughness: 0.6 });
    const casingGeometry = new THREE.CylinderGeometry(0.0034, 0.0034, 0.016, 8).rotateX(
      Math.PI / 2,
    );
    this.casings = Array.from({ length: CASING_COUNT }, () => {
      const mesh = new THREE.Mesh(casingGeometry, brass);
      mesh.visible = false;
      this.scene.add(mesh);
      return { mesh, life: 0, velocity: new THREE.Vector3(), spin: new THREE.Vector3() };
    });
    this.casingMats = { brass, hull };
    this.casingNext = 0;

    if (tactical) {
      this.finish = brushedFinish();
      this.guns.forEach((gun) => gun.group.traverse(this.finish));
    }
    this.cur = 0;
    this.plant = 0;
    this.tapT = 0;
    this.tapKey = 0;
    this.flashT = 0;
    this.stabT = 0;
    this.swingT = 0;
    this.swingDir = 1;
    this.bobT = 0;
    this.swayX = 0;
    this.swayY = 0;
    this.setWeapon(0);
  }

  setWeapon(index) {
    this.inspecting = false;
    if (this.reloadGun) {
      this.resetReload(this.reloadGun);
      this.reloadGun = null;
    }
    if (this.cur !== index) {
      const previous = this.guns[this.cur];
      for (const part of [...(previous.slides ?? []), ...(previous.pistols ?? [])])
        part.position.z = 0;
      if (previous.pump) previous.pump.position.z = 0;
      this.shellDue = false;
      this.pumpT = null;
      this.flashT = 0;
      this.flash.visible = false;
      this.altSide = false;
      this.shotAge = Infinity;
      this.stabT = this.swingT = 0;
    }
    this.cur = index;
    this.curId = WEAPONS[index]?.id;
    this.guns.forEach((gun, blend) => {
      gun.group.visible = blend === index;
    });
    this.flash.position.copy(this.guns[index].muzzle);
  }

  setLook(look) {
    const festive = FESTIVE_VIEWMODEL[look.char] || POLITICIAN_VIEWMODEL[look.char];
    SKIN.color.setHex(festive?.hand ?? skinOf(look).color);
    SLEEVE.color.setHex(festive ? festive.sleeve : outfitOf(look).suit);
  }

  setSkins(map) {
    WEAPONS.forEach((weapon, index) => {
      const group = this.guns[index].group;
      applySkin(group, map[weapon.id] || 'default');
      if (this.finish) {
        group.traverse(this.finish);
      }
    });
  }

  fire(heavy = false) {
    this.inspecting = false;
    if (this.guns[this.cur].melee && heavy) {
      this.stabT = 1;
      return;
    }
    if (this.guns[this.cur].melee) {
      this.swingT = 1;
      this.swingDir = -this.swingDir;
      return;
    }
    this.shotAge = 0;
    this.flashT = FLASH_TIME;
    const gunData = this.guns[this.cur];
    if (gunData.pump) {
      this.shellDue = true;
    } else if (!gunData.cylinder) {
      this.eject(gunData);
    }
    if (gunData.slides) {
      gunData.slides[gunData.muzzle2 && this.altSide ? 1 : 0].position.z = SLIDE_KICK_M;
    }
    if (gunData.muzzle2) {
      this.flash.position.copy(this.altSide ? gunData.muzzle2 : gunData.muzzle);
      gunData.pistols[this.altSide ? 1 : 0].position.z = 0.05;
      this.altSide = !this.altSide;
    }
    if (this.guns[this.cur].pump) {
      this.pumpT = 0;
    }
    if (this.guns[this.cur].cylinder) {
      this.cylSpin = (this.cylSpin || 0) + Math.PI / 4;
    }
    this.flash.rotation.z = Math.random() * 6.28;
    this.flash.scale.setScalar(
      (0.8 + Math.random() * 0.6) * (this.guns[this.cur].silenced ? 0.3 : 1),
    );
  }

  // Throws a spent case out of the ejection port (roughly a third of the way down the barrel).
  eject(gun, shell = false) {
    const casing = this.casings[this.casingNext];
    this.casingNext = (this.casingNext + 1) % this.casings.length;
    const muzzle = gun.muzzle2 && this.altSide ? gun.muzzle2 : gun.muzzle;
    this.root.updateMatrixWorld(true);
    casing.mesh.position.set(muzzle.x + 0.014, muzzle.y + 0.012, muzzle.z * 0.3);
    gun.group.localToWorld(casing.mesh.position);
    casing.mesh.material = shell ? this.casingMats.hull : this.casingMats.brass;
    casing.mesh.scale.setScalar(shell ? 2.4 : 1);
    casing.mesh.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
    casing.mesh.visible = true;
    casing.velocity.set(
      0.75 + Math.random() * 0.5,
      0.65 + Math.random() * 0.5,
      0.1 + Math.random() * 0.3,
    );
    casing.spin.set(
      (Math.random() - 0.5) * 50,
      (Math.random() - 0.5) * 50,
      (Math.random() - 0.5) * 50,
    );
    casing.life = CASING_LIFE;
  }

  updateCasings(deltaTime) {
    for (const casing of this.casings) {
      if (casing.life <= 0) {
        continue;
      }
      casing.life -= deltaTime;
      casing.velocity.y -= CASING_GRAVITY * deltaTime;
      casing.mesh.position.addScaledVector(casing.velocity, deltaTime);
      casing.mesh.rotation.x += casing.spin.x * deltaTime;
      casing.mesh.rotation.y += casing.spin.y * deltaTime;
      casing.mesh.rotation.z += casing.spin.z * deltaTime;
      casing.mesh.visible = casing.life > 0;
    }
  }

  // Reload choreography, driven by progress 0..1 of the reload timer:
  // 0-.12 tilt, .08-.22 off-hand reaches, .22-.5 old mag pulled and dropped,
  // .55-.8 new mag fetched and seated, .82-.96 slide/bolt/pump cycled, then settle.
  animateReload(gun, progress) {
    const seg = (start, end) => segment(progress, start, end);
    const pulse = (start, end) => pulseOf(progress, start, end);
    // Lift the gun and pitch the muzzle up so the magazine well faces the camera.
    const tilt = seg(0, 0.18) - seg(0.81, 1);
    const exchange = pulse(0.22, 0.81);
    const compact = !!gun.slides;
    const heavy = gun.shells || gun.launcher || gun.boltHandle;

    const root = this.root;
    root.position.x -= tilt * (compact ? 0.06 : 0.036);
    root.position.y += tilt * 0.039 - exchange * 0.017;
    root.position.z += tilt * (heavy ? -0.018 : 0.032) - 0.024 * exchange;
    root.rotation.x += tilt * (compact ? 0.31 : 0.215) - 0.06 * exchange;
    root.rotation.z += tilt * (gun.shells ? -0.53 : compact ? 0.39 : 0.31) + 0.08 * exchange;
    root.rotation.y -= tilt * (compact ? 0.19 : 0.24) - 0.08 * pulse(0.72, 0.95);
    if (gun.launcher) {
      root.rotation.x += 0.38 * exchange;
      root.position.y -= 0.17 * exchange;
      return;
    }

    if (gun.shells) {
      let dip = 0;
      for (let shell = 0; shell < 4; shell++) {
        dip += pulse(0.12 + shell * 0.17, 0.24 + shell * 0.17);
      }
      root.position.y -= dip * 0.012;
      root.rotation.x += dip * 0.03;
      const rack = pulse(0.82, 0.96);
      if (gun.pump) {
        gun.pump.position.z = Math.max(dip * 0.025, rack * 0.11);
      }
      root.rotation.z += rack * 0.08;
      if (gun.reloadHand) {
        const reach = seg(0.06, 0.18) - seg(0.74, 0.84);
        gun.reloadHand.position.set(-0.043 * reach, -0.05 * reach + 0.034 * dip, 0.19 * reach);
        gun.reloadHand.rotation.z = -0.28 * reach + 0.13 * dip;
      }
      return;
    }

    if (gun.cylinder) {
      this.reloadSpin = seg(0.25, 0.7) * Math.PI;
      const bump = pulse(0.15, 0.3) + pulse(0.7, 0.85);
      root.position.y -= bump * 0.01;
      root.rotation.x += bump * 0.04;
      return;
    }

    const bump = pulse(0.7, 0.86);
    root.position.y -= bump * 0.012;
    root.rotation.x += bump * 0.03;

    const { out, direction, rack, lateral, lean } = animateMagParts(gun, progress);
    // Weapons with an unusual layout add their own motion on top of the standard reload.
    gun.reloadPose?.(root, seg, pulse);

    const hand = gun.reloadHand;
    if (hand && direction) {
      if (gun.handTo) {
        hand.position
          .copy(gun.handTo)
          .multiplyScalar(reachOf(progress))
          .addScaledVector(direction, out);
      } else {
        const bottom = gun.mags[0].userData.bottom;
        const reach = seg(0.08, 0.2) * (1 - seg(0.82, 0.95));
        hand.visible = progress > 0.06 && progress < 0.97;
        hand.position
          .set(-0.12, -0.15, 0.08)
          .multiplyScalar(1 - reach)
          .add(bottom)
          .addScaledVector(direction, out);
      }
      hand.position.x += lateral - 0.034 * pulse(0.08, 0.22);
      hand.rotation.z = lean - 0.13 * pulse(0.8, 0.96);
    }
    this.rack = rack;
  }

  resetReload(gun) {
    resetMagParts(gun);
    if (gun.reloadHand) {
      gun.reloadHand.rotation.z = 0;
      if (gun.handTo) {
        gun.reloadHand.position.set(0, 0, 0);
      } else {
        gun.reloadHand.visible = false;
      }
    }
    if (gun.pump) {
      gun.pump.position.z = 0;
    }
    for (const slide of gun.slides ?? []) slide.position.z = 0;
    this.reloadSpin = 0;
    this.rack = 0;
  }

  inspect() {
    this.inspectT = 0;
    this.inspecting = true;
  }

  stopInspect() {
    this.inspecting = false;
  }

  tap() {
    this.tapT = 1;
    this.tapKey = Math.floor(Math.random() * 9);
  }

  setAspect(aspect) {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  update(deltaTime, pose) {
    this.root.visible = !this.kit;
    this.kitG.group.visible = this.kit;
    if (this.kit) {
      this.kitT = (this.kitT || 0) + deltaTime;
      const blend = this.kitG.group;
      blend.position.set(
        0.04 + Math.sin(this.kitT * 9) * 0.008,
        -0.17 + Math.abs(Math.sin(this.kitT * 6)) * 0.01,
        -0.33,
      );
      blend.rotation.set(0.5 + Math.sin(this.kitT * 7) * 0.08, 0.15, Math.sin(this.kitT * 5) * 0.1);
    }
    const gun = this.guns[this.cur];
    this.bobT += deltaTime * Math.min(pose.speed, 6.5) * 1.6;
    const bobAmt = pose.grounded ? Math.min(pose.speed / 6.2, 1) : 0;
    const bobX = Math.sin(this.bobT) * 0.008 * bobAmt;
    const bobY = Math.abs(Math.cos(this.bobT)) * 0.01 * bobAmt;

    if (this.mouseSway || this.tactical) {
      const blend = 1 - Math.exp(-deltaTime * 13);
      this.swayX +=
        (Math.max(-0.03, Math.min(0.03, -(pose.lookDX || 0) * 0.00052)) - this.swayX) * blend;
      this.swayY +=
        (Math.max(-0.03, Math.min(0.03, (pose.lookDY || 0) * 0.00052)) - this.swayY) * blend;
    } else {
      this.swayX = 0;
      this.swayY = 0;
    }

    this.root.position.set(
      gun.base.x + bobX + this.swayX,
      gun.base.y - bobY + this.swayY,
      gun.base.z + (pose.kick || 0) * 0.052,
    );
    const kick = pose.kick || 0;
    this.root.rotation.set(
      kick * (gun.slides ? 0.115 : 0.072),
      this.swayX * 0.45,
      -this.swayX * 1.8,
    );
    if (this.grounded === false && pose.grounded) this.landing = 0;
    this.grounded = pose.grounded;
    this.landing = (this.landing ?? 1) + deltaTime;
    const land =
      Math.sin((Math.min(this.landing, 0.32) * Math.PI) / 0.16) * Math.exp(-this.landing * 10);
    this.root.position.y -= land * 0.042;
    this.root.rotation.x -= land * 0.081;

    this.rack = 0;
    if (pose.reload >= 0) {
      this.inspecting = false;
      this.pumpT = null;
      this.shellDue = false;
      this.reloadGun = gun;
      this.animateReload(gun, pose.reload);
    } else if (this.reloadGun) {
      this.resetReload(this.reloadGun);
      this.reloadGun = null;
    }
    // The same hand mesh follows the chosen grip and blends out during reload.
    if (gun.handTo && gun.reloadHand) {
      if (pose.reload < 0) gun.reloadHand.position.set(0, 0, 0);
      if (gun.supportOffset)
        gun.reloadHand.position.addScaledVector(
          gun.supportOffset,
          pose.reload >= 0 ? 1 - reachOf(pose.reload) : 1,
        );
    }
    this.katanaFx.group.visible = false;
    const knifeAnimation = knifeAnim(this.curId);
    if (gun.hinge) gun.hinge.rotation.x = 0;
    if (gun.spin) {
      gun.spin.rotation.set(0, 0, 0);
      gun.spin.position.set(0, -0.06, 0);
    }
    this.idleT = (this.idleT || 0) + deltaTime;
    if (gun.melee) {
      knifeAnimation.hold?.(this.root, this.idleT, gun.spin);
    }
    if (this.swingT > 0) {
      this.swingT = Math.max(0, this.swingT - deltaTime * knifeAnimation.swingRate);
      knifeAnimation.swing(this.root, 1 - this.swingT, this.swingDir, gun.spin);
    }
    if (this.stabT > 0) {
      this.stabT = Math.max(0, this.stabT - deltaTime * knifeAnimation.stabRate);
      knifeAnimation.stab(this.root, 1 - this.stabT, gun.spin);
    }
    if (this.inspecting && pose.reload < 0) {
      const currentGun = this.guns[this.cur];
      const DUR = currentGun.melee ? knifeAnimation.inspectDur : 2.2;
      this.inspectT += deltaTime;
      const inspectProgress = Math.min(1, this.inspectT / DUR);
      if (inspectProgress >= 1) {
        this.inspecting = false;
      }
      const ease = (positionX) => positionX * positionX * (3 - 2 * positionX);
      const seg = (start, end) =>
        ease(Math.min(1, Math.max(0, (inspectProgress - start) / (end - start))));
      const inOut = seg(0, 0.18) * (1 - seg(0.82, 1));
      if (currentGun.melee) {
        knifeAnimation.inspect(this.root, inspectProgress, this, gun.spin);
        if (gun.hinge) {
          gun.hinge.rotation.x =
            Math.PI * (seg(0.08, 0.19) - seg(0.23, 0.31) + seg(0.32, 0.41) - seg(0.42, 0.52));
        }
      } else {
        const wide = currentGun.boltHandle || currentGun.shells;
        this.root.position.x -= (wide ? 0.115 : 0.078) * inOut;
        this.root.position.y += (currentGun.slides ? 0.058 : 0.034) * inOut;
        this.root.position.z += (currentGun.slides ? 0.055 : -0.025) * inOut;
        this.root.rotation.x -= 0.13 * pulseOf(inspectProgress, 0.34, 0.68);
        this.root.rotation.y -= 0.7 * seg(0.1, 0.35) - 1.1 * seg(0.45, 0.7) + 0.4 * seg(0.82, 1);
        this.root.rotation.z += 0.55 * seg(0.1, 0.35) - 0.9 * seg(0.45, 0.7) + 0.35 * seg(0.82, 1);
        this.root.rotation.x += 0.15 * inOut;
      }
    }
    const draw = pose.draw ?? 1;
    const drawRemaining = 1 - segment(draw, 0, 0.85);
    if (drawRemaining > 0) {
      this.root.position.y -= drawRemaining * (gun.melee ? 0.21 : 0.28);
      this.root.position.z += drawRemaining * 0.048;
      this.root.rotation.x -= drawRemaining * (gun.slides ? 0.93 : 0.58);
      this.root.rotation.y += drawRemaining * (gun.melee ? -0.44 : 0.26);
    }

    if (this.tactical && !gun.nade) {
      this.shotAge += deltaTime;
      const breath = Math.sin(this.idleT * 1.65) * (1 - bobAmt);
      const step = Math.sin(this.bobT - 0.45) * bobAmt;
      this.root.position.y += breath * 0.0025;
      this.root.rotation.z += step * 0.023 + breath * 0.005;
      this.root.rotation.y += step * 0.012;
      const lift = Math.sin(Math.PI * draw);
      const catchPose = pulseOf(draw, 0.63, 1);
      this.root.rotation.x += (gun.melee ? 0.17 : 0.045) * catchPose;
      this.root.position.y += catchPose * 0.012;
      if (gun.spin) gun.spin.rotation.x += Math.PI * 2 * segment(draw, 0.1, 0.88);
      if (gun.hinge) gun.hinge.rotation.x += Math.PI * (1 - segment(draw, 0.19, 0.73));
      this.root.rotation.z -= (gun.slides ? 0.33 : gun.melee ? 0.43 : 0.21) * lift;
      this.root.position.x += 0.024 * lift;
      if (gun.melee) {
        const sweep = Math.sin(Math.PI * this.swingT);
        const thrust = Math.sin(Math.PI * this.stabT);
        this.root.rotation.z += this.swingDir * sweep * 0.21 - thrust * 0.12;
        this.root.position.y += 0.029 * sweep * Math.cos(Math.PI * this.swingT);
        this.root.position.z += 0.022 * thrust * Math.cos(2 * Math.PI * this.stabT);
      } else if (this.shotAge < 0.35) {
        const elapsed = this.shotAge;
        const frequency = gun.slides ? 38 : gun.boltHandle ? 24 : 31;
        const settle = Math.sin(elapsed * frequency) * Math.exp(-elapsed * 15);
        this.root.position.z += settle * (gun.slides ? 0.021 : 0.032);
        this.root.rotation.x += 0.054 * settle;
        this.root.rotation.z -= 0.036 * settle;
        this.root.position.y += 0.009 * settle;
      }
    }

    const pistolGun = this.guns[this.cur];
    if (pistolGun.nade) {
      const nadeAnimation = this.nadeAnim || { pin: 0, cock: 0, thr: 0, relAt: 0.3, gone: false };
      const ease = (positionX) => positionX * positionX * (3 - 2 * positionX);
      const pull = this.tactical ? ease(nadeAnimation.pin) : nadeAnimation.pin;
      const away = Math.max(0, (pull - 0.45) / 0.55);
      if (pistolGun.left) {
        pistolGun.left.position.set(
          -0.03 * pull - 0.22 * away,
          0.02 * pull - 0.22 * away,
          0.02 * pull - 0.04 * away,
        );
      }
      pistolGun.ring.position
        .copy(pistolGun.ringBase)
        .add(
          new THREE.Vector3(
            -0.03 * pull - 0.22 * away,
            0.03 * pull - 0.22 * away,
            0.02 * pull - 0.04 * away,
          ),
        );
      pistolGun.ring.visible = !(away >= 1);
      const cockEase = ease(nadeAnimation.cock);
      const blend =
        nadeAnimation.thr <= nadeAnimation.relAt
          ? ease(nadeAnimation.thr / nadeAnimation.relAt)
          : 1;
      const after =
        nadeAnimation.thr > nadeAnimation.relAt
          ? (nadeAnimation.thr - nadeAnimation.relAt) / (1 - nadeAnimation.relAt)
          : 0;
      if (this.tactical) {
        const lob = nadeAnimation.lob;
        const recovery = ease(after);
        this.root.rotation.y -=
          0.15 * cockEase * (1 - blend) + 0.065 * Math.sin(recovery * Math.PI);
        const arc = Math.sin(Math.PI * blend);
        const tension = Math.sin(Math.PI * pull);
        this.root.position.x += 0.043 * cockEase - 0.095 * blend - 0.026 * tension;
        this.root.position.y +=
          (lob ? -0.049 : 0.052) * cockEase +
          (lob ? 0.09 : 0.026) * blend +
          0.035 * arc -
          0.27 * recovery;
        this.root.position.z += 0.052 * cockEase - 0.187 * blend + 0.052 * recovery;
        this.root.rotation.x +=
          (lob ? -0.38 : 0.47) * cockEase + (lob ? 0.64 : -0.74) * blend - 0.36 * recovery;
        this.root.rotation.z += 0.14 * tension - 0.32 * cockEase + 0.44 * blend;
        this.root.rotation.y += 0.12 * arc;
        pistolGun.left.rotation.z = -0.31 * away;
        pistolGun.left.position.y -= 0.11 * away * away;
      } else {
        this.root.position.x += 0.05 * cockEase - 0.09 * blend;
        this.root.position.y += 0.07 * cockEase - 0.12 * blend - 0.25 * after;
        this.root.position.z += 0.04 * cockEase - 0.2 * blend;
        this.root.rotation.x += 0.45 * cockEase - 0.95 * blend;
        this.root.rotation.z -= 0.2 * cockEase - 0.2 * blend;
      }
      pistolGun.body.visible = !nadeAnimation.gone;
    }
    if (pistolGun.bomb) {
      const plantProgress = this.plant > 0 ? Math.min(1, this.plant * 4) : 0;
      this.root.position.y -= plantProgress * 0.06;
      this.root.position.z -= plantProgress * 0.04;
      this.root.rotation.x += plantProgress * 0.55;
      this.tapT = Math.max(0, this.tapT - deltaTime * 7);
      if (pistolGun.finger) {
        pistolGun.finger.position.set(
          (this.tapKey % 3) * 0.02 - 0.02,
          -this.tapT * 0.012,
          -Math.floor(this.tapKey / 3) * 0.015,
        );
      }
      pistolGun.keys.forEach((blend, index) => {
        blend.position.y = 0.049 - (index === this.tapKey ? this.tapT * 0.003 : 0);
      });
      pistolGun.led.material.color.setHex(this.tapT > 0.5 ? 0xff2a1a : 0x400000);
    }
    if (pistolGun.pistols) {
      for (const pose of pistolGun.pistols) {
        pose.position.z *= Math.exp(-deltaTime * 14);
      }
    }
    if (pistolGun.slides) {
      for (const slide of pistolGun.slides) {
        slide.position.z *= Math.exp(-deltaTime * SLIDE_RETURN_RATE);
        if (this.rack > 0) {
          slide.position.z = this.rack * 0.03;
        }
      }
    }
    if (pistolGun.hammer) {
      const primeProgress = this.prime || 0;
      pistolGun.hammer.rotation.x = primeProgress * 0.9;
      pistolGun.cylinder.rotation.z =
        (this.cylSpin || 0) + (this.reloadSpin || 0) + primeProgress * (Math.PI / 4);
    }
    if (pistolGun.pump && (this.pumpT ?? null) !== null) {
      this.pumpT += deltaTime;
      const blend =
        this.pumpT < 0.18
          ? 0
          : this.pumpT < 0.4
            ? (this.pumpT - 0.18) / 0.22
            : Math.max(0, 1 - (this.pumpT - 0.4) / 0.2);
      pistolGun.pump.position.z = blend * blend * (3 - 2 * blend) * 0.11;
      if (this.shellDue && this.pumpT > 0.3) {
        this.shellDue = false;
        this.eject(pistolGun, true);
      }
      this.root.rotation.z += blend * 0.08;
      if (this.pumpT > 0.6) {
        this.pumpT = null;
      }
    }

    if (gun.arm && this.curId !== 'katana') {
      this.root.updateMatrixWorld(true);
      this.placeArm(gun, gun.arm, knifeArmDir(), 0);
    }
    if (this.katanaArm && this.curId === 'katana') {
      this.root.updateMatrixWorld(true);
      this.placeArm(gun, this.katanaArm, katanaArmDir(), -0.03);
      this.placeArm(gun, this.katanaArm2, katanaArm2Dir(), 0.09);
      const away =
        this.inspecting &&
        this.inspectT / knifeAnimation.inspectDur > 0.05 &&
        this.inspectT / knifeAnimation.inspectDur < 0.88;
      this.katanaLeft.visible = this.katanaArm2.visible = !away;
    }

    this.updateCasings(deltaTime);
    if (this.flashT > 0) {
      this.flashT -= deltaTime;
      this.flash.visible = this.flashT > 0;
    }
    this.flashLight.position.copy(this.flash.position);
    this.flashLight.intensity =
      Math.max(0, this.flashT / FLASH_TIME) * (gun.silenced ? 0.04 : 0.22);
  }

  placeArm(gun, arm, direction, positionZ) {
    const inv = gun.group.getWorldQuaternion(new THREE.Quaternion()).invert();
    arm.quaternion
      .copy(inv)
      .multiply(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), direction));
    arm.position
      .set(0, -0.06, positionZ)
      .addScaledVector(direction.clone().applyQuaternion(inv), 0.22);
  }

  muzzleView() {
    this.root.updateMatrixWorld(true);
    const gun = this.guns[this.cur];
    const muzzle = gun.muzzle2 && this.altSide ? gun.muzzle2 : gun.muzzle;
    return gun.group.localToWorld(muzzle.clone());
  }

  render(renderer) {
    applyMetalEnv(this.scene, renderer, 1);
    renderer.render(this.scene, this.camera);
  }
}
