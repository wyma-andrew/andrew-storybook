// P0 throwaway spike: per-location overrides on top of the AI analysis (lighting only since the analysis now returns seat backs, canopies and footrests).
export const manualEdits = {
  palace: {
    lighting: { keyPosition: [2, 30, -6], keyTarget: [0, 0, -8], keyColor: 0xfff6ea, keyIntensity: 0.9,
      ambientSkyColor: 0xfff4e6, ambientGroundColor: 0xd8c8b0, ambientIntensity: 2.6, soft: true },
    lightingNote: 'Bright, soft, even daylight filling the hall; gentle shadows only, no hard diagonal shadow bands.',
    background: 0xe9dfd2,
    apply() {},
  },
};

export function applyManual(name, space) {
  const edit = manualEdits[name];
  if (!edit) return space;
  edit.apply(space);
  space.lighting = { ...space.lighting, ...edit.lighting };
  space.lightingNote = edit.lightingNote;
  space.background = edit.background;
  return space;
}
