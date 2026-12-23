import { defineConfig } from "vite";
import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { compileSpace, locationWarnings } from "../lib/production-3d/space.js";
const preview = process.env.PALACE_PREVIEW_PATH;
export default defineConfig({
  server: { host: "127.0.0.1", port: 4182, strictPort: true },
  plugins: [{
    name: "palace-smoke",
    configureServer(server) {
      server.middlewares.use("/__palace-smoke-space", async (_request, response) => {
        try {
          const raw = JSON.parse(await readFile("/tmp/studio-architecture-palace/analysis.json", "utf8"));
          const space = compileSpace(raw, "palace-validation", "Palace validation");
          const summary = {
            parts: space.parts.length,
            counts: Object.fromEntries([...new Set(space.parts.map(p => p.kind))].map(kind => [kind, space.parts.filter(p => p.kind === kind).length])),
            tilted: space.parts.filter(p => p.pitchDeg || p.rollDeg).map(p => ({ name: p.name, pitchDeg: p.pitchDeg, rollDeg: p.rollDeg })),
            review: space.architectureReview,
            warnings: locationWarnings(space),
            lighting: space.lighting,
            background: "#" + space.background.toString(16).padStart(6, "0"),
            camera: space.analysisCamera,
          };
          await writeFile("/tmp/studio-architecture-palace/compiled.json", JSON.stringify(space, null, 2));
          await writeFile("/tmp/studio-architecture-palace/summary.json", JSON.stringify(summary, null, 2));
          response.setHeader("Content-Type", "application/json");
          response.end(JSON.stringify(space));
        } catch (error) { response.statusCode = 500; response.end(String(error)); }
      });
      server.middlewares.use("/__palace-smoke-preview", (request, response) => {
        const chunks = [];
        request.on("data", chunk => chunks.push(chunk));
        request.on("end", async () => {
          try {
            const data = Buffer.concat(chunks).toString();
            if (!data.startsWith("data:image/png;base64,")) throw Error("Not a PNG");
            await writeFile(resolve(preview), Buffer.from(data.split(",")[1], "base64"));
            response.end("ok");
          } catch (error) { response.statusCode = 500; response.end(String(error)); }
        });
      });
    },
  }],
});
