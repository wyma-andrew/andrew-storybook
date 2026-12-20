import { ACESFilmicToneMapping, Vector3 } from 'three';

const fixedLighting = {
  keyColor: 0xffe2b2,
  keyIntensity: 2.5,
  keyTarget: [0, 0, 0],
  ambientSkyColor: 0xfff4dc,
  ambientGroundColor: 0x5a6d4c,
  ambientIntensity: 2.2,
  shadowMapSize: 2048,
  shadowCamera: { left: -22, right: 22, top: 22, bottom: -22, near: 0.5, far: 60 },
  shadowNormalBias: 0.03,
  toneMapping: ACESFilmicToneMapping,
  exposure: 1.0
};

export const palaceLighting = { ...fixedLighting, keyPosition: [-3, 7, 5] };
export const forestLighting = { ...fixedLighting, keyPosition: [-9, 15, -7] };

export function palaceLightingPrompt(camera) {
  const lighting = palaceLighting;
  const source = new Vector3(...lighting.keyPosition).sub(new Vector3(...lighting.keyTarget));
  const forward = new Vector3(...camera.target).sub(new Vector3(...camera.position)).setY(0).normalize();
  const right = forward.clone().cross(new Vector3(0, 1, 0));
  const horizontal = source.clone().setY(0).normalize();

  function direction(vector) {
    const lateral = vector.dot(right);
    const depth = vector.dot(forward);
    return [
      Math.abs(lateral) > 0.1 ? (lateral > 0 ? 'screen-right' : 'screen-left') : null,
      Math.abs(depth) > 0.1 ? (depth > 0 ? 'deeper into the scene, away from the camera' : 'toward the camera') : null
    ].filter(Boolean).join(' and ');
  }

  return `Fixed warm daylight from high ${direction(horizontal)}; ground shadows extend ${direction(horizontal.clone().negate())}. Match the lighting, soft ambient fill and shadows in Reference Image 1 across shots. Do not add lights, windows or beams.`;
}
