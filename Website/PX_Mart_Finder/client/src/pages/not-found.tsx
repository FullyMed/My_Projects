import { buttonVariants } from "@/components/ui/button";
import { useGoBack } from "@/lib/go-back";
import { useLanguage } from "@/lib/i18n";
import { usePageMeta } from "@/lib/seo";
import { motion } from "framer-motion";
import { ArrowLeft, Home, MapPinOff, Search } from "lucide-react";
import { Link } from "wouter";

export default function NotFound() {
  const { t } = useLanguage();
  const goBack = useGoBack();

  usePageMeta(t("pageNotFound"), t("pageNotFoundDesc"), { notFound: true });

  return (
    <div className="flex-1 flex items-center justify-center px-4 py-16">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ type: "spring", stiffness: 280, damping: 26 }}
        className="flex flex-col items-center text-center max-w-md"
      >
        {/* A floor line that stops short: the aisle you wanted isn't here. */}
        <div className="flex items-center gap-2 mb-6" aria-hidden="true">
          <span className="block h-3 w-20 rounded-r-full bg-foreground" />
          <span className="block h-3 w-8 rounded-full border-2 border-dashed border-muted-foreground" />
          <MapPinOff className="w-6 h-6 text-muted-foreground" />
        </div>

        <p className="text-7xl font-extrabold tracking-tight text-foreground mb-2 tabular-nums">404</p>
        <h1 className="text-xl font-bold text-foreground mb-2">{t("pageNotFound")}</h1>
        <p className="text-sm text-muted-foreground mb-8">{t("pageNotFoundDesc")}</p>

        <div className="flex flex-col sm:flex-row gap-3 w-full sm:w-auto">
          <Link href="/search" className={buttonVariants({ size: "lg" })}>
            <Search className="w-4 h-4" aria-hidden="true" />
            {t("searchProducts")}
          </Link>
          <Link href="/" className={buttonVariants({ variant: "outline", size: "lg" })}>
            <Home className="w-4 h-4" aria-hidden="true" />
            {t("backToHome")}
          </Link>
        </div>

        <button
          onClick={goBack}
          type="button"
          className="mt-4 inline-flex min-h-11 items-center gap-1.5 rounded-md px-3 text-sm text-muted-foreground transition-[color,transform] duration-150 ease-out hover:text-foreground active:scale-[0.97]"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          {t("goBack")}
        </button>
      </motion.div>
    </div>
  );
}
