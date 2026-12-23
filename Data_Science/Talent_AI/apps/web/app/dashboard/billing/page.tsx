"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { apiFetch, errorMessage } from "@/lib/api";
import { Button, Card, ErrorText, Meter, PageHeader, Spinner } from "@/components/ui";

type UsageSummary = {
  plan: string;
  tokens_used: number;
  token_limit: number;
  tokens_remaining: number;
  period_start: string;
};

export default function BillingPage() {
  const searchParams = useSearchParams();
  const checkoutResult = searchParams.get("checkout");

  const [usage, setUsage] = useState<UsageSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [redirecting, setRedirecting] = useState<"checkout" | "portal" | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<UsageSummary>("/usage")
      .then(setUsage)
      .catch((err) => setError(errorMessage(err)))
      .finally(() => setLoading(false));
  }, []);

  // Stripe tells our server about the payment a few seconds after it sends the
  // customer back here, so look again until the plan changes.
  const [checks, setChecks] = useState(0);
  const waitingForPlan = checkoutResult === "success" && usage?.plan === "trial" && checks < 10;
  useEffect(() => {
    if (!waitingForPlan) return;
    const timer = setTimeout(async () => {
      try {
        setUsage(await apiFetch<UsageSummary>("/usage"));
      } catch {
        // The next check tries again.
      }
      setChecks((n) => n + 1);
    }, 2000);
    return () => clearTimeout(timer);
  }, [waitingForPlan, checks]);

  // Back from Stripe can show this page exactly as it was left, with the
  // button still loading.
  useEffect(() => {
    const onShow = (event: PageTransitionEvent) => {
      if (event.persisted) setRedirecting(null);
    };
    window.addEventListener("pageshow", onShow);
    return () => window.removeEventListener("pageshow", onShow);
  }, []);

  async function handleUpgrade() {
    setRedirecting("checkout");
    setError(null);
    try {
      const { url } = await apiFetch<{ url: string }>("/billing/checkout", { method: "POST" });
      window.location.href = url;
    } catch (err) {
      setError(errorMessage(err));
      setRedirecting(null);
    }
  }

  async function handleManageBilling() {
    setRedirecting("portal");
    setError(null);
    try {
      const { url } = await apiFetch<{ url: string }>("/billing/portal", { method: "POST" });
      window.location.href = url;
    } catch (err) {
      setError(errorMessage(err));
      setRedirecting(null);
    }
  }

  if (loading) {
    return (
      <div className="flex justify-center py-16">
        <Spinner className="h-6 w-6 text-muted" />
      </div>
    );
  }

  // Without this, a Pro customer would see "Trial" and an Upgrade button
  // whenever their usage failed to load.
  if (!usage) {
    return <ErrorText>{error ?? "We couldn't load your plan. Try again in a moment."}</ErrorText>;
  }

  const isPro = usage.plan === "pro";

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <PageHeader title="Billing" description="Your plan and this month's AI use." />

      {checkoutResult === "success" && (
        <Card className="px-5 py-4">
          <p role="status" className="font-semibold">
            {isPro
              ? "Thanks for subscribing. You're on the Pro plan now."
              : waitingForPlan
                ? "Thanks for subscribing. We're updating your plan, which can take a few seconds."
                : "Thanks for subscribing. Your plan hasn't updated yet, so refresh the page in a minute."}
          </p>
        </Card>
      )}
      {checkoutResult === "cancel" && (
        <Card className="px-5 py-4">
          <p className="text-sm text-muted">You cancelled checkout, so we didn&apos;t charge you.</p>
        </Card>
      )}
      {error && <ErrorText>{error}</ErrorText>}

      <Card className="divide-y divide-border">
        <div className="flex flex-wrap items-center justify-between gap-4 p-5 sm:p-7">
          <div>
            <h2 className="text-sm text-muted">Current plan</h2>
            <p className="display mt-1 text-4xl capitalize">{usage.plan}</p>
          </div>
          {isPro ? (
            <Button variant="secondary" loading={redirecting === "portal"} onClick={handleManageBilling}>
              Manage billing
            </Button>
          ) : (
            <Button loading={redirecting === "checkout"} onClick={handleUpgrade}>
              Upgrade to Pro
            </Button>
          )}
        </div>

        <div className="flex flex-col gap-3 p-5 sm:p-7">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <h2 className="font-bold">AI use this month</h2>
            <span className="text-sm text-muted tabular-nums">
              {usage.tokens_used.toLocaleString()} / {usage.token_limit.toLocaleString()} tokens
            </span>
          </div>
          <Meter
            value={(usage.tokens_used / usage.token_limit) * 100}
            tone={usage.tokens_used >= usage.token_limit ? "danger" : "pen"}
            className="h-4"
          />
          <p className="text-sm text-muted">Resets on the 1st.</p>
        </div>

        {!isPro && (
          <div className="p-5 sm:p-7">
            <h2 className="font-bold">What the Trial plan includes</h2>
            <ul className="mt-2 list-disc space-y-1 pl-5 marker:text-border-strong">
              <li>10 candidates</li>
              <li>3 jobs</li>
              <li>{usage.token_limit.toLocaleString()} AI tokens a month</li>
            </ul>
          </div>
        )}
      </Card>
    </div>
  );
}
