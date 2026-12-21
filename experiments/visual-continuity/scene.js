import * as THREE from 'three';
import { location, landmark } from './location.js';
import { palaceLighting, forestLighting } from './lighting.js';
import { palaceKeyObjects } from './palace.js';


const material = (color) => new THREE.MeshStandardMaterial({ color, roughness: 1, flatShading: true });

function mesh(parent, geometry, surface, position, scale = [1, 1, 1]) {
  const object = new THREE.Mesh(geometry, surface);
  object.position.set(...position);
  object.scale.set(...scale);
  object.castShadow = true;
  object.receiveShadow = true;
  parent.add(object);
  return object;
}

function forest(scene) {
  const registry = new Map();
  for (const object of location.objects) {
    const group = new THREE.Group();
    group.name = object.name;
    group.position.set(...object.position);
    group.rotation.set(...object.rotation);
    scene.add(group);
    registry.set(object.id, group);
    if (object.type === 'ground' || object.type === 'path') {
      const surface = material(object.type === 'ground' ? 0x677447 : 0xb5a27c);
      mesh(group, new THREE.BoxGeometry(...object.dimensions), surface, [0, 0, 0]).castShadow = false;
    } else if (object.type === 'rock') {
      const rock = mesh(group, new THREE.DodecahedronGeometry(1, 0), material(0x777c7d), [0, 0, 0], object.dimensions.map((size) => size / 2));
      const moss = mesh(rock, new THREE.IcosahedronGeometry(0.67, 0), material(0x69794a), [0.05, 0.65, -0.03], [0.9, 0.28, 0.85]);
      moss.rotation.y = 0.4;
    } else {
      const height = object.trunkHeight;
      const palette = [0x425b37, 0x577347, 0x78905b];
      const index = location.objects.filter((item) => item.type === 'tree').indexOf(object);
      mesh(group, new THREE.CylinderGeometry(0.22, 0.38, height, 7), material(0x69503c), [0, height / 2, 0]);
      mesh(group, new THREE.IcosahedronGeometry(1.65, 1), material(palette[index % 3]), [0, height, 0], [1.35, 1.12, 1.15]);
      mesh(group, new THREE.IcosahedronGeometry(1.2, 0), material(palette[(index + 1) % 3]), [0.83, height - 0.8, 0.4], [1, 0.95, 1.15]);
    }
  }
  return registry;
}

function person(scene) {
  const root = new THREE.Group();
  const cloth = material(0xc58b3d);
  const darkCloth = material(0x80502d);
  const skin = material(0xc9a17f);
  scene.add(root);
  mesh(root, new THREE.CylinderGeometry(0.24, 0.36, 0.84, 8), cloth, [0, 1.15, 0]);
  mesh(root, new THREE.SphereGeometry(0.16, 12, 8), skin, [0, 1.79, 0.015], [0.95, 1.14, 1]);
  mesh(root, new THREE.CylinderGeometry(0.085, 0.09, 0.15, 8), skin, [0, 1.61, 0]);
  mesh(root, new THREE.SphereGeometry(0.045, 8, 6), skin, [0, 1.78, 0.16], [0.8, 0.8, 1]);
  const sash = mesh(root, new THREE.BoxGeometry(0.13, 0.65, 0.07), darkCloth, [0.035, 1.23, 0.24]);
  sash.rotation.z = -0.45;
  const limbs = [-1, 1].map((side) => {
    const leg = new THREE.Group();
    leg.position.set(side * 0.13, 0.79, 0);
    root.add(leg);
    mesh(leg, new THREE.CapsuleGeometry(0.095, 0.53, 4, 8), darkCloth, [0, -0.36, 0]);
    mesh(leg, new THREE.BoxGeometry(0.19, 0.12, 0.32), skin, [0, -0.72, 0.075]);
    const arm = new THREE.Group();
    arm.position.set(side * 0.28, 1.47, 0);
    root.add(arm);
    mesh(arm, new THREE.CapsuleGeometry(0.075, 0.44, 4, 8), skin, [side * 0.045, -0.28, 0]);
    arm.rotation.z = side * 0.16;
    return { side, arm, leg };
  });
  return {
    root,
    apply({ position, rotationY, stride }) {
      root.position.set(...position);
      root.rotation.y = rotationY;
      for (const { side, arm, leg } of limbs) {
        leg.rotation.x = side * stride;
        arm.rotation.x = -side * stride * 0.65;
      }
    }
  };
}

function palaceActor(scene, actor) {
  const root = new THREE.Group();
  root.name = actor.name;
  root.position.set(...actor.position);
  root.rotation.y = actor.rotationY;
  scene.add(root);
  const cloth = material(actor.color);
  const skin = material(0xc39a75);
  const seated = actor.pose === 'seated';
  const hip = seated ? 0.53 : 0.88;
  const joint = (a, b, radius, surface) => {
    const start = new THREE.Vector3(...a);
    const end = new THREE.Vector3(...b);
    const direction = end.clone().sub(start);
    const segment = mesh(root, new THREE.CapsuleGeometry(radius, Math.max(0, direction.length() - 2 * radius), 4, 8), surface, start.clone().lerp(end, 0.5).toArray());
    segment.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
  };
  mesh(root, new THREE.BoxGeometry(0.34, 0.16, 0.27), cloth, [0, hip, 0]);
  mesh(root, new THREE.CylinderGeometry(0.21, 0.16, 0.45, 8), cloth, [0, hip + 0.29, 0]);
  mesh(root, new THREE.CylinderGeometry(0.075, 0.08, 0.12, 8), skin, [0, hip + 0.56, 0]);
  mesh(root, new THREE.SphereGeometry(0.115, 12, 8), skin, [0, hip + 0.73, 0], [0.86, 1.25, 1]);
  mesh(root, new THREE.SphereGeometry(0.035, 8, 6), skin, [0, hip + 0.73, 0.115], [0.75, 0.85, 1]);
  for (const side of [-1, 1]) {
    const x = side * 0.11;
    const knee = seated ? [x, 0.46, 0.42] : [x, 0.46, 0];
    const ankle = [x, 0.08, seated ? 0.44 : 0];
    joint([x, hip, 0], knee, 0.085, cloth);
    joint(knee, ankle, 0.065, cloth);
    mesh(root, new THREE.BoxGeometry(0.15, 0.10, 0.24), skin, [x, 0.05, ankle[2] + 0.06]);
    const shoulder = [side * 0.22, hip + 0.46, 0];
    const elbow = [side * 0.27, hip + 0.22, seated ? 0.06 : 0];
    const hand = [side * 0.24, seated ? hip + 0.08 : hip - 0.03, seated ? 0.32 : 0.04];
    joint(shoulder, elbow, 0.055, skin);
    joint(elbow, hand, 0.047, skin);
    mesh(root, new THREE.SphereGeometry(0.055, 8, 6), skin, hand);
  }
  return root;
}

/**
 * @param {HTMLElement} container
 * @param {typeof import("./palace.js").palaceScene | null} [palace]
 * @param {ReturnType<typeof import("./palace-environment.js").createPalaceLocation> | null} [locationSpec]
 */
export function createPreview(container, palace = null, locationSpec = null) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xc6d3bc);
  scene.fog = new THREE.FogExp2(0xc6d3bc, 0.033);
  const registry = palace ? new Map() : forest(scene);
  const character = palace ? null : person(scene);
  let palaceActors = palace?.actors ?? [];
  if (palace) {
    scene.fog = null;
    scene.background = new THREE.Color(locationSpec?.backgroundColor ?? 0xd8b98b);
    for (const [index, object] of (locationSpec?.elements ?? palace.objects).entries()) {
      const id = object.visibilityId ?? palaceKeyObjects.find((item) => item.placeholderNames.includes(object.name))?.id ?? `room-${index}`;
      let group = registry.get(id);
      if (!group) {
        group = new THREE.Group();
        scene.add(group);
        registry.set(id, group);
      }
      if (locationSpec) {
        const element = new THREE.Group();
        element.name = object.name;
        element.position.set(...object.position);
        element.rotation.set(...object.rotation);
        group.add(element);
        for (const part of object.parts) {
          const detail = mesh(element, new THREE.BoxGeometry(...part.dimensions), new THREE.MeshStandardMaterial({ color: part.material.color, roughness: part.material.roughness, flatShading: part.material.flatShading }), part.position);
          detail.rotation.set(part.rotation.x, part.rotation.y, part.rotation.z);
        }
      }
      else mesh(group, new THREE.BoxGeometry(...object.dimensions), material(object.color), object.position).name = object.name;
    }
    for (const actor of palaceActors) registry.set(actor.name, palaceActor(scene, actor));
  } else {
    registry.set("character", character.root);
  }
  const lighting = palace ? locationSpec?.lighting ?? palaceLighting : forestLighting;
  scene.add(new THREE.HemisphereLight(lighting.ambientSkyColor, lighting.ambientGroundColor, lighting.ambientIntensity));
  const sun = new THREE.DirectionalLight(lighting.keyColor, lighting.keyIntensity);
  sun.position.set(...lighting.keyPosition);
  sun.target.position.set(...lighting.keyTarget);
  sun.castShadow = true;
  sun.shadow.mapSize.set(lighting.shadowMapSize, lighting.shadowMapSize);
  Object.assign(sun.shadow.camera, lighting.shadowCamera);
  sun.shadow.normalBias = lighting.shadowNormalBias;
  scene.add(sun);

  const camera = new THREE.PerspectiveCamera(48, 16 / 9, 0.1, 100);
  camera.position.set(0, 2, 5);
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(1280, 720, false);
  renderer.domElement.className = 'block w-full h-auto';
  renderer.domElement.setAttribute('aria-label', palace ? 'Palace dialogue wide shot preview' : 'Forest shot preview');
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = lighting.toneMapping;
  renderer.toneMappingExposure = lighting.exposure;
  container.append(renderer.domElement);

  const target = new THREE.Vector3();
  const render = () => renderer.render(scene, camera);
  function pngDataURL() {
    render();
    return renderer.domElement.toDataURL('image/png');
  }
  function applyCamera(view) {
    camera.position.set(...view.position);
    camera.fov = view.fov;
    camera.updateProjectionMatrix();
    target.set(...view.target);
    camera.lookAt(target);
    render();
  }
  const maskWidth = 320;
  const maskHeight = 180;
  const maskTarget = new THREE.WebGLRenderTarget(maskWidth, maskHeight);
  const pixels = new Uint8Array(maskWidth * maskHeight * 4);
  const maskEntries = [...registry.entries()].map(([id, group], index) => ({
    id, group, value: index + 1,
    material: new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB((index + 1) / 255, 0, 0), fog: false, toneMapped: false })
  }));

  function visibleBounds() {
    // A flat object-ID render uses the same camera, meshes and depth test as the reference.
    const originalMaterials = [];
    const background = scene.background;
    const previousTarget = renderer.getRenderTarget();
    try {
      for (const entry of maskEntries) {
        entry.group.traverse((object) => {
          if (!object.isMesh) return;
          originalMaterials.push([object, object.material]);
          object.material = entry.material;
        });
      }
      scene.background = new THREE.Color(0);
      renderer.setRenderTarget(maskTarget);
      renderer.render(scene, camera);
      renderer.readRenderTargetPixels(maskTarget, 0, 0, maskWidth, maskHeight, pixels);
    } finally {
      originalMaterials.forEach(([object, original]) => { object.material = original; });
      scene.background = background;
      renderer.setRenderTarget(previousTarget);
    }
    const bounds = new Map();
    for (let y = 0; y < maskHeight; y++) {
      for (let x = 0; x < maskWidth; x++) {
        const value = pixels[(y * maskWidth + x) * 4];
        if (!value) continue;
        const box = bounds.get(value) ?? { minX: x, maxX: x, minY: y, maxY: y, count: 0 };
        box.minX = Math.min(box.minX, x); box.maxX = Math.max(box.maxX, x);
        box.minY = Math.min(box.minY, y); box.maxY = Math.max(box.maxY, y);
        box.count++;
        bounds.set(value, box);
      }
    }
    return bounds;
  }

  function inspectPalace() {
    const bounds = visibleBounds();
    const visible = (id) => {
      const entry = maskEntries.find((item) => item.id === id);
      const box = entry && bounds.get(entry.value);
      if (!box) return null;
      const x = (box.minX + box.maxX + 1) / 2 / maskWidth;
      return {
        screenPosition: x < 0.5 ? 'screen-left' : 'screen-right',
        cropped: box.minX === 0 || box.maxX === maskWidth - 1 || box.minY === 0 || box.maxY === maskHeight - 1
      };
    };
    const actors = palaceActors.flatMap((actor) => {
      const framing = visible(actor.name);
      if (!framing) return [];
      const position = new THREE.Vector3(...actor.position);
      const facing = new THREE.Vector3(Math.sin(actor.rotationY), 0, Math.cos(actor.rotationY));
      const toCamera = camera.position.clone().sub(position).setY(0).normalize();
      const facingDot = facing.dot(toCamera);
      const view = facingDot > 0.85 ? 'front view' : facingDot > 0.25 ? 'front three-quarter view' : facingDot > -0.25 ? 'side profile' : facingDot > -0.85 ? 'rear three-quarter view' : 'rear view';
      const distance = camera.position.distanceTo(position);
      return [{ name: actor.name, pose: actor.pose, elevated: actor.position[1] > 0, view, distance, ...framing }];
    });
    const farthest = Math.max(0, ...actors.map((actor) => actor.distance));
    return {
      actors: actors.map((actor) => ({ ...actor, foreground: actor.distance < farthest * 0.65 })),
      objects: palaceKeyObjects.flatMap((item) => {
        const framing = visible(item.id);
        return framing ? [{ id: item.id, ...framing }] : [];
      })
    };
  }

  function inspect(shot) {
    const bounds = visibleBounds();
    const frustum = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const majorLandmarks = maskEntries.filter((entry) => landmark(entry.id)?.major).map(({ id, group, value }) => {
      const box = bounds.get(value);
      const status = box ? 'visible' : frustum.intersectsBox(new THREE.Box3().setFromObject(group)) ? 'occluded' : 'out-of-frame';
      return { id, name: landmark(id).name, status, ...(box ? { screenX: Math.round((box.minX + box.maxX) / 2 / maskWidth * 100), screenY: Math.round((1 - (box.minY + box.maxY) / 2 / maskHeight) * 100) } : {}) };
    });
    const box = bounds.get(maskEntries.find((entry) => entry.id === 'character').value);
    const center = new THREE.Vector3(...shot.character.position).add(new THREE.Vector3(0, 0.95, 0));
    const cameraRight = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
    const facing = new THREE.Vector3(...shot.character.facing);
    const movement = new THREE.Vector3(...shot.character.movementDirection);
    const toCamera = camera.position.clone().sub(center).setY(0).normalize();
    const facingDot = facing.dot(toCamera);
    const view = facingDot > 0.85 ? 'front view' : facingDot > 0.25 ? 'front three-quarter view' : facingDot > -0.25 ? 'side profile' : facingDot > -0.85 ? 'rear three-quarter view' : 'rear view';
    const direction = (vector) => {
      const horizontal = vector.dot(cameraRight);
      const depth = -vector.dot(toCamera);
      const parts = [];
      if (Math.abs(horizontal) > 0.2) parts.push(horizontal > 0 ? 'screen-right' : 'screen-left');
      if (Math.abs(depth) > 0.2) parts.push(depth > 0 ? 'away from camera' : 'toward camera');
      return parts.join(' and ') || 'stationary';
    };
    const rounded = (values) => values.map((value) => Math.round(value * 1000) / 1000);
    return {
      camera: { position: rounded(camera.position.toArray()), target: rounded(target.toArray()), fov: camera.fov },
      cameraRelativeFacing: `${view}; faces ${direction(facing)}`,
      cameraRelativeMovement: shot.character.pose === 'standing' ? 'stationary at keyframe' : direction(movement),
      framing: {
        characterHeightPercent: box ? Math.round((box.maxY - box.minY + 1) / maskHeight * 100) : 0,
        characterCenterXPercent: box ? Math.round((box.minX + box.maxX) / 2 / maskWidth * 100) : null,
        characterCenterYPercent: box ? Math.round((1 - (box.minY + box.maxY) / 2 / maskHeight) * 100) : null,
        cameraDistance: Math.round(camera.position.distanceTo(center) * 10) / 10,
        fullBody: Boolean(box && box.minY > 0 && box.maxY < maskHeight - 1 && box.minX > 0 && box.maxX < maskWidth - 1)
      },
      majorLandmarks,
      visibleMajorLandmarks: majorLandmarks.filter((item) => item.status === 'visible').map((item) => item.id),
      outOfFrameLandmarks: majorLandmarks.filter((item) => item.status === 'out-of-frame').map((item) => item.id)
    };
  }
  return {
    apply(shot, preset) {
      const view = shot.cameras[preset];
      character.apply(shot.character);
      applyCamera(view);
    },
    applyCamera,
    applyPalaceActors(actors) {
      for (const actor of actors) {
        const existing = palaceActors.find((item) => item.name === actor.name);
        const group = registry.get(actor.name);
        if (!existing || !group || existing.pose !== actor.pose) throw Error('Unsupported Palace actor update.');
        group.position.set(...actor.position);
        group.rotation.y = actor.rotationY;
      }
      palaceActors = actors;
    },
    inspect,
    inspectPalace,
    thumbnail() {
      const canvas = document.createElement('canvas');
      canvas.width = 256;
      canvas.height = 144;
      canvas.getContext('2d').drawImage(renderer.domElement, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL('image/webp', 0.8);
    },
    pngDataURL,
    exportPNG(filename) {
      const link = document.createElement('a');
      link.download = filename;
      link.href = pngDataURL();
      link.click();
    },
    dispose() {
      for (const entry of maskEntries) entry.material.dispose();
      maskTarget.dispose();
      scene.traverse((object) => {
        object.geometry?.dispose();
        object.material?.dispose();
      });
      sun.shadow.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    }
  };
}
