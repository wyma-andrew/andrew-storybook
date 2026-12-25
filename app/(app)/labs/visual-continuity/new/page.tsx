import { requireFeaturePage } from "@/lib/api/feature-page";
import { CreateBlockingProject } from "@/components/visual-continuity/CreateBlockingProject";

export default async function NewBlockingProjectPage() {
  await requireFeaturePage("buddha_story_studio");
  return <CreateBlockingProject lab />;
}
