import { ProductCard } from "@/components/product-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { CATEGORIES, PRODUCTS, SYNONYMS, countProducts, isInCategory, isInSubCategory } from "@/lib/data";
import type { Product } from "@/lib/data";
import { useLanguage, useStore } from "@/lib/i18n";
import { normalizeAisle, normalizeSearchText } from "@/lib/normalize";
import { usePageMeta } from "@/lib/seo";
import { useRecentSearches } from "@/lib/storage";
import { cn } from "@/lib/utils";
import { zoneOfCategory, zoneStyle } from "@/lib/zones";
import Fuse from "fuse.js";
import { motion } from "framer-motion";
import {
  ArrowUpDown,
  Filter,
  Loader2,
  PackageOpen,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useDebounce } from "use-debounce";
import { Link, useLocation, useSearch } from "wouter";

// Big categories have 200+ products; drawing every card at once made these pages slow on phones.
const PAGE_SIZE = 40;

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

// Built once when this page's chunk loads, not on every visit to the page.
// threshold 0.19: words of up to 5 letters must match exactly and longer ones may have one typo
// ("tootpaste", "biscut"). At 0.3, one wrong letter in a short word was allowed, so "soda" found soap,
// "beer" found 600 unrelated products and "chips" found chopsticks. ignoreLocation lets a word match
// anywhere in a long name; without it, matches late in a name scored worse and some were missed.
const fuse = new Fuse(PRODUCTS, { keys: [...SEARCH_KEYS], threshold: 0.19, ignoreLocation: true });

// Synonyms are words we chose, so they match as plain text against these fields. Fuzzy-matching
// them too ran a full Fuse pass per synonym ("milk tea" took up to 11s on a slowed phone) and pulled in
// junk: "latte" matched every "battery", and "soda" matched hundreds of soaps.
const searchableText = PRODUCTS.map((p) =>
  SEARCH_KEYS.flatMap((key) => normalizeSearchText([p[key]].flat().join(" | "))).join("\n")
);

const CJK_ONLY = /^[\u3400-\u9fff]+$/;
const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Tests one typed word against a product's text. Latin words match from the start of a word, so "up" isn't found in "cup". */
function wordTest(word: string): (text: string) => boolean {
  if (/^[a-z0-9]/.test(word)) {
    const pattern = new RegExp(`(?:^|[^a-z0-9])${escapeRegExp(word)}`);
    return (text) => pattern.test(text);
  }
  // Chinese is typed without spaces ("統一泡麵" is a brand plus a product). If no product has the
  // whole text, look for products that have both halves of it, wherever it can be split.
  if (CJK_ONLY.test(word) && word.length >= 4 && !searchableText.some((text) => text.includes(word))) {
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
  const tests = term.split(" ").map(wordTest);
  return new Set(PRODUCTS.filter((_, i) => tests.every((test) => test(searchableText[i]))));
}

const SORTS = ["relevance", "name", "aisle"];

function searchUrl(params: URLSearchParams) {
  const query = params.toString();
  return query ? `/search?${query}` : "/search";
}

// How many products were on screen for the last list, so Back from a product returns to the same
// place instead of to a list cut down to its first page.
let lastShown = { key: "", count: PAGE_SIZE };

export default function SearchResults() {
  const { t, language } = useLanguage();
  const { selectedStore } = useStore();
  const { addSearch } = useRecentSearches();
  const [, setLocation] = useLocation();

  // useSearch (not window.location.search) so query-string-only navigations
  // like changing sort/brand re-render; wouter's useLocation only tracks the pathname.
  const search = useSearch();
  const searchParams = useMemo(() => new URLSearchParams(search), [search]);
  const q = searchParams.get("q") || "";
  const categoryId = searchParams.get("category");
  const subcategoryName = searchParams.get("subcategory");

  const [query, setQuery] = useState(q);
  const [debouncedQuery] = useDebounce(query, 300);
  const brandFilter = searchParams.get("brand");
  const sortParam = searchParams.get("sort") || "";
  const sortBy = SORTS.includes(sortParam) ? sortParam : "relevance";

  // The count is stored with the list it belongs to, so a new search or filter starts back at
  // one page on the same render instead of flashing the old count first.
  const listKey = search;
  const [shown, setShown] = useState(lastShown);
  const visibleCount = shown.key === listKey ? shown.count : PAGE_SIZE;

  const showMore = () => {
    lastShown = { key: listKey, count: visibleCount + PAGE_SIZE };
    setShown(lastShown);
  };

  // A new search or filter is a new list, so it starts at the top. The layout only does this when
  // the path changes. Back and forward are left to the browser, which restores the old position.
  const previousList = useRef(listKey);
  const isHistoryMove = useRef(false);
  useEffect(() => {
    const onPopState = () => {
      isHistoryMove.current = true;
    };
    // Capture, so this runs before wouter's own listener re-renders the page.
    window.addEventListener("popstate", onPopState, true);
    return () => window.removeEventListener("popstate", onPopState, true);
  }, []);
  useEffect(() => {
    if (previousList.current !== listKey && !isHistoryMove.current) window.scrollTo(0, 0);
    previousList.current = listKey;
    isHistoryMove.current = false;
  }, [listKey]);

  // Follow the URL, but keep a space that's still being typed ("green " on the way to "green tea").
  useEffect(() => {
    setQuery((current) => (current.trim() === q ? current : q));
  }, [q]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const next = debouncedQuery.trim();
    if (next !== (params.get("q") || "")) {
      if (next) params.set("q", next);
      else params.delete("q");
      setLocation(searchUrl(params), { replace: true });
    }
  }, [debouncedQuery, setLocation]);

  const expandedTerms = useMemo(() => {
    if (!q) return [];
    const synonyms = SYNONYMS[normalizeSearchText(q)] || [];
    return [q, ...synonyms];
  }, [q]);

  // Products matching the text query: first those with every typed word, then the other fuzzy
  // matches, then synonym matches. The result list and the brand list both read this, so sorting or
  // filtering never searches again.
  const queryMatches = useMemo(() => {
    const matches = new Map<string, Product>();
    const term = normalizeSearchText(q);
    if (!term) return matches;

    const fuzzy = fuse.search(term).map((res) => res.item);
    const allWords = findAllWords(term);
    fuzzy.filter((p) => allWords.has(p)).forEach((p) => matches.set(p.id, p));
    allWords.forEach((p) => matches.set(p.id, p));
    fuzzy.forEach((p) => matches.set(p.id, p));

    const synonyms = expandedTerms.slice(1).map((s) => s.toLowerCase());
    if (synonyms.length > 0) {
      PRODUCTS.forEach((p, i) => {
        if (!matches.has(p.id) && synonyms.some((s) => searchableText[i].includes(s))) {
          matches.set(p.id, p);
        }
      });
    }

    return matches;
  }, [q, expandedTerms]);

  const results = useMemo(() => {
    // With a query, start from the matches so "Best match" keeps their order inside a category too.
    let filtered: Product[] = q ? Array.from(queryMatches.values()) : PRODUCTS;

    if (categoryId) {
      const category = CATEGORIES.find((c) => c.id === categoryId);
      filtered = category ? filtered.filter((p) => isInCategory(p, category)) : [];
    }

    if (subcategoryName) {
      filtered = filtered.filter((p) => isInSubCategory(p, subcategoryName));
    }

    if (brandFilter) {
      filtered = filtered.filter((p) => p.brand === brandFilter);
    }

    const sorted = [...filtered].sort((a, b) => {
      if (sortBy === "name") {
        const nameA = language === "en" ? a.product_name_en : a.product_name_zh;
        const nameB = language === "en" ? b.product_name_en : b.product_name_zh;
        return nameA.localeCompare(nameB, language === "zh" ? "zh-Hant" : "en");
      }

      if (sortBy === "aisle") {
        const locA = a.locationsByStore[selectedStore.id];
        const locB = b.locationsByStore[selectedStore.id];

        const aisleA = locA ? normalizeAisle(locA.aisle) : null;
        const aisleB = locB ? normalizeAisle(locB.aisle) : null;

        if (aisleA === null && aisleB === null) {
          const nameA =
            language === "en" ? a.product_name_en : a.product_name_zh;
          const nameB =
            language === "en" ? b.product_name_en : b.product_name_zh;
          return nameA.localeCompare(
            nameB,
            language === "zh" ? "zh-Hant" : "en"
          );
        }

        if (aisleA === null) return 1;
        if (aisleB === null) return -1;
        if (aisleA !== aisleB) return aisleA - aisleB;

        const shelfA = locA ? normalizeAisle(locA.shelf) : null;
        const shelfB = locB ? normalizeAisle(locB.shelf) : null;

        if (shelfA === null && shelfB === null) return 0;
        if (shelfA === null) return 1;
        if (shelfB === null) return -1;
        return shelfA - shelfB;
      }

      return 0;
    });

    return sorted;
  }, [
    q,
    queryMatches,
    categoryId,
    subcategoryName,
    brandFilter,
    sortBy,
    language,
    selectedStore.id,
  ]);

  const uniqueBrands = useMemo(() => {
    let baseResults: Product[] = PRODUCTS;

    if (categoryId) {
      const cat = CATEGORIES.find((c) => c.id === categoryId);
      if (cat) {
        baseResults = baseResults.filter((p) => isInCategory(p, cat));
      }
    }

    if (subcategoryName) {
      baseResults = baseResults.filter((p) => isInSubCategory(p, subcategoryName));
    }

    if (q) {
      baseResults = baseResults.filter((p) => queryMatches.has(p.id));
    }

    const brands = new Set(baseResults.map((p) => p.brand));
    // Keep the active brand selectable even if the new query no longer matches it,
    // otherwise the Select renders a blank trigger with no way to see what's filtering.
    if (brandFilter) brands.add(brandFilter);
    return Array.from(brands).sort((a, b) => a.localeCompare(b, "en"));
  }, [q, queryMatches, categoryId, subcategoryName, brandFilter]);

  const suggestions = useMemo(() => {
    if (!q || results.length > 0) return [];

    const nameFuse = new Fuse(PRODUCTS, {
      keys: ["product_name_en", "product_name_zh"],
      threshold: 0.5,
    });

    const matches = nameFuse.search(q);
    const uniqueMatches = new Set<string>();
    const items: { name: string; id: string }[] = [];

    for (const match of matches) {
      const name =
        language === "en"
          ? match.item.product_name_en
          : match.item.product_name_zh;

      if (!uniqueMatches.has(name)) {
        uniqueMatches.add(name);
        items.push({ name, id: match.item.id });
      }

      if (items.length >= 5) break;
    }

    return items;
  }, [q, results.length, language]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (trimmed) addSearch(trimmed);
    updateParam("q", trimmed || null);
  };

  const updateParam = useCallback(
    (key: string, value: string | null) => {
      const params = new URLSearchParams(window.location.search);
      // Nothing to change, so don't add a second copy of this page to the Back history.
      if ((params.get(key) || "") === (value ?? "")) return;
      if (value) params.set(key, value);
      else params.delete(key);
      setLocation(searchUrl(params));
    },
    [setLocation]
  );

  // Only clears the text query; category, subcategory, brand and sort filters stay applied.
  const clearSearch = () => {
    setQuery("");
    updateParam("q", null);
  };

  const activeCategory = categoryId ? CATEGORIES.find((c) => c.id === categoryId) : undefined;
  const isEmptyCategory = !q && !brandFilter && (!!categoryId || !!subcategoryName);
  const shortcutCategories = CATEGORIES.filter(
    (c) => c.id !== categoryId && countProducts(c) > 0
  ).slice(0, 4);
  const metaTitle = q
    ? language === "en"
      ? `Results for "${q}"`
      : `「${q}」的搜尋結果`
    : activeCategory
      ? language === "en"
        ? activeCategory.en
        : activeCategory.zh
      : t("metaSearchTitle");
  const metaDescription = q
    ? language === "en"
      ? `${results.length} ${results.length === 1 ? "product matches" : "products match"} "${q}" at PX Mart.`
      : `全聯搜尋「${q}」共 ${results.length} 筆結果。`
    : t("metaSearchDesc");

  usePageMeta(metaTitle, metaDescription);

  return (
    <div className="home-zone flex flex-col flex-1 min-h-screen" style={zoneStyle(activeCategory ? zoneOfCategory(activeCategory) : null)}>
      <div
        className={cn(
          "px-4 min-[400px]:px-6 lg:px-8 py-3 sticky top-[var(--px-header-h)] z-40 border-b border-border",
          activeCategory ? "zone-wash" : "bg-background"
        )}
      >
        <h1 className="sr-only">{metaTitle}</h1>
        <form onSubmit={handleSearch} className="relative">
          {query !== debouncedQuery ? (
            <Loader2 className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 animate-spin pointer-events-none" aria-hidden="true" />
          ) : (
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 pointer-events-none" strokeWidth={2.6} aria-hidden="true" />
          )}
          <Input
            type="search"
            aria-label={t("searchPlaceholder")}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("searchPlaceholder")}
            className="pl-12 pr-12 h-12 bg-card border-[2.5px] border-foreground rounded-xl shadow-none text-base md:text-base [&::-webkit-search-cancel-button]:hidden"
          />
          {query && (
            <button
              type="button"
              onClick={clearSearch}
              aria-label={t("clearSearch")}
              className="absolute right-1.5 top-1/2 -translate-y-1/2 flex h-9 w-9 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </form>

        {expandedTerms.length > 1 && (
          <div className="mt-3 flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
            <span className="text-xs font-medium text-muted-foreground shrink-0">
              {t("including")}:
            </span>
            {expandedTerms.slice(1).map((term, i) => (
              <Badge
                key={i}
                variant="outline"
                className="text-xs font-medium py-0 px-2.5 h-6 rounded-full bg-card border-border whitespace-nowrap"
              >
                {term}
              </Badge>
            ))}
          </div>
        )}

        {(categoryId || subcategoryName) && (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="text-xs text-muted-foreground">{t("filters")}:</span>

            {categoryId && (
              <Button
                variant="outline"
                size="sm"
                className="h-9 text-[13px] rounded-full pl-2.5 pr-2 gap-1.5 font-semibold bg-card border-[1.5px] border-foreground hover:bg-card"
                onClick={() => updateParam("category", null)}
              >
                <span className="tape block w-4 h-2" aria-hidden="true" />
                {activeCategory
                  ? language === "en"
                    ? activeCategory.en
                    : activeCategory.zh
                  : categoryId}
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </Button>
            )}

            {subcategoryName && (
              <Button
                variant="outline"
                size="sm"
                className="h-9 text-[13px] rounded-full pl-2.5 pr-2 gap-1.5 font-semibold bg-card border-[1.5px] border-foreground hover:bg-card"
                onClick={() => updateParam("subcategory", null)}
              >
                {(() => {
                  const sub = CATEGORIES.flatMap((c) => c.subCategories).find(
                    (s) => s.en === subcategoryName || s.zh === subcategoryName
                  );
                  return sub
                    ? language === "en"
                      ? sub.en
                      : sub.zh
                    : subcategoryName;
                })()}
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </Button>
            )}
          </div>
        )}

        <div className="mt-3 flex gap-2 overflow-x-auto no-scrollbar pb-1">
          <Select
            value={brandFilter || "all"}
            onValueChange={(val) =>
              updateParam("brand", val === "all" ? null : val)
            }
          >
            <SelectTrigger className="h-9 text-sm w-auto min-w-[110px] gap-1.5 rounded-full bg-card border-[1.5px] border-border shadow-none">
              <Filter className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <SelectValue placeholder={t("brand")} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t("allBrands")}</SelectItem>
              {uniqueBrands.map((brand) => (
                <SelectItem key={brand} value={brand}>
                  {brand}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={sortBy} onValueChange={(val) => updateParam("sort", val)}>
            <SelectTrigger className="h-9 text-sm w-auto min-w-[110px] gap-1.5 rounded-full bg-card border-[1.5px] border-border shadow-none">
              <ArrowUpDown className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <SelectValue placeholder={t("sortBy")} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="relevance">{t("sortRelevance")}</SelectItem>
              <SelectItem value="name">{t("sortName")}</SelectItem>
              <SelectItem value="aisle">{t("sortAisle")}</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="flex-1 min-h-0">
        {results.length > 0 ? (
          <div className="h-full flex flex-col">
            <div className="flex justify-between items-center px-4 min-[400px]:px-6 lg:px-8 pt-4 pb-3 shrink-0">
              <h2 className="font-extrabold text-base tabular-nums" aria-live="polite">
                {results.length} {results.length === 1 ? t("resultCount") : t("resultsCount")}
              </h2>
            </div>

            <div className="flex-1 overflow-y-auto px-4 min-[400px]:px-6 lg:px-8 pb-6">
              <motion.div
                key={listKey}
                className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3"
              >
                {results.slice(0, visibleCount).map((product, index) => (
                  <motion.div
                    key={product.id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      delay: Math.min(index % PAGE_SIZE, 8) * 0.045,
                      type: "spring",
                      stiffness: 300,
                      damping: 28,
                    }}
                  >
                    <ProductCard product={product} hideCategory={!!activeCategory} />
                  </motion.div>
                ))}
              </motion.div>

              {results.length > visibleCount && (
                <div className="flex justify-center pt-5 pb-2">
                  <Button
                    variant="outline"
                    className="min-h-11 w-full sm:w-auto px-6 rounded-full tabular-nums bg-card border-[1.5px] border-foreground font-semibold"
                    onClick={showMore}
                  >
                    {language === "en"
                      ? `${t("showMore")} (${results.length - visibleCount} more)`
                      : `${t("showMore")}（還有 ${results.length - visibleCount} 筆）`}
                  </Button>
                </div>
              )}
            </div>
          </div>
        ) : (
          <motion.div
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.25, ease: [0.23, 1, 0.32, 1] }}
            className="py-12 px-4 flex flex-col items-center text-center overflow-y-auto h-full"
          >
            <div className="w-16 h-16 bg-muted rounded-full flex items-center justify-center mb-4">
              {isEmptyCategory ? (
                <PackageOpen className="w-8 h-8 text-muted-foreground" aria-hidden="true" />
              ) : (
                <Search className="w-8 h-8 text-muted-foreground" aria-hidden="true" />
              )}
            </div>

            <h2 className="text-lg font-bold text-foreground mb-2 max-w-sm">
              {isEmptyCategory ? t("emptyCategoryTitle") : t("noResults")}
            </h2>
            {isEmptyCategory && (
              <p className="text-sm text-muted-foreground max-w-sm">
                {t("emptyCategoryDesc")}
              </p>
            )}

            {suggestions.length > 0 && (
              <div className="mt-8 w-full max-w-sm">
                <p className="text-sm font-medium text-muted-foreground mb-3 flex items-center justify-center gap-2">
                  <Sparkles className="w-4 h-4" aria-hidden="true" />
                  {t("didYouMean")}
                </p>
                <div className="flex flex-wrap justify-center gap-2">
                  {suggestions.map((s, i) => (
                    <Button
                      key={i}
                      variant="outline"
                      size="sm"
                      className="rounded-full h-9 text-sm bg-card border-[1.5px] hover:border-foreground"
                      onClick={() => {
                        setQuery(s.name);
                        updateParam("q", s.name);
                      }}
                    >
                      {s.name}
                    </Button>
                  ))}
                </div>
              </div>
            )}

            <div className="mt-10 w-full max-w-sm">
              <p className="text-sm font-medium text-muted-foreground mb-4">
                {t("tryOneOfThese")}
              </p>
              <ul className="space-y-1 text-left">
                {shortcutCategories.map((cat) => {
                  const count = countProducts(cat);
                  return (
                    <li key={cat.id} style={zoneStyle(zoneOfCategory(cat))}>
                      <Link
                        href={`/category/${cat.id}`}
                        className="group flex items-center gap-3 min-h-12 px-3 rounded-xl bg-card border-[1.5px] border-border transition-colors duration-150 ease-out hover:border-foreground"
                      >
                        <span className="tape-quiet group-hover:bg-[var(--zone)] block w-10 h-3 shrink-0 transition-colors duration-150" aria-hidden="true" />
                        <span className="flex-1 min-w-0 text-sm font-semibold">{language === "en" ? cat.en : cat.zh}</span>
                        <span className="text-xs text-muted-foreground tabular-nums">
                          {count} {count === 1 ? t("itemCount") : t("itemsCount")}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          </motion.div>
        )}
      </div>
    </div>
  );
}