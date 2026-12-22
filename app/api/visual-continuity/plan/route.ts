import { planBlockingProject } from "@/lib/api/blocking-plan-route";

export const maxDuration = 300;

export async function POST(request: Request) {
  return planBlockingProject(request, "visual_continuity_projects");
}
