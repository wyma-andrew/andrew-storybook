import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compilePalaceLocation } from './palace-environment.js';
import { palaceLighting } from './lighting.js';
import samplePlan from './palace-semantic-plan.json' with { type: 'json' };

const number = { type: 'number' };
const integer = { type: 'integer' };
const string = { type: 'string' };
const boolean = { type: 'boolean' };
const array = (items) => ({ type: 'array', items });
const object = (properties) => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false });
const choice = (...values) => ({ type: 'string', enum: values });
const nullable = (schema) => ({ anyOf: [schema, { type: 'null' }] });
const vector = array(number);
const kinds = ['floor', 'wall', 'pillar', 'platform', 'step', 'throne-base', 'throne-seat', 'throne-back'];

const lightingSchema = object({
  keyColor: integer, keyIntensity: number, keyPosition: vector, keyTarget: vector,
  ambientSkyColor: integer, ambientGroundColor: integer, ambientIntensity: number
});
const cameraSchema = object({ position: vector, target: vector, fov: number });
const materialSchema = object({
  stone: object({ floor: array(integer), platform: array(integer), grout: integer, shaft: integer, molding: integer, carving: integer, groove: integer }),
  wood: object({ body: integer, frame: integer, panel: integer, inset: integer, carving: integer }),
  walls: object({ back: integer, side: integer })
});
const elementSchema = object({
  id: string, name: string, kind: choice(...kinds), position: vector, rotation: vector, dimensions: vector,
  material: nullable(choice('back', 'side')),
  tiles: nullable(object({ columns: integer, rows: integer, surfaceOnly: boolean, palette: choice('floor', 'platform') }))
});

export const analyzerSchema = object({
  plan: object({ roomDimensions: vector, backgroundColor: integer, materials: materialSchema, elements: array(elementSchema), lighting: lightingSchema }),
  camera: cameraSchema,
  inferredDimensions: array(string),
  hiddenGeometryAssumptions: array(string),
  unsupportedDetails: array(string)
});

export const analyzerPrompt = `Analyze the single supplied empty historic palace image into a compact semantic 3D location plan and an approximate matching camera. Use the image as evidence; estimate options where scale or unseen geometry cannot be recovered. Do not invent people or unrelated props.
Coordinates: meters, right-handed Y-up; +X screen-right, +Z toward the viewer, camera looks generally along -Z. Use a consistent world origin near the horizontal center of the hall and floor top at Y=0. All positions are world-space box centers, rotations Euler XYZ in radians; dimensions [world-local width X, height Y, depth Z]. Camera position and target are world coordinates, vertical fov in degrees. Estimate camera independently of any existing shot.
Supported geometry kinds:
- floor: tiled slab. tiles.columns along X, tiles.rows along Z, surfaceOnly=true. Floor can extend beyond visible wall span to cover the camera foreground; infer this explicitly.
- wall: single solid box, material=back or side referring to palette. Avoid blocking the view with an unseen front wall.
- pillar: fixed square sandstone carved-pillar recipe with stacked base, capital and bands, designed for approximately 4-meter overall height; the profile and its absolute ornament dimensions are fixed. Each visible pillar has its own center/dimensions, no individual carvings.
- platform and step: rectangular tiled solid blocks, surfaceOnly=false, palette=platform. Place on floor or on platform with contact surfaces.
- throne-base, throne-seat, throne-back: separate solid components of one hardwood throne. The recipe is built with local forward +X, local lateral Z and up Y; keep all three rotations consistent (backrest normal +X). Backrest dimensions are [thickness along local X, height, width across local Z]; base and seat use [front-to-back length along local X, height, width across local Z]. Their centers must independently account for their world rotation and support/contact. Seat recipe includes fixed armrests, base has panels, back has fixed arch trim. Use coherent human seating proportions.
Use only supported kinds. No ceiling/beam/arch meshes, openings, textures, extra primitive types or detailed parts; explicitly list unsupported visible details and explain approximations. Report uncertainty for hidden extent, inferred scale, camera and lighting. Use unique lowercase hyphenated IDs; use null material for non-walls and null tiles for walls, pillars and throne parts. Tiled grids use positive integers with at most 499 tiles per element (prefer modest grids). Stone and wood palettes and wall colors are RGB integer values from 0 to 16777215. Include representative tile shades in the palettes. Lighting is a single directional warm key and hemisphere fill: estimate key world position/target, colors and intensities from image; keep intensities 0–5. Explain assumptions rather than claiming measured dimensions. Do not include asset IDs, references, approval states or shot plans. All geometry must be constructed with the provided semantic kinds only.`;

const finite = (value, min, max) => typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
const isVector = (value, min, max) => Array.isArray(value) && value.length === 3 && value.every((item) => finite(item, min, max));
const isColor = (value) => Number.isInteger(value) && finite(value, 0, 0xffffff);
const requireCheck = (condition, message) => {
  if (!condition) throw new Error(message);
};

export function validateAndCompileAnalysis(analysis, location) {
  const plan = analysis?.plan;
  requireCheck(plan && isVector(plan.roomDimensions, 0.5, 40), 'Invalid room dimensions');
  requireCheck(isColor(plan.backgroundColor), 'Invalid background color');
  const { stone, wood, walls } = plan.materials ?? {};
  requireCheck(stone && wood && walls, 'Missing material palettes');
  for (const palette of [stone.floor, stone.platform]) {
    requireCheck(Array.isArray(palette) && palette.length >= 1 && palette.length <= 12 && palette.every(isColor), 'Invalid tile palette');
  }
  for (const [palette, keys] of [[stone, ['grout', 'shaft', 'molding', 'carving', 'groove']], [wood, ['body', 'frame', 'panel', 'inset', 'carving']], [walls, ['back', 'side']]]) {
    requireCheck(keys.every((key) => isColor(palette[key])), 'Invalid material color');
  }
  const lighting = plan.lighting;
  requireCheck(lighting && [lighting.keyColor, lighting.ambientSkyColor, lighting.ambientGroundColor].every(isColor) &&
    [lighting.keyIntensity, lighting.ambientIntensity].every((value) => finite(value, 0, 5)) &&
    isVector(lighting.keyPosition, -60, 60) && isVector(lighting.keyTarget, -60, 60) &&
    lighting.keyPosition.some((value, index) => value !== lighting.keyTarget[index]), 'Invalid lighting');
  const camera = analysis.camera;
  requireCheck(camera && isVector(camera.position, -60, 60) && isVector(camera.target, -60, 60) &&
    finite(camera.fov, 20, 100) && camera.position.some((value, index) => value !== camera.target[index]), 'Invalid preview camera');
  for (const field of ['inferredDimensions', 'hiddenGeometryAssumptions', 'unsupportedDetails']) {
    requireCheck(Array.isArray(analysis[field]) && analysis[field].length > 0 && analysis[field].every((value) => typeof value === 'string' && value.trim()), `Missing ${field}`);
  }
  requireCheck(Array.isArray(plan.elements) && plan.elements.length > 0 && plan.elements.length <= 40, 'Invalid element count');
  const ids = new Set();
  let estimatedParts = 0;
  const elements = plan.elements.map((element) => {
    const { id, name, kind, position, rotation, dimensions, tiles, material } = element;
    requireCheck(typeof id === 'string' && /^[a-z][a-z0-9-]{0,39}$/.test(id) && id !== 'throne' && !ids.has(id), `Invalid or duplicate element ID: ${id}`);
    ids.add(id);
    requireCheck(typeof name === 'string' && name.trim() && name.length <= 100 && kinds.includes(kind), `Invalid element kind/name: ${id}`);
    requireCheck(isVector(position, -60, 60) && isVector(rotation, -Math.PI * 2, Math.PI * 2) && isVector(dimensions, 0.01, 50), `Invalid transform: ${id}`);
    const tiled = ['floor', 'platform', 'step'].includes(kind);
    if (tiled) {
      requireCheck(tiles && Number.isInteger(tiles.columns) && Number.isInteger(tiles.rows) && tiles.columns > 0 && tiles.rows > 0 &&
        tiles.columns * tiles.rows <= 499 && typeof tiles.surfaceOnly === 'boolean' &&
        tiles.surfaceOnly === (kind === 'floor') && ['floor', 'platform'].includes(tiles.palette), `Invalid tile parameters: ${id}`);
      estimatedParts += 1 + tiles.columns * tiles.rows;
    } else {
      requireCheck(tiles === null, `Unexpected tile parameters: ${id}`);
      estimatedParts += 40;
    }
    requireCheck(kind === 'wall' ? ['back', 'side'].includes(material) : material === null, `Invalid wall material: ${id}`);
    return {
      id, name, kind, position, rotation, dimensions,
      visibilityId: kind.startsWith('throne-') ? 'throne' : id,
      ...(tiled ? { tiles } : {}),
      ...(kind === 'wall' ? { material } : {})
    };
  });
  requireCheck(estimatedParts <= 1500, 'Geometry exceeds safe part budget');
  for (const kind of kinds) requireCheck(elements.some((element) => element.kind === kind), `Missing required Palace kind: ${kind}`);
  const assets = structuredClone(location?.assets ?? samplePlan.assets);
  assets.materialReference.approved = false;
  assets.keyObjects.forEach((asset) => { asset.approved = false; });
  const semanticPlan = {
    version: 1, kind: 'palace-semantic-location', id: location?.id ?? 'palace-ai-candidate', name: location?.name ?? 'Palace AI analyzed location',
    roomDimensions: plan.roomDimensions, backgroundColor: plan.backgroundColor, materials: plan.materials,
    elements, lighting: { ...palaceLighting, ...lighting }, assets
  };
  const compiled = compilePalaceLocation(semanticPlan);
  const parts = compiled.elements.flatMap((element) => element.parts);
  requireCheck(parts.length <= 1500 && parts.every((part) => part.geometry === 'box' && isVector(part.dimensions, 0.0001, 50) &&
    isVector(part.position, -60, 60) && isVector([part.rotation.x, part.rotation.y, part.rotation.z], -Math.PI * 2, Math.PI * 2) &&
    isColor(part.material.color)), 'Compiled geometry contains invalid parts');
  return { semanticPlan, compiled, validation: { passed: true, elements: elements.length, parts: parts.length, estimatedPartUpperBound: estimatedParts } };
}

export function compileAnalysisCandidate(analysis, location) {
  const candidate = structuredClone(analysis);
  const corrections = [];
  for (const element of candidate.plan.elements) {
    if (element.kind === 'step' && element.tiles === null) {
      element.tiles = { columns: 1, rows: 1, surfaceOnly: false, palette: 'platform' };
      corrections.push({ elementId: element.id, field: 'tiles', reason: 'Missing tile parameters; use one solid stone step block.', value: element.tiles });
    }
  }
  const result = validateAndCompileAnalysis(candidate, location);
  return { ...result, validation: { ...result.validation, corrections } };
}

async function run(imagePath, outputDirectory) {
  const directory = resolve(outputDirectory);
  await mkdir(directory, { recursive: true });
  const input = await readFile(imagePath);
  const model = process.env.MOVIE_RECAP_VISION_MODEL || 'gpt-5.4-mini';
  const save = (filename, value) => writeFile(join(directory, filename), JSON.stringify(value, null, 2) + '\n', { flag: 'wx' });
  await save('request-attempt.json', { model, image: resolve(imagePath), maxRetries: 0 });
  const { default: openaiModule } = await import('../../lib/openai.ts');
  const response = await openaiModule.openai().chat.completions.create({
    model, reasoning_effort: 'medium', max_completion_tokens: 12000,
    messages: [
      { role: 'system', content: analyzerPrompt },
      { role: 'user', content: [{ type: 'text', text: 'Analyze this approved empty Master Location.' }, { type: 'image_url', image_url: { url: `data:image/png;base64,${input.toString('base64')}`, detail: 'high' } }] }
    ],
    response_format: { type: 'json_schema', json_schema: { name: 'palace_location_analysis', schema: analyzerSchema, strict: true } }
  }, { maxRetries: 0, timeout: 180000 });
  const choice = response.choices[0];
  await save('usage.json', { model: response.model, usage: response.usage, finishReason: choice?.finish_reason });
  if (!choice?.message.content || choice.finish_reason !== 'stop') throw new Error('Vision response incomplete or refused.');
  const analysis = JSON.parse(choice.message.content);
  await save('ai-analysis.json', analysis);
  try {
    const { semanticPlan, compiled, validation } = compileAnalysisCandidate(analysis);
    await save('semantic-plan.json', semanticPlan);
    await save('compiled-location.json', compiled);
    await save('validation.json', validation);
    console.log(JSON.stringify({ validation, model: response.model, usage: response.usage }));
  } catch (error) {
    await save('validation.json', { passed: false, error: error.message });
    throw error;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [imagePath, outputDirectory] = process.argv.slice(2);
  if (!imagePath || !outputDirectory) throw new Error('Usage: node --import tsx palace-location-analyzer.mjs <approved PNG> <new output directory>');
  await run(imagePath, outputDirectory);
}
