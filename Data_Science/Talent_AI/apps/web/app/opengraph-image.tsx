import { ImageResponse } from "next/og";
import { JOBS, RESUMES } from "@/lib/example";
import { IconBadge } from "./_lib/icon-badge";

export const alt = "Talent AI: see which candidates fit the job";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const INK = "#15171c";

/** The picture shown when someone shares a link to the site: the top three of
 * the home page's first example, as a pile of sheets. */
export default function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          background: "#f7ec32",
          color: INK,
          padding: "72px 72px 0",
          justifyContent: "space-between",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", width: 520 }}>
          <div style={{ display: "flex", alignItems: "center", fontSize: 34 }}>
            <IconBadge size={56} />
            <span style={{ marginLeft: 16 }}>Talent AI</span>
          </div>
          <div style={{ marginTop: 72, fontSize: 84, lineHeight: 1.02, letterSpacing: -4 }}>
            See which candidates fit the job
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", width: 480 }}>
          {JOBS[0].ranking.slice(0, 3).map(({ id, score }, i) => (
            <div
              key={id}
              style={{
                display: "flex",
                flexDirection: "column",
                height: 210,
                marginTop: i ? -24 : 0,
                padding: "26px 32px",
                background: "#ffffff",
                boxShadow: "0 10px 30px rgba(30, 38, 56, 0.25)",
                transform: `rotate(${[-1.5, 1, -0.6][i]}deg)`,
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 32 }}>
                <span>{RESUMES[id].role}</span>
                <span>{`${score}%`}</span>
              </div>
              <div style={{ display: "flex", marginTop: 20, height: 26, background: "#f2f4f7" }}>
                <div
                  style={{
                    width: `${score}%`,
                    borderRadius: "3px 9px 5px 7px",
                    background: ["#f8ec3e", "#ffafd0", "#a3dcff"][i],
                  }}
                />
              </div>
              <div style={{ display: "flex", marginTop: 20, width: 240, height: 14, background: INK }} />
            </div>
          ))}
        </div>
      </div>
    ),
    size,
  );
}
