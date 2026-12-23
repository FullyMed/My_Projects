import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { STORE_LIST } from "@/lib/data";
import { useGoBack } from "@/lib/go-back";
import { useLanguage, useStore } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { ArrowLeft, Check, ChevronDown, Heart, Home as HomeIcon, Map as MapIcon, MapPin, Search } from "lucide-react";
import { useEffect, useRef } from "react";
import { Link, useLocation } from "wouter";
import { LanguageToggle } from "./language-toggle";
import { ThemeToggle } from "./theme-toggle";

const NAV_ITEMS = [
  { href: "/", Icon: HomeIcon, labelKey: "home" },
  { href: "/search", Icon: Search, labelKey: "navSearch" },
  { href: "/favorites", Icon: Heart, labelKey: "navSaved" },
  { href: "/store-map", Icon: MapIcon, labelKey: "navMap" },
] as const;

function isNavActive(href: string, location: string) {
  return href === "/" ? location === "/" : location.startsWith(href);
}

function Sidebar() {
  const [location] = useLocation();
  const { t } = useLanguage();

  return (
    <aside className="hidden lg:flex flex-col w-56 shrink-0 border-r border-border sticky top-[var(--px-header-h)] h-[calc(100dvh-var(--px-header-h))] overflow-y-auto">
      <nav aria-label={t("mainNav")} className="p-3 pt-6 space-y-1">
        {NAV_ITEMS.map(({ href, Icon, labelKey }) => {
          const active = isNavActive(href, location);
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex items-center gap-3 px-3 py-2.5 rounded-xl text-[15px] transition-colors duration-150",
                active
                  ? "bg-foreground text-background font-semibold"
                  : "text-muted-foreground hover:bg-card hover:text-foreground font-medium"
              )}
            >
              <Icon className={cn(
                "w-5 h-5 shrink-0",
                href === "/favorites" && active && "fill-current"
              )} />
              <span>{t(labelKey)}</span>
            </Link>
          );
        })}
      </nav>

      <div className="mt-auto p-3 pb-6 space-y-1 text-xs text-muted-foreground">
        <Link href="/terms" className="block rounded-md px-3 py-1.5 hover:text-foreground transition-colors">
          {t("termsTitle")}
        </Link>
        <Link href="/privacy" className="block rounded-md px-3 py-1.5 hover:text-foreground transition-colors">
          {t("privacyTitle")}
        </Link>
      </div>
    </aside>
  );
}

function BottomNav() {
  const [location] = useLocation();
  const { t } = useLanguage();

  return (
    <nav aria-label={t("mainNav")} className="lg:hidden fixed bottom-0 left-0 right-0 z-50 pb-[var(--px-safe-b)] pl-[env(safe-area-inset-left,0px)] pr-[env(safe-area-inset-right,0px)] bg-card border-t border-border shadow-[0_-2px_12px_rgba(22,25,29,0.06)]">
      <div className="flex h-16">
        {NAV_ITEMS.map(({ href, Icon, labelKey }) => {
          const active = isNavActive(href, location);
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "relative flex flex-1 flex-col items-center justify-center gap-0.5 transition-colors duration-150 -outline-offset-4",
                active ? "text-foreground shadow-[inset_0_3px_0_hsl(var(--foreground))]" : "text-muted-foreground"
              )}
            >
              <Icon className={cn(
                "w-[22px] h-[22px]",
                href === "/favorites" && active && "fill-current"
              )} />
              <span className={cn("text-xs", active ? "font-semibold" : "font-medium")}>
                {t(labelKey)}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

export function Layout({ children }: { children: React.ReactNode }) {
  const { language, t } = useLanguage();
  const { selectedStore, setStore } = useStore();
  const [location] = useLocation();
  const goBack = useGoBack();
  const isHome = location === "/";

  const mainRef = useRef<HTMLElement>(null);
  const previousPath = useRef(location);

  // SPA navigation keeps the previous page's scroll offset; start each new page at the top.
  // The link that was pressed is gone too, so keyboard and screen reader users start at the new
  // page's content instead of at the top of the document.
  useEffect(() => {
    window.scrollTo(0, 0);
    if (previousPath.current === location) return;
    previousPath.current = location;
    mainRef.current?.focus({ preventScroll: true });
  }, [location]);

  return (
    <div className="min-h-dvh bg-background flex flex-col">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[60] focus:rounded-lg focus:bg-card focus:px-4 focus:py-2.5 focus:text-sm focus:font-semibold focus:text-foreground focus:shadow-lg"
      >
        {t("skipToContent")}
      </a>

      {/* Header: full viewport width, content capped at screen-xl. The PX Mart logo sits next to
          "PX Mart Finder" and a demo chip, so the header still says this isn't an official page. */}
      <header className="bg-background sticky top-0 z-50 border-b border-border">
        <div className="max-w-screen-xl mx-auto px-3 sm:px-4 h-[var(--px-header-h)] flex items-center gap-1.5 sm:gap-2">
          {!isHome && (
            <Button
              variant="ghost"
              size="icon"
              onClick={goBack}
              aria-label={t("back")}
              className="-ml-1.5 rounded-full shrink-0 size-9 hover:bg-card"
            >
              <ArrowLeft className="w-5 h-5" />
            </Button>
          )}
          <Link href="/" className="flex items-center gap-2 rounded-lg shrink-0">
            <img src="/Images/Logo.png" alt="" width={30} height={30} className="w-[30px] h-[30px] rounded-lg shrink-0" />
            {/* Not an <h1>: each page has its own. Below 420px the mark carries the name. */}
            <span className="sr-only min-[420px]:not-sr-only font-extrabold text-[17px] tracking-[-0.01em] whitespace-nowrap">
              PX Mart Finder
            </span>
          </Link>
          <span className="shrink-0 whitespace-nowrap rounded-full border-[1.5px] border-foreground px-2 py-0.5 text-xs font-semibold leading-4">
            <span className="sm:hidden">{t("demoChip")}</span>
            <span className="hidden sm:inline">{t("demoChipLong")}</span>
          </span>

          <div className="flex-1" />

          <div className="flex items-center gap-1 sm:gap-2 min-w-0">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  aria-label={`${t("selectStore")}: ${language === "en" ? selectedStore.nameEn : selectedStore.nameZh}`}
                  className="relative flex items-center min-w-0 h-9 px-2.5 rounded-full bg-card border-[1.5px] border-border text-xs font-semibold max-w-[9.5rem] lg:max-w-none transition-[border-color,transform] duration-150 ease-out hover:border-foreground active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring after:absolute after:-inset-y-1 after:inset-x-0"
                >
                  <MapPin className="w-3.5 h-3.5 mr-1 shrink-0 hidden max-[359px]:block sm:block" aria-hidden="true" />
                  {/* Below 360px there's only room for a letter or two, so the pin stands alone there. */}
                  <span className="truncate mr-1 max-[359px]:hidden">
                    <span className="sm:hidden">{language === "en" ? selectedStore.shortEn : selectedStore.shortZh}</span>
                    <span className="hidden sm:inline">{language === "en" ? selectedStore.nameEn : selectedStore.nameZh}</span>
                  </span>
                  <ChevronDown className="w-3.5 h-3.5 text-muted-foreground shrink-0" aria-hidden="true" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-64">
                {STORE_LIST.map((store) => {
                  const selected = selectedStore.id === store.id;
                  return (
                    <DropdownMenuItem
                      key={store.id}
                      onClick={() => setStore(store)}
                      className={cn("min-h-10 justify-between", selected && "font-semibold")}
                    >
                      {language === "en" ? store.nameEn : store.nameZh}
                      {selected && <Check aria-hidden="true" />}
                    </DropdownMenuItem>
                  );
                })}
              </DropdownMenuContent>
            </DropdownMenu>
            <ThemeToggle />
            <LanguageToggle />
          </div>
        </div>
      </header>

      {/* Body: sidebar (desktop) + main content */}
      <div className="flex flex-1 max-w-screen-xl mx-auto w-full">
        <Sidebar />
        <main id="main" ref={mainRef} tabIndex={-1} className="flex-1 min-w-0 flex flex-col pb-[var(--px-bottom-nav-h)] lg:pb-0 focus:outline-none">
          {children}
        </main>
      </div>

      <BottomNav />
    </div>
  );
}
