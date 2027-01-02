import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { disposeGeometry } from './geometry.js';
import { placeCamera } from './place-views.js';
import { createPlaceScene, setLook, shotCamera } from './render.js';

const COVERS = ['roof', 'ceiling', 'beam'];
const SIDES = ['wall', 'door'];
const FARTHEST = 250;

/** In an interior, what stands between someone outside and the room: its cover from above, and the near walls. */
export function inTheWay(part, eye, target) {
  if (COVERS.includes(part.kind)) return eye[1] > part.position[1] - part.dimensions[1] / 2;
  if (!SIDES.includes(part.kind)) return false;
  const yaw = (part.yawDeg ?? 0) * Math.PI / 180;
  const across = part.dimensions[0] < part.dimensions[2] ? [Math.cos(yaw), -Math.sin(yaw)] : [Math.sin(yaw), Math.cos(yaw)];
  const side = ([x, , z]) => (x - part.position[0]) * across[0] + (z - part.position[2]) * across[1];
  return side(eye) * side(target) < 0;
}

/** Where looking around starts: high enough to see the whole place. @param {import('./model').Space} space */
export function overviewCamera(space) {
  if (space.setting !== 'interior') return placeCamera(space, 'Above');
  const { position, target } = space.analysisCamera;
  const box = new THREE.Box3();
  for (const part of space.parts) box.expandByPoint(new THREE.Vector3(...part.position));
  const middle = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
  const reach = Math.max(6, Math.hypot(size.x, size.z) * 0.8);
  const back = new THREE.Vector3(position[0] - target[0], 0, position[2] - target[2]).normalize().multiplyScalar(reach);
  return { position: [middle.x + back.x, reach * 0.8, middle.z + back.z], target: [middle.x, 0, middle.z], fov: 50 };
}

/**
 * Draws a place that the mouse can turn, move and zoom. A frame is drawn only when something changes.
 * @param {HTMLElement} container @param {import('./model').Space} space
 */
export function lookAround(container, space) {
  const start = overviewCamera(space);
  const { scene, partGroups, lighting } = createPlaceScene(space);
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  setLook(renderer, lighting);
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  const canvas = renderer.domElement;
  canvas.className = 'block h-full w-full cursor-grab active:cursor-grabbing';
  container.replaceChildren(canvas);

  const camera = shotCamera(start);
  const controls = new OrbitControls(camera, canvas);
  controls.target.set(...start.target);
  controls.screenSpacePanning = false;
  controls.zoomToCursor = true;
  controls.minDistance = 1;
  controls.maxDistance = FARTHEST;
  controls.maxPolarAngle = Math.PI / 2 - 0.02;
  controls.update();
  controls.saveState();

  const groups = new Map(partGroups.map(group => [group.name, group]));
  const hideable = space.setting === 'interior' ? space.parts.filter(part => groups.has(part.id) && [...COVERS, ...SIDES].includes(part.kind)) : [];
  let frame = 0;
  const draw = () => {
    frame = 0;
    const eye = camera.position.toArray(), target = controls.target.toArray();
    for (const part of hideable) {
      const group = groups.get(part.id), visible = !inTheWay(part, eye, target);
      if (group.visible !== visible) renderer.shadowMap.needsUpdate = true;
      group.visible = visible;
    }
    camera.near = THREE.MathUtils.clamp(controls.getDistance() * 0.03, 0.05, 2);
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
  };
  const redraw = () => { frame ||= requestAnimationFrame(draw); };
  const resize = new ResizeObserver(() => {
    const { clientWidth: width, clientHeight: height } = container;
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    redraw();
  });
  controls.addEventListener('change', redraw);
  resize.observe(container);
  return {
    reset: () => controls.reset(),
    dispose() {
      cancelAnimationFrame(frame);
      resize.disconnect();
      controls.dispose();
      disposeGeometry(scene);
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
