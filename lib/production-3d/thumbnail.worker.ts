import { createThumbnailDrawer, type ThumbnailJob } from "./thumbnail-draw.ts";

const drawer = createThumbnailDrawer((width, height) => new OffscreenCanvas(width, height));

self.onmessage = ({ data }: MessageEvent<ThumbnailJob>) => {
  drawer.draw(data).then((thumbnail) => self.postMessage({ thumbnail }), () => self.postMessage({ thumbnail: null }));
};
