import { CATEGORIES, countProducts } from "@/lib/data";
import { useLanguage } from "@/lib/i18n";
import { usePageMeta } from "@/lib/seo";
import NotFound from "@/pages/not-found";
import { cn } from "@/lib/utils";
import { ArrowRight, ChevronRight } from "lucide-react";
import { Link, useRoute } from "wouter";
import { useEffect } from "react";
import { rememberCategory, zoneOfCategory, zoneStyle } from "@/lib/zones";

export default function CategoryDetail() {
  const { t, language } = useLanguage();
  const [, params] = useRoute("/category/:id");

  const category = CATEGORIES.find(c => c.id === params?.id);

  usePageMeta(
    category ? (language === "en" ? category.en : category.zh) : t("categoryNotFound"),
    category
      ? language === "en"
        ? `Browse ${category.subCategories.length} subcategories in ${category.en} at PX Mart.`
        : `瀏覽全聯「${category.zh}」分類下的 ${category.subCategories.length} 個子分類。`
      : t("categoryNotFound"),
    { notFound: !category }
  );

  // Home lights this category's line when you go back to it.
  useEffect(() => {
    if (category) rememberCategory(category.id);
  }, [category?.id]);

  if (!category) {
    return <NotFound />;
  }

  const totalCount = countProducts(category);
  const subCounts = category.subCategories.map((sub) => countProducts(category, sub));
  const maxSub = Math.max(1, ...subCounts);
  const itemsLabel = (n: number) => `${n} ${n === 1 ? t("itemCount") : t("itemsCount")}`;

  return (
    <div className="home-zone relative flex flex-col flex-1" style={zoneStyle(zoneOfCategory(category))}>
      <div aria-hidden="true" className="home-tint pointer-events-none absolute inset-x-0 top-0 h-[22rem]" />

      <div className="relative px-4 min-[400px]:px-6 lg:px-8 pt-6 sm:pt-8 pb-10 max-w-2xl">
        <span className="tape block h-3 w-24" aria-hidden="true" />
        <h1 className="mt-3 text-[30px] sm:text-[36px] leading-[1.1] font-extrabold tracking-[-0.025em]">
          {language === "en" ? category.en : category.zh}
        </h1>
        <p className="mt-1.5 text-sm text-muted-foreground tabular-nums">
          {category.subCategories.length} {t("subcategoriesCount")} · {itemsLabel(totalCount)}
        </p>

        <Link
          href={`/search?category=${category.id}`}
          className="mt-5 inline-flex items-center gap-2 h-11 px-5 rounded-full bg-foreground text-background text-[15px] font-bold transition-transform duration-150 ease-out active:scale-[0.97]"
        >
          {language === "en" ? `See all ${totalCount} products` : `看全部 ${totalCount} 件商品`}
          <ArrowRight className="w-4 h-4" aria-hidden="true" />
        </Link>

        <ul className="relative mt-7 -ml-4 min-[400px]:-ml-6 lg:ml-0 [--tape-max:min(36vw,11rem)] sm:[--tape-max:14rem]">
          <li aria-hidden="true" className="absolute left-0 top-0 bottom-0 w-2 bg-foreground lg:rounded-full" />
          {category.subCategories.map((sub, index) => {
            const count = subCounts[index];
            return (
              <li key={sub.en}>
                <Link
                  href={`/search?category=${category.id}&subcategory=${encodeURIComponent(sub.en)}`}
                  className="group flex items-center gap-2.5 min-h-12 py-2 pl-2 pr-2 rounded-r-xl -outline-offset-2 transition-colors duration-150 ease-out [@media(hover:hover)]:hover:bg-card/80"
                >
                  <span
                    className="block shrink-0"
                    style={{ width: `calc(${Math.max(count / maxSub, 0.06).toFixed(3)} * var(--tape-max))` }}
                    aria-hidden="true"
                  >
                    <span
                      className={cn(
                        "block h-3 rounded-r-full transition-colors duration-150 ease-out",
                        count > 0 ? "tape-quiet [@media(hover:hover)]:group-hover:bg-[var(--zone)]" : "bg-border"
                      )}
                    />
                  </span>
                  <span className="flex-1 min-w-0 leading-tight">
                    <span className={cn("block text-[15px] font-semibold", count === 0 && "text-muted-foreground")}>
                      {language === "en" ? sub.en : sub.zh}
                    </span>
                    <span className="block text-xs text-muted-foreground tabular-nums mt-0.5">
                      {count > 0 ? itemsLabel(count) : t("comingSoon")}
                    </span>
                  </span>
                  <ChevronRight
                    className="w-5 h-5 shrink-0 text-muted-foreground transition-transform duration-150 ease-out [@media(hover:hover)]:group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
