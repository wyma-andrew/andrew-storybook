import { Images } from "lucide-react";
import { DhammaVideoEditor } from "@/components/dhamma-video/DhammaVideoEditor";
import { Body, TopBar, Wrap } from "@/components/ui/Layout";

export default function DhammaVideoPage() {
  return (
    <>
      <TopBar>
        <h1 className="flex items-center gap-2 text-[19px] font-medium">
          <Images size={19} aria-hidden="true" /> Dhamma Video
        </h1>
      </TopBar>
      <Body>
        <Wrap wide>
          <DhammaVideoEditor />
        </Wrap>
      </Body>
    </>
  );
}
