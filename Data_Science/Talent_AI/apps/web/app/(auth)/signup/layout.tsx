import type { Metadata } from "next";

// The page itself is a client component, which can't export metadata.
export const metadata: Metadata = {
  title: "Sign up",
  description: "Create a free Talent AI account and rank up to 10 candidates against 3 jobs.",
  alternates: { canonical: "/signup" },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
