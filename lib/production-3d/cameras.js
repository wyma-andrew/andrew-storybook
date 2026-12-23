import * as THREE from 'three';
import { buildActor, buildPart, actorBounds, projectBounds, disposeGeometry } from './geometry.js';

const ASPECT = 16 / 9;
const RAD = Math.PI / 180;
const vector = xyz => new THREE.Vector3(...xyz);
const centerOf = points => new THREE.Box3().setFromPoints(points).getCenter(new THREE.Vector3());
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

function cameraFor(position, target, fov) {
  const camera = new THREE.PerspectiveCamera(fov, ASPECT, 0.05, 200);
  camera.position.copy(position);
  camera.lookAt(target);
  camera.updateMatrixWorld();
  return camera;
}

function locationLimits(space) {
  if (space.setting !== 'interior') return null;
  const floor = space.parts.filter(part => part.kind === 'ground');
  const parts = floor.length ? floor : space.parts.filter(part => part.usable === 'stand');
  if (!parts.length) return null;
  const bounds = new THREE.Box3();
  for (const part of parts) {
    const [width, , depth] = part.dimensions;
    const angle = part.yawDeg * RAD;
    for (const x of [-width / 2, width / 2]) {
      for (const z of [-depth / 2, depth / 2]) {
        bounds.expandByPoint(vector([part.position[0] + x * Math.cos(angle) + z * Math.sin(angle),
          part.position[1] + part.dimensions[1] / 2, part.position[2] - x * Math.sin(angle) + z * Math.cos(angle)]));
      }
    }
  }
  bounds.min.addScalar(0.18);
  bounds.max.x -= 0.18;
  bounds.max.z -= 0.18;
  bounds.max.y += Math.max(0.5, space.bounds[1] - 0.18);
  return bounds;
}

function restrict(position, limits) {
  return limits ? new THREE.Vector3(
    clamp(position.x, limits.min.x, limits.max.x),
    clamp(position.y, limits.min.y, limits.max.y),
    clamp(position.z, limits.min.z, limits.max.z),
  ) : position;
}

function direction(yaw, pitch) {
  return new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
}

function fittedDistance(points, target, direction, fov, fill) {
  const vertical = Math.tan(fov * RAD / 2), horizontal = vertical * ASPECT;
  const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), direction).normalize();
  const up = new THREE.Vector3().crossVectors(direction, right).normalize();
  return Math.max(0.35, ...points.map(point => {
    const delta = point.clone().sub(target);
    return delta.dot(direction) + Math.max(Math.abs(delta.dot(right)) / (horizontal * fill), Math.abs(delta.dot(up)) / (vertical * fill));
  }));
}

function fitFov(position, target, points, fill) {
  const camera = cameraFor(position, target, 90);
  const extent = Math.max(...points.map(point => {
    const local = camera.worldToLocal(point.clone());
    if (local.z >= -0.05) return Infinity;
    return Math.max(Math.abs(local.y), Math.abs(local.x) / ASPECT) / (-local.z * fill);
  }));
  return clamp(2 * Math.atan(extent) / RAD, 12, 85);
}

function dialogueAxis(actors, focus, shoulder) {
  const pair = actors.filter(actor => actor === focus || actor === shoulder);
  if (pair.length !== 2 || !(pair[0].facing?.name === pair[1].name || pair[1].facing?.name === pair[0].name)) return null;
  const axis = vector(pair[1].position).sub(vector(pair[0].position)).setY(0);
  if (axis.lengthSq() < 0.01) return null;
  return { center: vector(pair[0].position).lerp(vector(pair[1].position), 0.5), normal: new THREE.Vector3(axis.z, 0, -axis.x).normalize() };
}

function preferredYaw(space, focus, axis, type) {
  const reference = vector(space.analysisCamera.position).sub(vector(space.analysisCamera.target));
  const referenceYaw = Math.atan2(reference.x, reference.z);
  if (type === 'wide' && !axis) return referenceYaw;
  const facing = direction(focus.rotationY, 0);
  const variation = (type === 'wide' ? 65 : type === 'medium' ? 25 : 35) * RAD;
  const left = direction(focus.rotationY - variation, 0);
  const right = direction(focus.rotationY + variation, 0);
  if (axis) {
    const side = left.dot(axis.normal) >= right.dot(axis.normal) ? left : right;
    return Math.atan2(side.x, side.z);
  }
  return Math.atan2(facing.x, facing.z) + (type === 'medium' ? -30 : 25) * RAD;
}

function viewObstruction(position, points, obstacles) {
  const ray = new THREE.Raycaster();
  return points.some(point => {
    const delta = point.clone().sub(position);
    const distance = delta.length();
    if (distance < 0.07) return true;
    ray.set(position, delta.normalize());
    ray.near = 0.025;
    ray.far = distance - 0.03;
    return ray.intersectObjects(obstacles, true).length > 0;
  });
}

function cameraInside(position, obstacles) {
  return obstacles.some(group => {
    let collision = false;
    group.traverse(mesh => {
      if (!mesh.isMesh || mesh.isInstancedMesh || collision) return;
      mesh.geometry.computeBoundingBox();
      const local = mesh.worldToLocal(position.clone());
      if (!mesh.geometry.boundingBox.containsPoint(local)) return;
      if (mesh.geometry.type === 'BoxGeometry') collision = true;
      else if (mesh.geometry.type === 'SphereGeometry') collision = local.length() < mesh.geometry.parameters.radius;
      else if (mesh.geometry.type === 'CylinderGeometry') {
        const { radiusTop, radiusBottom, height } = mesh.geometry.parameters;
        const radius = THREE.MathUtils.lerp(radiusBottom, radiusTop, local.y / height + 0.5);
        collision = Math.hypot(local.x, local.z) < radius;
      }
    });
    return collision;
  });
}

function candidateFor(points, target, yaw, shot, fill, limits, shoulderBounds, shoulder, focusBounds, axis) {
  const explicitFov = shot.fov > 0;
  const defaultFov = shot.type === 'wide' ? 42 : shot.type === 'close-up' ? 30 : 36;
  let fov = explicitFov ? clamp(shot.fov, 1, 100) : defaultFov;
  let position;
  if (shot.type === 'over-shoulder' && shoulder && shoulderBounds) {
    const origin = vector(shoulder.position);
    const away = origin.clone().sub(focusBounds.center).setY(0).normalize();
    const side = new THREE.Vector3(away.z, 0, -away.x);
    if (axis && side.dot(axis.normal) < 0) side.negate();
    side.multiplyScalar(0.78);
    const offset = away.multiplyScalar(1.05).add(side);
    if (!shot.yaw) offset.applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
    position = origin.add(offset);
    position.y = shoulderBounds.center.y + 0.08;
    if (shot.yaw) position.sub(target).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw).add(target);
  } else {
    const heading = direction(yaw, shot.type === 'wide' ? 8 * RAD : 3 * RAD);
    position = target.clone().addScaledVector(heading, fittedDistance(points, target, heading, fov, fill));
  }
  if (shot.distance !== 1) {
    position.x = target.x + (position.x - target.x) * shot.distance;
    position.z = target.z + (position.z - target.z) * shot.distance;
  }
  position.y += shot.height;
  const restricted = restrict(position, limits);
  const clamped = restricted.distanceToSquared(position) > 0.0001;
  position = restricted;
  if (shot.type === 'over-shoulder' && shoulderBounds) {
    const towardFocus = target.clone().sub(position);
    const towardShoulder = shoulderBounds.center.clone().sub(position);
    const distance = towardFocus.length();
    target.copy(position).add(towardFocus.normalize().lerp(towardShoulder.normalize(), 0.21).normalize().multiplyScalar(distance));
    if (!explicitFov && shot.distance === 1) fov = Math.max(fitFov(position, target, points, fill), fitFov(position, target, [shoulderBounds.center], 0.98));
  } else if (!explicitFov && clamped && shot.distance === 1) {
    fov = fitFov(position, target, points, fill);
  }
  return { position, target, fov, clamped };
}

function assess(candidate, expected, points, fill, obstacles, records, shoulderBounds, axis, automaticAngle, type) {
  const { position, target, fov } = candidate;
  const camera = cameraFor(position, target, fov);
  const region = projectBounds(points, camera);
  const heads = expected.map(({ actor, bounds }) => {
    const otherActors = records.filter(record => record.actor !== actor).map(record => record.root);
    const head = new THREE.Box3().setFromPoints(bounds.head);
    const upper = bounds.center.clone().setY(head.max.y - 0.025);
    const obstructed = viewObstruction(position, [bounds.center, upper], [...obstacles, ...otherActors]);
    return { actor, bounds: projectBounds(bounds.head, camera), obstructed };
  });
  const warnings = [];
  if (!region.inside) warnings.push('Expected shot region is cropped.');
  if (region.height < (shoulderBounds ? 0.26 : fill * 0.68)) warnings.push('Expected subject is too small for this shot size.');
  if (region.height > 0.96) warnings.push('Expected subject is too large for this shot size.');
  for (const head of heads) {
    if (!head.bounds.inside || head.bounds.bounds.max.y > 0.96) warnings.push(head.actor.name + ': head cropped or insufficient headroom.');
    if (head.obstructed) warnings.push(head.actor.name + ': head obstructed.');
    if (type === 'wide') {
      const actor = records.find(record => record.actor === head.actor);
      if (projectBounds(actor.bounds.body, camera).height < 0.14) warnings.push(head.actor.name + ': subject is very small in the wide shot.');
    }
    if (automaticAngle && (type === 'medium' || type === 'close-up')) {
      const toCamera = position.clone().sub(vector(head.actor.position)).setY(0).normalize();
      if (toCamera.dot(direction(head.actor.rotationY, 0)) < 0.25) warnings.push(head.actor.name + ': face is turned away from the camera.');
    }
  }
  if (cameraInside(position, [...obstacles, ...records.map(record => record.root)])) warnings.push('Camera intersects scene geometry.');
  if (axis && position.clone().sub(axis.center).dot(axis.normal) < -0.01) warnings.push('Camera crosses the dialogue axis.');
  if (shoulderBounds) {
    if (!projectBounds(shoulderBounds.medium, camera).visible) warnings.push('Over-shoulder foreground character is outside the frame.');
    if (viewObstruction(position, [shoulderBounds.center], obstacles)) warnings.push('Over-shoulder foreground character is obstructed.');
  }
  return { warnings, regionHeight: region.height, heads: heads.map(head => ({
    name: head.actor.name, visible: head.bounds.inside, headroom: (1 - head.bounds.bounds.max.y) / 2, obstructed: head.obstructed,
  })) };
}

export function compileCamera(space, actors, focus, shoulder, shot) {
  const settings = { ...shot, yaw: shot.yaw ?? 0, height: shot.height ?? 0, distance: shot.distance ?? 1, fov: shot.fov ?? 0 };
  if (!focus) {
    const target = vector(space.analysisCamera.target);
    const position = vector(space.analysisCamera.position).sub(target)
      .applyAxisAngle(new THREE.Vector3(0, 1, 0), settings.yaw * RAD);
    position.x *= settings.distance;
    position.z *= settings.distance;
    position.y += settings.height;
    return { position: position.add(target).toArray(), target: target.toArray(), fov: settings.fov || space.analysisCamera.fov, warnings: [] };
  }
  const records = actors.map(actor => {
    const root = buildActor(actor);
    const bounds = actorBounds(root);
    return { actor, bounds, root };
  });
  const focal = records.find(record => record.actor === focus);
  const foreground = records.find(record => record.actor === shoulder && shoulder !== focus);
  const type = settings.type === 'over-shoulder' && !foreground ? 'medium' : settings.type;
  settings.type = type;
  const expected = type === 'wide' ? records : [focal];
  const points = type === 'wide' ? records.flatMap(record => record.bounds.body)
    : type === 'close-up' ? focal.bounds.close : focal.bounds.medium;
  const landmark = type === 'wide' && space.parts.find(part => part.id === shot.focusId);
  if (landmark) points.push(vector(landmark.position));
  const fill = type === 'wide' ? 0.65 : type === 'close-up' ? 0.82 : 0.78;
  const axis = dialogueAxis(actors, focus, shoulder);
  const angle = type === 'over-shoulder' ? 0 : preferredYaw(space, focus, axis, type);
  const limits = locationLimits(space);
  const target = centerOf(points);
  const explicitAngle = settings.yaw !== 0;
  const baseAngle = explicitAngle && type !== 'over-shoulder'
    ? Math.atan2(space.analysisCamera.position[0] - space.analysisCamera.target[0], space.analysisCamera.position[2] - space.analysisCamera.target[2]) : angle;
  const offsets = explicitAngle ? [settings.yaw] : [0, 15, -15, 30, -30, 45, -45, 60, -60, 75, -75, 90, -90];
  const obstacles = space.parts.filter(part => part.kind !== 'opening').map(part => {
    const root = buildPart(part);
    root.updateMatrixWorld(true);
    return root;
  });
  let best;
  try {
    for (const offset of offsets) {
      const yaw = baseAngle + offset * RAD;
      const candidate = candidateFor(points, target.clone(), yaw, settings, fill, limits, foreground?.bounds, shoulder, focal.bounds, axis);
      if (type !== 'wide' && type !== 'over-shoulder' && settings.yaw === 0) {
        const heading = candidate.position.clone().sub(candidate.target).normalize();
        const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), heading).normalize();
        const screenSide = Math.sign(direction(focus.rotationY, 0).dot(right));
        const amount = candidate.position.distanceTo(candidate.target) * Math.tan(candidate.fov * RAD / 2) * ASPECT * 0.22;
        candidate.target.addScaledVector(right, (screenSide || 1) * amount * 0.75);
        if (candidate.clamped) {
          if (!settings.fov && settings.distance === 1) candidate.fov = fitFov(candidate.position, candidate.target, points, fill);
        }
      }
      const result = assess(candidate, expected, points, fill, obstacles, records, type === 'over-shoulder' ? foreground?.bounds : null, axis, !explicitAngle, type);
      const score = result.warnings.length * 10 + Math.abs(result.regionHeight - fill);
      if (!best || score < best.score) best = { ...candidate, ...result, score };
      if (result.warnings.length === 0) break;
    }
  } finally {
    for (const root of obstacles) disposeGeometry(root);
    for (const record of records) disposeGeometry(record.root);
  }
  const warnings = [...best.warnings];
  if (best.clamped) warnings.unshift('Camera adjusted to the actual location bounds; framing revalidated.');
  if (shot.type === 'over-shoulder' && type !== shot.type) warnings.push('Over-shoulder shot requires a second character; using medium framing.');
  return { position: best.position.toArray(), target: best.target.toArray(), fov: best.fov, warnings,
    framing: { regionHeight: best.regionHeight, heads: best.heads } };
}
