import { useRoute, Link } from "wouter";
import { useLanguage, useStore } from "@/lib/i18n";
import { PRODUCTS, countProducts, isInSubCategory } from "@/lib/data";
import { ProductCard } from "@/components/product-card";
import { ProductImage } from "@/components/product-image";
import { ArrowRight, MapPinOff, Heart, Route } from "lucide-react";
import { categoryOfProduct, zoneOfProduct, zoneStyle } from "@/lib/zones";
import { useFavorites } from "@/lib/storage";
import { shelfLabel } from "@/lib/normalize";
import { usePageMeta } from "@/lib/seo";
import NotFound from "@/pages/not-found";
import { cn } from "@/lib/utils";
import { useState, useRef, useEffect } from "react";

export default function ProductDetail() {
  const { t, language } = useLanguage();
  const { selectedStore } = useStore();
  const { toggleFavorite, isFavorite } = useFavorites();
  const [, params] = useRoute("/product/:id");
  const [showOnlyWithLocation, setShowOnlyWithLocation] = useState(false);
  const similarSectionRef = useRef<HTMLDivElement>(null);

  const product = PRODUCTS.find(p => p.id === params?.id);

  // wouter keeps this component mounted across /product/:id changes (e.g. tapping a
  // similar product), so per-product UI state has to be reset by hand.
  useEffect(() => {
    setShowOnlyWithLocation(false);
  }, [params?.id]);

  usePageMeta(
    product ? (language === "en" ? product.product_name_en : product.product_name_zh) : t("productNotFound"),
    product
      ? (() => {
          const loc = product.locationsByStore[selectedStore.id];
          return language === "en"
            ? `${product.brand} ${product.product_name_en} at PX Mart${loc ? `: aisle ${loc.aisle}, ${shelfLabel(loc.shelf, "en").toLowerCase()}` : ""}.`
            : `全聯「${product.product_name_zh}」（${product.brand}）${loc ? `：走道 ${loc.aisle}、${shelfLabel(loc.shelf, "zh")}` : ""}。`;
        })()
      : t("productNotFound"),
    { notFound: !product }
  );

  if (!product) {
    return <NotFound />;
  }

  const name = language === "en" ? product.product_name_en : product.product_name_zh;
  const category = language === "en" ? product.category_en : product.category_zh;
  const favorited = isFavorite(product.id);
  
  const location = product.locationsByStore[selectedStore.id];
  const section = location ? (language === "en" ? location.section_en : location.section_zh) : null;

  // Same subcategory first, then the rest of the category. Each group starts with the products
  // listed after this one, so every page in a category doesn't suggest the same two.
  const index = PRODUCTS.indexOf(product);
  const others = [...PRODUCTS.slice(index + 1), ...PRODUCTS.slice(0, index)].filter(p =>
    p.category_en === product.category_en || p.category_zh === product.category_zh
  );
  const sameCategory = [
    ...others.filter(p => isInSubCategory(p, product.sub_category_en)),
    ...others.filter(p => !isInSubCategory(p, product.sub_category_en)),
  ];
  const hasSimilarWithLocation = sameCategory.some(p => p.locationsByStore[selectedStore.id]);
  const similarProducts = sameCategory
    .filter(p => !showOnlyWithLocation || p.locationsByStore[selectedStore.id])
    .slice(0, showOnlyWithLocation ? 10 : 2);

  const handleShowSimilar = () => {
    setShowOnlyWithLocation(true);
    setTimeout(() => {
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      similarSectionRef.current?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
    }, 100);
  };

  const productCategory = categoryOfProduct(product);
  const subCategory = productCategory?.subCategories.find((s) => s.en === product.sub_category_en);
  const subCategoryCount = productCategory && subCategory ? countProducts(productCategory, subCategory) : 0;
  // Only suggest another branch when one really has this product's aisle.
  const otherBranchHasAisle = Object.keys(product.locationsByStore).some((id) => id !== selectedStore.id);
  const mapHref = location
    ? `/store-map?store=${selectedStore.id}&aisle=${encodeURIComponent(location.aisle)}&product=${encodeURIComponent(product.id)}`
    : null;

  return (
    <div
      className="flex flex-col flex-1 px-4 min-[400px]:px-6 pt-5 pb-10 lg:p-8 lg:flex-row lg:items-start lg:gap-10"
      style={zoneStyle(zoneOfProduct(product))}
    >
      {/* The photo: a white square well (most photos are packshots on white). On desktop it sticks
          beside the details. data-hero-photo is where a card's photo lands (lib/photo-transition.ts). */}
      <div
        data-hero-photo
        className="relative overflow-hidden w-full max-w-[17rem] sm:max-w-xs mx-auto aspect-square rounded-3xl bg-white border-[1.5px] border-border lg:mx-0 lg:max-w-none lg:w-2/5 lg:shrink-0 lg:sticky lg:top-[calc(var(--px-header-h)+2rem)]"
      >
        <ProductImage src={product.image_url} alt={name} priority className="w-full h-full object-contain" />
      </div>

      <div className="mt-5 lg:mt-0 lg:flex-1 min-w-0">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-[26px] sm:text-3xl font-extrabold tracking-[-0.02em] leading-tight break-words">{name}</h1>
            <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
              <span>{product.brand}</span>
              <span aria-hidden="true">·</span>
              {productCategory ? (
                <Link
                  href={`/category/${productCategory.id}`}
                  className="inline-flex items-center gap-1.5 min-h-8 rounded-md font-semibold text-foreground hover:underline underline-offset-4"
                >
                  <span className="tape block w-5 h-2" aria-hidden="true" />
                  {category}
                </Link>
              ) : (
                <span className="font-semibold text-foreground">{category}</span>
              )}
            </p>
          </div>
          <button
            type="button"
            className={cn(
              "grid place-items-center w-11 h-11 rounded-full shrink-0 -mr-1.5 border-[1.5px] transition-[background-color,color,transform,border-color] duration-150 ease-out active:scale-90",
              favorited
                ? "bg-red-50 text-red-600 border-red-200 hover:bg-red-100 dark:bg-red-500/15 dark:text-red-400 dark:border-red-500/30"
                : "bg-card text-muted-foreground border-border hover:text-red-600 dark:hover:text-red-400"
            )}
            onClick={() => toggleFavorite(product.id)}
            aria-label={favorited ? t("removeFromFavorites") : t("addToFavorites")}
            aria-pressed={favorited}
          >
            <Heart className={cn("w-5 h-5 transition-transform duration-200 ease-out", favorited && "fill-current scale-110")} aria-hidden="true" />
          </button>
        </div>

        {location && mapHref ? (
          <div className="mt-5 rounded-2xl bg-card border-[1.5px] border-foreground p-4">
            <div className="flex items-center gap-4">
              <span
                className="tape-disc grid place-items-center w-16 h-16 rounded-full border-[2.5px] border-foreground text-[28px] font-extrabold shrink-0 tabular-nums"
                aria-hidden="true"
              >
                {location.aisle}
              </span>
              <div className="min-w-0">
                <p className="text-sm text-muted-foreground">{t("location")}</p>
                <p className="text-xl font-extrabold tabular-nums leading-snug">
                  {t("aisle")} {location.aisle} · {shelfLabel(location.shelf, language)}
                </p>
                {section && <p className="text-sm text-muted-foreground">{section}</p>}
              </div>
            </div>
            <Link
              href={mapHref}
              className="mt-4 flex items-center justify-center gap-2 h-12 rounded-xl bg-foreground text-background font-bold transition-transform duration-150 ease-out active:scale-[0.98]"
            >
              <Route className="w-5 h-5" aria-hidden="true" />
              {t("viewAisleMap")}
            </Link>
          </div>
        ) : (
          // Missing aisle data isn't an error, so this is a neutral panel, not red.
          <div className="mt-5 rounded-2xl bg-muted p-4">
            <div className="flex items-start gap-3">
              <MapPinOff className="w-6 h-6 text-muted-foreground shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-1">
                <p className="font-semibold">
                  {language === "en"
                    ? `No aisle info for ${selectedStore.shortEn} yet`
                    : `${selectedStore.shortZh}門市還沒有走道資訊`}
                </p>
                <p className="text-sm text-muted-foreground">
                  {otherBranchHasAisle ? t("tryDifferentStore") : t("noBranchHasAisle")}
                </p>
              </div>
            </div>
            {hasSimilarWithLocation && (
              <button
                type="button"
                className="mt-4 w-full min-h-11 px-4 rounded-xl bg-card border-[1.5px] border-foreground font-semibold transition-transform duration-150 ease-out active:scale-[0.98]"
                onClick={handleShowSimilar}
              >
                {t("showSimilarWithLocation")}
              </button>
            )}
          </div>
        )}

        {similarProducts.length > 0 && (
          <section className="mt-8 scroll-mt-[calc(var(--px-header-h)+1rem)]" ref={similarSectionRef}>
            <h2 className="font-extrabold text-lg mb-3">
              {showOnlyWithLocation ? t("availableSimilarItems") : t("similarProducts")}
            </h2>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-1">
              {similarProducts.map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
            {productCategory && subCategory && subCategoryCount > 1 && (
              <Link
                href={`/search?category=${productCategory.id}&subcategory=${encodeURIComponent(subCategory.en)}`}
                className="mt-3 inline-flex items-center gap-1.5 min-h-11 rounded-md text-sm font-semibold hover:underline underline-offset-4"
              >
                {language === "en"
                  ? `See all ${subCategoryCount} in ${subCategory.en}`
                  : `看「${subCategory.zh}」全部 ${subCategoryCount} 件`}
                <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
              </Link>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
