import * as T from '../vendor/three/three.module.min.js';

// Bake fixed meshes into material batches, retaining every articulated pivot.
// Selectable cards opt out so their raycast identity remains intact.
export function batchScene(root) {
  root.updateMatrixWorld(true);
  let before = 0, after = 0;
  root.traverse(o => { if (o.isMesh) before++; });
  function bake(anchor) {
    const batches = new Map(), inverse = anchor.matrixWorld.clone().invert();
    function collect(node) {
      for (const child of [...node.children]) {
        if (child.userData.noBatch) continue;
        if (child.userData.articulated) { bake(child); continue; }
        if (child.isMesh && !Array.isArray(child.material) && !Object.keys(child.userData).length) {
          const key = `${child.material.uuid}/${child.castShadow}/${child.receiveShadow}`;
          if (!batches.has(key)) batches.set(key, []);
          batches.get(key).push(child);
        } else if (!child.isMesh) collect(child);
      }
    }
    collect(anchor);
    for (const meshes of batches.values()) {
      if (meshes.length < 2) continue;
      const pieces = meshes.map(m => {
        const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
        return g.applyMatrix4(new T.Matrix4().multiplyMatrices(inverse, m.matrixWorld));
      });
      const geometry = new T.BufferGeometry();
      for (const name of ['position', 'normal', 'uv']) {
        if (!pieces.every(g => g.getAttribute(name))) continue;
        const length = pieces.reduce((n, g) => n + g.getAttribute(name).array.length, 0);
        const data = new Float32Array(length); let offset = 0;
        for (const g of pieces) { data.set(g.getAttribute(name).array, offset); offset += g.getAttribute(name).array.length; }
        geometry.setAttribute(name, new T.BufferAttribute(data, pieces[0].getAttribute(name).itemSize));
      }
      geometry.computeBoundingSphere();
      const merged = new T.Mesh(geometry, meshes[0].material);
      merged.castShadow = meshes[0].castShadow; merged.receiveShadow = meshes[0].receiveShadow;
      anchor.add(merged);
      meshes.forEach(m => m.removeFromParent()); pieces.forEach(g => g.dispose());
    }
  }
  bake(root);
  root.traverse(o => { if (o.isMesh) after++; });
  return { before, after };
}
