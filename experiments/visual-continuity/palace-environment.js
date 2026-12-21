import { palaceScene, palaceKeyObjects } from './palace.js';
import { palaceLighting } from './lighting.js';
import { environmentMaterialReferenceFilename, keyObjectReferenceFilename } from './reference-filenames.js';

const stone = {
  floor: [0xb4a18b, 0xbba78e, 0xb0a18c, 0xc0ac93, 0xb6a58c, 0xb8a48b],
  platform: [0xb8a78d, 0xc0ae95, 0xb7a68b, 0xc3b297],
  grout: 0x8b7c69,
  shaft: 0xb89572,
  molding: 0xb08c67,
  carving: 0xc2a180,
  groove: 0x927252
};

const wood = {
  body: 0x805737,
  frame: 0x966b47,
  panel: 0x754c30,
  inset: 0x68462e,
  carving: 0xa47b53
};

function stoneBlocks(box, dimensions, colors, columns, rows, surfaceOnly = false) {
  const [width, height, depth] = dimensions;
  const blockWidth = width / columns;
  const blockDepth = depth / rows;
  const gap = 0.009;
  const blockHeight = surfaceOnly ? 0.025 : height;
  box([surfaceOnly ? width : width - gap * 2, height - 0.008, surfaceOnly ? depth : depth - gap * 2], stone.grout, [0, -0.004, 0]);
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

function pillar(box, dimensions) {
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

function throneBase(box, dimensions) {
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

function throneBack(box, dimensions) {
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

function throneSeat(box, dimensions) {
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
 * @param {typeof palaceScene.objects[number]} object
 * @param {number} index
 */
function enhancedPalaceObject(object, index) {
  /** @type {{ geometry: 'box', dimensions: number[], position: number[], rotation: { x: number, y: number, z: number }, material: { color: number, roughness: number, flatShading: boolean } }[]} */
  const parts = [];
  const box = (dimensions, color, position) => {
    /** @type {typeof parts[number]} */
    const part = { geometry: 'box', dimensions, position, rotation: { x: 0, y: 0, z: 0 }, material: { color, roughness: 1, flatShading: true } };
    parts.push(part);
    return part;
  };
  switch (object.name) {
    case 'Floor':
      stoneBlocks(box, object.dimensions, stone.floor, 11, 15, true);
      break;
    case 'Platform':
      stoneBlocks(box, object.dimensions, stone.platform, 2, 2);
      break;
    case 'Step':
      stoneBlocks(box, object.dimensions, stone.platform, 1, 1);
      break;
    case 'Pillar':
      pillar(box, object.dimensions);
      break;
    case 'Throne base':
      throneBase(box, object.dimensions);
      break;
    case 'Throne seat':
      throneSeat(box, object.dimensions);
      break;
    case 'Throne back':
      throneBack(box, object.dimensions);
      break;
    default:
      box(object.dimensions, object.name === 'Back wall' ? 0xc09a70 : 0xb88f65, [0, 0, 0]);
  }
  return {
    id: `room-${index}`,
    name: object.name,
    visibilityId: palaceKeyObjects.find((item) => item.placeholderNames.includes(object.name))?.id ?? `room-${index}`,
    position: object.position,
    rotation: [0, 0, 0],
    dimensions: object.dimensions,
    parts
  };
}

/** @param {boolean} [materialApproved] @param {Record<string, boolean>} [keyObjectApprovals] */
export function createPalaceLocation(materialApproved = false, keyObjectApprovals = {}) {
  return {
    version: 1,
    id: 'palace-hall',
    name: 'Palace hall',
    roomDimensions: [10, 4, 7.2],
    backgroundColor: 0xd8b98b,
    elements: palaceScene.objects.map(enhancedPalaceObject),
    lighting: palaceLighting,
    assets: {
      masterLocation: { id: 'palace-master', filename: 'Palace-Approved-Master-Location.png', approved: true },
      materialReference: { id: 'location', filename: environmentMaterialReferenceFilename('Palace'), approved: materialApproved },
      keyObjects: palaceKeyObjects.map((object) => ({
        id: object.id,
        filename: keyObjectReferenceFilename('Palace', object.name),
        designSourceFilename: 'Palace-Approved-Throne.png',
        approved: keyObjectApprovals[object.id] === true
      }))
    }
  };
}
