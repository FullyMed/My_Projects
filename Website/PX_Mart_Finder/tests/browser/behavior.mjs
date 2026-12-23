// What the site has to do. Most of these were real bugs once; the name says what should happen.
import assert from "node:assert/strict";
import { check, open, phone, site, sleep, until } from "./harness.mjs";

const box = (p) => p.locator("main input[type=search]");
const heading = (p) => p.locator("main h2").first();
const ids = (n) => JSON.stringify(n);
/** The search page once its first results are drawn. */
const search = async (query, options) => {
  const p = await open("/search" + query, options);
  await heading(p).waitFor();
  return p;
};
const urlHas = (p, text) => until(() => p.url().includes(text));

check("tapping a product opens its page without freezing", async () => {
  const p = await search("?q=milk", { ctx: phone });
  await p.locator("main h3").nth(3).waitFor();
  await sleep(600);
  const start = Date.now();
  await p.locator("main h3").first().tap();
  await p.locator("[data-hero-photo]").waitFor();
  // The browser draws nothing while the photo transition waits, so this only resolves once it ends
  await p.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
  assert.ok(Date.now() - start < 2500, `took ${Date.now() - start} ms`);
  await sleep(4500);
  assert.deepEqual(p.errors, []);
});

check("a product opens with reduced motion too", async () => {
  const p = await search("?q=milk", { ctx: { ...phone, reducedMotion: "reduce" } });
  await p.locator("main h3").first().tap();
  assert.ok(await urlHas(p, "/product/"));
  assert.deepEqual(p.errors, []);
});

for (const [name, ctx] of [["phone", phone], ["computer", undefined]])
  check(`the brand list fits on a ${name} screen and can be searched`, async () => {
    const p = await search("", { ctx });
    await p.getByRole("button", { name: "Brand: All brands" }).click();
    const input = p.getByPlaceholder("Search brands");
    await input.waitFor();
    await sleep(300);
    const area = await p.locator("[data-radix-popper-content-wrapper]").boundingBox();
    const { width, height } = p.viewportSize();
    assert.ok(area.y >= 0 && area.y + area.height <= height, `ends at ${area.y + area.height} of ${height}`);
    assert.ok(area.x >= 0 && area.x + area.width <= width);
    await input.fill("lays");
    await p.getByRole("option", { name: /^Lay's/ }).click();
    assert.ok(await urlHas(p, "brand=Lay"));
    await p.getByRole("button", { name: "Brand: Lay's" }).waitFor();
    assert.match(await heading(p).textContent(), /^\d+ results$/);
  });

check("the brand list works from the keyboard and closes with Escape", async () => {
  const p = await search("?q=milk");
  await p.getByRole("button", { name: "Brand: All brands" }).focus();
  await p.keyboard.press("Enter");
  await p.getByPlaceholder("Search brands").waitFor();
  await p.keyboard.type("zzzz");
  await p.getByText("No brand here matches that.").waitFor();
  await p.keyboard.press("Escape");
  assert.ok(await until(() => p.evaluate(() => document.activeElement.ariaLabel === "Brand: All brands")));
  await p.keyboard.press("Enter");
  await p.getByPlaceholder("Search brands").waitFor();
  await p.keyboard.type("mei");
  await p.keyboard.press("Enter");
  assert.ok(await urlHas(p, "brand="));
});

check("a search for 'constructor' doesn't crash", async () => {
  const p = await search("?q=constructor");
  await p.getByText("No products match that search").first().waitFor();
  assert.deepEqual(p.errors, []);
});

check("% and & in a search arrive as they were typed", async () => {
  const p = await search("");
  for (const text of ["100%beef", "salt & pepper", "a+b=c", "50% off #1"]) {
    await box(p).fill(text);
    assert.ok(await until(async () => new URL(p.url()).searchParams.get("q") === text), p.url());
    await sleep(400);
    assert.equal(await box(p).inputValue(), text);
  }
});

check("an endless search is cut short and doesn't freeze the page", async () => {
  const long = "chocolate milk tea with bubbles ".repeat(60);
  const p = await search("?q=" + encodeURIComponent(long));
  assert.ok((await box(p).inputValue()).length <= 100);
  const start = Date.now();
  await box(p).fill("x " + long);
  await sleep(500);
  await p.evaluate(() => 1);
  assert.ok(Date.now() - start < 3000);
});

check("half-typed Zhuyin doesn't replace the results", async () => {
  const p = await search("?q=milk");
  const before = await heading(p).textContent();
  await box(p).click();
  await box(p).fill("");
  assert.ok(await until(() => !p.url().includes("q=")));
  const cdp = await p.context().newCDPSession(p);
  await cdp.send("Input.imeSetComposition", { text: "ㄋㄧㄡ", selectionStart: 3, selectionEnd: 3 });
  await sleep(700);
  assert.ok(!p.url().includes("q="), p.url());
  assert.match(await heading(p).textContent(), /results$/);
  await cdp.send("Input.insertText", { text: "牛奶" });
  assert.ok(await until(async () => new URL(p.url()).searchParams.get("q") === "牛奶"));
  assert.notEqual(await heading(p).textContent(), before);
});

check("a search with no match in a category offers the whole store", async () => {
  const p = await search("?category=beverages&q=shampoo&sort=name");
  await p.getByRole("button", { name: /^Show \d+ matches from the whole store$/ }).click();
  assert.ok(await until(async () => /^\d+ results$/.test(await heading(p).textContent())));
  assert.ok(!p.url().includes("category") && p.url().includes("sort=name"));
});

check("a brand with nothing in the open category offers the whole store too", async () => {
  const p = await search("?category=beverages&brand=Lay%27s");
  await p.getByRole("button", { name: /from the whole store$/ }).click();
  assert.ok(await until(async () => /^\d+ results$/.test(await heading(p).textContent())));
});

check("a suggestion leads to results, whatever filters are on", async () => {
  const p = await search("?category=beverages&q=chocolte+mlk+bar");
  await p.getByText("Did you mean").waitFor();
  await p.locator("main button", { hasText: /choc/i }).first().click();
  assert.ok(await until(async () => /^\d+ results?$/.test(await heading(p).textContent())), await heading(p).textContent());
});

check("a screen reader hears the number of results, and that there are none", async () => {
  const p = await search("?q=milk");
  const status = p.locator("main p[role=status]");
  assert.match(await status.textContent(), /^\d+ results$/);
  await box(p).fill("qqqqqqqq");
  assert.ok(await until(async () => /No products match/.test(await status.textContent())));
});

check("Show more adds products, moves focus to the first new one, and Back keeps the place", async () => {
  const p = await search("?category=beverages", { ctx: phone });
  await p.getByRole("button", { name: /^Show more/ }).tap();
  const cards = p.locator("main h3");
  assert.ok(await until(async () => (await cards.count()) === 80));
  const focused = await p.evaluate(() => document.activeElement.querySelector("h3")?.textContent);
  assert.equal(focused, await cards.nth(40).textContent());
  await p.evaluate(() => scrollTo(0, 7000));
  await sleep(400);
  const [x, y] = await p.evaluate(() => {
    const card = [...document.querySelectorAll("main h3")].map((h) => h.getBoundingClientRect()).find((r) => r.top > 350 && r.bottom < 650);
    return [card.x + 10, card.y + 8];
  });
  await p.touchscreen.tap(x, y);
  assert.ok(await urlHas(p, "/product/"));
  await sleep(700);
  assert.equal(await p.evaluate(() => scrollY), 0);
  await p.goBack();
  assert.ok(await until(() => p.evaluate(() => Math.abs(scrollY - 7000) < 5)), String(await p.evaluate(() => scrollY)));
  assert.equal(await cards.count(), 80);
});

check("a new filter starts at the top, even after the skip link", async () => {
  const p = await search("?q=milk");
  await p.keyboard.press("Tab");
  await p.keyboard.press("Enter");
  await p.evaluate(() => scrollTo(0, 900));
  await p.getByRole("combobox", { name: "Sort by" }).click();
  await p.getByRole("option", { name: "Name A-Z" }).click();
  assert.ok(await until(() => p.evaluate(() => scrollY === 0)));
});

check("a new page moves keyboard focus to its content", async () => {
  const p = await open("/");
  await p.locator("main ul a").first().click();
  await p.getByRole("heading", { level: 1, name: "Fresh Fruits" }).waitFor();
  assert.equal(await p.evaluate(() => document.activeElement.id), "main");
});

check("recent searches: from Home, from an opened result, and Clear", async () => {
  const p = await open("/");
  await p.locator("main input[type=search]").fill("tofu");
  await p.keyboard.press("Enter");
  assert.ok(await urlHas(p, "/search?q=tofu"));
  await box(p).fill("green tea");
  assert.ok(await urlHas(p, "green"));
  await sleep(300);
  await p.locator("main h3").first().click();
  assert.ok(await urlHas(p, "/product/"));
  await p.locator("header a").first().click();
  const recent = p.getByRole("group", { name: "Recent searches" });
  assert.deepEqual(await recent.getByRole("link").allTextContents(), ["green tea", "tofu"]);
  await recent.getByRole("button", { name: "Clear recent searches" }).click();
  assert.equal(await recent.count(), 0);
  await p.reload();
  await p.locator("main ul a").first().waitFor();
  assert.equal(await recent.count(), 0);
});

check("saved products show the newest first and stay in step between tabs", async () => {
  const p = await open("/favorites", { stored: { "px-favorites": ids(["a1", "gone", "200", "300"]) } });
  await p.getByText("3 products saved on this device").waitFor();
  const first = await p.locator("main h3").allTextContents();
  const other = await p.context().newPage();
  await other.goto(site.url + "/product/500");
  await other.locator("main").getByRole("button", { name: "Save product" }).first().click();
  await p.getByText("4 products saved on this device").waitFor();
  assert.deepEqual((await p.locator("main h3").allTextContents()).slice(1), first);
});

check("fridge and freezer shelves read naturally in both languages", async () => {
  const p = await open("/product/c1");
  await p.getByText("Aisle 1 · Fridge").first().waitFor();
  await p.getByRole("button", { name: "繁中" }).click();
  await p.getByText("走道 1 · 冷藏櫃").first().waitFor();
  assert.doesNotMatch(await p.locator("main").innerText(), /Refrigerated/);
});

check("a map link picks its branch, and another choice survives Back", async () => {
  const p = await open("/store-map?store=demo_kaohsiung_01");
  await p.getByText("No map for this branch yet").waitFor();
  await p.getByRole("button", { name: "See the Wufeng map" }).click();
  await p.getByRole("heading", { name: "Mapped aisles" }).waitFor();
  await p.locator("main a[href='/search']").click();
  assert.ok(await urlHas(p, "/search"));
  await p.goBack();
  await p.getByRole("heading", { name: "Mapped aisles" }).waitFor();
});

check("the map shows the way to a product's aisle", async () => {
  const p = await open("/product/c1");
  await p.getByRole("link", { name: "View aisle map" }).click();
  await p.getByRole("img", { name: /route runs from the entrance to aisle 1/ }).waitFor();
  await p.getByRole("button", { name: "Show whole store" }).click();
  await p.getByRole("button", { name: /Aisle 5/ }).click();
  await p.getByRole("img", { name: /to aisle 5/ }).waitFor();
  await p.getByRole("button", { name: "Show whole store" }).waitFor();
});

check("the browser's own bars follow the theme picked in the app", async () => {
  const p = await open("/", { ctx: { colorScheme: "dark" }, stored: { "vite-ui-theme": "light" } });
  const color = () => p.evaluate(() => [...document.querySelectorAll("meta[name=theme-color]")].map((m) => m.content).join());
  assert.ok(await until(async () => (await color()) === "#F3F4F1,#F3F4F1"));
  await p.getByRole("button", { name: /light and dark/ }).click();
  assert.ok(await until(async () => (await color()) === "#121518,#121518"));
});

check("odd addresses show a page, not an error", async () => {
  for (const [url, title] of [
    ["/product/%E0%A4%A", "Page not found"],
    ["/category/%", "Page not found"],
    ["/product/constructor", "Page not found"],
    ["/nope/nope", "Page not found"],
    ["/search?sort=xx&brand=zz&category=yy", "Search products"],
    ["/store-map?store=x&aisle=constructor", "Store map"],
  ]) {
    const p = await open(url);
    await p.getByRole("heading", { level: 1, name: title }).waitFor();
    assert.deepEqual(p.errors, [], url);
    assert.equal(await p.locator("meta[name=robots][content=noindex]").count(), title === "Page not found" ? 1 : 0, url);
  }
});

check("a missing file is a real 404, a page isn't", async () => {
  const p = await open("/");
  const status = (url) => p.evaluate(async (u) => (await fetch(u)).status, url);
  assert.equal(await status("/assets/old-chunk.js"), 404);
  assert.equal(await status("/Images/nope.webp"), 404);
  assert.equal(await status("/product/c1"), 200);
});

check("when the product file can't load there's a message with a retry button", async () => {
  const p = await open("/", { routes: (c) => c.route("**/assets/products-*.json", (r) => r.abort()) });
  await p.getByRole("button", { name: "Try again" }).waitFor();
});

check("a tab left open over a deploy reloads instead of going blank", async () => {
  let gone = true;
  const p = await open("/", {
    routes: (c) => c.route("**/assets/store-map-*.js", (r) => (gone ? r.fulfill({ status: 404, body: "" }) : r.continue())),
  });
  await p.locator("main ul a").first().waitFor();
  p.once("framenavigated", () => (gone = false));
  await p.locator("aside nav a[href='/store-map']").click();
  await p.getByRole("heading", { level: 1, name: "Store map" }).waitFor();
});

check("in landscape the search bar scrolls away", async () => {
  const p = await search("?q=milk", { ctx: { ...phone, viewport: { width: 740, height: 360 } } });
  await p.evaluate(() => scrollTo(0, 600));
  assert.ok((await box(p).boundingBox()).y < 0);
});
