Covers: app/(app)/**, app/page.tsx, app/sign-in/page.tsx, app/sign-up/page.form.tsx, app/api/(story)/**, lib/spoosh.ts (Spoosh keys), lib/supabase/middleware.ts (auth redirects), route.pathname redirects, components/Sidebar.tsx, components/other-tools.ts, components/MobileNav.tsx, components/Frame.tsx, components/ui/Layout.tsx (TopBar), components/ChapterHeader.tsx (header layout only)

## 2026-12-28 — Tools is for admins only

**Decision, requested by the user:** the sidebar's Tools entry and the `/tools`
grid show only to admins (`profiles.is_admin` or `ADMIN_EMAILS`); anyone else
opening `/tools` goes to `/no-access`. This supersedes "Other shows only if at
least one is enabled" in the 2026-11-11 entry. An admin still sees only the
tools whose feature is on for their account.

**Consequence:** the tool pages keep their feature gates, so a non-admin with
Movie Recap or Voice Lab can still open `/video-cutter` or `/labs/voice` by URL,
and an account with only Voice Lab still lands on `/labs/voice`.

The gate sits in the `tools/(admin)` route group, not `tools/layout.tsx`, so
the old `/tools/visual-continuity` redirects keep working for non-admins.

## 2026-12-19 — Retired tools

The Tools grid and feature landing order exclude the retired Translate, Transcript, and Splitter tools.

## 2026-12-10 — Stories have no chapters in the UI

**Decision, requested by the user:** a story is one workspace. Clicking a
story opens `/stories/:id/{script,assets,storyboard,images}` directly (route
group `stories/[id]/(workspace)`); `/stories/:id` only redirects to the tab
matching the chapter's status. The episode list, New/Duplicate/Delete episode,
the chapter switcher and "Rename episode" are gone; the header shows the story
title (rename edits the story) and Story options. Chapter options
(`ChapterControlsMenu`) was removed — aspect ratio is changed in Story options.

**How:** the `chapters` table is kept as the story's hidden working row, so
scripts, assets, storyboard, images, Voice Over, Prompt Lab and export/import
are unchanged. `StoryChapterProvider` uses the latest chapter (highest index) and
creates one on first open. Prompt Lab uses the same chapter.

**Rejected:** migrating script/assets/storyboard onto `stories` and dropping
`chapters` — a large schema and API rewrite for no visible difference. The
user confirmed no existing story has more than one chapter.

**Consequences:** a story imported from an older multi-chapter export, or any
extra chapter row, is not reachable from the UI (only the latest is shown).
A chapter `aspect_ratio` override set before this still wins over the story's
and can no longer be changed from the UI.

## 2026-12-10 — Movie Recap lands on Recap V1, sidebar V1 before V3

**Decision, requested by the user:** Movie Recap's post-sign-in destination is
`/movie-recap` (Recap V1) and the sidebar order is Recap V1, Recap V3, Stories (Recap V2 added between V1 and V3 on 2026-12-11; see history/recap-v2.md).
`LANDING_ORDER` (Movie Recap, Stories, Voice Lab, Translate) is unchanged.
**Supersedes** the same-day entry that made `/recap-v3` the landing and put
Recap V3 first (kept below as superseded).

### Superseded: Movie Recap lands on Recap V3

Landing was `/recap-v3`, sidebar Recap V3, Recap V1, Stories. This itself
superseded the Stories-first order in the 2026-09-29 entry below.

## 2026-12-10 — Voices moves under "Other", renamed "Tools"

**Decision, requested by the user:** Voice Lab (labelled "Voices") leaves the
sidebar and becomes a card in `components/other-tools.ts`, gated by
`voice_lab`. The sidebar entry and the page title read "Tools", and the grid
moves from `/other` to `/tools`. `next.config.ts` redirects `/other` to
`/tools` (308) so old links and bookmarks still land. `/labs/voice` is
unchanged.

**Why:** same reason as the entry below: a shorter sidebar for secondary tools.

## 2026-11-11 — Transcript, Translate and Video Cutter under "Other"

**Decision, requested by the user:** the three leave the sidebar and are
reached from one "Other" entry (`/other`), a grid of cards. The list lives in
`components/other-tools.ts` and keeps each tool's feature gate: a card shows
only if its feature is enabled, and "Other" shows only if at least one is.
"Other" is highlighted while on any of the three tools. Their URLs are
unchanged.

**Why:** a shorter sidebar for the secondary tools.

## 2026-09-29 — Keep Stories list order fixed by creation

**Decision:** list Stories newest-created first, matching Movie Recap and Translate.

**Why:** editing an existing story should not rearrange its card among other stories.

**Rejected:** ordering by last update. The card date remains a last-updated date.

## 2026-09-29 — Land on an enabled feature after sign-in

**Decision:** Sign-in and the signed-in `/sign-in` redirect go to `/`. The root page reads the account's feature flags and redirects to the first enabled destination in the established feature order: Stories, Movie Recap, Translate, Voice Lab. An admin with no enabled feature goes to Admin; an account with neither an enabled feature nor admin access goes to No access.

**Why:** Sending every account to Stories showed a denial screen immediately for users granted only Translate or another feature. The root page makes one destination decision for fresh logins and direct visits to `/`.

**Rejected:** Reading feature flags in `proxy.ts`, which would add a database read to every request; the existing page-level feature gates remain responsible for direct visits to disabled features.

## 2026-09-14 — Stories grouped under `(story)` for Movie Recap

Story feature files moved from top-level `app/stories` / `app/api/stories`
into a Next.js route group: `app/(story)/stories` / `app/api/(story)/stories`.
URLs are unchanged (`/stories*`, `/api/stories*`); Spoosh schema keys in
`lib/spoosh.ts` are unchanged (`stories`, `stories/:id`, etc).

**Why:** a new top-level feature, Movie Recap, is being added alongside
Stories. Grouping each product/project type's files under its own route
group (`app/(story)/*`, `app/(movie-recap)/*`) keeps ownership visible in the
file tree without moving either feature's URL.

**Superseded:** an earlier same-day version of this entry moved Stories to a
literal `/story/stories` URL prefix (also renaming Spoosh keys to
`story/stories`). Reverted — the user wants the route grouping without an
extra path segment in the URL.

**Consequence:** the Postgres table is still named `stories` and is
unaffected either way — `db.from("stories")` calls in API routes don't
change. Only the file location changed; behavior and URLs are identical to
before this history file existed.

## 2026-09-14 — Persistent sidebar added, Movie Recap stub page

No sidebar/nav component existed before this — every page was a standalone
`Frame` with only a breadcrumb `TopBar`. Added `components/Sidebar.tsx` (nav
links: Stories → `/stories`, Movie Recap → `/movie-recap`) and wired it into
`components/Frame.tsx`, so it renders on every page by default. Added
`Frame`'s `sidebar` prop (default `true`) so `/sign-in` and `/sign-up` can
opt out — those pages render before a session exists, so a nav to
authenticated-only routes would be wrong there.

Also added a stub `app/(movie-recap)/movie-recap/page.tsx` ("Coming soon")
so the new sidebar link doesn't 404 while the real feature is unbuilt.

**Why:** Movie Recap is a second top-level product feature; it needed a
visible entry point, and there was nowhere to put one without a nav.

**Consequence:** any future top-level feature should add its entry to
`NAV_ITEMS` in `components/Sidebar.tsx`.

**Superseded:** the paragraph above (`Frame`'s `sidebar` prop) is corrected by
the next entry — `Frame` no longer has a `sidebar` prop.

## 2026-09-14 — Sidebar moved into a shared layout.tsx to fix remount flash

`Sidebar` originally rendered inside `Frame`, and every page called `Frame`
itself. Next.js only keeps a component instance mounted across client-side
navigation when it lives in a shared `layout.tsx` for that route segment —
since `Frame` was called per-page (not a layout), `Sidebar` fully
unmounted/remounted on every navigation. It re-mounted with
`collapsed=false`, painted expanded, then its `useEffect` read `localStorage`
and snapped to the persisted collapsed state a tick later — a visible
expand/collapse flash on every page switch.

Fixed by nesting `(story)`, `(movie-recap)`, `account`, and `settings` under
one new `app/(app)/layout.tsx`, which now renders `Sidebar` and the rounded
panel shell once for that whole segment tree. `components/Frame.tsx` no
longer takes a `sidebar` prop — it's a standalone shell (no sidebar) used
only by `/sign-in` and `/sign-up`, which sit outside `(app)` and render
before a session exists.

**Why:** `Sidebar` must persist across navigation for its collapsed state to
not flash — a shared layout is the only way Next.js does that.

**Rejected:** keeping `Sidebar` in `Frame` and reading localStorage
synchronously (e.g. an inline `<script>` or a class toggled pre-hydration) —
works around the symptom but Sidebar still fully remounts every navigation,
so any other pending nav-scoped state (open menus, scroll position) would
still be lost. The layout fix addresses the actual cause.

**Consequence:** any new top-level route that should show the sidebar must
live under `app/(app)/`. A route added as a sibling of `(app)` (like
`sign-in`/`sign-up`) renders with no sidebar and must use `components/Frame.tsx`
directly for its shell.

## 2026-09-14 — Theme toggle and account menu moved to sidebar footer

`ThemeToggleButton` and `AccountMenu` were duplicated in the top-right corner
of every page's `TopBar` (6 pages directly, plus `ChapterHeader.tsx` shared
by 4 chapter subpages). Moved both into a footer section of
`components/Sidebar.tsx` instead, since `Sidebar` now persists across
navigation (see the layout entry above) and is the one place that needs to
render them just once.

`AccountMenu`'s dropdown now opens `placement="top-start"` (was the default
`bottom-start`) — it's docked near the bottom of the screen in the sidebar
footer, so opening downward would clip against the viewport edge.

**Why:** the same two controls repeated in ten places was already
redundant; the shared `(app)` layout made a single footer location possible.

**Consequence:** a page's `TopBar` right side is now free for page-specific
actions only — don't re-add theme/account controls there. Any future control
that belongs on every page (not just `(app)` pages) goes in `Sidebar`'s
footer, not back into `TopBar`.

## 2026-09-16 — Movie Recap and Voice Lab hidden from the sidebar (superseded)

`NAV_ITEMS` entries carry a `hidden` flag and `Sidebar` renders
`VISIBLE_NAV_ITEMS`. Movie Recap and Voice Lab are both flagged hidden, leaving
Stories as the only nav destination.

Both are unfinished — Movie Recap's wizard is mid-build and untested below `md`,
Voice Lab is a test harness — and a nav item is a promise that the thing behind
it works.

**Why a flag and not deleting the entries:** the routes still resolve, so both
features can be worked on and shared by URL; putting them back is one boolean.

**Rejected:** removing the routes or gating them on `ADMIN_EMAILS`. They are not
sensitive, only unfinished, and an auth gate would have to be unpicked later.

**Consequence:** nothing links to `/movie-recap` or `/labs/voice` from inside
the app. A signed-in user reaches them only by typing the URL.

**Superseded by the entry below (same day).**

## 2026-09-16 — Movie Recap and Voice Lab shown in the sidebar again

Both entries are back to `hidden: false`, so all three nav destinations render.
Owner's call, made with the "unfinished feature in the nav" reasoning above on
the table: they want the two features reachable from the nav while they are
being built, not URL-only.

The `hidden` flag and `VISIBLE_NAV_ITEMS` filter stay in `Sidebar` — the
mechanism is still the right way to take a nav item out, and re-hiding either
feature is one boolean.

**Consequence:** a signed-in user can click into both unfinished features.
Movie Recap's wizard is mid-build and untested below `md`; Voice Lab is a test
harness. Rough edges there are known, not bugs to chase.

## 2026-09-16 — Sidebar becomes an off-canvas drawer below `md`

`Sidebar` had no responsive behaviour: the same inline rail rendered at every
width, taking 176px expanded or 52px collapsed out of the flex row. On a 375px
phone that is ~47% of the screen expanded, and the page panel beside it was
unusable.

Below Tailwind's `md` (768px) the rail is now hidden (`hidden md:flex`) and the
same nav renders inside GeckoUI's `Drawer` (`placement="left"`, 260px, capped at
`80vw`) over a backdrop. `md` and up is unchanged — inline rail, collapse
toggle, localStorage persist.

New `components/MobileNav.tsx` owns the drawer's open state: `MobileNavProvider`
(mounted in `app/(app)/layout.tsx`, so it persists across navigation alongside
`Sidebar`), `useMobileNav`, and `MobileNavButton` — the `md:hidden` hamburger.
The button had to live in the page header rather than the sidebar, since the
sidebar isn't on screen when it's needed; it is rendered once inside
`TopBar` (`components/ui/Layout.tsx`) and once in `components/ChapterHeader.tsx`,
which are between them the header of every `(app)` page.

**Why a drawer, not the existing collapsed rail:** a 52px icon strip still
costs width on a phone and puts every nav target at the screen edge. Collapse is
a desktop trade (keep nav in view, spend a little width); on a phone the right
trade is no nav in view at all until asked for.

**Rejected:** a `useMediaQuery`-style JS width check to pick rail vs drawer —
it renders the wrong one on the server, so the first paint flips. The CSS
breakpoint (`hidden md:flex` / `md:hidden`) has no such gap. Related to the
remount-flash entry above: this layout is deliberately free of JS-measured
layout decisions.

**Rejected:** persisting the drawer's open state the way `sidebar-collapsed` is
persisted. A drawer that reopens on every page load covers the page you came
for. Only the desktop collapsed state persists.

**Consequence:** the drawer auto-closes on `pathname` change (a `useEffect` in
`Sidebar`), so it can't linger over the destination. That effect fires on every
navigation at every width; it is a no-op when already closed.

**Consequence:** `ChapterHeader` stacks below `md` — its four tab pills are
wider than a phone, so the tab row drops to a second grid row and scrolls
sideways, with the episode select and the controls menu on the first row. Tab
labels are not shortened on mobile; the horizontal scroll is the accepted
trade.

**Consequence:** any new page header that isn't `TopBar` or `ChapterHeader` must
render `<MobileNavButton />` itself, or that page has no way to reach the nav on
a phone.

## 2026-09-16 — `/stories` made responsive first; Movie Recap deliberately left

Responsive work was scoped to the `(story)` tree only — story list, trash,
create, story detail, Asset Bible, and the four chapter tabs (script, assets,
storyboard, images) — plus the shared primitives those pages use
(`ui/Toolbar.tsx`, `ui/SectionHead.tsx`, `ui/EmptyCta.tsx`, `ui/Skeleton.tsx`,
`ScriptEditor.tsx`'s toolbar). Movie Recap is still being built, so fitting its
four-step wizard to a phone now would be re-done with the feature.

What changed, and why each was actually broken rather than merely tight:

- **`Toolbar`** was `flex` with no wrap, `justify-center`, so the storyboard's
  overflow was unreachable rather than scrollable. It briefly became
  `flex-wrap`; see the entry below, which makes it a single scrolled row
  instead. `toolbarSep` is `hidden sm:block` either way.
- **Card grids** used `auto-fill, minmax(320px, 1fr)` (and `280px` on the story
  lists). On a 320px-wide phone the content box is ~272px, so the track was
  wider than its container and the page scrolled sideways. Now `grid-cols-1`
  with the `auto-fill` track restored from `sm` up.
- **`SectionHead`** put the title, a long count string ("12 detected · 4
  matched · 2 new") and an action button in one non-wrapping row.
- **Prompt text columns** in `PromptBox` and `VoiceOverCard` are `flex-1`
  beside a fixed button column; without `min-w-0` a flex item's floor is its
  longest unbreakable token, which pushed the buttons off-screen.
- **Container padding** on the scene section, shot cards, chapter rows and
  `EmptyCta` steps down below `md` — a second pass on the same idea as the
  layout-gutter entry.

**Rejected:** shrinking font sizes on mobile as the general fix. The prompt text
is meant to be read and proofread; making it smaller on the smallest screen is
backwards. Only the story-detail `h1` steps down (`text-xl md:text-2xl`), since
a 24px title next to a style chip wrapped to three lines.

**Rejected:** horizontal scroll containers for the card grids, so the desktop
multi-column layout could be kept on a phone. Sideways scrolling to find a card
is worse than stacking, and it hides content with no affordance.

**Superseded:** this entry originally accepted `ChapterHeader`'s tab row
scrolling sideways on a phone. It no longer does — see the entry below, which
shrinks the pills until all four fit.

**Consequence:** Movie Recap pages inherit the shared-primitive fixes (they use
`TopBar` and so get the mobile hamburger and the tighter gutters), but their own
wizard layout is untested below `md`. Finishing that is a separate task.

## 2026-09-16 — Chapter header and screenplay type sized for a phone

Reviewing the Script tab at ~368px showed three things the breakpoint pass had
missed. All are below `md` only; desktop is untouched.

**Chapter header was overlapping itself.** The episode `Select` still claimed
`max-w-[220px]` beside a back arrow, a rename button, the save indicator and the
options trigger — together wider than the row, so the rename button was being
crushed to a sliver between the select and the options button. The select is now
`max-w-[150px]` below `md`, and `ChapterControlsMenu`'s trigger drops its
"Chapter options" label for a `SlidersHorizontal` icon (the label alone was
~120px, a third of the header). Its dropdown is `w-[min(260px,calc(100vw-2rem))]`
so it can't run off the right edge.

**Tab pills now fit without scrolling** — `text-[11px] px-2 py-1` below `md`
puts all four inside the row. This replaces the previous entry's accepted
sideways scroll: shrinking type was the cheaper trade, because the four numbered
steps are a progress indicator and a scroller hides how many are left.
**Still rejected:** shortening the labels ("3. Board"), which breaks the match
with how the steps are named everywhere else.

**Screenplay typography got a mobile block** in `app/globals.css` (the
`.tiptap-doc` exception to the Tailwind-only rule). The desktop rules are sized
for a ~560px measure with a 96px dialog indent; on a ~344px content box that
indent alone is a third of the line and dialog wrapped after two or three words.
Below `md`: body 16px→15px, scene headings 17px→14px with tighter tracking,
dialog indent 96px→20px with `max-width` dropped, voice-over's 48px side margins
removed.

**Why the indents go rather than the type:** screenplay indentation encodes a
printed page that a phone is not reproducing at any size. Shrinking the text far
enough to keep the 96px indent would make the thing you are there to proofread
unreadable, so the page geometry gives way and the text stays legible.

**Consequence:** the script no longer looks like a screenplay page on a phone —
dialog sits nearly flush with action. That is deliberate; the role styling
(caps, centring, italics, the voice-over rule) still distinguishes the blocks.

**Consequence:** the Script toolbar's buttons had no font-size class and were
inheriting the 16px base. They are now explicitly `text-[12.5px]` below `md`,
`text-[13.5px]` above — so a base-font change no longer silently resizes them.

**Script toolbar is one row at every width.** The node-type buttons (Title,
Scene, Action, Dialog, Voice Over, Transition) live in a `flex-1 overflow-x-auto`
scroller; import, undo and redo sit outside it, pinned and `shrink-0`. Gaps drop
to `gap-1` and the separator's margin to `mx-1` below `md`.

**Why pin those three and scroll the rest:** undo and redo are reached for
without looking, and import is how you get a script in at all — an action that
has scrolled out of view is effectively missing. The node types are chosen while
reading what you just typed, so hunting sideways for one costs little.

**Rejected:** letting the toolbar wrap to a second row (what it did before).
Two rows eat ~44px of a phone's editor height permanently, to spare an
occasional sideways swipe.

## 2026-09-16 — Storyboard stats leave the toolbar; `Toolbar` is one scrolled row

The storyboard toolbar wrapped to two rows on a phone. The cause was not the
number of controls but that a **reading** was sitting among them: "4 scenes, 12
shots, ~1m 0s total" was ~230px of the ~560px the row needed, and it is a fact
about the chapter, not something you press.

The line moved into `Wrap`, above the first scene, at every width — it belongs
with the content it describes. `Toolbar` then went back to a single row that
scrolls sideways when it overflows (`overflow-x-auto`, `[&>*]:shrink-0`),
matching what `ScriptEditor`'s toolbar already does.

**Rejected:** a chevron beside the active tab that collapses the toolbar into a
panel. Three objections, in order of weight: it hides Regenerate, the page's
primary action, behind a second tap; a disclosure control in the tab row reads
as "expand this tab" rather than "show view controls"; and it introduces
open/closed state that would need a rule for tab switches and reloads. If the
storyboard ever does need to reclaim that strip, the chevron belongs on the
toolbar itself, right-aligned, and must not collapse Regenerate with it.

**Rejected:** keeping the stats in the toolbar but hiding them below `md`. The
line is more useful on a small screen, not less — it is how you tell whether a
regeneration changed the shot count without scrolling the whole chapter.

**Consequence:** desktop changed too. The stats no longer sit to the right of
the Hints toggle; they are above the first scene. This was deliberate rather
than a mobile-only branch — one place for the reading, one place for controls.

## 2026-09-16 — URL state uses nuqs; the Movie Recap wizard step lives in the query string

**Decision:** `nuqs` is the app's way of putting component state in the URL.
`NuqsAdapter` wraps the whole tree in `app/layout.tsx`, and the Movie Recap
wizard is the first user: `?step=source|settings|customize|review` and, inside
the customize step, `?tab=aspect|subtitle|logo|blur`.

**Why the query string and not path segments:** the wizard's four steps are one
resource being edited, not four resources. Path routes
(`/movie-recap/:id/settings`) would need four page files, and a reload would
remount the editor and lose the unsaved edits the wizard deliberately holds in
memory until Save & Continue. Chapter tabs stay path-based because those are
genuinely different views of different data.

**Why slugs, not `?step=2`:** a number in the URL means nothing to a reader and
breaks silently if the steps are ever reordered.

**Step reads the URL but is still clamped.** `maxStep` (seeded from the
project's saved `currentStep`, raised as steps are completed) bounds what the
URL can select, so a hand-typed `?step=review` on a project that never got past
its source upload lands on the furthest step actually reached rather than
rendering a step with no data behind it. An absent `?step` is deliberately
distinguishable from an explicit one — `parseAsStringLiteral` without
`withDefault` — because with nothing in the URL the wizard opens where the
project was left, not at step one.

**History mode is `push` for the step** so Back walks back through the wizard,
and the default `replace` for the customize sub-tab, which is a view toggle and
not a place.

**Consequence:** anything that reads the query string through `useQueryState` is
a `useSearchParams` consumer, so it needs a Suspense boundary above it or a
statically prerendered route fails the build — `/movie-recap/new` did exactly
that. `MovieRecapWizard` wraps its editor in `Suspense`; any future nuqs user on a
static route needs the same.

## 2026-12-19 — 3D Visual Continuity in Tools

The local Three.js experiment has a card under `/tools` and a page at `/tools/visual-continuity`. It uses the established Movie Recap feature gate for secondary tools and shares the standalone preview component.


## 2026-12-22 — Buddha Story Studio V1 main navigation

Promote the existing Visual Continuity project list and editor to a dedicated Buddha Story Studio sidebar entry, retaining the established `/tools/visual-continuity` and project deep links. Remove its duplicate Tools card. The Movie Recap feature gate continues to govern project access; the existing admin-only Codex worker gate remains. Keep comparison controls and demo creation at the separate `/labs/visual-continuity` route using the same list/editor and records. The lab is reachable directly by URL without adding another production navigation entry. This supersedes the 2026-12-19 Tools-card navigation decision.


## 2026-12-22 — Separate production Studio route and Lab records

The user clarified that production must begin empty, independent of all test projects. This supersedes the preceding shared-list routing decision. Main navigation now points to `/visual-continuity`; old `/tools/visual-continuity` list and deep links redirect to the Lab. Keep separate project API paths and table selection server-owned while sharing the validated editor and worker services. No data is transferred from the Lab.
