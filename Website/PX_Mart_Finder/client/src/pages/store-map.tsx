import { StorePlan } from "@/components/store-plan";
import { buttonVariants } from "@/components/ui/button";
import { PRODUCTS, STORE_LIST } from "@/lib/data";
import { useLanguage, useStore } from "@/lib/i18n";
import { shelfLabel } from "@/lib/normalize";
import { useQueryParams } from "@/lib/query-string";
import { usePageMeta } from "@/lib/seo";
import { aislesForStore, AISLE_NUMBERS, productsWithAisles } from "@/lib/store-layout";
import { cn } from "@/lib/utils";
import { zoneStyle } from "@/lib/zones";
import { Maximize2, Minimize2, Route } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "wouter";

export default function StoreMap() {
  const { t, language } = useLanguage();
  const { selectedStore, setStore } = useStore();
  const [, setLocation] = useLocation();
  const [zoomed, setZoomed] = useState(true);
  const mapRef = useRef<HTMLDivElement>(null);

  const searchParams = useQueryParams();
  const storeId = searchParams.get("store");
  const aisles = aislesForStore(selectedStore.id);

  // The aisle number belongs to the store in the link; hide it once the user switches branches.
  // It also has to be an aisle the branch has data for, so a made-up link can't light anything up.
  const linkedAisle = !storeId || storeId === selectedStore.id ? searchParams.get("aisle") : null;
  const target = aisles.find((a) => a.aisle === linkedAisle) ?? null;
  const linkedProduct = target
    ? target.products.find((p) => p.id === searchParams.get("product")) ?? null
    : null;
  const productLoc = linkedProduct?.locationsByStore[selectedStore.id];

  const storeName = language === "en" ? selectedStore.nameEn : selectedStore.nameZh;
  const mappedCount = productsWithAisles(selectedStore.id);
  const unmapped = AISLE_NUMBERS.filter((n) => !aisles.some((a) => a.aisle === n));

  usePageMeta(
    t("metaStoreMapTitle"),
    language === "en"
      ? `A demo floor plan for ${selectedStore.nameEn}, with the way from the entrance to each mapped aisle.`
      : `${selectedStore.nameZh}的示意平面圖，標出從入口到各走道的路線。`
  );

  // Sync to the linked store only when the link changes. Depending on selectedStore
  // here would snap the header's store picker back to the URL's store on every change.
  useEffect(() => {
    const foundStore = storeId ? STORE_LIST.find((s) => s.id === storeId) : undefined;
    if (foundStore) {
      setStore(foundStore);
    }
  }, [storeId]);

  // Picking another branch drops the link's branch from the URL. Left there, coming Back to this
  // page would switch the branch again.
  const branch = useRef(selectedStore.id);
  useEffect(() => {
    if (branch.current === selectedStore.id) return;
    branch.current = selectedStore.id;
    if (storeId && storeId !== selectedStore.id) setLocation("/store-map", { replace: true });
  }, [selectedStore.id]);

  // A new aisle zooms in again.
  useEffect(() => {
    setZoomed(true);
  }, [target?.aisle]);

  const pickAisle = (aisle: string) => {
    setLocation(`/store-map?store=${selectedStore.id}&aisle=${aisle}`, { replace: true });
    // On a phone the list sits under the map; bring the map back so you see the new route.
    const map = mapRef.current;
    if (map && map.getBoundingClientRect().top < 0) {
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      map.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
    }
  };

  const sectionName = (a: { sectionEn: string; sectionZh: string }) =>
    language === "en" ? a.sectionEn : a.sectionZh;

  const planLabel = target
    ? language === "en"
      ? `Demo floor plan of ${selectedStore.nameEn}. The route runs from the entrance to aisle ${target.aisle}, ${target.sectionEn}.`
      : `${selectedStore.nameZh}的示意平面圖。路線從入口通往走道 ${target.aisle}（${target.sectionZh}）。`
    : language === "en"
      ? `Demo floor plan of ${selectedStore.nameEn} with ${aisles.length} mapped aisles.`
      : `${selectedStore.nameZh}的示意平面圖，標出 ${aisles.length} 條走道。`;

  return (
    <div className="flex flex-col flex-1" style={zoneStyle(target?.zone)}>
      <div className="px-4 min-[400px]:px-6 lg:px-8 pt-6 pb-4">
        <h1 className="text-[28px] leading-tight font-extrabold tracking-[-0.02em]">{t("storeMap")}</h1>
        <p className="mt-1 text-[15px] text-muted-foreground">{storeName}</p>
      </div>

      {aisles.length === 0 ? (
        <div className="px-4 min-[400px]:px-6 lg:px-8 pb-10 max-w-xl">
          <div className="relative rounded-2xl border-[1.5px] border-border bg-card overflow-hidden">
            <StorePlan aisles={[]} label={t("demoMapTitle")} className="opacity-40" />
            <div className="absolute inset-x-4 bottom-4 rounded-xl bg-card border-[1.5px] border-foreground p-4 shadow-[0_6px_20px_rgba(22,25,29,0.12)]">
              <h2 className="font-extrabold text-lg">{t("noMapTitle")}</h2>
              <p className="text-sm text-muted-foreground mt-1">{t("storeLayoutVisualization")}</p>
              <button
                type="button"
                onClick={() => setStore(STORE_LIST[0])}
                className={cn(buttonVariants(), "mt-3 rounded-full")}
              >
                {t("seeWufengMap")}
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="px-4 min-[400px]:px-6 lg:px-8 pb-10 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(18rem,22rem)] lg:items-start">
          <div
            ref={mapRef}
            className="lg:sticky lg:top-[calc(var(--px-header-h)+1.5rem)] space-y-3 scroll-mt-[calc(var(--px-header-h)+0.75rem)]"
          >
            {target && (
              <div className="rounded-2xl border-[1.5px] border-foreground bg-card p-4 flex items-center gap-4">
                <span
                  className="tape-disc grid place-items-center w-14 h-14 rounded-full border-[2.5px] border-foreground text-2xl font-extrabold shrink-0"
                  aria-hidden="true"
                >
                  {target.aisle}
                </span>
                <div className="min-w-0">
                  {linkedProduct && productLoc ? (
                    <>
                      <p className="font-extrabold text-lg leading-snug">
                        {language === "en" ? linkedProduct.product_name_en : linkedProduct.product_name_zh}
                      </p>
                      <p className="text-sm text-muted-foreground mt-0.5">
                        {t("aisle")} {target.aisle} · {shelfLabel(productLoc.shelf, language)} · {sectionName(target)}
                      </p>
                    </>
                  ) : (
                    <>
                      <p className="text-sm text-muted-foreground">{t("goingToAisle")}</p>
                      <p className="font-extrabold text-lg leading-snug">
                        {t("aisle")} {target.aisle} · {sectionName(target)}
                      </p>
                    </>
                  )}
                </div>
              </div>
            )}

            <figure className="rounded-2xl border-[1.5px] border-border bg-card overflow-hidden">
              <figcaption className="flex items-center gap-2 px-3 py-2 border-b-[1.5px] border-border text-xs font-semibold">
                <span className="rounded-full bg-foreground text-background px-2 py-0.5">{t("demoChip")}</span>
                {t("demoAisleMap")}
              </figcaption>
              <StorePlan
                aisles={aisles}
                target={target?.aisle}
                zoomed={zoomed}
                onPick={pickAisle}
                label={planLabel}
                className="lg:max-h-[max(22rem,calc(100dvh-var(--px-header-h)-18.5rem))]"
              />
              {/* Under the plan, not on it: floating there it covered the checkouts. */}
              {target && (
                <div className="flex justify-end px-3 py-2.5 border-t-[1.5px] border-border">
                  <button
                    type="button"
                    onClick={() => setZoomed((z) => !z)}
                    className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-full bg-card border-[1.5px] border-foreground text-sm font-semibold transition-transform duration-150 ease-out active:scale-[0.97]"
                  >
                    {zoomed ? (
                      <Minimize2 className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <Maximize2 className="w-4 h-4" aria-hidden="true" />
                    )}
                    {zoomed ? t("showWholeStore") : t("zoomToAisle")}
                  </button>
                </div>
              )}
            </figure>
          </div>

          <section aria-labelledby="mapped-aisles">
            <h2 id="mapped-aisles" className="font-extrabold text-lg">{t("mappedAisles")}</h2>
            <p className="text-sm text-muted-foreground mt-1">{t("pickAisleHint")}</p>
            <ul className="mt-3 space-y-1.5">
              {aisles.map((a) => {
                const active = a.aisle === target?.aisle;
                return (
                  <li key={a.aisle} style={zoneStyle(a.zone)}>
                    <button
                      type="button"
                      aria-pressed={active}
                      onClick={() => pickAisle(a.aisle)}
                      className={cn(
                        "w-full flex items-center gap-3 min-h-12 pl-2 pr-3 py-2 rounded-xl text-left border-[1.5px] transition-[background-color,border-color,transform] duration-150 ease-out active:scale-[0.99]",
                        active ? "bg-card border-foreground" : "border-transparent hover:bg-card hover:border-border"
                      )}
                    >
                      <span
                        className={cn(
                          "grid place-items-center w-9 h-9 rounded-full border-2 text-sm font-extrabold shrink-0",
                          active
                            ? "bg-foreground text-background border-foreground shadow-[0_0_0_3px_var(--zone)]"
                            : "border-[var(--zone)] bg-card"
                        )}
                        aria-hidden="true"
                      >
                        {a.aisle}
                      </span>
                      <span className="flex-1 min-w-0">
                        <span className="block font-semibold leading-snug">
                          <span className="sr-only">{t("aisle")} {a.aisle}: </span>
                          {sectionName(a)}
                        </span>
                        <span className="block text-xs text-muted-foreground">
                          {a.products.length} {a.products.length === 1 ? t("itemCount") : t("itemsCount")}
                        </span>
                      </span>
                      {active && <Route className="w-4 h-4 shrink-0" aria-hidden="true" />}
                    </button>
                  </li>
                );
              })}
            </ul>

            <div className="mt-5 rounded-xl bg-muted px-4 py-3 text-sm text-muted-foreground space-y-1">
              {unmapped.length > 0 && (
                <p>
                  {language === "en"
                    ? `Aisles ${unmapped.join(", ")} have no products in this demo yet, so they stay gray.`
                    : `走道 ${unmapped.join("、")} 在這個示範裡還沒有商品，所以是灰色的。`}
                </p>
              )}
              <p>
                {language === "en"
                  ? `${mappedCount} of ${PRODUCTS.length.toLocaleString("en")} products have aisle info for this branch.`
                  : `這間門市的 ${PRODUCTS.length.toLocaleString("zh-TW")} 項商品中，有 ${mappedCount} 項有走道資訊。`}
              </p>
              <p>
                <Link href="/search" className="inline-block py-1.5 font-semibold text-foreground underline underline-offset-4">
                  {t("searchProducts")}
                </Link>
              </p>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
