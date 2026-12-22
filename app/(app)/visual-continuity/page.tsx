import { Box } from "lucide-react";
import { Body, TopBar } from "@/components/ui/Layout";
import { requireFeaturePage } from "@/lib/api/feature-page";
import { BlockingProjects } from "@/components/visual-continuity/BlockingProjects";

export default async function VisualContinuityPage() {
  await requireFeaturePage("movie_recap");

  return (
    <>
      <TopBar><div className="flex items-center gap-2 text-[19px] font-medium"><Box size={19} /> Buddha Story Studio</div></TopBar>
      <Body><BlockingProjects /></Body>
    </>
  );
}
