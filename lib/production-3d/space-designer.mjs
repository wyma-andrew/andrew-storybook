import { BACKDROP_ARRANGEMENTS, backdropCopies, layBackdrop } from './backdrop.js';
import { designBackground, periodOf, placeBackground } from './period-guide.js';
import { spaceAnalyzerSchema } from './space-analyzer.mjs';
import { compileSpace, STRUCTURAL_KINDS } from './space.js';

/** @param {any} schema @param {Record<string, string>} descriptions */
function describe(schema, descriptions) {
  for (const [key, description] of Object.entries(descriptions)) schema.properties[key].description = description;
}

const metres = description => ({ type: 'number', description });

/** @param {any} part @param {any} hex */
function backdropSchema({ shape, dimensions, materialIndex }, hex) {
  const properties = {
    name: { type: 'string', description: 'What one copy is, as a plain English name that follows the same naming rules as a part' },
    kind: { type: 'string', enum: ['wall', 'tree', 'prop'], description: 'wall for a building' },
    shape: { type: 'string', enum: shape.enum.filter(item => item !== 'arch') },
    dimensions: { ...dimensions, description: 'Typical size of one copy [width X, height Y, depth Z] in metres. Code varies it.' },
    color: hex, materialIndex,
    arrangement: { type: 'string', enum: BACKDROP_ARRANGEMENTS, description: 'rows: lines of buildings or planted trees with lanes between them; scattered: loose and irregular' },
    spacing: metres('Free distance between two copies in metres'),
    area: { type: 'object', additionalProperties: false, required: ['west', 'east', 'north', 'south'], description: 'Rectangle to fill, in world metres',
      properties: { west: metres('Smallest X'), east: metres('Largest X'), north: metres('Smallest Z'), south: metres('Largest Z') } },
  };
  return { type: 'array', maxItems: 12, description: 'What the place continues with beyond the parts, or an empty list', items: { type: 'object', additionalProperties: false, required: Object.keys(properties), properties } };
}

function designerSchema() {
  /** @type {any} */
  const schema = structuredClone(spaceAnalyzerSchema);
  const unused = ['referenceAnchors', 'referenceAspect', 'unsupportedDetails', 'architectureReview'];
  for (const key of unused) delete schema.properties[key];
  const { camera, parts, lighting, surfaceMaterials } = schema.properties;
  parts.maxItems = 115;
  describe(parts.items, {
    frontDeg: 'World direction the front of a building, stall, seat, door or other oriented object faces, in degrees around Y: 0 faces +Z, 90 faces +X, 180 faces -Z, -90 faces -X; null when it has no front',
    visibility: 'Always visible: you design this place',
    note: 'Its purpose in the place, short',
  });
  describe(lighting, { ambientIntensity: 'Diffuse environment fill', exposure: 'Relative exposure, 1 is neutral', shadowStrength: '0 = no direct-light shadow, 1 = full shadow' });
  surfaceMaterials.description = 'The six main surface materials of the place, each described as a close-up sample';
  schema.properties.backgroundColor.description = 'Distant sky color, or what is seen outside an interior';
  camera.description = 'First view, from one end of the place';
  schema.properties = {
    layoutPlan: { type: 'string', description: 'Written first: the plan of the place as seen from above. Where people move and act, what stands on the north, east, south and west, what closes the view on each side, and what makes each side different. Say whether the place is small and closed or a piece of something larger, how far it reaches, and what continues past it on each side.' },
    ...schema.properties,
    backdrop: backdropSchema(parts.items.properties, schema.properties.groundColor),
    reverseCamera: { ...camera, description: 'Second view, from the opposite end, looking back' },
  };
  schema.required = Object.keys(schema.properties);
  return schema;
}

export const spaceDesignerSchema = designerSchema();

export const spaceDesignerPrompt = `Design a story location as simple 3D blocking for film previsualization. There is no reference image. You are the production designer: read the story, its scenes when they exist, and the location description, then build the whole place in every direction, because cameras will later look at it from any side.

Design
- Start from the action: where people enter, walk, work, meet and leave. Give that space realistic room, then build the place around it.
- Complete the place on all four sides. From the middle of the action area, a person turning a full circle must see believable surroundings in every direction: foreground objects, buildings or nature behind them, and a far background closing the view. No side may end in empty ground.
- Make it look grown over time, not generated: vary building width, height, depth, setback and angle; let a street bend or widen; group goods near their owners; leave some gaps, side lanes and quiet spots. Do not mirror the two sides or repeat equal spacing. Give each direction its own recognizable landmark.
- Give the place its true size. Most outdoor places are a piece of something larger: a market is one quarter of a city, a clearing is one spot in a forest, a landing is one stretch of a river. Show such a piece wide and let what surrounds it go on past the view. A place that really is small or closed, such as a room, a hut yard or a cave, stays small. Judge it from what the story, its scenes and the name of the place need.
- Never shrink a larger place into a closed ring. Put a city wall, fence, river or shore only on the side where it belongs, in its real length, running out of sight, not around everything.
- Follow the period and region. periodBackground and knownPlaces, when given, are knowledge for what the story leaves open, never an order. What knownPlaces says about this very place goes before the general periodBackground. Include everyday things people there would really use, also when the story does not name them. Do not add people or animals.
- Everything the story, the scenes or the description names must exist. Keep walking routes and the spots for action free.

Coordinates
Metres, Y up, walkable ground top at y = 0. +X is east, -Z is north. Every part is centred at position with local dimensions [width X, height Y, depth Z]. Rotation order is yaw around Y, then pitch around local X, then roll around local Z; 0 when level. Keep the action area near the origin. Use one human scale: a person is 1.7 m, a storey about 2.8 m, a market table 0.8 m high. Parts must stand on the ground or on another part and must not run into each other.

How parts are drawn
- One wall box named as a building and with no separate roof over it is drawn as a complete building with walls, door, windows and roof, filling the whole box. The name decides the roof: "Timber house" slopes to four sides, "Tiled house" and "Thatched hut" have a ridge, "Mud-brick house" is flat, "Temple", "Monastery" and "Palace" have two tiers, "Watchtower" has battlements. Mix them as the place would. Use one box for each ordinary building: kind wall, height to the ridge, frontDeg toward the street. Build only a few important buildings near the action from separate walls, pillars, roofs, openings and platforms.
- A thick wall box named "City wall", "Fort wall" or similar is drawn with battlements, and so are its towers and bastions under a name such as "Fort bastion". Under a plain name, such as "Rough stone wall" or "Stone bastion", they have a plain top.
- Props are drawn by the last noun of a plain English name that says what the object is, filling their box. A "Market stall" 2.2 to 2.8 m high comes with its own posts, cloth roof, table and goods. Others, for example: handcart, bullock cart, crate, basket, barrel, clay pot, water jar, sack, table, bench, well, awning, parasol, ladder, firewood pile, hay stack, rope coil, loom, potter's wheel, scales, shrine, pavilion, oil lamp, banner, flower garland, fruit tray, rice heap, brick stack, clothesline. Give each object its real proportions and one part.
- Nature is drawn by name too: a prop "Mossy boulder", a platform "Rocky ledge" or "River bank" and a wall "Cliff face" or "Cave wall" get rough, uneven sides. Worked words such as step, slab, block, terrace or dais give straight, built edges, so use them only for what people made.
- Trees are kind tree with shape canopy-tree, bamboo is stalk-cluster, shrubs and hills are mass. The camera sees 600 m. Put hills behind everything else, 200 to 350 m away and 50 to 110 m high, and make the ground reach past them.
- Every ground is a box of its own, and groundColor draws nothing. For an outdoor place, start with one ground box under everything, out past the hills, with its top at y = 0. Streets, squares and fields are thin ground boxes on it, their tops 1 to 3 cm higher. Water is a thin ground box on it too, usable blocked. Only for a river bed, pit or valley that is really lower, leave it out of the ground box and use several boxes around it.
- Model an open gateway as wall segments with a real gap, a part above it, and a non-solid opening marker. Use an awning as a thin pitched roof box.
- Use parts for the area of the action, its landmarks, and the main routes, walls, water and hills. Continue the main routes with long ground boxes, because the backdrop keeps them free.
- backdrop continues the place past its parts without using any: each entry fills a rectangle with up to hundreds of copies of one thing, such as houses, huts, tents, trees, palms, rocks, haystacks or boats. It is drawn from 40 m away from the origin, never on a part, route, water or other ground box. For a wide place, cover every side that continues, out to 120 to 250 m, and mix 2 to 4 kinds of things on each side, so it does not look copied. Cover only ground where the thing belongs: no houses outside a city gate when the story has open country there. Use an empty list for an interior or a place that is closed.
- Use 90 to 115 parts for a rich place, fewer for a simple one. Spend them within 40 m of the action first, then on closing every side. An interior needs its floor, walls on all four sides, ceiling or roof, and openings; use as many parts as the room needs.

Give materials, palette and light from the period, the description and the time of day. Group repeated important furnishings in designGroups by exact part id, with aliases for the named props. Write everything in English. Give two cameras, standing in free space at a height of 1.6 to 5 m with a field of view of 40 to 55 degrees: camera introduces the place from one end, reverseCamera looks back from the other end at the sides the first one does not show. Return the structured design only.`;

/** What the designer gets to read about one location. @param {import('./model').Production} production @param {import('./model').Location} location */
export function designerContext(production, location) {
  const nameOf = id => production.characters.find(character => character.id === id)?.name;
  const scenes = production.scenes.filter(scene => scene.locationId === location.id);
  const periodBackground = designBackground(periodOf(production));
  const knownPlaces = placeBackground({ period: periodOf(production), here: `${location.name}\n${location.description ?? ''}`, story: production.script });
  return 'Project:\n' + JSON.stringify({
    story: production.script,
    location: { name: location.name, description: location.description, ...(location.situation ? { situation: location.situation } : {}) },
    ...(periodBackground ? { periodBackground } : {}),
    ...(knownPlaces ? { knownPlaces } : {}),
    otherLocations: production.locations.filter(item => item.id !== location.id).map(item => item.name),
    significantProps: production.props.filter(prop => prop.source !== 'location').map(({ name, description }) => ({ name, description })),
    ...(scenes.length ? { scenes: scenes.map(scene => ({ action: scene.action, people: scene.actors.map(actor => nameOf(actor.characterId)).filter(Boolean), lighting: scene.lighting, shots: scene.shots.map(shot => shot.action) })) } : {}),
  });
}

const EYE = 1.7, REACH = 350, RAYS = 24;
const SIDES = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];

/** Sides where someone standing in the middle sees nothing but empty ground. @param {import('./model').Space} space */
export function openSides(space) {
  const solid = [...space.parts, ...backdropCopies(space)].filter(part => part.kind !== 'ground' && part.kind !== 'opening' && part.position[1] + part.dimensions[1] / 2 > EYE);
  const meets = (part, dx, dz) => {
    const yaw = part.yawDeg * Math.PI / 180, cos = Math.cos(yaw), sin = Math.sin(yaw);
    const start = [part.position[2] * sin - part.position[0] * cos, -part.position[0] * sin - part.position[2] * cos];
    const along = [dx * cos - dz * sin, dx * sin + dz * cos], half = [part.dimensions[0] / 2, part.dimensions[2] / 2];
    let near = 0, far = REACH;
    for (const axis of [0, 1]) {
      if (Math.abs(along[axis]) < 1e-9) { if (Math.abs(start[axis]) > half[axis]) return false; continue; }
      const ends = [-half[axis], half[axis]].map(edge => (edge - start[axis]) / along[axis]);
      near = Math.max(near, Math.min(...ends)); far = Math.min(far, Math.max(...ends));
    }
    return near <= far;
  };
  const per = RAYS / SIDES.length;
  return SIDES.filter((_, side) => Array.from({ length: per }, (_, index) => (side * per + index - (per - 1) / 2) * 2 * Math.PI / RAYS)
    .every(angle => !solid.some(part => meets(part, Math.sin(angle), -Math.cos(angle)))));
}

/** A place designed from the story. @param {any} raw @param {string} id @param {string} name */
export function compileDesign(raw, id, name) {
  const kinds = new Set(Array.isArray(raw?.parts) ? raw.parts.map(part => part?.kind) : []);
  /** @type {import('./model').Space} */
  const space = compileSpace({ ...raw, architectureReview: STRUCTURAL_KINDS.map(kind => ({ kind, status: kinds.has(kind) ? 'represented' : 'not-visible', note: '' })) }, id, name);
  const backdrop = layBackdrop(raw?.backdrop, space);
  if (backdrop.length) space.backdrop = backdrop;
  const lost = space.setting === 'interior' || !Array.isArray(raw?.backdrop) ? [] : raw.backdrop.map(item => String(item?.name || 'scenery')).filter(name => !backdrop.some(item => item.name === name.slice(0, 80)));
  if (lost.length) space.warnings.push(`No room was found for this planned scenery: ${[...new Set(lost)].join(', ')}.`);
  const open = openSides(space);
  if (open.length) space.warnings.push(`Nothing closes the view to the ${open.join(', ')}. Build this location again, or keep cameras away from there.`);
  return space;
}
