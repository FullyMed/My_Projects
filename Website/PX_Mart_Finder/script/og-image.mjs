// npm run og-image: draws client/public/og-image.png, the picture shown when someone shares a link.
// Needs Google Chrome and playwright-core (see tests/browser/harness.mjs). The floor plan is a
// simplified copy of the one in client/src/lib/store-layout.ts, with the route to aisle 1.
import { readFileSync } from "node:fs";
import { loadChromium } from "../tests/browser/harness.mjs";
import { root } from "../tests/load.mjs";

const font = readFileSync(`${root}client/public/fonts/atkinson-hyperlegible-next-latin.woff2`).toString("base64");

const FRESH = "#1E9E5A";
const zones = { 1: FRESH, 2: FRESH, 4: "#F08C00", 5: "#D6336C", 8: "#F2C200", 9: "#DB4A2B", 10: "#2F80ED", 11: "#2F80ED" };
const blocks = {
  1: [118, 322, 88, 36], 2: [226, 322, 88, 36], 3: [46, 84, 22, 196], 4: [88, 84, 22, 196], 5: [130, 84, 22, 196],
  6: [172, 84, 22, 196], 7: [214, 84, 22, 196], 8: [256, 84, 22, 196], 9: [310, 70, 24, 214], 10: [188, 26, 144, 24], 11: [28, 26, 150, 24],
};
const aisles = Object.entries(blocks)
  .map(([n, [x, y, w, h]]) => {
    const target = n === "1";
    const color = zones[n];
    const fill = target ? color : color ? `color-mix(in oklab, ${color} 30%, #fff)` : "#E6E8E2";
    const [cx, cy] = [x + w / 2, h > w ? y + 14 : y + h / 2];
    return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="4" fill="${fill}" stroke="${target ? "#16191D" : color ?? "#D5D8D0"}" stroke-width="${target ? 2.5 : 1.5}"/>
      <circle cx="${cx}" cy="${cy}" r="9.5" fill="#fff" stroke="${color ? "#16191D" : "#D5D8D0"}" stroke-width="1.5"/>
      <text x="${cx}" y="${cy + 3.8}" text-anchor="middle" font-size="11" font-weight="800" fill="${color ? "#16191D" : "#4F5560"}">${n}</text>`;
  })
  .join("");
const route = "M 60 466 L 60 300 L 162 300 L 162 312";

const html = `<!doctype html><style>
  @font-face { font-family: A; src: url(data:font/woff2;base64,${font}); font-weight: 200 800; }
  * { box-sizing: border-box; margin: 0; }
  body { width: 1200px; height: 630px; display: flex; font-family: A; color: #16191D; background: #F3F4F1; }
  .text { flex: 1; padding: 72px 0 72px 80px; display: flex; flex-direction: column; }
  .chip { align-self: start; border: 3px solid #16191D; border-radius: 99px; padding: 8px 20px; font-size: 26px; font-weight: 600; }
  h1 { font-size: 88px; line-height: 1.04; letter-spacing: -.025em; font-weight: 800; margin-top: 44px; }
  h1 span { display: block; color: color-mix(in oklab, ${FRESH} 58%, #16191D); }
  p { margin-top: auto; font-size: 34px; font-weight: 700; }
  small { display: block; margin-top: 6px; font-size: 26px; font-weight: 500; color: #4F5560; }
  .plan { width: 430px; margin: 36px 72px 36px 0; background: #fff; border: 2px solid #D5D8D0; border-radius: 28px; padding: 14px; }
</style>
<div class="text"><div class="chip">Unofficial demo</div>
  <h1>Find it fast.<span>Then follow the line.</span></h1>
  <p>PX Mart Finder<small>5,084 products, in English and Traditional Chinese</small></p></div>
<svg class="plan" viewBox="0 0 360 480"><path d="M 96 470 H 350 V 10 H 10 V 470 H 24" fill="none" stroke="#16191D" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>
  ${[204, 250, 296].map((x) => `<rect x="${x}" y="404" width="30" height="20" rx="3" fill="#E6E8E2" stroke="#D5D8D0" stroke-width="1.5"/>`).join("")}
  ${aisles}
  <g fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="${route}" stroke="#16191D" stroke-width="11"/><path d="${route}" stroke="${FRESH}" stroke-width="7"/></g>
  <circle cx="162" cy="312" r="8" fill="${FRESH}" stroke="#16191D" stroke-width="2.5"/>
  <text x="76" y="462" font-size="14" font-weight="800" fill="#16191D">Entrance</text></svg>`;

const count = JSON.parse(readFileSync(`${root}client/src/data/products.json`, "utf8")).length.toLocaleString("en");
const chromium = await loadChromium();
const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.setContent(html.replace("5,084", count));
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: `${root}client/public/og-image.png` });
await browser.close();
console.log("client/public/og-image.png");
