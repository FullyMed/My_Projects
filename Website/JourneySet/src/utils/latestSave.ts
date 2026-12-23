interface Job<V> {
  /** What the server has. */
  saved: V;
  /** What the user wants, and what's on screen. */
  wanted: V;
}

/**
 * Saves a value that's already changed on screen. Quick clicks on the same item
 * are saved one after the other, so they can't arrive in the wrong order, and
 * only the last value is sent if several came in the meantime. When a save
 * fails, `undo` gets the last value the server has.
 */
export const createLatestSave = <V>(
  save: (id: string, value: V) => Promise<boolean>,
  undo: (id: string, value: V) => void
) => {
  const jobs = new Map<string, Job<V>>();

  /** Resolves to false when the change had to be undone. */
  return async (id: string, from: V, to: V): Promise<boolean> => {
    const running = jobs.get(id);
    if (running) {
      running.wanted = to;
      return true;
    }
    const job: Job<V> = { saved: from, wanted: to };
    jobs.set(id, job);
    let ok = true;
    while (ok && job.saved !== job.wanted) {
      const value = job.wanted;
      ok = await save(id, value);
      if (ok) job.saved = value;
    }
    jobs.delete(id);
    if (!ok) undo(id, job.saved);
    return ok;
  };
};
