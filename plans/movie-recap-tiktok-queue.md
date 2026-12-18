# Movie Recap — move finished recaps to a TikTok tab on a second R2 account

## Goal

A finished recap that waits to be posted to TikTok should stop costing main-account
storage. "Move to TikTok" copies the final video(s) and the cover to a second Cloudflare
R2 account (its own private bucket, `R2_ARCHIVE_BUCKET`), then **deletes the whole project** from main. The
TikTok tab under "Your Recap Projects" shows what was moved.

## User decisions

- Option B: after a successful move, the entire project is deleted (row, source, transcript,
  script, narration, renders, logo, cover; that is everything under `movie-recaps/<id>/`).
  It cannot be re-edited or re-rendered.
- Only final MP4s move, plus the cover so the card looks the same.
- A TikTok card keeps the same card design. It holds only the final video, the title,
  Download, and Delete (which frees the archive storage once the video is posted).
- The Facebook scheduling feature stays as it is.
- The move runs on the existing GitHub Actions runner, in the background.
- The tab is URL-param based: `/movie-recap?tab=tiktok`.

## Storage

- New env vars (server only): `R2_ARCHIVE_ACCOUNT_ID`, `R2_ARCHIVE_ACCESS_KEY_ID`,
  `R2_ARCHIVE_SECRET_ACCESS_KEY`. The bucket name reuses `R2_BUCKET`. They go in `.env`,
  `.env.example`, and GitHub repo secrets.
- `lib/r2.ts` gets a second S3 client for the archive account, plus `archiveConfigured()`,
  `presignArchiveDownload()` and `deleteArchiveObject()`.
- Cloudflare cannot copy between accounts, so the runner streams each object:
  `GetObject` (main) → multipart upload (archive) → `HeadObject` size check.
- Archive keys: `tiktok/<videoId>/<file>.mp4` and `tiktok/<videoId>/cover.<ext>`. They are
  not under `movie-recaps/<projectId>/`, because that project will no longer exist.

## Data

Migration: new table `tiktok_videos`, owned per user (`owner_id`, RLS `owner_id = auth.uid()`),
because it outlives its project.

| column | note |
|---|---|
| `id` | uuid pk |
| `owner_id` | fk → auth.users |
| `project_id` | uuid, `on delete set null`; set while moving, null after the project is deleted |
| `title` | project name, or "project · episode name" |
| `video_object_key`, `cover_object_key` | archive keys; cover nullable |
| `size_bytes`, `duration_seconds` | for the card meta line |
| `status` | `moving` / `ready` / `failed` |
| `error` | text |
| `created_at` | |

One project gives one card for the full render and one card per episode with an output.

## Move flow

1. `POST movie-recaps/:id/tiktok` (`supabaseRoute()`):
   - Refused when no finished video exists, a script or render run is in progress, a
     Facebook post is still scheduled for it (Meta pulls the MP4 from main), or a move is
     already running.
   - Inserts the `tiktok_videos` rows as `moving`.
   - Dispatches `{ kind: "tiktok", projectId }` when `RECAP_JOB_RUNNER=github`; otherwise
     runs in `after()` (local dev).
2. The runner (`lib/movie-recap-tiktok.ts`) copies every MP4 and the cover, then
   verifies sizes.
3. Only after **all** copies succeed does it mark the rows `ready` and delete the project
   with the same steps as `DELETE movie-recaps/:id`: `deletePrefix`, then the row delete,
   whose cascade removes episodes and social posts. The delete logic is pulled into a
   shared function so the route and runner do the same thing.
4. If anything fails: the rows become `failed`, any archive objects already copied are
   deleted, and **the project is left untouched**. The failed card offers Retry and
   Dismiss.
5. While moving, the project card shows a `Moving to TikTok` badge and its actions are
   disabled. The list polls while any row is `moving`.

## GitHub runner

- `lib/recap-job-dispatch.ts`: `RecapJob` gains `{ kind: "tiktok"; projectId }`.
- `.github/workflows/recap-job.yml`:
  - adds `tiktok` to the `kind` choice;
  - passes the `R2_ARCHIVE_*` secrets;
  - skips the ffmpeg, fonts and filter-check steps with `if: inputs.kind != 'tiktok'`;
  - adds a `Run tiktok job` step.
- `scripts/recap-job.ts`: `tiktok <projectId>`; `fail tiktok <projectId>` marks that
  project's `moving` rows as `failed`.
- The dispatch ref is `main`, so the workflow change must be on main before the button
  works in production.

## API

- `GET tiktok-videos`: the owner's rows. A row still `moving` after 30 minutes is shown
  as failed.
- `GET tiktok-videos/:id/download`: presigned archive URL with an attachment filename.
- `POST tiktok-videos/:id/retry`: only while the project still exists.
- `DELETE tiktok-videos/:id`: deletes the archive objects, then the row. It is used by
  Delete on ready cards and Dismiss on failed ones. It is refused while the row is
  `moving`.
- The move invalidates `["movie-recaps", "tiktok-videos"]`.

## UI

- `app/(app)/(movie-recap)/movie-recap/page.tsx`: GeckoUI tabs under the heading,
  `Projects` | `TikTok (n)`, driven by `?tab=`.
- Project card: a `Move to TikTok` button (lucide `Send`). ConfirmDialog:
  "The final video moves to TikTok storage and this project, with its source, transcript
  and script, is permanently deleted."
- TikTok card: same shell as the project card, with the cover on top, the title, and a
  size · duration line. Clicking the cover opens a dialog that plays the video (presigned
  archive URL). The footer has `Download` and `Delete` (danger, lucide `Trash2`).
  Delete's ConfirmDialog says: "This permanently deletes the video from TikTok storage.
  It cannot be recovered."
- Tailwind tokens only, GeckoUI controls, lucide icons.

## Docs

- `history/movie-recap.md`: dated entry covering option B, why a second account, the
  all-copies-before-delete rule, the Facebook-scheduled refusal, and why archive keys
  are not under the project prefix.
- `ARCHITECTURE.md`: the table, the routes, and the runner kind.

## Not checked

- The time to copy a large MP4 on the runner (not measured).
- Whether the existing DELETE route does more than `deletePrefix` + row delete; to be
  read before extracting the shared function.
