# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
Shoppers standing in, or heading to, a PX Mart (全聯福利中心) supermarket in Taiwan, usually on a phone, often one-handed with a basket or cart. Their job: find one product and where it sits in the store, in a few seconds. They read Traditional Chinese or English.

A second audience judges the project rather than shopping with it: portfolio reviewers, recruiters, university evaluators, and possibly PX Mart itself as a pitch. They mostly look on a laptop.

## Product Purpose
Type a product, see its aisle and shelf. Browsing by category and saving products for the next trip support that. Success: someone finds a product and its place in the store in a few seconds, and the main action is searching.

## Positioning
A finder built around one real branch, PX Mart Wufeng (Taichung): 5,084 real products with real names and photos from that branch's public foodpanda listing, searchable in two languages with typo tolerance, synonyms and Chinese typed without spaces. It's honest about what it doesn't know: most products have no aisle data and the app says so rather than guessing.

## Operating Context
- Used inside a bright supermarket under fluorescent light, on a phone, between shelves; also at home before a trip, and on desktop by reviewers.
- Static, frontend-only React app on Netlify. No accounts, no backend, no tracking. Saved products and settings live in the browser.
- Branches: Wufeng is real; Taipei and Kaohsiung are demo placeholders.

## Capabilities and Constraints
- Search: fuzzy matching (Fuse.js), synonyms, multi-word and unspaced Chinese queries, "Did you mean", a searchable brand filter, sorts (best match, name, aisle). 40 results at a time with "Show more".
- 23 categories, 158 subcategories, all with products except Clothing > Bags.
- Aisle data: only 56 products have any (Wufeng aisles 1, 2, 4, 5, 8, 9, 10, 11; Taipei 7 products; Kaohsiung none). Never guess an aisle.
- There is no real floor plan. Any drawn map is a demo layout and must say so.
- Page addresses, SEO (titles, descriptions, canonical links, structured data, sitemap), saved products, both languages and dark mode must keep working.
- Search and loading must not get slower; measured on a slowed phone setting before and after any change.

## Brand Commitments
- The app is unofficial. It must not look like an official PX Mart website, and the notice that it's an independent demo stays visible (footer, legal pages, meta descriptions).
- Voice: plain and friendly, short sentences, "you" and "we"; Chinese uses 你 and Taiwan usage (門市, 走道, 分類, 收藏, 商品). No em dashes.
- Two languages for every string: English and Traditional Chinese (no Simplified).

## Evidence on Hand
- `client/src/data/products.json`: 5,084 products; product photos in `client/public/Images/` (WebP). foodpanda photos are packshots on white; the original 35 are cut-outs.
- Logo: `client/public/Images/Logo.png`; favicons in `client/public/favicon_io/`.
- No real store layout, stock levels, prices or customer data exist. Don't fabricate them.

## Product Principles
1. Search first: the search box is ready the moment the page is.
2. The answer is a place: show the aisle and shelf, or plainly say there isn't one yet.
3. Honest demo: label demo data, demo branches and demo maps as what they are.
4. Fast on a cheap phone in a busy store.
5. Equal in both languages.

## Accessibility & Inclusion
WCAG AA contrast in light and dark mode, full keyboard use with visible focus, reduced-motion support, touch targets of 44px where possible, and layouts that work from 320px to 1920px.
