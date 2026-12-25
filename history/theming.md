# Theming (dark only)

Covers: `app/globals.css` (the `@theme inline` block and the `:root` palette),
`app/layout.tsx`, the `--scene-*` variables read by
`lib/constants/scene-colors.ts`.

## 2026-12-26 — Light mode removed

**Decision, by the user:** the app is dark only. The light palette, the sidebar
sun/moon button, `lib/theme.ts`, `components/ThemeProvider.tsx` and the script
that set the class before first paint are gone. A light choice saved in a browser
is ignored.

- Colors are still tokens, never raw values in JSX. The reason is now one shared
  palette, not switching.
- This supersedes "Theme is a user choice" below, and every "both palettes" or
  "per theme" requirement in the older entries.

## 2026-12-26 — Less rounding: full rounding is for circles and switch tabs

**Decision, by the user:** fully rounded pills looked too round beside the cards.
Text tags, status badges and hashtag chips are `rounded-md`. `rounded-full` stays
on true circles (avatars, icon and play buttons, step numbers, dots), progress
bars and switch tabs.

Switch tabs (a tab bar and the tabs in it) were briefly `rounded-[10px]` /
`rounded-[7px]` the same day. The user found full rounding looks better there.

The Movie Recap Projects / Archive underline tabs use the same tab bar.

## 2026-12-13 — Visual Continuity severity colors

High uses the existing danger red. Medium and Low use dedicated orange and
yellow foreground tokens with colors set for each theme so the severity
labels stay readable against the warning cards.

## 2026-09-26 — Video subtitles stay white in both themes

**Decision:** the Translate subtitle preview uses a dedicated `video-subtitle`
token set to white in both palettes. It previews text burned over footage,
whose color does not change with the app theme; the JSX still uses a semantic
token as required by the palette rule.

## 2026-09-25 — Muted violet for Mock Preview

**Decision:** the Movie Recap Mock Preview outline uses dedicated violet text,
border, and hover tokens in both palettes. It distinguishes the preview action
from the primary blue render button without making it a competing filled action.

## 2026-09-12 — Theme is a user choice, dark is the default; no OS following (superseded 2026-12-26)

**Decision: `<html>` always carries `dark` or `light`. The default is `dark` for
everyone, and the only way to change it is the item in the account menu, stored
in `localStorage`.** `prefers-color-scheme` is deliberately not consulted.

The app is a dark tool by identity — every screenshot, every prompt card and the
whole palette were designed against near-black. Following the OS would hand a
light UI to existing users who never asked for one, on a machine setting they
made for something else. The user chose this explicitly over "toggle + system
default".

**Consequences:**

- The server renders `class="dark"` unconditionally, so a light-mode user would
  get a dark flash. `THEME_INIT_SCRIPT` (`lib/theme.ts`) is inlined into `<head>`
  and fixes the class before first paint. It is a string, not a bundled module,
  for exactly that reason — it must run before React.
- `<html>` carries `suppressHydrationWarning`: the script edits the class the
  server just rendered, which is a deliberate mismatch.
- `useTheme` reads the class off `<html>` through `useSyncExternalStore` instead
  of holding React state. The class is already correct before React runs, so a
  state copy would only be a second, later answer to a settled question — and
  `getServerSnapshot` returning the default is what keeps hydration clean.

## 2026-09-12 — Palette indirection: `@theme inline` over `--c-*`

**Decision: the raw colors live on `:root`/`html.dark` and `html.light` as
`--c-*`, and `@theme inline` maps our semantic token names onto those
variables.**

Tailwind v4 bakes `@theme` values into the utilities at build time, so a palette
written directly into `@theme` cannot switch at runtime. Pointing each token at
a `--c-*` variable is what makes `bg-panel` mean something different under
`html.light` without a second set of classes.

**Rejected:**

- *`dark:` variants on every element.* It doubles every class list, and the
  decision about a color would then live in ~20 components instead of one file.
- *A separate light stylesheet.* Two palettes that drift; the point of tokens is
  that there is one place to look.

**Consequences:**

- GeckoUI's variables (`--color-surface-*`, `--color-text-*`, `--color-border-*`,
  `--color-primary-*`, scrollbar) are NOT Tailwind tokens, so they are set on the
  same two selectors directly, once per theme. This supersedes `AGENTS.md`'s
  earlier "dark-only, set on `:root`" rule.
- Every color a component needs must be a token. The 39 hardcoded hex literals
  that existed before this change were replaced with new tokens — `panel-3`,
  `sunken`, `raised`, `chip`, `hover`, `hover-2`, `line-3`, `fg-code`,
  `on-accent`, `new-card-border`, `danger-hover`, `thumb-from`/`to`,
  `avatar-from`/`to`. A new hardcoded hex in JSX is a light-mode bug by
  construction.
- `PromptHint` passes `backgroundColor="var(--color-line)"` to GeckoUI's Tooltip
  rather than a hex, because that prop also paints the arrow and cannot be done
  in CSS.

## 2026-09-22 — RedNote transcript link uses a dedicated accent token

**Decision:** the RedNote transcript link uses the requested `#ff2e4d` color
through `rednote` and `on-rednote` theme tokens in both palettes.

**Why:** the link is a distinct external source action and needs to stand apart
from the normal transcript controls without putting a raw color in JSX.

## 2026-09-12 — Scene badge weight belongs to the theme, hue to the scene

**Decision: `sceneColorVars` emits only `--scene-hue`. Saturation, lightness and
the badge's text color come from `--scene-s` / `--scene-l` / `--scene-fg`, set
per theme in `globals.css`.**

The hue identifies the scene and must not change with the theme. The weight must:
`42% / 72%` reads on a near-black panel and washes out on a light one, so light
mode uses `55% / 38%` with white text instead of near-black. Keeping both in the
component would have meant duplicating the badge classes per theme.

## 2026-09-15 — Global toasts remain visible for three seconds

**Decision:** the single `GeckoUIPortal` in `app/layout.tsx` sets a 3,000 ms
duration for every toast variant.

The previous one-second duration hid upload and validation errors before users
could reliably read them. Keeping the duration in the root portal preserves one
consistent setting for the whole app instead of adding per-call overrides.
