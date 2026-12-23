// P0 throwaway spike: render Space3D parts and posed placeholder characters, then measure the frame.
import * as THREE from 'three';
import { headHeight } from './cameras.js';

const material = (color) => new THREE.MeshStandardMaterial({ color, roughness: 1, flatShading: true });

function add(parent, geometry, surface, position) {
  const mesh = new THREE.Mesh(geometry, surface);
  mesh.position.set(...position);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function seeded(text) {
  let state = [...text].reduce((hash, char) => (hash * 31 + char.charCodeAt(0)) >>> 0, 7);
  return () => (state = (state * 1664525 + 1013904223) >>> 0) / 2 ** 32;
}

function stalkClump(group, part) {
  const [w, h, d] = part.dimensions;
  const random = seeded(part.id);
  const stalk = material(0xa3ad62);
  const leaves = new THREE.MeshStandardMaterial({ color: 0xa9c65e, roughness: 1, flatShading: true, transparent: true, opacity: 0.85 });
  const count = Math.min(46, Math.max(14, Math.round(w * d * 2.2)));
  for (let index = 0; index < count; index++) {
    const angle = random() * Math.PI * 2, radius = Math.sqrt(random()) * 0.32;
    const base = new THREE.Vector3(Math.cos(angle) * radius * w, -h / 2, Math.sin(angle) * radius * d);
    const height = h * (0.72 + random() * 0.28);
    const lean = new THREE.Vector3(base.x, 0, base.z).normalize().multiplyScalar(height * (0.06 + random() * 0.12));
    const top = base.clone().add(new THREE.Vector3(lean.x, height, lean.z));
    const thickness = 0.035 + random() * 0.025;
    const cane = new THREE.Mesh(new THREE.CylinderGeometry(thickness * 0.7, thickness, height, 6), stalk);
    cane.position.copy(base.clone().lerp(top, 0.5));
    cane.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), top.clone().sub(base).normalize());
    cane.castShadow = true;
    group.add(cane);
    for (let tuft = 0; tuft < 2; tuft++) {
      const spray = add(group, new THREE.SphereGeometry(0.5, 7, 5), leaves, base.clone().lerp(top, 0.84 + tuft * 0.12).add(new THREE.Vector3((random() - 0.5) * 0.6, 0, (random() - 0.5) * 0.6)).toArray());
      spray.scale.set(0.9 + random() * 0.8, 0.35 + random() * 0.3, 0.9 + random() * 0.8);
    }
  }
}

function buildPart(part) {
  const group = new THREE.Group();
  group.name = part.id;
  group.position.set(...part.position);
  group.rotation.y = part.yawDeg * Math.PI / 180;
  const [w, h, d] = part.dimensions;
  const surface = material(part.kind === 'door' ? 0x2a2420 : part.color);
  if (part.shape === 'stalk-cluster') {
    stalkClump(group, part);
  } else if (part.shape === 'mass') {
    add(group, new THREE.SphereGeometry(0.5, 14, 8), surface, [0, -h / 2, 0]).scale.set(w, h * 2, d);
  } else if (part.shape === 'canopy-tree') {
    const trunkHeight = h * 0.55;
    add(group, new THREE.CylinderGeometry(Math.min(w, d) * 0.08, Math.min(w, d) * 0.12, trunkHeight, 8), material(0x6b5a3a), [0, -h / 2 + trunkHeight / 2, 0]);
    add(group, new THREE.SphereGeometry(0.5, 12, 8), surface, [0, h / 2 - h * 0.3, 0]).scale.set(w, h * 0.6, d);
  } else if (part.shape === 'cylinder') {
    const long = Math.max(w, d), short = Math.min(w, d);
    const count = long > short * 3 ? Math.max(2, Math.round(long / 1.8) + 1) : 1;
    for (let index = 0; index < count; index++) {
      const offset = count === 1 ? 0 : -long / 2 + short / 2 + index * (long - short) / (count - 1);
      add(group, new THREE.CylinderGeometry(short / 2, short / 2, h, 10), surface, w >= d ? [offset, 0, 0] : [0, 0, offset]);
    }
  } else if (part.shape === 'arch') {
    const side = w * 0.2, lintel = h * 0.25;
    add(group, new THREE.BoxGeometry(side, h, d), surface, [-w / 2 + side / 2, 0, 0]);
    add(group, new THREE.BoxGeometry(side, h, d), surface, [w / 2 - side / 2, 0, 0]);
    add(group, new THREE.BoxGeometry(w, lintel, d), surface, [0, h / 2 - lintel / 2, 0]);
  } else {
    add(group, new THREE.BoxGeometry(w, h, d), surface, [0, 0, 0]);
  }
  return group;
}

function buildActor(actor) {
  const root = new THREE.Group();
  root.name = actor.name;
  root.position.set(...actor.position);
  root.rotation.y = actor.rotationY;
  const cloth = material(actor.color);
  const skin = material(0xc39a75);
  const joint = (a, b, radius, surface) => {
    const start = new THREE.Vector3(...a), end = new THREE.Vector3(...b);
    const direction = end.clone().sub(start);
    const segment = add(root, new THREE.CapsuleGeometry(radius, Math.max(0.01, direction.length() - 2 * radius), 4, 8), surface, start.clone().lerp(end, 0.5).toArray());
    segment.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
  };
  const pose = actor.pose;
  const hip = { stand: 0.9, 'sit-seat': 0.08, 'sit-floor': 0.12, kneel: 0.55 }[pose] ?? 0.9;
  add(root, new THREE.BoxGeometry(0.34, 0.16, 0.27), cloth, [0, hip, 0]);
  add(root, new THREE.CylinderGeometry(0.21, 0.16, 0.45, 8), cloth, [0, hip + 0.29, 0]);
  add(root, new THREE.CylinderGeometry(0.075, 0.08, 0.12, 8), skin, [0, hip + 0.56, 0]);
  add(root, new THREE.SphereGeometry(0.115, 12, 8), skin, [0, hip + 0.73, 0]).scale.set(0.86, 1.25, 1);
  add(root, new THREE.SphereGeometry(0.035, 8, 6), skin, [0, hip + 0.73, 0.115]);
  for (const side of [-1, 1]) {
    const x = side * 0.11;
    const legs = {
      stand: [[x, 0.47, 0], [x, 0.06, 0]],
      'sit-seat': [[x, 0.08, Math.min(0.46, (actor.feetForward ?? 0.46) - 0.04)], [x, 0.06 - (actor.feetDrop ?? 0.45), actor.feetForward ?? 0.46]],
      kneel: [[x, 0.06, 0.05], [x, 0.06, -0.42]],
      'sit-floor': [[side * 0.4, 0.12, 0.22], [-side * 0.12, 0.07, 0.32]],
    }[pose] ?? [[x, 0.47, 0], [x, 0.06, 0]];
    joint([x, hip, 0], legs[0], 0.085, cloth);
    joint(legs[0], legs[1], 0.065, cloth);
    add(root, new THREE.BoxGeometry(0.15, 0.10, 0.24), skin, [legs[1][0], legs[1][1], legs[1][2] + (pose === 'kneel' ? -0.06 : 0.06)]);
    const shoulder = [side * 0.22, hip + 0.46, 0];
    const lap = pose === 'sit-floor' || pose === 'sit-seat';
    const elbow = [side * 0.27, hip + 0.22, lap ? 0.08 : pose === 'kneel' ? 0.12 : 0];
    const hand = lap ? [side * 0.08, hip + 0.1, 0.24] : pose === 'kneel' ? [side * 0.06, hip + 0.35, 0.28] : [side * 0.24, hip - 0.03, 0.04];
    joint(shoulder, elbow, 0.055, skin);
    joint(elbow, hand, 0.047, skin);
    add(root, new THREE.SphereGeometry(0.055, 8, 6), skin, hand);
  }
  return root;
}

const thirds = (x) => x < -0.33 ? 'left third' : x > 0.33 ? 'right third' : 'centre';

export function renderShot(container, space, actors, cameraSpec, lightingOverride = null) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(space.background ?? (space.setting === 'interior' ? 0x3b342c : 0xc8d6e0));
  const partGroups = space.parts.map((part) => { const group = buildPart(part); scene.add(group); return group; });
  for (const actor of actors) scene.add(buildActor(actor));
  const lighting = { ...space.lighting, ...(lightingOverride ?? {}) };
  scene.add(new THREE.HemisphereLight(lighting.ambientSkyColor, lighting.ambientGroundColor, lighting.ambientIntensity));
  const sun = new THREE.DirectionalLight(lighting.keyColor, lighting.keyIntensity);
  sun.position.set(...lighting.keyPosition);
  sun.target.position.set(...lighting.keyTarget);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const extent = Math.max(...space.bounds) * 0.8;
  Object.assign(sun.shadow.camera, { left: -extent, right: extent, top: extent, bottom: -extent, near: 0.5, far: 120 });
  sun.shadow.normalBias = 0.02;
  if (lighting.soft) sun.shadow.radius = 8;
  scene.add(sun, sun.target);
  const camera = new THREE.PerspectiveCamera(cameraSpec.fov, 16 / 9, 0.05, 200);
  camera.position.set(...cameraSpec.position);
  camera.lookAt(...cameraSpec.target);
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(1280, 720, false);
  renderer.shadowMap.enabled = true;
  if (lighting.soft) renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  container.replaceChildren(renderer.domElement);
  renderer.render(scene, camera);
  camera.updateMatrixWorld();
  const raycaster = new THREE.Raycaster();
  const observation = {
    actors: actors.map((actor) => {
      const head = new THREE.Vector3(actor.position[0], headHeight(actor), actor.position[2]);
      const ndc = head.clone().project(camera);
      raycaster.set(camera.position, head.clone().sub(camera.position).normalize());
      const hit = raycaster.intersectObjects(partGroups, true)[0];
      const occluded = Boolean(hit && hit.distance < camera.position.distanceTo(head) - 0.2);
      const toCamera = new THREE.Vector3().subVectors(camera.position, head).setY(0).normalize();
      const forward = new THREE.Vector3(Math.sin(actor.rotationY), 0, Math.cos(actor.rotationY));
      const facingDot = forward.dot(toCamera);
      return { name: actor.name, pose: actor.pose, inFrame: Math.abs(ndc.x) <= 1 && Math.abs(ndc.y) <= 1 && ndc.z < 1, occluded,
        screen: thirds(ndc.x), view: facingDot > 0.5 ? 'facing the camera' : facingDot < -0.5 ? 'back to the camera' : 'in profile', distance: Number(camera.position.distanceTo(head).toFixed(2)) };
    }),
    keyLight: (() => {
      const toLight = new THREE.Vector3(...lighting.keyPosition).sub(new THREE.Vector3(...lighting.keyTarget)).normalize();
      const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
      const back = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 2);
      const side = toLight.dot(right) > 0.25 ? 'from frame right' : toLight.dot(right) < -0.25 ? 'from frame left' : 'from the centre';
      const depth = toLight.dot(back) > 0.25 ? ', in front of the subjects' : toLight.dot(back) < -0.25 ? ', behind the subjects' : '';
      return `Key light ${side}${depth}, elevated; shadows fall away from it.`;
    })(),
  };
  const png = renderer.domElement.toDataURL('image/png');
  renderer.dispose();
  return { png, observation };
}
