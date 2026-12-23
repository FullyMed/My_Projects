import { StorePlan } from "@/components/store-plan";
import { countProducts, PRODUCTS, type Category } from "@/lib/data";
import { useLanguage, useStore } from "@/lib/i18n";
import { MAX_QUERY_LENGTH } from "@/lib/normalize";
import { useRecentSearches } from "@/lib/storage";
import { usePageMeta } from "@/lib/seo";
import { aislesForStore } from "@/lib/store-layout";
import { cn } from "@/lib/utils";
import { CATEGORIES_BY_ZONE, lastCategory, rememberCategory, zoneOfCategory, zoneStyle } from "@/lib/zones";
import { ArrowRight, Clock, Search } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useLocation } from "wouter";

// Counts never change while the page is open, so work them out once.
const COUNTS = new Map(CATEGORIES_BY_ZONE.map((c) => [c.id, countProducts(c)]));
const MAX_COUNT = Math.max(...COUNTS.values());

/** Enough for two short rows on a phone, so the lines stay in view. */
const RECENT_SHOWN = 5;

// The lines are taped down once per visit. Home is the page people come back to most, so the
// animation doesn't replay every time they return to it.
let tapedDown = false;

export default function Home() {
  const { t, language } = useLanguage();
  const { selectedStore } = useStore();
  const { recent, addSearch, clearSearches } = useRecentSearches();
  const [, setLocation] = useLocation();
  const [query, setQuery] = useState("");
  const [pointed, setPointed] = useState<Category | null>(null);
  const [remembered] = useState(lastCategory);
  const animateTape = !tapedDown;

  useEffect(() => {
    tapedDown = true;
  }, []);

  usePageMeta(t("metaHomeTitle"), t("metaHomeDesc"));

  // The chosen line: the one under the mouse or keyboard focus, else the category you last opened.
  const chosen = pointed ?? remembered ?? null;
  const chosenZone = chosen ? zoneOfCategory(chosen) : null;

  const aisles = aislesForStore(selectedStore.id);
  const total = PRODUCTS.length.toLocaleString(language === "en" ? "en" : "zh-TW");

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (trimmed) {
      addSearch(trimmed);
      setLocation(`/search?q=${encodeURIComponent(trimmed)}`);
    }
  };

  const name = (c: Category) => (language === "en" ? c.en : c.zh);

  return (
    <div className="home-zone relative flex flex-col flex-1" style={zoneStyle(chosenZone)}>
      {/* The page takes the chosen line's colour. */}
      <div
        aria-hidden="true"
        className={cn(
          "home-tint pointer-events-none absolute inset-x-0 top-0 h-[26rem] transition-opacity duration-300 ease-out",
          chosen ? "opacity-100" : "opacity-0"
        )}
      />

      <div className="relative flex-1 px-4 min-[400px]:px-6 lg:px-8 xl:grid xl:grid-cols-[minmax(0,1fr)_21rem] xl:gap-10">
        <div className="min-w-0 max-w-2xl">
          <section className="pt-6 sm:pt-9">
            <h1 className="text-[30px] sm:text-[40px] leading-[1.08] font-extrabold tracking-[-0.025em]">
              {t("heroLine1")}
              <span className="block zone-text">{t("heroLine2")}</span>
            </h1>

            <form
              role="search"
              onSubmit={handleSearch}
              className="mt-5 flex items-center h-[58px] bg-card border-[3px] border-foreground rounded-2xl pl-4 pr-1.5 shadow-[0_8px_20px_-8px_rgba(22,25,29,0.3)] focus-within:outline-[3px] focus-within:outline-offset-2 focus-within:outline-solid focus-within:outline-[color-mix(in_oklab,var(--zone)_70%,hsl(var(--foreground)))]"
            >
              <Search className="w-[22px] h-[22px] shrink-0" strokeWidth={2.6} aria-hidden="true" />
              <input
                type="search"
                aria-label={t("searchProducts")}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={language === "en" ? `Search ${total} products` : `搜尋 ${total} 項商品`}
                enterKeyHint="search"
                maxLength={MAX_QUERY_LENGTH}
                className="flex-1 min-w-0 h-full bg-transparent px-3 text-[17px] text-foreground placeholder:text-muted-foreground focus-visible:outline-none [&::-webkit-search-cancel-button]:hidden"
              />
              <button
                type="submit"
                className="h-[42px] px-4 rounded-[11px] bg-foreground text-background text-[15px] font-bold shrink-0 transition-transform duration-150 ease-out active:scale-[0.97] focus-visible:outline-offset-[3px]"
              >
                {t("navSearch")}
              </button>
            </form>

            {recent.length > 0 && (
              <div role="group" aria-label={t("recentSearches")} className="flex flex-wrap items-center gap-2 mt-3">
                <Clock className="w-4 h-4 text-muted-foreground" aria-hidden="true" />
                {recent.slice(0, RECENT_SHOWN).map((q) => (
                  <Link
                    key={q}
                    href={`/search?q=${encodeURIComponent(q)}`}
                    className="h-10 max-w-[14rem] inline-flex items-center px-3 rounded-full bg-card border-[1.5px] border-border text-[13px] font-semibold transition-[border-color,transform] duration-150 ease-out hover:border-foreground active:scale-[0.97]"
                  >
                    <span className="truncate">{q}</span>
                  </Link>
                ))}
                <button
                  type="button"
                  onClick={clearSearches}
                  aria-label={t("clearRecentLabel")}
                  className="h-10 px-2.5 rounded-full text-[13px] font-medium text-muted-foreground transition-colors duration-150 hover:text-foreground"
                >
                  {t("clearRecent")}
                </button>
              </div>
            )}
          </section>

          <section aria-labelledby="lines-heading" className="mt-8 pb-10">
            <div className="flex items-baseline justify-between gap-3 pb-2.5">
              <h2 id="lines-heading" className="text-lg font-extrabold">{t("pickALine")}</h2>
              <p className="text-xs text-muted-foreground text-right">{t("lineLegend")}</p>
            </div>

            <ul
              className="relative -ml-4 min-[400px]:-ml-6 lg:ml-0 [--tape-max:min(42vw,13rem)] sm:[--tape-max:17rem] lg:[--tape-max:20rem]"
              onPointerLeave={() => setPointed(null)}
            >
              {/* The entrance wall the lines start from. */}
              <li aria-hidden="true" className="absolute left-0 top-0 bottom-0 w-2 bg-foreground lg:rounded-full" />
              {CATEGORIES_BY_ZONE.map((cat, index) => {
                const count = COUNTS.get(cat.id) ?? 0;
                const on = chosen?.id === cat.id;
                const ratio = Math.max(count / MAX_COUNT, 0.06);
                return (
                  <li key={cat.id} style={zoneStyle(zoneOfCategory(cat))}>
                    <Link
                      href={`/category/${cat.id}`}
                      onPointerEnter={(e) => e.pointerType === "mouse" && setPointed(cat)}
                      onFocus={() => setPointed(cat)}
                      onBlur={() => setPointed(null)}
                      onClick={() => rememberCategory(cat.id)}
                      aria-label={`${name(cat)} (${count} ${count === 1 ? t("itemCount") : t("itemsCount")})`}
                      className={cn(
                        "group flex items-center min-h-11 py-1.5 pl-2 pr-3 rounded-r-xl -outline-offset-2 transition-colors duration-200 ease-out",
                        on && "bg-card/80"
                      )}
                    >
                      <span
                        className="block shrink-0 origin-left"
                        style={{
                          width: `calc(${ratio.toFixed(3)} * var(--tape-max))`,
                          animation: animateTape
                            ? `tape-down 560ms cubic-bezier(0.23, 1, 0.32, 1) ${Math.min(index, 14) * 22}ms both`
                            : undefined,
                        }}
                        aria-hidden="true"
                      >
                        <span
                          className={cn(
                            "block h-3.5 rounded-r-full transition-[transform,background-color] duration-200 ease-out origin-left",
                            on ? "tape scale-y-[1.55]" : "tape-quiet"
                          )}
                        />
                      </span>
                      <span className="ml-2.5 min-w-0 leading-tight">
                        <span className={cn("text-[15px]", on ? "font-extrabold" : "font-semibold")}>{name(cat)}</span>
                        <span className="ml-1.5 text-xs text-muted-foreground tabular-nums whitespace-nowrap" aria-hidden="true">
                          {count}
                        </span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        </div>

        {/* Desktop: the demo floor plan beside the lines. */}
        <aside className="hidden xl:block pt-9 pb-10" aria-labelledby="home-map-heading">
          <div className="sticky top-[calc(var(--px-header-h)+1.5rem)] rounded-2xl border-[1.5px] border-border bg-card p-4">
            <div className="flex items-baseline justify-between gap-2">
              <h2 id="home-map-heading" className="font-extrabold text-lg">{t("demoMapTitle")}</h2>
              <span className="rounded-full border-[1.5px] border-foreground px-2 py-0.5 text-xs font-semibold leading-4">
                {t("demoChip")}
              </span>
            </div>
            <p className="text-sm text-muted-foreground mt-0.5">
              {language === "en" ? selectedStore.nameEn : selectedStore.nameZh}
            </p>
            <div className="mt-3 rounded-xl border-[1.5px] border-border overflow-hidden">
              <StorePlan
                aisles={aisles}
                onPick={(a) => setLocation(`/store-map?store=${selectedStore.id}&aisle=${a}`)}
                label={t("demoMapTitle")}
                className={cn(aisles.length === 0 && "opacity-40")}
              />
            </div>
            <p className="text-xs text-muted-foreground mt-2">
              {aisles.length === 0 ? t("storeLayoutVisualization") : t("demoAisleMap")}
            </p>
            <Link
              href="/store-map"
              className="mt-3 inline-flex items-center gap-1.5 h-10 px-4 rounded-full bg-foreground text-background text-sm font-bold transition-transform duration-150 ease-out active:scale-[0.97]"
            >
              {t("openStoreMap")}
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>
          </div>
        </aside>
      </div>

      <footer className="relative px-4 min-[400px]:px-6 lg:px-8 py-6 border-t border-border">
        <p className="text-xs text-muted-foreground mb-2 max-w-md">{t("footerDisclaimer")}</p>
        <div className="flex items-center gap-3 text-xs text-muted-foreground -ml-1">
          <Link href="/terms" className="rounded px-1 py-1 hover:text-foreground transition-colors">
            {t("termsTitle")}
          </Link>
          <span aria-hidden="true">·</span>
          <Link href="/privacy" className="rounded px-1 py-1 hover:text-foreground transition-colors">
            {t("privacyTitle")}
          </Link>
        </div>
      </footer>
    </div>
  );
}
