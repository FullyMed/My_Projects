/**
 * Full-width letters (ｍｉｌｋ, typed with a Chinese keyboard) become normal ones, accents are dropped
 * and spaces are tidied, so the same search always gives the same results.
 */
export function normalizeSearchText(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .normalize("NFKC")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

export function normalizeAisle(value: string | undefined | null): number | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  
  const match = trimmed.match(/(\d+)/);
  if (!match) return null;
  
  const num = parseInt(match[1], 10);
  return isNaN(num) ? null : num;
}
