import { writeFile } from 'node:fs/promises';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';

// GLTFExporter uses FileReader to assemble a GLB in the browser.
globalThis.FileReader ??= class {
  async readAsArrayBuffer(blob) {
    this.result = await blob.arrayBuffer();
    this.onloadend?.();
  }
};

export async function writeGlb(model, output) {
  model.traverse((part) => {
    if (!part.isMesh) return;
    const normals = part.geometry.getAttribute('normal');
    for (let index = 0; index < normals.count; index++) {
      const length = Math.hypot(normals.getX(index), normals.getY(index), normals.getZ(index));
      if (length === 0) normals.setXYZ(index, 0, 1, 0);
    }
    part.geometry.normalizeNormals();
  });
  const buffer = await new GLTFExporter().parseAsync(model, { binary: true });
  await writeFile(output, new Uint8Array(buffer));
}
