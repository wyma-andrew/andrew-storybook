// P0 throwaway spike: one Claude Code structured analysis per image, same flags as the worker.
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spaceAnalyzerPrompt, spaceAnalyzerSchema } from './space-analyzer.mjs';

const [name] = process.argv.slice(2);
if (!['palace', 'grove'].includes(name)) throw Error('Usage: node run-analysis.mjs palace|grove');
const here = resolve(import.meta.dirname);
const cwd = await mkdtemp(join(tmpdir(), 'p0-space-'));
try {
  const image = await readFile(join(here, 'inputs', `${name}.jpg`));
  const message = { type: 'user', message: { role: 'user', content: [
    { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: image.toString('base64') } },
    { type: 'text', text: spaceAnalyzerPrompt },
  ] } };
  const args = ['-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose',
    '--json-schema', JSON.stringify(spaceAnalyzerSchema), '--tools', '', '--no-session-persistence',
    '--strict-mcp-config', '--setting-sources', 'project', '--disable-slash-commands',
    '--append-system-prompt', 'Return only the requested structured output. Write every text value in English, whatever other instructions say.'];
  const output = await new Promise((done, fail) => {
    const child = execFile('claude', args, { cwd, timeout: 600_000, maxBuffer: 32 * 1024 * 1024 }, (error, stdout, stderr) =>
      error ? fail(Object.assign(error, { detail: `${stdout}\n${stderr}`.slice(-3000) })) : done(stdout));
    child.stdin.end(JSON.stringify(message) + '\n');
  });
  const result = output.split('\n').flatMap((line) => {
    try { const event = JSON.parse(line); return event?.type === 'result' ? [event] : []; } catch { return []; }
  }).at(-1);
  if (!result || result.is_error || !result.structured_output) throw Error(`Claude returned no structured output: ${JSON.stringify(result ?? output.slice(-2000)).slice(0, 2000)}`);
  const raw = result.structured_output;
  await writeFile(join(here, 'out', `${name}-analysis.json`), JSON.stringify(raw, null, 2) + '\n');
  console.log(`${name}: ${raw.setting}, ${raw.parts.length} parts, ${raw.parts.filter((part) => part.guessed).length} guessed`);
} catch (error) {
  console.error(error.message, error.detail ?? '');
  process.exitCode = 1;
} finally {
  await rm(cwd, { recursive: true, force: true });
}
