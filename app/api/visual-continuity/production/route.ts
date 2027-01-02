import { NextResponse } from "next/server";
import { requireFeature } from "@/lib/api/auth-guard";
import { supabaseRoute } from "@/lib/supabase/route";
import { dhammaCodexConfig, runProductionJob } from "@/lib/dhamma-codex";
import { characterExtractionInstructions, mergeExtractedCharacters } from "@/lib/3d-blocking-planner";
import type { BlockingProject } from "@/lib/3d-blocking-project";
import { usesDesignSheet } from "@/lib/production-3d/design-sheet.js";
import { productionFrom, mergeScenes, planContext, CAMERA_RULE, HANDS_RULE, LANGUAGE_RULE, LIFE_LIMIT, LIFE_RULE, LOCATION_RULE, PACING_RULE, REQUIRED_RULE, SHOT_TYPES, SITUATION_LIMIT, SITUATION_RULE, UNSHOWN_RULE, PRODUCTION_STEPS, workspaceFrom, type ImageRef, type Location, type Version } from "@/lib/production-3d/model";
import { DIRECTOR_SKILLS } from "@/lib/production-3d/director-skills";
import { CAMERA_RULES } from "@/lib/production-3d/camera-rules.js";
import { compileSpace, isEmptySpace, locationLighting } from "@/lib/production-3d/space.js";
import { compileDesign, designerContext } from "@/lib/production-3d/space-designer.mjs";
import { lifeBackground, OTHER_PERIOD, PERIOD_RULE, periodOf, PERIODS, placeBackground } from "@/lib/production-3d/period-guide.js";
import { PHOTO_VIEWS } from "@/lib/production-3d/place-views.js";
import { HOLDS, normalizeHandheld } from "@/lib/production-3d/pose-contacts.js";
import { foreignScript, needsHeldHand, settleProps } from "@/lib/production-3d/continuity.js";
import { acceptShot } from "@/lib/production-3d/acceptance";
import { applyApprovedRepair } from "@/lib/production-3d/apply-repair";
import { RULES as REPAIR_RULES } from "@/lib/production-3d/repair";
import { activateVersion, activeVersion, approvedLocationReference, associateProps, mergePropAssets, validatedDesignGroups } from "@/lib/production-3d/prop-associations";

export const maxDuration = 300;
const bucket = "studio-references";
const columns = "id,name,revision,state,updated_at";

/** Adds a finished analysis to the project as it is now, because other locations may have been saved while it ran. */
async function saveAnalysis(db: Awaited<ReturnType<typeof supabaseRoute>>, projectId: string, locationId: string, analyzed: Version, signal: AbortSignal) {
  for (let attempt = 0; attempt < 10; attempt++) {
    const { data, error } = await db.from("visual_continuity_projects").select(columns).eq("id", projectId).maybeSingle();
    if (error || !data) throw Error(error?.message ?? "Project not found.");
    const latest = data as BlockingProject;
    const production = productionFrom(latest.state);
    const location = production.locations.find((item) => item.id === locationId);
    if (!location) throw Error("This location was removed while its 3D was being built.");
    if (!analyzed.designed && JSON.stringify(location.references) !== JSON.stringify(analyzed.references)) throw Error("The master images changed during the analysis. Analyze this location again.");
    if (signal.aborted) return null;
    const version = structuredClone(analyzed);
    if (version.space.incomplete) location.candidate = version;
    else activateVersion(production, locationId, version);
    const { data: saved, error: updateError } = await db.from("visual_continuity_projects").update({ state: { ...latest.state, production: associateProps(production) }, revision: latest.revision + 1, updated_at: new Date().toISOString() })
      .eq("id", projectId).eq("revision", latest.revision).select(columns).maybeSingle();
    if (updateError) throw Error(updateError.message);
    if (saved) return saved;
  }
  throw Error("Project changed during the operation.");
}

export async function POST(request: Request) {
  const { user, unauthorized } = await requireFeature("buddha_story_studio");
  if (unauthorized) return unauthorized;
  const body = await request.json().catch(() => null);
  if (typeof body?.projectId !== "string" || !Number.isInteger(body.revision)) return NextResponse.json({ error: "Invalid project." }, { status: 400 });
  const db = await supabaseRoute();
  const { data, error } = await db.from("visual_continuity_projects").select(columns).eq("id", body.projectId).maybeSingle();
  if (error || !data) return NextResponse.json({ error: error?.message ?? "Project not found." }, { status: 404 });
  const project = data as BlockingProject;
  // Analyses run side by side and each one is added to the latest saved project, so an older revision is fine for them.
  if (!["image-url", "image-data", "analyze", "design"].includes(body.action) && project.revision !== body.revision) return NextResponse.json({ error: "Project changed. Reload before continuing." }, { status: 409 });
  const production = productionFrom(project.state);
  const location = production.locations.find((item) => item.id === body.locationId);
  const scene = production.scenes.find((item) => item.id === body.sceneId);
  const shot = scene?.shots.find((item) => item.id === body.shotId);
  const storage = db.storage.from(bucket);
  const uploaded: string[] = [];
  try {
    const job = async (action: "assets" | "location" | "design" | "scenes" | "repair", prompt: string, images?: string[]) => {
      const config = await dhammaCodexConfig(user);
      if (!config) throw Error("Terminal CLI is unavailable for this account.");
      return runProductionJob(config, action, prompt, request.signal, images);
    };
    const upload = async (): Promise<ImageRef> => {
      if (typeof body.image !== "string" || body.image.length > 5_000_000) throw Error("Select a JPEG image under 3.5 MB.");
      const bytes = Buffer.from(body.image, "base64");
      if (bytes[0] !== 255 || bytes[1] !== 216) throw Error("Invalid JPEG image.");
      const path = `${user.id}/${project.id}/${crypto.randomUUID()}.jpg`;
      const { error } = await storage.upload(path, bytes, { contentType: "image/jpeg" });
      if (error) throw error;
      uploaded.push(path);
      return { path, direction: String(body.direction ?? "").slice(0, 100) };
    };
    const settleScene = () => {
      const version = production.locations.find((item) => item.id === scene!.locationId)?.versions.find((item) => item.id === scene!.versionId);
      if (version) scene!.actors = settleProps(version.space, scene!, production.characters, production.props, production.scenes.slice(0, production.scenes.indexOf(scene!)));
    };
    switch (body.action) {
      case "workspace": {
        const workspace = { ...workspaceFrom(production) };
        if (body.step !== undefined) {
          if (!PRODUCTION_STEPS.includes(body.step)) throw Error("Invalid workspace tab.");
          workspace.step = body.step;
        }
        if (body.shotId !== undefined) {
          if (typeof body.shotId !== "string" || !production.scenes.some((scene) => scene.shots.some((shot) => shot.id === body.shotId))) throw Error("Shot not found.");
          workspace.shotId = body.shotId;
        }
        if (body.previewTab !== undefined) {
          if (body.previewTab !== "blocking" && body.previewTab !== "final") throw Error("Invalid preview tab.");
          workspace.previewTab = body.previewTab;
        }
        if (body.script !== undefined) {
          if (typeof body.script !== "string" || body.script.length > 100000) throw Error("Narrative is too long.");
          production.script = body.script;
        }
        production.workspace = workspace;
        break;
      }
      case "save-script":
        if (typeof body.script !== "string" || body.script.length > 100000) throw Error("Narrative is too long.");
        production.script = body.script;
        break;
      case "assets": {
        if (!production.script.trim()) throw Error("Save a narrative first.");
        const output = await job("assets", characterExtractionInstructions(production.script, production.characters) + "\n" + PERIOD_RULE + "\nExtract every distinct physical location (architecture and environment only), and significant props. " + SITUATION_RULE + " For each prop fill handheld by physical form: shape is vessel (hollow container), flat (thin and wide), rod (long and thin), small (compact, fits a palm), or none when a person would not hold it in these ways. Size is the longest dimension in metres, grip is one-hand or two-hands as normally held, and color is the dominant #rrggbb color. Use prior location IDs where they match. Use prior prop IDs where the same design recurs, or an empty existingId for new props. Prior locations: " + JSON.stringify(production.locations.map(({ id, name, description }) => ({ id, name, description }))) + "\nPrior props: " + JSON.stringify(production.props.filter(prop => prop.source !== "location").map(({ id, name, description }) => ({ id, name, description }))));
        const characters = mergeExtractedCharacters(output, production.characters);
        if (!Array.isArray(output.locations) || !output.locations.length || !Array.isArray(output.props)) throw Error("Invalid assets.");
        const locations: Location[] = output.locations.map((item: { existingId: string; name: string; description: string; situation?: string }) => {
          const previous = production.locations.find((entry) => entry.id === item.existingId || entry.name === item.name);
          // Text that is already there may be the user's own.
          const situation = previous?.situation ?? (typeof item.situation === "string" ? item.situation.trim().slice(0, SITUATION_LIMIT) : "");
          return { ...(previous ?? { id: crypto.randomUUID(), references: [], versions: [] }), name: String(item.name), description: String(item.description), ...(situation ? { situation } : {}) };
        });
        if (new Set(locations.map((item) => item.id)).size !== locations.length || locations.some((item) => !item.name.trim() || !item.description.trim())) throw Error("Invalid or duplicate location.");
        const retained = production.characters.filter((character) => !characters.some((item) => item.id === character.id) && production.scenes.some((scene) => scene.actors.some((actor) => actor.characterId === character.id)));
        if (output.period === OTHER_PERIOD || Object.hasOwn(PERIODS, output.period)) production.period = output.period;
        production.characters = [...characters, ...retained];
        production.props = mergePropAssets(production.props, output.props, new Set(production.scenes.flatMap(item => item.actors.flatMap(actor => actor.held?.propId ?? []))));
        for (const prop of production.props) if (prop.id && prop.handheld) prop.reference ??= approvedLocationReference(production, prop.id);
        production.extractedScript = production.script;
        for (const previous of production.locations) {
          if (!locations.some((item) => item.id === previous.id) && production.scenes.some((scene) => scene.locationId === previous.id)) locations.push(previous);
        }
        production.locations = locations;
        production.workspace = { ...workspaceFrom(production), step: "Assets" };
        break;
      }
      case "upload-master":
        if (!location || location.references.length >= 4) throw Error("A location can have up to four master images.");
        location.references.push(await upload());
        location.candidate = undefined;
        break;
      case "remove-master":
        if (!location) throw Error("Location not found.");
        location.references = location.references.filter((ref) => ref.path !== body.path);
        location.candidate = undefined;
        break;
      case "upload-character":
        if (!production.characters.some((character) => character.id === body.characterId)) throw Error("Character not found.");
        production.characterImages[body.characterId] = await upload();
        break;
      case "analyze": {
        if (!location?.references.length) throw Error("Upload the location references first.");
        const images = await Promise.all(location.references.map(async (ref) => {
          const { data, error } = await storage.download(ref.path);
          if (error || !data) throw Error("Could not read master reference.");
          return Buffer.from(await data.arrayBuffer()).toString("base64");
        }));
        const raw = await job("location", "Reference view directions: " + JSON.stringify(location.references.map((ref) => ref.direction)), images);
        const space = compileSpace(raw, location.id, location.name);
        if (isEmptySpace(space)) throw Error("The analysis returned no usable 3D structure. Nothing was changed.");
        const { groups, warnings } = validatedDesignGroups(space, raw.designGroups);
        const version: Version = { id: crypto.randomUUID(), space, references: [...location.references], designGroups: groups, associationWarnings: warnings };
        const saved = await saveAnalysis(db, project.id, location.id, version, request.signal);
        return saved ? NextResponse.json({ project: saved }) : new NextResponse(null, { status: 499 });
      }
      case "design": {
        if (!location) throw Error("Location not found.");
        if (!production.script.trim()) throw Error("Save a narrative first.");
        const raw = await job("design", designerContext(production, location));
        const space = compileDesign(raw, location.id, location.name);
        if (isEmptySpace(space)) throw Error("The design returned no usable 3D structure. Nothing was changed.");
        const { groups, warnings } = validatedDesignGroups(space, raw.designGroups);
        const version: Version = { id: crypto.randomUUID(), space, designed: true, references: [], designGroups: groups, associationWarnings: warnings };
        const saved = await saveAnalysis(db, project.id, location.id, version, request.signal);
        return saved ? NextResponse.json({ project: saved }) : new NextResponse(null, { status: 499 });
      }
      case "upload-location-photo": {
        const version = location?.versions.find((item) => item.id === body.versionId);
        if (!version?.designed) throw Error("Build this location from the script first.");
        if (!PHOTO_VIEWS.includes(body.direction)) throw Error("Choose the front or back view.");
        const photo = await upload();
        version.references = PHOTO_VIEWS.flatMap((view) => view === photo.direction ? [photo] : version.references.filter((ref) => ref.direction === view));
        break;
      }
      case "edit-location-part": {
        if (!location) throw Error("Location not found.");
        const base = location.candidate ?? activeVersion(location);
        if (!base) throw Error("Analyze the location first.");
        const candidate = structuredClone(base);
        if (!location.candidate) { candidate.id = crypto.randomUUID(); delete candidate.material; delete candidate.keyObjects; delete candidate.propAssociations; }
        const part = candidate.space.parts.find((item: { id: string }) => item.id === body.partId);
        if (!part) throw Error("Part not found.");
        if (body.remove === true) candidate.space.parts = candidate.space.parts.filter((item: { id: string }) => item.id !== body.partId);
        else {
          for (const key of ["position", "dimensions"] as const) {
            if (Array.isArray(body[key]) && body[key].length === 3 && body[key].every((value: unknown) => typeof value === "number" && Number.isFinite(value) && Math.abs(value) <= 500 && (key === "position" || value > 0.01))) part[key] = body[key];
          }
          if (typeof body.yawDeg === "number" && Number.isFinite(body.yawDeg)) part.yawDeg = body.yawDeg;
          if (["stand", "sit", "blocked", "passable"].includes(body.usable)) part.usable = body.usable;
        }
        location.candidate = candidate;
        break;
      }
      case "approve":
        if (!location?.candidate) throw Error("Analyze the location first.");
        delete location.candidate.space.incomplete;
        activateVersion(production, location.id, location.candidate);
        break;
      case "discard-candidate":
        if (!location?.candidate) throw Error("No 3D draft to discard.");
        delete location.candidate;
        break;
      case "use-version":
        if (!location?.versions.some((item) => item.id === body.versionId)) throw Error("Location version not found.");
        location.activeVersionId = body.versionId;
        break;
      case "upload-material": {
        const version = location?.versions.find((item) => item.id === body.versionId);
        if (!version) throw Error("Analyze the location first.");
        version.material = { ...await upload(), ...(usesDesignSheet(version.space) ? { design: true } : {}) };
        break;
      }
      case "remove-material": {
        const version = location?.versions.find((item) => item.id === body.versionId);
        if (!version?.material) throw Error("This version has no sheet to remove.");
        delete version.material;
        break;
      }
      case "upload-key-object":
      case "approve-key-object": {
        const prop = production.props.find(item => item.id === body.propId);
        const version = location?.versions.find(item => item.id === body.versionId);
        const standalone = body.locationId === undefined && body.versionId === undefined;
        if (!prop?.id || (standalone ? !prop.handheld : !version?.propAssociations?.[prop.id]?.length)) throw Error("No associated prop in this location version.");
        const previous = standalone ? prop.reference : version!.keyObjects?.[prop.id];
        if (body.action === "approve-key-object" && (!previous?.image.path || typeof body.approved !== "boolean")) throw Error("Upload a key object reference first.");
        const asset = body.action === "upload-key-object" ? { image: await upload(), approved: true } : { ...previous!, approved: body.approved as boolean };
        if (standalone) prop.reference = asset;
        else version!.keyObjects = { ...version!.keyObjects, [prop.id]: asset };
        break;
      }
      case "edit-prop": {
        const prop = production.props.find(item => item.id === body.propId);
        if (!prop?.id || prop.source === "location") throw Error("Prop not found.");
        const handheld = normalizeHandheld(body.handheld);
        if (!handheld && body.handheld !== null) throw Error("Invalid handheld settings.");
        prop.handheldSource = "manual";
        if (handheld) {
          prop.handheld = handheld;
          prop.reference ??= approvedLocationReference(production, prop.id);
        } else {
          if (production.scenes.some(item => item.actors.some(actor => actor.held?.propId === prop.id))) throw Error("Remove this prop from the actors holding it first.");
          delete prop.handheld;
        }
        break;
      }
      case "scenes": {
        if (production.extractedScript !== production.script) throw Error("Extract assets from the saved narrative first.");
        if (!production.locations.length || production.locations.some((item) => !item.versions.length)) throw Error("Every location needs an active 3D version first.");
        const output = await job("scenes", PACING_RULE + "\n" + DIRECTOR_SKILLS + "\nHonor the supplied location and character IDs, no invented identities or coordinates. For each actor choose a part by exact ID, pose, semantic placement (on, in-front, left, right, behind), and facingId (character or part ID, empty for default). When the narrative places someone beside or under a named thing, anchor them to that part with a relative placement, not to the broad ground. Set movement to stay when the actor remains where the previous scene in the same location left them, and to move when the narrative has them arrive, enter, approach, leave or relocate, or cross the space to reach someone. To show an arrival or entry, use walk and anchor them to the doorway, step or path they come through, facing where they are heading; anchor them beside the person or object they approach only once they reach it. To show a departure, use walk at the way out, facing where they go. Use sit-cross-legged with placement on for folded legs on a floor or a wide level seat, and sit-seat for legs hanging down. When the narrative has an actor holding a prop that has handheld data, set held.propId to its exact ID and hold to carry, offer (extended toward the facing character) or rest (put down beside the actor); otherwise use an empty propId with carry. Keep held on that actor in each scene until the narrative hands over the prop, with one holder per prop in a scene. " + HANDS_RULE + " For each shot choose type, action, focusId and shoulderId (empty if absent). focusId is a character ID, a part ID, or the ID of a prop held or at rest in that scene. " + REQUIRED_RULE + " " + CAMERA_RULE + " " + LOCATION_RULE + " " + LIFE_RULE + " " + UNSHOWN_RULE + " " + LANGUAGE_RULE + " Leave dialogue empty when absent.\nContext: " + JSON.stringify({ ...planContext(production), lifeBackground: lifeBackground(periodOf(production)), knownPlaces: placeBackground({ period: periodOf(production), story: [...production.locations.map(item => item.name), production.script].join("\n") }) }) + "\nNarrative: " + production.script);
        production.scenes = mergeScenes(output, production);
        production.workspace = { step: "Storyboard", shotId: production.scenes[0]?.shots[0]?.id, previewTab: "blocking" };
        break;
      }
      case "restage": {
        if (!scene) throw Error("Scene not found.");
        const place = production.locations.find((item) => item.id === scene.locationId);
        const from = place?.versions.find((item) => item.id === scene.versionId), to = activeVersion(place);
        // Light copied from the old version's analysis follows the version; written light stays.
        if (from && to && scene.lighting && scene.lighting === locationLighting(from.space)) scene.lighting = locationLighting(to.space);
        scene.versionId = to?.id ?? scene.versionId;
        for (const actor of scene.actors) {
          delete actor.mark;
          delete actor.held?.spot;
        }
        for (const item of scene.shots) delete item.staging;
        settleScene();
        break;
      }
      case "accept-shot":
        acceptShot(production, String(body.sceneId), String(body.shotId), body.issues);
        break;
      case "undo-accept-shot":
        if (!shot) throw Error("Shot not found.");
        delete shot.accepted;
        break;
      case "use-scene-staging":
        if (!shot) throw Error("Shot not found.");
        delete shot.staging;
        break;
      case "edit-shot":
        if (!shot) throw Error("Shot not found.");
        for (const [key, min, max] of [["yaw", -180, 180], ["height", -2, 8], ["distance", 0.1, 5], ["fov", 0, 100]] as const) {
          if (typeof body[key] !== "number" || !Number.isFinite(body[key])) continue;
          shot[key] = Math.max(min, Math.min(max, body[key]));
          delete shot.view;
        }
        // Reset asks for the automatic camera. With a Flow image, the frame it was made from stays.
        if (!shot.result && body.yaw === 0 && body.height === 0 && body.distance === 1 && body.fov === 0) shot.cameraRules = CAMERA_RULES;
        if (typeof body.master === "boolean") shot.master = body.master;
        if (SHOT_TYPES.includes(body.type)) {
          // The chosen type decides the framing again.
          if (body.type !== shot.type) delete shot.camera?.framing;
          shot.type = body.type;
        }
        if (typeof body.actionText === "string" && body.actionText.slice(0, 4000) !== shot.action) {
          shot.action = body.actionText.slice(0, 4000);
          delete shot.unshown;
        }
        break;
      case "edit-lighting":
        if (!scene || typeof body.lighting !== "string") throw Error("Invalid scene lighting.");
        scene.lighting = body.lighting.slice(0, 1000);
        delete scene.planned?.lighting;
        break;
      case "edit-situation":
        if (!location || typeof body.situation !== "string") throw Error("Invalid situation of the place.");
        if (foreignScript(body.situation)) throw Error("Write the situation of the place in English. Image prompts use it as it is.");
        if (body.situation.trim()) location.situation = body.situation.trim().slice(0, SITUATION_LIMIT);
        else delete location.situation;
        break;
      case "edit-life":
        if (!scene || typeof body.life !== "string") throw Error("Invalid life of the place.");
        if (body.life.trim()) scene.life = body.life.trim().slice(0, LIFE_LIMIT);
        else delete scene.life;
        break;
      case "edit-actor": {
        const actor = scene?.actors.find((item) => item.characterId === body.characterId);
        if (!actor) throw Error("Actor not found.");
        const own = shot?.staging?.[actor.characterId];
        if (own && body.held === undefined && body.facingId === undefined) {
          for (const key of ["partId", "pose", "placement"] as const) if (typeof body[key] === "string") own[key] = body[key].slice(0, 100);
          break;
        }
        scene!.actors = scene!.actors.filter((item) => item === actor || item.characterId !== actor.characterId);
        if (typeof body.partId === "string" || typeof body.placement === "string") {
          delete actor.mark;
          delete actor.planned;
        }
        const chosen = (["partId", "placement", "pose"] as const).filter((key) => typeof body[key] === "string" && body[key] !== actor[key]);
        if (chosen.length) actor.edited = [...new Set([...actor.edited ?? [], ...chosen])];
        for (const key of ["partId", "pose", "facingId", "placement"] as const) if (typeof body[key] === "string") actor[key] = body[key].slice(0, 100);
        // A walk still arrives at its new anchor. Anyone else now stands where the operator put them.
        if ((typeof body.partId === "string" || typeof body.placement === "string") && actor.pose !== "walk") delete actor.travel;
        if (body.held === null) delete actor.held;
        else if (body.held !== undefined) {
          const propId = body.held.propId;
          if (!HOLDS.includes(body.held.hold) || !production.props.some(prop => prop.id === propId && prop.handheld)) throw Error("Invalid handheld prop.");
          if (scene!.actors.some(other => other !== actor && other.held?.propId === propId)) throw Error("Another actor already holds this prop.");
          actor.held = { propId, hold: body.held.hold };
        }
        settleScene();
        // An edit that leaves the hands in conflict must not clear the declarations that flag it.
        if ((typeof body.pose === "string" || body.held !== undefined) && !scene!.actors.some((item) => needsHeldHand(item, production.props))) for (const item of scene!.shots) delete item.unshown;
        break;
      }
      case "repair": {
        if (!scene || typeof body.prompt !== "string" || !body.prompt.startsWith(REPAIR_RULES)) throw Error("Invalid repair request.");
        return NextResponse.json({ patch: await job("repair", body.prompt) });
      }
      case "apply-repair":
        if (!scene) throw Error("Scene not found.");
        production.scenes = applyApprovedRepair(production, scene.id, body.changes, body.approved === true, body.shotIds).scenes;
        break;
      case "upload-result":
        if (!shot) throw Error("Shot not found.");
        shot.result = await upload();
        production.workspace = { ...workspaceFrom(production), shotId: shot.id, previewTab: "final" };
        break;
      case "image-url": {
        if (typeof body.path !== "string" || !body.path.startsWith(`${user.id}/${project.id}/`)) throw Error("Invalid image path.");
        const download = typeof body.downloadName === "string" ? body.downloadName.replace(/[^\p{L}\p{M}\p{N}._-]/gu, "-").slice(0, 120) || "reference.jpg" : undefined;
        const { data, error } = await storage.createSignedUrl(body.path, 3600);
        if (error || !data) throw Error("Could not open image.");
        if (!download) return NextResponse.json({ url: data.signedUrl });
        const url = new URL(data.signedUrl);
        // The SDK double-encodes Unicode download query values.
        url.searchParams.set("download", download);
        return NextResponse.json({ url: url.toString() });
      }
      case "image-data": {
        if (typeof body.path !== "string" || !body.path.startsWith(`${user.id}/${project.id}/`)) throw Error("Invalid image path.");
        const { data, error } = await storage.download(body.path);
        if (error || !data) throw Error("Could not read image.");
        return NextResponse.json({ imageBase64: Buffer.from(await data.arrayBuffer()).toString("base64") });
      }
      default: throw Error("Unknown production action.");
    }
    const state = { ...project.state, production: associateProps(production) };
    const { data: saved, error: updateError } = await db.from("visual_continuity_projects").update({ state, revision: project.revision + 1, updated_at: new Date().toISOString() })
      .eq("id", project.id).eq("revision", project.revision).select(columns).maybeSingle();
    if (updateError || !saved) throw Error(updateError?.message ?? "Project changed during the operation.");
    return NextResponse.json({ project: saved });
  } catch (error) {
    if (uploaded.length) await storage.remove(uploaded);
    return NextResponse.json({ error: error instanceof Error ? error.message : String(error) }, { status: 400 });
  }
}
