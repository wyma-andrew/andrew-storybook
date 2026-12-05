"use client";

import { useEffect, useState } from "react";
import { Tooltip } from "@geckoui/geckoui";
import type { RecapV3ScenePlanGroup } from "@/lib/recap-v3-scene-plan";

function explain(timing: RecapV3ScenePlanGroup) {
  if (timing.freezeS > 0.01) return "အသံက ရုပ်ပုံထက် ရှည်လို့ ရုပ်ပုံ ခဏရပ်ပါမယ်။ စာတိုအောင် ပြင်ရင် လျော့ပါမယ်။";
  if (timing.trimS > 0.05) return "အသံက ရုပ်ပုံထက် တိုလို့ ရုပ်ပုံ နောက်ဆုံးပိုင်း ဖြတ်ပါမယ်။";
  return "ရုပ်ပုံနဲ့ အသံ ကိုက်ပါတယ်။";
}

export function BeatTimingBadge({ timing }: { timing: RecapV3ScenePlanGroup }) {
  // Remounted on scroll, as in components/ui/PromptHint.tsx: GeckoUI's tooltip
  // does not follow its trigger, so an open one would hang over the page.
  const [hovering, setHovering] = useState(false);
  const [instance, setInstance] = useState(0);
  useEffect(() => {
    if (!hovering) return;
    function close() {
      setInstance((n) => n + 1);
      setHovering(false);
    }
    window.addEventListener("scroll", close, { capture: true, passive: true });
    return () => window.removeEventListener("scroll", close, { capture: true });
  }, [hovering]);

  const hold = timing.freezeS > 0.01;
  const trim = !hold && timing.trimS > 0.05;
  return (
    <span className="contents" onMouseEnter={() => setHovering(true)} onMouseLeave={() => setHovering(false)}>
      <Tooltip
        key={instance}
        triggerAsChild
        placement="top"
        sideOffset={6}
        backgroundColor="var(--color-line)"
        className="max-w-72 rounded-lg border border-line-2 px-2.5 py-2 text-left"
        content={<span className="block text-[11.5px] leading-relaxed !text-fg">{explain(timing)}</span>}
      >
        <span
          className={`cursor-help rounded-full px-1.5 py-0.5 tabular-nums ${hold ? "bg-chip font-medium text-warn" : trim ? "bg-chip text-fg-2" : "text-fg-3"}`}
        >
          {timing.videoSpeed.toFixed(2)}x
          {hold && ` · hold ${timing.freezeS.toFixed(1)}s`}
          {trim && ` · trim ${timing.trimS.toFixed(1)}s`}
        </span>
      </Tooltip>
    </span>
  );
}
