# CLAUDE.md

# PX Mart Finder

## 1. What this project is

PX Mart Finder is a prototype that helps shoppers find products inside a PX Mart (全聯福利中心) supermarket in Taiwan. You search or browse, and the app shows the aisle and shelf. You can also save products for later.

It's a frontend-only portfolio project. The people who'll look at it are portfolio reviewers, recruiters, university evaluators and, possibly, PX Mart itself as a pitch. Shoppers come second.

It covers one real branch, **PX Mart Wufeng (Taichung)**. The Taipei and Kaohsiung branches are demo placeholders, not real coverage. PX Mart has no part in the project. Of the 5,084 products, 5,028 (IDs `200` to `5233`, with gaps where some were removed after checking) come from the Wufeng branch's public foodpanda listing, with real names and photos; see [Products from foodpanda](#products-from-foodpanda). All aisle data is demo data, and only the first 56 products have any.

Live site: https://px-mart-finder.netlify.app/ (see [Deployment](#deployment)).

---

# 2. Tech stack

- React 19, TypeScript, Vite, Tailwind CSS v4
- shadcn/ui, Lucide icons, framer-motion
- wouter for routing
- Fuse.js for fuzzy search, use-debounce for the search box
- Atkinson Hyperlegible Next (Latin, self-hosted in `client/public/fonts`, SIL Open Font License) and the system Traditional Chinese sans (PingFang TC, Microsoft JhengHei, Noto Sans TC). No Google Fonts since 2026-12-22.
- npm. `sharp` is a devDependency used by `script/compress-images.ts`, so it never reaches the client bundle.
- Tests run on Node's own test runner. The browser checks use `playwright-core`, which is on purpose not in `package.json` (see [Tests](#tests)).

## Technical decisions to keep

### Product images are WebP
Local product photos in `client/public/Images` are `.webp`. `script/compress-images.ts` converted them from PNG: it resizes to at most 800px wide, re-encodes at quality 80 and keeps alpha transparency, since these are cut-out product shots on a `bg-muted` background. That took the folder from 9.9 MB to about 0.8 MB with no visible loss at the sizes they render (about 128px in `product-card.tsx`, up to about 430px on `product-detail.tsx`).

To add a local product photo: put the PNG or JPEG in `client/public/Images/...`, run `npm run compress-images`, then point `image_url` in `products.json` at the new `.webp`. The script walks the whole folder, converts `.png`, `.jpg` and `.jpeg` (JPEG support was added on 2026-10-29; before that it only took PNG), skips files under 10 KB and deletes each original after writing the `.webp`. `Images/Banner.jpg` (8.7 KB) and `Images/Logo.png` (3 KB) are only safe because they're under 10 KB, and `Logo.png` is referenced by name in `layout.tsx` and `index.html`, so never put a larger non-product image in this folder. Don't commit large PNGs. Unsplash images (`image_url` starting with `https://`) don't need compressing.

### No react-window
The project used react-window once. It was removed because the list is small and the library caused dependency and API problems. Product lists render with a plain `.map()`. Don't add virtualization back.

### No `whileTap` inside another `whileTap`
framer-motion attaches native `pointerdown` listeners to each element. If a `motion.div` with `whileTap` sits inside another one, a tap on the inner element bubbles up and fires both. For press feedback on anything nested inside a `motion.div`, use CSS `active:scale-*`.

### Favorites live in one shared context
`useFavorites()` reads from `FavoritesContext`. Never turn it back into a hook with its own `useState`. That was the original design, and it gave each `ProductCard` its own copy of the list, so toggling two products made the second card overwrite the first card's localStorage write. `FavoritesProvider` (`favorites-provider.tsx`) now holds the only `useState`, and every component shares it. Copy the `LanguageContext` pattern for any other app-wide state.

### Read query params with `useQueryParams()`
wouter's `useLocation()` re-renders only when the **pathname** changes, so a component that reads `window.location.search` while rendering misses a change of sort, brand or search. wouter's own `useSearch()` does re-render, but it decodes the address before you parse it: a search for "50%" or "M&M" came back cut or broken. Use `useQueryString()` / `useQueryParams()` from `lib/query-string.ts`, which re-render and keep the raw text. Reading `window.location.search` inside an event handler, to build the next URL as `updateParam` does, is fine.

### Route-level code-splitting
`App.tsx` imports `Home` and `NotFound` directly and every other page with `React.lazy()`, inside one `<Suspense>` (a small spinner) wrapped by `Layout`, so the header and nav never flash. That took the main chunk from 629 KB to about 506 KB (162 KB gzipped). The foodpanda products then grew it, because `products.json` was bundled into it: about 1,483 KB (320 KB gzipped) at 2,126 products, until the data moved out (next section).

### Product data is a fetched JSON file
`data.ts` gets the URL of `products.json` with `import productsUrl from "../data/products.json?url"` and loads it with a top-level `await fetch(productsUrl)`, so `PRODUCTS` stays a plain array for every module that imports it. In the build, Vite copies the file to a hashed `assets/products-*.json`; in dev it serves the source file. A failed fetch is tried once more after a second; if that fails too, `lib/boot-error.ts` turns the first-load spinner into a message with a "Try again" button. Top-level await needs `"target": "ES2022"` in `tsconfig.json` (if `tsc` still reports TS1378 after a change there, delete `node_modules/typescript/tsbuildinfo`).

The `productsJsonFile()` plugin in `vite.config.ts` does two things to that file in the build. It minifies it (the source is pretty-printed, about 2.7 MB, and the hashed name still comes from the source). It also adds `<link rel="preload" as="fetch" crossorigin>` to `index.html`, because the browser would otherwise only start the fetch after the main chunk has run; `crossorigin` has to stay, or the preload doesn't match `fetch()`'s credentials mode and the file downloads twice. At 5,084 products the file is about 2,423 KB (392 KB gzipped). The main chunk is only app code, about 477 KB (157 KB gzipped), and doesn't grow with the catalog.

History: until 2026-10-30 the data sat inside the main chunk (1,483 KB at 2,126 products). The fourth pass moved it to its own JS chunk via a dynamic `import()`, which needed `chunkSizeWarningLimit: 1600`. After the fifth pass that chunk was 1,549 KB, so on 2026-10-30 it became this fetched JSON file. Chunk size warnings don't apply to JSON assets, so the limit is back at Vite's default, `chunkSizeWarningLimit: 500`, which now only watches the app code. Speed didn't change (CPU slowed 4x, no cache, median of three, against the JS-chunk build: Home 1.6s and 1.6s, "tea" 2.2s both, "milk" 2.4s both, Snacks 1.9s and 2.1s; with a 4G-like network Home 2.3s both, "tea" 2.8s and 2.9s, "milk" 2.9s and 3.0s, Snacks 2.4s and 2.5s). The gain is that the catalog can grow without a chunk limit, and a data change no longer touches any JavaScript file. Don't tune `manualChunks`. `QueryClientProvider`, `TooltipProvider` and `<Toaster />` came out of the tree because nothing used them; the shadcn `ui/` files and `lib/queryClient.ts` are still on disk, unused.

### Saved lists are written at once, starting from what's stored
Saved products and recent searches share `useStoredList()` in `storage.ts`. Each change reads the stored list first and writes straight away, and a `storage` listener picks up changes from other tabs. Don't move the write back into a `useEffect`: two open tabs then wipe each other's saved products, and a search from Home is never remembered, because the page is gone before the effect runs.

### A failed page never leaves a blank screen
Every deploy renames the page files, so a tab that was open before it asks for files that are gone. `lib/stale-chunk.ts` reloads the page once (at most once a minute; the time is kept in `history.state`, so nothing new is stored on the device). If that doesn't help, `ErrorBoundary` in `App.tsx` shows a message inside the layout. `_redirects` answers 404 for missing `/assets/*` files; that line has to stay above the `/*` rule.

### localStorage goes through the `storage.ts` helpers
`readStored`, `readStoredList` and `writeStored` in `lib/storage.ts` wrap every read and write in `try/catch` and check the shape: `readStoredList` drops non-string entries, `App.tsx` accepts only `"en"` or `"zh"`, and `theme-provider.tsx` accepts only `light`, `dark` or `system`. Corrupt JSON, a hand-edited value or blocked storage falls back to defaults instead of a white screen. Use these helpers for any new saved setting.

---

# 3. Project structure

```
client/     the React app
script/     build script, sitemap generator, image compressor, link preview image
tests/      unit tests and browser checks (see Tests)
server/     Express scaffold from the original template (not used)
shared/     shared types (not used)
dist/       build output, don't edit by hand
```

### client/src/components/
- `layout.tsx`: the app shell. Header, desktop sidebar, mobile bottom nav.
- `product-card.tsx`: a product in a list, with its location pill, a tap scale, and the photo hand-off to the product page (`lib/photo-transition.ts`).
- `store-plan.tsx`: `<StorePlan>`, the SVG demo floor plan: walls, checkouts, aisle blocks in zone colours, the drawn route and the camera that glides to the aisle. Used by the store map and Home's side panel on wide screens.
- `product-image.tsx`: `<ProductImage>`. Shows a `Skeleton` while the image loads, fades it in, and shows an `ImageOff` icon if it fails. Used by `product-card.tsx` and the hero image on `product-detail.tsx`.
- `brand-picker.tsx`: `<BrandPicker>`, the searchable brand list on the search page, with a product count per brand. It draws at most 60 rows; typing narrows them.
- `error-boundary.tsx`: the "This page didn't load" message for a page that can't load or crashes.
- `language-toggle.tsx`: the EN / 繁中 switch.
- `theme-toggle.tsx`: the light / dark switch.

### client/src/pages/

| File | Route | Notes |
|------|-------|-------|
| `home.tsx` | `/` | Search box and the category floor lines |
| `search-results.tsx` | `/search` | Fuzzy search, filters and sort |
| `category-detail.tsx` | `/category/:id` | Subcategories as branch lines |
| `product-detail.tsx` | `/product/:id` | Two columns on desktop |
| `favorites.tsx` | `/favorites` | Saved products |
| `store-map.tsx` | `/store-map` | Drawn demo floor plan with the route to an aisle |
| `terms.tsx` | `/terms` | Terms of Use |
| `privacy.tsx` | `/privacy` | Privacy Policy |
| `not-found.tsx` | `*` | Branded 404 |

### client/src/lib/

| File | Purpose |
|------|---------|
| `data.ts` | Products, categories and stores, with their types. `isInCategory`, `isInSubCategory` and `countProducts` are the only place category matching happens; the search filters and the count badges both use them |
| `search.ts` | The search itself: `createSearch(products)` returns `match(query)` and `suggest(query, nameKey)`. Also the `SYNONYMS` map. No React in it, so the tests can load it |
| `query-string.ts` | `useQueryString()` and `useQueryParams()` (see section 2) |
| `i18n.ts` | Every UI string in English and Chinese, plus the language and store contexts |
| `normalize.ts` | Turns aisle and shelf values into numbers for sorting; `normalizeSearchText` tidies full-width letters, accents, apostrophes, 臺/台, case and spaces; `shelfLabel()` writes a shelf the way people say it: "Shelf 2", "Fridge", "Freezer 1" (貨架 2, 冷藏櫃, 冷凍櫃 1); `MAX_QUERY_LENGTH` (100) |
| `go-back.ts` | `useGoBack()`: back inside the app, or Home when the page was opened directly |
| `stale-chunk.ts` | Reloads once when a page file is missing after a deploy |
| `boot-error.ts` | The message shown when `products.json` can't load |
| `storage.ts` | `FavoritesContext`, `useFavorites()`, `useRecentSearches()` and the safe localStorage helpers |
| `favorites-provider.tsx` | `FavoritesProvider`, which holds the one shared favorites `useState` |
| `validateData.ts` | Data checks that run in dev mode only |
| `zones.ts` | The nine store zones (fresh, meat, chilled, drinks, pantry, snacks, household, care, more), which category belongs to which, `zoneStyle()` for the `--zone` CSS variable, and the in-memory last category for Home's colour |
| `store-layout.ts` | Demo floor plan geometry (360 x 480 units), the route from the entrance, and `aislesForStore()`, which derives each branch's mapped aisles from `PRODUCTS` |
| `photo-transition.ts` | `navigateWithPhoto()`: moves a card's photo into the product page with the View Transitions API, or just navigates when that API is missing or reduced motion is on |
| `seo.ts` | `usePageMeta(title, description, { notFound })`, which sets `document.title`, the description, the canonical link, and `noindex` on not-found pages |

### client/src/data/
`products.json` and `categories.json`. The store list (`STORE_LIST`) is in `data.ts`. All data is local and static.

---

# 4. Layout

| Width | Layout |
|-------|--------|
| Under 1024px | Full-width content and a fixed bottom nav |
| 1024px and up (`lg`) | 224px left sidebar and the content column |

- The outer wrapper is `max-w-screen-xl mx-auto`. The header background spans the full width; its content doesn't.
- The bottom nav (Home / Search / Saved) and the desktop sidebar both read `NAV_ITEMS` in `layout.tsx`.
- The bottom nav and the sidebar have four items: Home, Search, Saved and Map.
- CSS variables: `--px-header-h: 64px` (sticky offsets), `--px-bottom-nav-h: 64px`, `--radius: 0.875rem`.

| Page | Mobile | Tablet (`sm`) | Desktop (`xl`) |
|------|--------|---------------|----------------|
| Category lines (home) | 1 list | 1 list | 1 list plus a mini store map beside it |
| Search results | 1 | 2 | 3 |
| Subcategories | 1 | 2 | 3 |
| Saved | 1 | 2 | 3 |

Product detail on desktop: the photo sits in a white square well (`object-contain`, never cropped) that sticks below the header while the details, location and similar products scroll beside it. On phones the well is at most 17rem wide. Similar products are 1 column beside the photo on `lg` and 2 from `2xl`, since the column is narrow.

---

# 5. Design system

The look since 2026-12-22 is **"Follow the floor line"** (see [Redesign](#redesign-2026-12-22) in section 9). The idea comes from the coloured tape on a supermarket floor. `DESIGN.md` and `.impeccable/design.json` record the system in full; this is the short version.

## Type
Atkinson Hyperlegible Next, a variable font (weights 200 to 800), served from `client/public/fonts` (`-latin.woff2` 34 KB, preloaded in `index.html`, and `-latin-ext.woff2` 19 KB) with two `@font-face` rules in `index.css`. Chinese falls through to the system font (`--font-sans` lists PingFang TC, Microsoft JhengHei, Noto Sans TC). Numbers use `tabular-nums`. Headings are `font-extrabold` with tight tracking; the Home and category titles are about 1.75 to 2.6rem. `index.css` starts with `@import "tailwindcss"`; there's no external `@import` any more.

## Color
- **Floor and ink.** Light: background `#F3F4F1` (`80 10% 95%`) with a faint speckle (`--speckle`, a radial-gradient on `body`), text `#16191D`, cards white. Dark: background `#121518`, text `#EEF0EA`, cards `213 14% 12.5%`. `--primary` and `--brand` are ink, so primary buttons are dark on light and light on dark.
- **Zones.** Nine `--zone-*` colours (fresh `#1E9E5A`, meat `#DB4A2B`, chilled `#2F80ED`, drinks `#F08C00`, pantry `#F2C200`, snacks `#D6336C`, household `#0E9AA7`, care `#7C5CFC`, more `#A57A4A`; brighter versions in `.dark`). `zoneStyle(zone)` sets `--zone` on an element; `--zone` is a registered `@property` of type `<color>`, so it can transition (`.home-zone`, 320ms).
- **Tape classes.** `.tape` (full zone colour, rounded on the right), `.tape-quiet` (42% zone on the floor, for lines at rest), `.zone-wash` (16%, the search bar inside a category), `.home-tint` (a soft band at the top of Home and category pages), `.zone-text` (58% zone mixed into the text colour; **large text only**, the pantry yellow is 3.6:1), `.tape-disc` (a zone disc with ink text; **large numbers only**). Small text on a zone colour uses an ink disc with a zone ring instead.
- **Red** is only for saved products (the heart).

## Shape and depth
Radius `0.875rem`; cards `rounded-2xl` with a 1.5px border and no shadow; the ink border (2.5 to 3px) marks the thing you act on (search boxes, the location panel). Shadows are soft and few, one job each: Home's search box, a card's hover (mouse only), the bottom nav's top edge and the floating controls on the map. No hard offset shadows.

## Motion
Only these, all short, and all off or reduced with `prefers-reduced-motion`:
- **Lines draw in** once per visit on Home (`tape-down`, scaleX from the entrance wall, staggered).
- **Store map:** the route draws with `pathLength` (0.7s); small white chevrons, measured along it with `getPointAtLength` every 14 units, brighten one after another towards the aisle (`.route-chevron`, CSS only, still under reduced motion). The camera glides with a CSS transform (800ms `cubic-bezier(0.77,0,0.175,1)`) to a frame around the entrance, the aisle and the spot you stand, so the whole walk from the door stays in view (zoom at most 1.4). The camera is a plain `<g>` with `transformBox: view-box`; framer-motion scaled it around its own centre, so don't swap it back to `motion.g`.
- **Photo hand-off:** `navigateWithPhoto()` names the card photo `product-photo`, navigates inside `document.startViewTransition`, waits up to 450ms for the hero `<img data-loaded>` and names it too. The group animates 380ms `cubic-bezier(0.23,1,0.32,1)`; the rest of the page cross-fades in 160ms. Modifier clicks (new tab) skip it.
- **Zone colour** on Home and category pages (320ms).
- Press feedback is `active:scale-[0.97]` in CSS; cards use one `whileTap` on the outer `motion.div`. Hover effects only under `(hover: hover)`. Result lists fade up with a stagger capped at 8.

## Design rules

On 2026-10-23 the owner had the UI reviewed with the UI/UX Pro Max, taste-skill (redesign-existing-projects), Frontend Design and Emil Kowalski skills. It was a fix pass, not a redesign. Keep new UI to these rules:

- **Contrast.** All text meets WCAG AA (4.5:1, or 3:1 for large text) in light and dark mode. Don't fade text with opacity (`text-muted-foreground/70`, `opacity-60`); use `text-muted-foreground` as the lightest text color. Before the pass, the sidebar and footer links were 2.8:1, product-card brand and section text 2.9:1, and the store-map placeholder text as low as 1.1:1.
- **No PX blue and red.** Since the redesign the header is the floor colour with the real PX Mart logo (`/Images/Logo.png`), "PX Mart Finder" (hidden below 420px) and a "Demo" / "Unofficial demo" chip, so the site doesn't pass for PX Mart's own. Don't bring back blue slabs.
- **Never guess an aisle.** A product without aisle data shows the neutral "No aisle info" state; the store map only offers aisles that some product in that branch has, and its caption says "Demo layout, not the real floor plan".
- **Don't use `secondary` for buttons.** `--secondary` is now a floor grey (`#E6E8E2` in light mode), too quiet for an action; actions are ink (primary) or an ink-bordered outline. The 404 page's second button is `outline`.
- **Text size.** 12px (`text-xs`) is the smallest size for words. Numeric count pills and card category badges may use 11px. Labels are sentence case, never `uppercase` with wide tracking.
- **Headings.** One `<h1>` per page. The header's "PX Mart" is a `<span>`, Home's hero title is the `<h1>`, and Search has an `sr-only` `<h1>` with the page title. Section headings are `<h2>`.
- **Focus.** `index.css` gives every focusable element a 2px `--ring` outline. Buttons, inputs and select triggers use a 2px ring instead (`focus-visible:ring-2`). There's a "Skip to content" link (first Tab stop) that jumps to `<main id="main">`.
- **Touch targets.** Mobile controls are at least 40px, aiming for 44px. Where a pill has to stay small (store picker, language toggle), an `after:absolute after:-inset-y-1.5` pad stretches the tap area. The clear-search × is a 36px button, not a 16px icon.
- **Buttons.** `components/ui/button.tsx` has real hover states and press feedback (`active:scale-[0.97]`, 150ms ease-out, on transform and color only). It used to reference Replit utilities that don't exist (`hover-elevate`, `active-elevate-2`, `border-primary-border`, `--button-outline`), so buttons had no hover state. Don't pass `transition-colors` or `transition-all` to a `Button`; it overrides the transition list and kills the press animation.
- **Motion.** Press feedback is CSS on the button itself, so `motion.div` wrappers have no `whileTap` (the product card keeps its own and stops the heart's `pointerdown` from reaching it). Entrances start at `scale(0.96–0.97)`, never from nothing, and use the `[0.23, 1, 0.32, 1]` ease-out curve. Staggers cap at 8 items. `<MotionConfig reducedMotion="user">` in `App.tsx` and a `prefers-reduced-motion` block in `index.css` turn movement off for people who ask, and the "Show similar items" scroll jumps instead of gliding for them.
- **Status, not alarm.** Missing aisle data uses a neutral muted panel with a `MapPinOff` icon. Red is only for saved products (the heart).
- **No duplicate navigation.** The header's back arrow shows on every page except Home, so pages don't add their own Back button (the category, store map, Terms and Privacy pages each had a second one).
- **Empty states point somewhere.** The empty Saved page has a "Search products" button; the empty-category state offers categories that have products, with their item counts.
- **Accessible names.** Decorative icons get `aria-hidden="true"`. Search inputs are `type="search"` with an `aria-label`. Toggles use `aria-pressed`, current nav links `aria-current="page"`, and the search result count is `aria-live="polite"`.

---

# 6. Languages

The app speaks English (`en`) and Traditional Chinese (`zh`).

- Every string lives in `client/src/lib/i18n.ts`, under `translations.en` and `translations.zh`.
- Components call `const { t, language } = useLanguage()` and `t("key")`. Use `language` to pick between `_en` and `_zh` data fields.
- No hardcoded English or Chinese in JSX. The one exception is a sentence that needs a value inside it (`t()` has no interpolation), which can use an inline `language === "en" ? ... : ...`.
- Add the `en` and `zh` keys together, never one without the other.
- Write Taiwan Traditional Chinese: 門市 (not 門店), 分類 (not 类别), 走道, 收藏, 商品.

## Writing style

On 2026-10-23 the owner had all user-facing text, the legal pages and both docs rewritten with the Humanizer and Stop Slop skills. Keep new text in the same style.

- **Voice.** Plain and friendly, in short sentences with everyday words. English uses "you", "we" for the app, and "I" in the legal pages, where the one person who built it speaks. Chinese uses 你, not 您, and natural Taiwanese phrasing rather than translated English (避免「此為」「本應用程式」「您尚未添加」).
- **Spelling.** American English, as the UI already uses ("Favorites", "color").
- **Case.** Sentence case for headings, buttons, labels and page titles: "Search products", "View aisle map", "Page not found | PX Mart". "Terms of Use" and "Privacy Policy" keep their capitals because they're document names.
- **Words.** "Aisle info" for location data, "branch" for a store, "saved" for favorites (the nav says "Saved", the page title "Saved products"). Use one word per idea; don't rotate synonyms.
- **Messages.** Say what happened and what to do next, with a full stop: "No products match that search. Try another word." Counts agree with their number: "1 result", "56 results".
- **No em dashes.** Not in UI text, data, code comments or docs. Use a comma, a colon, parentheses or a new sentence. The demo branches are "Taipei (demo store)" and "台北（示意門市）".
- **Honesty.** Don't claim what isn't true. The store map is a demo layout and says so ("Demo layout, not the real floor plan"; "No map for this branch yet"). The app is unofficial, and the footer, legal pages and meta descriptions say so. Feature text in the README has to match real data: the synonym example uses "soda", because there are no tissue products.
- **Legal pages.** Plain words, but the promises are real. If the app starts storing something new, update `privacySection1Body` and `legalLastUpdated` in both languages together.

---

# 7. Coding conventions

- Write readable, stable, simple code; keep abstraction to what the job needs.
- Names: `camelCase` variables, `PascalCase` components, `kebab-case` files.
- TypeScript: `import type { Foo }` for type-only imports; reuse the types exported from `@/lib/data`; no `any` (icon maps are `Record<string, LucideIcon>`).
- React: function components and hooks, small focused components, `cn()` from `@/lib/utils` for conditional classes.
- Comments only where the reason isn't obvious from the code.

---

# 8. Features

## Search
- Fuse.js fuzzy search across name, brand, category, subcategory and keywords, with `threshold: 0.19` and `ignoreLocation: true`. Words of up to 5 letters must match exactly; longer words may have one typo ("tootpaste", "biscut", "cocacola" work). Two typos ("noodels", "detergnet") find nothing and fall through to "Did you mean", which still suggests the right products. Don't raise the threshold back to 0.3: one wrong letter in a short word then counts as a match, so "soda" found soap and "beer" found 600 products. `ignoreLocation` keeps a word from scoring worse just because it sits late in a long name.
- Synonyms from `SYNONYMS` in `lib/search.ts` ("soda" also searches 可樂 and 汽水). Only the typed query is fuzzy; synonyms match as plain text (`searchableText` in `lib/search.ts`). Don't send synonyms through Fuse again: it made "milk tea" take 11s on a slowed phone and matched junk ("latte" found every "battery").
- Fuse reads the query as one phrase, so `findAllWords` also looks for products that have every typed word, in any order and any field. Those come first, then the other fuzzy matches, then synonyms. Latin words match from the start of a word. A Chinese query of 4 or more characters that no product contains is also tried as two halves ("統一泡麵" is a brand plus a product), since people type Chinese without spaces.
- The `Fuse` index is built once per page load at module level, and one `queryMatches` memo feeds both the result list and the brand list, so a sort or brand change never searches again.
- Debounced input, synced to the URL. A search is cut at 100 characters, and the fuzzy part runs only up to 32, because Fuse gets very slow on long text. While someone is still typing Zhuyin (ㄋㄧㄡ), the page waits instead of showing "nothing found".
- When the filters hide every match, the page says so and offers "Show N matches from the whole store", which drops the category and brand.
- After "Show more", focus moves to the first new product, so a keyboard or screen-reader user carries on from there.
- When nothing matches: fuzzy "Did you mean" suggestions and shortcuts to non-empty categories.
- Sorting by best match (default), name A-Z, or aisle order (numeric aisle, then shelf).
- Results render 40 at a time (`PAGE_SIZE` in `search-results.tsx`), with a "Show more (N more)" button (`showMore` in `i18n.ts`; Chinese "顯示更多（還有 N 筆）") under the grid. Big categories have 200+ products, and drawing every card at once made those pages take 3 to 5 seconds on a slow phone. The shown count is stored together with the list it belongs to (`{ key, count }`, key = the URL search), so a new search, filter or sort starts at 40 on the same render. The stagger delay uses `index % PAGE_SIZE`, so each new batch animates in like the first. `lastShown` remembers the count outside the component, so Back from a product returns to the same spot. A new search, filter or sort scrolls to the top; Back and forward don't. No virtualization (see section 2).

## Categories
- Home lists the 23 categories as floor lines grouped by zone; a line's length is its product count against the biggest category. Pointing at or focusing a line turns it full colour and tints the page; the last opened category keeps that colour for the visit (memory only, nothing stored).
- A category page shows its subcategories as branch lines, an ink "See all N products" pill, and "N items" or "Coming soon" (grey line) per row.
- All 23 categories have products (11 to 601 each; most subcategories have 20 to 55, average 32.2). The categories and subcategories match foodpanda's own sections for this branch, which is why the 2026-10-29 import mapped onto them almost one to one. The one empty subcategory is Clothing & Accessories > Bags (foodpanda has nothing there). An empty category or subcategory leads to a "No products here yet" state in `search-results.tsx` (`isEmptyCategory`: a category or subcategory filter with no query and no brand). Its shortcut tiles offer only categories that have products.

## Product page
- Photo in a white well, the name, then "Brand · Category" (the category links to its page, with its zone swatch).
- Location panel: a big aisle disc, "Aisle X · Shelf Y", the section, and "View aisle map", which links to `/store-map?store=..&aisle=..&product=<id>`.
- Two columns on desktop.
- "See all N in <subcategory>" links to the full list.
- Two similar products: same subcategory first, then the rest of the category, starting with the ones listed after this product, so pages don't all suggest the same two.
- If the chosen branch has no location for the product, a neutral panel says so. The "Show similar items with aisle info" button appears only when such items exist; otherwise the panel stays short.
- `showOnlyWithLocation` resets on every `/product/:id` change, because wouter keeps the component mounted.
- An unknown product or category ID renders the branded `<NotFound />`, and the page still sets its own "not found" title.

## Saved products
- Heart button on `ProductCard` and on the product page.
- One shared state in `FavoritesContext` (see the rule in section 2), saved to localStorage in `useFavoritesState()`.
- The Saved page lists the newest first.

## Store map
- A drawn demo floor plan (`StorePlan`) with a "Demo layout, not the real floor plan" caption. Aisles 1 and 2 are produce islands, 3 to 8 gondolas, 9 the right wall, 10 and 11 the back wall (`store-layout.ts`). Aisles with no data are hatched.
- From a product page it draws the route from the entrance to the aisle and zooms in; "Show whole store" / "Zoom to the aisle", a button under the plan, toggles the view. `?aisle=` only counts if a product in that branch has that aisle, and `?product=` only if that product is in that aisle.
- "Mapped aisles" lists every aisle with data as `aria-pressed` buttons; picking one replaces the URL and scrolls the map into view on phones. A note says how many products have aisle info for the branch (56 of 5,084 for Wufeng) and links to Search.
- Kaohsiung has no aisle data, so it shows a faded plan with "No map for this branch yet" and a button to the Wufeng map.
- The `?store=` param is applied once per link. If you then switch branch in the header, `?store=` and the aisle leave the address, so a reload keeps your branch.

## 404 page
- `not-found.tsx` has an icon, a big "404", a heading and description, "Search products" and "Back to home" buttons, and a "Go back" link (`useGoBack()`, like the header's back arrow).
- The buttons are wouter `Link`s styled with `buttonVariants`, not `Button asChild`, to avoid Radix `Slot` ref-forwarding problems with wouter v3.
- It renders inside the normal `Layout`, as the catch-all `<Route>` in `App.tsx`.

## Page titles and descriptions
- `usePageMeta(title, description)` in `lib/seo.ts` sets `document.title` to `"<title> | PX Mart Finder"` and updates `<meta name="description">` in a `useEffect`. No react-helmet and no SSR.
- Every page passes text for the current language, so switching language updates the tab title live:
  - `home.tsx` and `favorites.tsx` use fixed `i18n.ts` keys; `store-map.tsx` builds its description from the branch name.
  - `category-detail.tsx` uses the category name and its subcategory count.
  - `product-detail.tsx` uses the product name, brand, and aisle and shelf when known.
  - `search-results.tsx` reflects the query or category, falling back to `metaSearchTitle` and `metaSearchDesc`.
  - `not-found.tsx` reuses `pageNotFound` and `pageNotFoundDesc`.
- Pages with an early return (`category-detail.tsx`, `product-detail.tsx`) call `usePageMeta` before the return, with not-found text as the fallback, so the hook order stays the same on every render.

## Loading states
The data is static and renders at once, so there's no fetching state. Loading indicators cover the real waits:
- **Product images.** `<ProductImage>` shows a `Skeleton`, fades the `<img>` in on `onLoad` (`transition-opacity duration-300`) and shows a muted `ImageOff` icon on `onError`. It stores the status together with its `src` (`{ src, status }`), so a new `src` reads as "loading" on the same render. An earlier `useEffect` reset could run after a cached image's `onLoad` and leave the new image stuck at `opacity-0`.
- **Lazy pages.** The `<Suspense>` in `App.tsx` shows a small centered `Loader2` spinner while a page chunk loads.
- **Remote images.** 21 product photos come from Unsplash. Five of them (f4, 100, 101, 103, 110) had been deleted upstream (HTTP 404) and were replaced on 2026-09-30. If an image falls back to the icon, `curl` every `images.unsplash.com` URL in `products.json` for a non-200 and swap in a free-license photo. `netlify.toml`'s CSP allows `images.unsplash.com` as the only remote image host.
- **First load.** `client/index.html` shows `#app-boot-loader`, a spinner styled inline because it has to paint before the bundle loads. `main.tsx` fades it out with a `.hide` class after `createRoot().render()` and removes it on `transitionend`, with a 400ms `setTimeout` fallback, since `transitionend` doesn't always fire if the class lands before the first paint.
- **Search debounce.** `search-results.tsx` swaps the search icon for a spinning `Loader2` while `query !== debouncedQuery` (300ms), so you can see the results haven't caught up with your typing.

## Legal pages
- `terms.tsx` (`/terms`) and `privacy.tsx` (`/privacy`) share a sticky title bar and a prose column (`max-w-2xl`, about 70 characters a line). Their text is in `i18n.ts` (`termsSection1-6Title/Body`, `privacySection1-5Title/Body`, `legalLastUpdated`), and each page calls `usePageMeta`.
- Both say plainly that the app is an independent, unofficial portfolio project that PX Mart (全聯福利中心) doesn't own, run, endorse or sponsor. That matters because the app uses a real retailer's name and colors.
- The Privacy Policy describes what the app really does (including the Clear button for recent searches): it keeps everything in localStorage (`px-lang`, `px-store`, `px-favorites`, `px-recent-searches`, `vite-ui-theme`), has no backend, accounts, analytics or tracking, and loads some images from Unsplash.
- Links to them sit at the bottom of the desktop sidebar (`mt-auto` in `layout.tsx`) and in the `<footer>` on `home.tsx`. They aren't in `NAV_ITEMS` or the bottom nav, since they're not main navigation. Home got the footer because it's the one page with normal page flow and no inner scroll area.

---

# 9. Progress

## Redesign (2026-12-22)
Committed on 2026-12-22 (`91cc0c5`) and live. At the owner's request (taste-skill, Impeccable, Emil Kowalski and UI/UX Pro Max skills) the site got a new look. The owner picked "Follow the floor line" out of three ideas, approved Home and the store map, then asked for the real PX Mart logo back in the header. Summary:
- **Look.** Light speckled floor, ink lettering, nine zone colours, self-hosted Atkinson Hyperlegible Next (section 5). Google Fonts, its CSP entries (`netlify.toml` now has `font-src 'self'`) and the Privacy Policy line about it are gone; privacy section 3 is now "Images from other sites".
- **Pages.** Home (search box first, then the category lines, a mini map beside them from `xl`), the store map (drawn plan, route, camera, mapped-aisle list), search (ink search box, zone-washed bar in a category, line rows in the empty state), category (branch lines), product (white photo well, location panel), Saved (count line, empty state with a dashed line), 404 (a line that stops short). The header has the PX logo, the Demo chip and a Map nav item.
- **Effects.** The three in section 5: map route and camera, the photo hand-off, zone colours.
- **Speed** (production builds, 375px, CPU slowed 4x, no cache, median of five, old build vs new). Local network: Home 0.88s to 0.81s, "tea" 1.99 to 1.75, "milk" 1.95 to 1.81, "milk tea" 2.28 to 2.19, 汽水 1.85 to 1.67, Snacks 1.80 to 1.57, product page 0.90 to 0.86, "milk tea" typed on Home 1.53 to 1.42. 4G-like: Home 1.74 to 1.48, "tea" 2.79 to 2.52, "milk" 2.75 to 2.54, "milk tea" 3.06 to 2.78, 汽水 2.75 to 2.47, Snacks 2.53 to 2.25, product page 1.72 to 1.51, typed 1.69 to 1.55. Faster everywhere, mostly because the Google Fonts request is gone. Main chunk 484 KB (161 KB gzipped). A second timing run after the review fixes gave the same new-build numbers; in it the old build several times stalled about 10s on the Google Fonts request, which the new build can't.
- **Checked.** tsc and the build; 13 routes at 320, 375, 1280 and 1920px in both languages and themes with no sideways scroll and no console errors; an automated contrast audit of every text node on those routes (0 below WCAG AA); keyboard order and focus; card to product and Back with and without reduced motion; the map's aisle buttons by keyboard. Not tried on a real phone.
- **Design review.** A finish review asked for seven fixes, all made: the map camera frames the whole route from the door; the desktop map takes the wide column and is capped to the screen height; the route has chevrons instead of dashes; the category moved from above the name to the meta line under it ("Brand · Category", hidden on cards when the list is already one category); similar products are one column beside the photo; the phone branch pill uses short names (`shortEn`/`shortZh` in `STORE_LIST`: Wufeng / 霧峰, Taipei demo / 台北示意, Kaohsiung demo / 高雄示意); and "Try another branch." shows only when another branch has the product's aisle (otherwise `noBranchHasAisle`). The "PX Mart Finder" text still hides below 420px: next to the Demo chip, branch pill and toggles there's no room, and the logo carries it.
- **Files.** New: `components/store-plan.tsx`, `lib/zones.ts`, `lib/store-layout.ts`, `lib/photo-transition.ts`, `client/public/fonts/`, `PRODUCT.md`, `DESIGN.md`, `.impeccable/`. Changed: `index.css`, `index.html`, `netlify.toml`, `i18n.ts`, `layout.tsx`, `product-card.tsx`, `product-image.tsx`, `theme-toggle.tsx`, `language-toggle.tsx` and every page.

## Done
- Search with fuzzy matching and synonyms; brand filter and three sorts.
- Product cards, product pages (two columns on desktop), category browsing.
- Saved products, kept in localStorage.
- Branch picker, remembered between visits.
- Responsive layout for mobile, tablet and desktop, with a bottom nav on small screens and a sidebar on desktop.
- Light and dark mode; the "floor line" look with zone colours, a drawn demo store map and a photo hand-off (2026-12-22).
- English and Traditional Chinese for every string.

## Fix history

Earlier fixes:
- Similar products check both `category_en` and `category_zh`.
- `iconMap` is typed `Record<string, LucideIcon>` instead of `any`.
- The heart button uses CSS `active:scale-90` instead of a nested `motion.div`, which fixed taps bubbling to the card.
- Removed a duplicate local `type Product` from `search-results.tsx`, a `{ { } }` JSX spacing slip in `store-map.tsx`, and unused `location` / `setLocation` variables there.
- Moved the Google Fonts `@import` to the top of `index.css`.
- Replaced 7 missing local images (f2 to f8, Fresh Vegetables) with Unsplash photos.
- Swapped `gray-*` classes in `not-found.tsx` for theme-aware ones.
- **Saved products bug.** Each `ProductCard` used to keep its own favorites state, so saving two products in a row made the second overwrite the first in localStorage, and removing did the same in reverse. Fixed with the shared `FavoritesContext` (section 2).
- Rebuilt `not-found.tsx` as the branded 404.
- Added per-page titles and descriptions with `usePageMeta`.
- Added the loading states, and fixed the boot loader staying in the DOM when `transitionend` didn't fire.
- Added the Terms of Use and Privacy Policy.
- Compressed the local product photos to WebP (35 files, 9.9 MB to about 0.8 MB).

**2026-09-30 fix pass** (committed as `9a0f4a3`, deployed 2026-10-23):
- **Sort and brand filter did nothing.** The URL changed but the list didn't. See the `useSearch()` rule in section 2.
- **Copy-paste errors in `products.json`.** `香蕉` (banana) was a keyword on 6 other tropical fruits; `草莓` (strawberry) on every tomato, grape, orange, avocado and blueberry; `菠菜` (spinach) on cucumbers and bean sprouts. The blueberries (`c1`) had the Chinese name `新鮮草莓`. Lemon (`b4`) sat under Apples & Pears and moved to Citrus Fruits; avocado (`d1`) moved from Citrus Fruits to Tropical Fruits. `c2` and `c5` were both "Cherry Tomatoes 550g" and became "Yu Nu ..." and "Sheng Nu ...", matching their Chinese names.
- Replaced 5 dead (404) Unsplash image URLs.
- Empty categories got counts and the "No products here yet" state. The category header used to say "N Categories" for subcategories.
- Moved hardcoded English/Chinese ternaries into `i18n.ts`.
- **The mobile header was too wide** at 375px, so the page scrolled sideways. Below `sm` the language toggle drops its flags; below 420px the "PX Mart" text title is `sr-only` (the logo stays); the store picker truncates (`min-w-0`). Checked at 320px with the back button showing.
- **The theme toggle's first click did nothing** in "system" mode on a dark OS, because it compared against the stored `"system"`. It now toggles from the actual `.dark` class, and "system" mode follows OS changes live.
- The store map snapped the header's branch back to the URL's branch; `ProductImage` could get stuck invisible; the similar-products button could empty the list with no message. See section 8.
- Scroll resets to the top on route change (`layout.tsx`). Clear search (×) clears only the query and keeps category, brand and sort. Searches from the search page go into recent searches too. The active brand stays in the brand list when a new query no longer matches it.
- `<html lang>` follows the language (`zh-Hant-TW` or `en`). Icon-only buttons (heart, back, clear, store picker) have aria-labels. "View aisle map" is a styled `Link` instead of a `<button>` inside an `<a>`.
- `index.html` got a default title, description and `theme-color`. It lost an unused Inter and Noto Sans **SC** (Simplified) stylesheet, an `og:image` pointing at a missing `Logo.jpg`, Replit's `twitter:site` and `maximum-scale=1` (which blocked pinch-zoom). `site.webmanifest` icon paths pointed at `/` instead of `/favicon_io/`, and its name was empty.
- Deleted the Replit agent state files (`.local/state/replit/`) and gitignored `.local/`.
- Added `robots.txt`, a build-generated `sitemap.xml` and absolute `og:image` / `twitter:image` URLs.

**2026-10-23 writing pass** (committed as `63dc39c`, deployed): see [Writing style](#writing-style). It also:
- fixed "1 Results" on the search page, which now reads "1 result" / "56 results" (Chinese "56 筆結果"),
- renamed the demo branches to "Taipei (demo store)" and "Kaohsiung (demo store)" (the old names had an em dash),
- made the "Saved" nav item and the page title agree ("Saved products"),
- dropped five unused keys (`section`, `recentSearches`, `howToFind`, `goToAisle`, `metaStoreMapDesc`),
- removed every em dash from `client/src`, `script/` and `index.html` (the shadcn `ui/` files are untouched).

**2026-10-23 design pass** (committed as `9341e68`, deployed: on 2026-10-23 the live bundle `index-D7knjVYp.js` matched the local build, with no console or CSP errors): see [Design rules](#design-rules). A measured audit of every page in light and dark mode at 375px and desktop width found:
- 9 text colors below WCAG AA; there are now none.
- Two `<h1>`s on most pages, and none of their own on Home and Search; there's now exactly one per page.
- Buttons with no hover state, caused by the undefined Replit classes.
- A 1px focus ring, and none at all on the store picker.
- A 16px clear button and 32px heart and header buttons.
- 10px text on the store pill, card badges and bottom-nav labels.
- A cropped product photo on desktop, and ALL-CAPS tracked labels ("LOCATION", "PX SELECT", "HEAD TO AISLE").
- Duplicate Back buttons on four pages.
- In dark mode, a bright blue header with dark text.
- A red error box for missing aisle data.
- An uncapped stagger on the home grid, and no reduced-motion support.

All of these are fixed. Since the change, tsc and the build pass, the console is clean, nothing scrolls sideways at 375px, and keyboard focus is visible on the blue header.

**2026-10-29 fixes**, found while checking the foodpanda products:
- **Category pages scrolled sideways at 320px** when a subcategory name was long ("Taiwanese Instant Noodles Cup & Bowls" made the page 397px wide). The rows are `Button`s, which set `whitespace-nowrap`, and grid items don't shrink below their content. `category-detail.tsx` now gives each grid item `min-w-0` and lets the name wrap (`whitespace-normal`) instead of truncating, so the whole name stays readable. Keep that pattern for any `Button` with variable-length text inside a grid.
- **Two cherry tomato products shared one photo.** `c2` (玉女, Yu Nu 550g) used the same image as `c5` (聖女, Sheng Nu), which shows the larger elongated 聖女 kind; `c2` now uses `Yu Nu Cherry Tomatoes.webp`, like the 300g Yu Nu (`c8`). `Images/Fresh Fruits/Berries & Grapes/Cherry Tomatoes 2.webp` (round tomatoes) is referenced by nothing; it's left for the owner to delete or use.

**2026-11-12 search fix** (with the two 2026-11-13 changes below, committed as `3d81a91` and live: on 2026-11-17 the live `search-results-DKcm0ueG.js` had `threshold:.19,ignoreLocation:!0`). Searches with synonyms were slow and full of junk:
- **Why.** Every synonym went through the same fuzzy Fuse search as the typed query, and `search-results.tsx` ran the whole set twice, once for the result list and once for the brand list. "milk tea" (four synonyms) meant ten full passes over 5,084 products. It also ran again on every sort or brand change, and a new `Fuse` index was built on every visit to the page. The fuzzy synonyms also matched junk: "latte" matched every "battery" (202 of the 295 "milk tea" results), "soda" pulled 945 soaps into a 汽水 search, and "chips" matched chopsticks and lamb chops.
- **Fix.** Only the typed query is fuzzy. Synonyms match as plain, case-insensitive text against the same eight fields (`searchableText`, one lowercased string per product, built once). The `Fuse` index is built once when the page's chunk loads. One `queryMatches` memo feeds both the result list and the brand list, so sorting and filtering never search again. Results without synonyms are unchanged ("tea" 288, "milk" 459). With synonyms: "milk tea" 295 to 93, "soda" 1,089 to 613, "noodles" 579 to 454, 汽水 1,027 to 82. All of them are real matches now; 汽水 finds Coca-Cola, Sprite and Fanta first.
- **Speed** (production build, CPU slowed 4x, no cache, 375px, old and new builds taking turns, median of five): "milk tea" 10.8s to 4.0s, "soda" 12.0s to 3.3s, "milk" 3.5s to 3.1s; "tea" (3.4s), Home (1.3 to 1.4s) and the Snacks category (2.2 to 2.3s) unchanged. The machine was slower that evening than on 2026-11-02, so compare these numbers with each other, not with older passes.
- Checked in the browser: sort by name, the brand list (43 brands for "milk tea") and brand filter, a query inside a category ("milk tea" in Beverages, 41), and the clear button (keeps the category); no console errors.
- **Tighter typed search (2026-11-13, at the owner's request).** The typed query was still loose at Fuse's `threshold: 0.3`: one wrong letter in a 4-letter word counted, so "soda" alone matched 606 products (531 without "soda" in them), "beer" 607 (2 real), "rice" 1,025 (477 real), "coke" 438 (1 real), and "chips" matched pistachios, chopsticks and lamb chops. Settings were compared on 39 English, typo and Chinese searches against plain-text matches (scratch script, not kept). `threshold: 0.19` with `ignoreLocation: true` keeps every plain-text match and drops the junk. App result counts, with synonyms: "soda" 613 to 84, "milk tea" 93 to 76, "chips" 95 to 63, "beer" 607 to 2, "rice" 1,025 to 477; "tea" (288), "milk" (381 fuzzy, 381 shown), 汽水 (82) and 洗髮精 (12) unchanged. Typos of 6+ letters still work ("tootpaste" 62, "biscut" 63, "shampo" 31); "noodels" now shows "Did you mean" (Egg Noodles, Udon Noodles, Glass Noodles). Checked on the production build: those searches, a query in a category, sort by name; no console errors. Not re-timed: the change only makes Fuse return fewer matches.
- **Best match inside a category (2026-11-13, at the owner's request).** With a category or subcategory filter, "Best match" showed catalog order, not match order ("milk tea" in Beverages started with Pistachio Latte), because `results` filtered `PRODUCTS` by `queryMatches.has()`. `results` now starts from `queryMatches` whenever there's a query and narrows that list by category, subcategory and brand, so the order survives. Counts are unchanged ("milk tea" in Beverages 38, "chips" in Snacks 61). Checked on the production build: "milk tea" in Beverages now starts with English Milk Tea, Barley Milk Tea, Fresh Milk Tea; sort by name, a brand filter and a category with no query still work; no console errors.
- Found in passing, not changed: "coke" finds only 1 product, since only one has that word; it has no synonyms of its own.

**2026-12-17 fix pass** (committed, pushed and live in `a535356`; the live bundle matches the local build and a missing `/assets` file is a 404). Each bug was reproduced on the production build first, behind a local server with Netlify's headers and rules:
- **Blank site after a deploy**, for a tab that was already open; an endless spinner when `products.json` failed. Both now recover or show a message.
- **Saved products lost between two tabs**, and searches from Home never saved as recent searches.
- **Two-part searches found nothing or too little**: 光泉 鮮乳 0 to 3, 統一泡麵 0 to 22, "food dog" 0 to 31, full-width ｍｉｌｋ 0 to 381. "milk" and "milk " gave different results (381 and 304). One-word result counts are unchanged.
- **Scrolling**: a new search could start halfway down the list, and Back after "Show more" lost the place.
- **Back arrow** left the site when a product was opened from a link. Pressing Enter added copies of the same page to the history.
- **Links with bad values**: an unknown `sort` left an empty dropdown, an unknown `category` showed all products, and `?aisle=` showed any text.
- **Phones**: at 360px, 13 of the 23 category names on Home were cut in half, and at 320px the branch picker showed one letter. Phone tiles now have a minimum height (`min-h-[7.25rem]`).
- **Other**: category tiles are real links (open in a new tab, crawlable); similar products vary; brands sort without regard to case; the Privacy Policy now mentions Google Fonts; canonical links, `WebSite` structured data, `noindex` on not-found pages and a `<noscript>` message; the dead `interest-cohort` header (a console warning on every page) is gone.
- **Packages**: `npm audit fix` (lockfile only) took the advisories from 12 to 2. The two left, `zod` and `zod-validation-error`, need a major version and aren't in the app (only the unused `shared/` scaffold imports zod).
- Checked: tsc, the build, 13 pages at 320, 375 and 1280px in both languages and themes with no console messages, no sideways scroll and no text below WCAG AA.

**2026-12-23 check and improvement pass** (at the owner's request; not committed yet). Every file was read, bugs were reproduced on the production build, then fixed:
- **Opening a product froze the page for about 4 seconds** in some browsers while the photo hand-off waited for an animation frame that never came. It now takes about half a second (`photo-transition.ts`).
- **Search text with %, & or + broke** when it came from a link or Back (see `useQueryParams()` in section 2). Very long text froze the page.
- **Good searches found nothing or too little**: words with an apostrophe or hyphen, 臺 for 台, brands typed without punctuation, and everyday words such as coke, nappies, garbage bags, prawns, shower gel, 垃圾袋, 薯片, 青菜, 番茄 and 起司. Results of about 40 common searches were compared with the live version and didn't change otherwise.
- **Dead end with filters**: a search inside a category or brand said "no results" although the store had matches. It now offers them.
- **Map**: after switching branch, a reload jumped back to the linked branch. The zoom button covered part of the plan.
- **Shelf names** read "Shelf Refrigerated" and "Shelf Freezer 1", in English even on the Chinese pages. They now read "Fridge" and "Freezer 1" (冷藏櫃, 冷凍櫃 1).
- **Menus** used Tailwind v3 syntax for their size, so a long list could run off the screen (eight files in `components/ui/`).
- **Phones**: content could sit under the notch or home bar, `min-h-screen` pages scrolled for no reason, the browser bar followed the device's theme instead of the app's, and in landscape the search bar took half the screen.
- **Builds on Windows** failed when the terminal opened the folder as `d:\` instead of `D:\` (`vite.config.ts`).
- **Data**: "Coca Cola" and "Coca-Cola", and "Dr. P" and "Dr.P", were split into two brands each.
- **Security**: `npm audit` went from 2 high to 0 (`zod` 4; `zod-validation-error` removed, nothing used it).

Improved: a searchable brand list with counts, a Clear button for recent searches, one-line "No aisle info yet" cards with room for longer names, 40px controls on the search page, focus moves to the new page after a link, a new link preview image in the current look (`npm run og-image` rebuilds `client/public/og-image.png`), one-week caching for photos and the font, real 404s for missing photos, the tests and the GitHub Actions workflow (see [Tests](#tests)).

Speed on a 4x-slowed CPU, live version vs this one (median): Home 0.98s to 1.07s, "milk" 2.61 to 2.34, "milk tea" 2.74 to 2.79, all products 2.56 to 2.18. No real change overall. Not tried on a real phone.

## Build status
- `npx tsc --noEmit`: 0 errors. `npm audit`: 0 problems.
- `npm run build`: no warnings at Vite's default 500 KB chunk limit. Main chunk about 485 KB (162 KB gzipped); the product data is a separate, minified, preloaded JSON file, about 2,423 KB (392 KB gzipped); the other pages load on demand. The sitemap has 5,112 URLs.
- `npm run dev:client`: serves on port 5000, with zero console errors or warnings across all routes (apart from the dev-only data validation log, which passes).
- `.claude/launch.json` has `px-mart-prod-preview`, which runs `vite preview` on port 5001 and serves `dist/public`. Run `npm run build` first.

## Tests
Three commands, all run from the project folder:
- `npm test`: 19 unit tests (`tests/search.test.mjs`, `tests/data.test.mjs`), a few seconds. The search tests check real queries against the real catalog; the data tests check IDs, categories, photos on disk, and that English and Chinese have the same strings.
- `npm run build`, then `npm run test:browser`: 27 behavior checks, plus a look at 107 screens (phone to desktop, both languages, light and dark) for sideways scroll, text below WCAG AA, small touch targets and console errors. It serves `dist/public` with the headers from `netlify.toml` and drives the installed Chrome. Add `behavior` or `looks` to run one half (about a minute each).
- The browser checks need `playwright-core`. Run `npm install --no-save playwright-core` first, or point `PLAYWRIGHT_CORE` at a copy.

GitHub Actions (`.github/workflows/px-mart-finder.yml`, at the repo root) runs the type-check, the unit tests and the build on every push or pull request that touches this project. It has no secrets and doesn't deploy; Netlify does that on its own.

Add a check when you fix a bug. When you add a synonym, compare the results before and after: "washing powder" first matched a whole category of 325 products.

## Still to do

### Next steps (agreed 2026-10-23)
These are the open items, in order (the 2026-12-23 pass above still has to be committed and pushed by the owner):
1. ~~**Confirm that a push deploys on its own.**~~ **Done 2026-10-24:** a push to `main` deploys on its own. See [Deployment](#deployment).
2. **Test on a real phone** (iPhone Safari, Android Chrome). Mobile has only been checked in browser emulation at 375px and 320px.
3. **Optional content**, in whatever order the owner picks:
   - ~~Products for the 15 empty categories.~~ **Done 2026-10-29 to 2026-11-12:** 5,028 products from the branch's foodpanda listing, in eleven passes, at the owner's request (see [Products from foodpanda](#products-from-foodpanda)). Don't invent products unasked; new ones come from the owner or that listing.
   - Aisle data for the demo branches (Taipei 7 products, Kaohsiung none).
   - ~~A drawn floor plan for the store map.~~ **Done 2026-12-22** in the redesign (a demo layout, not a real plan).
4. ~~**Slow multi-word searches (found 2026-11-02).**~~ **Fixed 2026-11-12:** synonyms now match as plain text, so "milk tea" went from about 11s to 4s on a 4x-slowed CPU (see "2026-11-12 search fix" under Fix history).
5. **Unused starter files.** `server/`, `shared/`, `drizzle.config.ts`, `.replit`, `lib/queryClient.ts`, two files in `hooks/`, 48 files in `components/ui/` and their packages aren't used by the app. They don't reach visitors. Deleting them needs the owner's yes (asked 2026-12-23).
6. **Left on purpose:** a brief dark flash of the boot spinner when the OS is dark and the app is set to light. Fixing it needs an inline script, which the CSP (`script-src 'self'`) blocks.

### Data
- 5,084 products. Only the original 56 have aisle data; the 5,028 foodpanda products have an empty `locationsByStore` and show "No aisle info for this branch yet". `validateData.ts` counts these instead of reporting an error.
- Brand names are English in both languages (as they were before), so the Chinese UI shows "Kimlan" next to 金蘭鼓舌醬油. Translating `brand` would need a `brand_zh` field, which is a schema change.
- foodpanda's photos are packshots on white, not cut-outs like the original 35, so in dark mode they sit in a white box. That's left as is.
- Real aisle data for more branches.
- Some photos sit in a folder that no longer matches the product's subcategory; the lemon's photo is in `Images/Fresh Fruits/Apples & Pears/`. The paths still work.

### Products from foodpanda
On 2026-10-29 the owner asked for real product names (Chinese and English) and photos from the branch's foodpanda page, `https://www.foodpanda.com.tw/shop/woiw/quan-lian-fu-li-zhong-xin-wu-feng-min-sheng-dian` (no aisle data or prices). How it was done, so it can be repeated or extended:
- Each category has a page at `.../category/<foodpanda category id>`, with `/en/` before `/shop` for English. The pages are rendered in the browser, so plain `curl` gets no products; they were fetched with Firecrawl (`rawHtml`). Each product card has `data-testid="groceries-product-card-<id>"`, an `<img>` and a name, inside a subcategory block with an `<h2>` heading. Chinese and English were matched by that product id.
- Up to 4 products per subcategory, counting existing ones; Fresh Fruits was skipped (it already had 34). About 43% of foodpanda's "English" names are still Chinese, and some are wrong (an English name for a different product, "AA" for 4號 batteries, which are AAA in Taiwan). The Chinese name is treated as correct, and every English name and brand was written by hand. Products whose English brand name wasn't certain, and near-duplicates, were left out rather than guessed.
- Unbranded fresh, deli and bakery items use the brand "PX Fresh" (as the vegetables already did); unbranded household items use "PX Select".
- Photos were downloaded at `?height=600` into `Images/<category>/<subcategory>/` (the snacks folder is `Snacks_Candies`) and converted with `npm run compress-images`: 535 photos, about 22 MB of JPEG to 13.7 MB of WebP. Filenames are the English name with only letters, digits, spaces, dots and hyphens (`&` becomes `and`); when two products in one folder share an English name, the brand goes in front (`Safeway Ultra-Thin Condoms 12 Pieces.webp`). The live site serves them itself; nothing loads from foodpanda, so the CSP didn't change.
- The Terms of Use (`termsSection1Body`, `termsSection5Body`, both languages) say where the names and photos come from and that they belong to their owners.
- **Checked on 2026-10-29.** Every photo was looked at next to its Chinese and English name on contact sheets. That fixed four brands read off the pack (#271 Hazeline, not Lux; #533 Bourbon "Fettuccine", 北日本 being Bourbon's old name; #545 Valda; #527 Reeva) and removed three products: two near-duplicates of originals (a second Carrots and a second plain Lay's) and #733, whose photo showed a different variant (Bolognese) from its name (起司蘑菇). In the photos where foodpanda's English named another product, the photo matched the Chinese name. Then, on the production build (`vite preview`): all 569 local photos returned 200 as WebP; every subcategory page showed the same count as the data; all 591 product pages had one `<h1>` with the right name and photo at 320px; saving a product, Chinese names and search, the store map and the 404 worked; and no page scrolled sideways at 320px or 375px in either language. No console errors or failed requests.
- **Second pass, same day.** The owner asked for more, and chose a one-time target of about 10 products per subcategory (not all of foodpanda's ~7,900, which would have meant a 4.4 MB bundle, ~210 MB of photos and ~3,600 unchecked translations). It counted existing products, included Fresh Fruits this time, and kept Health & Medical > Sexual Wellness at its 4. 930 candidates were reviewed and 792 kept, then 790 after the photo check, as IDs `738` to `1529`; 790 photos went from 32.7 MB to 20 MB. The photo check fixed five brands read off the pack (葛莉思 is **Greens**; 威滅 is **Combat**; 易口舒 is **Eclipse**; 高頓 is King Car's Gordon, not Knorr's 康寶) and removed two products whose English brand wasn't certain (貝納頌, 益富). Brand rule: 美味大師 products are **Master Chef**, and only products labelled 聖雷蒙 are **San Remo**. Ten subcategories end below 10 because foodpanda has fewer (Frozen Vegetables has 1). Five first-pass photos were renamed with the brand in front because a second-pass product shares their English name. Checked on the production build: all 1,381 product pages (name, photo, one `<h1>`, no sideways scroll at 320px), every subcategory count, search in both languages, saving, the store map and the 404; no console errors or failed requests. **Speed** (CPU slowed 4x, time until content shows, `vite preview`): Home 2.1s before vs 1.8s after (no change), but search pages with many results got slower because every result card renders at once: "milk" 1.7s to 3.2s (43 to 106 results), the Snacks category 1.8s to 3.4s (135 results). Showing results in pages of about 40 with a "Show more" button would bring that back without virtualization; the fourth pass added it.
- **Third pass, 2026-10-30.** The owner asked for more again and chose about 15 per subcategory (not 20, which would have needed the data-loading change). The scraped pages from the 29th were gone (scratch folder cleared), so all 46 category pages were fetched again with the same method. New candidates were matched against existing products by normalized Chinese name (exact, or 90% similar within the same subcategory), which removed 1,366 listings already in the app. 832 candidates were reviewed and 570 kept, then a top-up of 236 more for subcategories still short, with 176 kept: 746 photos downloaded and converted, 745 products added (IDs `1530` to `2275`). One product was dropped because foodpanda had deleted its photo (HTTP 404 at every size): TU's soap dish. The photo check fixed three brands and a name: 歐護 is **OFF!**, 天廚's sea salt is **Pacific Salt**, UHA's 酷Q彌 gummies are **Kogumi**; and #2272 became "Ma Bamboo" so it no longer shares an English name with #638 (both 快煮筍絲, different bamboo). Result: 92 of 158 subcategories have 15 or more, 49 have 10 to 14, average 13.5; 17 stay below 10 because foodpanda has fewer (Frozen Vegetables 1, Stationery 2, Preserved Eggs 2). Checked on the production build: every subcategory count, every product page, search in both languages, saving, the store map and the 404 at 320px and 375px. **Speed** (CPU slowed 4x, time until content shows, `vite preview`, median of three, against the committed 1,381-product build): Home 1.7s before and after; "tea" 1.8s to 2.7s (71 to 113 results); "milk" 2.2s to 3.4s (106 to 181); the Snacks category 2.2s to 3.6s (135 to 222). Home is unaffected; large result lists rendered every card at once, which the fourth pass fixed with the "Show more" button.
- **Fourth pass, 2026-10-30.** The owner asked for about 20 per subcategory, which came with two code changes: the product data moved into its own chunk (section 2) and search results got a "Show more" button (section 8). All 46 category pages were fetched again. The duplicate check was tightened after it missed 47 products already in the app: foodpanda's Chinese names sometimes start with a distributor (興毅, 聯合利華, 欣臨, 佳蘭, 德明, 兆永 and others) or carry "(秤重計價商品/請款金額依實際重量為準)", and the old check compared the raw text. The new check strips those, plus packaging notes (易開罐, 玻璃瓶, 固形量) and sizes, then flags anything 80% similar within the subcategory for a manual look; size variants were kept, true duplicates dropped. The distributor names are also stripped from the stored Chinese names. 1,093 candidates were reviewed, 625 added (IDs `2276` to `2900`), 625 photos from 24.9 MB of JPEG to 15.3 MB of WebP. Unbranded meat and seafood use **PX Fresh**, as the earlier passes did; 統一瑞穗 milk is **Uni-President**. The photo check fixed nine names: 健達繽紛樂 is **Kinder Bueno**, 紅牛零卡 is **Red Bull Zero**, the Lotte peach soda is **Milkis**, 奈米樂 is Lion's **Nanox**, Max Tea is a **teh tarik**, Ottogi's 145g pack is jjajang ramen, Kellogg's 纖穀脆 is a granola, and the two 日光生活 "baking pans" are foil trays. It also fixed an older product: #1126 紅茶花伝 is Coca-Cola's **Kochakaden**, not Kirin's Gogo no Kocha (brand, name and photo filename changed). Result: 88 of 158 subcategories (not counting Sexual Wellness) have 20 or more, 41 have 15 to 19, 13 have 10 to 14, 16 stay below 10 because foodpanda has fewer; average 17.3. Checked on the production build: all 626 new or changed product pages (name, photo, one `<h1>`, no sideways scroll at 320px), all 159 subcategory counts, every category page at 320px and 375px, search in both languages, saving, the store map and the 404; no console errors or failed requests. **Speed** (CPU slowed 4x, no cache, median of three, gzip like Netlify, against the committed 2,126-product build): Home 1.7s to 1.6s; "tea" 3.5s to 2.2s; "milk" 4.4s to 2.3s; the Snacks category 4.9s to 1.9s. With a 4G-like network as well (150ms, 9 Mbps): Home 2.2s both; "tea" 3.3s to 2.8s; "milk" 4.0s to 3.0s; Snacks 4.0s to 2.5s.
- **Fifth pass, 2026-10-30.** The owner asked to keep adding products, and this pass aimed at about 25 per subcategory with no code changes. The scratch folder had been cleared again, so all 46 category pages were fetched again and the scripts rebuilt from the earlier session. The selection now runs the fourth pass's stricter duplicate check (distributor names, packaging notes and sizes stripped) before anything is reviewed. 946 candidates were reviewed, then a top-up for the shortest subcategories; products went in only when the English brand was certain and the product sat in the right section. A few listings foodpanda files in the wrong section were moved with an optional fifth field in the curation file (`Category>Subcategory`): two fruits to Tropical Fruits, two frozen vegetables to Fresh Vegetables > Frozen Vegetables (it had 1 product), two hand-wash laundry detergents from Hand & Foot Products to Laundry Supplies, Quaker's oat soup to Soup & Porridge, a sponge cake to Cakes & Desserts, and incontinence pads and period pants to the right Disposables section. The duplicate check then dropped 17 more (size variants and exact repeats such as the SPA shrimp and the Cardinal wavy crisps the fourth pass already added). 512 products were added (IDs `2901` to `3412`), 512 photos from about 20 MB of JPEG to 13.1 MB of WebP. One was dropped because foodpanda's photo is gone (HTTP 404), TU's soap dish again. The photo check removed four whose photo shows a different product (a Whisper pad listing shows guava juice; San Remo's 起司蘑菇 sauce shows Bolognese again, like #733; a TU "bath pouf" that isn't one; a ginseng essence whose photo matches its sugar-free twin) and fixed names read off the pack: 芝司樂 is **Chesdale** (Fonterra), not Kraft; 啵樂樂 drinks are **Pororo**; Hershey's 金磚 is **Nuggets, Cookies 'n' Creme**; Kellogg's 麥纖脆 is **All-Bran**; Nivea's 乾適活力 is **Dry Impact**; 黑嘉麗 is Nestle's **Frutips**; 葵果椰漿 is coconut **cream**. Result: 3,263 products; of 158 subcategories (not counting Sexual Wellness) 60 have 25 or more, 59 have 20 to 24, 14 have 15 to 19, 9 have 10 to 14 and 16 stay below 10 because foodpanda has fewer; average 20.6. Checked on the production build: all 512 new product pages (name, photo, one `<h1>`, no sideways scroll at 320px), all 159 subcategory counts, every category page at 320px and 375px, search in both languages ("milk tea" 184 results, 40 shown with "Show more (144 more)"), saving, the store map and the 404; no console errors or failed requests. **Speed** (CPU slowed 4x, no cache, median of three, against the committed 2,751-product build): with a local network nothing changed (Home 1.7s and 1.6s, "tea" 2.5s and 2.3s, "milk" 2.3s and 2.4s, Snacks 1.9s both). With a 4G-like network Home went from 2.3s to 2.8s (repeated twice), "milk" 3.0s to 3.3s, "tea" and Snacks unchanged. The products chunk ended at 1,549 KB, just under the 1,600 KB limit, so the same day the data moved to a fetched JSON file (section 2), which has no such limit. Committed as `f6a20db`; the JSON change is committed as `c3b6238`. A sixth pass can now go ahead without code changes.
- **Sixth pass, 2026-10-30.** The owner asked for more again; this pass aimed at about 30 per subcategory, with no code changes, after the data moved to a fetched JSON file (section 2). It reused the fifth pass's scraped pages and scripts from the same day (`select6.py`, `build6.py`, `dedupe6.py` in the session scratch folder) and skipped every listing the fifth pass had already reviewed and turned down. 711 candidates were reviewed; brands were matched to the names already in the data (統一 is **Uni-President**, 光泉 **Kuang Chuan**, 舒跑 is Vitalon's **Supau**, 吉比 is **Skippy**, 能多益 is **Nutella**, 清淨海 is **King's Stella**). The duplicate check then dropped 20 size variants and refills of products already in the app (for example the 900ml LP33 next to the 500ml, refill packs next to their bottles, Duracell AAA 10-packs next to the 4-pack). 401 photos went from 16.9 MB of JPEG to 10.4 MB of WebP; one under 10 KB, which `compress-images` skips, was converted by hand with the same settings. The photo check removed two (a Gullon biscuit listing whose photo shows another product, and 菲力寶寶 baby wipes whose pack says "Felix", which would clash with Purina's Felix) and fixed names read off the pack: 聯夏's cheese seafood sauce is **Marco Polo** Bistro; Schick's 捍將3 is **Protector 3**; 雪蓮子 are **chickpeas**; Starbucks' 黃金烘焙 beans are **Blonde Espresso Roast**; 有機金滑菇 are golden mushrooms, not nameko; 盛香珍's 夾心酥 are cream crisps. 399 products were added (IDs `3413` to `3811`). Result: 3,662 products; of 158 subcategories (not counting Sexual Wellness) 59 have 30 or more, 29 have 25 to 29, 31 have 20 to 24, 14 have 15 to 19, 9 have 10 to 14 and 16 stay below 10 because foodpanda has fewer; average 23.2. Most subcategories not at 30 have nothing left on foodpanda that passes the checks. Checked on the production build: all 399 new product pages (name, photo, one `<h1>`, no sideways scroll at 320px), all 159 subcategory counts, every category page at 320px and 375px, search in both languages ("milk tea" 216 results, 40 shown with "Show more (176 more)"; 雪蓮子 finds the chickpeas), saving, the store map and the 404; no console errors or failed requests. **Speed** (CPU slowed 4x, no cache, median of three, against the committed 3,263-product build): local network Home 1.6s and 1.7s, "tea" 2.4s both, "milk" 2.4s and 2.7s, Snacks 2.1s and 2.0s; 4G-like network (run twice; the first run had "tea" at 3.4s, the second 2.9s, the same as before) Home 2.3s both, "tea" 2.9s both, "milk" 3.1s and 3.2s, Snacks 2.6s and 2.8s. Committed as `7079dbe`.
- **Seventh pass, 2026-11-01.** The owner asked for more again; this pass aimed at about 35 per subcategory, with no code changes. The scratch folder had been cleared, so all 46 category pages were fetched again and the scripts rebuilt from the sixth pass's session log (`select7.py`, `build7.py`, `dedupe7.py`). Every listing ID that appears in the fifth and sixth passes' curation lines (3,956, kept or turned down) was skipped. **Watch the fetch language:** Firecrawl served cached pages in the wrong language for 16 of the 46 (six `/en/` pages in Chinese, ten Chinese pages in English). That breaks the duplicate check and the Chinese names without any error, so `ingest.py` now rejects a page whose subcategory headings are in the wrong language, and those pages were fetched again with `maxAge: 0`. 696 candidates were reviewed and 409 kept; the duplicate check then dropped 26 size variants and refills (for example Lifree pants in another size, refill pouches next to their bottles, the 1857ml Kuang Chuan milk next to the 290ml). The photo check found two wrong brands: 必安住 is the Taiwanese brand **Pianchu** (the can says PIANCHU), not Baygon, which also fixed older product #394; and 補體素 is SWD's **Protison**, not Nestle's Nutren. It also dropped a 550ml Pianchu spray next to #394's 600ml and fixed names read off the pack: 朝食鬆餅 are waffles, BAO HUNG's 蛋黃派 are Vietnamese custard cakes, Haitai's grape juice is **Bonbon**, 福樂's 頂級希臘式優酪 is the honey one, 冷凍花椰菜粒 is cauliflower rice. Distributor and packaging notes were stripped from 19 Chinese names (世新-好帝一, 弘大昌, 大拙匠人, (玻璃瓶), bakery names in brackets). 358 products were added (IDs `3812` to `4169`), 358 photos from 14.9 MB of JPEG to 9.0 MB of WebP. Result: 4,020 products; of 158 subcategories (not counting Sexual Wellness) 34 have 35 or more, 40 have 30 to 34, 18 have 25 to 29, 29 have 20 to 24, 12 have 15 to 19, 10 have 10 to 14 and 15 stay below 10 because foodpanda has fewer; average 25.4. Checked on the production build with Playwright (installed in the scratch folder with the cached Chromium; WSL lacks libnss3, libnspr4 and libasound2, so those were unpacked with `apt-get download` + `dpkg -x` and passed through `LD_LIBRARY_PATH`): all 358 new product pages plus #394 (name, photo, one `<h1>`, no sideways scroll at 320px), every subcategory count, every category page at 320px and 375px, search in both languages ("milk tea" 238 results, 40 shown with "Show more (198 more)"; 椪柑 finds the tangerines), saving, the store map, the 404 and a product page in Chinese; no console errors or failed requests. **Speed** (CPU slowed 4x, no cache, median of three, against the committed 3,662-product build): local network Home 1.6s both, "tea" 2.5s and 2.7s, "milk" 2.7s and 2.8s, Snacks 2.4s and 2.1s; 4G-like network Home 2.3s and 2.4s, "tea" 3.0s both, "milk" 3.2s and 3.3s, Snacks 2.7s both. Committed as `8b7ae50`.
- **Eighth pass, 2026-11-02.** The owner asked for more again; this pass aimed at about 40 per subcategory, with no code changes. The scratch folder had been cleared, so the scripts were rebuilt from the session logs (`select8.py`, `build8.py`, `dedupe8.py`), and every listing ID in any earlier curation line (4,679, kept or turned down) was skipped. All 46 pages were fetched with `maxAge: 0`, and still 16 came back in the wrong language; `ingest.py` rejected them and a second fetch fixed 14, a third (without `location`) the last 2. So keep the language check and refetch until every page passes. 506 candidates were reviewed and 314 kept; the duplicate check then dropped 11 size variants and refills (for example the 1750ml Lin Feng Ying yogurt next to the 939ml, the Fernleaf 2.2kg tin next to the 1.4kg, a Febreze refill next to its spray). Brands found in the existing data: 貝納頌 is Wei Chuan's **Bernachon** (earlier passes left it out as uncertain), 偉嘉 is **Whiskas**, 莉婕 is Kao's **Liese**. The photo check fixed three brands, two of them on older products as well: 興家安速 is Earth Corporation's **ARS** (the packs say アース), not Kincho (#1016, #1799 fixed); 萊瑞 is **La Española** (#690's grapeseed oil fixed); 生活良好's 生切麻糬 is **Sato** kirimochi. It also removed one whose photo shows a different product (a Formosa Biomedical body wash showing "CC daily Cica") and fixed names read off the pack: S&B's 紅燴 roux is hayashi rice, 南北坊's 鬆餅粉 is a waffle mix, 台禾更九號 is Taikeng No. 9 rice (the Chinese name had 稉 split in two), L'Oreal's 8效 cleanser is Men Expert. 284 products were added (IDs `4170` to `4453`), 284 photos from 10.9 MB of JPEG to 6.8 MB of WebP. Result: 4,304 products; of 158 subcategories (not counting Sexual Wellness) 23 have 40 or more, 38 have 35 to 39, 13 have 30 to 34, 18 have 25 to 29, 30 have 20 to 24, 12 have 15 to 19, 9 have 10 to 14 and 15 stay below 10 because foodpanda has fewer; average 27.2. Checked on the production build with Playwright (set up as in the seventh pass): all 284 new product pages plus #690, #1016 and #1799 (name, photo, one `<h1>`, no sideways scroll at 320px), every subcategory count, every category page at 320px and 375px, search in both languages ("milk tea" 256 results; 霧峰芋香米, "bernachon", "La Española" and 安速 find the right products), saving, the store map, the 404 and a product page in Chinese; no console errors or failed requests. **Speed** (CPU slowed 4x, no cache, median of three, against the committed 4,020-product build, run twice because the machine was noisy that day): second run, local network Home 2.1s both, "tea" 3.4s and 3.8s, "milk" 3.8s both, Snacks 3.6s and 3.3s; 4G-like "tea" 3.8s and 4.1s, "milk" 4.0s and 4.5s, Snacks 3.4s and 3.5s (Home jumped between 2.6s and 5.3s across runs). The new finding is **"milk tea": about 8s in both builds**. A multi-word query with synonyms ("milk tea" also searches latte, tea with milk, 奶茶 and 鮮奶茶) runs Fuse once per term over the whole catalog on a slowed CPU, and it grows with every pass; see Next steps. Committed as `5df396c`.
- **Ninth pass, 2026-11-05.** The owner asked for more again; this pass aimed at about 45 per subcategory, with no code changes. The scratch folder had been cleared, so the scripts were rebuilt from the session logs (`select9.py`, `build9.py`, `dedupe9.py`), and every listing ID in any earlier curation line (5,185, kept or turned down) was skipped. **Fetch tip:** leaving out Firecrawl's `location` option and using only `maxAge: 0` got 44 of 46 pages in the right language on the first try (it was 30 of 46 with `location` the pass before); the last 2 came right with `location` set. `ingest.py` now also keeps the fullest copy of a page. The listing had changed since the 2nd (8,047 listings; Frozen, Meat & Seafood and Bakery grew), which is where many new products came from. 537 candidates were reviewed and 372 kept; the duplicate check then dropped 10 (for example the Bifido honey yogurt next to its 2 x 150g pack, a Pril refill next to its bottle, a straight repeat of Toblerone #542). The photo check removed one whose photo shows a different product (Sunlife's 深海魚油 listing shows its salmon oil) and fixed names read off the pack: 牛乳石鹼's body wash is **Bouncia**, Schick's 烏爪潤滑 is **Ultra Plus X**, 高樂氏's drain opener is **Liquid-Plumr**, 福樂's imported milk is **American Farmer**, 鱷魚's fan repellent is **VAPE**, 甜柿 and 山藥 packs are **Shan Mei De**, 萵苣 is a lettuce mix. Brands confirmed on the pack: 碧歐斯 is **Bio-essence**, 貝蘿塔 is **Bellotta**. Brands from general knowledge that the photos don't show in English, so worth a second look: 好菇道 is **Hokto**, 怪獸部落 is **LitoMon**, 上好佳 is **Oishi**. 16 Chinese names were cleaned up (the 台禾更 typo for 台稉 again, repeated brands, 佳格 and 奕瑪 distributor names). 343 products were added (IDs `4454` to `4796`), 343 photos from 12.8 MB of JPEG to 7.9 MB of WebP. Result: 4,647 products; of 158 subcategories (not counting Sexual Wellness) 27 have 45 or more, 26 have 40 to 44, 13 have 35 to 39, 8 have 30 to 34, 23 have 25 to 29, 25 have 20 to 24, 13 have 15 to 19, 9 have 10 to 14 and 14 stay below 10 because foodpanda has fewer; average 29.4. Checked on the production build with Playwright (set up as in the seventh pass): all 343 new product pages (name, photo, one `<h1>`, no sideways scroll at 320px), every subcategory count, every category page at 320px and 375px, search in both languages ("milk tea" 273 results, 40 shown with "Show more (233 more)"; "bouncia", 鱈魚 and 養樂多 find the right products), saving, the store map, the 404 and a product page in Chinese; no console errors or failed requests. **Speed** (CPU slowed 4x, no cache, median of three, against the committed 4,304-product build, run twice): local network Home 1.8s and 1.7 to 1.9s, "tea" 2.7s and 2.9 to 3.7s, "milk" 2.9 to 3.0s and 3.1 to 3.3s, Snacks 2.4s and 2.5s; 4G-like Home 2.4s both, "tea" 3.1 to 3.3s and 3.2s, "milk" 3.3 to 3.4s and 3.5s, Snacks 2.8s and 2.8 to 2.9s. "milk tea" went from about 7s to 7 to 8s; that's still the open item in Next steps. Committed as `bdffdaf`.
- **Tenth pass, 2026-11-12.** The owner asked for more again; this pass aimed at about 50 per subcategory, with no code changes. The scratch folder had been cleared, so the scripts were rebuilt from the session logs (`select10.py`, `build10.py`, `dedupe10.py`), and every listing ID in an earlier curation line (5,557) was skipped. The ninth pass only wrote lines for the listings it kept, so some it had turned down may have come up again; this pass writes a `SKIP` line for every listing it turns down, so the next pass skips them too. **Fetch:** without `location`, 15 of 46 pages came back in the wrong language this time, and all 15 came right on a second fetch with `location` set (`zh-TW` for the Chinese pages, `en-US` for the English ones). So fetch without it first and refetch the rejects with it. foodpanda's pages show at most 100 listings per subcategory before you scroll, so the busiest sections (tea, juice, hair, body wash) are only partly visible. 444 candidates were reviewed and 272 kept; the duplicate check then dropped 15 size variants, refills and a color variant (for example the 盛香珍 macadamia 90g next to the 350g tin, the 泡舒 green tea refill next to its bottle, the small 3M Command hooks next to the medium, another Mivila hair color shade). The photo check removed one whose pack shows a brand that couldn't be read (a Hakka savory tangyuan) and fixed names and brands read off the pack: 賓漢 thermal tops are **Bontex**, 包大人 is **Dr.P**, the pink 健達奇趣蛋 is a **Kinder Joy**, 生活良好's 日式細麵 is somen, 濱田's 丼飯用醬汁 is a gyudon sauce, illy's 250g can is Intenso, Tryall's second flavor is chocolate. Brands from general knowledge that the photos don't show in English, so worth a second look: 三槍 is **Three Gun**, 大武山 eggs are **Dawushan**. 256 products were added (IDs `4797` to `5052`), 256 photos from 9.3 MB of JPEG to 5.6 MB of WebP. Result: 4,903 products; of 158 subcategories (not counting Sexual Wellness) 16 have 50 or more, 32 have 45 to 49, 6 have 40 to 44, 12 have 35 to 39, 10 have 30 to 34, 24 have 25 to 29, 23 have 20 to 24, 12 have 15 to 19, 10 have 10 to 14 and 13 stay below 10 because foodpanda has fewer; average 31.0. Checked on the production build with Playwright (set up as in the seventh pass): all 256 new product pages (name, photo, one `<h1>`, no sideways scroll at 320px), every subcategory count, every category page at 320px and 375px, search in both languages ("milk tea" 285 results, 40 shown with "Show more (245 more)"; "bontex", 湯圓 and 包大人 find the right products), saving, the store map, the 404 and a product page in Chinese; no console errors or failed requests. **Speed** (CPU slowed 4x, no cache, against the committed 4,647-product build, run twice): local network Home 1.7 to 1.9s and 1.7 to 2.0s, "tea" 2.8s both, "milk" 3.0 to 3.1s and 3.1 to 3.2s, Snacks 2.4 to 3.2s and 2.4 to 2.5s; 4G-like Home 2.4s and 2.4 to 2.7s, "tea" 3.1s and 3.2 to 3.3s, "milk" 3.4 to 3.5s and 3.5 to 4.8s (one noisy run), Snacks 2.8 to 2.9s and 2.9 to 3.0s. "milk tea" is about 7 to 8.5s in both builds; that's still the open item in Next steps. Committed as `1013704`.
- **Eleventh pass, 2026-11-12.** The owner asked for more right after the tenth pass (committed as `1013704`); this pass aimed at about 55 per subcategory, with no code changes. It reused the tenth pass's pages and scripts from the same session (`select11.py`, `build11.py`, `dedupe11.py`) and skipped all 444 listings the tenth pass had reviewed (6,001 skipped in total). Only 41 subcategories had anything left that wasn't already reviewed. 309 candidates were reviewed and 193 kept; the duplicate check then dropped 12 size variants, refills and a color variant (for example the 味味A bowl next to its cup 3-pack, the 230g fino hair mask next to its 700g refill, the blue Kinder Joy next to the pink one). **Downloads:** 151 of 181 photo downloads failed with no HTTP response when run 8 at a time, and all came through when retried one at a time with `curl --retry 3`. The photo check fixed names and brands read off the pack: 獅王固齒佳 is Lion's **Clinica**, 活靈芝菌絲體滋補液 is **Quaker** (not Standard Foods), 亨氏白醬 is Heinz's Alfredo, 樂事樂連連 are stacked chips in a box, Lotte's 布雪 is Chocolat Bouchée, the Schick disposables are Protector, Quaker's 黑醋栗莓果脆穀 is So Right granola, 稻葉's cans are skipjack light tuna. Brands from general knowledge: 優鮮沛 is **Ocean Spray** and 碧麗珠 is **Pledge** (both confirmed on the pack), 樂絲朵-L is Mandom's **Lucido-L**. 181 products were added (IDs `5053` to `5233`), 181 photos from 6.9 MB of JPEG to 4.4 MB of WebP. Result: 5,084 products; of 158 subcategories (not counting Sexual Wellness) 19 have 55 or more, 20 have 50 to 54, 10 have 45 to 49, 5 have 40 to 44, 12 have 35 to 39, 10 have 30 to 34, 24 have 25 to 29, 23 have 20 to 24, 12 have 15 to 19, 10 have 10 to 14 and 13 stay below 10 because foodpanda has fewer; average 32.2. Checked on the production build with Playwright: all 181 new product pages (name, photo, one `<h1>`, no sideways scroll at 320px), every subcategory count, every category page at 320px and 375px, search in both languages ("milk tea" 295 results, 40 shown with "Show more (255 more)"; "clinica", "alfredo" and 開心果 find the right products), saving, the store map, the 404 and a product page in Chinese; no console errors or failed requests. **Speed** (CPU slowed 4x, no cache, against the committed 4,903-product build, run three times): local network Home 1.7s both, "tea" 2.8 to 2.9s and 2.7 to 3.1s, "milk" 3.0s and 3.1 to 3.3s, Snacks 2.3 to 2.5s and 2.4 to 2.5s (one outlier run at 6.6s that didn't repeat), "milk tea" 7.0 to 7.7s and 7.0 to 7.1s; 4G-like Home 2.4 to 2.5s both, "tea" 3.1 to 3.7s and 3.2 to 4.1s, "milk" 3.4 to 3.6s and 3.4 to 4.4s, Snacks 2.8 to 2.9s and 2.9 to 3.7s. On the 4G-like network "milk tea" was about 1s slower in all three runs (7.5 to 7.6s before, 8.4 to 8.6s after), so the slow multi-word search in Next steps is now measurably growing. Committed as `d48259a`.

### Bigger ideas
- Real floor plans, once real aisle data exists.
- An API, a database, accounts and an admin page for editing products.
- A real connection to PX Mart systems. Today it's all demo data.

### Deployment
Live site: **https://px-mart-finder.netlify.app/**. `netlify.toml` builds with `npm run build` on Node 22, publishes `dist/public` and sets security headers, including a CSP that allows `images.unsplash.com` as the only remote image host.

**Deployed and checked live on 2026-10-23.** Before that, on 2026-10-15, the live site was still a build from before 2026-09-21, even though `9a0f4a3` had been pushed to GitHub `FullyMed/My_Projects` (a monorepo). Its `netlify.toml` headers weren't applied, so Netlify wasn't building from the repo at all. The owner linked the repo with **base directory `Website/PX_Mart_Finder`** and redeployed.

**A push to `main` deploys on its own (confirmed 2026-10-24).** The current production deploy (`6adc3579e8fbab15211baaa0`) was built from commit `dd29280` on `main`, came from GitHub with `manual_deploy: false`, and started 43 seconds after the commit. That commit only changed `CLAUDE.md`, so any push to the monorepo's `main` triggers a build, not only pushes that touch this project. Netlify skipped the upload because the files matched the previous deploy ("All files already uploaded"), and the live bundle stayed `index-D7knjVYp.js`. So after a push, wait about a minute, then run the curl checks below. Don't click deploy by hand. To see deploys: Netlify, then the `px-mart-finder` site, then **Deploys**.

The 2026-10-23 check:
- The served bundle `index-Dy2SAV7u.js` matched the local build.
- All five security headers from `netlify.toml` were present (CSP, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`).
- `robots.txt`, `sitemap.xml` (`application/xml`, 84 URLs) and the fixed manifest were served, and deep links returned 200.
- In the browser, under the real CSP: Rubik loaded, all 56 product images loaded (21 from Unsplash), sort by name worked through the UI, 香蕉 found only the banana, empty categories said "Coming soon", and the store map showed the linked aisle.
- Unknown IDs showed the 404, nothing scrolled sideways at 375px, and the console had **no errors or CSP violations**.

To check a deploy: `curl -s https://px-mart-finder.netlify.app/ | grep -c app-boot-loader` should print a number above 0 (the id appears in the CSS and in the div), `curl -sI` should show `Content-Security-Policy`, and the `assets/index-*.js` name in the live HTML should match `dist/public` after `npm run build`. The CSP exists only on Netlify, so check anything that loads a new remote resource (fonts, images, scripts) on the live site.

### SEO
- The server answers 200 for every URL, so `usePageMeta` marks not-found pages `noindex`. The canonical link leaves out the query string.
- `client/public/robots.txt` allows everything and has a `Sitemap:` line.
- `sitemap.xml` is **generated, not committed**. `writeSitemap` in `script/sitemap.ts` runs inside `script/build.ts` after the Vite build and writes `dist/public/sitemap.xml` from `products.json` and `categories.json`: 5 static routes, every `/category/<id>` and every `/product/<id>` (5,112 URLs as of 2026-11-12). It can't drift from the data. If the domain changes, update `SITE_URL` there and in `client/src/lib/seo.ts`, the structured data in `index.html`, the `Sitemap:` line in `robots.txt`, and the absolute `og:image` / `twitter:image` in `index.html`. `/favorites` is left out on purpose, since it's per-device localStorage and always empty for a crawler. `npx vite build` alone skips the sitemap, so use `npm run build`.
- The `og:title`, `og:description` and `og:image` (`/og-image.png`, 1200 x 630) in `index.html` are the same on every page. Link-preview bots don't run JavaScript, so per-page cards would need SSR or prerendering, which is out of scope.

---

# 10. Rules for Claude Code

## Always
- **Stay in scope.** It's a single-branch prototype. Don't over-engineer.
- **Prefer stable, readable code** to clever optimization or extra abstraction.
- **Keep the look.** The "floor line" world in section 5 and `DESIGN.md`. No redesigns nobody asked for, and no new effects beyond the three it has.
- **Keep Traditional Chinese.** Every string needs `en` and `zh` in `i18n.ts`, in Taiwanese usage (門市, 走道, 分類, 收藏).
- **Keep the data consistent.** Unique product IDs, valid image paths, consistent store locations, and categories and subcategories that match `CATEGORIES`.
- **Keep the build green.** `npx tsc --noEmit` must pass with 0 errors after every change.
- **Keep fonts self-hosted.** No Google Fonts or other font host; the CSP allows `font-src 'self'` only.
- **Follow the [writing style](#writing-style)** for any new text, and the [design rules](#design-rules) for any new UI.

## Never
- **Don't bring back react-window.**
- **Don't add enterprise complexity:** microservices, extra backend layers, premature optimization, or state libraries such as Redux or Zustand.
- **Don't give `useFavorites` its own `useState`.** It must read `FavoritesContext`, or saved products start overwriting each other again (section 2).
- **Don't present it as production scale.** It's a prototype for one branch.
- **Don't rewrite the data schema** unless there's no other way.
- **Don't nest `whileTap` motion elements.** Use CSS `active:scale-*` for nested press feedback.
- **Don't commit or push.** The owner does that himself (said again on 2026-09-30). Leave changes in the working tree, list the changed files at the end, and don't offer to commit. Only run `git commit` or `git push` if he asks for it right then.
- **Don't hardcode strings in JSX.** Everything goes through `t("key")`, except sentences that need a value inside them.

---

# 11. Notes

- **Console noise.** Errors mentioning `/writing`, `/site_integration` or permissions come from tooling around the editor, not from the app. Ignore them.
- **WSL2.** If `node_modules` was installed on Windows and you run the app in WSL2, esbuild fails with a platform mismatch. Run `npm ci` inside WSL2.
- **New laptop, 2026-12-07.** The new laptop has no WSL distribution, and the `node_modules` copied from the old laptop held Linux binaries (`@esbuild/linux-x64`, `@rollup/rollup-linux-x64-gnu`, no `.cmd` shims), so `tsc` and `tsx` weren't found. `npm ci` was run on Windows itself (Node 26); `npm run check`, `npm run build` and `npm run dev:client` all work there, and the lockfile didn't change. npm now skips install scripts unless approved, and esbuild's postinstall is one of them, but the build still works because esbuild loads `@esbuild/win32-x64` directly. Whichever side you install on, run the app on the same side.
- **New laptop check, 2026-12-11.** Nothing missing. The project needs no gitignored files (no `.env`), and the working tree was clean. Node 26.14, Windows esbuild and Rollup binaries in `node_modules`. `npx tsc --noEmit` passes and `npm run build` gives the same file names as the live site (`index-BHBlgD3b.js`, `products-BJRC3Gw1.json`, `search-results-DKcm0ueG.js`), so the live site is this exact code. All 5,084 products have unique IDs, and all 5,063 local photos exist and are served as images by `vite preview`. The sitemap has 5,112 URLs. In the browser: "milk tea" 76 results with "Show more (36 more)", 汽水 82 in Chinese at 375px with no sideways scroll, product #394, the 404, and no console errors. Live: the five security headers, the sitemap and a deep link (`/product/5233`) all answer. **Left on the old laptop, only needed for another foodpanda pass:** the old Claude session logs the import scripts (`select*.py`, `build*.py`, `dedupe*.py`, `ingest.py`) were rebuilt from, and the curation files with the 6,001 listing IDs already reviewed (they were in scratch folders, so they may be gone anyway). Without them a twelfth pass would rebuild the scripts from [Products from foodpanda](#products-from-foodpanda) and see turned-down listings again; the duplicate check against `products.json` still catches the ones already added. The Playwright setup from passes 7 to 11 was in WSL, which this laptop doesn't have; use the Playwright plugin or a Windows install instead.
- **The point of the project** is a clean, believable, fully responsive single-branch prototype with stable frontend code and clear portfolio value. It isn't meant to be a nationwide retail platform or an architecture experiment.
