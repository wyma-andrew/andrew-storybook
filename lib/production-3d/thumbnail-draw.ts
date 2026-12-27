import { observedIssues } from "./acceptance.ts";
import { contentHash } from "./content-hash.ts";
import type { Production, Scene, Shot, Version } from "./model.ts";
import { createShotPainter } from "./render.js";
import type { SemanticColors } from "./semantic-colors.ts";
import { lightingForScene, resolveShot } from "./shot.js";

export type ThumbnailJob = { space: Version["space"]; scene: Scene; shot: Shot; characters: Production["characters"]; props: Production["props"]; colors?: SemanticColors };
export type Thumbnail = { picture: Blob; issues: string[] | null };
type Canvas = HTMLCanvasElement | OffscreenCanvas;

const pngOf = (canvas: Canvas) => "convertToBlob" in canvas ? canvas.convertToBlob({ type: "image/png" })
  : new Promise<Blob>((resolve, reject) => canvas.toBlob((blob) => blob ? resolve(blob) : reject(Error("The picture could not be saved.")), "image/png"));

/** Draws one thumbnail at a time. Await each before the next, because all share one canvas. */
export function createThumbnailDrawer(createCanvas: (width: number, height: number) => Canvas) {
  let painter: ReturnType<typeof createShotPainter> | undefined;
  const dispose = () => {
    painter?.dispose();
    painter = undefined;
  };
  return {
    async draw({ space, scene, shot, characters, props, colors }: ThumbnailJob): Promise<Thumbnail> {
      const { actors, camera } = resolveShot(space, scene, shot, characters, props);
      const placeKey = contentHash(JSON.stringify([space, colors?.parts, colors?.wood]));
      const frame = { placeKey, space, actors, camera, lighting: lightingForScene(space, scene), semanticColors: colors };
      for (let attempt = 0; attempt < 2; attempt++) {
        painter ??= createShotPainter(createCanvas);
        const observation = painter.draw(frame), picture = await pngOf(painter.canvas);
        if (!painter.lost()) return { picture, issues: observedIssues(observation) };
        // The browser took the GPU back. The frame is empty, so its review would be wrong.
        dispose();
      }
      throw Error("The browser stopped 3D drawing.");
    },
    info: () => painter?.info(),
    dispose,
  };
}
