import { resolveStyleContext } from "@/lib/constants/visual-styles";

export function buildDhammaImagePrompt(prompt: string, styleId: string) {
  const style = resolveStyleContext("buddha", styleId, { referenceImageAttached: false });
  return `${prompt.trim()}\n\nVisual style: ${style}\nCompose as a single text-free 16:9 illustration.`;
}
