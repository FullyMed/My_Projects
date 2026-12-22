import { PRODUCTS, type Product } from "./data";
import { categoryOfProduct, zoneOfCategory, type ZoneId } from "./zones";

// A demo floor plan, drawn for this app. It is NOT the real layout of any PX Mart branch: it only
// gives the demo aisle numbers somewhere to sit. Every page that shows it says so.
//
// Coordinates are SVG user units in a 360 x 480 plan. Aisles 1 to 11 have a place; an aisle is
// only coloured and named when the chosen branch has products with that aisle number.

export const PLAN_W = 360;
export const PLAN_H = 480;

export type Block = { x: number; y: number; w: number; h: number };

type AisleShape = {
  block: Block;
  /** Where the route ends: the spot you stand to shop this aisle. */
  stand: { x: number; y: number };
  /** Where the route leaves the main walkway (y = WALKWAY_Y). */
  turn: number;
};

export const ENTRANCE = { x: 60, y: 466 };
export const WALKWAY_Y = 300;

const gondola = (x: number, walkX: number): AisleShape => ({
  block: { x, y: 84, w: 22, h: 196 },
  stand: { x: walkX, y: 182 },
  turn: walkX,
});

export const AISLE_SHAPES: Record<string, AisleShape> = {
  "1": { block: { x: 118, y: 322, w: 88, h: 36 }, stand: { x: 162, y: 312 }, turn: 162 },
  "2": { block: { x: 226, y: 322, w: 88, h: 36 }, stand: { x: 270, y: 312 }, turn: 270 },
  "3": gondola(46, 28),
  "4": gondola(88, 78),
  "5": gondola(130, 120),
  "6": gondola(172, 162),
  "7": gondola(214, 204),
  "8": gondola(256, 246),
  "9": { block: { x: 310, y: 70, w: 24, h: 214 }, stand: { x: 294, y: 180 }, turn: 294 },
  "10": { block: { x: 188, y: 26, w: 144, h: 24 }, stand: { x: 246, y: 66 }, turn: 246 },
  "11": { block: { x: 28, y: 26, w: 150, h: 24 }, stand: { x: 120, y: 66 }, turn: 120 },
};

export const AISLE_NUMBERS = Object.keys(AISLE_SHAPES);

export const CHECKOUTS: Block[] = [
  { x: 204, y: 404, w: 30, h: 20 },
  { x: 250, y: 404, w: 30, h: 20 },
  { x: 296, y: 404, w: 30, h: 20 },
];

/** The route from the entrance: up to the main walkway, along it, then into the aisle. */
export function routePath(aisle: string): string | null {
  const shape = AISLE_SHAPES[aisle];
  if (!shape) return null;
  const { x: ex, y: ey } = ENTRANCE;
  return `M ${ex} ${ey} L ${ex} ${WALKWAY_Y} L ${shape.turn} ${WALKWAY_Y} L ${shape.stand.x} ${shape.stand.y}`;
}

export type AisleInfo = {
  aisle: string;
  sectionEn: string;
  sectionZh: string;
  zone: ZoneId;
  products: Product[];
};

const cache = new Map<string, AisleInfo[]>();

/** The aisles a branch has data for, in aisle order. Built from the products, never guessed. */
export function aislesForStore(storeId: string): AisleInfo[] {
  const cached = cache.get(storeId);
  if (cached) return cached;

  const byAisle = new Map<string, Product[]>();
  for (const product of PRODUCTS) {
    const loc = product.locationsByStore[storeId];
    if (!loc || !AISLE_SHAPES[loc.aisle]) continue;
    const list = byAisle.get(loc.aisle) ?? [];
    list.push(product);
    byAisle.set(loc.aisle, list);
  }

  const result = [...byAisle.entries()]
    .sort(([a], [b]) => Number(a) - Number(b))
    .map(([aisle, products]) => {
      const sections = (key: "section_en" | "section_zh") =>
        [...new Set(products.map((p) => p.locationsByStore[storeId][key]))];
      // The aisle takes the colour of the category most of its products belong to.
      const zoneCount = new Map<ZoneId, number>();
      for (const p of products) {
        const category = categoryOfProduct(p);
        const zone = category ? zoneOfCategory(category) : "more";
        zoneCount.set(zone, (zoneCount.get(zone) ?? 0) + 1);
      }
      const zone = [...zoneCount.entries()].sort((a, b) => b[1] - a[1])[0][0];
      return {
        aisle,
        sectionEn: sections("section_en").join(" & "),
        sectionZh: sections("section_zh").join("、"),
        zone,
        products,
      };
    });

  cache.set(storeId, result);
  return result;
}

/** How many products have aisle info in a branch. */
export function productsWithAisles(storeId: string): number {
  return aislesForStore(storeId).reduce((sum, a) => sum + a.products.length, 0);
}
