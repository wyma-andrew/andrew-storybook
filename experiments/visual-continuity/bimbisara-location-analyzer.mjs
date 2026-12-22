import { basename, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { analyzerSchema, analyzerPrompt, compileAnalysisCandidate } from './palace-location-analyzer.mjs';

const hexSchema = { type: 'string', description: 'Six-digit hexadecimal RGB, including # prefix, e.g. #A98A70' };
export const bimbisaraAnalyzerSchema = structuredClone(analyzerSchema);
const planSchema = bimbisaraAnalyzerSchema.properties.plan.properties;
planSchema.backgroundColor = hexSchema;
for (const group of Object.values(planSchema.materials.properties)) {
  for (const [key, value] of Object.entries(group.properties)) {
    group.properties[key] = value.type === 'array' ? { type: 'array', items: hexSchema } : hexSchema;
  }
}
for (const key of ['keyColor', 'ambientSkyColor', 'ambientGroundColor']) planSchema.lighting.properties[key] = hexSchema;

export const bimbisaraAnalyzerPrompt = analyzerPrompt.replace(
  'Stone and wood palettes and wall colors are RGB integer values from 0 to 16777215.',
  'Estimate restrained sandstone, warm stone and dark brown wood using six-digit hexadecimal RGB strings (#RRGGBB) for all material, background and lighting colors. Avoid saturated red, green or other decorative colors not visible in this image.'
) + `

Scene-specific requirements for this new approved Bimbisara audience chamber: analyze only the attached image. The throne and raised dais are on screen-right, turned inward toward screen-left; maintain +X world position for the throne and platform and world -X facing by using the same [0,pi,0] Y rotation for all three throne elements. Keep exactly three prominent, freestanding rear pillars, preserving their spacing and an open central floor. Approximate corner piers, left-window sill and side walls using simple existing wall boxes where useful, without blocking the upper-left natural light. Do not model actual windows, ceiling or decorative detailing. The upper-left openings imply an elevated left-hand key source (keyPosition.x < keyTarget.x and keyPosition.y > keyTarget.y), with subdued warm sandstone surfaces and natural ambient light.

For throne contact, estimate the platform top and place base bottom on it. Use the inferred base as anchor. Seat bottom and back bottom must meet the base top; center the seat and back horizontally across the base's Z axis. The backrest is at the rear (+X side), with its forward face touching the seat rear face. The seat depth plus back thickness should fit within the inferred base depth, and their widths should fit on the base. Use distinct aligned components and choose dimensions to support these contacts. Provide one matching camera with the throne and platform visible on the right, all three rear pillars visible, and the central floor visible. Report uncertain dimensions, unsupported windows, ceiling, sculptural capitals/medallions, and daylight approximation. No previous location data is available. Return the specified structured analysis.`;

export const audienceChamberAnalyzerPrompt = analyzerPrompt.replace(
  'Stone and wood palettes and wall colors are RGB integer values from 0 to 16777215.',
  'Use six-digit hexadecimal RGB strings (#RRGGBB) for all material, background and lighting colors.'
) + '\nAnalyze the supplied royal audience chamber independently. Use one axis-aligned floor, one raised dais and one throne with three aligned components. Place the throne on either side of the room facing inward along the X axis (Y rotation 0 on the left or pi on the right). Keep a clear central floor for dialogue. Infer pillar count, lighting, dimensions and camera from the image. Use IDs floor, dais-platform, throne-base, throne-seat and throne-back for these elements. Report unsupported details and uncertainty.';

function requireCheck(condition, message) {
  if (!condition) throw new Error(message);
}

function rgb(value) {
  requireCheck(typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value), 'Invalid hexadecimal color');
  return Number.parseInt(value.slice(1), 16);
}

function normalizeColors(raw) {
  const analysis = structuredClone(raw);
  const plan = analysis.plan;
  plan.backgroundColor = rgb(plan.backgroundColor);
  for (const palette of Object.values(plan.materials)) {
    for (const [key, value] of Object.entries(palette)) palette[key] = Array.isArray(value) ? value.map(rgb) : rgb(value);
  }
  for (const key of ['keyColor', 'ambientSkyColor', 'ambientGroundColor']) plan.lighting[key] = rgb(plan.lighting[key]);
  return analysis;
}

export function compileBimbisaraAnalysis(raw, masterFilename) {
  const analysis = normalizeColors(raw);
  const plan = analysis.plan;
  const location = {
    id: 'bimbisara-royal-audience-chamber-candidate', name: 'Bimbisara Royal Audience Chamber',
    assets: {
      masterLocation: { id: 'bimbisara-master', filename: masterFilename, approved: true },
      materialReference: { id: 'bimbisara-materials', filename: 'Environment-Materials-Bimbisara-Audience-Chamber.png', approved: false },
      keyObjects: [{ id: 'throne', filename: 'Key-Object-Bimbisara-Audience-Chamber-Throne.png', designSourceFilename: masterFilename, approved: false }]
    }
  };
  const rawResult = compileAnalysisCandidate(analysis, location);
  const elements = analysis.plan.elements;
  const single = (kind) => {
    const matching = elements.filter(element => element.kind === kind);
    requireCheck(matching.length === 1, `Expected one ${kind} element`);
    return matching[0];
  };
  const platform = single('platform'), base = single('throne-base'), seat = single('throne-seat'), back = single('throne-back');
  requireCheck(platform.position[0] > 0 && base.position[0] > 0, 'Throne and platform must be on the right');
  requireCheck(elements.filter(element => element.kind === 'pillar').length === 3, 'Expected three prominent rear pillars');
  requireCheck(plan.lighting.keyPosition[0] < plan.lighting.keyTarget[0] && plan.lighting.keyPosition[1] > plan.lighting.keyTarget[1], 'Expected an elevated left-hand light');
  requireCheck(Math.abs(platform.rotation[0]) < 0.001 && Math.abs(platform.rotation[2]) < 0.001 && Math.abs(Math.sin(platform.rotation[1])) < 0.001, 'Platform must be axis-aligned');
  requireCheck(seat.dimensions[0] + back.dimensions[0] <= base.dimensions[0] + 0.0001 &&
    seat.dimensions[2] <= base.dimensions[2] + 0.0001 && back.dimensions[2] <= base.dimensions[2] + 0.0001, 'Throne component dimensions cannot fit on the base');
  requireCheck(Math.abs(base.position[0] - platform.position[0]) + base.dimensions[0] / 2 <= platform.dimensions[0] / 2 + 0.0001 &&
    Math.abs(base.position[2] - platform.position[2]) + base.dimensions[2] / 2 <= platform.dimensions[2] / 2 + 0.0001, 'Throne does not fit on raised platform');
  const corrections = [...rawResult.validation.corrections];
  const align = (element, position) => {
    const rotation = [0, Math.PI, 0];
    if (element.position.some((v, i) => Math.abs(v - position[i]) > 0.000001) ||
      element.rotation.some((v, i) => Math.abs(v - rotation[i]) > 0.000001)) {
      corrections.push({ elementId: element.id, reason: 'Align left-facing throne support and join surfaces using inferred base and component dimensions.',
        previousPosition: element.position, position, previousRotation: element.rotation, rotation });
    }
    element.position = position;
    element.rotation = rotation;
  };
  const platformTop = platform.position[1] + platform.dimensions[1] / 2;
  const baseTop = platformTop + base.dimensions[1];
  const baseRear = base.position[0] + base.dimensions[0] / 2;
  const backFront = baseRear - back.dimensions[0];
  align(base, [base.position[0], platformTop + base.dimensions[1] / 2, base.position[2]]);
  align(seat, [backFront - seat.dimensions[0] / 2, baseTop + seat.dimensions[1] / 2, base.position[2]]);
  align(back, [baseRear - back.dimensions[0] / 2, baseTop + back.dimensions[1] / 2, base.position[2]]);
  const result = compileAnalysisCandidate(analysis, location);
  return { ...result, validation: { ...result.validation, corrections, rightFacingInward: true, threeRearPillars: true, throneAligned: true, upperLeftLighting: true } };
}

export function compileAudienceChamberAnalysis(raw, masterFilename, id, name) {
  const analysis = normalizeColors(raw);
  const elements = analysis.plan.elements;
  for (const [kind, id] of [['floor', 'floor'], ['platform', 'dais-platform'], ['throne-base', 'throne-base'], ['throne-seat', 'throne-seat'], ['throne-back', 'throne-back']]) {
    const matching = elements.filter(element => element.kind === kind);
    requireCheck(matching.length === 1 && matching[0].id === id, `Expected one ${kind} with ID ${id}`);
  }
  const location = { id, name, assets: {
    masterLocation: { id: id + '-master', filename: masterFilename, approved: true },
    materialReference: { id: id + '-materials', filename: 'Environment-Materials-' + id + '.png', approved: false },
    keyObjects: [{ id: 'throne', filename: 'Key-Object-' + id + '-Throne.png', designSourceFilename: masterFilename, approved: false }]
  } };
  return compileAnalysisCandidate(analysis, location);
}

async function run(imagePath, outputDirectory) {
  const directory = resolve(outputDirectory);
  await mkdir(directory, { recursive: true });
  const image = await readFile(imagePath);
  requireCheck(image[0] === 0xff && image[1] === 0xd8 && image.length <= 8 * 1024 * 1024, 'Expected a JPEG no larger than 8 MiB');
  const url = process.env.DHAMMA_CODEX_WORKER_URL?.trim();
  const token = process.env.DHAMMA_CODEX_WORKER_TOKEN?.trim();
  requireCheck(url && token, 'Existing Codex worker configuration is missing');
  const save = (name, value) => writeFile(join(directory, name), JSON.stringify(value, null, 2) + '\n', { flag: 'wx' });
  await save('request-attempt.json', { provider: 'codex-worker', image: resolve(imagePath), attempt: 1 });
  const response = await fetch(`${url.replace(/\/+$/, '')}/blocking-location`, {
    method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ imageBase64: image.toString('base64') }), signal: AbortSignal.timeout(260000), redirect: 'error'
  });
  if (!response.ok) throw Error(`Codex worker returned ${response.status}`);
  const raw = await response.json();
  await save('ai-analysis.json', raw);
  try {
    const result = compileBimbisaraAnalysis(raw, basename(imagePath));
    await save('semantic-plan.json', result.semanticPlan);
    await save('compiled-location.json', result.compiled);
    await save('validation.json', result.validation);
    console.log(JSON.stringify(result.validation));
  } catch (error) {
    await save('validation.json', { passed: false, error: error.message });
    throw error;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [imagePath, outputDirectory] = process.argv.slice(2);
  if (!imagePath || !outputDirectory) throw new Error('Usage: node bimbisara-location-analyzer.mjs <approved JPEG> <new output directory>');
  await run(imagePath, outputDirectory);
}
