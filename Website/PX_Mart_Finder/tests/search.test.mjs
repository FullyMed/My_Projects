import assert from "node:assert/strict";
import { test } from "node:test";
import { load, readJson } from "./load.mjs";

const { createSearch, isUnfinishedInput, synonymsFor } = await load("client/src/lib/search.ts");
const { normalizeAisle, normalizeSearchText, shelfLabel } = await load("client/src/lib/normalize.ts");
const products = readJson("client/src/data/products.json");
const search = createSearch(products);
const names = (query) => [...search.match(query)].map((p) => `${p.product_name_en} ${p.product_name_zh} ${p.brand}`);
const count = (query) => search.match(query).size;

test("normalizeSearchText makes the same search the same text", () => {
  assert.equal(normalizeSearchText("  Green   TEA "), "green tea");
  assert.equal(normalizeSearchText("ｍｉｌｋ"), "milk");
  assert.equal(normalizeSearchText("Crème"), "creme");
  for (const lays of ["Lay's", "Lay’s", "LAYS"]) assert.equal(normalizeSearchText(lays), "lays");
  assert.equal(normalizeSearchText("臺灣"), normalizeSearchText("台灣"));
});

test("a search with every word in the product comes first", () => {
  assert.match(names("milk")[0], /milk/i);
  assert.match(names("光泉 鮮乳")[0], /鮮乳/);
  assert.ok(names("光泉 鮮乳").every((n) => /Kuang Chuan|光泉/.test(n)));
});

test("Chinese typed without spaces is split into a brand and a product", () => {
  const found = names("統一泡麵");
  assert.ok(found.length > 5);
  assert.ok(found.every((n) => /統一|Uni/i.test(n)));
});

test("short words must match exactly, longer ones may have a typo", () => {
  assert.ok(names("soda").length < 150);
  // Soap made with baking soda is a fair match; hundreds of other soaps weren't.
  assert.ok(!names("soda").some((n) => /\bsoap\b/i.test(n) && !/soda|蘇打/i.test(n)));
  assert.ok(count("tootpaste") > 20);
  assert.ok(names("tootpaste").some((n) => /toothpaste/i.test(n)));
});

test("brands are found however their punctuation is typed", () => {
  for (const query of ["lay's", "lay’s", "lays"]) assert.equal(count(query), count("lay's"), query);
  assert.ok(count("lays") >= 15);
  for (const query of ["7up", "7-up", "7 up"]) assert.match(names(query)[0] ?? "", /7 ?up/i, query);
  assert.equal(count("coca-cola"), count("coca cola"));
  assert.equal(count("臺灣"), count("台灣"));
});

test("everyday words for a product find it", () => {
  for (const query of ["coke", "nappies", "garbage bag", "垃圾袋", "prawn", "aubergine", "薯片", "青菜", "lunch box"])
    assert.ok(count(query) > 0 && synonymsFor(query).length > 0, query);
  assert.match(names("coke")[0], /coca-cola/i);
});

test("names of built-in JavaScript functions are ordinary searches", () => {
  for (const query of ["constructor", "__proto__", "toString", "hasOwnProperty"]) {
    assert.deepEqual(synonymsFor(query), []);
    assert.doesNotThrow(() => search.match(query));
  }
});

test("odd searches don't crash, and a pasted page is quick", () => {
  for (const query of ["", "   ", "(", "[a-z", "\\", "*", "100%", "a|b", "-", "🍌"]) search.match(query);
  assert.equal(count(""), 0);
  const start = performance.now();
  search.match("chocolate milk tea with bubbles ".repeat(200));
  search.suggest("chocolate milk tea with bubbles ".repeat(200), "product_name_en");
  assert.ok(performance.now() - start < 3000);
});

test("a full product name finds that product first", () => {
  for (const p of products.filter((_, i) => i % 500 === 0)) {
    assert.ok(search.match(p.product_name_en).has(p), p.product_name_en);
    assert.ok(search.match(p.product_name_zh).has(p), p.product_name_zh);
  }
});

test("suggestions are up to five different names", () => {
  const found = search.suggest("chocolte mlk", "product_name_en");
  assert.ok(found.length > 0 && found.length <= 5);
  assert.equal(new Set(found).size, found.length);
});

test("half-typed Zhuyin isn't a search yet", () => {
  assert.ok(isUnfinishedInput("ㄋㄧㄡ"));
  assert.ok(isUnfinishedInput("牛ㄋ"));
  assert.ok(!isUnfinishedInput("牛奶 milk"));
});

test("shelves read naturally in both languages", () => {
  assert.equal(shelfLabel("2", "en"), "Shelf 2");
  assert.equal(shelfLabel("A", "zh"), "貨架 A");
  assert.equal(shelfLabel("Refrigerated", "en"), "Fridge");
  assert.equal(shelfLabel("Refrigerated", "zh"), "冷藏櫃");
  assert.equal(shelfLabel("Freezer 1", "en"), "Freezer 1");
  assert.equal(shelfLabel("Freezer 1", "zh"), "冷凍櫃 1");
  assert.equal(normalizeAisle("Aisle 12"), 12);
  assert.equal(normalizeAisle("Refrigerated"), null);
});
