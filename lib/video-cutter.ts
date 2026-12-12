export type CutterProject = {
  id: string;
  name: string;
  sourceFileName: string;
  sourceUrl: string | null;
  sourceObjectKey: string;
  sourceContentType: string;
  sourceSizeBytes: number;
  sourceDurationSeconds: number;
  sourceLastModified: number;
  sourceUploadStatus: "pending" | "uploading" | "ready" | "failed";
  cutStart: number;
  cutEnd: number | null;
  textValue: string;
  textSize: number;
  textOpacity: number;
  textBox: boolean;
  textX: number;
  textY: number;
  outputUrl: string | null;
  outputSizeBytes: number | null;
  outputStart: number | null;
  outputEnd: number | null;
  jobStatus: "idle" | "running" | "done" | "failed";
  jobStage: string | null;
  jobProgress: number | null;
  jobError: string | null;
  createdAt: string;
  updatedAt: string;
};

export const CUTTER_TEXT_KEYS = ["textValue", "textSize", "textOpacity", "textBox", "textX", "textY"] as const;

export type CutterPatch = Partial<Pick<CutterProject, "name" | "cutStart" | "cutEnd" | (typeof CUTTER_TEXT_KEYS)[number]>>;

export type CutterListItem = Pick<CutterProject, "id" | "name" | "sourceFileName" | "sourceDurationSeconds" | "sourceUploadStatus" | "updatedAt"> & { hasOutput: boolean };

export const CUTTER_LIST_COLUMNS = "id,name,source_file_name,source_duration_seconds,source_upload_status,updated_at,output_url";

export type CutterProgress = Pick<CutterProject, "jobStatus" | "jobStage" | "jobProgress" | "updatedAt">;

export const CUTTER_PROGRESS_COLUMNS = "job_status,job_stage,job_progress,updated_at";

export const CUTTER_STALE_JOB_MS = 30 * 60 * 1000;

export function cutterJobRunning(row: { job_status: unknown; updated_at: unknown }) {
  return row.job_status === "running" && Date.now() - Date.parse(String(row.updated_at)) < CUTTER_STALE_JOB_MS;
}

export function mapCutterProgress(row: Record<string, unknown>): CutterProgress {
  return {
    jobStatus: row.job_status as CutterProject["jobStatus"],
    jobStage: (row.job_stage as string) ?? null,
    jobProgress: row.job_progress == null ? null : Number(row.job_progress),
    updatedAt: row.updated_at as string,
  };
}

export function mapCutterListItem(row: Record<string, unknown>): CutterListItem {
  return {
    id: row.id as string,
    name: row.name as string,
    sourceFileName: row.source_file_name as string,
    sourceDurationSeconds: Number(row.source_duration_seconds),
    sourceUploadStatus: row.source_upload_status as CutterProject["sourceUploadStatus"],
    updatedAt: row.updated_at as string,
    hasOutput: Boolean(row.output_url),
  };
}

export function mapCutterProject(row: Record<string, unknown>): CutterProject {
  return {
    id: row.id as string,
    name: row.name as string,
    sourceFileName: row.source_file_name as string,
    sourceUrl: (row.source_url as string) ?? null,
    sourceObjectKey: row.source_object_key as string,
    sourceContentType: row.source_content_type as string,
    sourceSizeBytes: Number(row.source_size_bytes),
    sourceDurationSeconds: Number(row.source_duration_seconds),
    sourceLastModified: Number(row.source_last_modified),
    sourceUploadStatus: row.source_upload_status as CutterProject["sourceUploadStatus"],
    cutStart: Number(row.cut_start),
    cutEnd: row.cut_end == null ? null : Number(row.cut_end),
    textValue: (row.text_value as string) ?? "",
    textSize: Number(row.text_size),
    textOpacity: Number(row.text_opacity),
    textBox: Boolean(row.text_box),
    textX: Number(row.text_x),
    textY: Number(row.text_y),
    outputUrl: (row.output_url as string) ?? null,
    outputSizeBytes: row.output_size_bytes == null ? null : Number(row.output_size_bytes),
    outputStart: row.output_start == null ? null : Number(row.output_start),
    outputEnd: row.output_end == null ? null : Number(row.output_end),
    jobStatus: row.job_status as CutterProject["jobStatus"],
    jobStage: (row.job_stage as string) ?? null,
    jobProgress: row.job_progress == null ? null : Number(row.job_progress),
    jobError: (row.job_error as string) ?? null,
    createdAt: row.created_at as string,
    updatedAt: row.updated_at as string,
  };
}
