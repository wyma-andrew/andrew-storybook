import { getBlockingProject, updateBlockingProject, deleteBlockingProject } from "@/lib/api/blocking-project-routes";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return getBlockingProject(id, "blocking_projects");
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return updateBlockingProject(request, id, "blocking_projects");
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return deleteBlockingProject(id, "blocking_projects");
}
