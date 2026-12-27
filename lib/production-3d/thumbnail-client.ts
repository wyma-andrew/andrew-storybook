import { createThumbnailDrawer, type Thumbnail, type ThumbnailJob } from "./thumbnail-draw.ts";
import { createJobQueue } from "./thumbnail-queue.ts";

/** Unused for this long, the worker and its GPU memory are given back. */
const IDLE_MS = 20_000;

let worker: Worker | undefined, drawer: ReturnType<typeof createThumbnailDrawer> | undefined;
let release: number | undefined, workerFailed = false;

function drawInWorker(job: ThumbnailJob) {
  const own = worker ??= new Worker(new URL("./thumbnail.worker.ts", import.meta.url), { type: "module" });
  return new Promise<Thumbnail | null>((resolve, reject) => {
    own.onmessage = ({ data }: MessageEvent<{ thumbnail: Thumbnail | null }>) => resolve(data.thumbnail);
    own.onerror = () => reject(Error("The thumbnail worker stopped."));
    own.postMessage(job);
  });
}

async function draw(job: ThumbnailJob) {
  if (!workerFailed && typeof Worker !== "undefined" && typeof OffscreenCanvas !== "undefined") {
    try {
      return await drawInWorker(job);
    } catch {
      workerFailed = true;
      worker?.terminate();
      worker = undefined;
    }
  }
  // Lets the page respond between two pictures.
  await new Promise((resolve) => setTimeout(resolve));
  drawer ??= createThumbnailDrawer((width, height) => Object.assign(document.createElement("canvas"), { width, height }));
  return drawer.draw(job);
}

const queue = createJobQueue(draw, {
  busy: () => window.clearTimeout(release),
  idle: () => {
    release = window.setTimeout(() => {
      worker?.terminate();
      drawer?.dispose();
      worker = drawer = undefined;
    }, IDLE_MS);
  },
});

/** Draws a thumbnail in the background. `null` means that this shot cannot be drawn. */
export const requestThumbnail = queue.add;
