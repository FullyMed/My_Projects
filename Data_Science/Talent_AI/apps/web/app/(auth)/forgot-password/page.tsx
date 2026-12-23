"use client";

import { useState, type FormEvent } from "react";
import { createClient } from "@/lib/supabase/client";
import { friendlyAuthError } from "@/lib/authErrors";
import { AuthShell, fieldLinkClass } from "@/components/AuthShell";
import { Button, ErrorText, Field, Input } from "@/components/ui";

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
    <AuthShell
      footer={
        <>
          Remembered it?{" "}
          <a className={fieldLinkClass} href="/login">
            Log in
          </a>
        </>
      }
    >
      {sent ? (
        <div role="status" className="reveal flex flex-col gap-2">
          <h1 className="display text-2xl">Check your email</h1>
          {/* "If": Supabase doesn't say whether the account exists. */}
          <p className="text-sm text-muted">
            If there&apos;s an account for <span className="break-all text-foreground">{email}</span>,
            we&apos;ve sent it a link to choose a new password. Open the link in this browser.
          </p>
        </div>
      ) : (
        <>
          <div className="mb-6 flex flex-col gap-2">
            <h1 className="display text-2xl">Forgot your password?</h1>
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
    </AuthShell>
  );
}
