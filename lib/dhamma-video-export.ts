const WIDTH = 1280;
const HEIGHT = 720;
const FFMPEG_CORE = "https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.10/dist/esm";
const FFMPEG_WORKER = "https://cdn.jsdelivr.net/npm/@ffmpeg/ffmpeg@0.12.15/dist/esm/worker.js";

export async function prepareDhammaImage(image: Blob) {
  const bitmap = await createImageBitmap(image);
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  try {
    const context = canvas.getContext("2d", { alpha: false });
    if (!context) throw Error("This browser cannot prepare the image.");
    const scale = Math.max(WIDTH / bitmap.width, HEIGHT / bitmap.height);
    const width = bitmap.width * scale;
    const height = bitmap.height * scale;
    context.drawImage(bitmap, (WIDTH - width) / 2, (HEIGHT - height) / 2, width, height);
    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(Error("Could not prepare the image."));
      }, "image/jpeg", 0.92);
    });
  } finally {
    bitmap.close();
  }
}

export async function exportDhammaVideo(
  file: File,
  durationS: number,
  scenes: readonly { startS: number; image: Blob }[],
  signal: AbortSignal,
) {
  const { FFmpeg, FFFSType } = await import("@ffmpeg/ffmpeg");
  signal.throwIfAborted();
  const ffmpeg = new FFmpeg();
  // Serve the worker as a native module so Turbopack leaves its dynamic core import intact.
  const workerUrl = URL.createObjectURL(new Blob([`import ${JSON.stringify(FFMPEG_WORKER)};`], { type: "text/javascript" }));
  const terminate = () => ffmpeg.terminate();
  signal.addEventListener("abort", terminate, { once: true });
  try {
    await ffmpeg.load({ classWorkerURL: workerUrl, coreURL: `${FFMPEG_CORE}/ffmpeg-core.js` });
    await ffmpeg.createDir("/source");
    if (!await ffmpeg.mount(FFFSType.WORKERFS, { blobs: [{ name: "original", data: file }] }, "/source")) {
      throw Error("Could not open the original video for export.");
    }

    const concat = ["ffconcat version 1.0"];
    for (const [index, scene] of scenes.entries()) {
      const name = `scene-${index}.jpg`;
      const endS = scenes[index + 1]?.startS ?? durationS;
      concat.push(`file ${name}`, "option framerate 1000", `duration ${(endS - scene.startS).toFixed(6)}`);
      await ffmpeg.writeFile(name, new Uint8Array(await scene.image.arrayBuffer()));
    }
    // The repeated endpoint gives the final still a PTS boundary at the end of the source.
    concat.push(`file scene-${scenes.length - 1}.jpg`, "option framerate 1000");
    await ffmpeg.writeFile("scenes.ffconcat", new TextEncoder().encode(concat.join("\n")));

    const status = await ffmpeg.exec([
      "-f", "concat", "-safe", "0", "-i", "scenes.ffconcat", "-i", "/source/original",
      "-map", "0:v:0", "-map", "1:a", "-map_chapters", "-1", "-map_metadata", "-1",
      "-c:v", "libx264", "-preset", "veryfast", "-tune", "stillimage", "-pix_fmt", "yuv420p", "-g", "1",
      "-fps_mode", "vfr", "-c:a", "copy", "-movflags", "+faststart", "dhamma.mp4",
    ]);
    if (status !== 0) throw Error("Could not export MP4 while keeping the original audio. Check that the source has an MP4-compatible audio track.");
    const output = await ffmpeg.readFile("dhamma.mp4");
    if (typeof output === "string" || !output.byteLength) throw Error("The export returned an empty file.");
    return new Blob([new Uint8Array(output)], { type: "video/mp4" });
  } finally {
    signal.removeEventListener("abort", terminate);
    terminate();
    URL.revokeObjectURL(workerUrl);
  }
}
