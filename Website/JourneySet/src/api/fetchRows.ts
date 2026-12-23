import { supabase } from '../utils/supabaseClient';
import { withTimeout } from '../utils/withTimeout';

/** What a read returns: the rows, and whether they're only this browser's offline copy. */
export interface Loaded<T> {
  items: T[];
  fromCache: boolean;
  /** Something to tell the user, although the rows loaded. */
  warning?: string;
}

/** Supabase cuts every response off at 1000 rows, with no error. */
const PAGE_SIZE = 1000;

/** After this long a read gives up and the offline copy is shown instead. */
const READ_TIMEOUT_MS = 10000;

/** After this long a write gives up, and the page says that it couldn't save. */
const WRITE_TIMEOUT_MS = 10000;

/**
 * Supabase falls back to the anonymous key when the sign-in can't be renewed.
 * Row Level Security then answers "no rows" instead of an error, which would
 * look like an empty account (and a delete would look like it worked).
 */
export const requireSession = async () => {
  const { data } = await supabase.auth.getSession();
  if (!data.session) throw new Error('No valid session');
};

/** No point waiting when the browser already knows it's offline. */
const requireNetwork = () => {
  if (navigator.onLine === false) throw new Error('Offline');
};

const openWrites = new Set<Promise<unknown>>();
let writeCount = 0;

const writesSettled = async () => {
  while (openWrites.size > 0) await Promise.allSettled([...openWrites]);
};

/**
 * Sends one change to the server. Throws when it fails or takes too long; the
 * request is stopped then. Pass the signal on to the query.
 */
export const write = <Row>(
  send: (signal: AbortSignal) => PromiseLike<{ data: Row; error: null } | { data: null; error: unknown }>
): Promise<Row> => {
  const run = async () => {
    requireNetwork();
    const controller = new AbortController();
    const work = async () => {
      await requireSession();
      const { data, error } = await send(controller.signal);
      if (error) throw error;
      return data as Row;
    };
    try {
      return await withTimeout(work(), WRITE_TIMEOUT_MS);
    } catch (err) {
      controller.abort();
      throw err;
    }
  };
  writeCount += 1;
  const job = run();
  openWrites.add(job);
  const done = () => openWrites.delete(job);
  job.then(done, done);
  return job;
};

/**
 * Reads every row, a page at a time. The query needs a fixed order (end it with `id`).
 *
 * A read that overlaps with a write could miss it, and the new task would vanish
 * from the screen although it was saved. So a read waits for open writes, and
 * starts again if one was sent in the meantime.
 */
export const fetchAllRows = async <Row>(
  getPage: (from: number, to: number) => PromiseLike<{ data: Row[] | null; error: unknown }>
): Promise<Row[]> => {
  requireNetwork();

  const readOnce = async () => {
    const rows: Row[] = [];
    for (;;) {
      const { data, error } = await getPage(rows.length, rows.length + PAGE_SIZE - 1);
      if (error) throw error;
      rows.push(...(data ?? []));
      if (!data || data.length < PAGE_SIZE) return rows;
    }
  };

  const read = async () => {
    await requireSession();
    for (;;) {
      await writesSettled();
      const before = writeCount;
      const rows = await readOnce();
      if (writeCount === before) return rows;
    }
  };

  return withTimeout(read(), READ_TIMEOUT_MS);
};
