import * as THREE from 'three';
// Metres in vehicle space. The nose points down -Z and the landing plane is Y=0.
const V = (...xyz) => new THREE.Vector3(...xyz);
const skin = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.73,
  metalness: 0.21,
  side: THREE.DoubleSide,
});
const glazing = new THREE.MeshStandardMaterial({
  color: 0x345968,
  emissive: 0x08161c,
  roughness: 0.16,
  metalness: 0.32,
  transparent: true,
  opacity: 0.57,
  depthWrite: false,
});
const light = new THREE.MeshBasicMaterial({ vertexColors: true });
const black = 0x161e21,
  graphite = 0x303b3c,
  steel = 0x839190,
  rubber = 0x17191a;
const ivory = 0xe0ddbc,
  amber = 0xe4a642,
  red = 0xff4636,
  green = 0x50eba2;
const teams = [
  { base: 0xa18a60, dark: 0x695e45, panel: 0x8c7954, light: 0xb8a57b },
  { base: 0x61714d, dark: 0x364334, panel: 0x4d5f43, light: 0x81906a },
];

// Batch static triangles by material. Moving assemblies get their own local batch.
class Parts {
  positions = [];
  colors = [];
  add(shape, color) {
    const vertices = shape.getAttribute('position');
    const tint = new THREE.Color(color);
    for (let i = 0; i < (shape.index?.count ?? vertices.count); i++) {
      const j = shape.index ? shape.index.getX(i) : i;
      this.positions.push(vertices.getX(j), vertices.getY(j), vertices.getZ(j));
      this.colors.push(tint.r, tint.g, tint.b);
    }
    shape.dispose();
  }
  face(color, a, b, c, d) {
    const tint = new THREE.Color(color);
    for (const p of d ? [a, b, c, a, c, d] : [a, b, c]) {
      this.positions.push(...p);
      this.colors.push(tint.r, tint.g, tint.b);
    }
  }
  box(color, at, size, tilt = 0) {
    this.add(new THREE.BoxGeometry(...size).rotateX(tilt).translate(...at), color);
  }
  rod(color, a, b, r, end = r, n = 10) {
    const axis = V(...b).sub(V(...a));
    const middle = V(...a).lerp(V(...b), 0.5);
    const shape = new THREE.CylinderGeometry(end, r, axis.length(), n);
    shape.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), axis.normalize()));
    this.add(shape.translate(middle.x, middle.y, middle.z), color);
  }
  // Extrude an outline along its thickness, e.g. a fin or a swept wing.
  slab(color, points, offset) {
    const back = points.map((p) => p.map((v, i) => v + offset[i]));
    for (let i = 0; i < points.length; i++) {
      const j = (i + 1) % points.length;
      this.face(color, points[i], points[j], back[j], back[i]);
      if (i > 0 && j > 0) {
        this.face(color, points[0], points[i], points[j]);
        this.face(color, back[0], back[j], back[i]);
      }
    }
  }
  mesh(material = skin) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = mesh.receiveShadow = material === skin;
    return mesh;
  }
}

export {
  Parts,
  teams,
  black,
  graphite,
  steel,
  rubber,
  ivory,
  amber,
  red,
  green,
  light,
  glazing,
  skin,
};
