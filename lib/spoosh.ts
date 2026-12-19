"use client";

import { createClient, Spoosh } from "@spoosh/core";
import { create } from "@spoosh/react";
import { invalidationPlugin } from "@spoosh/plugin-invalidation";
import { cachePlugin } from "@spoosh/plugin-cache";
import { optimisticPlugin } from "@spoosh/plugin-optimistic";
import { pollingPlugin } from "@spoosh/plugin-polling";
import type { AdminUser, Story, StoryListItem, Chapter, ChapterAsset, ReferenceImage, ChapterImage, Scene, Shot, VoiceOverSegment, Me, MovieRecapLogoTemplate, MovieRecapProgress, MovieRecapProject, MovieRecapProjectPatch, MovieRecapRenderLog, MovieRecapEpisode, MovieRecapSocialPost, MovieRecapSpeechLanguage, ArchiveVideo } from "@/lib/api/types";
import type { CoverageMode } from "@/lib/constants/coverage-modes";
import type { CharacterLook } from "@/lib/character-looks";
import type { UserFeatures } from "@/lib/constants/features";
import type { StoryBundle } from "@/lib/story-transfer";
import type { MovieRecapSceneTimingPlan } from "@/lib/movie-recap-scene-plan";
import type { VoiceLabItem, VoiceLabProject } from "@/lib/voice-lab";
import type { PromptLabPreview, PromptLabRun, PromptLabRunBody, PromptLabRunSummary, PromptLabSceneRunBody, PromptLabSettings, PromptLabVersion, PromptLabVersionBody } from "@/lib/prompt-lab";
import type { TranslateProgress, TranslateProject, TranslateProjectListItem, TranslateProjectPatch } from "@/lib/translate";
import type { CutterListItem, CutterPatch, CutterProgress, CutterProject } from "@/lib/video-cutter";
import type { SplitterListItem, SplitterPatch, SplitterProgress, SplitterProject } from "@/lib/splitter";
import type { RecapSource, RecapSourcePatch } from "@/lib/recap-sources";
import type { TranscriptProgress, TranscriptProject, TranscriptProjectListItem } from "@/lib/transcript-project";
import type { DhammaPlanProvider, DhammaScene, DhammaWorkerStatus } from "@/lib/dhamma-video";

import type { BlockingBeat, CharacterAsset } from "@/lib/3d-blocking-planner";
import type { BlockingProject, BlockingProjectSummary, BlockingProjectState } from "@/lib/3d-blocking-project";

export type ApiSchema = {
  "3d-blocking/characters": { POST: { data: { characters: CharacterAsset[] }; body: { script: string; characters: CharacterAsset[] } } };
  "3d-blocking/projects": {
    GET: { data: BlockingProjectSummary[] };
    POST: { data: BlockingProject; body: { name: string } };
  };
  "3d-blocking/projects/:id": {
    GET: { data: BlockingProject };
    PATCH: { data: BlockingProject; body: { revision: number; state: BlockingProjectState } };
  };
  "3d-blocking/plan": {
    POST: { data: { beats: BlockingBeat[] }; body: { script: string; characters: CharacterAsset[] } };
  };
  "dhamma-video/plan": {
    POST: { data: { scenes: DhammaScene[]; provider: DhammaPlanProvider }; body: { transcript: string; durationS: number } };
  };
  "dhamma-video/worker": {
    GET: { data: { status: DhammaWorkerStatus } };
    POST: { data: { status: DhammaWorkerStatus } };
  };
  "dhamma-video/image": {
    POST: { data: { pngBase64: string }; body: { prompt: string; styleId: string } };
  };
  "recap-sources": {
    GET: { data: RecapSource[] };
    POST: { data: RecapSource; body: { url: string } };
  };
  "recap-sources/:id": {
    PATCH: { data: RecapSource; body: RecapSourcePatch };
    DELETE: { data: null };
  };
  "visual-continuity/:variant/:id": {
    GET: { data: import("./visual-continuity-types").ContinuityState; query: { episode: string; version: string } };
    POST: { data: { id: string }; body: Record<string, never>; query: { episode: string; version: string } };
    PATCH: { data: { ok: boolean }; body: { auto_analysis: boolean; warning_seconds: number }; query: { episode: string; version: string } };
  };
  "transcript-projects": {
    GET: { data: TranscriptProjectListItem[] };
    POST: { data: TranscriptProject; body: {
      fileName: string; contentType: string; sizeBytes: number; durationSeconds: number;
      width: number; height: number; lastModified: number;
    } };
  };
  "transcript-projects/:id": {
    GET: { data: TranscriptProject };
    DELETE: { data: null };
  };
  "transcript-projects/:id/progress": {
    GET: { data: TranscriptProgress };
  };
  "transcript-projects/:id/cover": {
    POST: { data: TranscriptProject; body: { sourceObjectKey: string; imageBase64: string } };
  };
  "transcript-projects/:id/source/multipart": {
    GET: { data: { parts: { partNumber: number; etag: string; size: number }[] } };
    POST: { data: TranscriptProject };
  };
  "transcript-projects/:id/source/multipart/part": {
    POST: { data: { uploadUrl: string }; body: { partNumber: number } };
  };
  "transcript-projects/:id/source/multipart/complete": {
    POST: { data: TranscriptProject; body: { parts: { partNumber: number; etag: string }[] } };
  };
  "transcript-projects/:id/transcribe": { POST: { data: TranscriptProject } };
  "splitter-projects": {
    GET: { data: SplitterListItem[] };
    POST: { data: SplitterProject; body: {
      fileName: string; contentType: string; sizeBytes: number; durationSeconds: number;
      width: number; height: number; lastModified: number;
    } };
  };
  "splitter-projects/:id": {
    GET: { data: SplitterProject };
    PATCH: { data: SplitterProject; body: SplitterPatch };
    DELETE: { data: null };
  };
  "splitter-projects/:id/progress": { GET: { data: SplitterProgress } };
  "splitter-projects/:id/source/multipart": {
    GET: { data: { parts: { partNumber: number; etag: string; size: number }[] } };
    POST: { data: SplitterProject };
  };
  "splitter-projects/:id/source/multipart/part": {
    POST: { data: { uploadUrl: string }; body: { partNumber: number } };
  };
  "splitter-projects/:id/source/multipart/complete": {
    POST: { data: SplitterProject; body: { parts: { partNumber: number; etag: string }[] } };
  };
  "splitter-projects/:id/plan": { POST: { data: SplitterProject } };
  "splitter-projects/:id/split": { POST: { data: SplitterProject } };
  "splitter-projects/:id/parts/:n/download": { GET: { data: { url: string } } };
  "cutter-projects": {
    GET: { data: CutterListItem[] };
    POST: { data: CutterProject; body: {
      fileName: string; contentType: string; sizeBytes: number; durationSeconds: number; lastModified: number;
    } };
  };
  "cutter-projects/:id": {
    GET: { data: CutterProject };
    PATCH: { data: CutterProject; body: CutterPatch };
    DELETE: { data: null };
  };
  "cutter-projects/:id/progress": { GET: { data: CutterProgress } };
  "cutter-projects/:id/source/multipart": {
    GET: { data: { parts: { partNumber: number; etag: string; size: number }[] } };
    POST: { data: CutterProject };
  };
  "cutter-projects/:id/source/multipart/part": {
    POST: { data: { uploadUrl: string }; body: { partNumber: number } };
  };
  "cutter-projects/:id/source/multipart/complete": {
    POST: { data: CutterProject; body: { parts: { partNumber: number; etag: string }[] } };
  };
  "cutter-projects/:id/cut": { POST: { data: CutterProject } };
  "cutter-projects/:id/output": { DELETE: { data: CutterProject } };
  "cutter-projects/:id/cancel": { POST: { data: null } };
  "cutter-projects/:id/download": { GET: { data: { url: string } } };
  "translate-projects": {
    GET: { data: TranslateProjectListItem[] };
    POST: { data: TranslateProject; body: {
      fileName: string; contentType: string; sizeBytes: number; durationSeconds: number;
      width: number; height: number; lastModified: number;
    } };
  };
  "translate-projects/:id": {
    GET: { data: TranslateProject };
    PATCH: { data: TranslateProject; body: TranslateProjectPatch };
    DELETE: { data: null };
  };
  "translate-projects/:id/progress": {
    GET: { data: TranslateProgress };
  };
  "translate-projects/:id/cover": {
    POST: { data: TranslateProject; body: { sourceObjectKey: string; imageBase64: string } };
  };
  "translate-projects/:id/source/multipart": {
    GET: { data: { parts: { partNumber: number; etag: string; size: number }[] } };
    POST: { data: TranslateProject };
  };
  "translate-projects/:id/source/multipart/part": {
    POST: { data: { uploadUrl: string }; body: { partNumber: number } };
  };
  "translate-projects/:id/source/multipart/complete": {
    POST: { data: TranslateProject; body: { parts: { partNumber: number; etag: string }[] } };
  };
  "translate-projects/:id/source/replacement": {
    GET: { data: { parts: { partNumber: number; etag: string; size: number }[] } };
    POST: { data: TranslateProject; body: {
      fileName: string; contentType: string; sizeBytes: number; durationSeconds: number;
      width: number; height: number; lastModified: number;
    } };
  };
  "translate-projects/:id/source/replacement/part": {
    POST: { data: { uploadUrl: string }; body: { partNumber: number } };
  };
  "translate-projects/:id/source/replacement/complete": {
    POST: { data: TranslateProject; body: { parts: { partNumber: number; etag: string }[] } };
  };
  "translate-projects/:id/render": {
    POST: { data: TranslateProject; body: { start?: number; end?: number } };
  };
  "translate-projects/:id/align": {
    POST: { data: TranslateProject };
  };
  "translate-projects/:id/generate": {
    POST: { data: TranslateProject };
  };
  "translate-projects/:id/render/download": {
    GET: { data: { url: string } };
  };
  "labs/voice/projects": {
    GET: { data: VoiceLabProject[] };
    POST: { data: VoiceLabProject; body: { name: string } };
  };
  "labs/voice/projects/:id": {
    GET: { data: VoiceLabProject };
    PATCH: { data: VoiceLabProject; body: { name?: string; voiceId?: string } };
    DELETE: { data: null };
  };
  "labs/voice/projects/:id/items": {
    GET: { data: VoiceLabItem[] };
    POST: { data: VoiceLabItem[]; body: { script: string } };
    PATCH: { data: null; body: { order: string[] } };
    DELETE: { data: null };
  };
  "labs/voice/items/:id": {
    PATCH: { data: VoiceLabItem; body: { text?: string; resetAudio?: boolean } };
    DELETE: { data: null };
  };
  "labs/prompt/chapters/:id/preview/:pass": {
    GET: { data: PromptLabPreview; query?: PromptLabSettings };
  };
  "labs/prompt/runs/:id/storyboard-preview": {
    GET: { data: PromptLabPreview; query?: PromptLabSettings };
  };
  "labs/prompt/chapters/:id/runs": {
    GET: { data: PromptLabRunSummary[] };
  };
  "labs/prompt/passes/:pass/versions": {
    GET: { data: PromptLabVersion[] };
    POST: { data: PromptLabVersion; body: Omit<PromptLabVersionBody, "pass" | "settings"> & { settings?: PromptLabSettings } };
  };
  "labs/prompt/versions/:id": {
    PATCH: { data: PromptLabVersion; body: Partial<Pick<PromptLabVersionBody, "name" | "overrides" | "motionOverrides">> };
    DELETE: { data: null };
  };
  "labs/prompt/runs": {
    POST: { data: PromptLabRun; body: PromptLabRunBody };
  };
  "labs/prompt/runs/:id": {
    GET: { data: PromptLabRun };
    DELETE: { data: null };
    PATCH: { data: PromptLabRun; body: { label: string | null } };
  };
  "labs/prompt/runs/:id/layout": {
    POST: { data: PromptLabRun };
  };
  "labs/prompt/runs/:id/scenes/:index": {
    POST: { data: PromptLabRun; body: PromptLabSceneRunBody };
  };
  "labs/voice/generate": {
    POST: { data: VoiceLabItem[]; body: { projectId: string; voiceId: string; itemIds?: string[] } };
  };
  "voices/preview": {
    GET: { data: Record<string, string | null> };
    POST: {
      data: { url: string; cached: boolean };
      body: { voiceId: string };
    };
  };
  "movie-recaps": {
    GET: { data: MovieRecapProject[] };
    POST: {
      data: MovieRecapProject;
      body: {
        // Source pixel dimensions, read from the file in the browser. Optional:
        // a file whose metadata cannot be read still uploads.
        width?: number;
        height?: number;
        fileName: string;
        contentType: string;
        sizeBytes: number;
        durationSeconds: number;
        lastModified: number;
      };
    };
  };
  "movie-recaps/:id": {
    GET: { data: MovieRecapProject };
    PATCH: {
      data: MovieRecapProject;
      body: MovieRecapProjectPatch;
    };
    DELETE: { data: null };
  };
  "movie-recaps/:id/duplicate": {
    POST: { data: MovieRecapProject };
  };
  "movie-recaps/:id/progress": {
    GET: { data: MovieRecapProgress };
  };
  "movie-recaps/:id/source/multipart": {
    GET: { data: { parts: { partNumber: number; etag: string; size: number }[] } };
    POST: { data: MovieRecapProject };
    DELETE: { data: null };
  };
  "movie-recaps/:id/source/replace": {
    POST: {
      data: MovieRecapProject;
      body: {
        fileName: string;
        contentType: string;
        sizeBytes: number;
        durationSeconds: number;
        width?: number;
        height?: number;
        lastModified: number;
        // "same" keeps the narrative script for a better-quality copy of the
        // same video; anything else clears it.
        mode: "same" | "different";
      };
    };
  };
  "movie-recaps/:id/source/multipart/part": {
    POST: { data: { uploadUrl: string }; body: { partNumber: number } };
  };
  "movie-recaps/:id/source/multipart/complete": {
    POST: { data: MovieRecapProject; body: { parts: { partNumber: number; etag: string }[] } };
  };
  "movie-recaps/:id/cover": {
    POST: { data: MovieRecapProject; body: { sourceObjectKey: string; imageBase64: string } };
  };
  "movie-recaps/:id/logo/presign": {
    POST: {
      data: { fileName: string; objectKey: string; contentType: string; url: string; uploadUrl: string };
      body: { fileName: string; contentType: string; sizeBytes: number };
    };
  };
  "movie-recaps/:id/logo": {
    POST: {
      data: MovieRecapProject;
      body: { fileName: string; objectKey: string; url: string; contentType: string; sizeBytes: number };
    };
    DELETE: { data: MovieRecapProject };
  };
  "movie-recap-logo-templates": {
    GET: { data: MovieRecapLogoTemplate[] };
    POST: { data: MovieRecapLogoTemplate; body: { projectId?: string; name: string; logoWatermarkText?: string | null; fileName?: string; contentType?: string; imageBase64?: string } };
  };
  "movie-recap-logo-templates/:id": {
    POST: { data: MovieRecapProject; body: { projectId: string } };
    PATCH: { data: MovieRecapLogoTemplate; body: { projectId?: string; name?: string; logoWatermarkText?: string | null; replaceLogo?: boolean; fileName?: string; contentType?: string; imageBase64?: string } };
    DELETE: { data: null };
  };
  // The Transcript step's Auto mode: reads the source's dialogue and describes
  // its scenes into `transcriptText`. Synchronous like the render: the request
  // stays open for the whole run, and the browser polls the project row for its
  // stage meanwhile. storyOnly: redo the parked Burmese retelling instead.
  "movie-recaps/:id/transcript": {
    POST: { data: MovieRecapProject; body: { storyOnly?: boolean; dialogueOnly?: boolean; language?: MovieRecapSpeechLanguage } };
  };
  "movie-recaps/:id/transcript/cancel": {
    POST: { data: { cancelled: boolean } };
  };
  // Builds and MEASURES the script without cutting anything: reads the source,
  // divides the story across the film's own scenes, and speaks every beat so an
  // overrun is a number the user can act on. Synchronous like the render, with
  // the browser polling the project row for its stage.
  // `episodeId` on these script and render routes targets that episode's own
  // beats and output; the response then carries the episode too.
  "movie-recaps/:id/script": {
    POST: { data: MovieRecapProject & { episode?: MovieRecapEpisode | null }; body?: { revoice?: boolean; episodeId?: string } };
  };
  "movie-recaps/:id/script/clear": {
    POST: { data: MovieRecapProject & { episode?: MovieRecapEpisode | null }; body?: { episodeId?: string } };
  };
  "movie-recaps/:id/script/cancel": {
    POST: { data: MovieRecapProject };
  };
  // Rebuilds ONE edited beat: writes its text, replaces its audio and timing,
  // and rebuilds the combined narration master from cached neighbours. The
  // legacy `measure: false` path remains server-compatible but has no UI action.
  "movie-recaps/:id/script/beat": {
    POST: { data: MovieRecapProject & { episode?: MovieRecapEpisode; failed: number[] }; body: { index: number; text: string; measure?: boolean; episodeId?: string } };
  };
  "movie-recaps/:id/script/beat/preview": {
    POST: {
      data: { audioBase64: string; contentType: "audio/wav"; durationSeconds: number; cached: boolean };
      body: { index: number; episodeId?: string };
    };
  };
  // Writes SEVERAL edited beats back in one go — the paste half of the copyable
  // prompt. Never speaks them: changed beats are marked stale and must each be
  // rebuilt from the Narrative Script panel.
  "movie-recaps/:id/script/beats": {
    POST: {
      data: MovieRecapProject & { changed: number; episode?: MovieRecapEpisode };
      body: { edits: { index: number; text: string }[]; episodeId?: string };
    };
  };
  // Rebuilds several beats in one request: each is spoken, then the narration
  // master is patched once. `failed` lists beats the voice refused.
  "movie-recaps/:id/script/beats/rebuild": {
    POST: {
      data: MovieRecapProject & { episode?: MovieRecapEpisode; failed: number[] };
      body: { edits: { index: number; text: string }[]; episodeId?: string };
    };
  };
  "movie-recaps/:id/script/scene-plan": {
    POST: { data: { plan: MovieRecapSceneTimingPlan; measured: boolean }; body?: { episodeId?: string } };
  };
  "movie-recaps/:id/freeze-report": {
    GET: { data: { report: import("./movie-recap-freeze-report").AdvanceFreezeReport | null }; query: { episodeId?: string; version: string } };
  };
  "movie-recaps/:id/freeze-lab/analyze": {
    POST: { data: import("./freeze-frame-lab").FreezeLabAnalysis; body: import("./freeze-frame-lab").FreezeLabScope };
  };
  "movie-recaps/:id/freeze-lab/progress/:jobId": {
    GET: { data: { progress: import("./freeze-frame-lab").FreezeLabProgress | null } };
  };
  "movie-recaps/:id/freeze-lab": {
    POST: { data: import("./freeze-frame-lab").FreezeLabResult; body: import("./freeze-frame-lab").FreezeLabRequest };
  };
  "movie-recaps/:id/render": {
    // mock: skip the paid AI steps and render canned narration instead — for
    // iterating on overlay/subtitle design.
    // `renderLog` is how every shot actually came out. It rides on the response
    // instead of being stored: the browser keeps a per-project history of it in
    // localStorage. Null when the render failed — and when it was queued on
    // GitHub Actions (renderStatus comes back "running"; poll the row).
    POST: {
      data: MovieRecapProject & { renderLog: MovieRecapRenderLog | null; episode?: MovieRecapEpisode };
      body: { mock?: boolean; episodeId?: string };
    };
  };
  "movie-recaps/:id/episodes": {
    GET: { data: MovieRecapEpisode[] };
    POST: { data: MovieRecapEpisode; body: { name: string; startBeat: number; endBeat: number } };
  };
  "movie-recaps/:id/episodes/:episodeId": {
    PATCH: { data: MovieRecapEpisode; body: { name: string } };
    DELETE: { data: null };
  };
  "movie-recaps/:id/episodes/:episodeId/download": {
    GET: { data: { url: string } };
  };
  "movie-recaps/:id/episodes/:episodeId/facebook": {
    POST: { data: MovieRecapSocialPost; body: { description: string; publishAt: string } };
  };
  "movie-recaps/:id/episodes/:episodeId/social-posts": {
    GET: { data: MovieRecapSocialPost[] };
  };
  "movie-recaps/:id/render/download": {
    GET: { data: { url: string } };
  };
  "facebook/page": {
    GET: { data: { name: string; pictureUrl: string | null } };
  };
  "movie-recaps/:id/archive": {
    POST: { data: { count: number } };
  };
  "archive-videos": {
    GET: { data: ArchiveVideo[] };
  };
  "archive-videos/:id": {
    DELETE: { data: null };
  };
  "archive-videos/:id/download": {
    GET: { data: { url: string } };
  };
  "archive-videos/:id/retry": {
    POST: { data: null };
  };
  "movie-recaps/:id/facebook": {
    POST: { data: MovieRecapSocialPost; body: { description: string; publishAt: string } };
  };
  "movie-recaps/:id/social-posts": {
    GET: { data: MovieRecapSocialPost[] };
  };
  "movie-recap-social-posts/:id": {
    PATCH: { data: MovieRecapSocialPost; body: { description?: string; publishAt?: string } };
    DELETE: { data: MovieRecapSocialPost };
  };
  "movie-recaps/:id/render/cancel": {
    POST: { data: { cancelled: boolean } };
  };
  // The Transcript step's Auto mode: reads the source's dialogue and describes
  // its scenes into `transcriptText`. Synchronous like the render: the request
  // stays open for the whole run, and the browser polls the project row for its
  // stage meanwhile. storyOnly: redo the parked Burmese retelling instead.
  // Builds and MEASURES the script without cutting anything: reads the source,
  // divides the story across the film's own scenes, and speaks every beat so an
  // overrun is a number the user can act on. Synchronous like the render, with
  // the browser polling the project row for its stage.
  // `episodeId` on these script and render routes targets that episode's own
  // beats and output; the response then carries the episode too.
  // Rebuilds ONE edited beat: writes its text, replaces its audio and timing,
  // and rebuilds the combined narration master from cached neighbours. The
  // legacy `measure: false` path remains server-compatible but has no UI action.
  // Writes SEVERAL edited beats back in one go — the paste half of the copyable
  // prompt. Never speaks them: changed beats are marked stale and must each be
  // rebuilt from the Narrative Script panel.
  // Rebuilds several beats in one request: each is spoken, then the narration
  // master is patched once. `failed` lists beats the voice refused.
  // The Transcript step's Auto mode: reads the source's dialogue and describes
  // its scenes into `transcriptText`. Synchronous like the render: the request
  // stays open for the whole run, and the browser polls the project row for its
  // stage meanwhile. storyOnly: redo the parked Burmese retelling instead.
  // Builds and MEASURES the script without cutting anything: reads the source,
  // divides the story across the film's own scenes, and speaks every beat so an
  // overrun is a number the user can act on. Synchronous like the render, with
  // the browser polling the project row for its stage.
  // `episodeId` on these script and render routes targets that episode's own
  // beats and output; the response then carries the episode too.
  // Rebuilds ONE edited beat: writes its text, replaces its audio and timing,
  // and rebuilds the combined narration master from cached neighbours. The
  // legacy `measure: false` path remains server-compatible but has no UI action.
  // Writes SEVERAL edited beats back in one go — the paste half of the copyable
  // prompt. Never speaks them: changed beats are marked stale and must each be
  // rebuilt from the Narrative Script panel.
  // Rebuilds several beats in one request: each is spoken, then the narration
  // master is patched once. `failed` lists beats the voice refused.
  "auth/me": {
    GET: { data: Me };
  };
  "auth/sign-up": {
    POST: { data: { email: string; needsEmailConfirmation: boolean }; body: { email: string; password: string } };
  };
  "auth/sign-in": {
    POST: { data: { email: string }; body: { email: string; password: string } };
  };
  "auth/sign-out": {
    POST: { data: null };
  };
  "auth/password": {
    PATCH: { data: null; body: { password: string } };
  };
  "admin/users": {
    GET: { data: AdminUser[] };
    POST: { data: AdminUser; body: { email: string; password: string; isAdmin?: boolean; features?: Partial<UserFeatures> } };
  };
  "admin/users/:id": {
    PATCH: { data: AdminUser; body: { isAdmin?: boolean; features?: Partial<UserFeatures> } };
    DELETE: { data: null };
  };
  "stories": {
    GET: { data: StoryListItem[] };
    POST: { data: Story; body: { title: string; description?: string; visualStyleId?: string | null } };
  };
  "stories/:id": {
    GET: { data: Story & { chapters: Chapter[] } };
    PATCH: {
      data: Story;
      body: Partial<{
        title: string;
        description: string;
        visualStyleId: string | null;
        aspectRatio: string;
        region: Story["region"];
        motionStyleId: string;
        format: Story["format"];
      }>;
    };
    DELETE: { data: null };
  };
  // Portable story transfer between accounts: the export is read as JSON and
  // saved to a file by the browser; the import posts a parsed file back.
  "stories/:id/export": {
    GET: { data: StoryBundle };
  };
  "stories/import": {
    POST: { data: Story; body: { bundle: StoryBundle; title?: string } };
  };
  "stories/trash": {
    GET: { data: StoryListItem[] };
  };
  "stories/:id/restore": {
    POST: { data: Story };
  };
  "stories/:id/permanent": {
    DELETE: { data: null };
  };
  "stories/:id/chapters": {
    GET: { data: Chapter[] };
    POST: { data: Chapter; body: { title?: string } };
  };
  "chapters/:id": {
    GET: { data: Chapter };
    PATCH: {
      data: Chapter;
      body: Partial<{
        title: string;
        script: unknown;
        status: Chapter["status"];
        aspectRatio: string | null;
      }>;
    };
    DELETE: { data: null };
  };
  "chapters/:id/duplicate": {
    POST: { data: Chapter };
  };
  "chapters/:id/assets": {
    GET: { data: ChapterAsset[] };
  };
  "chapters/:id/analyze": {
    POST: { data: ChapterAsset[] };
  };
  "chapters/:id/sync": {
    POST: { data: ChapterAsset[] };
  };
  "chapter-assets/:id": {
    PATCH: { data: ChapterAsset; body: Partial<{ realPrompt: string; looks: CharacterLook[]; name: string; meta: string }> };
    DELETE: { data: null };
  };
  "chapter-assets/:id/regenerate": {
    POST: { data: ChapterAsset };
  };
  "chapter-assets/:id/images": {
    POST: { data: ReferenceImage; body: { angleLabel: string; imageUrl?: string | null; isCanonical?: boolean } };
  };
  "chapter-asset-images/:id": {
    PATCH: { data: ReferenceImage; body: Partial<{ angleLabel: string; imageUrl: string | null; isCanonical: boolean }> };
    DELETE: { data: null };
  };
  "shots/:id": {
    // null on a field clears the edit and restores the generated prompt
    PATCH: {
      data: Shot;
      body: Partial<{
        prompt: string | null;
        videoPrompt: string | null;
        soundPrompt: string | null;
        motionMode: Shot["motionMode"];
      }>;
    };
  };
  "chapters/:id/storyboard": {
    GET: { data: Scene[] };
  };
  // Uploaded renders for a chapter. POST records rows for objects the browser
  // has already PUT to R2 — the bytes never pass through this API, so there is
  // no body-size limit to work around.
  "chapters/:id/images": {
    GET: { data: ChapterImage[] };
    POST: {
      data: ChapterImage[];
      body: {
        images: { fileName: string; objectKey: string; url: string; contentType: string; sizeBytes: number }[];
        // At most one. Omitted from a gallery upload, which starts unused.
        chapterAssetId?: string | null;
        shotId?: string | null;
        // Which look of the linked character this render is the sheet for.
        lookKey?: string | null;
        // Which site-map camera station of the linked location this render is the plate for.
        stationKey?: string | null;
      };
    };
  };
  "chapters/:id/images/presign": {
    POST: {
      data: { fileName: string; objectKey: string; contentType: string; url: string; uploadUrl: string }[];
      body: { files: { fileName: string; contentType: string }[] };
    };
  };
  "chapter-images/:id": {
    // Renames the display name only; the R2 object key never changes.
    PATCH: { data: ChapterImage; body: { fileName: string } };
    DELETE: { data: null };
  };
  "chapters/:id/voice-overs": {
    GET: { data: VoiceOverSegment[] };
  };
  "voice-overs/:id": {
    PATCH: {
      data: VoiceOverSegment;
      body: Partial<{ text: string | null; startShotId: string; endShotId: string }>;
    };
  };
  "chapters/:id/storyboard/generate": {
    POST: { data: Scene[] };
  };
  // Re-shoots one scene and returns the chapter's full scene list, because
  // narration ranges are remapped chapter-wide by the same request.
  "scenes/:id/regenerate": {
    POST: { data: Scene[]; body: { coverageMode: CoverageMode } };
  };
};

// Caching + auto-invalidation are NOT built into @spoosh/core itself — they
// ship as separate plugin packages (@spoosh/plugin-cache,
// @spoosh/plugin-invalidation) and must be registered here, or mutations
// never refresh other components' reads of the same resource.
const spoosh = new Spoosh<ApiSchema, { error: string }>("/api").use([
  cachePlugin(),
  invalidationPlugin(),
  optimisticPlugin(),
  pollingPlugin(),
]);

export const { useRead, useWrite, usePages, useQueue, useSubscription } = create(spoosh);
export const apiClient = createClient<ApiSchema, { error: string }>("/api");
