import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

// The dashboard isn't blocked here: a search engine has to be able to open a
// page to see the "noindex" header that next.config.ts puts on it.
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", allow: "/" }, sitemap: `${SITE_URL}/sitemap.xml` };
}
