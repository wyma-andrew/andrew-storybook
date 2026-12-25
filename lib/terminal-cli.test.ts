import { expect, it } from "vitest";
import { parseSavedCli } from "./terminal-cli";

it("reads a saved Terminal CLI choice and drops invalid settings", () => {
  const claude = { model: "opus", effort: "high" };
  expect(parseSavedCli({ provider: "claude", settings: { claude } })).toEqual({ provider: "claude", settings: { claude } });
  expect(parseSavedCli({ provider: "claude", settings: { claude, codex: { model: "--flag", effort: "high" } } })).toEqual({ provider: "claude", settings: { claude } });
  expect(parseSavedCli({ provider: "codex", settings: null })).toEqual({ provider: "codex", settings: {} });
  for (const value of [null, undefined, {}, { provider: "bash", settings: {} }]) expect(parseSavedCli(value)).toBeNull();
});
