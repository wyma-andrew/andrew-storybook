import { withAssetContext } from '../../lib/prompt-copy.ts';
import { landmark, waypoint } from './location.js';

export function locationReferencePrompt() {
  const entrance = waypoint('entrance').position;
  const rock = landmark('rock');
  const tree = landmark('destination-tree');
  const path = landmark('path');
  const meters = (value) => Math.round(value * 10) / 10;
  const frameSide = (object) => object.position[0] > entrance[0] ? 'frame left' : 'frame right';
  const style = 'Ultra photorealistic live-action historical drama still, believable ancient South Asian woodland, natural foliage and rough stone textures, realistic soft daylight and shadows, restrained cinematic color grading. Uncropped full frame, textless, no letterboxing.';
  const preset = 'Location reference image: one eye-level exterior establishing view from the entrance, looking forward along the forest path. Natural perspective with the path, landmark rock and destination tree readable. Preserve fixed object placement, surface appearance, color palette and natural light direction for subsequent images. Empty environment, no people, no text, labels or watermarks.';
  const facts = [
    'LOCATION: Forest path',
    `FIXED LAYOUT:\n- A straight compacted earth walking path, approximately ${meters(path.dimensions[0])} m wide, running from the foreground toward the far woodland.\n- One large faceted grey rock with a recognizable patch of green moss, roughly ${meters(rock.dimensions[0])} m wide, on ${frameSide(rock)}, about ${meters(rock.position[2] - entrance[2])} m along the path from the entrance.\n- A distinctive tall green broadleaf destination tree with a sturdy trunk and spreading canopy on ${frameSide(tree)}, roughly ${meters(tree.position[2] - rock.position[2])} m farther along the path than the rock. Other mature trees stand irregularly among the surrounding woodland on both sides.`,
    'SURFACES AND ATMOSPHERE:\n- Natural warm beige earth, muted olive-green ground vegetation, dark brown tree bark, layered green foliage, textured stone and moss, warm gentle daylight and grounded shadows. A quiet, open forest with natural depth and clear landmarks. No modern structures, artificial decorations or stylized primitive geometry.'
  ].join('\n\n');
  return withAssetContext(facts, preset, style);
}
