# PX Mart Finder

Live demo: https://px-mart-finder.netlify.app/

PX Mart Finder helps you find a product inside a PX Mart (全聯福利中心) supermarket. You search for it, and the app tells you the aisle and shelf. You can also browse by category and save products for your next shop.

It's a portfolio prototype built around one real branch, PX Mart Wufeng in Taichung. The Taipei and Kaohsiung branches are demo placeholders. PX Mart has nothing to do with the project. Most of the 5,084 products, with their names and photos, come from the Wufeng branch's public listing on foodpanda (October 2026). The aisle data is demo data, and only the first 56 products have any.

## The look

In December 2026 the site got a new look called "Follow the floor line". It borrows the coloured tape you see on a supermarket floor: a light speckled floor, dark ink lettering, and each part of the store drawn as a coloured line (green for fresh food, blue for chilled, orange for drinks, and so on). On Home, the longer a category's line, the more products it has, and the page takes on the colour of the line you point at. The real PX Mart logo stays in the header next to an "Unofficial demo" label.

Three short effects, all switched off when your device asks for reduced motion:

- The store map is a drawn demo floor plan (plain SVG). A route draws from the entrance and the view glides to the aisle you need.
- A product photo moves from the results into the product page (browsers with View Transitions; others simply open the page).
- Home's colours follow the category you point at or open.

The map is a demo layout, not the real floor plan of any branch, and it says so. Products without aisle data get no guessed aisle.

## Getting started

```bash
# Install dependencies
npm ci

# Start the dev server on http://localhost:5000
npm run dev:client

# Type-check, then build for production (output goes to dist/public)
npx tsc --noEmit
npm run build

# Unit tests (search and product data)
npm test

# Browser checks on the build above, in your installed Chrome
npm install --no-save playwright-core
npm run test:browser
```

It runs on Windows, macOS and Linux with Node 22 or newer. If you use WSL2 on Windows, install and run on the same side. If you install `node_modules` on one side and run the app on the other, esbuild and Rollup fail with native binary errors.

## Deployment

Netlify hosts the site, using the settings in `netlify.toml`. It runs `npm run build` on Node 22, publishes `dist/public`, and adds security headers, including a Content Security Policy. The build also writes `sitemap.xml` from the product and category data, so the sitemap stays in step when you add products.

A push to `main` on GitHub deploys the site on its own. The build takes about a minute. GitHub Actions also runs the type-check, the unit tests and the build on every change to this project.

If the domain changes, update it in four places: `script/sitemap.ts`, `client/src/lib/seo.ts`, `client/public/robots.txt`, and `client/index.html` (the `og:image` and `twitter:image` tags and the structured data).

To try a production build on your machine:

```bash
npm run build
npx vite preview --port 5001
```

## What it does

- Search by product name, brand or category. A typo in a longer word still finds a match, and some words search their synonyms too: "soda" also looks for 可樂 and 汽水.
- Type several words in any order, or a brand and a product together in Chinese without a space (統一泡麵).
- See the aisle and shelf for each product, per branch.
- Browse 23 categories and their subcategories. Each one shows how many products it has. Every category has products now; the one empty subcategory (Clothing, Bags) says "Coming soon" instead of leading to a blank page.
- Products without aisle data say so plainly ("No aisle info for this branch yet") instead of showing a made-up location.
- Filter by brand, with a searchable list that shows how many products each brand has, and sort by best match (also inside a category), name or aisle order. The filters live in the URL, so the back button and shared links keep them.
- Long result lists show 40 products at a time, with a "Show more" button for the next 40.
- Get "Did you mean" suggestions when a search finds nothing. If your filters hide every match, one tap shows the matches from the whole store.
- See your recent searches on Home, and clear them when you like.
- Save products with the heart button. Saved products stay in your browser and match across open tabs.
- Switch between the Wufeng branch and the two demo branches.
- Open the demo store map. It draws the route from the entrance to the aisle and lists every aisle that has data, so you can tap one to see where it is.
- Use it in English or Traditional Chinese (繁體中文), in light or dark mode, on a phone as narrow as 320px or on a desktop.
- Read the Terms of Use and Privacy Policy, which say plainly that PX Mart doesn't run or endorse the app.
- Fonts come from the site itself, so nothing loads from Google.

Accessibility and polish:

- All text meets WCAG AA contrast in light and dark mode, and every page has a single main heading.
- A "Skip to content" link and clear focus rings make it usable from the keyboard.
- Buttons and toggles are big enough to tap comfortably on a phone.
- If your device asks for reduced motion, the animations stop moving and only fade.

A few things under the hood:

- Each page sets its own title and description, and both change when you switch language.
- Images show a placeholder while they load and an icon if they fail.
- Every page except Home loads on demand, which keeps the first download small.
- The product data is a separate JSON file, downloaded alongside the app code (about 480 KB) instead of inside it, so adding products doesn't make the app code bigger.
- Product photos are WebP files, made by `script/compress-images.ts` from PNG or JPEG originals. The first 35 went from 9.9 MB to about 0.8 MB; the 5,028 foodpanda photos went from about 202 MB to about 128 MB.
- If a page can't load, for example right after a new version goes live, the app reloads it once, then shows a message with a "Try again" button.
- If saved settings in your browser get corrupted, the app falls back to its defaults instead of crashing.
- Only what you type is matched loosely. Synonyms match as plain text, so "milk tea" runs one fuzzy search instead of five and finds milk teas, not batteries. On a slowed-down phone it went from about 11 seconds to 4.
- The redesign made loading a little faster, mainly because the fonts no longer come from Google. On a phone setting with the processor slowed 4x and a 4G-like network (median of five): Home 1.74s to 1.48s, "milk tea" 3.06s to 2.78s, the Snacks category 2.53s to 2.25s, a product page 1.72s to 1.51s.
- Typo tolerance is kept for longer words only. Words of up to 5 letters must match exactly, so "soda" finds 84 sodas instead of 600 products full of soap; "tootpaste" still finds toothpaste.

## Project structure

```
client/
  src/
    components/    Layout, ProductCard, ProductImage, StorePlan (the SVG map), BrandPicker,
                   ErrorBoundary, LanguageToggle, ThemeToggle
    pages/         Home, Search, Category, Product, Saved, Store map, Terms, Privacy, 404
    lib/           data.ts, search.ts, query-string.ts, i18n.ts, storage.ts, favorites-provider.tsx, normalize.ts, seo.ts,
                   go-back.ts, stale-chunk.ts, boot-error.ts, zones.ts (category colours),
                   store-layout.ts (demo floor plan), photo-transition.ts
    data/          products.json, categories.json
  public/Images/   Product photos, grouped by category
  public/fonts/    Atkinson Hyperlegible Next (self-hosted)
script/            Build script, sitemap generator, image compressor, link preview image
tests/             Unit tests and browser checks
server/            Express scaffold from the original template (not used)
shared/            Shared types (not used)
```

## Built with

- React 19 and TypeScript, bundled with Vite
- Tailwind CSS v4 and shadcn/ui
- Fuse.js for fuzzy search
- framer-motion for animation
- wouter for routing
- use-debounce for the search box
- Lucide icons
- Atkinson Hyperlegible Next by the Braille Institute (SIL Open Font License), served from the site itself; Chinese uses the system font (PingFang TC, Microsoft JhengHei or Noto Sans TC)

## Purpose

The project shows how good search and clear aisle data can save shoppers time inside a real supermarket. It's a portfolio piece and a prototype pitch, so it isn't built for production traffic or real inventory.

## What's next

- Real aisle data for the 5,028 products that don't have any yet, and for more branches
- Real floor plans for the store map, once there is real aisle data
- Live stock levels
- A backend and an admin page for editing products
- A mobile app version
- Per-page link previews, which would need server-side rendering
