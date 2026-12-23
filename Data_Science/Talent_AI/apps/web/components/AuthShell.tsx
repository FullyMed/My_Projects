import type { ReactNode } from "react";
import { Logo } from "./ui";

/** Every page about getting into your account: the yellow field, and the form
 * as the top sheet of a small pile. */
export function AuthShell({ children, footer }: { children: ReactNode; footer?: ReactNode }) {
  return (
    <main className="flex flex-1 flex-col bg-field px-4 pb-16 text-field-foreground sm:px-6">
      <div className="mx-auto w-full max-w-6xl py-5">
        <a href="/" className="inline-block rounded-control" aria-label="Talent AI home">
          <Logo className="text-lg" />
        </a>
      </div>
      <div className="flex flex-1 flex-col items-center justify-center gap-7 py-6">
        <div className="relative isolate w-full max-w-md">
          <div aria-hidden="true" className="absolute inset-0 -z-10 rotate-[2.2deg] rounded-sheet bg-surface shadow-sheet" />
          <div aria-hidden="true" className="absolute inset-0 -z-10 -rotate-[1.4deg] rounded-sheet bg-surface shadow-sheet" />
          <div className="rounded-sheet bg-surface p-6 text-foreground shadow-sheet sm:p-8">{children}</div>
        </div>
        {footer && <p className="text-sm text-field-muted">{footer}</p>}
      </div>
    </main>
  );
}

/** Links on the yellow field: ink, underlined, because blue on yellow is loud. */
export const fieldLinkClass =
  "rounded-sm font-semibold text-field-foreground underline decoration-2 underline-offset-4 hover:no-underline";
