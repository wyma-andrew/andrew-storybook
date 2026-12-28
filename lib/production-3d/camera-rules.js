/**
 * The rules new shots use for their automatic camera. Cameras are computed on every load, so a shot keeps the rules it
 * was planned with: a shot without this value draws the frame its Flow image was made from.
 * 2 searches for views that show everyone required. 3 also compares how clearly each camera shows the subject.
 */
export const CAMERA_RULES = 3;

export const SHOT_TYPES = ['wide', 'medium', 'close-up', 'over-shoulder'];

/** What a plan may ask of its camera. Empty or "auto" leaves that part to the code. */
export const CAMERA_SIDES = ['front', 'three-quarter', 'profile', 'behind'];
export const CAMERA_HEIGHTS = ['low', 'eye-level', 'high', 'overhead'];
export const FRAMINGS = ['in-place', 'whole', 'knees-up', 'waist-up', 'chest-up', 'face', 'hands', 'feet'];
export const AUTO = 'auto';

/**
 * The wishes a plan states, without the parts it leaves open. Unknown values stay, so the shot can report them.
 * @returns {import('./model').CameraIntent | undefined}
 */
export function cameraIntent(raw) {
  if (!raw || typeof raw !== 'object') return undefined;
  const text = key => typeof raw[key] === 'string' && raw[key].trim() && raw[key].trim() !== AUTO ? { [key]: raw[key].trim() } : {};
  const concealedIds = Array.isArray(raw.concealedIds) ? [...new Set(raw.concealedIds.map(String).filter(Boolean))] : [];
  const intent = { ...text('side'), ...text('height'), ...text('framing'), ...text('foregroundId'), ...(concealedIds.length ? { concealedIds } : {}) };
  return Object.keys(intent).length ? intent : undefined;
}

/** The wishes in a few words. @param {(id: string) => string} nameOf */
export function wishText(raw, nameOf) {
  const { side, height, framing, foregroundId, concealedIds = [] } = cameraIntent(raw) ?? {};
  return [height, side, framing?.replaceAll('-', ' '), foregroundId && `${nameOf(foregroundId)} in the foreground`, ...concealedIds.map(id => `${nameOf(id)} partly hidden`)].filter(Boolean).join(', ');
}
