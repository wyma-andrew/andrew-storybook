import { getBlockingProject, updateBlockingProject } from "@/lib/api/blocking-project-routes";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return getBlockingProject(id, "visual_continuity_projects");
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return updateBlockingProject(request, id, "visual_continuity_projects");
}
