import * as THREE from 'three';
import { writeGlb } from './export-glb.mjs';

const bust = new THREE.Group();
bust.name = 'Chase';

function material(color, roughness = 0.73, metalness = 0) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

const skin = material(0xe3a283);
const earPink = material(0xc98266);
const beard = material(0x9d542d);
const hair = material(0x6b432b);
const hairLight = material(0xa06639);
const capFabric = material(0x242c32);
const capEdge = material(0x4b4e4d);
const frame = material(0x252e2b, 0.27);
const glass = material(0x394440, 0.17);
const glassGlint = material(0x67726b, 0.2);
const ivory = material(0xf8e9d3);
const foldedIvory = material(0xe7d2ba);
const tank = material(0x42443a);
const gold = material(0xc99542, 0.4, 0.34);
const sphere = new THREE.SphereGeometry(1, 32, 20);
const smooth = THREE.MathUtils.smoothstep;

function mesh(parent, name, geometry, finish, position = [0, 0, 0]) {
  const result = new THREE.Mesh(geometry, finish);
  result.name = name;
  result.position.set(...position);
  parent.add(result);
  return result;
}

function oval(parent, name, position, scale, finish) {
  const result = mesh(parent, name, sphere, finish, position);
  result.scale.set(...scale);
  return result;
}

function cutout(draw, depth, bevel) {
  const shape = new THREE.Shape();
  draw(shape);
  return new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 3,
    curveSegments: 14,
  });
}

function line(parent, name, points, radius, finish) {
  const path = new THREE.CatmullRomCurve3(points.map((point) => new THREE.Vector3(...point)));
  return mesh(parent, name, new THREE.TubeGeometry(path, 20, radius, 8), finish);
}

const shoulderWidth = 0.91;
const shoulderDepth = 0.43;
const shoulderHeight = 0.51;
const shoulderCenter = 0.24;
const shoulderOffset = -0.04;
const shoulders = new THREE.SphereGeometry(1, 86, 64);
const shoulderVertices = shoulders.attributes.position;

for (let index = 0; index < shoulderVertices.count; index++) {
  const x = shoulderVertices.getX(index) * shoulderWidth;
  const y = Math.max(0, shoulderCenter + shoulderVertices.getY(index) * shoulderHeight);
  const z = shoulderVertices.getZ(index) * shoulderDepth + shoulderOffset;
  shoulderVertices.setXYZ(index, x, y, z);
}
shoulders.computeVertexNormals();
mesh(bust, 'Smooth ivory overshirt', shoulders, ivory);

function shoulderFront(x, y) {
  const crossSection = 1 - (x / shoulderWidth) ** 2 - ((y - shoulderCenter) / shoulderHeight) ** 2;
  return shoulderOffset + shoulderDepth * Math.sqrt(Math.max(0, crossSection));
}

const openingWidth = (y) => 0.324 - y * 0.063 - Math.max(0, y - 0.48) * 0.21;
const scoop = (across) => 0.403 + across ** 2 * 0.078;

// Use the shoulder surface for both insets so their silhouettes stay smooth.
function chestInset(name, bottom, top, finish) {
  const geometry = new THREE.PlaneGeometry(2, 2, 40, 24);
  const points = geometry.attributes.position;
  for (let index = 0; index < points.count; index++) {
    const across = points.getX(index);
    const rise = (points.getY(index) + 1) / 2;
    const y = THREE.MathUtils.lerp(bottom(across), top(across), rise);
    const x = across * openingWidth(y);
    points.setXYZ(index, x, y, shoulderFront(x, y) + 0.003);
  }
  geometry.computeVertexNormals();
  mesh(bust, name, geometry, finish);
}

chestInset('Dark tank', () => 0.002, scoop, tank);
chestInset('Open neckline', scoop, (across) => 0.712 - across ** 2 * 0.078, skin);
oval(bust, 'Neck', [0, 0.79, -0.01], [0.312, 0.37, 0.302], skin);

for (const side of [-1, 1]) {
  const collar = cutout(
    (outline) => {
      outline.moveTo(0.255, 0.633);
      outline.quadraticCurveTo(0.366, 0.663, 0.488, 0.563);
      outline.quadraticCurveTo(0.451, 0.433, 0.364, 0.366);
      outline.quadraticCurveTo(0.35, 0.502, 0.255, 0.633);
    },
    0.016,
    0.009,
  );
  const positions = collar.attributes.position;
  for (let index = 0; index < positions.count; index++) {
    const x = positions.getX(index);
    const y = positions.getY(index);
    const z = shoulderFront(x, y) + positions.getZ(index) + 0.011;
    positions.setZ(index, z);
  }
  collar.computeVertexNormals();
  const lapel = mesh(bust, 'Relaxed collar', collar, foldedIvory);
  lapel.scale.x = side;
  const seam = [0.49, 0.38, 0.28, 0.16, 0.022].map((y) => {
    const x = openingWidth(y) + 0.005;
    return [side * x, y, shoulderFront(x, y) + 0.007];
  });
  line(bust, 'Overshirt edge', seam, 0.009, foldedIvory);
}
const chain = [
  [-0.252, 0.646],
  [-0.213, 0.539],
  [-0.118, 0.482],
  [0, 0.469],
  [0.113, 0.483],
  [0.201, 0.537],
  [0.254, 0.646],
];
line(
  bust,
  'Gold chain',
  chain.map(([x, y]) => [x, y, shoulderFront(x, y) + 0.013]),
  0.007,
  gold,
);

const head = new THREE.Group();
head.name = 'Head and accessories';
head.position.set(0, 1.56, 0.003);
head.rotation.z = 0.034;
bust.add(head);

const headGeometry = new THREE.SphereGeometry(1, 96, 64);
const vertices = headGeometry.attributes.position;
const colors = [];
const warmSkin = new THREE.Color(0xe4a282);
const cheekColor = new THREE.Color(0xdc9274);
const ginger = new THREE.Color(0xb36a3b);
const copper = new THREE.Color(0x8c472b);

for (let index = 0; index < vertices.count; index++) {
  const x = vertices.getX(index);
  const y = vertices.getY(index);
  const z = vertices.getZ(index);
  const edge = -0.33 + 0.39 * Math.abs(x) ** 1.5;
  const softStroke = Math.sin(Math.atan2(x, z) * 165 + Math.cos(y * 15) * 0.8);
  const face = smooth(z + 0.22 * Math.abs(x), -0.27, -0.16);
  const coverage = smooth(edge - y + softStroke * 0.011, -0.027, 0.031) * face;
  const shade = smooth(
    Math.sin(Math.atan2(x, z) * 51 + y * 3.4) * 0.35 + softStroke * 0.35 - y * 0.11,
    -0.53,
    0.58,
  );
  const color = warmSkin
    .clone()
    .lerp(cheekColor, smooth(Math.abs(x), 0.31, 0.83) * smooth(z, 0.35, 0.69) * 0.55);
  color.lerp(ginger.clone().lerp(copper, shade), coverage);
  colors.push(color.r, color.g, color.b);

  const jaw = 0.97 - 0.15 * smooth(-y, 0.24, 0.98);
  const roundedFace = z >= 0 ? z ** 0.73 : z;
  vertices.setXYZ(
    index,
    x * 0.55 * jaw,
    y * 0.687,
    roundedFace * 0.46 + coverage * 0.073 * smooth(z, -0.15, 0.68),
  );
}
headGeometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
headGeometry.computeVertexNormals();
mesh(
  head,
  'Sculpted face and beard',
  headGeometry,
  new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.84 }),
);

for (const side of [-1, 1]) {
  oval(head, 'Ear', [side * 0.494, -0.04, -0.043], [0.105, 0.17, 0.104], skin).rotation.z =
    side * -0.15;
  oval(head, 'Inner ear', [side * 0.553, -0.033, 0.027], [0.043, 0.086, 0.032], earPink);
  oval(
    head,
    'Hair behind cap',
    [side * 0.392, 0.122, -0.267],
    [0.14, 0.254, 0.213],
    hair,
  ).rotation.z = side * 0.18;
  const mustache = oval(
    head,
    'Ginger mustache',
    [side * 0.104, -0.197, 0.472],
    [0.139, 0.06, 0.063],
    beard,
  );
  mustache.rotation.z = side * -0.25;
}

oval(head, 'Nose bridge', [0, -0.03, 0.441], [0.096, 0.158, 0.115], skin);
oval(head, 'Nose tip', [0, -0.105, 0.521], [0.108, 0.067, 0.073], skin);
oval(head, 'Small smile', [0, -0.266, 0.496], [0.106, 0.028, 0.034], material(0x65372f));
oval(head, 'Smile highlight', [0.005, -0.257, 0.522], [0.071, 0.01, 0.011], ivory);

const lensOutline = (outline) => {
  outline.moveTo(-0.173, 0.031);
  outline.bezierCurveTo(-0.143, 0.1, 0.134, 0.111, 0.173, 0.043);
  outline.bezierCurveTo(0.189, -0.009, 0.147, -0.085, 0.068, -0.093);
  outline.bezierCurveTo(-0.05, -0.106, -0.152, -0.083, -0.173, 0.031);
};

for (const side of [-1, 1]) {
  const glasses = new THREE.Group();
  glasses.name = 'Wraparound sunglass lens';
  glasses.position.set(side * 0.214, 0.064, 0.469);
  glasses.rotation.y = side * 0.29;
  glasses.rotation.z = side * 0.035;
  head.add(glasses);
  mesh(glasses, 'Dark acetate frame', cutout(lensOutline, 0.033, 0.024), frame);
  const lens = mesh(
    glasses,
    'Smoky lens',
    cutout(lensOutline, 0.012, 0.009),
    glass,
    [0, 0.003, 0.051],
  );
  lens.scale.set(0.87, 0.77, 1);
  line(
    glasses,
    'Soft lens reflection',
    [
      [-0.103, 0.036, 0.072],
      [-0.064, 0.054, 0.073],
      [-0.012, 0.055, 0.073],
    ],
    0.005,
    glassGlint,
  );
  line(
    head,
    'Sunglass arm',
    [
      [side * 0.403, 0.088, 0.42],
      [side * 0.501, 0.094, 0.23],
      [side * 0.545, 0.071, 0.005],
      [side * 0.531, 0.005, -0.093],
    ],
    0.027,
    frame,
  );
}
line(
  head,
  'Sunglass bridge',
  [
    [-0.053, 0.072, 0.532],
    [0, 0.091, 0.55],
    [0.053, 0.072, 0.532],
  ],
  0.021,
  frame,
);

const cap = new THREE.Group();
cap.name = 'Dark baseball cap';
cap.position.set(0, 0.263, -0.065);
cap.rotation.x = -0.085;
cap.rotation.z = -0.055;
head.add(cap);
const crown = mesh(
  cap,
  'Cap crown',
  new THREE.SphereGeometry(1, 56, 28, 0, Math.PI * 2, 0, Math.PI / 2),
  capFabric,
);
crown.scale.set(0.566, 0.477, 0.589);
const band = mesh(
  cap,
  'Cap edge',
  new THREE.CylinderGeometry(0.566, 0.562, 0.057, 56),
  capFabric,
  [0, -0.013, 0],
);
band.scale.z = 1.041;
oval(cap, 'Cap button', [0, 0.478, 0.01], [0.055, 0.026, 0.052], capFabric);

const bill = cutout(
  (outline) => {
    outline.moveTo(-0.495, 0.21);
    outline.quadraticCurveTo(0, 0.389, 0.495, 0.21);
    outline.bezierCurveTo(0.463, 0.65, 0.36, 0.873, 0, 0.913);
    outline.bezierCurveTo(-0.36, 0.873, -0.463, 0.65, -0.495, 0.21);
  },
  0.029,
  0.015,
);
const billVertices = bill.attributes.position;
for (let index = 0; index < billVertices.count; index++) {
  const x = billVertices.getX(index);
  const y = billVertices.getY(index);
  const z = billVertices.getZ(index);
  billVertices.setXYZ(index, x, 0.067 - x * x * 0.42 - y * 0.105 - z, y);
}
bill.computeVertexNormals();
mesh(cap, 'Curved cap bill', bill, capFabric);
line(
  cap,
  'Bill piping',
  [
    [-0.457, -0.08, 0.43],
    [-0.36, -0.07, 0.705],
    [-0.2, -0.043, 0.856],
    [0, -0.031, 0.914],
    [0.2, -0.043, 0.856],
    [0.36, -0.07, 0.705],
    [0.457, -0.08, 0.43],
  ],
  0.009,
  capEdge,
);

for (const side of [-1, 1]) {
  line(
    cap,
    'Cap stitch line',
    [
      [side * 0.35, 0.012, 0.463],
      [side * 0.281, 0.282, 0.389],
      [side * 0.137, 0.43, 0.218],
      [0, 0.474, 0.039],
    ],
    0.006,
    capEdge,
  );
}

// Interlocking LA outline from the Dodgers mark used on Chase’s homepage.
const markOutside = [
  [110.426, 102.617],
  [110.426, 121.627],
  [102.004, 121.637],
  [83.726, 45.213],
  [56.91, 45.213],
  [38.666, 121.638],
  [32.306, 121.638],
  [32.306, 17.996],
  [46.333, 17.996],
  [46.333, 0],
  [0.72, 0.118],
  [0.72, 17.996],
  [13.933, 17.996],
  [13.933, 122.52],
  [0, 122.52],
  [0, 140.682],
  [34.108, 140.682],
  [27.925, 166.557],
  [14.063, 166.557],
  [14.063, 185.66],
  [61.419, 185.565],
  [61.419, 166.557],
  [48.086, 166.557],
  [53.986, 140.682],
  [86.66, 140.682],
  [92.583, 166.557],
  [79.24, 166.557],
  [79.24, 185.565],
  [126.596, 185.66],
  [126.584, 166.557],
  [112.734, 166.557],
  [106.564, 140.682],
  [129.494, 140.682],
  [129.494, 102.617],
];
const markHole = [
  [58.335, 121.637],
  [82.302, 121.637],
  [70.323, 69.344],
];
function drawMark(path, outline) {
  outline.forEach(([sourceX, sourceY], index) => {
    const x = (sourceX - 64.747) * 0.00112;
    const y = 0.225 + (92.83 - sourceY) * 0.00112;
    if (index === 0) path.moveTo(x, y);
    else path.lineTo(x, y);
  });
  path.closePath();
}
const markPath = new THREE.Shape();
const markCounter = new THREE.Path();
drawMark(markPath, markOutside);
drawMark(markCounter, markHole);
markPath.holes.push(markCounter);
const mark = new THREE.ExtrudeGeometry(markPath, { depth: 0.0025, bevelEnabled: false });
const markVertices = mark.attributes.position;
for (let index = 0; index < markVertices.count; index++) {
  const x = markVertices.getX(index);
  const y = markVertices.getY(index);
  const surface = 0.589 * Math.sqrt(1 - (x / 0.566) ** 2 - (y / 0.477) ** 2);
  markVertices.setZ(index, markVertices.getZ(index) + surface + 0.013);
}
mark.computeVertexNormals();
mesh(cap, 'White interlocking LA monogram', mark, ivory);

for (const side of [-1, 1]) {
  line(
    head,
    'Swept hair at temple',
    [
      [side * 0.462, 0.227, 0.153],
      [side * 0.5, 0.173, 0.079],
      [side * 0.507, 0.114, -0.014],
    ],
    0.016,
    hairLight,
  );
}

await writeGlb(bust, process.argv[2] ?? new URL('../../assets/models/chase.glb', import.meta.url));
