import { useLanguage } from "@/lib/i18n";
import type { Language } from "@/lib/i18n";
import { cn } from "@/lib/utils";

const OPTIONS: { value: Language; label: string; lang: string }[] = [
  { value: "en", label: "EN", lang: "en" },
  { value: "zh", label: "繁中", lang: "zh-Hant-TW" },
];

export function LanguageToggle() {
  const { language, setLanguage } = useLanguage();

  return (
    <div className="flex items-center shrink-0 bg-muted rounded-full p-0.5 gap-0.5">
      {OPTIONS.map((option) => {
        const active = language === option.value;
        return (
          <button
            key={option.value}
            type="button"
            lang={option.lang}
            aria-pressed={active}
            onClick={() => setLanguage(option.value)}
            className={cn(
              // The ::after pad stretches the tap area to about 44px tall without enlarging the pill.
              "relative rounded-full px-2 sm:px-3 h-8 text-xs font-medium transition-[color,background-color,transform] duration-150 ease-out active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring after:absolute after:-inset-y-1.5 after:inset-x-0",
              active
                ? "bg-card text-foreground font-semibold shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
