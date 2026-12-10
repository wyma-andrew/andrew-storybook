import { mapRecapV2Episode, mapRecapV2Project } from "./api/map";
import type { supabaseRoute } from "./supabase/route";

type Db = Awaited<ReturnType<typeof supabaseRoute>>;

export async function loadRecapV2Target(db: Db, projectId: string, episodeId: unknown) {
  const { data: row, error } = await db.from("recap_v2_projects").select("*").eq("id", projectId).single();
  if (error || !row) return { error: "Project not found." } as const;
  const project = mapRecapV2Project(row);
  if (episodeId == null || episodeId === "") return { project, episode: null } as const;
  if (typeof episodeId !== "string") return { error: "Episode not found." } as const;
  const { data: episodeRow } = await db.from("recap_v2_episodes").select("*")
    .eq("id", episodeId).eq("project_id", projectId).maybeSingle();
  if (!episodeRow) return { error: "Episode not found." } as const;
  return { project, episode: mapRecapV2Episode(episodeRow) } as const;
}

export async function recapV2TargetResponse(db: Db, projectId: string, episodeId: string | null) {
  const { data, error } = await db.from("recap_v2_projects").select("*").eq("id", projectId).single();
  if (error || !data) return { error: error?.message ?? "Project not found." } as const;
  const project = mapRecapV2Project(data);
  if (!episodeId) return { body: project } as const;
  const { data: episodeRow, error: episodeError } = await db.from("recap_v2_episodes").select("*").eq("id", episodeId).single();
  if (episodeError || !episodeRow) return { error: episodeError?.message ?? "Episode not found." } as const;
  return { body: { ...project, episode: mapRecapV2Episode(episodeRow) } } as const;
}
