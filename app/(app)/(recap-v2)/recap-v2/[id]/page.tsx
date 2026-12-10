import { RecapV2Wizard } from "@/components/recap-v2/RecapV2Wizard";

export default async function RecapV2ProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <RecapV2Wizard projectId={id} />;
}
