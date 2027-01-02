import * as THREE from 'three';
import { buildActor, actorBounds, projectBounds, disposeGeometry } from './geometry.js';
import { buildBackdrop, drawnParts } from './backdrop.js';
import { SIGHT } from './camera-frame.js';
import { buildDisplayPart } from './display-part.js';
import { meshesOf } from './camera-search.js';
import { HEIGHT, WIDTH, actorGaze, actorView, headSeen, inspectVisibility, visibleObject, lensView } from './visibility.js';
import { spatialRelationships } from './spatial-relationships.js';

const thirds = (x) => x < -0.33 ? 'left third' : x > 0.33 ? 'right third' : 'centre';

function shadeElevation(material, part) {
  const raised = part.kind === 'platform' && part.usable === 'stand' &&
    part.shape === 'box' && !part.pitchDeg && !part.rollDeg;
  material.onBeforeCompile = shader => {
    let shading = 'diffuseColor.rgb *= mix(0.62, 1.12, upward);';
    if (raised) {
      const [width, , depth] = part.dimensions;
      const rim = Math.min(0.045, width * 0.08, depth * 0.08);
      shader.uniforms.slabHalfSize = { value: new THREE.Vector2(width / 2, depth / 2) };
      shader.uniforms.rimWidth = { value: rim };
      shader.vertexShader = 'varying vec2 slabPosition;\n' + shader.vertexShader.replace(
        '#include <begin_vertex>', '#include <begin_vertex>\nslabPosition = position.xz;');
      shader.fragmentShader = `varying vec2 slabPosition;
        uniform vec2 slabHalfSize;
        uniform float rimWidth;
      ` + shader.fragmentShader;
      shading = `
        vec2 inset = slabHalfSize - abs(slabPosition);
        float edge = min(inset.x, inset.y);
        float feather = max(fwidth(edge), 0.001);
        float rim = 1.0 - smoothstep(0.0, rimWidth + feather, edge);
        diffuseColor.rgb *= mix(0.46, 1.12 + 0.25 * rim, upward);
      `;
    }
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', `
      #include <normal_fragment_begin>
      float upward = max(0.0, inverseTransformDirection(normal, viewMatrix).y);
      ${shading}
    `);
  };
  material.customProgramCacheKey = () => raised ? 'raised-slab' : 'elevation';
}

/** Set only when the body really points at the planned character, which a seat or a walk can prevent. */
function gazeOf(actor, actors, visibility, own) {
  const index = actors.findIndex(other => other !== actor && other.name === actor.facing?.name);
  if (index < 0) return null;
  const [dx, dz] = [actors[index].position[0] - actor.position[0], actors[index].position[2] - actor.position[2]];
  if (Math.sin(actor.rotationY) * dx + Math.cos(actor.rotationY) * dz < Math.hypot(dx, dz) * Math.cos(Math.PI / 12)) return null;
  const { visible, bodyParts } = visibility.actors[index];
  const across = (dx * own.right.x + dz * own.right.z) / Math.hypot(dx, dz);
  return actorGaze({ ...own, target: { toward: Math.abs(across) < 0.1 ? '' : across < 0 ? 'screen-left' : 'screen-right',  name: actors[index].name, inFrame: visible, head: bodyParts.find(part => part.name === 'head') } });
}

/** What the shot is about but its frame does not show clearly enough. Reasons already given elsewhere are left out. */
export function unseenReasons(actors, { subjects = [], heldRequired = [] }) {
  return [
    ...subjects.map(index => actors[index]).filter(actor => !actor.missing && !headSeen(actor.bodyParts.find(part => part.name === 'head')))
      .map(actor => `${actor.name}: too small or too hidden to recognize in this shot. Change the camera.`),
    ...heldRequired.filter(({ index }) => !actors[index].missing && !actors[index].unplaced && !(actors[index].held && visibleObject(actors[index].held)))
      .map(({ index, name }) => `${actors[index].name}: the ${name} must be visible in this shot, but the 3D blocking frame does not show it. Change the camera or the staging.`),
  ];
}

/** What the frame shows of one person, as far as the checks read it. */
function actorSeen(actor, index, cameraSpec, visibility, visible = false) {
  const frame = visibility?.actors[index];
  const held = actor.held && visibility?.held.find(item => item.holderIndex === index);
  const inFrame = frame?.visible ?? visible;
  const missing = cameraSpec.hidden?.includes(index) || (cameraSpec.required?.includes(index) && !inFrame);
  return { name: actor.name, pose: actor.pose, ...(missing ? { missing: true } : {}), ...(actor.unplaced ? { unplaced: actor.unplaced } : {}), ...(held ? { held: { ...actor.held, ...held } } : {}), inFrame, bodyParts: frame?.bodyParts ?? [] };
}

const reviewOf = (actors, cameraSpec, visibility) => [...(cameraSpec.review ?? []), ...(visibility ? unseenReasons(actors, cameraSpec) : [])];

export function shotCamera(cameraSpec) {
  const camera = new THREE.PerspectiveCamera(cameraSpec.fov, 16 / 9, cameraSpec.near ?? 0.05, SIGHT);
  camera.position.set(...cameraSpec.position);
  camera.lookAt(...cameraSpec.target);
  return camera;
}

const displayParts = space => space.parts.filter(part => part.kind !== 'opening').map(part => buildDisplayPart(part, space.parts)).concat(buildBackdrop(space));

/**
 * Checks many frames of one place without drawing the picture, which takes most of the time of `renderShot`.
 * The place and the WebGL context are kept until `dispose`.
 */
export function createShotChecker(space) {
  const scene = new THREE.Scene();
  const parts = new Map(drawnParts(space).map(part => [part.id, part]));
  const partGroups = displayParts(space);
  scene.add(...partGroups);
  const renderer = new THREE.WebGLRenderer({ canvas: new OffscreenCanvas(WIDTH, HEIGHT) });
  return {
    check(actors, cameraSpec) {
      const actorGroups = actors.map(actor => buildActor(actor));
      scene.add(...actorGroups);
      try {
        const visibility = inspectVisibility(renderer, scene, shotCamera(cameraSpec), partGroups, actorGroups, parts);
        const seen = actors.map((actor, index) => actorSeen(actor, index, cameraSpec, visibility));
        return { actors: seen, review: reviewOf(seen, cameraSpec, visibility) };
      } finally {
        for (const group of actorGroups) {
          scene.remove(group);
          disposeGeometry(group);
        }
      }
    },
    dispose() {
      disposeGeometry(scene);
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}

/** A tree drawn as one part has leaves and stems, which are different markers. */
function partMarker(colors, partId, wood) {
  const marker = colors.parts[partId];
  return wood && marker?.id === 'nature:foliage' ? colors.wood : marker;
}

const luminance = ([r, g, b]) => r * 0.2126 + g * 0.7152 + b * 0.0722;

/** The color each marker really has in this frame: light and tone mapping change it from the material color. */
function renderedMarkers(renderer, scene, camera, entryAt, colors) {
  // Dark eyes, doors and windows are not the marker color of what they are on.
  const eyes = meshesOf(scene, mesh => mesh.name === 'eyes' || mesh.userData.mark);
  for (const eye of eyes) eye.visible = false;
  renderer.setRenderTarget(null);
  renderer.render(scene, camera);
  for (const eye of eyes) eye.visible = true;
  const gl = renderer.getContext(), { width, height } = renderer.domElement;
  const frame = new Uint8Array(width * height * 4);
  gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, frame);
  const samples = new Map();
  for (let y = 0; y < HEIGHT; y++) for (let x = 0; x < WIDTH; x++) {
    const entry = entryAt(x, y);
    if (!entry) continue;
    const marker = entry.partId ? partMarker(colors, entry.partId, entry.wood)
      : entry.holderIndex !== undefined ? colors.held?.[entry.holderIndex] : colors.actors[entry.actorIndex];
    if (!marker) continue;
    const offset = (Math.floor((y + 0.5) / HEIGHT * height) * width + Math.floor((x + 0.5) / WIDTH * width)) * 4;
    const sample = samples.get(marker.id) ?? { top: [], other: [] };
    samples.set(marker.id, sample);
    sample[entry.face === 'top' ? 'top' : 'other'].push([...frame.subarray(offset, offset + 3)]);
  }
  return Object.fromEntries([...samples].map(([id, { top, other }]) => {
    // A level surface has a light top and dark sides, so its top is the color to name.
    const shown = (top.length >= 10 || !other.length ? top : other).sort((a, b) => luminance(a) - luminance(b));
    return [id, `#${shown[shown.length >> 1].map(value => value.toString(16).padStart(2, '0')).join('')}`];
  }));
}

function recolor(group, markerOf, part = null) {
  group.traverse(mesh => {
    if (!mesh.isMesh || mesh.userData.mark || ['held', 'eyes'].includes(mesh.name)) return;
    const marker = markerOf(mesh);
    if (!marker) return;
    mesh.material.color.set(marker.color);
    if (marker.shadeElevation && part) shadeElevation(mesh.material, part);
  });
}

const recolorPlace = (partGroups, parts, colors) => partGroups.forEach(group => recolor(group, mesh => partMarker(colors, group.name, mesh.userData.wood), parts.get(group.name)));

function recolorActors(actorGroups, colors) {
  actorGroups.forEach((group, index) => {
    recolor(group, () => colors.actors[index]);
    const marker = colors.held?.[index];
    if (marker) group.getObjectByName('held')?.material.color.set(marker.color);
  });
}

/** Metres from the light's target. Stretching the shadow map over a whole valley draws stripes on the ground. */
const SHADOW_REACH = 80;

function lightsFor(space, lighting, previewWidth) {
  const lights = [new THREE.HemisphereLight(lighting.ambientSkyColor, lighting.ambientGroundColor, lighting.ambientIntensity)];
  if (lighting.bounceRatio) {
    const bounce = new THREE.Color(lighting.ambientGroundColor).lerp(new THREE.Color(0xffffff), 0.5);
    // Black from above: only undersides and vertical faces gain light, so floor shadows and daylight direction stay intact.
    lights.push(new THREE.HemisphereLight(0x000000, bounce, lighting.ambientIntensity * lighting.bounceRatio));
  }
  const sun = new THREE.DirectionalLight(lighting.keyColor, lighting.keyIntensity);
  sun.position.set(...lighting.keyPosition);
  sun.target.position.set(...lighting.keyTarget);
  sun.castShadow = true;
  const shadowSize = previewWidth >= 720 ? 2048 : 512;
  sun.shadow.mapSize.set(shadowSize, shadowSize);
  const extent = Math.min(Math.max(...space.bounds) * 0.8, SHADOW_REACH);
  Object.assign(sun.shadow.camera, { left: -extent, right: extent, top: extent, bottom: -extent, near: 0.5, far: 120 });
  sun.shadow.normalBias = Math.max(0.02, 2 * extent / shadowSize * 0.7);
  const configurableSoftness = Number.isFinite(lighting.softness);
  if (configurableSoftness) {
    const softness = lighting.soft ? Math.max(lighting.softness, 0.85) : lighting.softness;
    sun.shadow.radius = 1 + softness * 7 * (shadowSize / 2048);
    sun.shadow.intensity = lighting.shadowStrength ?? 1;
  } else if (lighting.soft) sun.shadow.radius = 8;
  return [...lights, sun, sun.target];
}

const shadowType = lighting => lighting.soft && !Number.isFinite(lighting.softness) ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;

export function setLook(renderer, lighting) {
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = shadowType(lighting);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = lighting.exposure ?? 1;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
}

const backgroundOf = space => new THREE.Color(space.background ?? (space.setting === 'interior' ? 0x3b342c : 0xc8d6e0));

/** A place with its light and nobody in it. @param {import('./model').Space} space */
export function createPlaceScene(space) {
  const scene = new THREE.Scene(), partGroups = displayParts(space), lighting = { ...space.lighting };
  scene.background = backgroundOf(space);
  scene.add(...partGroups, ...lightsFor(space, lighting, 1280));
  return { scene, partGroups, lighting };
}

/** Built places kept at once. Neighbouring shots mostly share one. */
const PLACES = 3;

/**
 * Draws many small pictures and checks each one. Gives the picture and review of `renderShot`, without the
 * measurements only the Flow prompt needs. One WebGL context and the last few built places are kept until `dispose`.
 * @param {(width: number, height: number) => HTMLCanvasElement | OffscreenCanvas} createCanvas
 */
export function createShotPainter(createCanvas, width = 224) {
  const height = Math.round(width * 9 / 16);
  const renderer = new THREE.WebGLRenderer({ canvas: createCanvas(width, height), antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(width, height, false);
  const places = new Map();
  // Three.js deletes a shader with its last material, so the last frame's materials stay until the next one is drawn.
  let last = () => {};
  const drop = key => {
    disposeGeometry(places.get(key).scene);
    places.delete(key);
  };
  function placeFor(key, space, colors) {
    const place = places.get(key) ?? (() => {
      const scene = new THREE.Scene(), parts = new Map(drawnParts(space).map(part => [part.id, part])), partGroups = displayParts(space);
      scene.background = backgroundOf(space);
      scene.add(...partGroups);
      if (colors) recolorPlace(partGroups, parts, colors);
      return { scene, parts, partGroups, shadows: null };
    })();
    places.delete(key);
    places.set(key, place);
    if (places.size > PLACES) drop(places.keys().next().value);
    return place;
  }
  return {
    canvas: renderer.domElement,
    info: () => ({ places: places.size, ...renderer.info.memory, programs: renderer.info.programs.length }),
    lost: () => renderer.getContext().isContextLost(),
    /**
     * `placeKey` must change with the space and its colors. The picture stays on `canvas` until the next one.
     * @param {{ placeKey: string, space: any, actors: any, camera: any, lighting?: Record<string, unknown> | null, semanticColors?: import('./semantic-colors').SemanticColors }} frame
     */
    draw({ placeKey, space, actors, camera: cameraSpec, lighting: override = null, semanticColors = undefined }) {
      const place = placeFor(placeKey, space, semanticColors), { scene, parts, partGroups } = place;
      const lighting = { ...space.lighting, ...(override ?? {}) };
      const lights = lightsFor(space, lighting, width), actorGroups = actors.map(actor => buildActor(actor));
      if (semanticColors) recolorActors(actorGroups, semanticColors);
      setLook(renderer, lighting);
      // The kind of shadow is compiled into the materials, which three.js does not notice by itself.
      if (place.shadows !== renderer.shadowMap.type) for (const group of partGroups) group.traverse(mesh => { if (mesh.isMesh) mesh.material.needsUpdate = true; });
      place.shadows = renderer.shadowMap.type;
      scene.add(...lights, ...actorGroups);
      let checked = [];
      try {
        const camera = shotCamera(cameraSpec);
        const visibility = inspectVisibility(renderer, scene, camera, partGroups, actorGroups, parts, materials => { checked = materials; });
        renderer.setRenderTarget(null);
        renderer.render(scene, camera);
        const seen = actors.map((actor, index) => actorSeen(actor, index, cameraSpec, visibility));
        return { actors: seen, review: reviewOf(seen, cameraSpec, visibility) };
      } finally {
        scene.remove(...lights, ...actorGroups);
        for (const light of lights) light.dispose?.();
        last();
        last = () => {
          for (const material of checked) material.dispose();
          for (const group of actorGroups) disposeGeometry(group);
        };
      }
    },
    dispose() {
      last();
      for (const key of [...places.keys()]) drop(key);
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}

/** @param {Record<string, unknown> | null} lightingOverride @param {import('./semantic-colors').SemanticColors | undefined} semanticColors */
export function renderShot(container, space, actors, cameraSpec, lightingOverride = null, previewWidth = 1280, observe = true, semanticColors = undefined) {
  const scene = new THREE.Scene();
  scene.background = backgroundOf(space);
  const parts = new Map(drawnParts(space).map(part => [part.id, part]));
  const partGroups = displayParts(space);
  for (const group of partGroups) scene.add(group);
  const actorGroups = actors.map(actor => buildActor(actor));
  for (const group of actorGroups) scene.add(group);
  if (semanticColors) {
    recolorPlace(partGroups, parts, semanticColors);
    recolorActors(actorGroups, semanticColors);
  }
  const lighting = { ...space.lighting, ...(lightingOverride ?? {}) };
  scene.add(...lightsFor(space, lighting, previewWidth));
  const camera = shotCamera(cameraSpec);
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(previewWidth, Math.round(previewWidth * 9 / 16), false);
  setLook(renderer, lighting);
  container.replaceChildren(renderer.domElement);
  renderer.render(scene, camera);
  camera.updateMatrixWorld();
  const png = renderer.domElement.toDataURL('image/png');
  const visibility = observe ? inspectVisibility(renderer, scene, camera, partGroups, actorGroups, parts) : null;
  const markerColors = visibility && semanticColors ? renderedMarkers(renderer, scene, camera, visibility.entryAt, semanticColors) : undefined;
  const raycaster = new THREE.Raycaster();
  const observation = {
    objects: visibility?.objects ?? [],
    actors: actors.map((actor, index) => {
      const bounds = actorBounds(actorGroups[index]);
      const head = bounds.center;
      const ndc = head.clone().project(camera);
      const body = projectBounds(bounds.body, camera);
      const visibleHead = projectBounds(bounds.head, camera);
      raycaster.set(camera.position, head.clone().sub(camera.position).normalize());
      const hit = raycaster.intersectObjects(partGroups, true)[0];
      const occluded = Boolean(hit && hit.distance < camera.position.distanceTo(head) - 0.2);
      const toCamera = new THREE.Vector3().subVectors(camera.position, head).setY(0).normalize();
      const forward = new THREE.Vector3(Math.sin(actor.rotationY), 0, Math.cos(actor.rotationY));
      const facingDot = forward.dot(toCamera);
      const frame = visibility?.actors[index];
      const headPart = frame?.bodyParts.find(part => part.name === 'head');
      const right = new THREE.Vector3(0, 1, 0).cross(toCamera);
      const side = forward.dot(right) < 0 ? 'screen-left' : 'screen-right';
      const view = actorView(facingDot, headPart, side);
      const gaze = visibility && gazeOf(actor, actors, visibility, { facingDot, side, right, head: headPart });
      return { ...actorSeen(actor, index, cameraSpec, visibility, body.visible), cropped: frame?.cropped ?? false, headVisible: visibleHead.inside, occluded,
        screen: frame?.screen ?? thirds(ndc.x), region: frame?.region, edges: frame?.edges, view, ...(gaze ? { gaze } : {}), distance: Number(camera.position.distanceTo(head).toFixed(2)) };
    }),
    lens: lensView(cameraSpec, actors.flatMap((actor, index) => visibility?.actors[index].visible ? [actorBounds(actorGroups[index]).center]
      .map(head => ({ name: actor.name, y: head.y, distance: camera.position.distanceTo(head) })) : [])),
    keyLight: (() => {
      const toLight = new THREE.Vector3(...lighting.keyPosition).sub(new THREE.Vector3(...lighting.keyTarget)).normalize();
      const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
      const back = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 2);
      const side = toLight.dot(right) > 0.25 ? 'from frame right' : toLight.dot(right) < -0.25 ? 'from frame left' : 'from the centre';
      const depth = toLight.dot(back) > 0.25 ? ', in front of the subjects' : toLight.dot(back) < -0.25 ? ', behind the subjects' : '';
      return `Key light ${side}${depth}, elevated; shadows fall away from it.`;
    })(),
  };
  const preview = document.createElement('img');
  preview.alt = '3D blocking preview';
  preview.src = png;
  container.replaceChildren(preview);
  disposeGeometry(scene);
  renderer.dispose();
  renderer.forceContextLoss();
  const review = reviewOf(observation.actors, cameraSpec, visibility);
  return { png, markerColors, observation: { ...observation, review, ...(cameraSpec.directed?.length ? { directed: cameraSpec.directed } : {}), spatialRelationships: observe ? spatialRelationships(space, actors, observation, camera) : [] } };
}
