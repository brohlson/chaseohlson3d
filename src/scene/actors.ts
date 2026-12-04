import * as THREE from 'three';
import { spring } from './jelly.ts';

interface Actor {
  readonly root: THREE.Group;
  readonly jelly: THREE.Group;
  readonly shadow: THREE.Sprite;
  readonly height: number;
  readonly aspect: number;
  readonly sway: ReturnType<typeof spring>;
  readonly squash: ReturnType<typeof spring>;
}

export function makeActor(model: THREE.Group, shadowMap: THREE.CanvasTexture): Actor {
  const bounds = new THREE.Box3().setFromObject(model);
  const size = bounds.getSize(new THREE.Vector3());
  const center = bounds.getCenter(new THREE.Vector3());
  model.position.set(-center.x, -bounds.min.y, -center.z);

  const jelly = new THREE.Group();
  jelly.matrixAutoUpdate = false;
  jelly.add(model);
  const root = new THREE.Group();
  root.add(jelly);
  const shadow = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: shadowMap, depthWrite: false, toneMapped: false }),
  );
  return {
    aspect: size.x / size.y,
    root,
    jelly,
    shadow,
    height: size.y,
    sway: spring(16, 4.3),
    squash: spring(21, 5.3),
  };
}

export function disposeModel(model: THREE.Group) {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  model.traverse((part) => {
    if (!(part instanceof THREE.Mesh)) return;
    geometries.add(part.geometry);
    const entries: THREE.Material[] = Array.isArray(part.material)
      ? part.material
      : [part.material];
    for (const material of entries) materials.add(material);
  });
  for (const geometry of geometries) geometry.dispose();
  for (const material of materials) material.dispose();
}

export function createShadowMap() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Could not create the shadows.');
  const shade = context.createRadialGradient(32, 32, 2, 32, 32, 32);
  shade.addColorStop(0, '#302d2259');
  shade.addColorStop(0.4, '#423a2a29');
  shade.addColorStop(1, '#423a2a00');
  context.fillStyle = shade;
  context.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(canvas);
}
