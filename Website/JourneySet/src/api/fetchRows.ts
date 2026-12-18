import { supabase } from '../utils/supabaseClient';

/** What a read returns: the rows, and whether they're only this browser's offline copy. */
export interface Loaded<T> {
  items: T[];
  fromCache: boolean;
}

/** Supabase cuts every response off at 1000 rows, with no error. */
const PAGE_SIZE = 1000;

/** After this long a read gives up and the offline copy is shown instead. */
const READ_TIMEOUT_MS = 10000;

/**
 * Supabase falls back to the anonymous key when the sign-in can't be renewed.
 * Row Level Security then answers "no rows" instead of an error, which would
 * look like an empty account (and a delete would look like it worked).
 */
export const requireSession = async () => {
  const { data } = await supabase.auth.getSession();
  if (!data.session) throw new Error('No valid session');
};

/** Waits for `work`, but gives up with an error after `ms`. */
export const withTimeout = async <T>(work: Promise<T>, ms: number): Promise<T> => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('Timed out')), ms);
  });
  try {
    return await Promise.race([work, timeout]);
  } finally {
    clearTimeout(timer);
  }
};

/** Reads every row, a page at a time. The query needs a fixed order (end it with `id`). */
export const fetchAllRows = async <Row>(
  getPage: (from: number, to: number) => PromiseLike<{ data: Row[] | null; error: unknown }>
): Promise<Row[]> => {
  // No point waiting when the browser already knows it's offline.
  if (navigator.onLine === false) throw new Error('Offline');

  const read = async () => {
    await requireSession();
    const rows: Row[] = [];
    for (;;) {
      const { data, error } = await getPage(rows.length, rows.length + PAGE_SIZE - 1);
      if (error) throw error;
      rows.push(...(data ?? []));
      if (!data || data.length < PAGE_SIZE) return rows;
    }
  };

  return withTimeout(read(), READ_TIMEOUT_MS);
};
