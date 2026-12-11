/** A site-wide notice shown above every page (rendered in app/layout.tsx).
 *
 * Added 2026-12-11 because the API on Cloud Run is off until Google Cloud
 * billing is upgraded, so the dashboard can't load or save anything. To take
 * the notice down, set SERVICE_NOTICE to null; nothing else needs changing.
 * Keep the text true: don't promise a date or claim more than we know. */
const SERVICE_NOTICE: string | null =
  "Talent AI is paused for now, so the dashboard can't load or save your jobs and candidates. We'll switch it back on as soon as we can.";

export function ServiceNotice() {
  if (!SERVICE_NOTICE) return null;
  return (
    <aside
      aria-label="Service notice"
      className="border-b border-border bg-surface-hover px-4 py-3 sm:px-6"
    >
      <p className="mx-auto flex max-w-5xl items-start gap-2 text-sm text-foreground">
        <svg
          aria-hidden="true"
          viewBox="0 0 20 20"
          fill="currentColor"
          className="mt-0.5 h-4 w-4 shrink-0 text-accent"
        >
          <path
            fillRule="evenodd"
            d="M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0Zm-7-4a1 1 0 1 1-2 0 1 1 0 0 1 2 0ZM9 9a.75.75 0 0 0 0 1.5h.25v3.25a.75.75 0 0 0 1.5 0V9.75A.75.75 0 0 0 10 9H9Z"
            clipRule="evenodd"
          />
        </svg>
        <span>{SERVICE_NOTICE}</span>
      </p>
    </aside>
  );
}
