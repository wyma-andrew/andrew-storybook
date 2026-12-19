"use client";

export function readVideoMetadata(file: File) {
  return new Promise<{ duration: number; width: number; height: number }>((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    video.preload = "metadata";
    video.onloadedmetadata = () => {
      const result = { duration: video.duration, width: video.videoWidth, height: video.videoHeight };
      URL.revokeObjectURL(url);
      if (!Number.isFinite(result.duration) || result.duration <= 0 || !result.width || !result.height) reject(new Error("Could not read video dimensions and duration."));
      else resolve(result);
    };
    video.onerror = () => { URL.revokeObjectURL(url); reject(new Error("This browser cannot read the selected video.")); };
    video.src = url;
  });
}

export function putPart(url: string, blob: Blob, contentType: string, onProgress: (loaded: number) => void) {
  return new Promise<string>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    let stallTimer: ReturnType<typeof setTimeout> | null = null;
    const clearStall = () => { if (stallTimer) clearTimeout(stallTimer); };
    const armStall = () => { clearStall(); stallTimer = setTimeout(() => xhr.abort(), 60_000); };
    xhr.open("PUT", url);
    xhr.setRequestHeader("Content-Type", contentType);
    xhr.upload.onprogress = (event) => { onProgress(event.loaded); armStall(); };
    xhr.onload = () => {
      clearStall();
      const etag = xhr.getResponseHeader("ETag");
      if (xhr.status >= 200 && xhr.status < 300 && etag) resolve(etag);
      else reject(new Error(`Video upload failed (${xhr.status}).`));
    };
    xhr.onerror = () => { clearStall(); reject(new Error("Video upload connection failed.")); };
    xhr.onabort = () => { clearStall(); reject(new Error("Video upload stalled.")); };
    armStall();
    xhr.send(blob);
  });
}
