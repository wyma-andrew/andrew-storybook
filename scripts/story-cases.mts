import { writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

const TIMEOUT_MS = 300_000;
const [projectId, output] = process.argv.slice(2);
if (!/^[\da-f-]{36}$/i.test(projectId ?? "") || !output) throw Error("Usage: node scripts/story-cases.mts <project id> <output file.json>");

type Production = {
  characters: { id: string; name: string }[];
  props: object[];
  locations: { id: string; name: string; versions: { id: string; space: object }[] }[];
  scenes: { locationId: string; versionId: string; lighting: string; actors: object[]; shots: { type: string }[] }[];
};

function casesOf({ characters, props, locations, scenes }: Production) {
  const spaces: Record<string, object> = {};
  const cases = scenes.flatMap((scene, index) => {
    const location = locations.find((item) => item.id === scene.locationId);
    const version = location?.versions.find((item) => item.id === scene.versionId);
    if (!location || !version) return [];
    spaces[version.id] = version.space;
    return scene.shots.map((shot, number) => ({
      name: `${location.name} ${shot.type}`, from: `story S${index + 1}.${number + 1}`, spaceId: version.id,
      scene: { lighting: scene.lighting, actors: scene.actors }, shot, characters: characters.map(({ id, name }) => ({ id, name })), props,
    }));
  });
  return { spaces, cases };
}

// The page is signed in, so the plan is read with the user's own access and no key is needed here.
const server = createServer(async (request, response) => {
  response.setHeader("access-control-allow-origin", "http://localhost:3000");
  if (request.method !== "POST") return response.end();
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(chunk);
  try {
    const result = casesOf(JSON.parse(Buffer.concat(chunks).toString()));
    await writeFile(output, JSON.stringify(result));
    response.end(`${result.cases.length} shots`);
    console.log(`${result.cases.length} shots written to ${output}`);
  } catch (error) {
    response.statusCode = 400;
    response.end(String(error));
    console.error(error);
    process.exitCode = 1;
  }
  clearTimeout(timer);
  server.close();
  server.closeIdleConnections();
});
const timer = setTimeout(() => { console.error("No plan arrived."); process.exit(1); }, TIMEOUT_MS);
server.listen(0, "127.0.0.1", () => {
  const { port } = server.address() as AddressInfo;
  console.log(`fetch("/api/visual-continuity/projects/${projectId}").then(r => r.json()).then(r => fetch("http://127.0.0.1:${port}/", { method: "POST", body: JSON.stringify((r.project ?? r.data ?? r).state.production) })).then(r => r.text())`);
});
