"use client";

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { Drawer, Input } from "@geckoui/geckoui";
import { PlugZap, RefreshCw, Terminal, X } from "lucide-react";
import { Button, LoadingButton } from "@/components/ui/Button";
import { useRead, useWrite } from "@/lib/spoosh";
import type { BlockingProject, LocationCandidate } from "@/lib/3d-blocking-project";
import type { BlockingBeat, CharacterAsset } from "@/lib/3d-blocking-planner";
import type { DhammaScene, DhammaWorkerStatus } from "@/lib/dhamma-video";

type PlanResult = { scenes: DhammaScene[]; error?: never } | { error: string; scenes?: never };
type PlanRequest = { transcript: string; durationS: number };
type LogEntry = { id: string; time: Date; message: string };

const PlanContext = createContext<{
  buildPlan: (input: PlanRequest) => Promise<PlanResult>;
  planning: boolean;
  logTerminalEvent: (message: string) => void;
  buildBlockingPlan: (script: string, characters: CharacterAsset[], lab?: boolean) => Promise<BlockingBeat[]>;
  analyzeLocation: (input: { imageBase64: string; filename: string; name: string }) => Promise<LocationCandidate>;
  buildPalacePlan: (projectId: string, revision: number, lab?: boolean) => Promise<BlockingProject>;
  extractBlockingCharacters: (script: string, characters: CharacterAsset[]) => Promise<CharacterAsset[]>;
  extractScriptAssets: (projectId: string, revision: number) => Promise<BlockingProject>;
  buildStudioLocationPlan: (projectId: string, revision: number, locationId: string) => Promise<BlockingProject>;
} | null>(null);

const TabContext = createContext<{ allowed: boolean; open: boolean; toggle: () => void; press: () => void } | null>(null);

const STATUS_LABEL: Record<DhammaWorkerStatus, string> = {
  api: "Terminal CLI unavailable for this account; Dhamma Video uses the API",
  ready: "Terminal CLI connected",
  "sign-in": "Sign in to connect the Terminal CLI",
  connecting: "Complete sign-in in the browser on the worker computer.",
  offline: "Terminal CLI worker unavailable",
};

export function useDhammaPlan() {
  const context = useContext(PlanContext);
  if (!context) throw Error("Terminal CLI panel is missing");
  return context;
}

export function DhammaCliTab() {
  const context = useContext(TabContext);
  if (!context?.allowed) return null;
  return (
    <Button
      variant="primary"
      onPointerDown={context.press}
      onClick={context.toggle}
      title="Terminal CLI"
      aria-label={context.open ? "Close Terminal CLI panel" : "Open Terminal CLI panel"}
      aria-haspopup="dialog"
      aria-expanded={context.open}
      className="!h-14 !w-7 !rounded-none !p-0"
    >
      <Terminal size={16} />
    </Button>
  );
}

export function DhammaCliPanel({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  // The drawer's click-outside closes on mousedown, before the tab's click would toggle it open again; pointerdown runs first.
  const tabPressed = useRef(false);
  const [entries, setEntries] = useState<LogEntry[]>([]);
  const logContainer = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (logContainer.current) logContainer.current.scrollTop = logContainer.current.scrollHeight;
  }, [entries, open]);
  const [connectionError, setConnectionError] = useState("");
  const { data: me } = useRead((api) => api("auth/me").GET());
  const allowed = me?.features.movie_recap === true;
  const { data, loading, fetching, error, trigger: refresh } = useRead((api) => api("dhamma-video/worker").GET(), {
    enabled: open && allowed,
    pollingInterval: open && allowed ? 4_000 : undefined,
  });
  const { trigger: plan, loading: planning } = useWrite((api) => api("dhamma-video/plan").POST());
  const { trigger: extractCharacters } = useWrite((api) => api("3d-blocking/characters").POST());
  const { trigger: locationAnalysis } = useWrite((api) => api("3d-blocking/location").POST());
  const { trigger: blockingPlan } = useWrite((api) => api("3d-blocking/plan").POST());
  const { trigger: studioPlan } = useWrite((api) => api("visual-continuity/plan").POST());
  const { trigger: scriptAssets } = useWrite((api) => api("visual-continuity/assets").POST());
  const { trigger: connect, loading: connecting } = useWrite((api) => api("dhamma-video/worker").POST());
  const { trigger: switchProvider, loading: switching } = useWrite((api) => api("dhamma-video/worker").PATCH());
  const [command, setCommand] = useState("");

  function log(message: string) {
    const entry = { id: crypto.randomUUID(), time: new Date(), message };
    setEntries((current) => [...current.slice(-49), entry]);
  }

  async function buildPlan(input: PlanRequest): Promise<PlanResult> {
    log("Building visual plan");
    try {
      const result = await plan({ body: input, invalidate: false });
      if (result.data) {
        const { scenes, provider } = result.data;
        log(`${provider === "codex" ? "Codex" : "API"} returned ${scenes.length} ${scenes.length === 1 ? "scene" : "scenes"}`);
        return { scenes };
      }
      const error = result.error?.error ?? "Could not build the visual plan.";
      log(error);
      return { error };
    } catch {
      const error = "Could not build the visual plan.";
      log(error);
      return { error };
    }
  }

  async function buildBlockingPlan(script: string, characters: CharacterAsset[], lab = true): Promise<BlockingBeat[]> {
    log("Building 3D blocking plan with Terminal CLI");
    try {
      const result = await (lab ? blockingPlan : studioPlan)({ body: { script, characters }, invalidate: false });
      if (!result.data) throw Error(result.error?.error ?? "Could not build the 3D blocking plan.");
      log(`Terminal CLI returned ${result.data.beats.length} shots`);
      return result.data.beats;
    } catch (error) {
      log(error instanceof Error ? error.message : "Could not build the 3D blocking plan.");
      throw error;
    }
  }

  async function analyzeLocation(input: { imageBase64: string; filename: string; name: string }) {
    log("Analyzing approved Master Location with Terminal CLI");
    try {
      const result = await locationAnalysis({ body: input, invalidate: false });
      if (!result.data) throw Error(result.error?.error ?? "Could not analyze location.");
      log("Location candidate compiled for visual approval");
      return result.data;
    } catch (error) {
      log(error instanceof Error ? error.message : "Location analysis failed.");
      throw error;
    }
  }

  async function buildPalacePlan(projectId: string, revision: number, lab = true): Promise<BlockingProject> {
    log("Planning Palace dialogue with Terminal CLI");
    try {
      const projectsPath = lab ? "3d-blocking/projects" : "visual-continuity/projects";
      const result = await (lab ? blockingPlan : studioPlan)({ body: { palaceProjectId: projectId, revision }, invalidate: [projectsPath, `${projectsPath}/${projectId}`] });
      if (!result.data?.palaceProject) throw Error(result.error?.error ?? "Could not plan Palace dialogue.");
      log("Terminal CLI saved three Palace director shots");
      return result.data.palaceProject;
    } catch (error) {
      log(error instanceof Error ? error.message : "Could not plan Palace dialogue.");
      throw error;
    }
  }

  async function extractScriptAssets(projectId: string, revision: number): Promise<BlockingProject> {
    log("Extracting characters, locations and key objects with Terminal CLI");
    try {
      const result = await scriptAssets({ body: { projectId, revision }, invalidate: ["visual-continuity/projects", `visual-continuity/projects/${projectId}`] });
      if (!result.data) throw Error(result.error?.error ?? "Could not extract script assets.");
      const studio = result.data.state.studio;
      log(`Terminal CLI returned ${result.data.state.characters.length} characters, ${studio?.locations.length ?? 0} locations and ${studio?.keyObjects.length ?? 0} key objects`);
      return result.data;
    } catch (error) {
      log(error instanceof Error ? error.message : "Could not extract script assets.");
      throw error;
    }
  }

  async function buildStudioLocationPlan(projectId: string, revision: number, locationId: string): Promise<BlockingProject> {
    log("Planning location shots with Terminal CLI");
    try {
      const result = await studioPlan({ body: { studioProjectId: projectId, locationId, revision }, invalidate: ["visual-continuity/projects", `visual-continuity/projects/${projectId}`] });
      if (!result.data?.palaceProject) throw Error(result.error?.error ?? "Could not plan location shots.");
      log("Terminal CLI saved three location director shots");
      return result.data.palaceProject;
    } catch (error) {
      log(error instanceof Error ? error.message : "Could not plan location shots.");
      throw error;
    }
  }

  async function extractBlockingCharacters(script: string, characters: CharacterAsset[]): Promise<CharacterAsset[]> {
    log("Extracting character identities with Terminal CLI");
    try {
      const result = await extractCharacters({ body: { script, characters }, invalidate: false });
      if (!result.data) throw Error(result.error?.error ?? "Could not extract characters.");
      log(`Terminal CLI returned ${result.data.characters.length} character identities`);
      return result.data.characters;
    } catch (error) {
      log(error instanceof Error ? error.message : "Could not extract characters.");
      throw error;
    }
  }

  async function connectWorker() {
    setConnectionError("");
    const result = await connect();
    if (result.data) log(STATUS_LABEL[result.data.status]);
    else setConnectionError(result.error?.error ?? "Could not update the Terminal CLI connection.");
  }

  async function runCommand(input: string) {
    const text = input.trim().toLowerCase().replace(/\s+/g, " ");
    if (!text) return;
    setCommand("");
    log(`> ${text}`);
    if (text === "clear") return setEntries([]);
    if (text === "help") return log("Commands: status · connect · use claude · use codex · clear");
    if (text === "status") {
      const result = await refresh();
      return log(result.data ? `${STATUS_LABEL[result.data.status]}${result.data.provider ? ` · ${result.data.provider}` : ""}` : "Could not check connection");
    }
    if (text === "connect") return connectWorker();
    const target = /^use (claude|codex)$/.exec(text)?.[1] as "claude" | "codex" | undefined;
    if (!target) return log("Unknown command. Type help.");
    const result = await switchProvider({ body: { provider: target }, invalidate: ["dhamma-video/worker"] });
    log(result.data ? `Switched to ${result.data.provider} · ${STATUS_LABEL[result.data.status]}` : result.error?.error ?? "Could not switch provider.");
    void refresh();
  }

  const status = data?.status;
  const canConnect = status === "sign-in" || status === "offline";

  return (
    <PlanContext.Provider value={{ buildPlan, planning, logTerminalEvent: log, buildBlockingPlan, buildPalacePlan, analyzeLocation, extractBlockingCharacters, extractScriptAssets, buildStudioLocationPlan }}>
      <TabContext.Provider value={{
        allowed,
        open,
        press: () => { tabPressed.current = true; },
        toggle: () => { tabPressed.current = false; setOpen((current) => !current); },
      }}>
        {children}
      </TabContext.Provider>
      {allowed && open && (
        <div className="pointer-events-none absolute inset-x-3 bottom-3 z-30 flex justify-end">
          <div className="w-full max-w-md">
            <Drawer
              open
              handleClose={() => { if (!tabPressed.current) setOpen(false); }}
              placement="bottom"
              hideBackdrop
              allowClickOutside
              className="!static !h-auto !max-h-[50dvh] rounded-xl border border-line bg-panel p-4 shadow-xl"
            >
              <div className="flex items-center gap-2">
                <Terminal size={17} />
                <h2 className="mr-auto font-medium">Terminal CLI</h2>
                <Button variant="ghost" size="sm" aria-label="Refresh worker status" disabled={fetching || loading} onClick={() => void refresh()}><RefreshCw size={15} /></Button>
                <Button variant="ghost" size="sm" aria-label="Close Terminal CLI panel" onClick={() => setOpen(false)}><X size={17} /></Button>
              </div>
              <p className="mt-2 text-sm text-fg-2" role="status">
                {error ? "Could not check connection" : status ? `${STATUS_LABEL[status]}${data?.provider ? ` · ${data.provider}` : ""}` : "Checking connection…"}
              </p>
              {canConnect && <LoadingButton className="mt-2" size="sm" variant="primary" loading={connecting} onClick={() => void connectWorker()}><PlugZap size={15} /> Connect</LoadingButton>}
              {connectionError && <p role="alert" className="mt-2 text-sm text-danger">{connectionError}</p>}
              <div ref={logContainer} className="mt-3 max-h-48 overflow-auto rounded-lg bg-sunken p-3 font-mono text-xs text-fg-2" role="log" aria-label="Terminal CLI job log">
                {entries.length ? entries.map((entry) => (
                  <div key={entry.id} className="py-1"><time dateTime={entry.time.toISOString()} className="mr-2 text-fg-3">{entry.time.toLocaleTimeString()}</time>{entry.message}</div>
                )) : "No jobs yet. Type help for commands."}
              </div>
              <form className="mt-2" onSubmit={(event) => { event.preventDefault(); void runCommand(command); }}>
                <Input aria-label="Terminal CLI command" placeholder="Type a command, e.g. use claude" value={command}
                  disabled={switching || connecting} onChange={(event) => setCommand(event.target.value)} className="font-mono text-xs" />
              </form>
            </Drawer>
          </div>
        </div>
      )}
    </PlanContext.Provider>
  );
}
