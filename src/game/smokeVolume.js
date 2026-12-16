import * as THREE from 'three';
import { CELL, GRID, smokePhase } from '../../shared/smoke.js';

function volumeTexture(data, size) {
  const texture = new THREE.Data3DTexture(data, size, size, size);
  texture.format = THREE.RedFormat;
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.unpackAlignment = 1;
  texture.needsUpdate = true;
  return texture;
}

let turbulence;
function noiseTexture() {
  if (!turbulence) {
    let seed = 9127;
    const bytes = Uint8Array.from(
      { length: 32 ** 3 },
      () => (seed = (seed * 16807) % 2147483647) % 256,
    );
    turbulence = volumeTexture(bytes, 32);
    turbulence.wrapS = turbulence.wrapT = turbulence.wrapR = THREE.RepeatWrapping;
  }
  return turbulence;
}

// Back-to-front view-space slices share one draw call. The depth test clips
// each slice against opaque scenery, including when the camera enters the fog.
export function smokeVolume(scene, origin, field, duration, quality) {
  const layers = quality === 'high' ? 32 : quality === 'low' ? 14 : 22;
  const geometry = new THREE.InstancedBufferGeometry();
  const quad = new THREE.PlaneGeometry(9.4, 9.4);
  geometry.index = quad.index;
  geometry.setAttribute('position', quad.attributes.position);
  geometry.instanceCount = layers;
  const density = volumeTexture(field, GRID);
  const uniforms = {
    density: { value: density },
    noiseMap: { value: noiseTexture() },
    age: { value: 0 },
    phase: { value: 0 },
    opacity: { value: 0 },
    spacing: { value: 9.4 / layers },
    width: { value: CELL * GRID },
  };
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms,
    vertexShader: `
    uniform float spacing;
    varying vec3 localPoint;
    void main(){
      vec3 slice=vec3(position.xy,-4.7+(float(gl_InstanceID)+0.5)*spacing);
      localPoint=transpose(mat3(viewMatrix))*slice;
      gl_Position=projectionMatrix*(modelViewMatrix*vec4(0.,0.,0.,1.)+vec4(slice,0.));
    }`,
    fragmentShader: `
    precision highp sampler3D;
    uniform sampler3D density, noiseMap;
    uniform float phase,age,spacing,width,opacity;
    varying vec3 localPoint;
    void main(){
      vec3 uvw=localPoint/width+0.5;
      float mass=texture(density,uvw).r;
      if(mass<0.001 || mass+phase<0.86)discard;
      vec3 drift=localPoint+vec3(.13,-.31,.06)*age;
      float billow=texture(noiseMap,drift*.029).r;
      float detail=texture(noiseMap,drift*.078+vec3(billow*.055,age*.016,0.)).r;
      float grain=texture(noiseMap,localPoint*.19-vec3(0.,age*.04,0.)).r;
      float cloud=mass+phase-1.+.34*(billow-.5)+.19*(detail-.5)+.075*(grain-.5);
      float extinction=smoothstep(-.055,.24,cloud)*opacity;
      float shadow=texture(density,uvw+vec3(-.04,.09,.025)).r;
      float light=clamp(.56+.105*localPoint.y+.43*(mass-shadow)+.34*(detail-.5)-.28*shadow,.08,1.);
      vec3 tint=mix(vec3(.067,.073,.082),vec3(.59,.565,.51),light);
      gl_FragColor=vec4(tint,1.-exp(-extinction*spacing*3.6));
      #include <colorspace_fragment>
    }`,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.copy(origin);
  mesh.position.y += 1.2;
  mesh.renderOrder = 3;
  scene.add(mesh);
  return {
    update(age) {
      uniforms.age.value = age;
      uniforms.phase.value = smokePhase(age, duration);
      uniforms.opacity.value = Math.min(1, age * 5, Math.max(0, duration - age) * 1.2);
    },
    dispose() {
      scene.remove(mesh);
      density.dispose();
      material.dispose();
      geometry.dispose();
    },
  };
}
