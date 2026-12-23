const RAD = Math.PI / 180;
const SAMPLES = 33;
const GAP = 0.15;

function toLocal(part, [x, y, z]) {
  const turn = (a, b, deg) => [a * Math.cos(deg * RAD) + b * Math.sin(deg * RAD), -a * Math.sin(deg * RAD) + b * Math.cos(deg * RAD)];
  [z, x] = turn(z, x, part.yawDeg);
  [y, z] = turn(y, z, part.pitchDeg ?? 0);
  [x, y] = turn(x, y, part.rollDeg ?? 0);
  return [x, y, z];
}

/** Vertical extent [bottom, top] of a rotated part above a floor point, or null when the point misses it. */
export function verticalSpan(part, x, z, margin = 0) {
  const origin = toLocal(part, [x - part.position[0], -part.position[1], z - part.position[2]]);
  const up = toLocal(part, [0, 1, 0]);
  let low = -Infinity, high = Infinity;
  for (let axis = 0; axis < 3; axis++) {
    const half = part.dimensions[axis] / 2 + (axis === 1 ? 0 : margin);
    if (Math.abs(up[axis]) < 1e-9) {
      if (Math.abs(origin[axis]) > half + 1e-6) return null;
      continue;
    }
    const a = (-half - origin[axis]) / up[axis], b = (half - origin[axis]) / up[axis];
    low = Math.max(low, Math.min(a, b));
    high = Math.min(high, Math.max(a, b));
  }
  return low < high ? [low, high] : null;
}

const level = (part) => !part.pitchDeg && !part.rollDeg;

/** Finds walls that stop short of the roof above them. Openings marked in the wall are intentional and skipped. */
export function wallRoofGaps(parts) {
  const covers = parts.filter((part) => part.kind === 'roof' || part.kind === 'ceiling');
  const solids = parts.filter((part) => !['opening', 'tree', 'roof', 'ceiling'].includes(part.kind));
  const gaps = [];
  for (const wall of parts) {
    if (wall.kind !== 'wall' || wall.shape !== 'box' || !level(wall)) continue;
    const [w, h, d] = wall.dimensions;
    const length = Math.max(w, d), thickness = Math.min(w, d);
    if (length < 1.5) continue;
    const yawDeg = wall.yawDeg + (d > w ? 90 : 0);
    const top = wall.position[1] + h / 2;
    const openings = parts.filter((part) => part.kind === 'opening' && verticalSpan(wall, part.position[0], part.position[2], 0.3));
    const samples = Array.from({ length: SAMPLES }, (_, index) => {
      const along = (index / (SAMPLES - 1) - 0.5) * length;
      const x = wall.position[0] + along * Math.cos(yawDeg * RAD), z = wall.position[2] - along * Math.sin(yawDeg * RAD);
      const undersides = covers.map((part) => verticalSpan(part, x, z, 0.3)).filter((span) => span && span[1] > top).map((span) => span[0]);
      if (!undersides.length) return null;
      const under = Math.min(...undersides);
      const spans = solids.filter((part) => part !== wall).map((part) => ({ part, span: verticalSpan(part, x, z) })).filter(({ span }) => span && span[1] > top + 0.01);
      if (spans.some(({ part }) => part.kind === 'wall')) return { height: 0, gap: 0 };
      let filled = top;
      for (const { span } of spans.sort((a, b) => a.span[0] - b.span[0])) if (span[0] <= filled + GAP) filled = Math.max(filled, span[1]);
      const open = openings.some((part) => {
        const span = verticalSpan(part, x, z, 0.3);
        return span && Math.min(span[1], under) - Math.max(span[0], filled) > 0.1;
      });
      return open ? { height: 0, gap: 0, open } : { height: Math.max(0, under - top), gap: Math.max(0, under - filled) };
    });
    const covered = samples.filter(Boolean);
    const max = Math.max(0, ...covered.map((sample) => sample.gap));
    if (max < GAP) continue;
    const roofLow = Math.min(...covered.map((sample) => sample.height)) + top;
    // A wall well below the eaves is a partition or parapet, not a wall that failed to reach the roof.
    if (h < 0.6 * (roofLow - (wall.position[1] - h / 2)) && covered.every((sample) => sample.gap > 0.6)) continue;
    const meetsEaves = covered.some((sample) => !sample.open && sample.gap <= 0.6);
    const varies = max - Math.min(...covered.map((sample) => sample.gap)) > GAP;
    gaps.push({ wall, yawDeg, length, thickness, top, max, closable: covered.length >= SAMPLES * 0.8 && meetsEaves && varies && !covered.some((sample) => sample.open),
      heights: samples.map((sample) => sample?.height ?? 0) });
  }
  return gaps;
}

export function gableInfill({ wall, yawDeg, length, thickness, top, heights }) {
  const height = Math.max(...heights);
  return { ...wall, id: `${wall.id}-gable`, shape: 'gable', parentId: wall.id, name: `${wall.name} gable (inferred)`, position: [wall.position[0], top + height / 2, wall.position[2]],
    yawDeg, dimensions: [length, height, thickness], profile: heights.map((value) => value / height), visibility: 'guessed', guessed: true, note: 'Closes the wall up to the pitched roof' };
}

function projectBox(part, camera, aspect) {
  const sub = (a, b) => a.map((value, index) => value - b[index]);
  const dot = (a, b) => a.reduce((sum, value, index) => sum + value * b[index], 0);
  const unit = (a) => a.map((value) => value / (Math.hypot(...a) || 1));
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const forward = unit(sub(camera.target, camera.position)), right = unit(cross(forward, [0, 1, 0])), up = cross(right, forward);
  const focal = 0.5 / Math.tan(camera.fov * RAD / 2);
  const xs = [], ys = [];
  const angle = part.yawDeg * RAD, [w, h, d] = part.dimensions;
  for (const sx of [-0.5, 0.5]) for (const sy of [-0.5, 0.5]) for (const sz of [-0.5, 0.5]) {
    const x = sx * w, z = sz * d;
    const view = sub([part.position[0] + x * Math.cos(angle) + z * Math.sin(angle), part.position[1] + sy * h, part.position[2] - x * Math.sin(angle) + z * Math.cos(angle)], camera.position);
    const depth = dot(view, forward);
    if (depth < 0.1) return null;
    xs.push(0.5 + focal * dot(view, right) / depth / aspect);
    ys.push(0.5 - focal * dot(view, up) / depth);
  }
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

/** Compares measured image boxes with where the compiled parts actually project. */
export function anchorWarnings(parts, camera, anchors, aspect) {
  const warnings = [];
  for (const anchor of anchors) {
    const part = parts.find((item) => item.id === anchor?.partId);
    const box = anchor?.box;
    if (!part || !level(part) || !Array.isArray(box) || box.length !== 4 || !box.every(Number.isFinite) || box[2] <= box[0] || box[3] <= box[1]) continue;
    const projected = projectBox(part, camera, aspect);
    if (!projected) continue;
    const ratio = (projected[2] - projected[0]) / (box[2] - box[0]);
    const shift = Math.hypot((projected[0] + projected[2] - box[0] - box[2]) / 2, (projected[1] + projected[3] - box[1] - box[3]) / 2);
    if (ratio < 0.75 || ratio > 1.33) warnings.push(`Scale — ${part.name} appears ${Math.round(ratio * 100)}% of its width in the master image.`);
    if (shift > 0.06) warnings.push(`Placement — ${part.name} is ${Math.round(shift * 100)}% of the frame away from its position in the master image.`);
  }
  return warnings;
}
