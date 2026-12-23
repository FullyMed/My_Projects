import type { ReactNode } from "react";
import { Logo } from "./ui";

/** Shared nav/footer chrome + prose styling for standalone legal pages
 * (Terms, Privacy). Public route, outside the dashboard -- works whether
 * the visitor is signed in or not, so it doesn't read auth state. Content
 * is plain semantic HTML (h2/p/ul/strong) passed as children; this file
 * only owns layout and typography. */
export function LegalPageLayout({
  title,
  lastUpdated,
  children,
}: {
  title: string;
  lastUpdated: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-1 flex-col">
      <header className="bg-field text-field-foreground">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <a href="/" className="rounded-control" aria-label="Talent AI home">
            <Logo className="text-lg" />
          </a>
          <a href="/" className="inline-flex min-h-11 items-center rounded-sm text-sm font-semibold underline-offset-4 hover:underline">
            Back to home
          </a>
        </div>
        <div className="mx-auto max-w-4xl px-4 pt-8 pb-10 sm:px-6 sm:pt-14 sm:pb-14">
          <h1 className="display text-[clamp(2.25rem,1.6rem+2.6vw,3.75rem)]">{title}</h1>
          <p className="mt-3 text-field-muted">Last updated: {lastUpdated}</p>
        </div>
      </header>

      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-10 sm:px-6 sm:py-14">
        <div
          className="flex flex-col gap-10 bg-surface p-6 leading-relaxed text-foreground shadow-sheet rounded-sheet sm:p-12
            [&_section]:max-w-[68ch]
            [&_h2]:mb-3 [&_h2]:text-xl [&_h2]:font-bold [&_h2]:tracking-tight
            [&_p]:mb-3 [&_p:last-child]:mb-0
            [&_ul]:mb-3 [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-5 [&_li]:marker:text-border-strong
            [&_a]:break-words [&_a]:text-accent [&_a]:underline [&_a]:underline-offset-2 [&_a]:hover:text-accent-hover
            [&_strong]:font-semibold"
        >
          {children}
        </div>
      </main>

      <footer className="border-t border-border-strong">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-4 px-4 py-6 text-sm sm:px-6">
          <Logo />
          <nav aria-label="Legal" className="flex gap-6">
            <a href="/terms" className="inline-flex min-h-10 items-center rounded-sm underline-offset-4 hover:underline">
              Terms of Use
            </a>
            <a href="/privacy" className="inline-flex min-h-10 items-center rounded-sm underline-offset-4 hover:underline">
              Privacy Policy
            </a>
          </nav>
        </div>
      </footer>
    </div>
  );
}
