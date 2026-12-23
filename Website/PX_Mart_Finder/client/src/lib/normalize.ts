/** Longest search the boxes and the URL accept. The longest product name is 71 characters. */
export const MAX_QUERY_LENGTH = 100;

/**
 * Full-width letters (ｍｉｌｋ, typed with a Chinese keyboard) become normal ones, accents and
 * apostrophes are dropped (phones type a curly one, so "Lay’s" didn't find "Lay's"), 臺 and 台 count
 * as the same character, and spaces are tidied. The same search then always gives the same results.
 */
export function normalizeSearchText(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .normalize("NFKC")
    .replace(/['’‘ʼ`´]/g, "")
    .replace(/臺/g, "台")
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

/**
 * The shelf as people say it. The data has numbers and letters, but also "Refrigerated" and
 * "Freezer 1", which read badly after the word "Shelf" and were never translated.
 */
export function shelfLabel(shelf: string, language: "en" | "zh"): string {
  if (shelf === "Refrigerated") return language === "en" ? "Fridge" : "冷藏櫃";
  const freezer = shelf.match(/^Freezer (\d+)$/);
  if (freezer) return language === "en" ? shelf : `冷凍櫃 ${freezer[1]}`;
  return `${language === "en" ? "Shelf" : "貨架"} ${shelf}`;
}
