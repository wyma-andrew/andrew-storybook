"use client";

import React, { useCallback, useEffect, useRef, useState } from 'react';
import useEmblaCarousel from 'embla-carousel-react';
import { Button, Select, SelectOption, Switch, Textarea } from '@geckoui/geckoui';
import { Check, ChevronLeft, ChevronRight, Clapperboard, Copy, Download, FileText, Users } from 'lucide-react';
import { createPreview } from '../../experiments/visual-continuity/scene.js';
import { buildPlan, shotFrame } from '../../experiments/visual-continuity/planner.js';
import { flowPrompt, keyframeState } from '../../experiments/visual-continuity/prompt.js';
import { effectiveDirector, FRAME_STRATEGIES, VISUAL_TYPES, requiredFrames } from '../../experiments/visual-continuity/director.js';
import { characterReferencePrompt } from '../../experiments/visual-continuity/characters.js';
import { locationReferencePrompt } from '../../experiments/visual-continuity/location-prompt.js';
import { blockingReferenceFilename, characterReferenceFilename, ENVIRONMENT_MATERIAL_REFERENCE_FILENAME, effectiveEnvironmentReference, realisticStartFilename, referenceAttachments } from '../../experiments/visual-continuity/reference-filenames.js';

function settingsFor(shot, settings, camera = shot.defaultCamera) {
  const saved = settings?.[shot.id];
  return { frame: requiredFrames(effectiveDirector(shot, saved).frameStrategy)[0], camera, ...saved };
}

function renderFrame(preview, shot, settings) {
  const frame = shotFrame(shot, settings.frame);
  preview.apply(frame, settings.camera);
  const thumbnail = preview.thumbnail();
  const observation = preview.inspect(frame);
  return { frame: { ...frame, ...observation, cameraPreset: settings.camera, keyframe: keyframeState(frame, observation) }, thumbnail };
}

function analyzePlan(preview, plan, settings, selected = 0, preset = plan.shots[selected].defaultCamera) {
  const rendered = plan.shots.map((shot, index) => renderFrame(preview, shot, settingsFor(shot, settings, index === selected ? preset : shot.defaultCamera)));
  const frames = rendered.map((item) => item.frame);
  preview.apply(frames[selected], frames[selected].cameraPreset);
  return { plan, frames, thumbnails: rendered.map((item) => item.thumbnail), activeIndex: selected };
}

function downloadText(filename, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement('a');
  link.download = filename;
  link.href = url;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** @param {{generateAI?: (script: string, characters: import('../../lib/3d-blocking-planner').CharacterAsset[]) => Promise<import('../../lib/3d-blocking-planner').BlockingBeat[]>, extractAI?: (script: string, characters: import('../../lib/3d-blocking-planner').CharacterAsset[]) => Promise<import('../../lib/3d-blocking-planner').CharacterAsset[]>, initialState?: import('../../lib/3d-blocking-project').BlockingProjectState, saveProject?: (state: import('../../lib/3d-blocking-project').BlockingProjectState) => Promise<void>, projectName?: string}} props */
export function VisualContinuityPreview({ generateAI, extractAI, initialState, saveProject, projectName } = {}) {
  const viewport = useRef(null);
  const preview = useRef(null);
  const syncingCarousel = useRef(false);
  const defaultState = initialState ?? { script: "", extractedScript: null, characters: [], beats: [], provider: null, selected: 0, preset: 'front', shotSettings: {} };
  const initial = useRef(defaultState);
  const [draft, setDraft] = useState(defaultState);
  const { script, extractedScript, characters, provider, selected, shotSettings, environmentMaterialApproved = false } = draft;
  const [saved, setSaved] = useState(defaultState);
  const [result, setResult] = useState(null);
  const [section, setSection] = useState(defaultState.beats.length ? 'shots' : defaultState.characters.length && defaultState.extractedScript === defaultState.script.trim() ? 'assets' : 'script');
  const [expandedPrompt, setExpandedPrompt] = useState(null);
  const [showOverrides, setShowOverrides] = useState(false);
  const plan = result?.plan;
  const [error, setError] = useState('');
  const [planning, setPlanning] = useState(false);
  const [ready, setReady] = useState(false);
  const [copied, setCopied] = useState('');
  const [referenceModes, setReferenceModes] = useState({});
  const [saving, setSaving] = useState(false);
  const busy = planning || saving;
  const assetsReady = extractedScript === script.trim() && characters.length > 0;
  const dirty = JSON.stringify(draft) !== JSON.stringify(saved);
  const [thumbnailRail, carousel] = useEmblaCarousel({
    align: 'center',
    containScroll: 'keepSnaps',
    watchDrag: !busy,
    breakpoints: {
      '(min-width: 1024px)': { axis: 'y' },
      '(prefers-reduced-motion: reduce)': { duration: 0 }
    }
  });
  const selectedItem = plan?.shots[selected];
  const currentSettings = selectedItem ? { ...settingsFor(selectedItem, shotSettings, draft.preset), ...effectiveEnvironmentReference(shotSettings?.[selectedItem.id], environmentMaterialApproved) } : null;
  const framePhase = currentSettings?.frame;
  const preset = currentSettings?.camera;
  const candidate = result?.frames[selected];
  const shot = result?.activeIndex === selected && candidate?.id === selectedItem?.id && candidate?.keyframePhase === framePhase && candidate?.cameraPreset === preset ? candidate : null;
  const current = shot;
  const director = selectedItem ? effectiveDirector(selectedItem, currentSettings) : null;
  const optionsFor = (item) => ({
    characterReferenceAttached: referenceModes[item.characterId] !== false,
    ...effectiveEnvironmentReference(shotSettings?.[item.id], environmentMaterialApproved),
    startReferenceAttached: effectiveDirector(item, shotSettings?.[item.id]).frameStrategy === 'START_END' && Boolean(shotSettings?.[item.id]?.startReferenceAttached)
  });
  const attachmentsFor = (item) => referenceAttachments(item, characters, item.cameraPreset, optionsFor(item));
  const promptFor = (item) => flowPrompt(item, item, { ...optionsFor(item), characters, cameraPreset: item.cameraPreset });
  const currentPrompt = shot ? promptFor(shot) : '';
  const referenceAttached = referenceModes[shot?.characterId] !== false;

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      try {
        const instance = createPreview(viewport.current);
        preview.current = instance;
        const state = initial.current;
        if (state.beats.length) {
          const restored = analyzePlan(instance, buildPlan(state.script.trim(), state.beats, state.provider, state.characters), state.shotSettings, state.selected, state.preset);
          setResult(restored);
        }
        setReady(true);
      } catch (error) {
        setError(error.message);
      }
    });
    return () => {
      cancelAnimationFrame(frame);
      preview.current?.dispose();
      preview.current = null;
    };
  }, []);

  useEffect(() => {
    if (!selectedItem || !preview.current || shot) return;
    const request = requestAnimationFrame(() => {
      try {
        const rendered = renderFrame(preview.current, selectedItem, { frame: framePhase, camera: preset });
        setResult((previous) => {
          if (!previous || previous.plan !== plan) return previous;
          return {
            ...previous,
            activeIndex: selected,
            frames: previous.frames.map((frame, index) => index === selected ? rendered.frame : frame),
            thumbnails: previous.thumbnails.map((thumbnail, index) => index === selected ? rendered.thumbnail : thumbnail)
          };
        });
      } catch (error) {
        setError(error.message);
      }
    });
    return () => cancelAnimationFrame(request);
  }, [plan, selectedItem, selected, framePhase, preset, shot]);

  const selectShot = useCallback((index) => {
    const item = plan?.shots[index];
    if (!item || busy) return;
    setDraft((previous) => {
      const settings = settingsFor(item, previous.shotSettings, result.frames[index].cameraPreset);
      return { ...previous, selected: index, preset: settings.camera, shotSettings: { ...previous.shotSettings, [item.id]: settings } };
    });
    setCopied('');
  }, [plan, busy, result]);

  function updateShotSettings(patch) {
    if (!selectedItem) return;
    setDraft((previous) => {
      const settings = { ...settingsFor(selectedItem, previous.shotSettings, previous.preset), ...patch };
      if ('frameStrategyOverride' in patch) settings.frame = requiredFrames(effectiveDirector(selectedItem, settings).frameStrategy)[0];
      return { ...previous, preset: settings.camera, shotSettings: { ...previous.shotSettings, [selectedItem.id]: settings } };
    });
    setCopied('');
  }

  useEffect(() => {
    if (!carousel) return;
    function onSelect(api) {
      if (syncingCarousel.current || api.scrollSnapList().length <= 1) return;
      const index = api.selectedScrollSnap();
      if (index !== selected) selectShot(index);
    }
    carousel.on('select', onSelect);
    return () => carousel.off('select', onSelect);
  }, [carousel, selected, selectShot]);

  useEffect(() => {
    if (!carousel) return;
    const sync = () => {
      if (carousel.scrollSnapList().length <= 1) return;
      syncingCarousel.current = true;
      try { carousel.scrollTo(selected); } finally { syncingCarousel.current = false; }
    };
    sync();
    carousel.on('reInit', sync);
    return () => carousel.off('reInit', sync);
  }, [carousel, selected, plan]);

  function updateScript(value) {
    setDraft((previous) => ({ ...previous, script: value, beats: [], provider: null, selected: 0, preset: 'front', shotSettings: {} }));
    setResult(null);
  }

  async function persist(state) {
    if (!saveProject) return;
    setSaving(true);
    try {
      await saveProject(state);
      setSaved(state);
    } catch (error) {
      setError(error.message);
    } finally {
      setSaving(false);
    }
  }

  async function extract() {
    if (!extractAI || !script.trim() || busy) return;
    setPlanning(true);
    setError('');
    try {
      const nextCharacters = await extractAI(script.trim(), characters);
      const next = { ...draft, characters: nextCharacters, extractedScript: script.trim(), beats: [], provider: null, selected: 0, preset: 'front', shotSettings: {} };
      setDraft(next);
      setResult(null);
      setSection('assets');
      await persist(next);
    } catch (error) {
      setError(error.message);
    } finally {
      setPlanning(false);
    }
  }

  async function generate() {
    if (!generateAI || !preview.current || !assetsReady || busy) return;
    setPlanning(true);
    setError('');
    try {
      const nextBeats = await generateAI(script.trim(), characters);
      const nextProvider = 'codex';
      const next = analyzePlan(preview.current, buildPlan(script.trim(), nextBeats, nextProvider, characters));
      const first = next.plan.shots[0];
      const state = { ...draft, beats: nextBeats, provider: nextProvider, selected: 0, preset: first.defaultCamera, shotSettings: {} };
      setDraft(state);
      setResult(next);
      setSection('shots');
      await persist(state);
    } catch (error) {
      setError(error.message);
      if (shot) preview.current.apply(shot, shot.cameraPreset);
    } finally {
      setPlanning(false);
    }
  }

  function exportProduction(format) {
    if (!shot || !preview.current || !plan) return;
    try {
      const groups = plan.shots.map((item, index) => {
        const cached = result.frames[index];
        const settings = { ...settingsFor(item, shotSettings, cached.cameraPreset), ...effectiveEnvironmentReference(shotSettings?.[item.id], environmentMaterialApproved) };
        const strategy = effectiveDirector(item, settings);
        const frames = requiredFrames(strategy.frameStrategy).map((phase) => {
          const frame = cached.keyframePhase === phase && cached.cameraPreset === settings.camera
            ? cached : renderFrame(preview.current, item, { ...settings, frame: phase }).frame;
          const attachments = attachmentsFor(frame);
          return { ...frame, attachments, referenceFiles: Object.fromEntries(attachments.map((attachment) => [attachment.role, attachment.filename])), prompt: promptFor(frame) };
        });
        return { ...item, effectiveDirector: strategy, settings, productionFrames: frames };
      });
      if (format === 'json') {
        const shots = groups.map((group, index) => {
          const selectedFrame = result.frames[index];
          const attachments = attachmentsFor(selectedFrame);
          return { ...selectedFrame, effectiveDirector: group.effectiveDirector, settings: group.settings, attachments, referenceFiles: Object.fromEntries(attachments.map((attachment) => [attachment.role, attachment.filename])), prompt: promptFor(selectedFrame), productionFrames: group.productionFrames };
        });
        downloadText('shot-plan.json', JSON.stringify({ ...plan, shots }, null, 2), 'application/json');
      } else {
        downloadText('google-flow-prompts.txt', groups.flatMap((group) => group.productionFrames.map((frame) => frame.prompt)).join('\n\n' + '='.repeat(60) + '\n\n'), 'text/plain');
      }
    } catch (error) {
      setError(error.message);
    } finally {
      preview.current.apply(shot, shot.cameraPreset);
    }
  }

  async function copyPrompt(text, key) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
    } catch {
      setError('Clipboard unavailable. Select and copy the prompt manually.');
    }
  }

  const steps = [
    { id: 'script', label: 'Script', icon: FileText, complete: assetsReady },
    { id: 'assets', label: 'Assets', icon: Users, complete: assetsReady, count: characters.length },
    { id: 'shots', label: 'Shot plan', icon: Clapperboard, complete: Boolean(plan), count: plan?.shots.length }
  ];
  const strategyLabels = { START_ONLY: 'Start only', END_ONLY: 'End only', START_END: 'Start & end' };
  const typeLabels = { MICRO_MOTION: 'Micro motion', AI_VIDEO: 'AI video' };

  return (
    <main className="mx-auto max-w-[1500px] px-4 py-5 sm:px-6">
      <header className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">{projectName ?? 'Script-driven 3D Blocking'}</h1>
        {saveProject && <div className="flex items-center gap-2"><span role="status" className="text-xs text-fg-2">{saving ? 'Saving…' : dirty ? 'Unsaved changes' : 'Saved'}</span><Button variant="outlined" size="sm" disabled={busy || !dirty} onClick={() => persist(draft)}>Save Project</Button></div>}
      </header>
      <nav aria-label="Project workflow" className="mb-5 grid grid-cols-3 gap-1 rounded-lg border border-line bg-panel p-1">
        {steps.map(({ id, label, icon: Icon, complete, count }) => (
          <Button key={id} variant={section === id ? 'outlined' : 'ghost'} aria-current={section === id ? 'step' : undefined}
            disabled={busy} onClick={() => setSection(id)}
            className={`!h-auto !min-w-0 !justify-center !gap-2 !px-2 !py-3 ${section === id ? '!border-accent !text-fg' : '!text-fg-2'}`}>
            <Icon size={17} className="shrink-0" />
            <span className="truncate text-xs sm:text-sm">{label}{count ? ` (${count})` : ''}</span>
            {complete && <Check size={14} className="hidden shrink-0 text-accent sm:block" />}
          </Button>
        ))}
      </nav>
      {(!extractAI || !generateAI) && <p className="mb-4 rounded-lg border border-line bg-panel p-3 text-sm text-fg-2">Open Tools → 3D Visual Continuity in the signed-in app to extract characters and generate shot plans through Terminal CLI.</p>}
      {error && <p role="alert" className="mb-4 rounded-lg border border-line bg-panel p-3 text-sm">{error}</p>}
      {section === 'script' && <section className="mx-auto max-w-4xl rounded-lg border border-line bg-panel p-4 sm:p-5">
        <label htmlFor="narrative" className="mb-2 block text-sm font-semibold">Narrative script</label>
        <Textarea id="narrative" value={script} onChange={(event) => updateScript(event.target.value)} maxLength={4000} rows={12} disabled={busy} />
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs text-fg-2">{script.length} / 4000 characters{assetsReady ? ' · Characters ready' : ''}</span>
          <div className="flex flex-wrap items-center gap-2">
            <Button disabled={!extractAI || !script.trim() || busy} onClick={extract}>{planning ? 'Extracting…' : assetsReady ? 'Re-extract Characters' : 'Extract Characters'}</Button>
            {assetsReady && <Button variant="outlined" disabled={busy} onClick={() => setSection('assets')}>View Assets <ChevronRight size={16} /></Button>}
          </div>
        </div>
      </section>}
      {section === 'assets' && <section className="mx-auto max-w-4xl space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">Reference assets</h2>
            <p className="mt-1 text-sm text-fg-2">Generate and save your reference images in Google Flow.</p>
          </div>
          {!assetsReady && <Button variant="outlined" onClick={() => setSection('script')}>Go to Script</Button>}
        </div>
        {extractedScript && !assetsReady && <p className="text-sm text-fg-2">Script changed. Extract characters again before generating a shot plan.</p>}
        {!characters.length && <p className="rounded-lg border border-line bg-panel p-4 text-sm text-fg-2">Extract characters from the script to create their reference prompts.</p>}
        <div className="space-y-2">
          {[
            ...characters.map((character) => ({ id: character.id, name: character.name, kind: 'Character', filename: characterReferenceFilename(character, characters), prompt: characterReferencePrompt(character) })),
            ...(characters.length || environmentMaterialApproved ? [{ id: 'location', name: 'Forest path', kind: 'Environment Material Reference (optional)', filename: ENVIRONMENT_MATERIAL_REFERENCE_FILENAME, prompt: locationReferencePrompt() }] : [])
          ].map((asset) => (
            <article key={asset.id} className="rounded-lg border border-line bg-panel p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs text-fg-2">{asset.kind}</p>
                  <h3 className="font-medium">{asset.name}</h3>
                  <p className="mt-1 break-all font-mono text-xs text-fg-2">{asset.filename}</p>
                </div>
                <div className="flex flex-wrap items-center gap-1">
                  <Button size="sm" variant="ghost" onClick={() => copyPrompt(asset.filename, `${asset.id}-filename`)}>{copied === `${asset.id}-filename` ? 'Copied' : 'Copy Filename'}</Button>
                  <Button size="sm" variant="outlined" aria-expanded={expandedPrompt === asset.id} onClick={() => setExpandedPrompt(expandedPrompt === asset.id ? null : asset.id)}>{expandedPrompt === asset.id ? 'Hide Prompt' : 'View Prompt'}</Button>
                  <Button size="sm" onClick={() => copyPrompt(asset.prompt, asset.id)}><Copy size={14} />{copied === asset.id ? 'Copied' : 'Copy Prompt'}</Button>
                </div>
              </div>
              {asset.id === 'location' && <label className="mt-3 flex items-center justify-between gap-3 border-t border-line pt-3 text-sm">
                <span>Approved {ENVIRONMENT_MATERIAL_REFERENCE_FILENAME}</span>
                <Switch checked={environmentMaterialApproved} disabled={busy} onChange={(checked) => {
                  setDraft((previous) => ({ ...previous, environmentMaterialApproved: checked }));
                  setCopied('');
                }} />
              </label>}
              {expandedPrompt === asset.id && <Textarea className="mt-3" aria-label={`${asset.name} reference prompt`} readOnly rows={6} value={asset.prompt} />}
            </article>
          ))}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-panel p-4">
          <span className="text-sm text-fg-2">{assetsReady ? 'Characters ready for shot planning' : 'Extract characters before shot planning'}</span>
          <div className="flex flex-wrap gap-2">
            <Button disabled={!generateAI || !assetsReady || busy || !ready} onClick={generate}>{planning ? 'Generating…' : plan ? 'Regenerate Shot Plan' : 'Generate Shot Plan'}</Button>
          </div>
        </div>
      </section>}
      <div hidden={section !== 'shots'}>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">Shot plan</h2>
            <p className="text-xs text-fg-2">{provider === 'codex' ? 'Terminal CLI' : provider === 'mock' ? 'Previously saved plan' : 'No plan yet'}{plan ? ` · ${plan.shots.length} shots` : ''}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {plan && <><Button size="sm" variant="outlined" disabled={!shot || busy} onClick={() => exportProduction('text')}><Download size={14} /> Export All Prompts</Button>
              <Button size="sm" variant="outlined" disabled={!shot || busy} onClick={() => exportProduction('json')}>Export JSON</Button></>}
            <Button size="sm" disabled={!generateAI || !assetsReady || busy || !ready} onClick={generate}>{planning ? 'Generating…' : plan ? 'Regenerate Shot Plan' : 'Generate Shot Plan'}</Button>
          </div>
        </div>
        {!assetsReady && <div className="mb-3 flex items-center justify-between gap-2 rounded-lg border border-line bg-panel p-3 text-sm"><span>Extract characters before generating a shot plan.</span><Button size="sm" variant="outlined" onClick={() => setSection('script')}>Go to Script</Button></div>}
        <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.55fr)_minmax(19rem,1fr)]">
          <div className="min-w-0">
            <div className={`grid grid-cols-1 gap-3 ${plan ? 'lg:grid-cols-[9rem_minmax(0,1fr)]' : ''}`}>
              <aside className={`relative min-w-0 ${plan ? '' : 'hidden'}`} aria-label="Shot thumbnails">
                <div ref={thumbnailRail} className="h-32 overflow-hidden lg:absolute lg:inset-0 lg:h-auto">
                  <div className="flex h-full items-center gap-2 touch-pan-y lg:flex-col lg:items-stretch lg:touch-pan-x">
                    {plan?.shots.map((item, index) => (
                      <Button key={item.id} variant="outlined" aria-pressed={selected === index} title={item.description}
                        disabled={busy} onClick={() => selectShot(index)}
                        className={`!h-28 !w-36 shrink-0 !flex-col !justify-start !gap-1 !overflow-hidden !rounded-lg !p-1.5 lg:!w-full ${selected === index ? '!border-accent !bg-panel !text-fg ring-1 ring-inset ring-accent' : '!border-line !bg-panel !text-fg-2'}`}>
                        {/* eslint-disable-next-line @next/next/no-img-element -- local canvas snapshot shared with the standalone preview */}
                        <img src={result.thumbnails[index]} alt="" className="h-20 w-full rounded object-contain" />
                        <span className="w-full truncate text-left text-xs font-medium">Shot {item.id} · {strategyLabels[effectiveDirector(item, shotSettings?.[item.id]).frameStrategy]}</span>
                      </Button>
                    ))}
                  </div>
                </div>
              </aside>
              <section className="min-w-0 overflow-hidden rounded-lg border border-line bg-panel">
                <div className="relative">
                  <div ref={viewport} className={`aspect-video w-full overflow-hidden ${shot ? '' : 'invisible'}`} />
                  {!shot && <div className="absolute inset-0 grid place-items-center text-sm text-fg-2">{plan ? 'Updating shot preview…' : 'Generate a shot plan to preview'}</div>}
                  {shot && plan.shots.length > 1 && <>
                    <Button variant="outlined" aria-label="Previous shot" title="Previous shot" disabled={busy || selected === 0}
                      className="absolute left-3 top-1/2 !size-10 -translate-y-1/2 !rounded-full !border-line !bg-panel/90 !p-0 !text-fg" onClick={() => selectShot(selected - 1)}>
                      <ChevronLeft size={22} />
                    </Button>
                    <Button variant="outlined" aria-label="Next shot" title="Next shot" disabled={busy || selected === plan.shots.length - 1}
                      className="absolute right-3 top-1/2 !size-10 -translate-y-1/2 !rounded-full !border-line !bg-panel/90 !p-0 !text-fg" onClick={() => selectShot(selected + 1)}>
                      <ChevronRight size={22} />
                    </Button>
                  </>}
                </div>
                {selectedItem && <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-3 py-2">
                  <div className="flex items-center gap-1">
                    <span className="mr-1 text-xs text-fg-2">Frame</span>
                    {['start', 'end'].map((frame) => (
                      <Button key={frame} size="sm" variant={framePhase === frame ? 'filled' : 'outlined'} aria-pressed={framePhase === frame} title={requiredFrames(director.frameStrategy).includes(frame) ? "Required production frame" : "Optional preview frame"}
                        disabled={busy} onClick={() => updateShotSettings({ frame })} className="capitalize">{frame} {requiredFrames(director.frameStrategy).includes(frame) && <Check size={13} />}</Button>
                    ))}
                  </div>
                  <div className="flex flex-wrap items-center gap-1">
                    <span className="mr-1 text-xs text-fg-2">Camera</span>
                    {Object.keys(selectedItem.cameras).map((camera) => (
                      <Button key={camera} size="sm" variant={camera === preset ? 'filled' : 'outlined'} aria-pressed={camera === preset}
                        disabled={busy} onClick={() => updateShotSettings({ camera })} className="capitalize">{camera}</Button>
                    ))}
                  </div>
                </div>}
                <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                  <p className="text-sm text-fg-2">{selectedItem ? `Shot ${selectedItem.id} / ${plan.shots.length} · ${selectedItem.description}` : 'No shot plan'}</p>
                  <Button disabled={!shot || busy} onClick={() => { if (!shot || !preview.current) return; preview.current.apply(shot, shot.cameraPreset); preview.current.exportPNG(blockingReferenceFilename(shot, shot.cameraPreset)); }}><Download size={16} /> Export Reference PNG</Button>
                </div>
              </section>
            </div>
            {selectedItem && director && <section className="mt-3 rounded-lg border border-line bg-panel p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold">Director strategy</h3>
                  <p className="mt-1 text-sm font-medium" aria-label="Effective production strategy">{strategyLabels[director.frameStrategy]} · {typeLabels[director.visualType]}</p>
                </div>
                <Button size="sm" variant="outlined" aria-expanded={showOverrides} onClick={() => setShowOverrides(!showOverrides)}>{showOverrides ? 'Hide Settings' : 'Edit Strategy'}</Button>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-fg-2">{selectedItem.directorSource === 'legacy' ? 'Legacy default' : provider === 'mock' ? 'Previously saved recommendation' : 'AI recommendation'} · {strategyLabels[selectedItem.frameStrategy]} / {typeLabels[selectedItem.visualType]} — {selectedItem.directorReason}</p>
              {showOverrides && <div className="mt-3 grid gap-3 border-t border-line pt-3 sm:grid-cols-2">
                <div className="min-w-0">
                  <label className="mb-1 block text-xs text-fg-2">Frame strategy override</label>
                  <Select value={currentSettings.frameStrategyOverride ?? 'recommended'} disabled={busy} onChange={(value) => updateShotSettings({ frameStrategyOverride: value === 'recommended' ? undefined : value })}>
                    <SelectOption value="recommended" label="Use recommendation" />
                    {FRAME_STRATEGIES.map((strategy) => <SelectOption key={strategy} value={strategy} label={strategyLabels[strategy]} />)}
                  </Select>
                </div>
                <div className="min-w-0">
                  <label className="mb-1 block text-xs text-fg-2">Visual type override</label>
                  <Select value={director.frameStrategy === 'START_END' ? 'AI_VIDEO' : currentSettings.visualTypeOverride ?? 'recommended'} disabled={busy || director.frameStrategy === 'START_END'} onChange={(value) => updateShotSettings({ visualTypeOverride: value === 'recommended' ? undefined : value })}>
                    <SelectOption value="recommended" label="Use recommendation" />
                    {VISUAL_TYPES.map((type) => <SelectOption key={type} value={type} label={typeLabels[type]} />)}
                  </Select>
                </div>
              </div>}
            </section>}
          </div>
          {shot && current && <section className="min-w-0 rounded-lg border border-line bg-panel p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div><h2 className="font-semibold">Google Flow prompt</h2><p className="text-xs capitalize text-fg-2">Shot {shot.id} · {shot.keyframePhase} frame</p></div>
                <Button onClick={() => copyPrompt(currentPrompt, 'shot')}><Copy size={16} />{copied === 'shot' ? 'Copied' : 'Copy Prompt'}</Button>
              </div>
              <label className="mb-3 flex items-center justify-between gap-3 text-sm">
                <span>Character reference</span>
                <Switch checked={referenceAttached} onChange={(checked) => {
                  setReferenceModes((previous) => ({ ...previous, [shot.characterId]: checked }));
                  setCopied('');
                }} />
              </label>
              <label className="mb-3 flex items-center justify-between gap-3 text-sm">
                <span>Environment Material Reference</span>
                <Switch checked={currentSettings.environmentReferenceAttached} disabled={busy} onChange={(checked) => updateShotSettings({ environmentReferenceAttached: checked, environmentReferenceFilename: currentSettings.environmentReferenceFilename })} />
              </label>
              {director.frameStrategy === 'START_END' && <div className="mb-3 rounded-lg border border-line p-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-fg-2">
                  <span>Save approved realistic Start Frame as <span className="font-mono">{realisticStartFilename(shot)}</span></span>
                  <Button size="sm" variant="outlined" onClick={() => copyPrompt(realisticStartFilename(shot), 'start-filename')}>{copied === 'start-filename' ? 'Copied' : 'Copy Filename'}</Button>
                </div>
                {shot.keyframePhase === 'end' && <label className="mt-2 flex items-center justify-between gap-3 text-sm">
                  <span>Approved Start Frame reference</span>
                  <Switch checked={Boolean(currentSettings.startReferenceAttached)} disabled={busy} onChange={(checked) => updateShotSettings({ startReferenceAttached: checked })} />
                </label>}
              </div>}
              <div className="mb-3 rounded-lg border border-line p-3">
                <p className="mb-2 text-xs font-semibold">Attachment order in Google Flow</p>
                <ol className="space-y-1 text-xs text-fg-2">
                  {attachmentsFor(shot).map((attachment) => <li key={attachment.role}>{attachment.number}. {attachment.label} · <span className="break-all font-mono">{attachment.filename}</span></li>)}
                </ol>
              </div>
              <p className="mb-3 text-xs text-fg-2">{keyframeState(shot, current).phase} keyframe · {current.cameraRelativeFacing} · {current.cameraRelativeMovement} · character {current.framing.characterHeightPercent}% of frame height</p>
              <Textarea aria-label="Generated Google Flow prompt" readOnly rows={10} value={currentPrompt} />
              <p className="mt-3 text-xs text-fg-2">Save reference images using the suggested filenames and attach them in order.</p>
            </section>}
        </div>
      </div>
    </main>
  );
}
