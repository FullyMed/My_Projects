import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Talent AI",
    short_name: "Talent AI",
    description: "Rank resumes against a job description.",
    start_url: "/dashboard/candidates",
    display: "standalone",
    background_color: "#e9ecf0", // matches --background in globals.css
    theme_color: "#ffffff", // matches --surface (the dashboard header) in globals.css
    icons: [
      { src: "/icon-192", sizes: "192x192", type: "image/png" },
      { src: "/icon-512", sizes: "512x512", type: "image/png" },
    ],
  };
}
