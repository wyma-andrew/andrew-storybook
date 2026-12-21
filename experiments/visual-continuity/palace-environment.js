import palaceSemanticPlan from './palace-semantic-plan.json' with { type: 'json' };

function stoneBlocks(box, dimensions, colors, grout, columns, rows, surfaceOnly) {
  const [width, height, depth] = dimensions;
  const blockWidth = width / columns;
  const blockDepth = depth / rows;
  const gap = 0.009;
  const blockHeight = surfaceOnly ? 0.025 : height;
  box([surfaceOnly ? width : width - gap * 2, height - 0.008, surfaceOnly ? depth : depth - gap * 2], grout, [0, -0.004, 0]);
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const color = colors[(column * 7 + row * 11 + column * row) % colors.length];
      const left = -width / 2 + column * blockWidth + (column === 0 ? 0 : gap / 2);
      const right = -width / 2 + (column + 1) * blockWidth - (column === columns - 1 ? 0 : gap / 2);
      const back = -depth / 2 + row * blockDepth + (row === 0 ? 0 : gap / 2);
      const front = -depth / 2 + (row + 1) * blockDepth - (row === rows - 1 ? 0 : gap / 2);
      box([right - left, blockHeight, front - back], color, [
        (left + right) / 2,
        height / 2 - blockHeight / 2,
        (back + front) / 2
      ]);
    }
  }
}

function pillar(box, dimensions, stone) {
  const [width, height, depth] = dimensions;
  const bottom = -height / 2;
  const shaft = width * 0.77;
  const layer = (w, h, d, y, color = stone.molding) => box([w, h, d], color, [0, y, 0]);
  layer(width, 0.16, depth, bottom + 0.08);
  layer(width * 0.93, 0.095, depth * 0.93, bottom + 0.2075, stone.carving);
  layer(width * 0.86, 0.075, depth * 0.86, bottom + 0.2925);
  layer(shaft, height - 0.6, shaft, 0, stone.shaft);
  layer(width * 0.88, 0.07, depth * 0.88, 1.66);
  layer(width * 0.96, 0.1, depth * 0.96, 1.745, stone.carving);
  layer(width, 0.205, depth, 1.8975);
  layer(width, 0.31, depth, 0.19, stone.carving);
  for (const y of [0.045, 0.115, 0.265, 0.335]) {
    layer(width * 1.015, 0.025, depth * 1.015, y, stone.groove);
  }
  for (const side of [-1, 1]) {
    for (const offset of [-0.085, 0, 0.085]) {
      const frontDiamond = box([0.049, 0.049, 0.01], stone.groove, [offset, 0.19, side * depth / 2]);
      frontDiamond.rotation.z = Math.PI / 4;
      const sideDiamond = box([0.01, 0.049, 0.049], stone.groove, [side * width / 2, 0.19, offset]);
      sideDiamond.rotation.x = Math.PI / 4;
    }
  }
}

function throneBase(box, dimensions, wood) {
  const [width, height, depth] = dimensions;
  box([width, height, depth], wood.body, [0, 0, 0]);
  for (const side of [-1, 1]) {
    const x = side * width / 2;
    const z = side * depth / 2;
    box([0.008, height * 0.63, depth * 0.68], wood.inset, [x, 0, 0]);
    box([width * 0.68, height * 0.63, 0.008], wood.inset, [0, 0, z]);
    box([0.012, height * 0.48, depth * 0.53], wood.panel, [x + side * 0.006, 0, 0]);
    box([width * 0.53, height * 0.48, 0.012], wood.panel, [0, 0, z + side * 0.006]);
    for (const offset of [-1, 1]) {
      box([0.016, height * 0.72, 0.045], wood.frame, [x, 0, offset * depth * 0.37]);
      box([0.045, height * 0.72, 0.016], wood.frame, [offset * width * 0.37, 0, z]);
    }
  }
  for (const y of [-height / 2 + 0.035, height / 2 - 0.035]) {
    box([width + 0.012, 0.07, depth + 0.012], wood.frame, [0, y, 0]);
  }
}

function throneBack(box, dimensions, wood) {
  const [depth, height, width] = dimensions;
  const front = depth / 2;
  box([depth, height, width], wood.body, [0, 0, 0]);
  box([0.008, height - 0.13, width - 0.13], wood.panel, [front, 0, 0]);
  for (const side of [-1, 1]) {
    box([0.022, height, 0.065], wood.frame, [front, 0, side * (width / 2 - 0.0325)]);
    box([0.012, height - 0.1, 0.018], wood.carving, [front + 0.013, 0, side * (width / 2 - 0.085)]);
    for (let i = 0; i < 8; i++) {
      const diamond = box([0.012, 0.036, 0.036], wood.carving, [front + 0.013, -0.39 + i * 0.11, side * (width / 2 - 0.034)]);
      diamond.rotation.x = Math.PI / 4;
    }
  }
  for (const y of [-height / 2 + 0.035, height / 2 - 0.035]) {
    box([0.024, 0.07, width], wood.frame, [front, y, 0]);
  }
  const arch = [
    [-0.27, -0.32], [-0.27, 0.16], [-0.21, 0.27], [-0.10, 0.34], [0, 0.42],
    [0.10, 0.34], [0.21, 0.27], [0.27, 0.16], [0.27, -0.32]
  ];
  for (let i = 1; i < arch.length; i++) {
    const [z1, y1] = arch[i - 1];
    const [z2, y2] = arch[i];
    const trim = box([0.024, Math.hypot(y2 - y1, z2 - z1), 0.024], wood.carving, [front + 0.012, (y1 + y2) / 2, (z1 + z2) / 2]);
    trim.rotation.x = Math.atan2(z2 - z1, y2 - y1);
  }
}

function throneSeat(box, dimensions, wood) {
  box(dimensions, wood.frame, [0, 0, 0]);
  const [width, height, depth] = dimensions;
  for (const side of [-1, 1]) {
    const z = side * (depth / 2 - 0.045);
    box([width - 0.09, 0.065, 0.07], wood.frame, [-0.015, 0.285, z]);
    box([0.065, 0.25, 0.065], wood.body, [width / 2 - 0.1, height / 2 + 0.125, z]);
    box([0.095, 0.035, 0.095], wood.frame, [width / 2 - 0.1, height / 2 + 0.0175, z]);
  }
}

/**
 * @param {typeof palaceSemanticPlan.elements[number]} element
 * @param {typeof palaceSemanticPlan.materials} materials
 */
function compileElement(element, materials) {
  /** @type {{ geometry: 'box', dimensions: number[], position: number[], rotation: { x: number, y: number, z: number }, material: { color: number, roughness: number, flatShading: boolean } }[]} */
  const parts = [];
  const box = (dimensions, color, position) => {
    /** @type {typeof parts[number]} */
    const part = { geometry: 'box', dimensions, position, rotation: { x: 0, y: 0, z: 0 }, material: { color, roughness: 1, flatShading: true } };
    parts.push(part);
    return part;
  };
  switch (element.kind) {
    case 'floor':
    case 'platform':
    case 'step': {
      const { columns, rows, surfaceOnly, palette } = element.tiles;
      stoneBlocks(box, element.dimensions, materials.stone[palette], materials.stone.grout, columns, rows, surfaceOnly);
      break;
    }
    case 'pillar':
      pillar(box, element.dimensions, materials.stone);
      break;
    case 'throne-base':
      throneBase(box, element.dimensions, materials.wood);
      break;
    case 'throne-seat':
      throneSeat(box, element.dimensions, materials.wood);
      break;
    case 'throne-back':
      throneBack(box, element.dimensions, materials.wood);
      break;
    case 'wall':
      box(element.dimensions, materials.walls[element.material], [0, 0, 0]);
      break;
    default:
      throw new Error(`Unsupported Palace element kind: ${element.kind}`);
  }
  return {
    id: element.id,
    name: element.name,
    visibilityId: element.visibilityId,
    position: element.position,
    rotation: element.rotation,
    dimensions: element.dimensions,
    parts
  };
}

/**
 * Compile the version 1 Palace semantic plan into the persisted location specification.
 * @param {typeof palaceSemanticPlan} plan
 */
export function compilePalaceLocation(plan) {
  if (plan.version !== 1 || plan.kind !== 'palace-semantic-location') {
    throw new Error('Unsupported Palace semantic plan version or kind.');
  }
  const ids = new Set();
  for (const element of plan.elements) {
    if (!element.id || ids.has(element.id)) throw new Error(`Duplicate or missing Palace element ID: ${element.id}`);
    ids.add(element.id);
    if (element.tiles) {
      const { columns, rows } = element.tiles;
      if (!Number.isInteger(columns) || !Number.isInteger(rows) || columns < 1 || rows < 1 || columns * rows > 499) {
        throw new Error(`Invalid tile grid for Palace element: ${element.id}`);
      }
    }
  }
  const { id, name, roomDimensions, backgroundColor, materials, elements, lighting, assets } = structuredClone(plan);
  return {
    version: 1,
    id,
    name,
    roomDimensions,
    backgroundColor,
    elements: elements.map((element) => compileElement(element, materials)),
    lighting,
    assets
  };
}

/** @param {boolean} [materialApproved] @param {Record<string, boolean>} [keyObjectApprovals] */
export function createPalaceLocation(materialApproved = false, keyObjectApprovals = {}) {
  const spec = compilePalaceLocation(palaceSemanticPlan);
  spec.assets.materialReference.approved = materialApproved;
  for (const object of spec.assets.keyObjects) {
    object.approved = keyObjectApprovals[object.id] === true;
  }
  return spec;
}
