import type { CSSProperties } from "react";
import { CATEGORIES, type Category, type Product } from "./data";

// Floor-tape zones. The 23 categories share nine colours, the way a store groups its floor lines,
// so the home page reads as a few coloured areas instead of confetti. The colours themselves are
// CSS variables in index.css (--zone-fresh and so on), with lighter versions for dark mode.
export type ZoneId =
  | "fresh"
  | "meat"
  | "chilled"
  | "drinks"
  | "pantry"
  | "snacks"
  | "household"
  | "care"
  | "more";

const CATEGORY_ZONE: Record<string, ZoneId> = {
  "fresh-fruits": "fresh",
  "fresh-vegetables": "fresh",
  "meat-seafood": "meat",
  "dairy-eggs": "chilled",
  frozen: "chilled",
  beverages: "drinks",
  "instant-beverages": "drinks",
  "rice-noodles-grains": "pantry",
  "oil-condiments": "pantry",
  "seasoned-preserves": "pantry",
  "snacks-candies": "snacks",
  bakery: "snacks",
  "ready-to-eat": "snacks",
  "cleaning-laundry": "household",
  disposables: "household",
  "kitchen-dining": "household",
  "home-office": "household",
  "personal-care": "care",
  "health-medical": "care",
  "nursery-care": "care",
  "pet-supplies": "more",
  clothing: "more",
  "gift-box": "more",
};

const ZONE_ORDER: ZoneId[] = ["fresh", "meat", "chilled", "drinks", "pantry", "snacks", "household", "care", "more"];

export function zoneOfCategory(category: Category): ZoneId {
  return CATEGORY_ZONE[category.id] ?? "more";
}

/** Categories in floor order: grouped by zone, so lines of one colour sit together. */
export const CATEGORIES_BY_ZONE: Category[] = [...CATEGORIES].sort(
  (a, b) =>
    ZONE_ORDER.indexOf(zoneOfCategory(a)) - ZONE_ORDER.indexOf(zoneOfCategory(b)) ||
    CATEGORIES.indexOf(a) - CATEGORIES.indexOf(b)
);

export function categoryOfProduct(product: Product): Category | undefined {
  return CATEGORIES.find((c) => c.en === product.category_en || c.zh === product.category_zh);
}

export function zoneOfProduct(product: Product): ZoneId {
  const category = categoryOfProduct(product);
  return category ? zoneOfCategory(category) : "more";
}

/** Sets --zone for an element and everything inside it. */
export function zoneStyle(zone: ZoneId | null | undefined): CSSProperties | undefined {
  return zone ? ({ "--zone": `var(--zone-${zone})` } as CSSProperties) : undefined;
}

// The category you last opened, kept in memory only (nothing is stored on the device), so Home
// can show that line lit when you come back to it.
let lastCategoryId: string | null = null;

export function rememberCategory(id: string) {
  lastCategoryId = id;
}

export function lastCategory(): Category | undefined {
  return lastCategoryId ? CATEGORIES.find((c) => c.id === lastCategoryId) : undefined;
}
