export type ContinuityReport = {
  summary: { video_duration_ms: number; continuity_segment_count: number; warning_count: number; longest_continuity_ms: number };
  warnings: { start_ms: number; end_ms: number; duration_ms: number; reason: string }[];
};
export type ContinuityState = {
  auto_analysis: boolean; warning_seconds: number;
  run: { id: string; warning_seconds: number; status: string; stage: string; progress: number | null; error: string | null; report: ContinuityReport | null } | null;
};
