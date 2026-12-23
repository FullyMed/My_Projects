"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { apiFetch } from "@/lib/api";
import { Button, Logo, Meter, Spinner } from "@/components/ui";

const navItems = [
  { href: "/dashboard/candidates", label: "Candidates" },
  { href: "/dashboard/jobs", label: "Jobs" },
  { href: "/dashboard/billing", label: "Billing" },
];

type UsageSummary = {
  plan: string;
  tokens_used: number;
  token_limit: number;
  tokens_remaining: number;
};

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [email, setEmail] = useState<string | null>(null);
  const [usage, setUsage] = useState<UsageSummary | null>(null);
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    const supabase = createClient();
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!session) {
        router.replace("/login");
        return;
      }
      setEmail(session.user.email ?? null);
      setReady(true);
    });
    // Logged out in another tab, or the session can't be renewed anymore.
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") router.replace("/login");
    });
    return () => data.subscription.unsubscribe();
  }, [router]);

  useEffect(() => {
    if (!ready) return;
    apiFetch<UsageSummary>("/usage").then(setUsage).catch(() => setUsage(null));
  }, [ready]);

  async function handleSignOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.replace("/login");
  }

  if (!ready) {
    return (
      <main className="flex min-h-screen items-center justify-center">
        <Spinner className="h-6 w-6 text-muted" />
      </main>
    );
  }

  const usedPercent = usage
    ? Math.min(100, Math.round((usage.tokens_used / usage.token_limit) * 100))
    : 0;

  // On a phone: brand and Log out on top, the page tabs underneath. From lg up
  // there's room for everything in one row.
  return (
    <div className="min-h-screen">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50 focus:rounded-control focus:bg-surface focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:shadow-sheet"
      >
        Skip to main content
      </a>
      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-8 px-4 sm:px-6">
          <a
            href="/dashboard/candidates"
            className="my-3 rounded-control"
            aria-label="Talent AI, go to Candidates"
          >
            <Logo />
          </a>
          <nav
            aria-label="Main"
            className="order-last -mx-2 flex w-full gap-1 border-t border-border py-1 sm:gap-2 lg:order-none lg:mx-0 lg:w-auto lg:border-0"
          >
            {navItems.map((item) => {
              // Prefix match, so a job's own page still highlights Jobs.
              const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <a
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className="group inline-flex min-h-11 items-center rounded-control px-2 text-sm font-semibold"
                >
                  <span
                    data-active={active || undefined}
                    className={`swipe px-1.5 py-1 ${active ? "" : "text-muted group-hover:text-foreground"}`}
                  >
                    {item.label}
                  </span>
                </a>
              );
            })}
          </nav>
          <div className="ml-auto flex min-w-0 items-center gap-4 text-sm">
            {usage && (
              <a
                href="/dashboard/billing"
                className="hidden shrink-0 flex-col gap-1 rounded-control sm:flex"
                title={`You've used ${usage.tokens_used.toLocaleString()} of your ${usage.token_limit.toLocaleString()} AI tokens this month. The count resets on the 1st.`}
              >
                <span className="text-xs text-muted tabular-nums">AI use this month: {usedPercent}%</span>
                <Meter
                  value={usedPercent}
                  tone={usage.tokens_used >= usage.token_limit ? "danger" : "pen"}
                  className="h-1.5"
                />
              </a>
            )}
            <span className="hidden max-w-52 truncate text-muted md:block" title={email ?? undefined}>
              {email}
            </span>
            <Button variant="ghost" onClick={handleSignOut} className="-mr-3 px-3">
              Log out
            </Button>
          </div>
        </div>
      </header>
      <main id="main" tabIndex={-1} className="mx-auto max-w-6xl px-4 py-8 outline-none sm:px-6 sm:py-12">
        {children}
      </main>
    </div>
  );
}
