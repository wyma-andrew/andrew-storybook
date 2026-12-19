import { AudioLines, Box, FileText, Languages, Scissors, SplitSquareVertical } from "lucide-react";
import type { FeatureKey } from "@/lib/constants/features";

// Grouped under the sidebar's "Tools" entry and shown as a grid on /tools.
export const OTHER_TOOLS = [
  { href: "/transcript", label: "Transcript", description: "Upload a Burmese video and turn its speech into text.", icon: FileText, feature: "movie_recap" },
  { href: "/translate", label: "Translate", description: "Burn translated subtitles into a video and render an MP4.", icon: Languages, feature: "translate" },
  // A local helper for Movie Recap sources, so it shares that feature's access.
  { href: "/splitter", label: "Splitter", description: "Cut a long video into parts of N minutes, with a frame, text and part number.", icon: SplitSquareVertical, feature: "movie_recap" },
  { href: "/video-cutter", label: "Video Cutter", description: "Upload a video, trim one part of it losslessly and keep it as a project.", icon: Scissors, feature: "movie_recap" },
  { href: "/tools/visual-continuity", label: "3D Visual Continuity", description: "Turn a short script into 3D blocking, reference keyframes and Google Flow prompts.", icon: Box, feature: "movie_recap" },
  { href: "/labs/voice", label: "Voices", description: "Generate Burmese speech from text with the shared voice profiles.", icon: AudioLines, feature: "voice_lab" },
] as const satisfies readonly { href: string; label: string; description: string; icon: typeof FileText; feature: FeatureKey }[];
