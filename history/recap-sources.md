# Video sources

Covers: `components/RecapSources.tsx`, `app/api/(movie-recap)/recap-sources/**`,
`lib/recap-sources.ts`, `recap_sources` in `20261217120000_recap_sources.sql`.

## 2026-12-17 — Saved source links in a centered dialog

**Decision, by the user:** keep found recap video sources so they are not searched
for again, reachable from any page with one click. Private to the account, not
shared with a team. Thumbnails are fetched for YouTube only; anything else, or a
failed fetch, shows a link icon.

- Thumbnails are not stored: the URL is derived from the video id. The title comes
  from YouTube oEmbed at save time (no API key) and stays empty if that fails.
- YouTube links are normalized to `watch?v=ID`, so the per-user unique URL blocks
  saving the same video twice. Timestamps and playlist parameters are dropped.
- Gated by the `movie_recap` feature.
- No editing and no notes. **Removed, by the user:** the edit button with its
  title/note form. The `note` column stays in the table, unused. Clicking an item
  opens the link in a new tab, so there is no separate Open button.
- Database, not localStorage, so the list survives a device change.
- The opener is a vertical tab on the middle of the right edge. **Rejected, by the
  user:** a round floating button at the bottom right.
- The list opens in a centered dialog. **Replaced, by the user:** the right side drawer.
- Delete confirms inline in the row. **Rejected:** `ConfirmDialog` — GeckoUI has a
  single dialog root, so it closes the list dialog (reported by the user).
- No search box. **Removed, by the user.**
- Backdrop is 72% black with no blur (**by the user**, 2026-12-19: 60% was too light; 70% plus blur was **rejected, by the user**), for this dialog only, via a `:has()` rule
  in `app/globals.css` (GeckoUI exposes no backdrop prop). Other dialogs keep the
  default. Not fully black, so the page underneath stays recognisable.
- A backdrop click does not close the dialog (**by the user**); the X button and `Esc` do.
- YouTube items have a **Transcript** button (**by the user**: the most used next
  step) that opens `youtube-transcript.io/videos?id=ID` and copies the link. That
  URL format is not documented by the site. Mark used is an icon beside Delete.
- Inside a recap project, the source whose title (or video id) matches the
  project name or uploaded file name is pinned on top, highlighted and labelled
  "This project". Matching is by words, so a renamed file will not match. No
  stored link between a source and a project.
- **Replaced, by the user:** requiring every title word. Now 70% of the shorter
  side's words is enough, a repeated-download "(1)" is ignored, differing "Part N"
  numbers never match, and the closest match is listed first.
- **Replaced, by the user:** showing the matched source on top of both tabs. It is
  now pinned only inside the tab it belongs to (Unused or Used).
- Inside a recap project the dialog opens on the tab holding the matched source,
  decided once per opening. **Rejected, by the user:** marking a matched source
  used automatically, since matching is approximate and a started project is not
  a finished one.

## 2026-12-19 — Larger controls for readability

**Decision, by the user:** the user wears glasses and found the dialog's small
buttons hard to see and hit. Dialog widened to 640px; title, row text, input,
Save, tabs and row buttons enlarged (about 40–44px tall, 15px text, bigger
icons). Titles stay on one line (two-line wrap **rejected, by the user**). Other dialogs keep
their default sizes.
- The dialog has an `fg-3` gray border (`line-*` tokens are near-black in the dark theme, too faint) (**by the user**) so it stands out against the dark backdrop.

## 2026-12-26 — Ask to move the source to Used after an upload

**Decision, by the user:** when a new project's video finishes uploading and an
Unused source has the same name, a confirm dialog asks whether to move it to
Used. Nothing moves without the user's answer.

- **Replaced, by the user, before it shipped:** moving the source automatically
  when the project is created. The 2026-12-17 rejection of automatic marking
  therefore still holds.
- The match is stricter than the "This project" highlight (`findSourceForFile`):
  with punctuation and case ignored, the file name must be the start of the
  source title. Full equality would fail because downloaded file names are cut.
  If several sources fit (parts of one series), the dialog does not appear.
- "Keep in Unused" is not remembered; uploading the same video as another new
  project asks again.
- Replacing a project's video does not ask. A failed lookup is only logged.
