type Request<Job, Result> = { job: () => Job; done: (result: Result | null) => void; visible: boolean };

/** Runs one job at a time: visible ones first, the rest in the order they were asked for. A failed job gives `null`. */
export function createJobQueue<Job, Result>(run: (job: Job) => Promise<Result | null>, { busy = () => {}, idle = () => {} } = {}) {
  const waiting = new Set<Request<Job, Result>>();
  const cancelled = new WeakSet<Request<Job, Result>>();
  let running = false;

  async function work() {
    if (running) return;
    running = true;
    busy();
    // Requests made together are all known before the first is chosen.
    await Promise.resolve();
    while (waiting.size) {
      const next = [...waiting].find((request) => request.visible) ?? [...waiting][0];
      waiting.delete(next);
      let result: Result | null = null;
      try { result = await run(next.job()); } catch { /* `null` tells the caller. */ }
      if (!cancelled.has(next)) next.done(result);
    }
    running = false;
    idle();
  }

  return {
    /** `job` is built only when its turn comes. After `cancel`, `done` is never called. */
    add(job: () => Job, done: (result: Result | null) => void, visible = false) {
      const request = { job, done, visible };
      waiting.add(request);
      void work();
      return {
        setVisible(value: boolean) { request.visible = value; },
        cancel() { waiting.delete(request); cancelled.add(request); },
      };
    },
  };
}
