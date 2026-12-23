import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV === "development";

// What the pages may load and talk to: this site, our API and Supabase. An
// injected script can't send resumes anywhere else. Inline scripts have to stay
// allowed, because Next puts its page data in them and a nonce would mean no
// page could be prerendered. A new outside service has to be added here.
const connectTo = [process.env.NEXT_PUBLIC_API_URL, process.env.NEXT_PUBLIC_SUPABASE_URL]
  .filter((url): url is string => Boolean(url))
  .map((url) => new URL(url).origin);

const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  `connect-src 'self' ${connectTo.join(" ")}${isDev ? " ws:" : ""}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

// Pages for signed-in users and password links don't belong in search results.
const PRIVATE_PAGES = ["/dashboard/:path*", "/forgot-password", "/reset-password"];

const nextConfig: NextConfig = {
  poweredByHeader: false, // don't advertise the framework (X-Powered-By)
  async headers() {
    return [
      ...PRIVATE_PAGES.map((source) => ({
        source,
        headers: [{ key: "X-Robots-Tag", value: "noindex" }],
      })),
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: contentSecurityPolicy },
          // MIME-sniffing protection -- stops a browser from executing an
          // uploaded/served file as something other than its declared type.
          { key: "X-Content-Type-Options", value: "nosniff" },
          // Clickjacking protection -- this dashboard never needs to be
          // embedded in another site's iframe.
          { key: "X-Frame-Options", value: "DENY" },
          // Don't leak the full URL (which can carry a job/candidate id) to
          // third-party sites via the Referer header on outbound links.
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          // Disable browser features this app never uses.
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
};

export default nextConfig;
