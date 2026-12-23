"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { friendlyAuthError } from "@/lib/authErrors";
import { Button, Card, ErrorText, Field, Input, Logo, Spinner } from "@/components/ui";

export default function ResetPasswordPage() {
  const [link, setLink] = useState<"checking" | "ok" | "bad">("checking");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  useEffect(() => {
    // Supabase puts an error in the address when the link is old or was used.
    const failed = /[?#&]error(_code)?=/.test(window.location.href);
    // The client trades the link's code for a session as it starts up, and
    // getSession() waits for that. It only works in the browser that asked for
    // the link, because the other half of the code is stored there.
    createClient()
      .auth.getSession()
      .then(({ data }) => setLink(data.session && !failed ? "ok" : "bad"))
      .catch(() => setLink("bad"));
  }, []);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError(null);

    const supabase = createClient();
    const { error: updateError } = await supabase.auth.updateUser({ password });
    if (updateError) {
      setLoading(false);
      setError(friendlyAuthError(updateError, "save the password"));
      return;
    }
    // Whoever knew the old password shouldn't stay logged in somewhere else.
    await supabase.auth.signOut({ scope: "others" });
    router.replace("/dashboard/candidates");
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-6 px-4 py-10 sm:px-6">
      <a href="/" className="rounded-md" aria-label="Talent AI home">
        <Logo />
      </a>
      <Card className="w-full max-w-sm p-6">
        {link === "checking" && (
          <div className="flex justify-center py-6">
            <Spinner className="h-6 w-6 text-muted" />
          </div>
        )}
        {link === "bad" && (
          <div role="alert" className="flex flex-col gap-1">
            <h1 className="text-lg font-semibold">This link doesn&apos;t work anymore</h1>
            <p className="text-sm text-muted">
              It may be old or already used, or you may have asked for it in a different browser.{" "}
              <a className="font-medium text-accent hover:text-accent-hover" href="/forgot-password">
                Ask for a new link
              </a>
              .
            </p>
          </div>
        )}
        {link === "ok" && (
          <>
            <h1 className="mb-6 text-lg font-semibold">Choose a new password</h1>
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
              <Field label="New password" htmlFor="reset-password" hint="At least 8 characters. This logs you out on your other devices.">
                <Input
                  id="reset-password"
                  type="password"
                  autoComplete="new-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  required
                  minLength={8}
                />
              </Field>
              {error && <ErrorText>{error}</ErrorText>}
              <Button type="submit" loading={loading} className="mt-1 w-full">
                {loading ? "Saving..." : "Save password"}
              </Button>
            </form>
          </>
        )}
      </Card>
    </main>
  );
}
