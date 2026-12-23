import type { Metadata } from "next";
import { Special_Gothic } from "next/font/google";
import "./globals.css";
import { ServiceNotice } from "@/components/ServiceNotice";
import { SITE_DESCRIPTION, SITE_URL } from "@/lib/site";

// The width axis is what makes the headlines wide (.display in globals.css).
// Next downloads the font at build time and serves it from this site.
const specialGothic = Special_Gothic({
  variable: "--font-special-gothic",
  subsets: ["latin"],
  axes: ["wdth"],
  adjustFontFallback: false, // Next has no metrics for this font and would warn on every build
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: "Talent AI: rank resumes against a job description", template: "%s | Talent AI" },
  description: SITE_DESCRIPTION,
  openGraph: { siteName: "Talent AI", type: "website", locale: "en_US" },
  twitter: { card: "summary_large_image" },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${specialGothic.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <ServiceNotice />
        {children}
      </body>
    </html>
  );
}
