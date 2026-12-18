"use client";

import { createClient, Spoosh } from "@spoosh/core";
import { create } from "@spoosh/react";
import { invalidationPlugin } from "@spoosh/plugin-invalidation";
import { cachePlugin } from "@spoosh/plugin-cache";
import { optimisticPlugin } from "@spoosh/plugin-optimistic";
import { pollingPlugin } from "@spoosh/plugin-polling";
import type { ApiSchema } from "@/lib/spoosh";
import type { CutterProject } from "@/lib/video-cutter";

export const LOCAL_CUTTER_URL = "http://127.0.0.1:4318";
const TOKEN_KEY = "video-cutter-worker-token";

export const isLocalCutterId = (id: string) => id.startsWith("local-");
export const localCutterToken = () => (typeof window === "undefined" ? "" : localStorage.getItem(TOKEN_KEY) ?? "");
export const setLocalCutterToken = (token: string) => localStorage.setItem(TOKEN_KEY, token.trim());

// Same paths as the server cutter so VideoCutterEditor can swap hook sets; see history/video-cutter.md.
type LocalCutterSchema = ApiSchema & {
  "cutter-projects/local-select": { POST: { data: CutterProject } };
  "cutter-projects/:id/relink": { POST: { data: CutterProject } };
};

const options = { headers: () => ({ Authorization: `Bearer ${localCutterToken()}` }) };

const spoosh = new Spoosh<LocalCutterSchema, { error: string }>(LOCAL_CUTTER_URL, options).use([
  cachePlugin(),
  invalidationPlugin(),
  optimisticPlugin(),
  pollingPlugin(),
]);

export const localCutterHooks = create(spoosh);
export const localCutterClient = createClient<ApiSchema, { error: string }>(LOCAL_CUTTER_URL, options);
