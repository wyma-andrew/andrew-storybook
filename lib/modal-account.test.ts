import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { workerUrl } from "./modal-account";

describe("workerUrl", () => {
  beforeEach(() => {
    vi.stubEnv("MODAL_ACCOUNT", "");
    vi.stubEnv("ASR_WORKER_URL", "https://default.test");
    vi.stubEnv("ASR_WORKER_URL_ANDREW", "https://andrew.test");
  });
  afterEach(() => vi.unstubAllEnvs());

  it("uses the unsuffixed URL when no account is set", () => {
    expect(workerUrl("ASR_WORKER_URL")).toBe("https://default.test");
  });

  it("uses the selected account's URL, ignoring case", () => {
    vi.stubEnv("MODAL_ACCOUNT", "andrew");
    expect(workerUrl("ASR_WORKER_URL")).toBe("https://andrew.test");
  });

  it("does not fall back to another account", () => {
    vi.stubEnv("MODAL_ACCOUNT", "other");
    expect(workerUrl("ASR_WORKER_URL")).toBeUndefined();
  });
});
