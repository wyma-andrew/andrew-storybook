// Prompt Lab experiment: each location as a metric top-down map, so frame
// sides per camera station are computed instead of guessed by the storyboard
// model. See history/prompt-lab.md (2026-11-26, layout maps).

export type LayoutFixture = { key: string; name: string; x: number; y: number };
export type LayoutStation = { key: "reference" | "reverse"; x: number; y: number; facing: number };
export type LocationLayout = { location: string; fixtures: LayoutFixture[]; stations: LayoutStation[] };

export const LAYOUT_SCHEMA = {
  type: "object",
  properties: {
    layouts: {
      type: "array",
      items: {
        type: "object",
        properties: {
          location: { type: "string", description: "the location's exact name" },
          fixtures: {
            type: "array",
            items: {
              type: "object",
              properties: {
                key: { type: "string", description: "short slug, e.g. 'footbridge'" },
                name: { type: "string", description: "the fixture as an image prompt would name it, e.g. 'the wooden footbridge'" },
                x: { type: "number", description: "metres east of the map origin" },
                y: { type: "number", description: "metres north of the map origin" },
              },
              required: ["key", "name", "x", "y"],
              additionalProperties: false,
            },
          },
          stations: {
            type: "array",
            items: {
              type: "object",
              properties: {
                key: { type: "string", enum: ["reference", "reverse"] },
                x: { type: "number" },
                y: { type: "number" },
                facing: { type: "number", description: "compass degrees the camera looks toward: 0 north, 90 east, 180 south, 270 west" },
              },
              required: ["key", "x", "y", "facing"],
              additionalProperties: false,
            },
          },
        },
        required: ["location", "fixtures", "stations"],
        additionalProperties: false,
      },
    },
  },
  required: ["layouts"],
  additionalProperties: false,
} as const;

export const LAYOUT_SYSTEM_PROMPT =
  "You turn location descriptions into metric top-down maps for a storyboard tool. For every location given, return one layout.\n" +
  "- Use a flat map in metres: x grows east, y grows north. Put the origin anywhere convenient; keep every coordinate between -50 and 150.\n" +
  "- fixtures: every fixed object, structure, landmark, path end, and boundary named in the location's FIXED LAYOUT and SPATIAL RULES, at its centre point. Honour every stated side and relation (north of, beside, across, against the far wall). Use believable real distances for the place's scale. Skip movable props. A stream, wall or tree line gets one point where it passes nearest the main action. A path, road or trail gets a point at EACH end the place shows (e.g. 'the south-bank route, where it leaves into the forest') as well as where it meets another fixture — a camera looking along it must have something named in its background.\n" +
  "- stations: exactly two cameras.\n" +
  "  - 'reference' is where the location's reference image was taken from: an exterior from eye height inside the grounds, facing the main structure's front face, far enough back to see it whole; an interior from eye height just inside the main entrance, looking across the room. If the description states the reference view, follow it.\n" +
  "  - 'reverse' covers the reverse angles of the location's main action: the longest exchange between characters in the script's scenes there (where they stand, sit, meet). It faces roughly back toward the reference camera (facing within 30° of the reverse of 'reference'), stands on the SAME side of every barrier as those characters — the same bank of a stream, the same side of a wall or fence — and 3–8 m behind the spot where they act, so an over-the-shoulder from it shows them, not the place across a barrier.\n" +
  "- When a PREVIOUS MAP is given for a location, its reference image is already rendered from it: keep every fixture and the 'reference' station exactly as given, and only re-place 'reverse' if it breaks the rule above.\n" +
  "- Never invent a fixture that the description does not name.";

const ASPECT_HFOV: Record<string, number> = { "16:9": 60, "9:16": 36, "1:1": 45, "4:3": 50, "3:4": 40, "21:9": 75 };

export function horizontalFov(aspectRatio: string | null) {
  return ASPECT_HFOV[aspectRatio ?? "16:9"] ?? 60;
}

const CENTRE_DEG = 10;

export type FixtureView = { name: string; side: "frame left" | "centre" | "frame right" | "not visible"; distance: number };

// Bearing relative to where the camera faces, positive = clockwise = frame right.
function relativeBearing(station: LayoutStation, f: LayoutFixture) {
  const bearing = (Math.atan2(f.x - station.x, f.y - station.y) * 180) / Math.PI;
  return ((bearing - station.facing + 540) % 360) - 180;
}

export function stationView(station: LayoutStation, fixtures: LayoutFixture[], hfov: number): FixtureView[] {
  return fixtures
    .map((f) => {
      const rel = relativeBearing(station, f);
      const distance = Math.round(Math.hypot(f.x - station.x, f.y - station.y));
      const side: FixtureView["side"] =
        Math.abs(rel) > hfov / 2 ? "not visible" : Math.abs(rel) <= CENTRE_DEG ? "centre" : rel < 0 ? "frame left" : "frame right";
      return { name: f.name, side, distance };
    })
    .sort((a, b) => Number(a.side === "not visible") - Number(b.side === "not visible") || a.distance - b.distance);
}

export function parseLayouts(raw: string): LocationLayout[] {
  const parsed = JSON.parse(raw) as { layouts?: LocationLayout[] };
  return (parsed.layouts ?? []).map((l) => ({
    location: l.location,
    fixtures: l.fixtures ?? [],
    stations: (l.stations ?? []).filter((s) => s.key === "reference" || s.key === "reverse"),
  }));
}

export function stationViewsText(layouts: LocationLayout[], aspectRatio: string | null) {
  const hfov = horizontalFov(aspectRatio);
  const blocks = layouts.map((layout) => {
    const lines = layout.stations.map((station) => {
      const views = stationView(station, layout.fixtures, hfov);
      const seen = views.filter((v) => v.side !== "not visible").map((v) => `${v.name} ${v.side} (${v.distance} m)`);
      const hidden = views.filter((v) => v.side === "not visible").map((v) => v.name);
      const label = station.key === "reverse" ? "reverse (no image — medium/close shots, these as soft background)" : station.key;
      return `- ${label}: ${seen.join("; ") || "no named fixture in frame"}${hidden.length ? `. Not visible: ${hidden.join(", ")}` : ""}.`;
    });
    return `${layout.location}\n${lines.join("\n")}`;
  });
  return (
    "STATION VIEWS (computed from each location's map — copy frame sides and visibility from here, never derive your own; " +
    "a fixture listed as not visible from a station must not appear in that station's shots; a tighter framing keeps only the fixtures nearest the centre of the frame):\n" +
    blocks.join("\n\n") +
    "\n\n"
  );
}

function sideList(views: FixtureView[], side: FixtureView["side"]) {
  return views.filter((v) => v.side === side).map((v) => `${v.name} (${v.distance} m)`).join(", ");
}

const COMPASS = ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"];

function compass(facing: number) {
  return COMPASS[Math.round((((facing % 360) + 360) % 360) / 45) % 8];
}

function viewLines(station: LayoutStation, fixtures: LayoutFixture[], hfov: number) {
  const views = stationView(station, fixtures, hfov);
  return [
    ["Frame left", sideList(views, "frame left")],
    ["Centre", sideList(views, "centre")],
    ["Frame right", sideList(views, "frame right")],
    ["Out of frame, do not show", sideList(views, "not visible")],
  ]
    .filter(([, list]) => list)
    .map(([label, list]) => `- ${label}: ${list}.`)
    .join("\n");
}

// Where the camera stands, against the nearest fixtures, so the image model
// knows which bank / side it is on — frame sides alone left it copying the
// reference's near-bank layout into the reverse.
function cameraPosition(station: LayoutStation, fixtures: LayoutFixture[]) {
  const near = fixtures
    .map((f) => ({ f, d: Math.hypot(station.x - f.x, station.y - f.y) }))
    .sort((a, b) => a.d - b.d)
    .slice(0, 3)
    .map(({ f, d }) => `${Math.round(d)} m ${compass((Math.atan2(station.x - f.x, station.y - f.y) * 180) / Math.PI)} of ${f.name}`);
  return near.length ? `The camera stands ${near.join(", ")}. ` : "";
}

const CLOSING = "Empty: no characters. No text, captions, labels, watermarks, or UI overlays anywhere in the image.";

// The location's first image, framed from the map's reference station so the
// picture and the computed sides agree from the start.
export function referencePlatePreset(station: LayoutStation, fixtures: LayoutFixture[], hfov: number) {
  return (
    "Location reference image: a fully rendered eye-level view of the finished place — one frame, normal perspective. " +
    `Camera: standing eye height, roughly 1.6 m above the ground, looking ${compass(station.facing)}. Keep the camera square to that direction — do not turn it to a diagonal. ` +
    cameraPosition(station, fixtures) +
    `What this view shows, nearest first — the sides and distances are exact, follow them and do not mirror them:\n${viewLines(station, fixtures, hfov)}\n` +
    "Render the place in the story's visual style, as photographed standing on the ground there. Lock time of day, colour palette, structures, prop placement and light direction — every later view of this location reuses them. " +
    CLOSING
  );
}
