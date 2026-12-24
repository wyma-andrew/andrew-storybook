import { PART_KINDS, PART_SHAPES, PART_USES, STRUCTURAL_KINDS } from './space.js';
export { PART_KINDS, PART_SHAPES, PART_USES };

const vector = { type: 'array', items: { type: 'number' }, minItems: 3, maxItems: 3 };
const hex = { type: 'string', description: 'Six-digit hexadecimal RGB with # prefix, e.g. #A98A70' };

export const spaceAnalyzerSchema = {
  type: 'object', additionalProperties: false,
  required: ['setting', 'bounds', 'groundColor', 'backgroundColor', 'parts', 'designGroups', 'architectureReview', 'lighting', 'camera', 'referenceAspect', 'referenceAnchors', 'surfaceMaterials', 'appearanceSummary', 'assumptions', 'unsupportedDetails'],
  properties: {
    setting: { type: 'string', enum: ['interior', 'exterior'] },
    bounds: { ...vector, description: 'Usable world extent [width X, height Y, depth Z] in metres' },
    groundColor: hex,
    backgroundColor: { ...hex, description: 'Distant visible environment or sky color, including what is visible through open sides or windows. Bright natural sky when daylight is visible; dark only when the reference is dark.' },
    parts: { type: 'array', minItems: 1, maxItems: 100, items: {
      type: 'object', additionalProperties: false,
      required: ['id', 'kind', 'shape', 'parentId', 'name', 'position', 'yawDeg', 'pitchDeg', 'rollDeg', 'frontDeg', 'dimensions', 'color', 'usable', 'materialIndex', 'visibility', 'note'],
      properties: {
        id: { type: 'string', description: 'Unique lowercase hyphenated ID' },
        kind: { type: 'string', enum: PART_KINDS },
        shape: { type: 'string', enum: PART_SHAPES, description: 'How to draw it: box, cylinder (round column or trunk), arch (wall or frame with an opening), stalk-cluster (bamboo, reeds or any clump of thin vertical stems), canopy-tree (trunk with a rounded crown), mass (shrubs, hedge or distant vegetation as one soft volume)' },
        parentId: { type: ['string', 'null'], description: 'ID of the part this one belongs to (a seat back, canopy or footstool belongs to its seat), or null' },
        name: { type: 'string' },
        position: { ...vector, description: 'Centre of the part bounding box in metres' },
        yawDeg: { type: 'number', description: 'Yaw around the Y axis in degrees' },
        pitchDeg: { type: 'number', description: 'Pitch about local X after yaw, in degrees; 0 for upright/level parts' },
        rollDeg: { type: 'number', description: 'Roll about local Z after yaw and pitch, in degrees; 0 for upright/level parts' },
        frontDeg: { type: ['number', 'null'], description: 'World direction the front of a seat, door or other oriented object faces, in degrees around Y: 0 faces +Z (toward the image camera), 90 faces +X, 180 faces -Z, -90 faces -X; null when it has no front' },
        dimensions: { ...vector, description: 'Bounding box [width X, height Y, depth Z] in metres before rotation' },
        color: hex,
        usable: { type: 'string', enum: PART_USES, description: 'stand: a person can stand or kneel on its top; sit: its top is a sitting surface; blocked: solid, people cannot pass; passable: people can walk through it (doorway, light undergrowth)' },
        materialIndex: { type: ['integer', 'null'], minimum: 0, maximum: 5, description: 'Index into surfaceMaterials of its main surface, or null' },
        visibility: { type: 'string', enum: ['visible', 'partial', 'guessed'], description: 'visible: clearly seen; partial: cropped or partly hidden; guessed: inferred, not seen' },
        note: { type: 'string' }
      }
    } },
    designGroups: { type: 'array', maxItems: 20, items: {
      type: 'object', additionalProperties: false, required: ['name', 'description', 'rootIds', 'aliases'],
      properties: { name: { type: 'string' }, description: { type: 'string' }, rootIds: { type: 'array', minItems: 1, items: { type: 'string' } }, aliases: { type: 'array', maxItems: 6, items: { type: 'string' } } }
    } },
    architectureReview: { type: 'array', minItems: STRUCTURAL_KINDS.length, maxItems: STRUCTURAL_KINDS.length, items: {
      type: 'object', additionalProperties: false, required: ['kind', 'status', 'note'],
      properties: { kind: { type: 'string', enum: STRUCTURAL_KINDS }, status: { type: 'string', enum: ['represented', 'partial', 'omitted', 'not-visible'] }, note: { type: 'string', description: 'Identify major represented, missing or uncertain structural features. Fine ornament does not count as a structural omission.' } }
    } },
    lighting: { type: 'object', additionalProperties: false,
      required: ['keyPosition', 'keyTarget', 'keyColor', 'keyIntensity', 'ambientSkyColor', 'ambientGroundColor', 'ambientIntensity', 'exposure', 'softness', 'shadowStrength'],
      properties: {
        keyPosition: vector, keyTarget: vector, keyColor: hex,
        keyIntensity: { type: 'number', minimum: 0, maximum: 5 },
        ambientSkyColor: hex, ambientGroundColor: hex,
        ambientIntensity: { type: 'number', minimum: 0, maximum: 5, description: 'Diffuse environment fill, with enough indirect light to match the shadowed surfaces in the reference.' },
        exposure: { type: 'number', minimum: 0.35, maximum: 3, description: 'Relative image exposure multiplier, 1 is neutral; infer from the reference brightness.' },
        softness: { type: 'number', minimum: 0, maximum: 1, description: '0 = hard direct light, 1 = very soft diffuse shadows.' },
        shadowStrength: { type: 'number', minimum: 0, maximum: 1, description: '0 = no direct-light shadow, 1 = full shadow. Match observed shadow contrast.' }
      } },
    camera: { type: 'object', additionalProperties: false, required: ['position', 'target', 'fov'],
      properties: { position: vector, target: vector, fov: { type: 'number', description: 'Vertical field of view in degrees' } } },
    referenceAspect: { type: 'number', description: 'Width divided by height of the first image' },
    referenceAnchors: { type: 'array', minItems: 1, maxItems: 8, items: { type: 'object', additionalProperties: false, required: ['partId', 'box'],
      properties: { partId: { type: 'string' }, box: { type: 'array', minItems: 4, maxItems: 4, items: { type: 'number' }, description: 'Measured [left, top, right, bottom] of the part in the first image, as 0 to 1 fractions of image width and height' } } } },
    surfaceMaterials: { type: 'array', minItems: 6, maxItems: 6, items: { type: 'string' }, description: 'Six close-up surface samples visible in the image' },
    appearanceSummary: { type: 'string', description: 'Materials, palette, period character and light quality, without layout or composition' },
    assumptions: { type: 'array', items: { type: 'string' } },
    unsupportedDetails: { type: 'array', items: { type: 'string' } }
  }
};

export const spaceAnalyzerPrompt = `Analyze the attached reference images of the same physical location and rebuild its physical layout as simple 3D blocking for film previsualization. Use the first image as the coordinate reference; reconcile other supplied view directions into the same space.

Coordinate convention: metres, Y up; the walkable ground top is y = 0. X increases to screen right and Z toward the first image's camera, which looks toward -Z. Every part is centred at position, with local dimensions [width X, height Y, depth Z]. Rotate in intrinsic YXZ order: yaw around Y, pitch around local X, roll around local Z. Give unrotated pitch and roll as 0.

Preserve all major visible structures affecting spatial composition, recognition, occlusion or light, including floors, walls, ceiling slabs, pitched roof panels, major crossbeams/rafters, pillar rows and substantial bases/capitals, railings, openings, raised platforms and steps. Use the generic part kinds ground, wall, pillar, platform, seat, door, tree, prop, roof, ceiling, beam, railing and opening. Model these with simple box/cylinder/arch or existing other suitable primitives. Use box parts for beams, roof slabs and railings; pitch or roll boxes for sloped roof panels. Model openings as actual empty gaps between separate wall/roof segments. Also emit a non-solid opening marker enclosing each major open bay, window or passage. An open doorway is an opening; use door only for a physical door leaf. Never fill a visible opening with a solid box. Show coarse exterior masses or vegetation beyond open sides when they are clearly visible; avoid invented scenery.

Model a seat's back, canopy, supports and footrest as separate parts with its parentId. Give any oriented seat or door frontDeg. Preserve symmetry, major repeated structural bays, relative spacing, height and proportions. Omit fine carvings, ornament, lattice patterns, minor moldings, small repeated details and fine foliage. Use up to 100 parts and spend the part budget on structural features before decoration. Use visible, partial or guessed visibility to indicate evidence; do not invent unsupported structures.

Identify important visible object designs in designGroups (only furnishings or props important to visual continuity). Use the exact root part IDs of complete objects; their child geometry is included automatically. Group identical design instances together when the reference supports shared design, even when size or position differs. Separate visibly distinct designs; never group by primitive shape alone. Provide concise semantic aliases for linking to extracted prop names. Do not include ordinary structural parts or every decoration.

For architectureReview, return one entry for each of roof, ceiling, beam, opening, wall, pillar, railing, platform and seat. Mark represented only when the actual major geometry or non-solid opening marker is included; partial if major portions are missing or inaccurate; omitted if visible but not modeled; not-visible only when absent or not observable. Explain all partial/omitted features in the note. Do not silently omit critical features, even when the part budget is exhausted.

Estimate realistic human-scale dimensions and the first image's camera position, target and vertical FOV, matching the relative screen positions and visible extent of the major structures. Use one metric scale for everything: a seat, its platform, the hall width, pillar height and camera eye height must agree with each other as well as with the image. Connect each end wall to the roof above it, or mark the space between them as an opening. Give referenceAnchors for up to 8 unobstructed, unrotated parts at different depths, always including the main seat or focal object, with their boxes measured from the image rather than computed from your layout. Seats/platforms must rest on a support. Estimate world-space directional light and sky/ground ambient fill from the master. Match the observed shadow softness, contrast and overall exposure, including diffuse and bounced daylight from multiple visible openings. For softly lit spaces, avoid using harsh direct light with weak fill; for dark scenes use naturally lower fill and exposure. Choose backgroundColor from the visible distant sky or environment, especially through open side corridors and upper openings, rather than assuming every interior has a dark background. Keep the lighting independent of camera position.

List six close-up surface material samples and a short appearance summary for a separate material reference sheet. Report structural limitations in architectureReview and other fine details the blocking cannot represent in unsupportedDetails. Describe only the reference images; do not include characters or story content. Return the structured analysis only.`;
