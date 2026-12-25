import { requireFeaturePage } from "@/lib/api/feature-page";
import { BlockingPreview } from "@/components/visual-continuity/BlockingPreview";

export default async function BlockingProjectPage({ params }: { params: Promise<{ id: string }> }) {
  await requireFeaturePage("buddha_story_studio");
  const { id } = await params;
  return <div className="flex min-h-0 flex-1 flex-col"><BlockingPreview id={id} /></div>;
}
