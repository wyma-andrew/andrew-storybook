# Video Cutter

Covers: `app/(app)/(movie-recap)/video-cutter/**`, `app/api/(cutter)/**`,
`components/video-cutter/**`, `lib/video-cutter*.ts`, `lib/spoosh-local-cutter.ts`,
`scripts/local-cutter-worker.ts`, `cutter_projects` in
`20261211130000_cutter_projects.sql`, and the Video Cutter sidebar item.

## 2026-12-19 — Retired tools

The timeline, video upload, overlay handle, and ASS text style helpers now live in video-specific modules following retirement of Translate and Splitter. The existing Cutter behavior is preserved.

## 2026-12-18 — Local projects cut on this Mac, beside server projects

**Decision, by the user:** the server flow (upload to R2, server download, cut,
upload, download) is too slow for big files. A native ffmpeg worker on the Mac
(`scripts/local-cutter-worker.ts`, `npm run cutter:worker`) cuts the original
file in place and saves the cut next to the project. Server projects stay as
they are; both show on `/video-cutter`.

- The worker serves the **same `cutter-projects` paths and `CutterProject`
  shape** as the API, so `VideoCutterEditor` only swaps its Spoosh hook set by
  the `local-` id prefix. Extra local-only routes: `local-select` (Finder dialog
  via `osascript`) and `:id/relink`.
- **Source is referenced by path, never copied.** If the original is moved or
  deleted the project shows "Source file missing" and **Choose the video
  again** relinks it (cut range kept, end reset). Rejected: File System Access
  API handles in IndexedDB, suggested first; a browser cannot hand a file
  handle to native ffmpeg, so it would mean ffmpeg.wasm again.
- **Auth:** a pairing token (printed by the worker, kept in `localStorage`)
  on every API call, plus an origin allowlist. Media URLs carry a per-project
  `key` instead, because `<video src>` cannot send headers; relink rotates it.
- The cut runs inside its request; there is no progress percentage locally.
  A worker restart marks a running job failed ("Worker restarted.").
- Local projects are invisible to other devices and to the database. **Accepted
  consequence:** deleting a local project removes its folder and last cut only,
  never the original file.

## 2026-12-11 — Server-side projects replace the browser-only cutter

**Decision, by the user:** upload the video first and cut on the server, kept as
saved projects like Splitter, instead of cutting on the device. Projects can be
deleted. This supersedes the "nothing leaves the device" and WORKERFS/ffmpeg.wasm
bullets below; the rest of 2026-10-01 still holds.

- A project is one uploaded source (R2 multipart, same flow as Splitter) plus one
  cut range. The editor's **Cut** button cuts on the server and then downloads the
  result by itself. The original object is only read, never rewritten. The cut
  is written to `output/` in R2 and **kept as the project's last cut** (user's
  choice, replacing the earlier 30-minute expiry): a **Last cut** button
  re-downloads it, and the next cut replaces it. Deleting the project removes it.
  There is no preview card. A trash button next to it deletes the stored cut (original untouched). Cost: one stored cut per project.
- **Cancel** while a cut runs: an in-memory `AbortController` per project
  (`lib/video-cutter-job.ts`) kills ffmpeg or the fallback download and resets the
  row to idle. It only reaches a cut running in the same server process; on
  another instance, or after a restart left the row "running", Cancel just frees
  the row.
- The cut downloads the whole source to the server's disk with 16 parallel 16MB
  range connections (the shared helper's default is 6), then runs ffmpeg on the
  file (`lib/video-cutter-render.ts`). **Rejected (2026-12-11):** having ffmpeg
  read a presigned R2 URL so only the cut part is fetched. It sat on "Cutting" far
  too long: ffmpeg's HTTP reader uses one connection, which on a home connection
  was slower than a parallel download of the whole file.
- The cut runs inside its request, `maxDuration` 300, and shares the job-row
  polling shape of Splitter. **Accepted consequence:** a very large source can
  exceed 300s and needs the local override.
- `@ffmpeg/ffmpeg`, `@ffmpeg/util` and `public/ffmpeg` are no longer used by the
  cutter; the packages stay in `package.json` until someone removes them.
- **Audio only is re-encoded**, with a 0.05s fade at each edge so a cut inside
  speech does not click. Video stays stream-copied. Rejected for now: video fade
  (needs a video re-encode) and a per-project fade setting.
- **Waveform lane tried and removed (2026-12-11, by the user).** A server-decoded
  audio waveform under the timeline was built, then dropped: on a 2GB, 2h19m file
  it needs a full source download before anything shows. Do not re-add it without
  a cheaper way to read the sound.
- **Optional text on the video (2026-12-11, by the user)**, for series parts such
  as "အပိုင်း ၂": one text with size, opacity, dark box and a dragged position, drawn
  with the same libass style as Splitter (`textStyle` is exported from
  `lib/splitter-render.ts`). **This is the one case where the video is
  re-encoded** (libx264 crf 18, output `.mp4`), so the cut becomes frame-exact
  but is no longer lossless. With the text empty the cut stays stream copy, so
  the lossless decision above still holds by default. Size is a % of frame
  height at the source's own resolution; no ratio/fill/part-number template (use
  Splitter for automatic numbering). A phone video with rotation metadata is not
  handled.
- **Range mode on the timeline** (`rangeEdit` on `TranslateTimeline`, off for
  Translate): the cut is one shaded span over the ruler, the rest is
  dimmed, and Start/End are 12px grips with times shown. A click inside the span
  seeks to the clicked point; in Translate a click on a cue jumps to its start.
- The frame-accurate player is unchanged, now playing the R2 source URL.

## 2026-10-01 — (superseded in part) A lossless, browser-only trim tool instead of a server source cache

**Decision, by the user:** recap sources were being re-downloaded from R2 for
every Auto read, script build, and render. A server-side disk cache was
proposed. The user chose a separate tool instead, to cut the source down
before uploading it. It is a sidebar item ("Video Cutter", gated by the
`movie_recap` feature because it serves that flow), and works like this:

- **Nothing leaves the device or is stored.** ffmpeg.wasm runs in the browser.
  There is no upload, no database row, and no R2 object.
- **One range per cut.** Every cut is taken from the original file. Cutting
  again replaces the previous output. Clear resets everything. The original
  file on disk is only read, never modified.
- **Lossless:** stream copy (`-c copy`), so the original quality is kept bit
  for bit. **Accepted consequence:** the cut starts on the keyframe at or
  before Start, so it can begin a little early. A frame-exact start would mean
  re-encoding, which the user ruled out.
- **WORKERFS mount:** the source File is read in place rather than copied into
  wasm memory, so a multi-GB source works. Only the cut output is held in
  memory, so very large cuts (around 2GB and up) can still fail.
- **Save** uses Chromium's save dialog, which can overwrite an existing file.
  Other browsers fall back to a normal download, which never overwrites.
- **Single-threaded ffmpeg core from unpkg.** The multi-threaded core needs
  cross-origin isolation headers on the whole app, which would break the R2
  and Supabase requests other pages make.

**Rejected for now:** the server-side source cache (keyed by object key, with
size/ETag validation, atomic `.part` downloads, and LRU eviction). Revisit if
repeated R2 downloads stay a problem after sources are trimmed.

## 2026-10-01 — The player reuses Translate's frame-accurate timeline

**Decision, by the user:** the source player is the same one the Translate
editor uses, not the browser's native controls. It reuses
`TranslateTimeline` with zoom down to individual frames, a measured frame
rate, a frame timecode, and ←/→ (Shift for one second) frame stepping. The cut
range appears as the timeline's single cue, so dragging its edges sets
Start/End on frame boundaries. Frame-exact marks still produce a
keyframe-aligned stream-copy cut; see the entry above.
