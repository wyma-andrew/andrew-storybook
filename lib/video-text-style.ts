import { ASS_FONT_SIZE_RATIO, subtitleFace } from "./movie-recap-render";

export function assTime(seconds: number) {
  const cs = Math.max(0, Math.round(seconds * 100));
  return `${Math.floor(cs / 360000)}:${String(Math.floor(cs / 6000) % 60).padStart(2, "0")}:${String(Math.floor(cs / 100) % 60).padStart(2, "0")}.${String(cs % 100).padStart(2, "0")}`;
}

// The tool's text PNGs (white, black outline, optional dark rounded box) as
// libass styles: libass shapes Burmese, and BorderStyle 3 is the box.
export function textStyle(name: string, sizePercent: number, opacity: number, box: boolean, height: number) {
  const face = subtitleFace(700);
  const cssPx = height * sizePercent / 100;
  const fontSize = Math.max(10, Math.round(cssPx * ASS_FONT_SIZE_RATIO));
  const alpha = Math.round(255 - opacity * 255).toString(16).padStart(2, "0").toUpperCase();
  const boxAlpha = Math.round(255 - opacity * 120).toString(16).padStart(2, "0").toUpperCase();
  const outline = box ? Math.max(4, Math.round(cssPx * 0.3)) : Math.max(1, Math.round(cssPx * 0.08));
  return `Style: ${name},${face.name},${fontSize},&H${alpha}FFFFFF,&H${alpha}FFFFFF,&H${box ? boxAlpha : alpha}000000,&H${boxAlpha}000000,${face.bold},0,0,0,100,100,0,0,${box ? 3 : 1},${outline},0,5,0,0,0,1`;
}
