"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { createPortal } from "react-dom";
import { parseAsString, useQueryState } from "nuqs";
import { ConfirmDialog, Dialog, Input, Menu, MenuItem, MenuTrigger, Select, SelectOption, Textarea, toast, useClickOutside, useEscListener } from "@geckoui/geckoui";
import { ChevronDown, Pencil, ChevronRight, Columns2, Copy, Eye, Map as MapIcon, MoreHorizontal, Play, RefreshCw, ExternalLink, FileText, RotateCcw, SlidersHorizontal, Trash2, Upload, X } from "lucide-react";
import { Button, LoadingButton, MiniButton, MiniLoadingButton } from "@/components/ui/Button";
import { Body, Crumb, TopBar, Wrap } from "@/components/ui/Layout";
import { Tag } from "@/components/ui/Tag";
import { useRead, useWrite } from "@/lib/spoosh";
import { copyText } from "@/lib/copy";
import { tiptapToText } from "@/lib/tiptap-text";
import { withAssetContext, withFrameDescription, withStyle } from "@/lib/prompt-copy";
import { resolveShotOptics } from "@/lib/constants/shot-scales";
import { MOTION_MODE_OPTIONS, MOTION_STYLES, resolveMotionStyle, resolveMotionText, type MotionMode } from "@/lib/constants/motion-styles";
import { resolveMotionMode } from "@/lib/motion";
import { REGIONS } from "@/lib/constants/regions";
import { VISUAL_STYLES } from "@/lib/constants/visual-styles";
import { STORY_FORMATS } from "@/lib/constants/story-formats";
import { ASPECT_RATIOS } from "@/lib/constants/aspect-ratios";
import { SYSTEM_PROMPTS, locationViewPreset } from "@/lib/constants/system-prompts";
import { joinPromptParts, type PromptPart } from "@/lib/prompts/parts";
import { horizontalFov, referencePlatePreset, stationView, type LocationLayout } from "@/lib/location-layout";
import { sceneScopePrompt } from "@/lib/prompts/storyboard";
import { COVERAGE_MODES, COVERAGE_MODE_LABELS, DEFAULT_COVERAGE_MODE, type CoverageMode } from "@/lib/constants/coverage-modes";
import {
  PROMPT_LAB_EFFORTS,
  PROMPT_LAB_MODELS,
  PROMPT_LAB_PASSES,
  applyOverrides,
  cleanMotionOverrides,
  cleanPromptLabSettings,
  hasMotionOverrides,
  labSceneTarget,
  promptOverrides,
  sameSettings,
  sceneRegenLabel,
  type ExtractedAssetsOutput,
  type PromptLabMotionOverrides,
  type PromptLabEffort,
  type PromptLabModel,
  type PromptLabOverride,
  type PromptLabPass,
  type PromptLabPreview,
  type PromptLabRun,
  type PromptLabSettings,
  type PromptLabVersion,
} from "@/lib/prompt-lab";
import type { ExtractedAsset, ExtractedCharacter, ExtractedLocation, GeneratedScene, GeneratedShot, GeneratedStoryboard } from "@/lib/openai";

const PASS_VALUES: string[] = PROMPT_LAB_PASSES.map((p) => p.value);

function readStored(key: string) {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStored(key: string, value: string | null) {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch {}
}

type Draft = { overrides: PromptLabOverride[]; motionEdits: PromptLabMotionOverrides; settings: PromptLabSettings };

const draftKey = (pass: PromptLabPass, versionId: string | null) => `lab:draft:${pass}:${versionId ?? "code"}`;

function readDraft(pass: PromptLabPass, versionId: string | null): Draft | null {
  const raw = readStored(draftKey(pass, versionId));
  if (!raw) return null;
  try {
    const d = JSON.parse(raw) as Partial<Draft>;
    return {
      overrides: Array.isArray(d.overrides) ? d.overrides : [],
      motionEdits: cleanMotionOverrides(d.motionEdits),
      settings: cleanPromptLabSettings(d.settings),
    };
  } catch {
    return null;
  }
}

// A query param that falls back to the last choice saved under `storageKey`.
// A value already in the URL wins on first load, so shared links still work;
// when `storageKey` changes later (another story, another step), the saved
// choice for the new key replaces the param.
function useRememberedQuery(param: string, storageKey: string | null) {
  const [value, setValue] = useQueryState(param, parseAsString);
  const first = useRef(true);
  useEffect(() => {
    if (!storageKey) return;
    const keepUrl = first.current && value !== null;
    first.current = false;
    if (!keepUrl) setValue(readStored(storageKey));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- restore only when the key changes
  }, [storageKey]);
  const set = useCallback(
    (next: string | null) => {
      if (storageKey) writeStored(storageKey, next);
      return setValue(next);
    },
    [storageKey, setValue]
  );
  return [value, set] as const;
}

function formatTokens(n: number | null | undefined) {
  if (n == null) return "–";
  return n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n);
}

function formatSeconds(ms: number | null) {
  return ms == null ? "–" : `${(ms / 1000).toFixed(1)}s`;
}

function formatTime(iso: string) {
  return new Date(iso).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
}

// One output per version per story: the runs list keeps the newest run of each
// version. Older duplicates come from before 2026-12-10 and stay in the table.
function latestPerVersion<T extends { versionId: string | null }>(runs: T[]) {
  const seen = new Set<string | null>();
  return runs.filter((r) => {
    if (seen.has(r.versionId)) return false;
    seen.add(r.versionId);
    return true;
  });
}

function versionTitle(run: { label: string | null; versionId: string | null }, versions: { id: string; name: string }[]) {
  return run.label || versions.find((v) => v.id === run.versionId)?.name || "Code default";
}

function nextVersionName(versions: { name: string }[]) {
  const names = new Set(versions.map((v) => v.name.toLowerCase()));
  let n = versions.length + 1;
  while (names.has(`v${n}`)) n += 1;
  return `v${n}`;
}

// Above the sticky toolbar (z-20); otherwise the open list slides under it.
const PICKER_MENU = "!z-40";

const STEPS: { pass: PromptLabPass; label: string }[] = [
  { pass: "extract_assets", label: "1. Assets" },
  { pass: "storyboard", label: "2. Storyboard" },
];

function Picker({
  storyId,
  pass,
  onStory,
  onPass,
  onSettingsSlot,
  script,
}: {
  script: unknown;
  onSettingsSlot: (el: HTMLElement | null) => void;
  storyId: string | null;
  pass: PromptLabPass;
  onStory: (id: string) => void;
  onPass: (pass: PromptLabPass) => void;
}) {
  const { data: stories } = useRead((api) => api("stories").GET());
  const story = stories?.find((s) => s.id === storyId);

  return (
    <div className="flex flex-1 flex-wrap items-center gap-3">
      <Menu className="min-w-0" menuClassName={`${PICKER_MENU} max-h-80 min-w-60 overflow-y-auto`} placement="bottom-start">
        <MenuTrigger>
          {({ toggleMenu }) => (
            <Button variant="ghost" className="!h-auto min-w-0 !px-1.5 !py-1" onClick={toggleMenu}>
              <h1 className={`truncate text-xl font-semibold ${story ? "text-fg" : "text-fg-3"}`}>{story?.title ?? "Pick a story"}</h1>
              <ChevronDown size={18} className="shrink-0 text-fg-3" />
            </Button>
          )}
        </MenuTrigger>
        {(stories ?? []).map((s) => (
          <MenuItem key={s.id} onClick={() => onStory(s.id)}>
            <span className={s.id === storyId ? "font-medium text-fg" : undefined}>{s.title}</span>
          </MenuItem>
        ))}
      </Menu>
      <nav className="flex gap-1 rounded-full border border-line bg-panel-3 p-1">
        {STEPS.map((step) => (
          <Button
            key={step.pass}
            variant="ghost"
            aria-current={pass === step.pass ? "step" : undefined}
            className={`!h-8 !rounded-full !px-4 !text-sm ${pass === step.pass ? "!bg-accent !text-on-accent" : "!text-fg-2"}`}
            onClick={() => onPass(step.pass)}
          >
            {step.label}
          </Button>
        ))}
      </nav>
      <div ref={onSettingsSlot} className="min-w-0" />
      {script != null && (
        <Button
          variant="ghost"
          className="!h-9 !px-3"
          onClick={() =>
            Dialog.show({
              className: "w-[calc(100vw-2rem)] max-w-[760px]",
              content: ({ dismiss }) => <ScriptDialog title={story?.title ?? "Script"} text={tiptapToText(script)} editHref={`/stories/${storyId}/script`} dismiss={dismiss} />,
            })
          }
        >
          <FileText size={15} /> Script
        </Button>
      )}
    </div>
  );
}

function ScriptDialog({ title, text, editHref, dismiss }: { title: string; text: string; editHref: string; dismiss: () => void }) {
  return (
    <div className="max-h-[80vh] overflow-auto">
      <div className="flex items-start gap-2">
        <h3 className="min-w-0 flex-1 text-base font-semibold">{title}</h3>
        <a href={editHref} target="_blank" rel="noopener noreferrer">
          <MiniButton ghost aria-label="Edit script in a new tab"><ExternalLink size={14} /> Edit</MiniButton>
        </a>
        <MiniButton ghost onClick={dismiss} aria-label="Close"><X size={14} /></MiniButton>
      </div>
      <pre className="mt-3 font-sans text-[13px] leading-relaxed whitespace-pre-wrap text-fg-2">{text || "This story has no script yet."}</pre>
    </div>
  );
}

function samePart(a: PromptPart | undefined, b: PromptPart) {
  return a?.key === b.key && a.text === b.text;
}

function PromptBlock({
  part,
  original,
  index,
  open,
  onToggle,
  onChange,
}: {
  part: PromptPart;
  original: PromptPart | undefined;
  index: number;
  open: boolean;
  onToggle: () => void;
  onChange: (text: string) => void;
}) {
  const edited = !samePart(original, part);
  return (
    <li className="border-t border-line">
      <div className="flex cursor-pointer flex-wrap items-center gap-2 py-2 pr-4 pl-6 hover:bg-hover" onClick={onToggle}>
        <Button variant="ghost" className="!bg-transparent !px-1" aria-expanded={open}>
          {open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
          <span className="text-[13px]">
            <span className="text-fg-3">{index + 1}.</span> {part.label}
          </span>
        </Button>
        <Tag>{part.source}</Tag>
        <span className="text-xs text-fg-3">{part.text.length.toLocaleString()} chars</span>
        {edited && <Tag className="!border-warn !text-warn">Edited</Tag>}
        <div className="ml-auto flex gap-1.5" onClick={(event) => event.stopPropagation()}>
          <MiniButton onClick={() => copyText(part.text, part.label)}><Copy size={13} /> Copy</MiniButton>
          {original && (
            <MiniButton onClick={() => onChange(original.text)} disabled={!edited}><RotateCcw size={13} /> Reset</MiniButton>
          )}
        </div>
      </div>
      {open && (
        <div className="pr-4 pb-3 pl-6">
          <Textarea
            value={part.text}
            onChange={(event) => onChange(event.target.value)}
            rows={Math.min(18, Math.max(4, Math.ceil(part.text.length / 140)))}
            className="font-mono text-xs leading-relaxed"
          />
        </div>
      )}
    </li>
  );
}

// For reading a prompt outside the app. Not what the pass sends — Copy raw is.
function labeledPrompt(parts: PromptPart[]) {
  return parts
    .map((p, i) => `===== ${i + 1}. ${p.label} (${p.source}) =====\n${p.text.trim()}`)
    .join("\n\n");
}

// One group per prompt, one child per block in the order they are joined.
function PromptGroup({
  title,
  parts,
  original,
  onChange,
}: {
  title: string;
  parts: PromptPart[];
  original: PromptPart[];
  onChange: (parts: PromptPart[]) => void;
}) {
  const [openKeys, setOpenKeys] = useState<Set<number>>(new Set());
  const joined = joinPromptParts(parts);
  const edited = joined !== joinPromptParts(original);
  const edits = editedCount(parts, original);
  const allOpen = openKeys.size === parts.length;

  function toggle(i: number) {
    const next = new Set(openKeys);
    if (next.has(i)) next.delete(i);
    else next.add(i);
    setOpenKeys(next);
  }

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2 px-4 py-2.5">
        <span className="text-xs text-fg-3">
          {parts.length} blocks · {joined.length.toLocaleString()} chars · ~{formatTokens(Math.round(joined.length / 4))} tokens
        </span>
        {edited && <Tag className="!border-warn !text-warn">{edits ? `${edits} edited` : "Edited"}</Tag>}
        <div className="ml-auto flex gap-1.5">
          <MiniButton onClick={() => setOpenKeys(allOpen ? new Set() : new Set(parts.map((_, i) => i)))}>
            {allOpen ? "Collapse all" : "Expand all"}
          </MiniButton>
          <MiniButton onClick={() => copyText(labeledPrompt(parts), title)}><Copy size={13} /> Copy all</MiniButton>
          <MiniButton onClick={() => copyText(joined, `${title} (raw)`)} title="Exactly what the pass sends, without block labels">
            <Copy size={13} /> Copy raw
          </MiniButton>
          <MiniButton onClick={() => onChange(original)} disabled={!edited}><RotateCcw size={13} /> Reset all</MiniButton>
        </div>
      </div>
      <ul>
          {parts.map((part, i) => (
            <PromptBlock
              key={`${part.key}-${i}`}
              part={part}
              original={original[i]?.key === part.key ? original[i] : undefined}
              index={i}
              open={openKeys.has(i)}
              onToggle={() => toggle(i)}
              onChange={(text) => onChange(parts.map((p, j) => (j === i ? { ...p, text } : p)))}
            />
          ))}
      </ul>
    </div>
  );
}

function editedCount(parts: PromptPart[], original: PromptPart[]) {
  return parts.filter((p, i) => !samePart(original[i], p)).length;
}

function PromptPanel({
  system,
  user,
  motion,
}: {
  system: { parts: PromptPart[]; original: PromptPart[]; onChange: (parts: PromptPart[]) => void };
  user: { parts: PromptPart[]; original: PromptPart[]; onChange: (parts: PromptPart[]) => void };
  motion?: { styleId: string | null; edits: MotionOverrides; onChange: (next: MotionOverrides) => void };
}) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"system" | "user" | "motion">("system");
  const tabs = [
    { key: "system" as const, label: "System", ...system },
    { key: "user" as const, label: "User message", ...user },
  ];
  const active = tabs.find((t) => t.key === tab) ?? tabs[0];
  const switches = [...tabs.map((t) => ({ key: t.key, label: t.label })), ...(motion ? [{ key: "motion" as const, label: "Motion" }] : [])];
  const motionEdited = motion ? Object.keys(motion.edits).length : 0;

  return (
    <section className="rounded-xl border border-line bg-panel-2">
      <div
        className={`flex cursor-pointer flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 hover:bg-hover ${open ? "rounded-t-xl" : "rounded-xl"}`}
        onClick={() => setOpen(!open)}
      >
        <Button variant="ghost" className="!bg-transparent !px-1" aria-expanded={open}>
          {open ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
          <span className="text-sm font-medium">Prompt</span>
        </Button>
        {tabs.map((t) => {
          const edited = editedCount(t.parts, t.original);
          return (
            <span key={t.key} className="text-xs text-fg-3">
              {t.label} · {t.parts.length} blocks
              {edited > 0 && <span className="text-warn"> · {edited} edited</span>}
            </span>
          );
        })}
        {motion && (
          <span className="text-xs text-fg-3">
            Motion · {resolveMotionStyle(motion.styleId).name}
            {motionEdited > 0 && <span className="text-warn"> · {motionEdited} edited</span>}
          </span>
        )}
        <div className="ml-auto inline-flex gap-0.5 rounded-lg border border-line-2 bg-sunken p-0.5" role="tablist" onClick={(event) => event.stopPropagation()}>
          {switches.map((t) => {
            const active = open && tab === t.key;
            return (
              <Button
                key={t.key}
                variant="ghost"
                role="tab"
                aria-selected={active}
                className={`!h-7 !rounded-md !px-3 !text-xs !font-medium ${active ? "!bg-accent !text-on-accent shadow-sm" : "!text-fg-2 hover:!bg-hover hover:!text-fg"}`}
                onClick={() => {
                  setTab(t.key);
                  setOpen(true);
                }}
              >
                {t.label}
              </Button>
            );
          })}
        </div>
      </div>
      {open && (
        <div className="border-t border-line">
          {tab === "motion" && motion ? (
            <MotionPresetEditor styleId={motion.styleId} edits={motion.edits} onChange={motion.onChange} />
          ) : (
            <PromptGroup key={active.key} title={active.label} parts={active.parts} original={active.original} onChange={active.onChange} />
          )}
        </div>
      )}
    </section>
  );
}

const SETTING_FIELDS: { key: keyof PromptLabSettings; label: string; storyboardOnly: boolean; options: { value: string; label: string }[] }[] = [
  { key: "region", label: "Region", storyboardOnly: false, options: REGIONS },
  { key: "visualStyleId", label: "Style", storyboardOnly: false, options: VISUAL_STYLES.map((v) => ({ value: v.id, label: v.name })) },
  { key: "format", label: "Format", storyboardOnly: true, options: STORY_FORMATS },
  { key: "motionStyleId", label: "Motion", storyboardOnly: true, options: MOTION_STYLES.map((m) => ({ value: m.id, label: m.name })) },
  { key: "aspectRatio", label: "Aspect", storyboardOnly: true, options: ASPECT_RATIOS },
];

// A version's own story settings; "Story" keeps whatever the story is set to.
function SettingsButton({
  pass,
  context,
  settings,
  onChange,
}: {
  pass: PromptLabPass;
  context: PromptLabPreview["context"];
  settings: PromptLabSettings;
  onChange: (next: PromptLabSettings) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useClickOutside(() => setOpen(false), [ref]);
  useEscListener(() => setOpen(false));
  const fields = SETTING_FIELDS.filter((f) => pass === "storyboard" || !f.storyboardOnly);
  const labelOf = (f: (typeof fields)[number]) => {
    const effective = settings[f.key] ?? context[f.key] ?? null;
    return f.options.find((o) => o.value === effective)?.label ?? effective ?? "none";
  };
  const changed = fields.filter((f) => settings[f.key]).length;

  return (
    <div ref={ref} className="relative min-w-0">
      <Button variant="ghost" className="!h-9 min-w-0 !px-3" aria-expanded={open} onClick={() => setOpen(!open)}>
        <SlidersHorizontal size={15} className="shrink-0" />
        <span className="max-w-72 truncate text-sm">{fields.slice(0, 2).map(labelOf).join(" · ")}</span>
        {changed > 0 && <Tag className="!border-warn !text-warn">{changed} changed</Tag>}
        <ChevronDown size={14} className="shrink-0 text-fg-3" />
      </Button>
      {open && (
        <div className="absolute top-full left-0 z-40 mt-2 w-80 space-y-3 rounded-xl border border-line bg-panel-2 p-3 shadow-lg">
          {fields.map((f) => {
            const own = settings[f.key];
            return (
              <div key={f.key} className="space-y-1">
                <span className="text-xs text-fg-3">{f.label}</span>
                <Select
                  menuClassName={PICKER_MENU}
                  value={own ?? "story"}
                  onChange={(value) => {
                    const next = { ...settings };
                    if (value === "story") delete next[f.key];
                    else (next as Record<string, string>)[f.key] = value as string;
                    onChange(next);
                  }}
                >
                  <SelectOption value="story" label={own ? "Story" : `Story · ${labelOf(f)}`} />
                  {f.options.map((o) => <SelectOption key={o.value} value={o.value} label={o.label} />)}
                </Select>
              </div>
            );
          })}
          <p className="text-xs text-fg-3">Story keeps the story&apos;s own setting. A change is saved with the next version; the story itself never changes.</p>
        </div>
      )}
    </div>
  );
}

function RenameDialog({
  heading,
  current,
  required = false,
  onSave,
  dismiss,
}: {
  heading: string;
  required?: boolean;
  current: string;
  onSave: (label: string) => Promise<boolean>;
  dismiss: () => void;
}) {
  const [label, setLabel] = useState(current);
  const [saving, setSaving] = useState(false);
  async function handleSave() {
    setSaving(true);
    const ok = await onSave(label);
    setSaving(false);
    if (ok) dismiss();
  }
  return (
    <div>
      <h3 className="text-base font-semibold">{heading}</h3>
      {!required && <p className="mt-1 text-xs text-fg-3">Leave empty to show the version name instead.</p>}
      <Input value={label} onChange={(event) => setLabel(event.target.value)} placeholder="e.g. stricter lighting rule" className="mt-3" autoFocus />
      <div className="mt-4 flex justify-end gap-2">
        <Button onClick={dismiss}>Cancel</Button>
        <LoadingButton variant="primary" loading={saving} onClick={handleSave} disabled={required && !label.trim()}>
          Save
        </LoadingButton>
      </div>
    </div>
  );
}

function CopiedPrompt({ text, label }: { text: string; label: string }) {
  return (
    <>
      <div className="mt-2 flex justify-end">
        <MiniButton onClick={() => copyText(text, label)}><Copy size={13} /> Copy</MiniButton>
      </div>
      <pre className="mt-1.5 whitespace-pre-wrap break-words rounded-md bg-sunken p-2.5 font-mono text-[11.5px] leading-relaxed text-fg-code">
        {text}
      </pre>
    </>
  );
}

function Missing({ children }: { children: React.ReactNode }) {
  return <div className="rounded-lg border border-dashed border-line p-3 text-xs text-fg-3">{children}</div>;
}

type MotionOverrides = Partial<Record<MotionMode, string>>;

// The two texts a shot is copied as, built the same way the storyboard page
// copies them, so the lab's copies match production's.
function shotCopyTexts(
  shot: GeneratedShot,
  styleContext: string | null,
  lighting: string,
  motionStyleId: string | null,
  motionOverrides: MotionOverrides
) {
  const optics = resolveShotOptics(shot.shotScale);
  const motionMode = resolveMotionMode(shot.motionMode, shot.videoPrompt, motionStyleId);
  const motionText = motionOverrides[motionMode] ?? resolveMotionText(motionStyleId, motionMode);
  return {
    motionMode,
    start: withStyle(shot.prompt, styleContext, lighting || null, optics),
    video: withFrameDescription(shot.videoPrompt, shot.prompt, styleContext, motionText, lighting || null, optics),
  };
}

function sceneCopyText(
  scene: GeneratedScene,
  styleContext: string | null,
  motionStyleId: string | null,
  motionOverrides: MotionOverrides
) {
  const shots = scene.shots.map((shot, i) => {
    const copies = shotCopyTexts(shot, styleContext, scene.lighting, motionStyleId, motionOverrides);
    return [`----- Shot ${i + 1}${shot.label ? ` · ${shot.label}` : ""} -----`, "[Start Frame prompt]", copies.start, "[Video prompt]", copies.video].join(
      "\n\n"
    );
  });
  const header = [`===== ${scene.title} =====`, scene.lighting && `Lighting: ${scene.lighting}`].filter(Boolean).join("\n");
  return [header, ...shots].join("\n\n");
}

function ShotCard({
  shot,
  index,
  styleContext,
  lighting,
  motionStyleId,
  motionOverrides,
}: {
  shot: GeneratedShot;
  index: number;
  styleContext: string | null;
  lighting: string;
  motionStyleId: string | null;
  motionOverrides: MotionOverrides;
}) {
  const { motionMode, start: copied, video: videoCopied } = shotCopyTexts(shot, styleContext, lighting, motionStyleId, motionOverrides);
  const [showVideo, setShowVideo] = useState(false);
  const [showFull, setShowFull] = useState(false);
  return (
    <article className="rounded-lg border border-line bg-panel p-3">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-xs font-semibold">Shot {index + 1}</span>
        <span className="text-xs text-fg-2">{shot.label}</span>
      </div>
      <div className="mt-2 flex flex-wrap gap-1">
        <Tag>{shot.shotScale}</Tag>
        <Tag>{shot.camera}</Tag>
        <Tag>{shot.durationS}s</Tag>
        <Tag>Motion: {MOTION_MODE_OPTIONS.find((o) => o.value === motionMode)?.label}</Tag>
        {shot.assetsUsed.map((a) => (
          <Tag key={`${a.kind}-${a.name}`} title={a.look || undefined}>
            {a.name}
            {a.station && <span className="ml-1 text-accent">· {a.station}</span>}
          </Tag>
        ))}
      </div>
      <div className="mt-2 flex items-start gap-2">
        <p className="min-w-0 flex-1 text-[13px] leading-relaxed text-fg">{shot.prompt}</p>
        <MiniButton onClick={() => copyText(copied, "Start Frame prompt")} title="Copies the full prompt with style, lighting and framing">
          <Copy size={13} /> Copy
        </MiniButton>
      </div>
      <div className="mt-1 flex gap-1">
        <Button variant="ghost" className="!px-1 !text-xs" onClick={() => setShowFull(!showFull)}>
          {showFull ? <ChevronDown size={13} /> : <ChevronRight size={13} />} Full prompt
        </Button>
        <Button variant="ghost" className="!px-1 !text-xs" onClick={() => setShowVideo(!showVideo)}>
          {showVideo ? <ChevronDown size={13} /> : <ChevronRight size={13} />} Video prompt
        </Button>
      </div>
      {showFull && (
        <pre className="mt-1.5 whitespace-pre-wrap break-words rounded-md bg-sunken p-2.5 font-mono text-[11.5px] leading-relaxed text-fg-code">
          {copied}
        </pre>
      )}
      {showVideo && (
        <>
          <p className="mt-1 text-xs leading-relaxed text-fg-2">{shot.videoPrompt}</p>
          <CopiedPrompt text={videoCopied} label="Video prompt" />
        </>
      )}
    </article>
  );
}

function SceneColumn({
  scene,
  styleContext,
  motionStyleId,
  motionOverrides,
  reshot,
  onReshoot,
}: {
  scene: GeneratedScene | undefined;
  styleContext: string | null;
  motionStyleId: string | null;
  motionOverrides: MotionOverrides;
  reshot: boolean;
  onReshoot: () => void;
}) {
  if (!scene) return <Missing>No scene at this index.</Missing>;
  return (
    <div className="min-w-0 space-y-2">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-sm font-semibold">{scene.title}</span>
            {reshot && <Tag className="!border-warn !text-warn">Re-shot</Tag>}
          </div>
          {scene.lighting && <div className="mt-0.5 text-xs text-fg-3">Lighting: {scene.lighting}</div>}
        </div>
        <div className="flex shrink-0 gap-1.5">
          <MiniButton onClick={onReshoot} title="Regenerate only this scene's shots, as the storyboard page does">
            <RefreshCw size={13} /> Re-shoot
          </MiniButton>
          <MiniButton onClick={() => copyText(sceneCopyText(scene, styleContext, motionStyleId, motionOverrides), scene.title || "Scene")}>
            <Copy size={13} /> Copy scene
          </MiniButton>
        </div>
      </div>
      {scene.shots.map((shot, i) => (
        <ShotCard
          key={i}
          shot={shot}
          index={i}
          styleContext={styleContext}
          lighting={scene.lighting}
          motionStyleId={motionStyleId}
          motionOverrides={motionOverrides}
        />
      ))}
    </div>
  );
}

function StoryboardOutput({
  runs,
  grid,
  motionEdits,
  collapsed,
  onCollapsedChange,
  onReshoot,
}: {
  runs: PromptLabRun[];
  grid: string;
  motionEdits: PromptLabMotionOverrides;
  collapsed: Set<number>;
  onCollapsedChange: (next: Set<number>) => void;
  onReshoot: (run: PromptLabRun, sceneIndex: number) => void;
}) {
  const outputs = runs.map((r) => r.output as GeneratedStoryboard | null);
  const sceneCount = Math.max(0, ...outputs.map((o) => o?.scenes.length ?? 0));

  function toggle(i: number) {
    const next = new Set(collapsed);
    if (next.has(i)) next.delete(i);
    else next.add(i);
    onCollapsedChange(next);
  }

  return (
    <>
      {Array.from({ length: sceneCount }, (_, i) => (
        <section key={i}>
          <Button variant="ghost" className="mb-2 w-full !justify-start !px-1" onClick={() => toggle(i)} aria-expanded={!collapsed.has(i)}>
            {collapsed.has(i) ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
            <span className="text-xs font-medium tracking-wider text-fg-3 uppercase">Scene {i + 1}</span>
            {collapsed.has(i) && (
              <span className="min-w-0 truncate text-xs font-normal text-fg-2">
                {outputs.map((o) => (o?.scenes[i] ? `${o.scenes[i].title} · ${o.scenes[i].shots.length} shots` : "—")).join("  vs  ")}
              </span>
            )}
          </Button>
          {!collapsed.has(i) && <div className={grid}>
            {runs.map((r, j) => (
              <SceneColumn
                key={r.id}
                scene={outputs[j]?.scenes[i]}
                styleContext={r.context.styleContext}
                motionStyleId={r.context.motionStyleId}
                motionOverrides={motionEdits[resolveMotionStyle(r.context.motionStyleId).id] ?? {}}
                reshot={r.context.sceneRegen?.sceneIndex === i + 1}
                onReshoot={() => onReshoot(r, i + 1)}
              />
            ))}
          </div>}
        </section>
      ))}
    </>
  );
}

type AssetKind = "character" | "location" | "prop";
type AnyAsset = ExtractedAsset & Partial<Pick<ExtractedCharacter, "looks" | "isGroup">> & Partial<Pick<ExtractedLocation, "spaceKind">>;

const ASSET_SECTIONS: { kind: AssetKind; key: "characters" | "locations" | "props"; label: string }[] = [
  { kind: "character", key: "characters", label: "Characters" },
  { kind: "location", key: "locations", label: "Locations" },
  { kind: "prop", key: "props", label: "Props" },
];

// Same preset the Assets tab copies with for each kind, so the copy here is
// the text that would go to the image model.
function assetPreset(kind: AssetKind, asset: AnyAsset) {
  if (kind === "location") return locationViewPreset(asset.spaceKind);
  if (kind === "prop") return SYSTEM_PROMPTS.prop;
  return asset.isGroup ? SYSTEM_PROMPTS.characterGroup : SYSTEM_PROMPTS.character;
}

function AssetDetail({ kind, asset, copied, dismiss }: { kind: AssetKind; asset: AnyAsset; copied: string; dismiss: () => void }) {
  return (
    <div className="max-h-[80vh] overflow-auto">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <h3 className="text-base font-semibold">{asset.name}</h3>
          <p className="mt-0.5 text-xs text-fg-2">{asset.meta}</p>
        </div>
        <MiniButton ghost onClick={dismiss} aria-label="Close"><X size={14} /></MiniButton>
      </div>
      <div className="mt-2 flex flex-wrap gap-1">
        <Tag>{kind}</Tag>
        {asset.isGroup && <Tag>Group</Tag>}
        {asset.spaceKind && <Tag>{asset.spaceKind}</Tag>}
      </div>
      {asset.scenes.length > 0 && (
        <ul className="mt-3 space-y-0.5 text-xs text-fg-2">
          {asset.scenes.map((scene) => <li key={scene}>{scene}</li>)}
        </ul>
      )}
      <CopiedPrompt text={copied} label={`${asset.name} prompt`} />
      {!!asset.looks?.length && (
        <div className="mt-3 space-y-1.5">
          {asset.looks.map((look) => (
            <div key={look.key} className="rounded-md border border-line p-2 text-xs">
              <div className="font-medium">
                Look: {look.label} <span className="text-fg-3">({look.key}; scenes {look.scenes.join(", ") || "unspecified"})</span>
              </div>
              <p className="mt-1 leading-relaxed text-fg-2">{look.prompt}</p>
            </div>
          ))}
        </div>
      )}
      <div className="mt-3 text-xs font-medium text-fg-3">Evidence</div>
      <p className="mt-1 text-xs leading-relaxed text-fg-2">{asset.evidence}</p>
    </div>
  );
}

function AssetCard({ kind, asset, styleContext }: { kind: AssetKind; asset: AnyAsset | undefined; styleContext: string | null }) {
  if (!asset) return <Missing>Not in this run.</Missing>;
  const found = asset;
  const copied = withAssetContext(found.realPrompt, assetPreset(kind, found), styleContext);

  function openDetail() {
    Dialog.show({
      className: "w-[calc(100vw-2rem)] max-w-[720px]",
      content: ({ dismiss }) => <AssetDetail kind={kind} asset={found} copied={copied} dismiss={dismiss} />,
    });
  }

  return (
    <article className="flex min-w-0 flex-col rounded-lg border border-line bg-panel p-3">
      <div className="truncate text-sm font-semibold" title={found.name}>{found.name}</div>
      <div className="mt-0.5 line-clamp-2 text-xs text-fg-2">{found.meta}</div>
      <div className="mt-2 flex flex-wrap gap-1">
        {found.isGroup && <Tag>Group</Tag>}
        {found.spaceKind && <Tag>{found.spaceKind}</Tag>}
        {found.scenes.length > 0 && <Tag>{found.scenes.length} {found.scenes.length === 1 ? "scene" : "scenes"}</Tag>}
        {!!found.looks?.length && <Tag>{found.looks.length} looks</Tag>}
      </div>
      <div className="mt-auto flex gap-1.5 pt-3">
        <MiniButton onClick={openDetail}><Eye size={13} /> View</MiniButton>
        <MiniButton onClick={() => copyText(copied, `${found.name} prompt`)}><Copy size={13} /> Copy</MiniButton>
      </div>
    </article>
  );
}

// Same layout as sceneCopyText: a section header per kind, then each asset under
// its own name with the prompt the Assets tab would copy for it.
function assetsCopyText(output: ExtractedAssetsOutput, styleContext: string | null) {
  return ASSET_SECTIONS.flatMap(({ kind, key, label }) => {
    const list = (output[key] ?? []) as AnyAsset[];
    if (!list.length) return [];
    const items = list.map((asset) =>
      [`----- ${asset.name} -----`, withAssetContext(asset.realPrompt, assetPreset(kind, asset), styleContext)].join("\n\n")
    );
    return [[`===== ${label} =====`, ...items].join("\n\n")];
  }).join("\n\n");
}

function LayoutViews({ run }: { run: PromptLabRun }) {
  const layouts = run.context.layouts ?? [];
  if (!layouts.length) return null;
  const hfov = horizontalFov(run.context.aspectRatio);
  const locations = (run.output as ExtractedAssetsOutput | null)?.locations ?? [];

  function stationCopy(location: string, station: LocationLayout["stations"][number], fixtures: LocationLayout["fixtures"]) {
    const asset = locations.find((l) => l.name === location);
    if (!asset) return null;
    if (station.key !== "reference") return null;
    return withAssetContext(asset.realPrompt, referencePlatePreset(station, fixtures, hfov), run.context.styleContext);
  }

  return (
    <section className="rounded-lg border border-line bg-panel p-3">
      <div className="mb-2 text-xs font-medium tracking-wider text-fg-3 uppercase">Station views · {hfov}° field of view</div>
      <div className="grid gap-3 md:grid-cols-2">
        {layouts.map((layout) => (
          <div key={layout.location} className="min-w-0">
            <div className="text-sm font-semibold">{layout.location}</div>
            {layout.stations.map((station) => (
              <div key={station.key} className="mt-2">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-medium text-accent">
                    {station.key} <span className="font-normal text-fg-3">· facing {Math.round(station.facing)}°{station.key === "reverse" && " · no image, close shots only"}</span>
                  </span>
                  {(() => {
                    const text = stationCopy(layout.location, station, layout.fixtures);
                    return (
                      text && (
                        <MiniButton
                          className="ml-auto"
                          title="The location's first image, framed from this station"
                          onClick={() => copyText(text, `${layout.location} · ${station.key} image prompt`)}
                        >
                          <Copy size={13} /> Copy reference prompt
                        </MiniButton>
                      )
                    );
                  })()}
                </div>
                <ul className="mt-0.5 space-y-0.5 text-xs text-fg-2">
                  {stationView(station, layout.fixtures, hfov).map((v) => (
                    <li key={v.name} className={v.side === "not visible" ? "text-fg-3 line-through" : undefined}>
                      {v.name} — {v.side}
                      {v.side !== "not visible" && ` · ${v.distance} m`}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        ))}
      </div>
    </section>
  );
}

function BuildLayoutsButton({ run }: { run: PromptLabRun }) {
  const { trigger, loading } = useWrite((api) => api("labs/prompt/runs/:id/layout").POST());
  const built = Boolean(run.context.layouts?.length);
  return (
    <MiniLoadingButton
      loading={loading}
      loadingText="Mapping…"
      disabled={!run.output}
      title="Maps each location to a metric top-down layout; storyboard runs chained to these assets get computed station views"
      onClick={async () => {
        const result = await trigger({ params: { id: run.id } });
        if (result.error) toast.error(result.error.error);
        else toast.success("Layout maps built");
      }}
    >
      <MapIcon size={13} /> {built ? "Rebuild layout maps" : "Build layout maps"}
    </MiniLoadingButton>
  );
}

function AssetsOutput({ runs, grid }: { runs: PromptLabRun[]; grid: string }) {
  const outputs = runs.map((r) => r.output as ExtractedAssetsOutput | null);
  const comparing = runs.length > 1;
  const hasLayouts = runs.some((r) => r.context.layouts?.length);
  const [view, setView] = useState<"assets" | "layouts">("assets");
  const showing = hasLayouts ? view : "assets";
  return (
    <>
      {hasLayouts && (
        <div className="flex justify-center">
          <div className="inline-flex gap-0.5 rounded-lg border border-line-2 bg-sunken p-0.5" role="tablist">
            {(
              [
                { key: "assets", label: "Assets" },
                { key: "layouts", label: "Station views" },
              ] as const
            ).map((t) => (
              <Button
                key={t.key}
                variant="ghost"
                role="tab"
                aria-selected={showing === t.key}
                className={`!h-7 !rounded-md !px-3 !text-xs !font-medium ${showing === t.key ? "!bg-accent !text-on-accent shadow-sm" : "!text-fg-2 hover:!bg-hover hover:!text-fg"}`}
                onClick={() => setView(t.key)}
              >
                {t.label}
              </Button>
            ))}
          </div>
        </div>
      )}
      {showing === "layouts" && (
        <div className={grid}>
          {runs.map((r) => <LayoutViews key={r.id} run={r} />)}
        </div>
      )}
      {showing === "assets" && ASSET_SECTIONS.map(({ kind, key, label }) => {
        const lists = outputs.map((o) => (o?.[key] ?? []) as AnyAsset[]);
        const names = [...new Set(lists.flatMap((list) => list.map((a) => a.name)))];
        if (!names.length) return null;
        return (
          <section key={kind}>
            <div className="mb-2 text-xs font-medium tracking-wider text-fg-3 uppercase">
              {label} <span className="normal-case">({lists.map((l) => l.length).join(" vs ")})</span>
            </div>
            {comparing ? (
              <div className="space-y-2">
                {names.map((name) => (
                  <div key={name} className={grid}>
                    {runs.map((r, j) => (
                      <AssetCard key={r.id} kind={kind} asset={lists[j].find((a) => a.name === name)} styleContext={r.context.styleContext} />
                    ))}
                  </div>
                ))}
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {lists[0].map((asset) => (
                  <AssetCard key={asset.name} kind={kind} asset={asset} styleContext={runs[0].context.styleContext} />
                ))}
              </div>
            )}
          </section>
        );
      })}
    </>
  );
}

function RunMeta({
  run,
  motionEdits,
  title,
  compare,
  onDeleted,
  scenesCollapsed,
  onToggleScenes,
  onLoadPrompts,
}: {
  title: string;
  compare?: { options: { id: string; title: string }[]; current: string | null; onChange: (id: string | null) => void };
  onDeleted: () => void;
  run: PromptLabRun;
  motionEdits: PromptLabMotionOverrides;
  scenesCollapsed?: boolean;
  onToggleScenes?: () => void;
  onLoadPrompts: (run: PromptLabRun) => void;
}) {
  const [show, setShow] = useState<"raw" | "analysis" | null>(null);
  const assets = run.pass === "extract_assets" ? (run.output as ExtractedAssetsOutput | null) : null;
  const analysis = assets?.storyAnalysis;
  const scenes = run.pass !== "extract_assets" ? (run.output as GeneratedStoryboard | null)?.scenes ?? [] : [];
  const motionStyleKey = resolveMotionStyle(run.context.motionStyleId).id;
  const toggle = (value: "raw" | "analysis") => setShow(show === value ? null : value);
  const { trigger: remove } = useWrite((api) => api("labs/prompt/runs/:id").DELETE());
  const { trigger: patch } = useWrite((api) => api("labs/prompt/runs/:id").PATCH());

  function openRename() {
    Dialog.show({
      className: "w-[90vw] !max-w-md",
      content: ({ dismiss }) => (
        <RenameDialog
          heading="Rename output"
          current={run.label ?? ""}
          dismiss={dismiss}
          onSave={async (label) => {
            const result = await patch({ params: { id: run.id }, body: { label } });
            if (result.error) {
              toast.error(result.error.error);
              return false;
            }
            return true;
          }}
        />
      ),
    });
  }

  function handleDelete() {
    ConfirmDialog.show({
      title: `Delete the output of ${title}?`,
      content: "The version is kept; only this story's output for it is deleted.",
      confirmButtonLabel: "Delete",
      onConfirm: async ({ dismiss }) => {
        dismiss();
        const result = await remove({ params: { id: run.id } });
        if (result.error) toast.error(result.error.error);
        else onDeleted();
      },
    });
  }

  return (
    <div className="min-w-0">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-base font-semibold">{title}</h2>
        <span className="text-xs text-fg-3">{formatTime(run.createdAt)}</span>
        <div className="ml-auto flex items-center gap-1.5">
          {onToggleScenes && scenes.length > 1 && (
            <MiniButton onClick={onToggleScenes}>
              {scenesCollapsed ? <ChevronRight size={13} /> : <ChevronDown size={13} />} {scenesCollapsed ? "Expand all scenes" : "Collapse all scenes"}
            </MiniButton>
          )}
          {assets && <BuildLayoutsButton run={run} />}
          {scenes.length > 0 && (
            <MiniButton
              onClick={() =>
                copyText(
                  scenes
                    .map((scene) => sceneCopyText(scene, run.context.styleContext, run.context.motionStyleId, motionEdits[motionStyleKey] ?? {}))
                    .join("\n\n"),
                  `${title} scenes`
                )
              }
            >
              <Copy size={13} /> Copy all scenes
            </MiniButton>
          )}
          <Menu placement="bottom-end">
            <MenuTrigger>
              {({ toggleMenu }) => (
                <MiniButton ghost aria-label="More run actions" onClick={toggleMenu}>
                  <MoreHorizontal size={14} />
                </MiniButton>
              )}
            </MenuTrigger>
            {compare && compare.current && (
              <MenuItem onClick={() => compare.onChange(null)}>
                <span className="flex items-center gap-2"><Columns2 size={14} /> Stop comparing</span>
              </MenuItem>
            )}
            {compare?.options
              .filter((o) => o.id !== compare.current)
              .map((o) => (
                <MenuItem key={o.id} onClick={() => compare.onChange(o.id)}>
                  <span className="flex items-center gap-2"><Columns2 size={14} /> Compare with {o.title}</span>
                </MenuItem>
              ))}
            <MenuItem onClick={() => onLoadPrompts(run)}>
              <span className="flex items-center gap-2"><Upload size={14} /> Load prompts into editor</span>
            </MenuItem>
            {assets && (
              <MenuItem onClick={() => copyText(assetsCopyText(assets, run.context.styleContext), `${title} assets`)}>
                <span className="flex items-center gap-2"><Copy size={14} /> Copy all assets</span>
              </MenuItem>
            )}
            {analysis != null && (
              <MenuItem onClick={() => toggle("analysis")}>
                <span className="flex items-center gap-2"><Eye size={14} /> {show === "analysis" ? "Hide" : "Show"} story analysis</span>
              </MenuItem>
            )}
            <MenuItem onClick={() => toggle("raw")}>
              <span className="flex items-center gap-2"><Eye size={14} /> {show === "raw" ? "Hide" : "Show"} raw JSON</span>
            </MenuItem>
            <MenuItem onClick={openRename}>
              <span className="flex items-center gap-2"><Pencil size={14} /> Rename</span>
            </MenuItem>
            <MenuItem onClick={handleDelete}>
              <span className="flex items-center gap-2 text-danger"><Trash2 size={14} /> Delete output</span>
            </MenuItem>
          </Menu>
        </div>
      </div>
      {run.context.sceneRegen && <div className="mt-1 text-xs text-fg-2">Re-shot {sceneRegenLabel(run.context.sceneRegen)}</div>}
      <div className="mt-2 flex flex-wrap gap-1.5 text-fg-2 [&>*]:!text-[11px]">
        <Tag title="Model">{run.model}</Tag>
        <Tag title="Reasoning effort">effort {run.reasoningEffort ?? "none"}</Tag>
        <Tag title="Latency">{formatSeconds(run.latencyMs)}</Tag>
        <Tag title="Input tokens">in {formatTokens(run.usage?.promptTokens)}</Tag>
        <Tag title="Output tokens">out {formatTokens(run.usage?.completionTokens)}</Tag>
        {run.usage?.reasoningTokens ? <Tag title="Reasoning tokens">reasoning {formatTokens(run.usage.reasoningTokens)}</Tag> : null}
      </div>
      {run.error && <p className="mt-2 text-xs text-danger">{run.error}</p>}
      {show && (
        <pre className="mt-2 max-h-96 overflow-auto rounded-md bg-sunken p-2.5 font-mono text-[11px] whitespace-pre-wrap text-fg-code">
          {show === "raw" ? run.rawOutput ?? "No output" : JSON.stringify(analysis, null, 2)}
        </pre>
      )}
    </div>
  );
}

// Experiment only: edits live in this page's state and are never saved to code
// or to a run. They reach the Video prompt copy of shots with the same style.
function MotionPresetEditor({
  styleId,
  edits,
  onChange,
}: {
  styleId: string | null;
  edits: MotionOverrides;
  onChange: (next: MotionOverrides) => void;
}) {
  const style = resolveMotionStyle(styleId);
  const modes = MOTION_MODE_OPTIONS.filter((option) => style.allowedModes.includes(option.value));
  return (
    <div className="space-y-3 p-3">
      <div className="text-xs text-fg-3">{style.name} · appended to copied video prompts, not sent to the model</div>
      {modes.map((option) => {
        const edited = option.value in edits;
        return (
          <div key={option.value}>
            <div className="mb-1 flex items-center justify-between gap-2">
              <span className="text-xs font-semibold">
                {option.label}
                {edited && <span className="ml-1.5 font-normal text-warn">edited</span>}
              </span>
              {edited && (
                <MiniButton
                  onClick={() => {
                    const next = { ...edits };
                    delete next[option.value];
                    onChange(next);
                  }}
                >
                  <RotateCcw size={13} /> Reset
                </MiniButton>
              )}
            </div>
            <Textarea
              rows={4}
              value={edits[option.value] ?? style.text[option.value]}
              onChange={(event) => onChange({ ...edits, [option.value]: event.target.value })}
            />
          </div>
        );
      })}
    </div>
  );
}

function canonMotion(overrides: PromptLabMotionOverrides) {
  return Object.entries(overrides)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([styleId, modes]) => [styleId, Object.entries(modes ?? {}).sort(([a], [b]) => a.localeCompare(b))] as const)
    .filter(([, modes]) => modes.length > 0);
}

function sameMotion(a: PromptLabMotionOverrides, b: PromptLabMotionOverrides) {
  return JSON.stringify(canonMotion(a)) === JSON.stringify(canonMotion(b));
}

function RunOutput({
  runId,
  compareId,
  motionEdits,
  versions,
  compareOptions,
  onCompare,
  onLoadPrompts,
  onReshoot,
}: {
  versions: PromptLabVersion[];
  compareOptions: { id: string; title: string }[];
  onCompare: (id: string | null) => void;
  runId: string;
  compareId: string | null;
  motionEdits: PromptLabMotionOverrides;
  onLoadPrompts: (run: PromptLabRun) => void;
  onReshoot: (run: PromptLabRun, sceneIndex: number) => void;
}) {
  const { data: run } = useRead((api) => api("labs/prompt/runs/:id").GET({ params: { id: runId } }));
  const { data: other } = useRead((api) => api("labs/prompt/runs/:id").GET({ params: { id: compareId ?? "" } }), {
    enabled: Boolean(compareId),
  });
  const [collapsed, setCollapsed] = useState<Set<number>>(new Set());
  if (!run) return <p className="text-sm text-fg-3">Loading run…</p>;

  const runs = compareId && other ? [run, other] : [run];
  const grid = runs.length === 2 ? "grid gap-4 md:grid-cols-2" : "grid gap-4";
  const storyboard = run.pass !== "extract_assets";
  const sceneCount = storyboard ? Math.max(0, ...runs.map((r) => (r.output as GeneratedStoryboard | null)?.scenes.length ?? 0)) : 0;
  const allCollapsed = sceneCount > 0 && collapsed.size === sceneCount;

  return (
    <div className="space-y-5">
      <div className={grid}>
        {runs.map((r, j) => (
          <RunMeta
            key={r.id}
            run={r}
            title={versionTitle(r, versions)}
            compare={j === 0 ? { options: compareOptions, current: compareId, onChange: onCompare } : undefined}
            onDeleted={() => (j === 0 ? undefined : onCompare(null))}
            motionEdits={motionEdits}
            scenesCollapsed={allCollapsed}
            onToggleScenes={j === 0 ? () => setCollapsed(allCollapsed ? new Set() : new Set(Array.from({ length: sceneCount }, (_, i) => i))) : undefined}
            onLoadPrompts={onLoadPrompts}
          />
        ))}
      </div>
      {storyboard ? (
        <StoryboardOutput runs={runs} grid={grid} motionEdits={motionEdits} collapsed={collapsed} onCollapsedChange={setCollapsed} onReshoot={onReshoot} />
      ) : (
        <AssetsOutput runs={runs} grid={grid} />
      )}
    </div>
  );
}

function VersionBar({
  versions,
  version,
  skipped,
  dirty,
  onSelect,
  withOutput,
  leading,
  settings,
  children,
}: {
  withOutput: Set<string | null>;
  leading?: React.ReactNode;
  settings: React.ReactNode;
  children: React.ReactNode;
  versions: PromptLabVersion[];
  version: PromptLabVersion | null;
  skipped: string[];
  dirty: boolean;
  onSelect: (id: string | null) => void;
}) {
  const { trigger: update, loading: updating } = useWrite((api) => api("labs/prompt/versions/:id").PATCH());
  const { trigger: remove } = useWrite((api) => api("labs/prompt/versions/:id").DELETE());

  function select(value: string) {
    const id = value === "code" ? null : value;
    if (id === (version?.id ?? null)) return;
    if (!dirty) return onSelect(id);
    ConfirmDialog.show({
      title: "Discard unsaved block edits?",
      content: "Switching version reloads the prompt. Edits not saved to a version or a run are lost.",
      confirmButtonLabel: "Switch",
      onConfirm: ({ dismiss }) => {
        dismiss();
        onSelect(id);
      },
    });
  }

  function openRename() {
    if (!version) return;
    Dialog.show({
      className: "w-[90vw] !max-w-md",
      content: ({ dismiss }) => (
        <RenameDialog
          heading="Rename version"
          current={version.name}
          required
          dismiss={dismiss}
          onSave={async (name) => {
            const result = await update({ params: { id: version.id }, body: { name } });
            if (result.error) {
              toast.error(result.error.error);
              return false;
            }
            return true;
          }}
        />
      ),
    });
  }

  function handleDelete() {
    if (!version) return;
    ConfirmDialog.show({
      title: `Delete version "${version.name}"?`,
      content: "Deletes the version and its output in every story. Cannot be undone.",
      confirmButtonLabel: "Delete",
      onConfirm: async ({ dismiss }) => {
        dismiss();
        const result = await remove({ params: { id: version.id } });
        if (result.error) toast.error(result.error.error);
        else onSelect(null);
      },
    });
  }

  return (
    // Body's scroll container has py-5 / md:py-9, and sticky offsets start inside that
    // padding: the negative top pins the bar to the edge so content can't show above it.
    <section className="sticky -top-5 z-20 -mx-1 rounded-xl border border-line bg-panel-2 px-3 py-2.5 shadow-sm md:-top-9">
      <div className="flex flex-wrap items-center gap-2">
        {leading}
        <div className="min-w-56 flex-[2]" title="A version keeps only edited system-prompt blocks and motion text, and swaps them into whichever story is open">
          <Select value={version?.id ?? "code"} onChange={(value) => select(value as string)}>
            <SelectOption value="code" label={`Code default${withOutput.has(null) ? "" : " · no output"}`} />
            {versions.map((v) => (
              <SelectOption
                key={v.id}
                value={v.id}
                label={`${v.name} (${v.overrides.length} ${v.overrides.length === 1 ? "block" : "blocks"}${hasMotionOverrides(v.motionOverrides) ? " + motion" : ""})${withOutput.has(v.id) ? "" : " · no output"}`}
              />
            ))}
          </Select>
        </div>
        {version && (
          <Menu placement="bottom-end">
            <MenuTrigger>
              {({ toggleMenu }) => (
                <Button variant="ghost" className="!px-2" aria-label="Version options" disabled={updating} onClick={toggleMenu}>
                  <MoreHorizontal size={15} />
                </Button>
              )}
            </MenuTrigger>
            <MenuItem onClick={openRename}>
              <span className="flex items-center gap-2"><Pencil size={14} /> Rename version</span>
            </MenuItem>
            <MenuItem onClick={handleDelete}>
              <span className="flex items-center gap-2 text-danger"><Trash2 size={14} /> Delete version</span>
            </MenuItem>
          </Menu>
        )}
        {settings}
        {dirty && <Tag className="!border-warn !text-warn">Unsaved</Tag>}
        <div className="ml-auto flex shrink-0 items-center gap-2">{children}</div>
      </div>
      {skipped.length > 0 && (
        <p className="mt-1.5 text-xs text-warn">Not in this story&apos;s prompt, so not applied: {skipped.join(", ")}</p>
      )}
    </section>
  );
}

function ReshootDialog({
  source,
  sceneIndex,
  model,
  effort,
  dismiss,
  onRun,
}: {
  source: PromptLabRun;
  sceneIndex: number;
  model: PromptLabModel;
  effort: PromptLabEffort;
  dismiss: () => void;
  onRun: (coverageMode: CoverageMode, sceneScope: string) => Promise<boolean>;
}) {
  const output = source.output as GeneratedStoryboard;
  const [coverageMode, setCoverageMode] = useState<CoverageMode>(DEFAULT_COVERAGE_MODE);
  const defaultScope = sceneScopePrompt(labSceneTarget(output, sceneIndex, coverageMode));
  const [editedScope, setEditedScope] = useState<string | null>(null);
  const scope = editedScope ?? defaultScope;
  const [running, setRunning] = useState(false);

  async function handleRun() {
    setRunning(true);
    const ok = await onRun(coverageMode, scope);
    setRunning(false);
    if (ok) dismiss();
  }

  return (
    <div className="max-h-[85vh] overflow-auto">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <h3 className="text-base font-semibold">Re-shoot scene {sceneIndex}: {output.scenes[sceneIndex - 1]?.title}</h3>
          <p className="mt-1 text-xs leading-relaxed text-fg-3">
            Sends the system prompt and user message in the editor, plus the scope block below. Its neighbouring states, site map and
            lighting come from this run. Only scene {sceneIndex} of this run is replaced; if the re-shoot fails, the run is left as it
            was.
          </p>
        </div>
        <MiniButton ghost onClick={dismiss} aria-label="Close"><X size={14} /></MiniButton>
      </div>
      <div className="mt-3 flex flex-wrap items-end gap-3">
        <div className="min-w-48">
          <span className="text-xs text-fg-3">Coverage</span>
          <Select value={coverageMode} onChange={(value) => setCoverageMode(value as CoverageMode)} wrapperClassName="mt-1.5">
            {COVERAGE_MODES.map((m) => <SelectOption key={m} value={m} label={COVERAGE_MODE_LABELS[m]} />)}
          </Select>
        </div>
      </div>
      <div className="mt-3 mb-1 flex items-center gap-2">
        <span className="text-xs font-medium">Single scene scope</span>
        {editedScope !== null && <Tag className="!border-warn !text-warn">Edited</Tag>}
        <div className="ml-auto flex gap-1.5">
          <MiniButton onClick={() => copyText(scope, "Scene scope")}><Copy size={13} /> Copy</MiniButton>
          <MiniButton onClick={() => setEditedScope(null)} disabled={editedScope === null}><RotateCcw size={13} /> Reset</MiniButton>
        </div>
      </div>
      <Textarea
        value={scope}
        onChange={(event) => setEditedScope(event.target.value)}
        rows={14}
        className="font-mono text-xs leading-relaxed"
      />
      <div className="mt-4 flex items-center justify-end gap-2">
        <span className="mr-auto text-xs text-fg-3">{model} · effort {effort}</span>
        <Button onClick={dismiss}>Cancel</Button>
        <LoadingButton variant="primary" loading={running} loadingText="Re-shooting…" onClick={handleRun}>
          <RefreshCw size={15} /> Re-shoot
        </LoadingButton>
      </div>
    </div>
  );
}

function Workbench({
  chapterId,
  preview,
  versions,
  version,
  onSelectVersion,
  assetSource,
  settings,
  onSettings,
  settingsSlot,
}: {
  assetSource?: React.ReactNode;
  settingsSlot: HTMLElement | null;
  settings: PromptLabSettings;
  onSettings: (next: PromptLabSettings) => void;
  chapterId: string;
  preview: PromptLabPreview;
  versions: PromptLabVersion[];
  version: PromptLabVersion | null;
  onSelectVersion: (id: string | null) => void;
}) {
  const applied = version ? applyOverrides(preview.systemParts, version.overrides) : { parts: preview.systemParts, skipped: [] };
  const [draft] = useState(() => readDraft(preview.pass, version?.id ?? null));
  const [systemParts, setSystemParts] = useState(() => (draft ? applyOverrides(preview.systemParts, draft.overrides).parts : applied.parts));
  const overrides = promptOverrides(systemParts, preview.systemParts);
  const [motionEdits, setMotionEdits] = useState<PromptLabMotionOverrides>(draft?.motionEdits ?? version?.motionOverrides ?? {});
  const motionStyleKey = resolveMotionStyle(preview.context.motionStyleId).id;
  const dirty =
    joinPromptParts(systemParts) !== joinPromptParts(applied.parts) ||
    !sameMotion(motionEdits, version?.motionOverrides ?? {}) ||
    !sameSettings(settings, version?.settings ?? {});
  const draftJson = dirty ? JSON.stringify({ overrides, motionEdits, settings } satisfies Draft) : null;
  const storageKey = draftKey(preview.pass, version?.id ?? null);
  useEffect(() => {
    writeStored(storageKey, draftJson);
  }, [storageKey, draftJson]);
  const [userParts, setUserParts] = useState(preview.userParts);
  // A settings change rebuilds the prompts; keep the blocks edited so far.
  const [base, setBase] = useState(preview);
  if (base !== preview) {
    setBase(preview);
    setSystemParts(applyOverrides(preview.systemParts, promptOverrides(systemParts, base.systemParts)).parts);
    setUserParts(applyOverrides(preview.userParts, promptOverrides(userParts, base.userParts)).parts);
  }
  const [model, setModelState] = useState<PromptLabModel>(() => {
    const saved = readStored("lab:model");
    return PROMPT_LAB_MODELS.find((m) => m === saved) ?? preview.model;
  });
  const [effort, setEffortState] = useState<PromptLabEffort>(() => {
    const saved = readStored("lab:effort");
    return PROMPT_LAB_EFFORTS.find((e) => e === saved) ?? "default";
  });
  function setModel(next: PromptLabModel) {
    writeStored("lab:model", next);
    setModelState(next);
  }
  function setEffort(next: PromptLabEffort) {
    writeStored("lab:effort", next);
    setEffortState(next);
  }
  const [compareId, setCompareId] = useQueryState("compare", parseAsString);

  const { data: allRuns } = useRead((api) => api("labs/prompt/chapters/:id/runs").GET({ params: { id: chapterId } }));
  const runs = allRuns && latestPerVersion(allRuns.filter((r) => r.pass === preview.pass));
  const current = runs?.find((r) => r.versionId === (version?.id ?? null)) ?? null;
  const newVersionName = nextVersionName(versions);
  const { trigger: run, loading: running } = useWrite((api) => api("labs/prompt/runs").POST());
  const { trigger: createVersion, loading: creatingVersion } = useWrite((api) => api("labs/prompt/passes/:pass/versions").POST());
  const { trigger: reshoot } = useWrite((api) => api("labs/prompt/runs/:id/scenes/:index").POST());

  // Edited prompt -> saved as the next version and run fresh; unchanged -> the
  // version's output for this story is regenerated in place.
  async function handleRun() {
    let versionId = version?.id ?? null;
    if (dirty) {
      const created = await createVersion({
        params: { pass: preview.pass },
        body: { name: newVersionName, overrides, motionOverrides: motionEdits, settings },
      });
      if (created.error || !created.data) {
        toast.error(created.error?.error ?? "Could not save the version");
        return;
      }
      versionId = created.data.id;
    }
    const result = await run({
      body: {
        chapterId,
        pass: preview.pass,
        assetRunId: preview.assetRunId,
        versionId,
        replaceRunId: dirty ? null : current?.id ?? null,
        model,
        reasoningEffort: effort,
        systemParts,
        userParts,
        settings,
      },
    });
    if (result.error) {
      toast.error(result.error.error);
      return;
    }
    if (result.data?.error) toast.error(`Run failed: ${result.data.error}`);
    else toast.success(dirty ? `Saved and ran ${newVersionName}` : "Regenerated");
    setCompareId(null);
    writeStored(storageKey, null);
    if (versionId !== (version?.id ?? null)) onSelectVersion(versionId);
  }

  function openReshoot(source: PromptLabRun, sceneIndex: number) {
    Dialog.show({
      className: "w-[calc(100vw-2rem)] max-w-[760px]",
      content: ({ dismiss }) => (
        <ReshootDialog
          source={source}
          sceneIndex={sceneIndex}
          model={model}
          effort={effort}
          dismiss={dismiss}
          onRun={async (coverageMode, sceneScope) => {
            const result = await reshoot({
              params: { id: source.id, index: String(sceneIndex) },
              body: {
                assetRunId: preview.assetRunId,
                versionId: version?.id ?? null,
                model,
                reasoningEffort: effort,
                systemParts,
                userParts,
                settings,
                coverageMode,
                sceneScope,
              },
            });
            if (result.error) {
              toast.error(result.error.error);
              return false;
            }
            toast.success(`Scene ${sceneIndex} re-shot`);
            setCompareId(null);
            return true;
          }}
        />
      ),
    });
  }

  function loadPrompts(from: PromptLabRun) {
    setSystemParts(from.systemParts.filter((p) => p.key !== "sceneScope"));
    setUserParts(from.userParts);
    toast.success("Prompts loaded into the editor");
  }

  return (
    <div className="space-y-4">
      {settingsSlot &&
        createPortal(<SettingsButton pass={preview.pass} context={preview.context} settings={settings} onChange={onSettings} />, settingsSlot)}
      <VersionBar
        versions={versions}
        version={version}
        skipped={applied.skipped.map((o) => o.label)}
        dirty={dirty}
        onSelect={onSelectVersion}
        leading={assetSource}
        withOutput={new Set((runs ?? []).map((r) => r.versionId))}
        settings={
          <>
            <div className="min-w-36 flex-1" title="Model">
              <Select value={model} onChange={(value) => setModel(value as PromptLabModel)}>
                {PROMPT_LAB_MODELS.map((m) => <SelectOption key={m} value={m} label={m} />)}
              </Select>
            </div>
            <div className="min-w-44 flex-1" title="Reasoning effort">
              <Select value={effort} onChange={(value) => setEffort(value as PromptLabEffort)}>
                {PROMPT_LAB_EFFORTS.map((e) => (
                  <SelectOption key={e} value={e} label={e === "default" ? `default (${preview.productionEffort ?? "none"})` : e} />
                ))}
              </Select>
            </div>
          </>
        }
      >
        <LoadingButton
          variant="primary"
          loading={running || creatingVersion}
          loadingText={dirty ? "Running…" : current ? "Regenerating…" : "Running…"}
          onClick={handleRun}
          disabled={running || creatingVersion}
          title={
            dirty
              ? `Saves the edited prompt and settings as ${newVersionName} and runs it. The story's assets, scenes and shots are never changed.`
              : current
                ? "Replaces this version's output for this story."
                : "Runs this version for this story. The story's assets, scenes and shots are never changed."
          }
        >
          {dirty ? <><Play size={15} /> Run as {newVersionName}</> : current ? <><RefreshCw size={15} /> Regenerate</> : <><Play size={15} /> Run</>}
        </LoadingButton>
      </VersionBar>
      <PromptPanel
        system={{ parts: systemParts, original: preview.systemParts, onChange: setSystemParts }}
        user={{ parts: userParts, original: preview.userParts, onChange: setUserParts }}
        motion={
          preview.pass === "storyboard"
            ? {
                styleId: preview.context.motionStyleId,
                edits: motionEdits[motionStyleKey] ?? {},
                onChange: (next) => setMotionEdits({ ...motionEdits, [motionStyleKey]: next }),
              }
            : undefined
        }
      />

      {current ? (
        <RunOutput
          runId={current.id}
          compareId={runs?.some((r) => r.id === compareId) ? compareId : null}
          compareOptions={(runs ?? []).filter((r) => r.id !== current.id).map((r) => ({ id: r.id, title: versionTitle(r, versions) }))}
          onCompare={setCompareId}
          motionEdits={motionEdits}
          versions={versions}
          onLoadPrompts={loadPrompts}
          onReshoot={openReshoot}
        />
      ) : (
        <Missing>No output for {version?.name ?? "Code default"} in this story yet. Run it to see one.</Missing>
      )}
    </div>
  );
}

function LayoutBadge() {
  return (
    <Tag className="shrink-0 !border-accent !px-1.5 !py-0 !text-[10px] !text-accent" title="Layout maps built: the storyboard gets STATION VIEWS">
      layout
    </Tag>
  );
}

type AssetOption = { versionId: string | null; title: string; run: { id: string; layoutCount: number } | null };

function AssetSourceBar({
  options,
  assetRunId,
  onChange,
}: {
  options: AssetOption[];
  assetRunId: string | null;
  onChange: (id: string) => void;
}) {
  return (
    <>
      <div className="min-w-56 flex-[2]" title="Known Assets sent to the storyboard pass: an Asset extraction version's output">
        <Select
          value={assetRunId ?? ""}
          onChange={(value) => onChange(value as string)}
          placeholder="Assets"
          menuClassName={PICKER_MENU}
          suffix={options.some((o) => o.run?.id === assetRunId && o.run.layoutCount > 0) ? <LayoutBadge /> : undefined}
        >
          {options.map((o) =>
            o.run ? (
              <SelectOption key={o.run.id} value={o.run.id} label={`Assets: ${o.title}`}>
                <span className="flex min-w-0 items-center gap-2">
                  <span className="truncate">Assets: {o.title}</span>
                  {o.run.layoutCount > 0 && <LayoutBadge />}
                </span>
              </SelectOption>
            ) : (
              <SelectOption key={`none:${o.versionId}`} value={`none:${o.versionId}`} label={`Assets: ${o.title} · no output`} disabled />
            )
          )}
        </Select>
      </div>
      <span className="mx-1 hidden h-6 w-px bg-line sm:block" />
    </>
  );
}

function ChapterWorkbench({
  chapterId,
  pass,
  assetRunId,
  onAssetRun,
  settingsSlot,
}: {
  chapterId: string;
  pass: PromptLabPass;
  assetRunId: string | null;
  onAssetRun: (id: string | null) => void;
  settingsSlot: HTMLElement | null;
}) {
  const storyboard = pass === "storyboard";
  const { data: allRuns } = useRead((api) => api("labs/prompt/chapters/:id/runs").GET({ params: { id: chapterId } }));
  const { data: assetVersions } = useRead((api) => api("labs/prompt/passes/:pass/versions").GET({ params: { pass: "extract_assets" } }));
  const assetRuns = latestPerVersion((allRuns ?? []).filter((r) => r.pass === "extract_assets"));
  const assetOptions: AssetOption[] = [null, ...(assetVersions ?? []).map((v) => v.id)].map((versionId) => {
    const run = assetRuns.find((r) => r.versionId === versionId);
    const name = assetVersions?.find((v) => v.id === versionId)?.name ?? "Code default";
    return { versionId, run: run && !run.error ? run : null, title: run ? versionTitle(run, assetVersions ?? []) : name };
  });
  const available = assetOptions.flatMap((o) => (o.run ? [o.run.id] : []));
  const optionsReady = Boolean(allRuns && assetVersions);
  // The storyboard step always reads an Asset extraction output; a remembered
  // run that is gone falls back to the first version that has one.
  const effectiveAssetRunId = !storyboard
    ? null
    : assetRunId && available.includes(assetRunId)
      ? assetRunId
      : optionsReady
        ? available[0] ?? null
        : null;

  useEffect(() => {
    if (storyboard && optionsReady && effectiveAssetRunId !== assetRunId) onAssetRun(effectiveAssetRunId);
  }, [storyboard, optionsReady, effectiveAssetRunId, assetRunId, onAssetRun]);

  const { data: versions } = useRead((api) => api("labs/prompt/passes/:pass/versions").GET({ params: { pass } }));
  const [versionId, setVersionId] = useRememberedQuery(`version_${pass}`, `lab:version:${pass}`);
  const version = versions?.find((v) => v.id === versionId) ?? null;
  const versionKey = `${pass}:${version?.id ?? ""}:${versions ? "ready" : ""}`;
  const initialSettings = () => readDraft(pass, version?.id ?? null)?.settings ?? version?.settings ?? {};
  const [settingsState, setSettingsState] = useState({ key: versionKey, settings: initialSettings() });
  if (settingsState.key !== versionKey) setSettingsState({ key: versionKey, settings: initialSettings() });
  const settings = settingsState.key === versionKey ? settingsState.settings : initialSettings();

  const direct = useRead(
    (api) => api("labs/prompt/chapters/:id/preview/:pass").GET({ params: { id: chapterId, pass }, query: settings }),
    { enabled: !storyboard && Boolean(versions) }
  );
  const fromAssets = useRead(
    (api) => api("labs/prompt/runs/:id/storyboard-preview").GET({ params: { id: effectiveAssetRunId ?? "" }, query: settings }),
    { enabled: storyboard && Boolean(effectiveAssetRunId) && Boolean(versions) }
  );
  const { data: fetched, error } = storyboard ? fromAssets : direct;
  // Keep the last prompts on screen while a settings change refetches, so the
  // editor (and its unsaved edits) is not torn down.
  const previewKey = `${chapterId}:${pass}:${effectiveAssetRunId ?? ""}:${versionKey}`;
  const [kept, setKept] = useState<{ key: string; preview: PromptLabPreview } | null>(null);
  if (fetched && (kept?.key !== previewKey || kept.preview !== fetched)) setKept({ key: previewKey, preview: fetched });
  const preview = fetched ?? (kept?.key === previewKey ? kept.preview : undefined);
  const assetSource = storyboard ? <AssetSourceBar options={assetOptions} assetRunId={effectiveAssetRunId} onChange={onAssetRun} /> : null;

  if (storyboard && optionsReady && !available.length) {
    return <Missing>No Asset extraction output for this story yet. Run a version in &quot;1. Assets&quot; first; the storyboard uses its output.</Missing>;
  }
  return (
    <div className="space-y-4">
      {error ? (
        <>
          {assetSource && <div className="flex flex-wrap items-center gap-2">{assetSource}</div>}
          <p className="text-sm text-danger">{error.error}</p>
        </>
      ) : !preview || !versions ? (
        <p className="text-sm text-fg-3">Building prompts…</p>
      ) : (
        <Workbench
          key={previewKey}
          chapterId={chapterId}
          preview={preview}
          versions={versions}
          version={version}
          onSelectVersion={setVersionId}
          assetSource={assetSource}
          settings={settings}
          onSettings={(next) => setSettingsState({ key: versionKey, settings: next })}
          settingsSlot={settingsSlot}
        />
      )}
    </div>
  );
}

export default function PromptLabPage() {
  const [storyId, setStoryId] = useRememberedQuery("story", "lab:story");
  const { data: story } = useRead((api) => api("stories/:id").GET({ params: { id: storyId ?? "" } }), {
    enabled: Boolean(storyId),
  });
  const chapterId = storyId ? story?.chapters.at(-1)?.id ?? null : null;
  const [rawPass, setPass] = useRememberedQuery("pass", "lab:pass");
  const pass: PromptLabPass = rawPass && PASS_VALUES.includes(rawPass) ? (rawPass as PromptLabPass) : "storyboard";
  const [assetRunId, setAssetRunId] = useRememberedQuery("assets", chapterId ? `lab:assets:${chapterId}` : null);
  const [, setCompareId] = useQueryState("compare", parseAsString);
  const [settingsSlot, setSettingsSlot] = useState<HTMLElement | null>(null);

  function clearRuns() {
    setCompareId(null);
  }

  return (
    <>
      <TopBar>
        <Crumb><Link href="/labs/prompt">Labs</Link> / <span className="text-fg">Prompt</span></Crumb>
        <span className="ml-auto rounded-full border border-isnew-border bg-isnew-bg px-2.5 py-1 text-[10px] font-medium tracking-wide text-isnew uppercase">
          Experimental
        </span>
      </TopBar>

      <Body>
        <Wrap wide>
          <div className="mb-3 flex">
            <Picker
              script={story?.chapters.at(-1)?.script ?? null}
              onSettingsSlot={setSettingsSlot}
              storyId={storyId}
              pass={pass}
              onStory={(id) => {
                setStoryId(id);
                clearRuns();
              }}
              onPass={(value) => {
                setPass(value);
                clearRuns();
              }}
            />
          </div>

          {chapterId ? (
            <ChapterWorkbench
              chapterId={chapterId}
              pass={pass}
              assetRunId={assetRunId}
              onAssetRun={(id) => {
                setAssetRunId(id);
                clearRuns();
              }}
              settingsSlot={settingsSlot}
            />
          ) : (
            <p className="text-sm text-fg-3">{storyId ? "This story has no script yet." : "Pick a story to load its prompts."}</p>
          )}
        </Wrap>
      </Body>
    </>
  );
}
