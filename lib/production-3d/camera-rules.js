/**
 * The rules new shots use for their automatic camera. Cameras are computed on every load, so a shot keeps the rules it
 * was planned with: a shot without this value draws the frame its Flow image was made from.
 */
export const CAMERA_RULES = 2;

export const SHOT_TYPES = ['wide', 'medium', 'close-up', 'over-shoulder'];
