// P0 throwaway spike page: compile both locations, stage, render the four shots, write PNGs and prompts.
import { compileSpace, supportTop, partTop } from './space.js';
import { applyManual } from './manual.js';
import { resolveStaging } from './staging.js';
import { wideCamera, overShoulderCamera } from './cameras.js';
import { renderShot } from './render.js';
import { shots, characters } from './scenes.js';
import { materialSheetPrompt, characterPrompt, shotPrompt } from './prompts.js';

const params = new URLSearchParams(location.search);
const prefix = params.get('prefix') ?? '';
const save = (name, data) => fetch('/save', { method: 'POST', body: JSON.stringify({ name, data }) });

async function hash(text) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].slice(0, 6).map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

const spaces = {};
for (const name of ['palace', 'grove']) {
  const raw = await (await fetch(`./out/${prefix}${name}-analysis.json`, { cache: 'no-store' })).json();
  spaces[name] = applyManual(name, compileSpace(raw, name, name));
  await save(`${prefix}${name}-space.json`, JSON.stringify(spaces[name], null, 2));
}

const report = [];
const md = ['# P0 spike prompts', ''];
for (const name of ['palace', 'grove']) {
  const space = spaces[name];
  report.push(`${name}: ${space.setting}, ${space.parts.length} parts, guessed: ${space.parts.filter((p) => p.guessed).map((p) => p.id).join(', ') || 'none'}; partial: ${space.parts.filter((p) => p.visibility === 'partial').length}; children: ${space.parts.filter((p) => p.parentId).map((p) => `${p.id}→${p.parentId}`).join(', ') || 'none'}; manual: ${space.parts.filter((p) => p.manual).map((p) => p.id).join(', ') || 'none'}`);
  if (space.warnings.length) report.push(`  warnings: ${space.warnings.join(' | ')}`);
  md.push(`## Environment Material Reference — ${name}`, '', '```', materialSheetPrompt(space), '```', '');
}
for (const character of Object.values(characters)) md.push(`## Character reference — ${character.name}`, '', '```', characterPrompt(character), '```', '');

const staged = {};
for (const shot of shots) {
  const space = spaces[shot.location];
  const source = shot.sameStagingAs ? shots.find((other) => other.id === shot.sameStagingAs) : shot;
  staged[source.id] ??= resolveStaging(space, source.staging(space));
  const { actors, warnings } = staged[source.id];
  const camera = shot.camera.type === 'photo' ? { ...space.analysisCamera, warnings: [] }
    : shot.camera.type === 'fixed' ? { ...shot.camera, warnings: [] }
    : shot.camera.type === 'wide' ? wideCamera(space, actors, shot.camera)
    : overShoulderCamera(space, actors.find((a) => a.name === shot.camera.from), actors.find((a) => a.name === shot.camera.toward), shot.camera);
  const { png, observation } = renderShot(document.getElementById('stage'), space, actors, camera);
  await save(`${prefix}${shot.id}.png`, png);
  const figure = document.createElement('div');
  figure.className = 'shot';
  figure.innerHTML = `<img src="${png}"><div>${shot.id} — ${shot.label ?? source.label}</div>`;
  document.getElementById('shots').append(figure);
  const contact = actors.map((actor) => {
    const surface = actor.pose === 'sit-seat' ? partTop(space.parts.find((p) => p.id === actor.anchorId)) : supportTop(space, actor.position, ['stand']);
    return `${actor.name} ${actor.pose} contact ${(Math.abs(actor.position[1] - surface) * 100).toFixed(1)} cm`;
  });
  report.push(`${shot.id}: space ${await hash(JSON.stringify(space))}; ${contact.join('; ')}; ` +
    observation.actors.map((a) => `${a.name} ${a.inFrame ? 'in frame' : 'OUT OF FRAME'}${a.occluded ? ' (occluded)' : ''} ${a.screen}`).join('; ') +
    ([...warnings, ...camera.warnings].length ? `; warnings: ${[...warnings, ...camera.warnings].join(' | ')}` : ''));
  const shotInfo = { ...shot, action: shot.action ?? source.action };
  md.push(`## ${shot.id} — ${shot.label ?? source.label}`, '', '### A — 3D shot + character refs + material sheet', '', '```', shotPrompt({ shot: shotInfo, space, observation, includeMaster: false }), '```', '',
    '### B — A + location photograph (appearance only)', '', '```', shotPrompt({ shot: shotInfo, space, observation, includeMaster: true }), '```', '');
}
await save(`${prefix}prompts.md`, md.join('\n'));
await save(`${prefix}report.txt`.replace('.txt', '.md'), report.join('\n'));
document.getElementById('report').textContent = report.join('\n');
document.title = 'P0 done';
