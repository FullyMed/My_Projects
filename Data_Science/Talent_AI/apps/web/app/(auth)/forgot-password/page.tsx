"use client";

import { useState, type FormEvent } from "react";
import { createClient } from "@/lib/supabase/client";
import { friendlyAuthError } from "@/lib/authErrors";
import { Button, Card, ErrorText, Field, Input, Logo } from "@/components/ui";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError(null);

    // The address has to be on the Redirect URLs list in Supabase Auth.
    // Otherwise the link in the email opens the home page instead.
    const { error: resetError } = await createClient().auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });

    setLoading(false);
    if (resetError) {
      setError(friendlyAuthError(resetError, "send the link"));
      return;
    }
    setSent(true);
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-6 px-4 py-10 sm:px-6">
      <a href="/" className="rounded-md" aria-label="Talent AI home">
        <Logo />
      </a>
      <Card className="w-full max-w-sm p-6">
        {sent ? (
          <div role="status" className="reveal flex flex-col gap-1">
            <h1 className="text-lg font-semibold">Check your email</h1>
            {/* "If": Supabase doesn't say whether the account exists. */}
            <p className="text-sm text-muted">
              If there&apos;s an account for <span className="break-all text-foreground">{email}</span>,
              we&apos;ve sent it a link to choose a new password. Open the link in this browser.
            </p>
          </div>
        ) : (
          <>
            <div className="mb-6 flex flex-col gap-1">
              <h1 className="text-lg font-semibold">Forgot your password?</h1>
              <p className="text-sm text-muted">
                Enter your work email and we&apos;ll send you a link to choose a new one.
              </p>
            </div>
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
              <Field label="Work email" htmlFor="forgot-email">
                <Input
                  id="forgot-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  required
                />
              </Field>
              {error && <ErrorText>{error}</ErrorText>}
              <Button type="submit" loading={loading} className="mt-1 w-full">
                {loading ? "Sending..." : "Send the link"}
              </Button>
            </form>
          </>
        )}
      </Card>
      <p className="text-sm text-muted">
        Remembered it?{" "}
        <a className="font-medium text-accent hover:text-accent-hover" href="/login">
          Log in
        </a>
      </p>
    </main>
  );
}
