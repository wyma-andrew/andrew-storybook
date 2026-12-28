"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Box } from "lucide-react";
import type { Production, Scene, Shot, Version } from "@/lib/production-3d/model";
import { semanticColorsForShot } from "@/lib/production-3d/semantic-colors";
import { requestThumbnail } from "@/lib/production-3d/thumbnail-client";

/** `plan` is what the picture shows, `key` also its colors. No `url` means that the shot cannot be drawn. */
type Drawn = { plan: string; key: string; url: string | null };

export function ShotThumbnail({ version, scene, shot, characters, props, semanticProduction, onReview }: { version?: Version; scene: Scene; shot: Shot; characters: Production["characters"]; props: Production["props"]; semanticProduction?: Production; onReview: (shotId: string, issues: string[] | null) => void }) {
  const container = useRef<HTMLSpanElement>(null);
  const visible = useRef(false);
  const request = useRef<ReturnType<typeof requestThumbnail> | null>(null);
  const kept = useRef<Drawn[]>([]);
  const [drawn, setDrawn] = useState<Drawn[]>([]);
  const plan = useMemo(() => JSON.stringify([version?.id, scene.actors, shot.staging, scene.lighting, shot.type, shot.focusId, shot.shoulderId, shot.requiredIds, shot.camera, shot.yaw, shot.height, shot.distance, shot.fov, shot.view, shot.cameraRules, scene.actors.map(actor => props.find(prop => prop.id === actor.held?.propId)?.handheld)]), [version, scene, shot, props]);
  const colors = useMemo(() => semanticProduction && version ? semanticColorsForShot(semanticProduction, version, scene) : undefined, [semanticProduction, version, scene]);
  const key = useMemo(() => JSON.stringify([plan, colors]), [plan, colors]);
  const ready = drawn.find(item => item.key === key);
  const url = (ready ?? drawn.find(item => item.plan === plan))?.url;
  const isReady = Boolean(ready);

  useEffect(() => {
    const observer = new IntersectionObserver((entries) => {
      visible.current = entries[entries.length - 1].isIntersecting;
      request.current?.setVisible(visible.current);
    });
    if (container.current) observer.observe(container.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => () => {
    for (const item of kept.current) if (item.url) URL.revokeObjectURL(item.url);
    kept.current = [];
  }, []);

  useEffect(() => {
    if (!version || isReady) return;
    const own = requestThumbnail(() => ({ space: version.space, scene, shot, characters, props, colors }), (thumbnail) => {
      // Original and Semantic of the same plan are both worth keeping, so switching back is instant.
      const other = kept.current.findLast(item => item.plan === plan);
      for (const item of kept.current) if (item !== other && item.url) URL.revokeObjectURL(item.url);
      kept.current = [...(other ? [other] : []), { plan, key, url: thumbnail && URL.createObjectURL(thumbnail.picture) }];
      setDrawn(kept.current);
      onReview(shot.id, thumbnail?.issues ?? null);
    }, visible.current);
    request.current = own;
    return () => own.cancel();
  }, [version, scene, shot, characters, props, colors, plan, key, isReady, onReview]);

  return <span ref={container} className="relative block aspect-video w-20 shrink-0 overflow-hidden rounded border border-line bg-sunken">
    <span className="absolute inset-0 grid place-items-center text-fg-3"><Box size={16} /></span>
    {/* eslint-disable-next-line @next/next/no-img-element -- drawn in the browser */}
    {url && <img src={url} alt="3D blocking preview" className="absolute inset-0 h-full w-full object-cover" />}
  </span>;
}
