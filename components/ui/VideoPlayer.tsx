"use client";

import { useCallback, type Ref, type VideoHTMLAttributes } from "react";
import MediaThemeSutro from "@player.style/sutro/react";

// The Sutro theme renders its toolbar inside a shadow root, so a theme prop or
// a page stylesheet cannot reach it. The sheet is adopted rather than appended
// because the theme may rebuild its markup. Only Picture-in-Picture, AirPlay,
// Cast and Captions are hidden: V2 captions are burned into the picture.
// Created on first use: the module also runs during server rendering, where
// CSSStyleSheet does not exist.
let hiddenControls: CSSStyleSheet | null = null;

type VideoPlayerProps = Omit<VideoHTMLAttributes<HTMLVideoElement>, "controls"> & {
  ref?: Ref<HTMLVideoElement>;
  containerClassName?: string;
};

export function VideoPlayer({ ref, containerClassName = "block", className, ...video }: VideoPlayerProps) {
  const theme = useCallback((element: HTMLElement | null) => {
    const root = element?.shadowRoot;
    if (!root) return;
    if (!hiddenControls) {
      hiddenControls = new CSSStyleSheet();
      hiddenControls.replaceSync(`
        media-pip-button, media-airplay-button, media-cast-button, media-captions-button { display: none !important; }
        media-controller[mediaisfullscreen] slot[name="media"]::slotted(video) {
          width: 100% !important;
          height: 100% !important;
          max-width: none !important;
          max-height: none !important;
          object-fit: contain;
        }
      `);
    }
    if (!root.adoptedStyleSheets.includes(hiddenControls)) root.adoptedStyleSheets = [...root.adoptedStyleSheets, hiddenControls];
  }, []);

  return (
    <MediaThemeSutro ref={theme} className={containerClassName}>
      <video ref={ref} slot="media" playsInline preload="metadata" {...video} className={className} />
    </MediaThemeSutro>
  );
}
