"use client";

import Image from "next/image";
import { useState, type RefObject } from "react";
import { Input } from "@geckoui/geckoui";
import { Pause, Play } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { formatTranscriptStamp } from "@/lib/movie-recap-source-transcript";

export function DhammaPreview({ video, source, durationS, scenes, onPlay, onError }: {
  video: RefObject<HTMLVideoElement | null>;
  source: string;
  durationS: number;
  scenes: readonly { startS: number; imageUrl?: string }[];
  onPlay: () => void;
  onError: (error: string) => void;
}) {
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const scene = scenes.findLast((entry) => entry.startS <= time);

  async function togglePlayback() {
    const player = video.current;
    if (!player) return;
    if (!player.paused) player.pause();
    else await player.play().catch(() => onError("This browser could not play the source video."));
  }

  return (
    <section className="space-y-3">
      <h2 className="font-medium">Preview</h2>
      <video
        ref={video}
        src={source}
        hidden
        playsInline
        preload="metadata"
        onTimeUpdate={(event) => setTime(event.currentTarget.currentTime)}
        onPlay={() => { onPlay(); setPlaying(true); }}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
      />
      <div className="relative grid aspect-video place-items-center overflow-hidden rounded-lg bg-sunken">
        {scene?.imageUrl ? (
          <Image src={scene.imageUrl} alt="Current illustration" fill unoptimized className="object-cover" />
        ) : <span className="text-sm text-fg-3">No image at this time</span>}
      </div>
      <div className="flex items-center gap-3">
        <Button size="sm" onClick={() => void togglePlayback()} aria-label={playing ? "Pause" : "Play"}>
          {playing ? <Pause size={16} /> : <Play size={16} />}
        </Button>
        <Input
          type="range"
          aria-label="Preview position"
          min={0}
          max={durationS}
          step="any"
          value={time}
          className="min-w-0 flex-1"
          inputClassName="w-full accent-accent"
          onChange={(event) => {
            if (!video.current) return;
            const next = Number(event.target.value);
            video.current.currentTime = next;
            setTime(next);
          }}
        />
        <span className="shrink-0 text-xs tabular-nums text-fg-2">{formatTranscriptStamp(time)} / {formatTranscriptStamp(durationS)}</span>
      </div>
    </section>
  );
}
