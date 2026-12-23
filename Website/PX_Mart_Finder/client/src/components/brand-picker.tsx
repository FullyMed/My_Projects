import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useLanguage } from "@/lib/i18n";
import { normalizeSearchText } from "@/lib/normalize";
import { cn } from "@/lib/utils";
import { Command } from "cmdk";
import { Check, ChevronDown, Filter, Search } from "lucide-react";
import { useMemo, useRef, useState } from "react";

export type BrandCount = { brand: string; count: number };

// The whole store has about 830 brands. Drawing them all makes the list slow to open on a phone,
// and nobody scrolls that far: they type.
const MAX_ROWS = 60;

const plain = (text: string) => normalizeSearchText(text).replace(/[^\p{L}\p{N}]/gu, "");

interface BrandPickerProps {
  brands: BrandCount[];
  value: string | null;
  onChange: (brand: string | null) => void;
}

/** The brand filter: a button that opens a list you can type into. */
export function BrandPicker({ brands, value, onChange }: BrandPickerProps) {
  const { t, language } = useLanguage();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const contentRef = useRef<HTMLDivElement>(null);

  const found = useMemo(() => {
    const word = plain(text);
    if (!word) return brands;
    const matches = brands.filter((b) => plain(b.brand).includes(word));
    // Names that start with what was typed come first.
    const starts = matches.filter((b) => plain(b.brand).startsWith(word));
    return [...starts, ...matches.filter((b) => !starts.includes(b))];
  }, [brands, text]);

  const pick = (brand: string | null) => {
    setOpen(false);
    onChange(brand);
  };

  const row =
    "flex items-center gap-2 min-h-10 px-3 rounded-lg text-sm cursor-default select-none data-[selected=true]:bg-accent";
  const hidden = found.length - MAX_ROWS;

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) setText("");
      }}
    >
      <PopoverTrigger
        aria-label={`${t("brand")}: ${value ?? t("allBrands")}`}
        className={cn(
          "inline-flex items-center gap-1.5 h-10 max-w-[13rem] px-3 rounded-full bg-card border-[1.5px] text-sm transition-[border-color,transform] duration-150 ease-out hover:border-foreground active:scale-[0.97]",
          value ? "border-foreground font-semibold" : "border-border"
        )}
      >
        <Filter className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span className="truncate">{value ?? t("allBrands")}</span>
        <ChevronDown className="w-4 h-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      </PopoverTrigger>
      <PopoverContent
        ref={contentRef}
        align="start"
        collisionPadding={12}
        className="w-72 max-w-[calc(100vw-1.5rem)] max-h-[min(24rem,var(--radix-popover-content-available-height))] p-0 rounded-xl flex flex-col overflow-hidden"
        onOpenAutoFocus={(e) => {
          // On a phone, focusing the box would open the keyboard over the list.
          if (!window.matchMedia("(pointer: coarse)").matches) return;
          e.preventDefault();
          contentRef.current?.focus();
        }}
      >
        <Command shouldFilter={false} label={t("searchBrands")} className="flex flex-col min-h-0">
          <div className="flex items-center gap-2 px-3 border-b border-border focus-within:border-foreground">
            <Search className="w-4 h-4 shrink-0" strokeWidth={2.6} aria-hidden="true" />
            <Command.Input
              value={text}
              onValueChange={setText}
              maxLength={40}
              placeholder={t("searchBrands")}
              className="flex-1 min-w-0 h-11 bg-transparent text-base md:text-sm placeholder:text-muted-foreground focus-visible:outline-none"
            />
          </div>
          <Command.List label={t("brand")} className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-1.5">
            {!text && (
              <Command.Item value="all" onSelect={() => pick(null)} className={row}>
                <span className="flex-1">{t("allBrands")}</span>
                {!value && <Check className="w-4 h-4 shrink-0" aria-hidden="true" />}
              </Command.Item>
            )}
            {found.slice(0, MAX_ROWS).map(({ brand, count }) => (
              <Command.Item key={brand} value={`brand:${brand}`} onSelect={() => pick(brand)} className={row}>
                <span className="flex-1 min-w-0 break-words py-1">{brand}</span>
                <span className="text-xs text-muted-foreground tabular-nums">{count}</span>
                {value === brand && <Check className="w-4 h-4 shrink-0" aria-hidden="true" />}
              </Command.Item>
            ))}
          </Command.List>
          {(found.length === 0 || hidden > 0) && (
            <p className="px-4 py-3 text-xs text-muted-foreground border-t border-border" role="status">
              {found.length === 0
                ? t("noBrandMatch")
                : language === "en"
                  ? `${hidden} more. Type to find one.`
                  : `還有 ${hidden} 個品牌，輸入名稱來找。`}
            </p>
          )}
        </Command>
      </PopoverContent>
    </Popover>
  );
}
