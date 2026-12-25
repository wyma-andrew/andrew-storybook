import { FlaskConical } from "lucide-react";
import { Body, TopBar } from "@/components/ui/Layout";
import { requireFeaturePage } from "@/lib/api/feature-page";
import { BlockingProjects } from "@/components/visual-continuity/BlockingProjects";

export default async function VisualContinuityLabPage() {
  await requireFeaturePage("buddha_story_studio");
  return <>
    <TopBar><div className="flex items-center gap-2 text-[19px] font-medium"><FlaskConical size={19} /> Visual Continuity Lab</div></TopBar>
    <Body><BlockingProjects lab /></Body>
  </>;
}
