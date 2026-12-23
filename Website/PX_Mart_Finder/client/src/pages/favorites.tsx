import { useLanguage } from "@/lib/i18n";
import { PRODUCTS } from "@/lib/data";
import { ProductCard } from "@/components/product-card";
import { useFavorites } from "@/lib/storage";
import { usePageMeta } from "@/lib/seo";
import { motion } from "framer-motion";
import { Heart, Search } from "lucide-react";
import { Link } from "wouter";

export default function Favorites() {
  const { t, language } = useLanguage();
  const { favorites } = useFavorites();

  usePageMeta(t("metaFavoritesTitle"), t("metaFavoritesDesc"));

  // Last saved first: that's the one you're most likely looking for.
  const favoriteProducts = [...favorites]
    .reverse()
    .map((id) => PRODUCTS.find((p) => p.id === id))
    .filter((p) => p !== undefined);
  const count = favoriteProducts.length;

  return (
    <div className="flex flex-col flex-1 px-4 min-[400px]:px-6 lg:px-8 pt-6 pb-10">
      <header className="mb-6">
        <h1 className="text-[1.75rem] leading-tight font-extrabold tracking-tight text-foreground flex items-center gap-2.5">
          <Heart className="w-6 h-6 text-red-600 dark:text-red-400 fill-current shrink-0" aria-hidden="true" />
          {t("favorites")}
        </h1>
        {count > 0 && (
          <p className="mt-1 text-sm text-muted-foreground tabular-nums">
            {language === "en"
              ? `${count} ${count === 1 ? "product" : "products"} saved on this device`
              : `這台裝置收藏了 ${count} 件商品`}
          </p>
        )}
      </header>

      {count === 0 ? (
        <motion.div
          initial={{ opacity: 0, transform: "translateY(6px)" }}
          animate={{ opacity: 1, transform: "translateY(0px)" }}
          transition={{ duration: 0.3, ease: [0.23, 1, 0.32, 1] }}
          className="max-w-md rounded-2xl bg-card border-[1.5px] border-border p-6"
        >
          <span className="block h-3 w-24 rounded-r-full border-2 border-dashed border-border mb-5" aria-hidden="true" />
          <h2 className="font-bold text-lg text-foreground mb-1.5">{t("noFavorites")}</h2>
          <p className="text-sm text-muted-foreground leading-relaxed">{t("favoritesHint")}</p>
          <Link
            href="/search"
            className="mt-5 inline-flex items-center gap-2 min-h-11 px-5 rounded-full bg-foreground text-background text-sm font-semibold transition-transform duration-150 ease-out active:scale-[0.97]"
          >
            <Search className="w-4 h-4" strokeWidth={2.6} aria-hidden="true" />
            {t("searchProducts")}
          </Link>
        </motion.div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
          {favoriteProducts.map((product, index) => (
            <motion.div
              key={product.id}
              initial={{ opacity: 0, transform: "translateY(8px)" }}
              animate={{ opacity: 1, transform: "translateY(0px)" }}
              transition={{ delay: Math.min(index, 8) * 0.045, duration: 0.3, ease: [0.23, 1, 0.32, 1] }}
            >
              <ProductCard product={product} />
            </motion.div>
          ))}
        </div>
      )}
    </div>
  );
}
