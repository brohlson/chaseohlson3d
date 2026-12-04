import * as THREE from 'three';
import { writeGlb } from './export-glb.mjs';

const bean = new THREE.Group();
bean.name = 'Bean';

function material(color, roughness = 0.7, options = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness, ...options });
}

const fur = material(0xd69043);
const cream = material(0xffedcd);
const earLining = material(0xbd765b);
const dark = material(0x241515, 0.27);
const mouth = material(0x431f23);
const tongue = material(0xf37e9c, 0.52);
const pink = material(0xf34a8a);
const rose = material(0xf278aa);
const gold = material(0xffd174, 0.4, { metalness: 0.24 });
const bright = material(0xfff9ec, 0.45);

function add(parent, name, geometry, finish, position) {
  const shape = new THREE.Mesh(geometry, finish);
  shape.name = name;
  shape.position.set(...position);
  parent.add(shape);
  return shape;
}

const orb = new THREE.SphereGeometry(1, 24, 16);

function oval(parent, name, position, size, finish) {
  const shape = add(parent, name, orb, finish, position);
  shape.scale.set(...size);
  return shape;
}

function sculptedOval(parent, name, position, size, pigment) {
  const geometry = new THREE.SphereGeometry(1, 52, 34);
  const vertices = geometry.attributes.position;
  const colors = [];
  for (let index = 0; index < vertices.count; index++) {
    const color = pigment(vertices.getX(index), vertices.getY(index), vertices.getZ(index));
    colors.push(color.r, color.g, color.b);
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const shape = add(
    parent,
    name,
    geometry,
    material(0xffffff, 0.78, { vertexColors: true }),
    position,
  );
  shape.scale.set(...size);
  return shape;
}

function softOutline(draw, thickness, bevel) {
  const outline = new THREE.Shape();
  draw(outline);
  return new THREE.ExtrudeGeometry(outline, {
    depth: thickness,
    bevelEnabled: true,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 3,
    curveSegments: 12,
  });
}

function curve(parent, name, points, radius, finish, endRadius = radius) {
  const path = new THREE.CatmullRomCurve3(points.map((point) => new THREE.Vector3(...point)));
  const segments = 36;
  const sides = 12;
  const geometry = new THREE.TubeGeometry(path, segments, radius, sides);
  const positions = geometry.attributes.position;
  for (let row = 0; row <= segments; row++) {
    const progress = row / segments;
    const center = path.getPointAt(progress);
    const scale = THREE.MathUtils.lerp(1, endRadius / radius, progress);
    for (let side = 0; side <= sides; side++) {
      const index = row * (sides + 1) + side;
      positions.setXYZ(
        index,
        center.x + (positions.getX(index) - center.x) * scale,
        center.y + (positions.getY(index) - center.y) * scale,
        center.z + (positions.getZ(index) - center.z) * scale,
      );
    }
  }
  geometry.computeVertexNormals();
  return add(parent, name, geometry, finish, [0, 0, 0]);
}

const red = new THREE.Color(0xd58b3c);
const amber = new THREE.Color(0xf2b969);
const ivory = new THREE.Color(0xffedcd);
const smooth = THREE.MathUtils.smoothstep;

sculptedOval(
  bean,
  'Sitting body and cream chest',
  [0, 0.65, -0.04],
  [0.66, 0.64, 0.61],
  (x, y, z) => {
    const bib = smooth(z - Math.abs(x) * 0.48, 0.25, 0.48);
    return red
      .clone()
      .lerp(amber, smooth(-y, 0, 0.9))
      .lerp(ivory, bib);
  },
);

curve(
  bean,
  'Curled tail',
  [
    [0.45, 0.33, -0.36],
    [0.76, 0.5, -0.51],
    [0.88, 0.8, -0.48],
    [0.79, 1.02, -0.4],
    [0.62, 1.04, -0.33],
    [0.51, 0.91, -0.32],
  ],
  0.162,
  fur,
  0.108,
);
oval(bean, 'Tail tip', [0.51, 0.91, -0.32], [0.108, 0.111, 0.112], fur);

for (const side of [-1, 1]) {
  oval(bean, 'Seated haunch', [side * 0.45, 0.32, -0.16], [0.285, 0.3, 0.36], fur);
  oval(bean, 'Rear paw', [side * 0.48, 0.13, 0.08], [0.208, 0.115, 0.24], cream);
  const leg = sculptedOval(
    bean,
    'Foreleg with cream sock',
    [side * 0.31, 0.46, 0.37],
    [0.16, 0.43, 0.185],
    (x, y) => {
      return ivory.clone().lerp(amber, smooth(y, -0.38, 0.12));
    },
  );
  leg.rotation.z = side * 0.12;
  oval(bean, 'Front paw', [side * 0.35, 0.123, 0.49], [0.174, 0.114, 0.252], cream);
}

const scarf = softOutline(
  (shape) => {
    shape.moveTo(-0.41, 0.16);
    shape.bezierCurveTo(-0.25, 0.04, 0.22, 0.04, 0.42, 0.15);
    shape.bezierCurveTo(0.37, -0.05, 0.14, -0.29, 0.035, -0.3);
    shape.bezierCurveTo(-0.09, -0.3, -0.34, -0.04, -0.41, 0.16);
  },
  0.04,
  0.023,
);
const scarfVertices = scarf.attributes.position;
for (let index = 0; index < scarfVertices.count; index++) {
  const x = scarfVertices.getX(index);
  const y = scarfVertices.getY(index);
  scarfVertices.setZ(index, scarfVertices.getZ(index) - x * x * 0.38 + y * 0.1);
}
scarf.computeVertexNormals();
add(bean, 'Pink bandana', scarf, rose, [0, 0.94, 0.575]);
curve(
  bean,
  'Bandana hem',
  [
    [-0.31, 0.974, 0.605],
    [-0.17, 0.805, 0.628],
    [0.03, 0.674, 0.624],
    [0.21, 0.817, 0.623],
    [0.33, 0.979, 0.599],
  ],
  0.011,
  pink,
);

function star(parent, name, position, radius, finish) {
  const geometry = softOutline(
    (shape) => {
      for (let point = 0; point < 10; point++) {
        const angle = Math.PI / 2 + (point * Math.PI) / 5;
        const size = point % 2 ? radius * 0.46 : radius;
        const x = Math.cos(angle) * size;
        const y = Math.sin(angle) * size;
        if (point === 0) shape.moveTo(x, y);
        else shape.lineTo(x, y);
      }
      shape.closePath();
    },
    0.012,
    0.004,
  );
  return add(parent, name, geometry, finish, position);
}

for (const [x, y, radius] of [
  [-0.17, 0.95, 0.047],
  [0.12, 0.96, 0.036],
  [0.015, 0.82, 0.057],
]) {
  star(bean, 'Bandana print', [x, y, 0.649 - x * x * 0.38 + (y - 0.94) * 0.1], radius, bright);
}

const head = new THREE.Group();
head.name = 'Head';
head.position.set(0, 1.48, 0.22);
head.rotation.z = -0.055;
bean.add(head);

sculptedOval(head, 'Head with Shiba cheek markings', [0, 0, 0], [0.66, 0.54, 0.54], (x, y, z) => {
  const brow = 0.06 + 0.2 * Math.abs(x);
  const cheek = smooth(brow - y, -0.07, 0.09) * smooth(z, -0.27, 0.06);
  const chin = smooth(-y, 0.49, 0.83);
  return red
    .clone()
    .lerp(amber, smooth(0.26 - y + z * 0.32, 0.1, 0.65))
    .lerp(ivory, Math.max(cheek, chin));
});

for (const side of [-1, 1]) {
  const ear = new THREE.Group();
  ear.name = 'Pricked ear';
  ear.position.set(side * 0.43, 0.29, -0.018);
  ear.rotation.z = side * -0.26;
  ear.rotation.y = side * 0.28;
  head.add(ear);
  add(
    ear,
    'Outer ear',
    softOutline(
      (outline) => {
        outline.moveTo(-0.165, -0.07);
        outline.quadraticCurveTo(-0.14, 0.16, -0.031, 0.387);
        outline.quadraticCurveTo(0.012, 0.48, 0.064, 0.395);
        outline.quadraticCurveTo(0.153, 0.248, 0.173, 0.034);
        outline.quadraticCurveTo(0.19, -0.12, -0.165, -0.07);
      },
      0.14,
      0.068,
    ),
    fur,
    [0, 0, -0.11],
  );
  add(
    ear,
    'Soft pink inner ear',
    softOutline(
      (outline) => {
        outline.moveTo(-0.115, 0.014);
        outline.quadraticCurveTo(-0.081, 0.179, -0.011, 0.328);
        outline.quadraticCurveTo(0.018, 0.376, 0.054, 0.29);
        outline.quadraticCurveTo(0.114, 0.136, 0.11, 0.039);
        outline.quadraticCurveTo(0.07, -0.041, -0.115, 0.014);
      },
      0.022,
      0.026,
    ),
    earLining,
    [0, 0, 0.094],
  );

  const eye = new THREE.Group();
  eye.name = 'Almond-shaped eye';
  eye.position.set(side * 0.255, 0.082, 0.487);
  eye.rotation.y = side * 0.36;
  eye.rotation.z = side * 0.26;
  head.add(eye);
  oval(eye, 'Eye', [0, 0, 0], [0.084, 0.052, 0.035], dark);
  oval(eye, 'Catchlight', [-0.02, 0.017, 0.031], [0.015, 0.012, 0.006], bright);
}

oval(head, 'Lower cream jaw', [0, -0.269, 0.39], [0.319, 0.174, 0.229], cream);
const smile = softOutline(
  (outline) => {
    outline.moveTo(-0.279, 0.05);
    outline.bezierCurveTo(-0.149, -0.007, 0.144, -0.007, 0.275, 0.068);
    outline.bezierCurveTo(0.234, -0.185, -0.185, -0.211, -0.279, 0.05);
  },
  0.035,
  0.022,
);
const smileVertices = smile.attributes.position;
for (let index = 0; index < smileVertices.count; index++) {
  const x = smileVertices.getX(index);
  smileVertices.setZ(index, smileVertices.getZ(index) - x * x * 1.1);
}
smile.computeVertexNormals();
add(head, 'Open grin', smile, mouth, [0, -0.217, 0.59]);
oval(head, 'Left cream muzzle', [-0.119, -0.139, 0.531], [0.211, 0.132, 0.165], cream).rotation.z =
  0.12;
oval(head, 'Right cream muzzle', [0.119, -0.139, 0.531], [0.211, 0.132, 0.165], cream).rotation.z =
  -0.12;
oval(head, 'Tongue', [0.033, -0.323, 0.631], [0.098, 0.121, 0.038], tongue).rotation.x = -0.44;
oval(head, 'Shiny black nose', [0, -0.089, 0.674], [0.113, 0.068, 0.061], dark);
oval(head, 'Nose glint', [-0.028, -0.06, 0.725], [0.033, 0.009, 0.006], material(0x7e5d59, 0.45));

const hat = new THREE.Group();
hat.name = 'Pink cowboy hat';
hat.position.set(0.035, 0.44, 0.005);
hat.rotation.z = -0.083;
hat.rotation.x = -0.08;
head.add(hat);

const brim = new THREE.CylinderGeometry(1, 1, 0.047, 64, 1);
const brimVertices = brim.attributes.position;
for (let index = 0; index < brimVertices.count; index++) {
  const x = brimVertices.getX(index);
  const z = brimVertices.getZ(index);
  brimVertices.setXYZ(
    index,
    x * 0.53,
    brimVertices.getY(index) + 0.15 * x * x - 0.038 * z,
    z * 0.407,
  );
}
brim.computeVertexNormals();
add(hat, 'Curled felt brim', brim, pink, [0, 0, 0]);

const crown = new THREE.LatheGeometry(
  [
    [0, 0],
    [0.33, 0],
    [0.34, 0.045],
    [0.327, 0.15],
    [0.29, 0.27],
    [0.235, 0.343],
    [0.164, 0.37],
    [0.08, 0.375],
    [0, 0.371],
  ].map(([radius, height]) => new THREE.Vector2(radius, height)),
  56,
);
const crownVertices = crown.attributes.position;
for (let index = 0; index < crownVertices.count; index++) {
  const x = crownVertices.getX(index);
  const y = crownVertices.getY(index);
  const z = crownVertices.getZ(index);
  const crease = Math.exp((-x * x) / 0.007) * smooth(y, 0.17, 0.34) * 0.051;
  crownVertices.setXYZ(index, x, y - crease, z * 0.79);
}
crown.computeVertexNormals();
add(hat, 'Pinched felt crown', crown, pink, [0, 0.018, 0]);

const hatband = add(
  hat,
  'Dark hatband',
  new THREE.CylinderGeometry(0.332, 0.348, 0.057, 56),
  dark,
  [0, 0.077, 0],
);
hatband.scale.z = 0.79;
for (const angle of [-0.68, -0.34, 0, 0.34, 0.68]) {
  const x = 0.343 * Math.sin(angle);
  const z = 0.272 * Math.cos(angle);
  star(hat, 'Gold hatband star', [x, 0.078, z], 0.027, gold).rotation.y = angle;
}

await writeGlb(bean, process.argv[2] ?? new URL('../../assets/models/bean.glb', import.meta.url));
