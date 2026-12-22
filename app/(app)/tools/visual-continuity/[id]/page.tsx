import { redirect } from "next/navigation";

export default async function BlockingProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  redirect(`/labs/visual-continuity/${id}`);
}
