import { describe, expect, it } from "vitest";
import { createJobQueue } from "./thumbnail-queue.ts";

/** A queue whose jobs finish only when the test says so. */
function controlled() {
  const started: string[] = [], finish: ((ok?: boolean) => void)[] = [], events: string[] = [];
  const queue = createJobQueue<string, string>((job) => {
    started.push(job);
    return new Promise((resolve, reject) => finish.push((ok = true) => ok ? resolve(`${job}!`) : reject(Error("no"))));
  }, { busy: () => events.push("busy"), idle: () => events.push("idle") });
  const settle = () => new Promise((resolve) => setTimeout(resolve));
  return { queue, started, events, settle, next: async (ok?: boolean) => { finish.shift()!(ok); await settle(); } };
}

describe("thumbnail queue", () => {
  it("runs one job at a time, visible ones first", async () => {
    const { queue, started, settle, next } = controlled();
    queue.add(() => "a", () => {});
    queue.add(() => "b", () => {});
    queue.add(() => "c", () => {}, true);
    await settle();
    expect(started).toEqual(["c"]);
    await next();
    await next();
    expect(started).toEqual(["c", "a", "b"]);
  });

  it("follows what becomes visible or leaves while others wait", async () => {
    const { queue, started, settle, next } = controlled();
    queue.add(() => "a", () => {}, true);
    const b = queue.add(() => "b", () => {}, true), c = queue.add(() => "c", () => {});
    await settle();
    b.setVisible(false);
    c.setVisible(true);
    await next();
    expect(started).toEqual(["a", "c"]);
  });

  it("never starts a cancelled job and never delivers one cancelled while it ran", async () => {
    const { queue, started, settle, next } = controlled(), delivered: unknown[] = [];
    const a = queue.add(() => "a", (result) => delivered.push(result)), b = queue.add(() => "b", (result) => delivered.push(result));
    queue.add(() => "c", (result) => delivered.push(result));
    await settle();
    a.cancel();
    b.cancel();
    await next();
    await next();
    expect(started).toEqual(["a", "c"]);
    expect(delivered).toEqual(["c!"]);
  });

  it("reports a failed job as null and goes on", async () => {
    const { queue, settle, next } = controlled(), delivered: unknown[] = [];
    queue.add(() => { throw Error("cannot be built"); }, (result) => delivered.push(result));
    queue.add(() => "b", (result) => delivered.push(result));
    queue.add(() => "c", (result) => delivered.push(result));
    await settle();
    await next(false);
    await next();
    expect(delivered).toEqual([null, null, "c!"]);
  });

  it("tells when it is busy and when nothing is left", async () => {
    const { queue, events, settle, next } = controlled();
    queue.add(() => "a", () => {});
    await settle();
    expect(events).toEqual(["busy"]);
    await next();
    expect(events).toEqual(["busy", "idle"]);
  });
});
