// Contrast, text size, tap targets, headings, sideways scrolling and console errors on every page,
// in both themes and languages, and at eight window widths.
import { desk, open, phone, runJobs, sleep } from "./harness.mjs";

const PAGES = {
  home: "/",
  search: "/search?q=milk+tea",
  "category search": "/search?category=fresh-fruits&subcategory=Tropical+Fruits",
  "no results": "/search?category=beverages&q=shampoo",
  "no match": "/search?q=chocolte+mlk+bar",
  "empty category": "/search?category=nursery-care&subcategory=nothing",
  category: "/category/oil-condiments",
  product: "/product/c1",
  "product without aisle": "/product/900",
  saved: "/favorites",
  map: "/store-map?store=px_wufeng_01&aisle=9",
  "map without data": "/store-map?store=demo_kaohsiung_01",
  terms: "/terms",
  privacy: "/privacy",
  "not found": "/nope",
};
const stored = {
  "px-favorites": JSON.stringify(["a1", "c1", "200", "300"]),
  "px-recent-searches": JSON.stringify(["milk", "豆腐", "a very long search that somebody once typed here", "統一泡麵", "rice"]),
};

/** Runs inside the page. */
const measure = () => {
  // A canvas turns every way of writing a color (rgb, oklab, color-mix) into red, green, blue, alpha.
  const canvas = Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d", { willReadFrequently: true });
  const parse = (color) => {
    canvas.clearRect(0, 0, 1, 1);
    canvas.fillStyle = color;
    canvas.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = canvas.getImageData(0, 0, 1, 1).data;
    return [r, g, b, a / 255];
  };
  const lin = (c) => ((c /= 255) <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const light = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  const over = (a, b) => (a[3] >= 1 ? a : [0, 1, 2].map((i) => a[i] * a[3] + b[i] * (1 - a[3])).concat(1));
  const background = (element) => {
    const layers = [];
    for (let x = element; x; x = x.parentElement) {
      const c = parse(getComputedStyle(x).backgroundColor);
      if (c[3] > 0) layers.push(c);
      if (c[3] >= 1) break;
      // The page tint is a layer of its own beside the content: 26% at the top, fading to nothing.
      const tint = x.querySelector(":scope > .home-tint");
      if (tint && getComputedStyle(tint).opacity === "1") {
        const area = tint.getBoundingClientRect();
        const left = 1 - (element.getBoundingClientRect().top - area.top) / area.height;
        if (left > 0) layers.push([...parse(getComputedStyle(x).getPropertyValue("--zone")).slice(0, 3), 0.26 * left]);
      }
    }
    return layers.reverse().reduce((below, layer) => over(layer, below), [255, 255, 255, 1]);
  };
  const bad = [];
  for (const e of document.body.querySelectorAll("*")) {
    const style = getComputedStyle(e);
    const r = e.getBoundingClientRect();
    if (r.width <= 1 || style.visibility === "hidden" || e.closest("svg svg, [role=img], .sr-only")) continue;
    let opacity = 1;
    for (let x = e; x; x = x.parentElement) opacity *= +getComputedStyle(x).opacity;
    if (opacity < 0.99) continue;
    const text = [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    const icon = e.tagName === "svg";
    if (!text && !icon) continue;
    const size = parseFloat(style.fontSize);
    if (text && size < 12) bad.push(`${size}px "${e.textContent.trim().slice(0, 30)}"`);
    const back = background(e);
    const [a, b] = [light(over(parse(style.color), back)), light(back)];
    const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    const large = size >= 24 || (size >= 18.66 && +style.fontWeight >= 700);
    if (ratio < (icon || large ? 3 : 4.5)) bad.push(`${ratio.toFixed(2)} "${(e.textContent.trim() || e.outerHTML).slice(0, 40)}"`);
  }
  if (matchMedia("(pointer: coarse)").matches)
    for (const e of document.querySelectorAll("button, a, input")) {
      const r = e.getBoundingClientRect();
      if (r.width > 1 && (r.height < 24 || r.width < 24)) bad.push(`small target ${r.width | 0}x${r.height | 0} "${(e.ariaLabel || e.textContent).slice(0, 30)}"`);
    }
  const wide = document.documentElement.scrollWidth - innerWidth;
  if (wide > 0) bad.push(`${wide}px too wide`);
  const titles = document.querySelectorAll("h1").length;
  if (titles !== 1) bad.push(`${titles} h1 headings`);
  for (const e of document.querySelectorAll("img:not([alt]), button, a"))
    if (e.tagName === "IMG" || !(e.ariaLabel || e.textContent.trim() || e.querySelector("img[alt]:not([alt=''])"))) bad.push("no name: " + e.outerHTML.slice(0, 60));
  return [...new Set(bad)];
};

/** Returns how many screens have a problem. */
export const checkLooks = async () => {
  let count = 0;
  let failed = 0;
  const look = (label, url, ctx, language) => async () => {
    const p = await open(url, { ctx, stored: { ...stored, "px-lang": language } });
    await p.locator("main h1").waitFor({ state: "attached" });
    await sleep(1300); // the entrances and the map's route
    const bad = [...(await p.evaluate(measure)), ...p.errors];
    count++;
    if (!bad.length) return;
    failed++;
    console.log("FAIL", label, JSON.stringify(bad));
  };
  const jobs = Object.entries(PAGES).flatMap(([name, url]) => [
    ...["light", "dark"].flatMap((colorScheme) => [
      look(`${name}, computer, ${colorScheme}, en`, url, { ...desk, colorScheme }, "en"),
      look(`${name}, phone, ${colorScheme}, zh`, url, { ...phone, colorScheme }, "zh"),
    ]),
    look(`${name}, phone, light, en`, url, phone, "en"),
  ]);
  for (const width of [320, 360, 420, 640, 768, 1023, 1024, 1920])
    for (const name of ["home", "category search", "product", "map"])
      jobs.push(look(`${name}, ${width}px`, PAGES[name], { viewport: { width, height: 800 } }, "en"));
  await runJobs(jobs);
  console.log(count - failed, "of", count, "screens look right");
  return failed;
};
