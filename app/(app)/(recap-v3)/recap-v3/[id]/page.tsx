import { RecapV3Wizard } from "@/components/recap-v3/RecapV3Wizard";

export default async function RecapV3ProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <RecapV3Wizard projectId={id} />;
}
