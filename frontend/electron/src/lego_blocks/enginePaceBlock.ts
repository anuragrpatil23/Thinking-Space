// One line of work for one website: one request at a time, a rest after each, and what
// the person is waiting on ahead of what runs in the background.
import type { EnginePaceBlock, EnginePaceOptionsBlock } from './engineTypesBlock';

interface JobBlock {
  run: () => Promise<unknown>;
  resolve: (value: unknown) => void;
  reject: (reason: unknown) => void;
  urgent: boolean;
}

export function createEnginePaceBlock(gapMs: number, { limitMs, limitMessage = 'It did not answer in time.' }: EnginePaceOptionsBlock = {}): EnginePaceBlock {
  const jobs: JobBlock[] = [];
  let lastAt = 0;
  let working = false;

  const within = (run: () => Promise<unknown>): Promise<unknown> => {
    if (!limitMs) return run();
    let timer: ReturnType<typeof setTimeout>;
    return Promise.race([
      run(),
      new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(limitMessage)), limitMs); }),
    ]).finally(() => clearTimeout(timer));
  };

  async function pump(): Promise<void> {
    if (working) return;
    working = true;
    for (let job = jobs.shift(); job; job = jobs.shift()) {
      const wait = lastAt + gapMs - Date.now();
      if (wait > 0) await new Promise(r => setTimeout(r, wait));
      try {
        job.resolve(await within(job.run));
      } catch (error) {
        job.reject(error);
      }
      lastAt = Date.now();
    }
    working = false;
  }

  return <T>(work: () => Promise<T>, urgent = false) => new Promise<T>((resolve, reject) => {
    const job: JobBlock = { run: work, resolve: resolve as (value: unknown) => void, reject, urgent };
    const at = urgent ? jobs.findIndex(waiting => !waiting.urgent) : -1;
    if (at === -1) jobs.push(job);
    else jobs.splice(at, 0, job);
    void pump();
  });
}
