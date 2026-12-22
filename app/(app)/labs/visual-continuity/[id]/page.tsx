import { ChevronLeft } from "lucide-react";
import { Body, TopBar } from "@/components/ui/Layout";
import { LinkButton } from "@/components/ui/Button";
import { requireFeaturePage } from "@/lib/api/feature-page";
import { BlockingPreview } from "../../../tools/visual-continuity/BlockingPreview";

export default async function VisualContinuityLabProjectPage({ params }: { params: Promise<{ id: string }> }) {
  await requireFeaturePage("movie_recap");
  const { id } = await params;
  return <>
    <TopBar><LinkButton variant="ghost" href="/labs/visual-continuity"><ChevronLeft size={16} /> Visual Continuity Lab</LinkButton></TopBar>
    <Body><BlockingPreview id={id} lab /></Body>
  </>;
}
