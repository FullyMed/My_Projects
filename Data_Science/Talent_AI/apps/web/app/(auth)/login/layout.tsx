import type { Metadata } from "next";

// The page itself is a client component, which can't export metadata.
export const metadata: Metadata = {
  title: "Log in",
  description: "Log in to Talent AI to rank your candidates against your jobs.",
  alternates: { canonical: "/login" },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
