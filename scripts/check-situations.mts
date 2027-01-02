import { spawn } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { availableParallelism } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";

// SOURCE lets the same checks run on another copy of the engine.
const repo = resolve(process.env.SOURCE || join(import.meta.dirname, ".."));
const [output, count = "700", worker] = process.argv.slice(2);
if (!output) throw Error("Usage: node scripts/check-situations.mts <output folder> [number of situations]");
const bundle = join(output, "situations.mjs"), total = Number(count), workers = Math.max(1, availableParallelism() - 2);

if (worker !== undefined) {
  const { situation, faults } = await import(pathToFileURL(resolve(bundle)).href);
  const rows = [];
  for (let seed = Number(worker); seed < total; seed += workers) {
    const started = Date.now(), item = situation(seed);
    rows.push({ seed, place: item.place, actors: item.scene.actors, shot: item.shot, faults: faults(item), ms: Date.now() - started });
  }
  await writeFile(join(output, `part-${worker}.json`), JSON.stringify(rows));
} else {
  await mkdir(output, { recursive: true });
  await build({ entryPoints: [join(repo, "lib/production-3d/situations.js")], bundle: true, platform: "node", format: "esm", outfile: bundle, logLevel: "error", alias: { "@": repo } });
  await Promise.all(Array.from({ length: workers }, (_, index) => new Promise<void>((done, fail) => {
    spawn(process.execPath, [import.meta.filename, output, count, String(index)], { stdio: "inherit" }).once("close", (code) => code ? fail(Error(`Worker ${index} failed.`)) : done());
  })));
  const rows = (await Promise.all(Array.from({ length: workers }, async (_, index) => JSON.parse(await readFile(join(output, `part-${index}.json`), "utf8"))))).flat().sort((a, b) => a.seed - b.seed);
  await writeFile(join(output, "situations.json"), JSON.stringify(rows, null, 1));
  const groups = new Map<string, number[]>();
  for (const { seed, faults } of rows) for (const rule of new Set<string>(faults.map((fault: { rule: string }) => fault.rule))) groups.set(rule, [...groups.get(rule) ?? [], seed]);
  console.log(`${rows.length} situations, ${rows.filter((row) => row.faults.length).length} with a fault, slowest ${Math.max(...rows.map((row) => row.ms))} ms`);
  for (const [rule, seeds] of [...groups].sort((a, b) => b[1].length - a[1].length)) console.log(`${String(seeds.length).padStart(4)}  ${rule}  e.g. ${seeds.slice(0, 6).join(", ")}`);
}
