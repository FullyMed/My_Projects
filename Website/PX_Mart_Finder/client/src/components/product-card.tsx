import { ProductImage } from "@/components/product-image";
import type { Product } from "@/lib/data";
import { useLanguage, useStore } from "@/lib/i18n";
import { shelfLabel } from "@/lib/normalize";
import { navigateWithPhoto } from "@/lib/photo-transition";
import { useFavorites } from "@/lib/storage";
import { cn } from "@/lib/utils";
import { zoneOfProduct, zoneStyle } from "@/lib/zones";
import { motion } from "framer-motion";
import { Heart, MapPinOff } from "lucide-react";
import { useEffect, useRef } from "react";
import { Link, useLocation } from "wouter";

interface ProductCardProps {
  product: Product;
  /** Leave out the category line, for lists already narrowed to one category. */
  hideCategory?: boolean;
}

// The product page is its own chunk. Fetch it as soon as a card is on screen, so the photo's move
// into the page isn't held up by a download.
let productPagePrefetched = false;
function prefetchProductPage() {
  if (productPagePrefetched) return;
  productPagePrefetched = true;
  void import("@/pages/product-detail");
}

export function ProductCard({ product, hideCategory = false }: ProductCardProps) {
  const { language, t } = useLanguage();
  const { selectedStore } = useStore();
  const { toggleFavorite, isFavorite } = useFavorites();
  const [, setLocation] = useLocation();
  const photoRef = useRef<HTMLDivElement>(null);

  useEffect(prefetchProductPage, []);

  const name = language === "en" ? product.product_name_en : product.product_name_zh;
  const category = language === "en" ? product.category_en : product.category_zh;
  const location = product.locationsByStore[selectedStore.id];
  const favorited = isFavorite(product.id);
  const href = `/product/${product.id}`;

  const open = (e: React.MouseEvent<HTMLAnchorElement>) => {
    // New tab, new window and the like stay normal link clicks.
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (navigateWithPhoto(photoRef.current, () => setLocation(href))) e.preventDefault();
  };

  return (
    <motion.div
      className="relative group h-full"
      style={zoneStyle(zoneOfProduct(product))}
      whileTap={{ scale: 0.985 }}
      transition={{ type: "spring", stiffness: 400, damping: 25 }}
    >
      <Link
        href={href}
        onClick={open}
        className="flex h-full gap-3 p-2 pr-3 rounded-2xl bg-card border-[1.5px] border-border transition-[border-color,box-shadow] duration-200 ease-out [@media(hover:hover)]:hover:border-foreground [@media(hover:hover)]:hover:shadow-[0_6px_18px_-8px_rgba(22,25,29,0.25)]"
      >
        <div ref={photoRef} className="w-24 h-24 sm:w-28 sm:h-28 shrink-0 relative overflow-hidden rounded-xl bg-white">
          <ProductImage src={product.image_url} alt={name} className="w-full h-full object-contain" />
        </div>

        <div className="flex-1 min-w-0 py-1 flex flex-col">
          {/* Only the name has to leave room for the heart. */}
          <h3 className="pr-9 font-semibold text-[15px] leading-snug line-clamp-2 break-words">{name}</h3>
          <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground min-w-0">
            <span className="truncate">{product.brand}</span>
            {!hideCategory && (
              <>
                <span aria-hidden="true">·</span>
                <span className="tape block w-3.5 h-1.5 shrink-0" aria-hidden="true" />
                <span className="truncate">{category}</span>
              </>
            )}
          </p>

          <div className="mt-auto pt-2">
            {location ? (
              <p className="flex items-center gap-1.5 min-w-0">
                <span className="inline-flex items-center gap-1 min-h-6 pl-1 pr-2 rounded-full border-[1.5px] border-foreground text-xs font-extrabold tabular-nums">
                  <span className="tape-disc block w-4 h-4 rounded-full shrink-0" aria-hidden="true" />
                  {t("aisle")} {location.aisle} · {shelfLabel(location.shelf, language)}
                </span>
              </p>
            ) : (
              <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
                <MapPinOff className="w-3.5 h-3.5 mt-px shrink-0" aria-hidden="true" />
                <span>{t("noAisleShort")}</span>
              </p>
            )}
          </div>
        </div>
      </Link>

      <button
        type="button"
        className={cn(
          "absolute top-2 right-2 grid place-items-center w-10 h-10 rounded-full transition-[background-color,color,transform] duration-150 ease-out active:scale-90",
          favorited
            ? "bg-red-50 text-red-600 hover:bg-red-100 dark:bg-red-500/15 dark:text-red-400 dark:hover:bg-red-500/25"
            : "text-muted-foreground hover:bg-muted hover:text-red-600 dark:hover:text-red-400"
        )}
        // Keep the card's whileTap from firing when the heart is pressed.
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          toggleFavorite(product.id);
        }}
        aria-label={favorited ? t("removeFromFavorites") : t("addToFavorites")}
        aria-pressed={favorited}
      >
        <Heart className={cn("w-[18px] h-[18px] transition-transform duration-200 ease-out", favorited && "fill-current scale-110")} aria-hidden="true" />
      </button>
    </motion.div>
  );
}
