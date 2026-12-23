import { BrandPicker } from "@/components/brand-picker";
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
import { CATEGORIES, PRODUCTS, countProducts, isInCategory, isInSubCategory } from "@/lib/data";
import type { Product } from "@/lib/data";
import { useLanguage, useStore } from "@/lib/i18n";
import { MAX_QUERY_LENGTH, normalizeAisle } from "@/lib/normalize";
import { useQueryString } from "@/lib/query-string";
import { createSearch, isUnfinishedInput, synonymsFor } from "@/lib/search";
import { usePageMeta } from "@/lib/seo";
import { useRecentSearches } from "@/lib/storage";
import { cn } from "@/lib/utils";
import { zoneOfCategory, zoneStyle } from "@/lib/zones";
import { motion } from "framer-motion";
import {
  ArrowUpDown,
  Loader2,
  PackageOpen,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import { flushSync } from "react-dom";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useDebounce } from "use-debounce";
import { Link, useLocation } from "wouter";

// Big categories have 200+ products; drawing every card at once made these pages slow on phones.
const PAGE_SIZE = 40;

// Built once when this page's chunk loads, not on every visit to the page.
const productSearch = createSearch(PRODUCTS);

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

  const search = useQueryString();
  const searchParams = useMemo(() => new URLSearchParams(search), [search]);
  const q = (searchParams.get("q") || "").trim().slice(0, MAX_QUERY_LENGTH);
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

  const listRef = useRef<HTMLDivElement>(null);
  const showMore = () => {
    lastShown = { key: listKey, count: visibleCount + PAGE_SIZE };
    // Drawn right away, so focus can move to the first new product. The button may be gone after
    // the last page, and focus would jump back to the top of the document.
    flushSync(() => setShown(lastShown));
    listRef.current?.children[visibleCount]?.querySelector("a")?.focus({ preventScroll: true });
  };

  // A new search or filter is a new list, so it starts at the top. The layout only does this when
  // the path changes. Back and forward are left to the browser, which restores the old position.
  const previousList = useRef(listKey);
  const isHistoryMove = useRef(false);
  useEffect(() => {
    // The skip link's #main also counts as a history move, but it isn't a new list.
    const onPopState = () => {
      isHistoryMove.current = window.location.search !== previousList.current;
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
    if (isUnfinishedInput(debouncedQuery)) return;
    const params = new URLSearchParams(window.location.search);
    const next = debouncedQuery.trim();
    if (next !== (params.get("q") || "")) {
      if (next) params.set("q", next);
      else params.delete("q");
      setLocation(searchUrl(params), { replace: true });
    }
  }, [debouncedQuery, setLocation]);

  const synonyms = useMemo(() => synonymsFor(q), [q]);

  // Products matching the text query, best first. The result list and the brand list both read
  // this, so sorting or filtering never searches again.
  const queryMatches = useMemo(() => productSearch.match(q), [q]);

  const results = useMemo(() => {
    // With a query, start from the matches so "Best match" keeps their order inside a category too.
    let filtered: Product[] = q ? [...queryMatches] : PRODUCTS;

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

  const brands = useMemo(() => {
    const cat = categoryId ? CATEGORIES.find((c) => c.id === categoryId) : undefined;
    const counts = new Map<string, number>();
    for (const p of q ? queryMatches : PRODUCTS) {
      if (cat && !isInCategory(p, cat)) continue;
      if (subcategoryName && !isInSubCategory(p, subcategoryName)) continue;
      counts.set(p.brand, (counts.get(p.brand) ?? 0) + 1);
    }
    // Keep the active brand in the list even if the new query no longer matches it.
    if (brandFilter && !counts.has(brandFilter)) counts.set(brandFilter, 0);
    return [...counts]
      .map(([brand, count]) => ({ brand, count }))
      .sort((a, b) => a.brand.localeCompare(b.brand, "en"));
  }, [q, queryMatches, categoryId, subcategoryName, brandFilter]);

  // Nothing in this category or brand, but the store does have matches.
  const allMatches = q ? queryMatches.size : brandFilter ? PRODUCTS.length : 0;
  const hiddenByFilters = results.length === 0 ? allMatches : 0;

  const suggestions = useMemo(
    () =>
      q && queryMatches.size === 0
        ? productSearch.suggest(q, language === "en" ? "product_name_en" : "product_name_zh")
        : [],
    [q, queryMatches, language]
  );

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (trimmed) addSearch(trimmed);
    updateParam("q", trimmed || null);
    // On a phone, put the keyboard away so the results can be seen.
    if (window.matchMedia("(pointer: coarse)").matches) (document.activeElement as HTMLElement | null)?.blur();
  };

  /** Searches the whole store: every filter goes, the sort order stays. */
  const searchWholeStore = (text: string) => {
    const params = new URLSearchParams();
    if (text) params.set("q", text);
    if (sortParam) params.set("sort", sortParam);
    setQuery(text);
    setLocation(searchUrl(params));
  };

  // Typing alone isn't remembered, because every pause would be saved. Opening a result shows the
  // search was a real one.
  const rememberSearch = (e: React.MouseEvent<HTMLElement>) => {
    if (q && (e.target as HTMLElement).closest("a")) addSearch(q);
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
  const emptyTitle = isEmptyCategory
    ? t("emptyCategoryTitle")
    : hiddenByFilters > 0
      ? t("noResultsHere")
      : t("noResults");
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
    <div className="home-zone flex flex-col flex-1" style={zoneStyle(activeCategory ? zoneOfCategory(activeCategory) : null)}>
      <div
        className={cn(
          "px-4 min-[400px]:px-6 lg:px-8 py-3 sticky [@media(max-height:500px)]:static top-[var(--px-header-h)] z-40 border-b border-border",
          activeCategory ? "zone-wash" : "bg-background"
        )}
      >
        <h1 className="sr-only">{metaTitle}</h1>
        <form onSubmit={handleSearch} className="relative">
          {query !== debouncedQuery && !isUnfinishedInput(query) ? (
            <Loader2 className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 animate-spin pointer-events-none" aria-hidden="true" />
          ) : (
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 pointer-events-none" strokeWidth={2.6} aria-hidden="true" />
          )}
          <Input
            type="search"
            aria-label={t("searchProducts")}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            maxLength={MAX_QUERY_LENGTH}
            enterKeyHint="search"
            placeholder={t("searchPlaceholder")}
            className="pl-12 pr-12 h-12 bg-card border-[2.5px] border-foreground rounded-xl shadow-none text-base md:text-base [&::-webkit-search-cancel-button]:hidden"
          />
          {query && (
            <button
              type="button"
              onClick={clearSearch}
              aria-label={t("clearSearch")}
              className="absolute right-1 top-1/2 -translate-y-1/2 flex h-10 w-10 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </form>

        {synonyms.length > 0 && (
          <div className="mt-3 flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
            <span className="text-xs font-medium text-muted-foreground shrink-0">
              {t("including")}:
            </span>
            {synonyms.map((term, i) => (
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
                className="h-10 text-[13px] rounded-full pl-2.5 pr-2 gap-1.5 font-semibold bg-card border-[1.5px] border-foreground hover:bg-card"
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
                className="h-10 text-[13px] rounded-full pl-2.5 pr-2 gap-1.5 font-semibold bg-card border-[1.5px] border-foreground hover:bg-card"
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
          <BrandPicker brands={brands} value={brandFilter} onChange={(brand) => updateParam("brand", brand)} />

          <Select value={sortBy} onValueChange={(val) => updateParam("sort", val)}>
            <SelectTrigger aria-label={t("sortBy")} className="h-10 text-sm w-auto min-w-[110px] gap-1.5 rounded-full bg-card border-[1.5px] border-border shadow-none">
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

      <div className="flex-1">
        {/* Always on the page, so a screen reader also hears it when a search finds nothing. */}
        <p className="sr-only" role="status">
          {results.length > 0
            ? `${results.length} ${results.length === 1 ? t("resultCount") : t("resultsCount")}`
            : emptyTitle}
        </p>
        {results.length > 0 ? (
          <div>
            <div className="px-4 min-[400px]:px-6 lg:px-8 pt-4 pb-3">
              <h2 className="font-extrabold text-base tabular-nums">
                {results.length} {results.length === 1 ? t("resultCount") : t("resultsCount")}
              </h2>
            </div>

            <div className="px-4 min-[400px]:px-6 lg:px-8 pb-6">
              <motion.div
                key={listKey}
                ref={listRef}
                onClickCapture={rememberSearch}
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
            className="py-12 px-4 flex flex-col items-center text-center"
          >
            <div className="w-16 h-16 bg-muted rounded-full flex items-center justify-center mb-4">
              {isEmptyCategory ? (
                <PackageOpen className="w-8 h-8 text-muted-foreground" aria-hidden="true" />
              ) : (
                <Search className="w-8 h-8 text-muted-foreground" aria-hidden="true" />
              )}
            </div>

            <h2 className="text-lg font-bold text-foreground mb-2 max-w-sm">
              {emptyTitle}
            </h2>
            {(isEmptyCategory || hiddenByFilters > 0) && (
              <p className="text-sm text-muted-foreground max-w-sm">
                {isEmptyCategory ? t("emptyCategoryDesc") : t("noResultsHereDesc")}
              </p>
            )}
            {hiddenByFilters > 0 && (
              <Button className="mt-5 min-h-11 px-6 rounded-full" onClick={() => searchWholeStore(q)}>
                {language === "en"
                  ? `Show ${hiddenByFilters} ${hiddenByFilters === 1 ? "match" : "matches"} from the whole store`
                  : `看整間門市的 ${hiddenByFilters} 筆結果`}
              </Button>
            )}

            {suggestions.length > 0 && (
              <div className="mt-8 w-full max-w-sm">
                <p className="text-sm font-medium text-muted-foreground mb-3 flex items-center justify-center gap-2">
                  <Sparkles className="w-4 h-4" aria-hidden="true" />
                  {t("didYouMean")}
                </p>
                <div className="flex flex-wrap justify-center gap-2">
                  {suggestions.map((name) => (
                    <Button
                      key={name}
                      variant="outline"
                      size="sm"
                      className="rounded-2xl h-auto min-h-10 py-1.5 text-sm whitespace-normal bg-card border-[1.5px] hover:border-foreground"
                      onClick={() => searchWholeStore(name)}
                    >
                      {name}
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
                        <span className="tape-quiet rounded-r-full group-hover:bg-[var(--zone)] block w-10 h-3 shrink-0 transition-colors duration-150" aria-hidden="true" />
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