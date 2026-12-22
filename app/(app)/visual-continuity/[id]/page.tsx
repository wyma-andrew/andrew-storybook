import { ChevronLeft } from "lucide-react";
import { Body, TopBar } from "@/components/ui/Layout";
import { LinkButton } from "@/components/ui/Button";
import { requireFeaturePage } from "@/lib/api/feature-page";
import { BlockingPreview } from "@/components/visual-continuity/BlockingPreview";

export default async function BlockingProjectPage({ params }: { params: Promise<{ id: string }> }) {
  await requireFeaturePage("movie_recap");
  const { id } = await params;
  return <>
    <TopBar><LinkButton variant="ghost" href="/visual-continuity"><ChevronLeft size={16} /> Buddha Story Studio</LinkButton></TopBar>
    <Body><BlockingPreview id={id} /></Body>
  </>;
}
