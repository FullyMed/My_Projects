import Fuse from "fuse.js";
import type { Product } from "./data";
import { MAX_QUERY_LENGTH, normalizeSearchText } from "./normalize";

// Fuzzy matching gets slow with every extra letter (a pasted paragraph froze the page for 40s), and
// a long search is a pasted product name, which the plain word match finds anyway.
const MAX_FUZZY_LENGTH = 32;

const SEARCH_KEYS = [
  "product_name_en",
  "product_name_zh",
  "brand",
  "category_en",
  "category_zh",
  "sub_category_en",
  "sub_category_zh",
  "keywords",
] as const;

// A Map, not an object: looking up "constructor" on an object finds a built-in function, and
// searching for that word crashed the page.
const SYNONYMS = new Map<string, string[]>([
  ["tissue", ["toilet paper", "napkin", "facial tissue", "衛生紙", "面紙", "紙巾"]],
  ["衛生紙", ["面紙", "紙巾", "tissue", "toilet paper"]],
  ["milk tea", ["latte", "tea with milk", "奶茶", "鮮奶茶"]],
  ["奶茶", ["鮮奶茶", "milk tea"]],
  ["soda", ["coke", "soft drink", "carbonated", "汽水", "可樂"]],
  ["汽水", ["可樂", "soda", "coke"]],
  ["noodles", ["ramen", "pasta", "instant noodles", "麵", "泡麵", "拉麵"]],
  ["麵", ["泡麵", "拉麵", "noodles"]],
  ["snacks", ["chips", "cookies", "crackers", "零食", "餅乾"]],
  ["零食", ["餅乾", "snacks"]],
  ["fruit", ["banana", "apple", "strawberry", "水果"]],
  ["水果", ["fruit"]],
  // Everyday words that found nothing, or almost nothing, under the name the shelf label uses.
  ["coke", ["coca-cola", "可樂"]],
  ["nappy", ["diaper", "尿布"]],
  ["nappies", ["diaper", "尿布"]],
  ["garbage bag", ["trash bag"]],
  ["garbage bags", ["trash bag"]],
  ["bin bag", ["trash bag"]],
  ["bin bags", ["trash bag"]],
  ["垃圾袋", ["清潔袋", "trash bag"]],
  ["prawn", ["shrimp", "蝦"]],
  ["prawns", ["shrimp", "蝦"]],
  ["aubergine", ["eggplant", "茄子"]],
  ["shower gel", ["body wash", "沐浴乳"]],
  ["washing powder", ["laundry detergent", "洗衣粉", "洗衣精"]],
  ["lunch box", ["bento", "便當"]],
  ["薯片", ["洋芋片"]],
  ["青菜", ["葉菜", "leafy"]],
  ["番茄", ["蕃茄", "tomato"]],
  ["蕃茄", ["番茄", "tomato"]],
  ["維生素", ["維他命", "vitamin"]],
  ["維他命", ["維生素", "vitamin"]],
  ["起司", ["起士", "乳酪", "cheese"]],
  ["起士", ["起司", "乳酪", "cheese"]],
  ["乳酪", ["起司", "起士", "cheese"]],
]);

/** Other words the app also looks for when someone types this one. */
export function synonymsFor(query: string): string[] {
  return SYNONYMS.get(normalizeSearchText(query)) ?? [];
}

const BOPOMOFO = /[\u3100-\u312f\u31a0-\u31bf]/;

/** True while Zhuyin (ㄋㄧㄡ) is still being turned into characters, so there's nothing to look up yet. */
export function isUnfinishedInput(query: string): boolean {
  return BOPOMOFO.test(query);
}

const CJK_ONLY = /^[\u3400-\u9fff]+$/;
const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export function createSearch(products: Product[]) {
  const docs = products.map((product) => ({
    product,
    fields: SEARCH_KEYS.map((key) => [product[key]].flat().map(normalizeSearchText)),
  }));

  // threshold 0.19: words of up to 5 letters must match exactly and longer ones may have one typo
  // ("tootpaste", "biscut"). At 0.3, one wrong letter in a short word was allowed, so "soda" found soap,
  // "beer" found 600 unrelated products and "chips" found chopsticks. ignoreLocation lets a word match
  // anywhere in a long name; without it, matches late in a name scored worse and some were missed.
  const fuse = new Fuse(docs, {
    keys: SEARCH_KEYS.map((name, i) => ({ name, getFn: (doc: (typeof docs)[number]) => doc.fields[i] })),
    threshold: 0.19,
    ignoreLocation: true,
  });

  // Synonyms are words we chose, so they match as plain text against these fields. Fuzzy-matching
  // them too ran a full Fuse pass per synonym ("milk tea" took up to 11s on a slowed phone) and pulled in
  // junk: "latte" matched every "battery", and "soda" matched hundreds of soaps.
  // The brand is there a second time without spaces or punctuation, so "7up" finds "7 Up".
  const texts = docs.map(({ fields, product }) =>
    [
      ...fields.map((values) => values.join(" | ")),
      normalizeSearchText(product.brand).replace(/[^\p{L}\p{N}]/gu, ""),
    ].join("\n")
  );

  /** Tests one typed word against a product's text. Latin words match from the start of a word, so "up" isn't found in "cup". */
  function wordTest(word: string): (text: string) => boolean {
    if (/^[a-z0-9]/.test(word)) {
      // A typed hyphen also matches a space or nothing: "7-up" finds "7 Up".
      const body = word.split("-").map(escapeRegExp).join("[^a-z0-9]*");
      const pattern = new RegExp(`(?:^|[^a-z0-9])${body}`);
      return (text) => pattern.test(text);
    }
    // Chinese is typed without spaces ("統一泡麵" is a brand plus a product). If no product has the
    // whole text, look for products that have both halves of it, wherever it can be split.
    if (CJK_ONLY.test(word) && word.length >= 4 && !texts.some((text) => text.includes(word))) {
      const halves = Array.from({ length: word.length - 3 }, (_, i) => [word.slice(0, i + 2), word.slice(i + 2)]);
      return (text) => halves.some(([a, b]) => text.includes(a) && text.includes(b));
    }
    return (text) => text.includes(word);
  }

  /**
   * Products that have every typed word, in any order and in any field. Fuse reads the query as one
   * phrase, so on its own "光泉 鮮乳" (a brand and a product) found nothing.
   */
  function findAllWords(term: string): Set<Product> {
    const tests = [...new Set(term.split(" "))].map(wordTest);
    return new Set(products.filter((_, i) => tests.every((test) => test(texts[i]))));
  }

  /** Best first: products with every typed word, then the other fuzzy matches, then synonym matches. */
  function match(query: string): Set<Product> {
    const matches = new Set<Product>();
    const term = normalizeSearchText(query.slice(0, MAX_QUERY_LENGTH));
    if (!term) return matches;

    const fuzzy = term.length <= MAX_FUZZY_LENGTH ? fuse.search(term).map((result) => result.item.product) : [];
    const allWords = findAllWords(term);
    fuzzy.filter((p) => allWords.has(p)).forEach((p) => matches.add(p));
    allWords.forEach((p) => matches.add(p));
    fuzzy.forEach((p) => matches.add(p));

    const synonyms = synonymsFor(term).map(normalizeSearchText);
    if (synonyms.length > 0) {
      products.forEach((p, i) => {
        if (synonyms.some((s) => texts[i].includes(s))) matches.add(p);
      });
    }
    return matches;
  }

  // Only needed when a search finds nothing, so it's built the first time that happens.
  let nameFuse: Fuse<Product> | undefined;

  /** Up to five products with a roughly similar name, for "Did you mean". */
  function suggest(query: string, nameKey: "product_name_en" | "product_name_zh"): string[] {
    const term = normalizeSearchText(query).slice(0, MAX_FUZZY_LENGTH);
    if (!term) return [];
    nameFuse ??= new Fuse(products, { keys: ["product_name_en", "product_name_zh"], threshold: 0.5 });
    const names = new Set<string>();
    for (const { item } of nameFuse.search(term)) {
      names.add(item[nameKey]);
      if (names.size === 5) break;
    }
    return [...names];
  }

  return { match, suggest };
}
