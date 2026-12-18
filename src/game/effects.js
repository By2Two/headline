import * as THREE from 'three';
import { makeLightMats, blinkLights } from './festive.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const MAX_DECALS = 200;
const DEFAULT_LIGHTS = 2;
const TRACER_SPEED = 220;
const TRACER_WIDTH_M = 0.075;

const rand = (min, max) => min + Math.random() * (max - min);
const BULB_GEO = new THREE.SphereGeometry(0.03, 8, 6);
const BULB_MATS = makeLightMats();
const BULB_LIFE_S = 25;
const MAX_BULBS = 160;

function canvasTexture(size, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const context = canvas.getContext('2d');
  draw(context, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function seeded(seed) {
  let state = seed;
  return () => ((state = (state * 16807) % 2147483647) - 1) / 2147483646;
}

function softBlob(context, positionX, positionY, radius, inner, outer) {
  const gradient = context.createRadialGradient(
    positionX,
    positionY,
    0,
    positionX,
    positionY,
    radius,
  );
  gradient.addColorStop(0, inner);
  gradient.addColorStop(1, outer);
  context.fillStyle = gradient;
  context.beginPath();
  context.arc(positionX, positionY, radius, 0, Math.PI * 2);
  context.fill();
}

const textures = {};
const cached = (name, build) => () => (textures[name] ||= build());

const glowTexture = cached('glow', () =>
  canvasTexture(64, (context, size) => {
    const gradient = context.createRadialGradient(
      size / 2,
      size / 2,
      0,
      size / 2,
      size / 2,
      size / 2,
    );
    gradient.addColorStop(0, 'rgba(255,255,255,1)');
    gradient.addColorStop(0.25, 'rgba(255,255,255,0.55)');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    context.fillStyle = gradient;
    context.fillRect(0, 0, size, size);
  }),
);

const dotTexture = cached('dot', () =>
  canvasTexture(32, (context, size) => {
    const gradient = context.createRadialGradient(
      size / 2,
      size / 2,
      0,
      size / 2,
      size / 2,
      size / 2,
    );
    gradient.addColorStop(0, 'rgba(255,255,255,1)');
    gradient.addColorStop(0.7, 'rgba(255,255,255,1)');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    context.fillStyle = gradient;
    context.fillRect(0, 0, size, size);
  }),
);

// Star-shaped burst: a hot core with uneven spikes, like gas escaping a flash hider.
export const muzzleTexture = cached('muzzle', () =>
  canvasTexture(256, (context, size) => {
    const random = seeded(7);
    const center = size / 2;
    context.globalCompositeOperation = 'lighter';
    softBlob(context, center, center, size * 0.3, 'rgba(255,200,110,0.9)', 'rgba(255,120,30,0)');
    const spikes = 7;
    for (let index = 0; index < spikes; index++) {
      const angle = (index / spikes) * Math.PI * 2 + (random() - 0.5) * 0.5;
      const length = size * (0.3 + random() * 0.19);
      const width = size * (0.035 + random() * 0.035);
      context.save();
      context.translate(center, center);
      context.rotate(angle);
      const gradient = context.createLinearGradient(0, 0, length, 0);
      gradient.addColorStop(0, 'rgba(255,236,190,0.95)');
      gradient.addColorStop(0.45, 'rgba(255,170,70,0.6)');
      gradient.addColorStop(1, 'rgba(255,110,20,0)');
      context.fillStyle = gradient;
      context.beginPath();
      context.moveTo(0, -width);
      context.quadraticCurveTo(length * 0.5, -width * 0.7, length, 0);
      context.quadraticCurveTo(length * 0.5, width * 0.7, 0, width);
      context.fill();
      context.restore();
    }
    softBlob(context, center, center, size * 0.13, 'rgba(255,255,240,1)', 'rgba(255,230,160,0)');
  }),
);

// Lumpy smoke puff: dense core so smoke still blocks sight, eroded rim so it never reads as a disc.
const puffTexture = cached('puff', () =>
  canvasTexture(128, (context, size) => {
    const random = seeded(31);
    const center = size / 2;
    const gradient = context.createRadialGradient(
      center,
      center,
      size * 0.05,
      center,
      center,
      center,
    );
    gradient.addColorStop(0, 'rgba(255,255,255,1)');
    gradient.addColorStop(0.55, 'rgba(255,255,255,0.86)');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    context.fillStyle = gradient;
    context.fillRect(0, 0, size, size);
    context.globalCompositeOperation = 'destination-out';
    for (let index = 0; index < 16; index++) {
      const angle = random() * Math.PI * 2;
      const distance = size * (0.33 + random() * 0.15);
      softBlob(
        context,
        center + Math.cos(angle) * distance,
        center + Math.sin(angle) * distance,
        size * (0.07 + random() * 0.09),
        'rgba(0,0,0,0.6)',
        'rgba(0,0,0,0)',
      );
    }
    context.globalCompositeOperation = 'source-atop';
    for (let index = 0; index < 9; index++) {
      const angle = random() * Math.PI * 2;
      const distance = size * random() * 0.3;
      softBlob(
        context,
        center + Math.cos(angle) * distance,
        center + Math.sin(angle) * distance,
        size * (0.08 + random() * 0.1),
        'rgba(105,105,110,0.22)',
        'rgba(105,105,110,0)',
      );
    }
  }),
);

const holeTexture = cached('hole', () =>
  canvasTexture(64, (context, size) => {
    const random = seeded(101);
    const center = size / 2;
    softBlob(context, center, center, size * 0.48, 'rgba(60,54,46,0.5)', 'rgba(60,54,46,0)');
    context.strokeStyle = 'rgba(12,10,8,0.6)';
    context.lineWidth = 1;
    for (let index = 0; index < 6; index++) {
      const angle = random() * Math.PI * 2;
      const length = size * (0.2 + random() * 0.22);
      context.beginPath();
      context.moveTo(center, center);
      context.lineTo(
        center + Math.cos(angle) * length + (random() - 0.5) * 4,
        center + Math.sin(angle) * length + (random() - 0.5) * 4,
      );
      context.stroke();
    }
    for (let index = 0; index < 9; index++) {
      const angle = random() * Math.PI * 2;
      const distance = size * (0.1 + random() * 0.12);
      softBlob(
        context,
        center + Math.cos(angle) * distance,
        center + Math.sin(angle) * distance,
        size * (0.04 + random() * 0.05),
        'rgba(18,15,12,0.9)',
        'rgba(18,15,12,0)',
      );
    }
    softBlob(context, center, center, size * 0.2, 'rgba(4,4,4,1)', 'rgba(10,9,8,0.55)');
    softBlob(context, center, center, size * 0.12, 'rgba(0,0,0,1)', 'rgba(0,0,0,1)');
  }),
);

const scorchTexture = cached('scorch', () =>
  canvasTexture(256, (context, size) => {
    const random = seeded(909);
    const center = size / 2;
    softBlob(context, center, center, size * 0.5, 'rgba(8,7,6,0.6)', 'rgba(8,7,6,0)');
    context.lineCap = 'round';
    for (let index = 0; index < 34; index++) {
      const angle = random() * Math.PI * 2;
      const length = size * (0.22 + random() * 0.26);
      context.strokeStyle = `rgba(6,5,4,${0.1 + random() * 0.2})`;
      context.lineWidth = 2 + random() * 7;
      context.beginPath();
      context.moveTo(
        center + Math.cos(angle) * size * 0.05,
        center + Math.sin(angle) * size * 0.05,
      );
      context.lineTo(center + Math.cos(angle) * length, center + Math.sin(angle) * length);
      context.stroke();
    }
    for (let index = 0; index < 26; index++) {
      const angle = random() * Math.PI * 2;
      const distance = size * random() * 0.3;
      softBlob(
        context,
        center + Math.cos(angle) * distance,
        center + Math.sin(angle) * distance,
        size * (0.04 + random() * 0.1),
        'rgba(2,2,2,0.55)',
        'rgba(2,2,2,0)',
      );
    }
  }),
);

const ringTexture = cached('ring', () =>
  canvasTexture(128, (context, size) => {
    const center = size / 2;
    const gradient = context.createRadialGradient(center, center, 0, center, center, center);
    gradient.addColorStop(0, 'rgba(255,255,255,0)');
    gradient.addColorStop(0.62, 'rgba(255,255,255,0.05)');
    gradient.addColorStop(0.88, 'rgba(255,255,255,0.85)');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    context.fillStyle = gradient;
    context.fillRect(0, 0, size, size);
  }),
);

// Tracer streak: canvas top is the tail, bottom is the head (see tracerGeometry).
const streakTexture = cached('streak', () =>
  canvasTexture(64, (context, size) => {
    const image = context.createImageData(size, size);
    for (let row = 0; row < size; row++) {
      const along = row / (size - 1);
      const head = Math.min(1, (1 - along) / 0.06);
      for (let column = 0; column < size; column++) {
        const across = Math.abs(column / (size - 1) - 0.5) * 2;
        const core = Math.max(0, 1 - across / 0.2);
        const halo = Math.max(0, 1 - across) ** 2.4;
        const alpha = Math.min(1, core + halo * 0.45) * along ** 1.4 * head;
        const index = (row * size + column) * 4;
        image.data[index] = 255;
        image.data[index + 1] = 205 + 50 * core;
        image.data[index + 2] = 140 + 115 * core;
        image.data[index + 3] = alpha * 255;
      }
    }
    context.putImageData(image, 0, 0);
  }),
);

// Two crossed quads along +Z so a streak reads from any angle without needing the camera.
function tracerGeometry() {
  const flat = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const upright = flat.clone().rotateZ(Math.PI / 2);
  return mergeGeometries([flat, upright]);
}

const POINT_VERTEX = /* glsl */ `
  attribute vec4 aColor;
  attribute float aSize;
  uniform float uScale;
  uniform float uMaxSize;
  varying vec4 vColor;
  #include <fog_pars_vertex>
  void main() {
    vColor = aColor;
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    // Capped so a particle seen through a magnified scope can never fill the whole view.
    gl_PointSize = min(aSize * uScale / max(0.05, -mvPosition.z), uMaxSize);
    #include <fog_vertex>
  }
`;
const POINT_FRAGMENT = /* glsl */ `
  uniform sampler2D map;
  varying vec4 vColor;
  #include <fog_pars_fragment>
  void main() {
    vec4 texel = texture2D(map, gl_PointCoord);
    gl_FragColor = vec4(vColor.rgb * texel.rgb, vColor.a * texel.a);
    #include <colorspace_fragment>
    #include <fog_fragment>
  }
`;

// Every small particle of one kind lives in a single draw call.
class PointBatch {
  constructor(scene, { map, capacity, additive = false }) {
    this.capacity = capacity;
    this.items = [];
    this.positions = new Float32Array(capacity * 3);
    this.colors = new Float32Array(capacity * 4);
    this.sizes = new Float32Array(capacity);
    const geometry = new THREE.BufferGeometry();
    const attribute = (array, itemSize) => {
      const buffer = new THREE.BufferAttribute(array, itemSize);
      buffer.setUsage(THREE.DynamicDrawUsage);
      return buffer;
    };
    geometry.setAttribute('position', attribute(this.positions, 3));
    geometry.setAttribute('aColor', attribute(this.colors, 4));
    geometry.setAttribute('aSize', attribute(this.sizes, 1));
    geometry.setDrawRange(0, 0);
    const uniforms = THREE.UniformsUtils.merge([
      THREE.UniformsLib.fog,
      { uScale: { value: 500 }, uMaxSize: { value: 256 } },
    ]);
    uniforms.map = { value: map };
    const material = new THREE.ShaderMaterial({
      uniforms,
      vertexShader: POINT_VERTEX,
      fragmentShader: POINT_FRAGMENT,
      transparent: true,
      depthWrite: false,
      fog: !additive,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    const viewport = new THREE.Vector4();
    this.points = new THREE.Points(geometry, material);
    this.points.frustumCulled = false;
    this.points.visible = false;
    this.points.renderOrder = additive ? 3 : 2;
    this.points.onBeforeRender = (renderer, _scene, camera) => {
      renderer.getCurrentViewport(viewport);
      uniforms.uScale.value = viewport.w * 0.5 * camera.projectionMatrix.elements[5];
      uniforms.uMaxSize.value = viewport.w * 0.3;
    };
    scene.add(this.points);
  }

  spawn(particle) {
    if (this.items.length >= this.capacity) {
      return null;
    }
    particle.t = 0;
    this.items.push(particle);
    return particle;
  }

  clear() {
    this.items.length = 0;
    this.points.geometry.setDrawRange(0, 0);
    this.points.visible = false;
  }

  update(deltaTime, ground, onLand) {
    const items = this.items;
    for (let index = items.length - 1; index >= 0; index--) {
      const particle = items[index];
      particle.t += deltaTime;
      let dead = particle.t >= particle.life;
      if (!dead) {
        if (particle.drag) {
          const keep = Math.exp(-particle.drag * deltaTime);
          particle.vx *= keep;
          particle.vy *= keep;
          particle.vz *= keep;
        }
        particle.vy -= (particle.gravity || 0) * deltaTime;
        particle.x += particle.vx * deltaTime;
        particle.y += particle.vy * deltaTime;
        particle.z += particle.vz * deltaTime;
        if (particle.land && particle.y <= ground(particle.x, particle.z) + 0.01) {
          dead = true;
          onLand?.(particle);
        }
      }
      if (dead) {
        items[index] = items[items.length - 1];
        items.pop();
      }
    }
    const { positions, colors, sizes } = this;
    for (let index = 0; index < items.length; index++) {
      const particle = items[index];
      const progress = particle.t / particle.life;
      positions[index * 3] = particle.x;
      positions[index * 3 + 1] = particle.y;
      positions[index * 3 + 2] = particle.z;
      const fadeIn = particle.fadeIn ? Math.min(1, progress / particle.fadeIn) : 1;
      colors[index * 4] = particle.r;
      colors[index * 4 + 1] = particle.g;
      colors[index * 4 + 2] = particle.b;
      colors[index * 4 + 3] = particle.alpha * fadeIn * (1 - progress) ** (particle.fade ?? 1);
      sizes[index] = particle.size + (particle.sizeEnd - particle.size) * (1 - (1 - progress) ** 2);
    }
    const geometry = this.points.geometry;
    geometry.setDrawRange(0, items.length);
    this.points.visible = items.length > 0;
    if (items.length) {
      geometry.attributes.position.needsUpdate = true;
      geometry.attributes.aColor.needsUpdate = true;
      geometry.attributes.aSize.needsUpdate = true;
    }
  }
}

// Bake the irregular rim and satellite drops once, shared by all impacts.
function stainTexture(seed, pool = false) {
  return canvasTexture(256, (ctx) => {
    const random = seeded(seed);
    ctx.translate(128, 128);
    const radius = pool ? 91 : 49;
    const phase = random() * Math.PI * 2;
    const ink = ctx.createRadialGradient(-8, 6, 4, 0, 0, radius * 1.15);
    ink.addColorStop(0, '#380309');
    ink.addColorStop(0.72, '#670509');
    ink.addColorStop(1, '#8a0a0d');
    ctx.fillStyle = ink;
    ctx.beginPath();
    for (let index = 0; index < 160; index++) {
      const angle = (index * Math.PI) / 80;
      const radial =
        radius *
        (0.92 +
          0.1 * Math.sin(5 * angle + phase) +
          0.07 * Math.cos(9 * angle) +
          0.04 * Math.sin(17 * angle + phase) +
          random() * (pool ? 0.045 : 0.19));
      ctx.lineTo(Math.cos(angle) * radial, Math.sin(angle) * radial);
    }
    ctx.closePath();
    ctx.fill();
    for (let index = 0; index < (pool ? 36 : 94); index++) {
      const angle = random() * Math.PI * 2;
      const distance = radius * 0.83 + random() ** 2 * (113 - radius * 0.83);
      const width = 0.7 + random() * (125 - distance) * 0.069;
      ctx.beginPath();
      ctx.ellipse(
        Math.cos(angle) * distance,
        Math.sin(angle) * distance,
        width * (1 + random() * 1.9),
        width,
        angle,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(255,170,155,0.24)';
    ctx.lineWidth = 1.6;
    for (let index = 0; index < 7; index++) {
      const angle = 3.4 + random();
      ctx.beginPath();
      ctx.arc(0, 0, radius * (0.51 + random() * 0.3), angle, angle + random() * 0.23);
      ctx.stroke();
    }
  });
}

function bloodTexture(seed, wound) {
  const size = 128;
  return canvasTexture(size, (context) => {
    const random = seeded(seed);
    const blob = (positionX, positionY, radius, color) => {
      context.fillStyle = color;
      context.beginPath();
      context.arc(positionX, positionY, radius, 0, Math.PI * 2);
      context.fill();
    };
    for (let index = 0; index < 26; index++) {
      const angle = random() * Math.PI * 2;
      const distance = random() * size * 0.42;
      blob(
        size / 2 + Math.cos(angle) * distance,
        size / 2 + Math.sin(angle) * distance,
        2 + random() * 7 * (1 - distance / (size * 0.5)),
        'rgba(120,8,10,0.85)',
      );
    }
    blob(size / 2, size / 2, size * 0.2, 'rgba(110,6,8,0.9)');
    if (wound) {
      blob(size / 2, size / 2, size * 0.09, 'rgba(25,2,3,1)');
      blob(size / 2, size / 2, size * 0.05, 'rgba(8,0,0,1)');
    }
  });
}

// An entry wound: a small dark hole, a torn rim and a fine spray around it.
function woundTexture(seed, exit) {
  const size = 128;
  return canvasTexture(size, (context) => {
    const random = seeded(seed);
    const center = size / 2;
    const blob = (positionX, positionY, radius, color) => {
      context.fillStyle = color;
      context.beginPath();
      context.arc(positionX, positionY, radius, 0, Math.PI * 2);
      context.fill();
    };
    const spray = exit ? 46 : 26;
    for (let index = 0; index < spray; index++) {
      const angle = random() * Math.PI * 2;
      const distance = size * (0.14 + random() * (exit ? 0.34 : 0.26));
      const red = 110 + Math.floor(random() * 40);
      blob(
        center + Math.cos(angle) * distance,
        center + Math.sin(angle) * distance,
        0.8 + random() * (exit ? 4.5 : 2.6),
        'rgba(' + red + ',6,10,' + (0.6 + random() * 0.35) + ')',
      );
    }
    const rim = exit ? 0.24 : 0.16;
    for (let index = 0; index < 14; index++) {
      const angle = random() * Math.PI * 2;
      const distance = size * rim * (0.55 + random() * 0.5);
      blob(
        center + Math.cos(angle) * distance,
        center + Math.sin(angle) * distance,
        size * (0.035 + random() * 0.05),
        'rgba(96,5,8,0.95)',
      );
    }
    blob(center, center, size * rim * 0.8, 'rgba(70,3,6,1)');
    for (let index = 0; index < 7; index++) {
      const angle = random() * Math.PI * 2;
      blob(
        center + Math.cos(angle) * size * rim * 0.3,
        center + Math.sin(angle) * size * rim * 0.3,
        size * rim * 0.34,
        'rgba(14,0,1,1)',
      );
    }
    blob(center, center, size * rim * 0.42, 'rgba(4,0,0,1)');
  });
}

const FIRE_RAMP = [
  new THREE.Color(1, 0.94, 0.72),
  new THREE.Color(1, 0.52, 0.12),
  new THREE.Color(0.55, 0.1, 0.02),
];
const SPARK = new THREE.Color(0xffb04a);
const DUST = new THREE.Color(0xb3a892);
const CHIP = new THREE.Color(0x4a443c);
const BLOOD = new THREE.Color(0x8a0a0e);
const BLOOD_MIST = new THREE.Color(0x9c1216);

export class Effects {
  constructor(scene, tactical = false) {
    this.tactical = tactical;
    this.scene = scene;
    this.tracers = [];
    this.decals = [];
    this.drops = [];
    this.gushes = [];
    this.pools = [];
    this.smokes = [];
    this.anims = [];
    this.lights = [];
    this.ground = () => 0;

    this.glow = new PointBatch(scene, { map: glowTexture(), capacity: 900, additive: true });
    this.puffs = new PointBatch(scene, { map: puffTexture(), capacity: 500 });
    this.dots = new PointBatch(scene, { map: dotTexture(), capacity: 900 });

    // Spark trails: one line segment per spark, drawn in a single call.
    this.trailCapacity = 900;
    this.trailPositions = new Float32Array(this.trailCapacity * 6);
    this.trailColors = new Float32Array(this.trailCapacity * 6);
    const trailGeometry = new THREE.BufferGeometry();
    trailGeometry.setAttribute('position', new THREE.BufferAttribute(this.trailPositions, 3));
    trailGeometry.setAttribute('color', new THREE.BufferAttribute(this.trailColors, 3));
    trailGeometry.setDrawRange(0, 0);
    this.trails = new THREE.LineSegments(
      trailGeometry,
      new THREE.LineBasicMaterial({
        vertexColors: true,
        transparent: true,
        depthWrite: false,
        fog: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    this.trails.frustumCulled = false;
    this.trails.visible = false;
    scene.add(this.trails);

    this.tracerGeo = tracerGeometry();
    this.tracerMat = new THREE.MeshBasicMaterial({
      map: streakTexture(),
      transparent: true,
      depthWrite: false,
      fog: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    this.chunkGeo = new THREE.BoxGeometry(0.03, 0.03, 0.03);
    this.planeGeo = new THREE.PlaneGeometry(1, 1);
    const decalMaterial = (map, opacity = 1) =>
      new THREE.MeshBasicMaterial({
        map,
        opacity,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -4,
      });
    this.splatMats = [11, 97, 555].map((seed) =>
      decalMaterial(tactical ? stainTexture(seed) : bloodTexture(seed, false)),
    );
    this.poolMat = tactical ? decalMaterial(stainTexture(43, true)) : this.splatMats[0];
    this.woundMats = [23, 321, 77].map((seed) => decalMaterial(woundTexture(seed, false)));
    this.exitMats = [51, 408].map((seed) => decalMaterial(woundTexture(seed, true)));
    this.drips = [];
    this.dripGeo = new THREE.PlaneGeometry(1, 1).translate(0, -0.5, 0);
    this.dripMat = new THREE.MeshBasicMaterial({
      color: 0x6e0509,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -5,
    });
    this.holeMat = decalMaterial(holeTexture(), 0.92);
    this.scorchMat = decalMaterial(scorchTexture(), 0.9);
    this.setLightBudget(DEFAULT_LIGHTS);
  }

  // Flash lights stay in the scene at zero intensity so firing never recompiles shaders.
  setLightBudget(count) {
    while (this.lights.length > count) {
      const entry = this.lights.pop();
      this.scene.remove(entry.light);
      entry.light.dispose();
    }
    while (this.lights.length < count) {
      const light = new THREE.PointLight(0xffffff, 0, 20, 2);
      this.scene.add(light);
      this.lights.push({ light, life: 0, max: 1, peak: 0 });
    }
  }

  light(point, color, intensity, distance, life) {
    let slot = null;
    for (const entry of this.lights) {
      if (!slot || entry.light.intensity < slot.light.intensity) {
        slot = entry;
      }
    }
    if (!slot || slot.light.intensity > intensity) {
      return;
    }
    slot.light.position.copy(point);
    slot.light.color.setHex(color);
    slot.light.distance = distance;
    slot.light.intensity = intensity;
    slot.peak = intensity;
    slot.life = slot.max = life;
  }

  animate(object, life, tick, ownsMaterial = true) {
    this.scene.add(object);
    tick(0, 0);
    this.anims.push({ object, life, tick, t: 0, ownsMaterial });
  }

  sprite(map, additive) {
    return new THREE.Sprite(
      new THREE.SpriteMaterial({
        map,
        transparent: true,
        depthWrite: false,
        fog: !additive,
        blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      }),
    );
  }

  tracer(from, target) {
    const length = from.distanceTo(target);
    if (length < 0.5) {
      return;
    }
    const mesh = new THREE.Mesh(this.tracerGeo, this.tracerMat);
    mesh.position.copy(from);
    mesh.lookAt(target);
    mesh.scale.set(TRACER_WIDTH_M, TRACER_WIDTH_M, 0.01);
    mesh.renderOrder = 3;
    this.scene.add(mesh);
    this.tracers.push({
      mesh,
      from: from.clone(),
      dir: target.clone().sub(from).normalize(),
      len: length,
      dist: 0,
      seg: Math.min(length, 5),
    });
  }

  smoke(origin, target) {
    const from = origin
      .clone()
      .lerp(target, Math.min(1.5 / Math.max(origin.distanceTo(target), 0.01), 0.5));
    const length = from.distanceTo(target);
    if (length < 0.5) {
      return;
    }
    const material = new THREE.MeshBasicMaterial({
      color: 0xe8ecef,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(this.tracerGeo, material);
    mesh.position.copy(from).lerp(target, 0.5);
    mesh.lookAt(target);
    mesh.scale.set(0.03, 0.03, length);
    this.scene.add(mesh);
    this.smokes.push({ mesh, life: 1.1, max: 1.1 });
  }

  debris(center, size) {
    const material = new THREE.MeshStandardMaterial({ color: 0x8a5a2b, roughness: 0.9 });
    for (let index = 0; index < 26; index++) {
      const mesh = new THREE.Mesh(this.chunkGeo, material);
      mesh.position.set(
        center.x + (Math.random() - 0.5) * size.x,
        center.y + (Math.random() - 0.5) * size.y,
        center.z + (Math.random() - 0.5) * size.z,
      );
      mesh.scale.set(rand(1, 4), rand(1, 3), rand(1, 5));
      mesh.rotation.set(rand(0, 6.28), rand(0, 6.28), rand(0, 6.28));
      mesh.castShadow = true;
      this.scene.add(mesh);
      this.drops.push({
        mesh,
        v: new THREE.Vector3(rand(-3, 3), rand(1, 5), rand(-3, 3)),
        spin: new THREE.Vector3(rand(-9, 9), rand(-9, 9), rand(-9, 9)),
        life: 1.4,
      });
    }
    this.dust(center, 6, Math.max(size.x, size.z) * 0.5, 0xa98a62);
  }

  dust(center, count, spread, color = 0xb3a892) {
    const tint = new THREE.Color(color);
    for (let index = 0; index < count; index++) {
      this.puffs.spawn({
        x: center.x + rand(-spread, spread),
        y: center.y + rand(-spread, spread) * 0.5,
        z: center.z + rand(-spread, spread),
        vx: rand(-0.8, 0.8),
        vy: rand(0.1, 0.7),
        vz: rand(-0.8, 0.8),
        drag: 1.5,
        life: rand(0.9, 1.6),
        size: rand(0.3, 0.6),
        sizeEnd: rand(1.1, 1.8),
        r: tint.r,
        g: tint.g,
        b: tint.b,
        alpha: 0.4,
        fadeIn: 0.1,
      });
    }
  }

  explosion(point, size = 1) {
    const radius = 10 * size;
    const groundY = this.ground(point.x, point.z);
    const nearGround = Math.abs(point.y - groundY) < 1.2;

    this.light(point.clone().setY(point.y + 0.6), 0xffa040, 420 * size, 16 + 30 * size, 0.45);

    const core = this.sprite(glowTexture(), true);
    core.position.copy(point);
    core.renderOrder = 4;
    this.animate(core, 0.16, (progress) => {
      core.scale.setScalar(radius * (1.2 + progress * 1.6));
      core.material.opacity = 1 - progress;
      core.material.color.setRGB(1, 0.86, 0.6);
    });

    for (let index = 0; index < 9; index++) {
      const fire = this.sprite(puffTexture(), true);
      const offset = new THREE.Vector3(rand(-1, 1), rand(-0.2, 1), rand(-1, 1)).multiplyScalar(
        radius * 0.28,
      );
      const origin = point.clone().add(offset);
      const end = radius * rand(0.75, 1.25);
      const rise = rand(0.6, 2.2) * Math.sqrt(size);
      const spin = rand(-0.8, 0.8);
      fire.material.rotation = rand(0, 6.28);
      fire.renderOrder = 4;
      this.animate(fire, rand(0.45, 0.8), (progress, deltaTime) => {
        const ease = 1 - (1 - progress) ** 3;
        fire.position.copy(origin).addScaledVector(offset, ease * 0.9);
        fire.position.y += rise * progress;
        fire.scale.setScalar(end * (0.3 + 0.7 * ease));
        fire.material.rotation += spin * deltaTime;
        if (progress < 0.3) {
          fire.material.color.lerpColors(FIRE_RAMP[0], FIRE_RAMP[1], progress / 0.3);
        } else {
          fire.material.color.lerpColors(FIRE_RAMP[1], FIRE_RAMP[2], (progress - 0.3) / 0.7);
        }
        fire.material.opacity = (1 - progress) ** 1.4;
      });
    }

    for (let index = 0; index < 8; index++) {
      const smoke = this.sprite(puffTexture(), false);
      const offset = new THREE.Vector3(rand(-1, 1), rand(0, 1), rand(-1, 1)).multiplyScalar(
        radius * 0.34,
      );
      const origin = point.clone().add(offset);
      const end = radius * rand(1.0, 1.5);
      const rise = rand(0.7, 1.7);
      const spin = rand(-0.25, 0.25);
      const shade = rand(0.09, 0.2);
      smoke.material.rotation = rand(0, 6.28);
      smoke.renderOrder = 1;
      this.animate(smoke, rand(2.8, 4.4) * (0.75 + 0.25 * size), (progress, deltaTime) => {
        const ease = 1 - (1 - progress) ** 2.5;
        smoke.position.copy(origin).addScaledVector(offset, ease * 0.5);
        smoke.position.y += rise * progress * (2 + size * 2);
        smoke.scale.setScalar(end * (0.35 + 0.65 * ease));
        smoke.material.rotation += spin * deltaTime;
        const warm = Math.max(0, 1 - progress * 5);
        smoke.material.color.setRGB(
          shade + warm * 0.5 + progress * 0.12,
          shade + warm * 0.2 + progress * 0.12,
          shade + progress * 0.12,
        );
        smoke.material.opacity = 0.78 * Math.min(1, progress / 0.08) * (1 - progress) ** 1.3;
      });
    }

    const ring = new THREE.Mesh(
      this.planeGeo,
      new THREE.MeshBasicMaterial({
        map: ringTexture(),
        color: 0xffd9a8,
        transparent: true,
        depthWrite: false,
        fog: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(point.x, nearGround ? groundY + 0.06 : point.y, point.z);
    this.animate(ring, 0.38, (progress) => {
      ring.scale.setScalar(radius * (0.4 + 2.4 * (1 - (1 - progress) ** 2)));
      ring.material.opacity = 0.55 * (1 - progress) ** 2;
    });

    const speed = Math.sqrt(size);
    for (let index = 0; index < 34 + 44 * size; index++) {
      const angle = rand(0, Math.PI * 2);
      const lift = rand(-0.1, 1);
      const power = rand(8, 30) * speed;
      const flat = Math.sqrt(1 - Math.min(1, lift * lift));
      this.glow.spawn({
        x: point.x,
        y: point.y,
        z: point.z,
        vx: Math.cos(angle) * flat * power,
        vy: lift * power * 0.75 + 2,
        vz: Math.sin(angle) * flat * power,
        gravity: 14,
        drag: 1.1,
        life: rand(0.5, 1.4),
        size: rand(0.1, 0.2),
        sizeEnd: 0.03,
        r: SPARK.r,
        g: SPARK.g * rand(0.7, 1.2),
        b: SPARK.b,
        alpha: 1,
        fade: 0.6,
        trail: 0.045,
      });
    }
    for (let index = 0; index < 26 + 26 * size; index++) {
      const angle = rand(0, Math.PI * 2);
      const power = rand(4, 16) * speed;
      const shade = rand(0.08, 0.26);
      this.dots.spawn({
        x: point.x,
        y: point.y,
        z: point.z,
        vx: Math.cos(angle) * power,
        vy: rand(3, 15) * speed,
        vz: Math.sin(angle) * power,
        gravity: 18,
        drag: 0.4,
        life: rand(0.9, 1.9),
        size: rand(0.05, 0.14),
        sizeEnd: 0.04,
        r: shade,
        g: shade * 0.92,
        b: shade * 0.82,
        alpha: 1,
        fade: 0.3,
        land: true,
      });
    }
    if (nearGround) {
      for (let index = 0; index < 14; index++) {
        const angle = (index / 14) * Math.PI * 2 + rand(-0.2, 0.2);
        const power = rand(7, 13) * speed;
        this.puffs.spawn({
          x: point.x + Math.cos(angle) * 0.6,
          y: groundY + 0.25,
          z: point.z + Math.sin(angle) * 0.6,
          vx: Math.cos(angle) * power,
          vy: rand(0.2, 1),
          vz: Math.sin(angle) * power,
          drag: 3.2,
          life: rand(1.2, 2.2),
          size: 0.5,
          sizeEnd: rand(1.6, 2.6) * (0.6 + 0.4 * size),
          r: DUST.r * 0.8,
          g: DUST.g * 0.8,
          b: DUST.b * 0.8,
          alpha: 0.42,
          fadeIn: 0.08,
        });
      }
      const scorch = new THREE.Mesh(this.planeGeo, this.scorchMat);
      scorch.rotation.x = -Math.PI / 2;
      scorch.rotation.z = rand(0, 6.28);
      scorch.position.set(point.x, groundY + 0.015, point.z);
      scorch.scale.setScalar(radius * 0.95);
      this.addDecal(scorch);
    }
  }

  smokeCloud(particle, durMs) {
    const puffs = [];
    for (let index = 0; index < 34; index++) {
      const shade = rand(0.6, 0.8);
      const material = new THREE.SpriteMaterial({
        map: puffTexture(),
        color: new THREE.Color(shade * 0.97, shade, shade * 1.03),
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(material);
      const angle = Math.random() * Math.PI * 2;
      const distance = Math.sqrt(Math.random()) * 3.2;
      const off = new THREE.Vector3(
        Math.cos(angle) * distance,
        0.6 + Math.random() * 2.4,
        Math.sin(angle) * distance,
      );
      sprite.position.copy(particle).add(off);
      sprite.material.rotation = Math.random() * 6.28;
      this.scene.add(sprite);
      puffs.push({
        sp: sprite,
        off,
        size: 3 + Math.random() * 2.2,
        drift: (Math.random() - 0.5) * 0.3,
        phase: Math.random() * 6.28,
      });
    }
    (this.clouds ||= []).push({ p: particle.clone(), puffs, t: 0, dur: durMs / 1000 });
  }

  clearSmoke() {
    for (const cloud of this.clouds || []) {
      for (const puff of cloud.puffs) {
        this.scene.remove(puff.sp);
        puff.sp.material.dispose();
      }
    }
    this.clouds = [];
  }

  // Light and drifting smoke of a shot, without the flash sprite (the viewmodel draws its own).
  muzzleLight(point, size = 0.35) {
    this.light(point, 0xffb060, 34 * size, 6 + 26 * size, 0.07);
    if (size < 0.2) {
      return;
    }
    this.puffs.spawn({
      x: point.x,
      y: point.y,
      z: point.z,
      vx: rand(-0.15, 0.15),
      vy: rand(0.15, 0.45),
      vz: rand(-0.15, 0.15),
      drag: 1,
      life: rand(0.5, 0.9),
      size: 0.08,
      sizeEnd: rand(0.3, 0.5) * (size / 0.35),
      r: 0.75,
      g: 0.75,
      b: 0.77,
      alpha: 0.2,
      fadeIn: 0.1,
    });
  }

  flash(point, size = 0.35) {
    const star = this.sprite(muzzleTexture(), true);
    star.position.copy(point);
    star.material.rotation = rand(0, 6.28);
    star.renderOrder = 4;
    const scale = size * rand(1.5, 2.2);
    this.animate(star, 0.055, (progress) => {
      star.scale.setScalar(scale * (0.75 + progress * 0.5));
      star.material.opacity = 1 - progress * 0.6;
    });
    this.muzzleLight(point, size);
  }

  gib(object, velocity, spin, owner = null, { clean = false, life = 600 } = {}) {
    this.scene.add(object);
    (this.gibs ||= []).push({
      obj: object,
      v: velocity,
      spin,
      owner,
      clean,
      bleed: clean ? 0 : 1.6,
      acc: 0,
      landed: false,
      life,
    });
  }

  // Fairy lights burst off a Christmas tree where blood would spray from anyone else.
  twinkle(point, count = 4, owner = null, power = 1) {
    for (let index = 0; index < count; index++) {
      const bulb = new THREE.Mesh(BULB_GEO, BULB_MATS[index % BULB_MATS.length]);
      bulb.position.copy(point);
      this.gib(
        bulb,
        new THREE.Vector3(rand(-2.5, 2.5) * power, rand(1.5, 4.5) * power, rand(-2.5, 2.5) * power),
        new THREE.Vector3(rand(-10, 10), rand(-10, 10), rand(-10, 10)),
        owner,
        { clean: true, life: BULB_LIFE_S },
      );
    }
    const bulbs = this.gibs.filter((gib) => gib.obj.geometry === BULB_GEO);
    for (const extra of bulbs.slice(0, Math.max(0, bulbs.length - MAX_BULBS))) {
      this.scene.remove(extra.obj);
      this.gibs.splice(this.gibs.indexOf(extra), 1);
    }
  }

  removeGibsOf(owner) {
    this.gibs = (this.gibs || []).filter((gib) => {
      if (gib.owner !== owner) {
        return true;
      }
      this.scene.remove(gib.obj);
      return false;
    });
  }

  clearGibs() {
    for (const gib of this.gibs || []) {
      this.scene.remove(gib.obj);
    }
    this.gibs = [];
  }

  bloodSplat(point, normal, size = 0.5, velocity) {
    const vector = new THREE.Vector3(normal[0], normal[1], normal[2]);
    const mesh = new THREE.Mesh(
      this.planeGeo,
      this.splatMats[Math.floor(Math.random() * this.splatMats.length)],
    );
    mesh.position.copy(point).addScaledVector(vector, 0.014);
    mesh.lookAt(point.clone().add(vector));
    mesh.rotateZ(Math.random() * Math.PI * 2);
    mesh.scale.setScalar(size * (0.7 + Math.random() * 0.6));
    if (this.tactical && velocity) {
      // Align local X with the horizontal component of impact velocity.
      mesh.rotation.set(-Math.PI / 2, 0, -Math.atan2(velocity.vz, velocity.vx));
      const stretch =
        1 + Math.min(1.6, Math.hypot(velocity.vx, velocity.vz) / (0.5 + Math.abs(velocity.vy)));
      mesh.scale.x *= stretch;
      mesh.scale.y /= stretch;
    }
    this.addDecal(mesh);
  }

  // A bullet hole on a body part, with blood that runs down from it. Exit wounds are bigger and
  // messier. Extra meshes it creates are listed in userData.extras so the owner can remove them.
  wound(parent, localPoint, localNormal, { exit = false } = {}) {
    const mats = exit ? this.exitMats : this.woundMats;
    const mesh = new THREE.Mesh(this.planeGeo, mats[Math.floor(Math.random() * mats.length)]);
    mesh.position.copy(localPoint).addScaledVector(localNormal, 0.006);
    mesh.lookAt(mesh.position.clone().add(localNormal));
    mesh.scale.setScalar(exit ? rand(0.2, 0.27) : rand(0.12, 0.16));
    mesh.userData.extras = [];
    if (Math.abs(localNormal.y) < 0.7) {
      const drip = new THREE.Mesh(this.dripGeo, this.dripMat);
      drip.position.copy(localPoint).addScaledVector(localNormal, 0.0075);
      drip.quaternion.copy(mesh.quaternion);
      drip.scale.set(rand(0.012, 0.022), 0.001, 1);
      drip.userData.wound = true;
      parent.add(drip);
      mesh.userData.extras.push(drip);
      this.drips.push({ mesh: drip, t: 0, length: rand(0.08, 0.2) * (exit ? 1.4 : 1) });
    }
    mesh.rotateZ(Math.random() * Math.PI * 2);
    parent.add(mesh);
    return mesh;
  }

  // Blood thrown outward from a point: droplets that stain the floor where they land, and mist.
  bloodBurst(point, power = 1) {
    for (let index = 0; index < 3; index++) {
      this.puffs.spawn({
        x: point.x,
        y: point.y,
        z: point.z,
        vx: rand(-1, 1) * power,
        vy: rand(0, 1.4) * power,
        vz: rand(-1, 1) * power,
        drag: 2.2,
        life: rand(0.4, 0.7),
        size: 0.2,
        sizeEnd: rand(0.9, 1.4) * power,
        r: BLOOD_MIST.r,
        g: BLOOD_MIST.g,
        b: BLOOD_MIST.b,
        alpha: 0.55,
      });
    }
    for (let index = 0; index < 46 * power; index++) {
      const angle = rand(0, Math.PI * 2);
      const speed = rand(1, 6.5) * power;
      this.bloodDrop(
        point,
        Math.cos(angle) * speed,
        rand(1, 6) * power,
        Math.sin(angle) * speed,
        2.4,
        0.6,
        rand(0.25, 0.6),
      );
    }
  }

  gush(source, duration = 1.5, power = 1) {
    this.gushes.push({ source, t: duration, acc: 0, power });
  }

  bloodDrop(point, velocityX, velocityY, velocityZ, life, splat = 0.25, splatSize = 0.2) {
    this.dots.spawn({
      x: point.x,
      y: point.y,
      z: point.z,
      vx: velocityX,
      vy: velocityY,
      vz: velocityZ,
      gravity: 9.8,
      life,
      size: rand(0.035, 0.06),
      sizeEnd: 0.035,
      r: BLOOD.r,
      g: BLOOD.g,
      b: BLOOD.b,
      alpha: 1,
      fade: 0.15,
      land: true,
      blood: true,
      splat,
      splatSize,
    });
  }

  pool(point) {
    const mesh = new THREE.Mesh(this.planeGeo, this.poolMat);
    mesh.position.set(point.x, point.y + 0.012, point.z);
    mesh.rotation.x = -Math.PI / 2;
    mesh.rotation.z = Math.random() * Math.PI * 2;
    mesh.scale.setScalar(0.05);
    this.addDecal(mesh);
    this.pools.push({ mesh: mesh, t: 0, size: 1.4 + Math.random() * 0.5 });
  }

  endAnim(anim) {
    this.scene.remove(anim.object);
    if (anim.ownsMaterial) {
      anim.object.material.dispose();
    }
  }

  clear() {
    for (const list of [
      this.decals,
      this.tracers.map((tracer) => tracer.mesh),
      this.drops.map((drop) => drop.mesh),
      this.smokes.map((smoke) => smoke.mesh),
    ]) {
      for (const mesh of list) {
        this.scene.remove(mesh);
      }
    }
    for (const smoke of this.smokes) {
      smoke.mesh.material.dispose();
    }
    for (const anim of this.anims) {
      this.endAnim(anim);
    }
    for (const entry of this.lights) {
      entry.light.intensity = 0;
      entry.life = 0;
    }
    this.glow.clear();
    this.puffs.clear();
    this.dots.clear();
    this.trails.visible = false;
    this.decals = [];
    this.tracers = [];
    this.drops = [];
    this.smokes = [];
    this.anims = [];
    this.pools = [];
    this.gushes = [];
    this.drips = [];
  }

  clearDecalsIn(min, max, pad = 0.05) {
    this.decals = this.decals.filter((decal) => {
      const position = decal.position;
      const inside =
        position.x > min[0] - pad &&
        position.x < max[0] + pad &&
        position.y > min[1] - pad &&
        position.y < max[1] + pad &&
        position.z > min[2] - pad &&
        position.z < max[2] + pad;
      if (inside) {
        this.scene.remove(decal);
      }
      return !inside;
    });
  }

  addDecal(mesh) {
    this.scene.add(mesh);
    this.decals.push(mesh);
    if (this.decals.length > MAX_DECALS) {
      this.scene.remove(this.decals.shift());
    }
  }

  impact(point, normal, kind = 'w') {
    const vector = new THREE.Vector3(normal[0], normal[1], normal[2]);
    if (kind === 'p') {
      this.puffs.spawn({
        x: point.x,
        y: point.y,
        z: point.z,
        vx: rand(-0.3, 0.3),
        vy: rand(0, 0.4),
        vz: rand(-0.3, 0.3),
        drag: 2,
        life: rand(0.28, 0.42),
        size: 0.1,
        sizeEnd: rand(0.4, 0.6),
        r: BLOOD_MIST.r,
        g: BLOOD_MIST.g,
        b: BLOOD_MIST.b,
        alpha: 0.6,
      });
      for (let index = 0; index < 7; index++) {
        this.dots.spawn({
          x: point.x,
          y: point.y,
          z: point.z,
          vx: vector.x * rand(1, 2.5) + rand(-1.6, 1.6),
          vy: vector.y * rand(1, 2.5) + rand(-0.4, 1.8),
          vz: vector.z * rand(1, 2.5) + rand(-1.6, 1.6),
          gravity: 9,
          // The first few travel far enough to mark the floor.
          life: index < 3 ? 1.6 : rand(0.3, 0.55),
          size: rand(0.03, 0.06),
          sizeEnd: 0.02,
          r: BLOOD.r,
          g: BLOOD.g,
          b: BLOOD.b,
          alpha: 1,
          fade: 0.4,
          land: index < 3,
          blood: index < 3,
        });
      }
      return;
    }

    this.glow.spawn({
      x: point.x + vector.x * 0.03,
      y: point.y + vector.y * 0.03,
      z: point.z + vector.z * 0.03,
      vx: 0,
      vy: 0,
      vz: 0,
      life: 0.07,
      size: rand(0.22, 0.36),
      sizeEnd: 0.1,
      r: 1,
      g: 0.8,
      b: 0.5,
      alpha: 0.9,
    });
    const sparks = 3 + Math.floor(Math.random() * 4);
    for (let index = 0; index < sparks; index++) {
      const power = rand(2.5, 7);
      this.glow.spawn({
        x: point.x,
        y: point.y,
        z: point.z,
        vx: vector.x * power + rand(-2.4, 2.4),
        vy: vector.y * power + rand(-1.2, 3),
        vz: vector.z * power + rand(-2.4, 2.4),
        gravity: 11,
        life: rand(0.14, 0.4),
        size: rand(0.04, 0.07),
        sizeEnd: 0.015,
        r: SPARK.r,
        g: SPARK.g * rand(0.75, 1.25),
        b: SPARK.b,
        alpha: 1,
        fade: 0.5,
        trail: 0.035,
      });
    }
    for (let index = 0; index < 2; index++) {
      const push = rand(0.5, 1.3);
      const tone = rand(0.8, 1.05);
      this.puffs.spawn({
        x: point.x + vector.x * 0.06,
        y: point.y + vector.y * 0.06,
        z: point.z + vector.z * 0.06,
        vx: vector.x * push + rand(-0.25, 0.25),
        vy: vector.y * push + rand(0, 0.35),
        vz: vector.z * push + rand(-0.25, 0.25),
        drag: 2.6,
        life: rand(0.55, 1),
        size: rand(0.1, 0.16),
        sizeEnd: rand(0.5, 0.85),
        r: DUST.r * tone,
        g: DUST.g * tone,
        b: DUST.b * tone,
        alpha: 0.42,
        fadeIn: 0.06,
      });
    }
    for (let index = 0; index < 4; index++) {
      const power = rand(1, 3.2);
      this.dots.spawn({
        x: point.x,
        y: point.y,
        z: point.z,
        vx: vector.x * power + rand(-1.3, 1.3),
        vy: vector.y * power + rand(-0.2, 2),
        vz: vector.z * power + rand(-1.3, 1.3),
        gravity: 11,
        life: rand(0.35, 0.7),
        size: rand(0.02, 0.045),
        sizeEnd: 0.02,
        r: CHIP.r,
        g: CHIP.g,
        b: CHIP.b,
        alpha: 1,
        fade: 0.3,
      });
    }
    if (vector.lengthSq() > 0.5) {
      const decal = new THREE.Mesh(this.planeGeo, this.holeMat);
      decal.position.copy(point).addScaledVector(vector, 0.012);
      decal.lookAt(point.clone().add(vector));
      decal.rotateZ(rand(0, 6.28));
      decal.scale.setScalar(rand(0.15, 0.21));
      this.addDecal(decal);
    }
  }

  updateTrails() {
    const positions = this.trailPositions;
    const colors = this.trailColors;
    let count = 0;
    for (const particle of this.glow.items) {
      if (!particle.trail || count >= this.trailCapacity) {
        continue;
      }
      const span = Math.min(particle.trail, particle.t);
      const glow = (1 - particle.t / particle.life) ** (particle.fade ?? 1);
      const offset = count * 6;
      positions[offset] = particle.x;
      positions[offset + 1] = particle.y;
      positions[offset + 2] = particle.z;
      positions[offset + 3] = particle.x - particle.vx * span;
      positions[offset + 4] = particle.y - particle.vy * span;
      positions[offset + 5] = particle.z - particle.vz * span;
      colors[offset] = particle.r * glow;
      colors[offset + 1] = particle.g * glow;
      colors[offset + 2] = particle.b * glow;
      colors[offset + 3] = colors[offset + 4] = colors[offset + 5] = 0;
      count++;
    }
    const geometry = this.trails.geometry;
    geometry.setDrawRange(0, count * 2);
    this.trails.visible = count > 0;
    if (count) {
      geometry.attributes.position.needsUpdate = true;
      geometry.attributes.color.needsUpdate = true;
    }
  }

  update(deltaTime) {
    this.bulbT = (this.bulbT || 0) + deltaTime;
    blinkLights(BULB_MATS, this.bulbT);
    for (let index = (this.gibs || []).length - 1; index >= 0; index--) {
      const gib = this.gibs[index];
      gib.life -= deltaTime;
      const object = gib.obj;
      if (!gib.landed) {
        gib.v.y -= 18 * deltaTime;
        object.position.addScaledVector(gib.v, deltaTime);
        object.rotation.x += gib.spin.x * deltaTime;
        object.rotation.y += gib.spin.y * deltaTime;
        object.rotation.z += gib.spin.z * deltaTime;
        const groundY = this.ground(object.position.x, object.position.z) + 0.08;
        if (object.position.y < groundY) {
          object.position.y = groundY;
          if (this.tactical && !gib.clean && gib.v.y < -2) {
            this.bloodSplat(
              new THREE.Vector3(object.position.x, groundY - 0.08, object.position.z),
              [0, 1, 0],
              Math.min(0.65, -gib.v.y * 0.07),
              { vx: gib.v.x, vy: gib.v.y, vz: gib.v.z },
            );
          }
          gib.v.y = Math.abs(gib.v.y) * 0.25;
          gib.v.x *= 0.55;
          gib.v.z *= 0.55;
          gib.spin.multiplyScalar(0.5);
          if (Math.hypot(gib.v.x, gib.v.y, gib.v.z) < 0.8) {
            gib.landed = true;
          }
          if (gib.landed && !gib.clean) {
            this.pool(new THREE.Vector3(object.position.x, groundY - 0.08, object.position.z));
          }
        }
      }
      if (gib.bleed > 0) {
        gib.bleed -= deltaTime;
        gib.acc += deltaTime * 40;
        while (gib.acc >= 1) {
          gib.acc -= 1;
          this.bloodDrop(object.position, rand(-0.6, 0.6), rand(0, 1.2), rand(-0.6, 0.6), 1.4);
        }
      }
      if (gib.life <= 0) {
        this.scene.remove(object);
        this.gibs.splice(index, 1);
      }
    }
    for (let index = (this.clouds || []).length - 1; index >= 0; index--) {
      const cloud = this.clouds[index];
      cloud.t += deltaTime;
      const grow = Math.min(1, cloud.t / 1.2);
      const fade = Math.min(1, Math.max(0, (cloud.dur - cloud.t) / 2.5));
      for (const puff of cloud.puffs) {
        const breathe = 1 + Math.sin(cloud.t * 0.7 + puff.phase) * 0.05;
        puff.sp.scale.setScalar(puff.size * (0.3 + 0.7 * grow) * breathe);
        puff.sp.position.set(
          cloud.p.x + puff.off.x * grow,
          cloud.p.y + puff.off.y * (0.5 + 0.5 * grow),
          cloud.p.z + puff.off.z * grow,
        );
        puff.sp.material.rotation += puff.drift * deltaTime;
        puff.sp.material.opacity = 0.92 * Math.min(1, cloud.t / 0.6) * fade;
      }
      if (cloud.t >= cloud.dur) {
        for (const puff of cloud.puffs) {
          this.scene.remove(puff.sp);
          puff.sp.material.dispose();
        }
        this.clouds.splice(index, 1);
      }
    }
    for (let index = this.drips.length - 1; index >= 0; index--) {
      const drip = this.drips[index];
      drip.t += deltaTime;
      if (!drip.mesh.parent || drip.t > 2.5) {
        this.drips.splice(index, 1);
        continue;
      }
      drip.mesh.scale.y = drip.length * (1 - (1 - Math.min(1, drip.t / 2.5)) ** 2);
    }
    for (let index = this.anims.length - 1; index >= 0; index--) {
      const anim = this.anims[index];
      anim.t += deltaTime;
      if (anim.t >= anim.life) {
        this.endAnim(anim);
        this.anims.splice(index, 1);
        continue;
      }
      anim.tick(anim.t / anim.life, deltaTime);
    }
    for (const entry of this.lights) {
      if (entry.life > 0) {
        entry.life = Math.max(0, entry.life - deltaTime);
        entry.light.intensity = entry.peak * (entry.life / entry.max) ** 2;
      }
    }
    for (let index = this.gushes.length - 1; index >= 0; index--) {
      const gush = this.gushes[index];
      gush.t -= deltaTime;
      if (gush.t <= 0) {
        this.gushes.splice(index, 1);
        continue;
      }
      gush.acc += deltaTime * 90 * gush.power * Math.min(1, gush.t);
      const source = gush.source();
      while (gush.acc >= 1 && source) {
        gush.acc -= 1;
        const spread = (0.5 + gush.power * 0.5) * 0.8;
        this.bloodDrop(
          source,
          rand(-spread, spread),
          rand(1.2, 2.8) * (0.5 + gush.power * 0.5),
          rand(-spread, spread),
          1.6,
        );
      }
    }
    for (let index = this.drops.length - 1; index >= 0; index--) {
      const drop = this.drops[index];
      drop.life -= deltaTime;
      drop.v.y -= 9.8 * deltaTime;
      drop.mesh.position.addScaledVector(drop.v, deltaTime);
      drop.mesh.rotation.x += drop.spin.x * deltaTime;
      drop.mesh.rotation.y += drop.spin.y * deltaTime;
      drop.mesh.rotation.z += drop.spin.z * deltaTime;
      const groundY = this.ground(drop.mesh.position.x, drop.mesh.position.z);
      if (drop.mesh.position.y <= groundY + 0.01 || drop.life <= 0) {
        this.scene.remove(drop.mesh);
        this.drops.splice(index, 1);
      }
    }
    for (let index = this.pools.length - 1; index >= 0; index--) {
      const pool = this.pools[index];
      pool.t += deltaTime;
      const spread = Math.min(1, pool.t / 3);
      pool.mesh.scale.setScalar(0.05 + (pool.size - 0.05) * spread ** 0.6);
      if (this.tactical) {
        pool.mesh.scale.y *= 0.56 + 0.23 * spread;
      }
      if (pool.t > 3) {
        this.pools.splice(index, 1);
      }
    }
    for (let index = this.smokes.length - 1; index >= 0; index--) {
      const smoke = this.smokes[index];
      smoke.life -= deltaTime;
      if (smoke.life <= 0) {
        this.scene.remove(smoke.mesh);
        smoke.mesh.material.dispose();
        this.smokes.splice(index, 1);
        continue;
      }
      const progress = smoke.life / smoke.max;
      smoke.mesh.material.opacity = 0.28 * progress * progress;
      const width = 0.02 + (1 - progress) * 0.05;
      smoke.mesh.scale.x = width;
      smoke.mesh.scale.y = width;
    }
    for (let index = this.tracers.length - 1; index >= 0; index--) {
      const tracer = this.tracers[index];
      tracer.dist += TRACER_SPEED * deltaTime;
      const head = Math.min(tracer.dist, tracer.len);
      const tail = Math.max(0, tracer.dist - tracer.seg);
      if (tail >= tracer.len) {
        this.scene.remove(tracer.mesh);
        this.tracers.splice(index, 1);
        continue;
      }
      tracer.mesh.position.copy(tracer.from).addScaledVector(tracer.dir, (head + tail) / 2);
      tracer.mesh.scale.z = Math.max(0.01, head - tail);
    }
    const ground = this.ground;
    this.glow.update(deltaTime, ground);
    this.puffs.update(deltaTime, ground);
    this.dots.update(deltaTime, ground, (particle) => {
      if (particle.blood && Math.random() < (particle.splat ?? 0.25)) {
        this.bloodSplat(
          new THREE.Vector3(particle.x, ground(particle.x, particle.z), particle.z),
          [0, 1, 0],
          particle.splatSize ?? 0.2,
          particle,
        );
      }
    });
    this.updateTrails();
  }
}
