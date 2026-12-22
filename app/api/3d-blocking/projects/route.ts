import { listBlockingProjects, createBlockingProject } from "@/lib/api/blocking-project-routes";

export async function GET() {
  return listBlockingProjects("blocking_projects");
}

export async function POST(request: Request) {
  return createBlockingProject(request, "blocking_projects");
}
