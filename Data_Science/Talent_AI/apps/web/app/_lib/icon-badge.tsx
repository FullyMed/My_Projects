/** Shared visual for every generated app icon (favicon, apple-icon,
 * manifest icons) -- one place so the mark stays identical across sizes.
 * The same drawing is `Logo` in components/ui.tsx; change both together.
 * Underscore-prefixed folder = a Next.js "private folder", excluded from
 * routing, so this can't accidentally become its own route. */
export function IconBadge({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32">
      <rect width="32" height="32" rx="6" fill="#15171c" />
      <path d="M13.4 12h5.2v14h-5.2z" fill="#ffffff" />
      <path d="M5.6 7.4 26 6l.8 6.2L6.2 13.6z" fill="#f8ec3e" />
    </svg>
  );
}
