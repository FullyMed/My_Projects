import type { Metadata } from "next";
import { AuthShell } from "@/components/AuthShell";
import { buttonClass } from "@/components/ui";

export const metadata: Metadata = {
  title: "Page not found",
};

// Root-level not-found.tsx doubles as this app's global 404: Next.js
// renders it for any unmatched URL, not only an explicit notFound() call.
// It sits inside the root layout (app/layout.tsx), so it picks up
// globals.css's light/dark theming -- no separate styling needed.
export default function NotFound() {
  return (
    <AuthShell>
      <div aria-hidden="true" className="mb-6 flex flex-col gap-2">
        <span className="redacted h-6 w-1/2" />
        <span className="redacted h-3 w-4/5" />
        <span className="redacted h-3 w-3/5" />
      </div>
      <h1 className="display text-3xl">We can&apos;t find that page</h1>
      <p className="mt-3 text-muted">The link may be broken, or the page may have moved.</p>
      <a href="/" className={buttonClass("primary", "mt-6")}>
        Back to home
      </a>
    </AuthShell>
  );
}
