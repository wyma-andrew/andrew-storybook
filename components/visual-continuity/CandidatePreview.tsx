"use client";

import { useEffect, useRef } from "react";
import { createPreview } from "@/experiments/visual-continuity/scene";
import type { LocationCandidate } from "@/lib/3d-blocking-project";

export function CandidatePreview({ candidate }: { candidate: LocationCandidate }) {
  const viewport = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!viewport.current) return;
    const instance = createPreview(viewport.current, { location: candidate.locationSpec.name, actors: [], objects: [], shot: { name: "Location candidate", camera: candidate.camera } }, candidate.locationSpec);
    instance.applyCamera(candidate.camera);
    return () => instance.dispose();
  }, [candidate]);
  return <div className="space-y-2">
    <div ref={viewport} className="aspect-video overflow-hidden" />
    <ul className="list-disc pl-5 text-sm text-fg-2">{candidate.assumptions.map((item, index) => <li key={index}>{item}</li>)}</ul>
  </div>;
}
