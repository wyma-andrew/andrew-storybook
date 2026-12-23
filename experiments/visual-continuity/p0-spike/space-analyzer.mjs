// P0 throwaway spike: generic location analysis schema and prompt. Not imported by the app.
export const PART_KINDS = ['ground', 'wall', 'pillar', 'platform', 'seat', 'door', 'tree', 'prop'];
export const PART_SHAPES = ['box', 'cylinder', 'arch', 'stalk-cluster', 'canopy-tree', 'mass'];
export const PART_USES = ['stand', 'sit', 'blocked', 'passable'];

const vector = { type: 'array', items: { type: 'number' }, minItems: 3, maxItems: 3 };
const hex = { type: 'string', description: 'Six-digit hexadecimal RGB with # prefix, e.g. #A98A70' };

export const spaceAnalyzerSchema = {
  type: 'object', additionalProperties: false,
  required: ['setting', 'bounds', 'groundColor', 'parts', 'lighting', 'camera', 'surfaceMaterials', 'appearanceSummary', 'assumptions', 'unsupportedDetails'],
  properties: {
    setting: { type: 'string', enum: ['interior', 'exterior'] },
    bounds: { ...vector, description: 'Usable world extent [width X, height Y, depth Z] in metres' },
    groundColor: hex,
    parts: { type: 'array', minItems: 1, maxItems: 60, items: {
      type: 'object', additionalProperties: false,
      required: ['id', 'kind', 'shape', 'parentId', 'name', 'position', 'yawDeg', 'frontDeg', 'dimensions', 'color', 'usable', 'materialIndex', 'visibility', 'note'],
      properties: {
        id: { type: 'string', description: 'Unique lowercase hyphenated ID' },
        kind: { type: 'string', enum: PART_KINDS },
        shape: { type: 'string', enum: PART_SHAPES, description: 'How to draw it: box, cylinder (round column or trunk), arch (wall or frame with an opening), stalk-cluster (bamboo, reeds or any clump of thin vertical stems), canopy-tree (trunk with a rounded crown), mass (shrubs, hedge or distant vegetation as one soft volume)' },
        parentId: { type: ['string', 'null'], description: 'ID of the part this one belongs to (a seat back, canopy or footstool belongs to its seat), or null' },
        name: { type: 'string' },
        position: { ...vector, description: 'Centre of the part bounding box in metres' },
        yawDeg: { type: 'number', description: 'Rotation around the vertical axis in degrees' },
        frontDeg: { type: ['number', 'null'], description: 'World direction the front of a seat, door or other oriented object faces, in degrees around Y: 0 faces +Z (toward the image camera), 90 faces +X, 180 faces -Z, -90 faces -X; null when it has no front' },
        dimensions: { ...vector, description: 'Bounding box [width X, height Y, depth Z] in metres before yaw' },
        color: hex,
        usable: { type: 'string', enum: PART_USES, description: 'stand: a person can stand or kneel on its top; sit: its top is a sitting surface; blocked: solid, people cannot pass; passable: people can walk through it (doorway, light undergrowth)' },
        materialIndex: { type: ['integer', 'null'], minimum: 0, maximum: 5, description: 'Index into surfaceMaterials of its main surface, or null' },
        visibility: { type: 'string', enum: ['visible', 'partial', 'guessed'], description: 'visible: clearly seen; partial: cropped or partly hidden; guessed: inferred, not seen' },
        note: { type: 'string' }
      }
    } },
    lighting: { type: 'object', additionalProperties: false,
      required: ['keyPosition', 'keyTarget', 'keyColor', 'keyIntensity', 'ambientSkyColor', 'ambientGroundColor', 'ambientIntensity'],
      properties: { keyPosition: vector, keyTarget: vector, keyColor: hex, keyIntensity: { type: 'number' }, ambientSkyColor: hex, ambientGroundColor: hex, ambientIntensity: { type: 'number' } } },
    camera: { type: 'object', additionalProperties: false, required: ['position', 'target', 'fov'],
      properties: { position: vector, target: vector, fov: { type: 'number', description: 'Vertical field of view in degrees' } } },
    surfaceMaterials: { type: 'array', minItems: 6, maxItems: 6, items: { type: 'string' }, description: 'Six close-up surface samples visible in the image' },
    appearanceSummary: { type: 'string', description: 'Materials, palette, period character and light quality, without layout or composition' },
    assumptions: { type: 'array', items: { type: 'string' } },
    unsupportedDetails: { type: 'array', items: { type: 'string' } }
  }
};

export const spaceAnalyzerPrompt = `Analyze the attached location image and rebuild its physical layout as simple 3D blocking for film previsualization. Analyze only this image; there is no previous layout.

Coordinate convention: metres, Y up. The walkable ground surface top is y = 0. X increases to screen right of the image's view; Z increases toward the image's camera, which looks toward -Z. Every part is an axis-aligned bounding box centred at position with dimensions [width, height, depth], then rotated by yawDeg around Y.

Part kinds: ground (the walkable floor or terrain, one large slab whose top is at y = 0), wall, pillar, platform (raised plinth, dais, step or stone slab people can stand or sit on), seat (any chair, throne, bench or stool; its box top is the sitting surface), door (opening or doorway, as a thin box where the opening is), tree (one tree or one dense clump of bamboo or plants, box enclosing trunk and crown), prop (any other object). Use the kind that matches the object's function and the shape that best describes how it looks. Model a seat's tall back, canopy, columns and footstool as their own parts with parentId set to the seat. Give every seat and door its frontDeg. Do not add parts you cannot see or reasonably infer; set visibility to partial for cropped or partly hidden parts and guessed for inferred ones. Keep 5 to 60 parts; merge repeated small details and do not model carvings, roofs, ceilings or foliage detail separately.

Estimate realistic human-scale dimensions (doors about 2.1 m, seat surfaces about 0.45 m above their support). Seats and platforms must rest on the ground or on another platform. Estimate one directional key light and a sky/ground ambient fill from the image, and the image's own camera position, target and vertical field of view in this coordinate system. List six surface material samples and a short appearance summary for a separate material reference sheet. Report assumptions and details the box blocking cannot represent. Describe only what is in the image; do not include characters or story content. Return the structured analysis only.`;
