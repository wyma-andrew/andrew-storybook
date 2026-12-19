function safeName(name) {
  const cleaned = String(name ?? '').normalize('NFC').replace(/[<>:"/\\|?*\u0000-\u001f\s]+/g, '-').replace(/^[.-]+|[.-]+$/g, '');
  return Array.from(cleaned || 'Unnamed').slice(0, 50).join('').replace(/[.-]+$/g, '') || 'Unnamed';
}

export function characterReferenceFilename(character, characters = []) {
  const name = safeName(character?.name ?? 'Character');
  const matches = characters.filter((item) => safeName(item.name).toLowerCase() === name.toLowerCase());
  if (matches.length <= 1) return `Character-${name}.png`;
  const ordered = [...matches].sort((a, b) => a.id.localeCompare(b.id));
  const reserved = new Set(characters.map((item) => safeName(item.name).toLowerCase()));
  let suffix = 1;
  for (const item of ordered) {
    while (reserved.has(`${name.toLowerCase()}-${suffix}`)) suffix++;
    if (item.id === character?.id) return `Character-${name}-${suffix}.png`;
    suffix++;
  }
  return `Character-${name}.png`;
}

export function blockingReferenceFilename(shot, preset = shot.defaultCamera) {
  const index = String(shot.id).padStart(2, '0');
  const alternateCamera = preset && preset !== shot.defaultCamera ? `-${preset[0].toUpperCase()}${preset.slice(1)}` : '';
  return `Shot-${index}-Blocking-${shot.keyframePhase === 'start' ? 'Start' : 'End'}${alternateCamera}.png`;
}

export const LOCATION_REFERENCE_FILENAME = 'Location-Forest.png';

export function realisticStartFilename(shot) {
  return `Shot-${String(shot.id).padStart(2, '0')}-Realistic-Start.png`;
}

export function referenceFilenames(shot, characters = [], preset = shot.defaultCamera) {
  return {
    blocking: blockingReferenceFilename(shot, preset),
    character: characterReferenceFilename(shot.identity, characters),
    location: LOCATION_REFERENCE_FILENAME
  };
}

export function referenceAttachments(shot, characters = [], preset = shot.defaultCamera, { characterReferenceAttached = true, environmentReferenceAttached = false, startReferenceAttached = false } = {}) {
  const files = referenceFilenames(shot, characters, preset);
  const attachments = [{ role: 'blocking', filename: files.blocking, label: '3D Blocking' }];
  if (characterReferenceAttached) attachments.push({ role: 'character', filename: files.character, label: 'Approved Character' });
  if (environmentReferenceAttached) attachments.push({ role: 'location', filename: files.location, label: 'Approved Environment' });
  if (startReferenceAttached && shot.keyframePhase === 'end') attachments.push({ role: 'start', filename: realisticStartFilename(shot), label: 'Approved Realistic Start Frame' });
  return attachments.map((item, index) => ({ ...item, number: index + 1 }));
}
