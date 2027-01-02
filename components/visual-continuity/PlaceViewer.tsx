"use client";

import { useEffect, useRef } from "react";
import { Dialog, toast } from "@geckoui/geckoui";
import { RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { lookAround } from "@/lib/production-3d/look-around.js";
import type { Space } from "@/lib/production-3d/model";

function PlaceViewer({ space, onClose }: { space: Space; onClose: () => void }) {
  const container = useRef<HTMLDivElement>(null);
  const viewer = useRef<ReturnType<typeof lookAround> | null>(null);
  useEffect(() => {
    if (!container.current) return;
    try {
      viewer.current = lookAround(container.current, space);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : String(error));
    }
    return () => {
      viewer.current?.dispose();
      viewer.current = null;
    };
  }, [space]);
  return <div className="space-y-3">
    <h2 className="text-lg font-semibold">{space.name}</h2>
    <div ref={container} className="h-[70vh] overflow-hidden rounded-md border border-line bg-sunken" />
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p className="text-xs text-fg-2">Drag to turn, scroll to zoom, right-drag to move. Nothing here changes the 3D.</p>
      <div className="flex gap-2">
        <Button variant="ghost" size="sm" onClick={() => viewer.current?.reset()}><RotateCcw size={14} /> Reset view</Button>
        <Button variant="secondary" size="sm" onClick={onClose}>Close</Button>
      </div>
    </div>
  </div>;
}

export function showPlaceViewer(space: Space) {
  Dialog.show({ className: "w-[95vw] !max-w-6xl", content: ({ dismiss }) => <PlaceViewer space={space} onClose={dismiss} /> });
}
