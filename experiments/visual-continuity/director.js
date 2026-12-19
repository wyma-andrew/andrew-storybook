export const FRAME_STRATEGIES = ['START_ONLY', 'END_ONLY', 'START_END'];
export const SHOT_SIZES = ['WIDE', 'FULL', 'MEDIUM', 'CLOSE_UP'];
export const VISUAL_TYPES = ['MICRO_MOTION', 'AI_VIDEO'];

export function validDirectorRecommendation(beat) {
  return beat && FRAME_STRATEGIES.includes(beat.frameStrategy) && VISUAL_TYPES.includes(beat.visualType) &&
    typeof beat.directorReason === 'string' && Boolean(beat.directorReason.trim()) && beat.directorReason.length <= 400 &&
    (beat.frameStrategy !== 'START_END' || beat.visualType === 'AI_VIDEO');
}

export function directorRecommendation(beat) {
  if (beat.frameStrategy === undefined && beat.visualType === undefined && beat.directorReason === undefined) {
    return { frameStrategy: 'START_ONLY', visualType: 'AI_VIDEO', directorReason: 'Legacy plan: default to a single start frame.', directorSource: 'legacy' };
  }
  if (!validDirectorRecommendation(beat)) throw new Error('Invalid director frame strategy.');
  return { frameStrategy: beat.frameStrategy, visualType: beat.visualType, directorReason: beat.directorReason, directorSource: 'recommended' };
}

export function effectiveDirector(shot, settings = {}) {
  const frameStrategy = settings.frameStrategyOverride ?? shot.frameStrategy;
  const visualType = frameStrategy === 'START_END' ? 'AI_VIDEO' : settings.visualTypeOverride ?? shot.visualType;
  return { frameStrategy, visualType };
}

export function requiredFrames(strategy) {
  return strategy === 'START_END' ? ['start', 'end'] : strategy === 'END_ONLY' ? ['end'] : ['start'];
}
