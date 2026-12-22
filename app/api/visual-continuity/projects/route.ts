import { listBlockingProjects, createBlockingProject } from "@/lib/api/blocking-project-routes";

export async function GET() {
  return listBlockingProjects("visual_continuity_projects");
}

export async function POST(request: Request) {
  return createBlockingProject(request, "visual_continuity_projects");
}
