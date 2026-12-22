import { AudioLines, Scissors } from "lucide-react";
import type { FeatureKey } from "@/lib/constants/features";

// Grouped under the sidebar's "Tools" entry and shown as a grid on /tools.
export const OTHER_TOOLS = [
  // A local helper for Movie Recap sources, so it shares that feature's access.
  { href: "/video-cutter", label: "Video Cutter", description: "Upload a video, trim one part of it losslessly and keep it as a project.", icon: Scissors, feature: "movie_recap" },
  { href: "/labs/voice", label: "Voices", description: "Generate Burmese speech from text with the shared voice profiles.", icon: AudioLines, feature: "voice_lab" },
] as const satisfies readonly { href: string; label: string; description: string; icon: typeof Scissors; feature: FeatureKey }[];
