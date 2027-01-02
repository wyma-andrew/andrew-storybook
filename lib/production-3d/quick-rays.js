import * as THREE from "three";

// Smaller meshes are tested as fast without a tree.
const WORTH_IT = 24;
const LEAF = 6;

/** Boxes around ever smaller groups of triangles, so a ray looks only at the ones it can meet. */
function treeOf({ index, attributes: { position } }) {
  const count = Math.floor((index ?? position).count / 3), corner = at => index ? index.getX(at) : at;
  const triangles = Array.from({ length: count }, (_, at) => {
    const points = [0, 1, 2].map(offset => new THREE.Vector3().fromBufferAttribute(position, corner(at * 3 + offset)));
    return { points, box: new THREE.Box3().setFromPoints(points) };
  });
  const split = items => {
    const box = new THREE.Box3();
    for (const item of items) box.union(item.box);
    // A flat box would lose a ray that grazes it.
    const node = { box: box.clone().expandByScalar(1e-4) };
    if (items.length <= LEAF) return { ...node, items };
    const size = box.getSize(new THREE.Vector3()), axis = size.x >= size.y && size.x >= size.z ? "x" : size.y >= size.z ? "y" : "z";
    items.sort((a, b) => a.box.min[axis] + a.box.max[axis] - b.box.min[axis] - b.box.max[axis]);
    return { ...node, children: [split(items.slice(0, items.length >> 1)), split(items.slice(items.length >> 1))] };
  };
  return split(triangles);
}

const sphere = new THREE.Sphere(), entry = new THREE.Vector3(), local = new THREE.Ray(), inverse = new THREE.Matrix4(), hit = new THREE.Vector3();

/**
 * Lets camera searches ask the same rays of detailed shapes many times. The hits are the ones three.js finds, with
 * their distance and point only. The geometry and material side must not change afterwards.
 */
export function quickenRays(root) {
  root.traverse(mesh => {
    if (!mesh.isMesh || mesh.isInstancedMesh || mesh.isSkinnedMesh || Array.isArray(mesh.material) || mesh.geometry.drawRange.count !== Infinity) return;
    const { geometry, material } = mesh;
    if ((geometry.index ?? geometry.attributes.position).count / 3 < WORTH_IT) return;
    let tree;
    mesh.raycast = (raycaster, intersects) => {
      if (!geometry.boundingSphere) geometry.computeBoundingSphere();
      sphere.copy(geometry.boundingSphere).applyMatrix4(mesh.matrixWorld);
      const { ray, near, far } = raycaster;
      if (!sphere.containsPoint(ray.origin) && (!ray.intersectSphere(sphere, entry) || ray.origin.distanceTo(entry) > far)) return;
      tree ??= treeOf(geometry);
      local.copy(ray).applyMatrix4(inverse.copy(mesh.matrixWorld).invert());
      const visit = node => {
        if (!local.intersectsBox(node.box)) return;
        if (node.children) return void node.children.forEach(visit);
        for (const { points: [a, b, c] } of node.items) {
          if (!(material.side === THREE.BackSide ? local.intersectTriangle(c, b, a, true, hit) : local.intersectTriangle(a, b, c, material.side === THREE.FrontSide, hit))) continue;
          const point = hit.clone().applyMatrix4(mesh.matrixWorld), distance = ray.origin.distanceTo(point);
          if (distance >= near && distance <= far) intersects.push({ distance, point, object: mesh });
        }
      };
      visit(tree);
    };
  });
  return root;
}
