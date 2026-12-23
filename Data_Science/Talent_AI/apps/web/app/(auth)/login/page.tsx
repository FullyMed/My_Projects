"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { friendlyAuthError } from "@/lib/authErrors";
import { AuthShell, fieldLinkClass } from "@/components/AuthShell";
import { Button, ErrorText, Field, Input } from "@/components/ui";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError(null);

    const supabase = createClient();
    const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });

    setLoading(false);
    if (signInError) {
      setError(friendlyAuthError(signInError, "log in"));
      return;
    }
    router.push("/dashboard/candidates");
  }

  return (
    <AuthShell
      footer={
        <>
          No account yet?{" "}
          <a className={fieldLinkClass} href="/signup">
            Sign up
          </a>
        </>
      }
    >
      <div className="mb-6 flex flex-col gap-2">
        <h1 className="display text-2xl">Log in</h1>
        <p className="text-sm text-muted">Good to see you again.</p>
      </div>
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <Field label="Work email" htmlFor="login-email">
          <Input
            id="login-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />
        </Field>
        <Field label="Password" htmlFor="login-password">
          <Input
            id="login-password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
          />
        </Field>
        <a
          href="/forgot-password"
          className="-mt-2 self-start rounded-sm py-1 text-sm text-accent underline underline-offset-2 hover:text-accent-hover"
        >
          Forgot your password?
        </a>
        {error && <ErrorText>{error}</ErrorText>}
        <Button type="submit" loading={loading} className="mt-1 w-full">
          {loading ? "Logging in..." : "Log in"}
        </Button>
      </form>
    </AuthShell>
  );
}
