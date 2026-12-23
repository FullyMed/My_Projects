import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { load, readJson, root } from "./load.mjs";

const { translations } = await load("client/src/lib/i18n.ts");
const { shelfLabel } = await load("client/src/lib/normalize.ts");
const products = readJson("client/src/data/products.json");
const categories = readJson("client/src/data/categories.json");

/** The problems, a few at a time, so a failure says what to fix. */
const none = (bad) => assert.deepEqual(bad.slice(0, 10), []);

test("every product has an id of its own, both names and a brand", () => {
  const ids = products.map((p) => p.id);
  assert.equal(new Set(ids).size, ids.length);
  none(products.filter((p) => ![p.id, p.product_name_en, p.product_name_zh, p.brand].every((v) => v?.trim() === v && v)));
  none(products.filter((p) => !Array.isArray(p.keywords)).map((p) => p.id));
});

test("every product is in a category and subcategory that exist, in both languages", () => {
  none(
    products
      .filter((p) => {
        const c = categories.find((c) => c.en === p.category_en && c.zh === p.category_zh);
        return !c?.subCategories.some((s) => s.en === p.sub_category_en && s.zh === p.sub_category_zh);
      })
      .map((p) => p.id)
  );
});

test("every photo exists, with the same capital letters (the web server is strict, Windows isn't)", () => {
  const folders = new Map();
  const exists = (path) => {
    const folder = path.slice(0, path.lastIndexOf("/"));
    if (!folders.has(folder)) folders.set(folder, new Set(readdirSync(`${root}client/public${folder}`)));
    return folders.get(folder).has(path.slice(folder.length + 1));
  };
  none(
    products
      .map((p) => p.image_url)
      .filter((url) => !url.startsWith("https://images.unsplash.com/") && !exists(decodeURIComponent(url)))
  );
});

test("one brand has one spelling", () => {
  const spellings = new Map();
  for (const { brand } of products) {
    const key = brand.toLowerCase().normalize("NFKD").replace(/[^\p{L}\p{N}]/gu, "");
    spellings.set(key, (spellings.get(key) ?? new Set()).add(brand));
  }
  none([...spellings.values()].filter((s) => s.size > 1).map((s) => [...s]));
});

test("every shelf in the data has a Chinese label", () => {
  const shelves = new Set(products.flatMap((p) => Object.values(p.locationsByStore).map((l) => l.shelf)));
  none([...shelves].filter((s) => s.length > 2 && !/^冷/.test(shelfLabel(s, "zh"))));
});

test("English and Chinese have the same strings, and follow the writing rules", () => {
  assert.deepEqual(Object.keys(translations.en).sort(), Object.keys(translations.zh).sort());
  const all = Object.entries({ ...translations.en, ...Object.fromEntries(Object.entries(translations.zh).map(([k, v]) => [k + " (zh)", v])) });
  none(all.filter(([, text]) => !text.trim() || /[—–]|您/.test(text)).map(([key]) => key));
});

test("no string is left unused", () => {
  const files = readdirSync(`${root}client/src`, { recursive: true, withFileTypes: true })
    .filter((f) => f.isFile() && /\.tsx?$/.test(f.name) && f.name !== "i18n.ts")
    .map((f) => readFileSync(`${f.parentPath}/${f.name}`, "utf8"))
    .join("\n");
  none(Object.keys(translations.en).filter((key) => !new RegExp(`\\b${key}\\b`).test(files)));
});
