import { ImageResponse } from "next/og";
import { IconBadge } from "./_lib/icon-badge";

export const alt = "Talent AI: see which candidates fit the job";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

// The same made-up example as the home page (see app/page.tsx).
const ROWS = [
  { label: "Engineering", score: 81.2 },
  { label: "Data Science", score: 64.8 },
  { label: "Finance", score: 22.1 },
];

/** The picture shown when someone shares a link to the site. */
export default function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: 80,
          background: "#fafafa",
          color: "#18181b",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", width: 500 }}>
          <div style={{ display: "flex", alignItems: "center", fontSize: 32 }}>
            <IconBadge size={52} fontSize={32} />
            <span style={{ marginLeft: 16 }}>Talent AI</span>
          </div>
          <div style={{ marginTop: 44, width: 360, fontSize: 64, lineHeight: 1.1, letterSpacing: -2 }}>
            See which candidates fit the job
          </div>
        </div>
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            width: 460,
            padding: "36px 40px 12px",
            background: "#ffffff",
            border: "2px solid #e4e4e7",
            borderRadius: 24,
          }}
        >
          {ROWS.map((row) => (
            <div key={row.label} style={{ display: "flex", flexDirection: "column", marginBottom: 32 }}>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 28 }}>
                <span>{row.label}</span>
                <span style={{ color: "#66666e" }}>{`${row.score}%`}</span>
              </div>
              <div style={{ display: "flex", marginTop: 14, height: 12, borderRadius: 6, background: "#f4f4f5" }}>
                <div style={{ width: `${row.score}%`, borderRadius: 6, background: "#4f46e5" }} />
              </div>
            </div>
          ))}
        </div>
      </div>
    ),
    size,
  );
}
