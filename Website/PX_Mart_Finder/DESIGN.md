---
name: PX Mart Finder
description: Find a product in one PX Mart branch, then follow its coloured line to the aisle.
colors:
  floor: "#F3F4F1"
  ink: "#16191D"
  card-white: "#FFFFFF"
  floor-muted: "#E6E8E2"
  floor-border: "#D5D8D0"
  ink-muted: "#4F5560"
  speckle: "#D9DBD5"
  floor-dark: "#121518"
  ink-dark: "#EEF0EA"
  card-dark: "#1B1F24"
  floor-muted-dark: "#23282E"
  floor-border-dark: "#2F353C"
  ink-muted-dark: "#A9AFB8"
  speckle-dark: "#1E2227"
  zone-fresh: "#1E9E5A"
  zone-meat: "#DB4A2B"
  zone-chilled: "#2F80ED"
  zone-drinks: "#F08C00"
  zone-pantry: "#F2C200"
  zone-snacks: "#D6336C"
  zone-household: "#0E9AA7"
  zone-care: "#7C5CFC"
  zone-more: "#A57A4A"
  zone-fresh-dark: "#3CC47E"
  zone-meat-dark: "#F2704F"
  zone-chilled-dark: "#5C9DF5"
  zone-drinks-dark: "#FFA530"
  zone-pantry-dark: "#F5CF33"
  zone-snacks-dark: "#F0629A"
  zone-household-dark: "#2BBAC6"
  zone-care-dark: "#9D85FF"
  zone-more-dark: "#C9A070"
  zone-unset: "#8A9099"
  saved-red: "#DC2626"
  saved-red-dark: "#F87171"
typography:
  display:
    fontFamily: "Atkinson Hyperlegible Next, PingFang TC, Microsoft JhengHei, Noto Sans TC, Noto Sans CJK TC, sans-serif"
    fontSize: "clamp(30px, 5vw, 40px)"
    fontWeight: 800
    lineHeight: 1.08
    letterSpacing: "-0.025em"
    fontFeature: "tnum"
  headline:
    fontFamily: "Atkinson Hyperlegible Next, PingFang TC, Microsoft JhengHei, Noto Sans TC, Noto Sans CJK TC, sans-serif"
    fontSize: "28px"
    fontWeight: 800
    lineHeight: 1.2
    letterSpacing: "-0.02em"
    fontFeature: "tnum"
  title:
    fontFamily: "Atkinson Hyperlegible Next, PingFang TC, Microsoft JhengHei, Noto Sans TC, Noto Sans CJK TC, sans-serif"
    fontSize: "18px"
    fontWeight: 800
    lineHeight: 1.35
    fontFeature: "tnum"
  body:
    fontFamily: "Atkinson Hyperlegible Next, PingFang TC, Microsoft JhengHei, Noto Sans TC, Noto Sans CJK TC, sans-serif"
    fontSize: "15px"
    fontWeight: 600
    lineHeight: 1.4
    fontFeature: "tnum"
  body-small:
    fontFamily: "Atkinson Hyperlegible Next, PingFang TC, Microsoft JhengHei, Noto Sans TC, Noto Sans CJK TC, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.45
    fontFeature: "tnum"
  label:
    fontFamily: "Atkinson Hyperlegible Next, PingFang TC, Microsoft JhengHei, Noto Sans TC, Noto Sans CJK TC, sans-serif"
    fontSize: "12px"
    fontWeight: 600
    lineHeight: 1.33
    fontFeature: "tnum"
  aisle-numeral:
    fontFamily: "Atkinson Hyperlegible Next, sans-serif"
    fontSize: "28px"
    fontWeight: 800
    lineHeight: 1
    fontFeature: "tnum"
rounded:
  sm: "6px"
  md: "12px"
  lg: "14px"
  xl: "16px"
  well: "24px"
  pill: "9999px"
  tape: "0 9999px 9999px 0"
spacing:
  gutter-phone: "16px"
  gutter-wide-phone: "24px"
  gutter-desktop: "32px"
  gap: "12px"
  panel: "16px"
components:
  search-box:
    backgroundColor: "{colors.card-white}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.xl}"
    height: "58px"
    padding: "0 6px 0 16px"
  button-ink:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.card-white}"
    rounded: "{rounded.pill}"
    height: "44px"
    padding: "0 20px"
  button-ink-search:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.card-white}"
    rounded: "11px"
    height: "42px"
    padding: "0 16px"
  button-outline-ink:
    backgroundColor: "{colors.card-white}"
    textColor: "{colors.ink}"
    rounded: "{rounded.pill}"
    height: "40px"
    padding: "0 14px"
  chip-quiet:
    backgroundColor: "{colors.card-white}"
    textColor: "{colors.ink}"
    rounded: "{rounded.pill}"
    height: "36px"
    padding: "0 12px"
  chip-demo:
    backgroundColor: "{colors.floor}"
    textColor: "{colors.ink}"
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
    padding: "2px 8px"
  product-card:
    backgroundColor: "{colors.card-white}"
    textColor: "{colors.ink}"
    rounded: "{rounded.xl}"
    padding: "8px 48px 8px 8px"
  location-panel:
    backgroundColor: "{colors.card-white}"
    textColor: "{colors.ink}"
    rounded: "{rounded.xl}"
    padding: "{spacing.panel}"
  no-aisle-panel:
    backgroundColor: "{colors.floor-muted}"
    textColor: "{colors.ink}"
    rounded: "{rounded.xl}"
    padding: "{spacing.panel}"
  aisle-disc:
    textColor: "{colors.ink}"
    typography: "{typography.aisle-numeral}"
    rounded: "{rounded.pill}"
    size: "64px"
  floor-line:
    rounded: "{rounded.tape}"
    height: "14px"
---

# Design System: PX Mart Finder

## Overview

**Creative North Star: "Follow the floor line"**

Every category is a coloured line taped to the store floor, and finding something means following its line. The page is the floor itself: light speckled vinyl in light mode, dark rubber in dark mode, with ink lettering on top. Nine zone colours stand for the store's areas. At rest they are pale tints; the one you choose goes full colour and tints the page around it. The answer to every search is a place, so the strongest moments are a big aisle number in its zone colour and a route drawn from the entrance to that aisle on a demo floor plan.

The system is dense and practical, built for a phone held one-handed under fluorescent light. Ink is the action colour: buttons, the search box border and focus rings are ink, never a brand blue. Surfaces are flat white cards with thin borders; a heavier ink border marks the thing you act on. Type is one family, Atkinson Hyperlegible Next, heavy for headings and tabular for numbers, with the system Traditional Chinese sans behind it.

The world is honest about what it is. The header carries the real PX Mart logo (kept at the owner's request) next to "PX Mart Finder" and a "Demo" / "Unofficial demo" chip, so the site never passes for PX Mart's own. The floor plan is always labelled a demo layout, and a product with no aisle data says so plainly in a neutral panel instead of guessing.

**Key Characteristics:**
- A speckled floor background and ink lettering in both themes.
- Nine zone colours, shown as rounded floor-tape lines that grow from an ink entrance wall.
- One chosen line at a time goes full colour; the rest stay pale.
- Ink for every action; red only for saved products.
- Flat white cards, 1.5px borders, ink borders on the thing you act on.
- Big tabular aisle numbers on zone discs.
- Motion limited to lines drawing in, the map route and camera, the photo hand-off and the zone colour fade.

## Colors

A neutral floor and ink pair carries the whole interface; nine zone colours are the only hues, and they mean "where in the store".

### Primary
- **Ink** (#16191D light, #EEF0EA dark): all text, primary buttons (ink fill, floor-white text), the search box's 3px border, focus rings, the entrance wall, the walls on the floor plan, and the border on panels you act on. In dark mode ink flips to the light value so buttons stay high contrast.

### Secondary
- **The nine zones** (fresh green #1E9E5A, meat red-orange #DB4A2B, chilled blue #2F80ED, drinks orange #F08C00, pantry yellow #F2C200, snacks rose #D6336C, household teal #0E9AA7, care violet #7C5CFC, more kraft #A57A4A; each has a brighter dark-mode value). The 23 categories share these nine, grouped as a store groups its floor lines. A zone is applied by setting one variable, `--zone`, on an element; everything inside reads it. With no category chosen, `--zone` is a neutral grey (#8A9099).

Zone colour is mixed, never used raw for text:
- **Full tape**: the zone itself, for the chosen line, small swatches beside a category name, the lit aisle and the route.
- **Quiet tape**: 42% zone into the floor, for lines at rest.
- **Wash**: 16% zone into the floor, for the sticky search bar inside a category.
- **Tint**: a 26% to transparent band at the top of Home when a line is chosen.
- **Zone text**: 58% zone into the ink colour, for the hero's second line.

### Tertiary
- **Saved red** (Tailwind red-600 #DC2626 light, red-400 #F87171 dark, red-50 / red-500 at 15% for the filled background): the heart on cards and product pages and the Saved page title icon. Nothing else is red.

### Neutral
- **Floor** (#F3F4F1 / #121518): the page background, with a speckle (#D9DBD5 / #1E2227) drawn as two offset radial-gradient dot grids, no image file.
- **Card white** (#FFFFFF / #1B1F24): cards, panels, the search box, chips, the floor plan.
- **Floor muted** (#E6E8E2 / #23282E): neutral panels (no aisle info, notes under the map), hatching for unmapped aisles, checkouts.
- **Floor border** (#D5D8D0 / #2F353C): the default 1.5px border on cards, chips and dividers.
- **Ink muted** (#4F5560 / #A9AFB8): secondary text, counts, captions. 6.9:1 on the floor in light mode. It is the lightest text colour; text is never faded with opacity.

### Named Rules
**The One Lit Line Rule.** Only one zone line is at full colour at a time: the one under the pointer or focus, or the category last opened this visit. Every other line rests at the quiet tint.

**The Red Means Saved Rule.** Red appears only on saved products. Missing aisle data, empty states and notices are neutral muted panels, never red.

**The Large Zone Text Rule.** Zone-mixed text and ink numbers on a full zone disc are for large text only (the hero line, aisle numbers 24px and up). Pantry yellow gives about 3.6:1, so small text never sits on a zone colour. Small numbers on a zone use an ink disc with a 3px zone ring, or a white disc with a 2px zone border.

**The Ink Is Action Rule.** Buttons and the search box are ink. There is no blue brand slab anywhere; `--primary` and `--brand` both resolve to ink.

## Typography

**Display Font:** Atkinson Hyperlegible Next (self-hosted variable font, weights 200 to 800, Latin and Latin Extended subsets)
**Body Font:** the same family
**Chinese:** the system Traditional Chinese sans (PingFang TC, Microsoft JhengHei, Noto Sans TC, Noto Sans CJK TC); no Chinese font file is downloaded.

**Character:** a legibility-first sans set heavy and tight for headings, sturdy at small sizes, with tabular numbers everywhere so counts and aisle numbers line up.

### Hierarchy
- **Display** (800, 30px phone / 40px from sm, line-height 1.08, -0.025em): Home's two-line h1 only. Its second line takes the zone text colour.
- **Headline** (800, 26 to 36px, about 1.1 to 1.2, -0.02em to -0.025em): page h1s (store map 28px, product name 26 to 30px, category 30 to 36px).
- **Title** (800, 18px): section h2s ("Pick a line", "Mapped aisles", "Similar products") and panel headings. Location lines on the product page step up to 20px.
- **Body** (600, 15px, about 1.4): category names, card product names, list rows. The chosen line's name goes to 800. Search input text is 17px.
- **Body small** (400, 14px): captions and supporting sentences under headings and in panels.
- **Label** (600, 12px): chips, counts, meta lines ("Brand · Category"), bottom-nav labels. 12px is the smallest size for words; 11px only for numbers on the floor plan.
- **Aisle numeral** (800, 24 to 28px, tabular): the number on an aisle disc.

### Named Rules
**The Sentence Case Rule.** Every heading, button and label is sentence case. No uppercase with wide tracking, and no small label above a heading.

**The Tabular Rule.** `font-variant-numeric: tabular-nums` is set on the body, so every count, aisle and shelf number aligns.

## Layout

A single column on phones; from 1024px (lg) a 224px left sidebar sits beside the content; the whole shell caps at 1280px (screen-xl) while the header's background spans the full width. Page gutters are 16px, 24px from 400px, 32px from lg. The header is 64px and sticky; on phones a 64px bottom nav is fixed and the content pads for it.

Home is a column (max 42rem) with the search box in the top third and the category lines below. From xl (1280px) a 21rem column on the right holds a sticky card with the demo floor plan. The category lines start from an 8px ink entrance wall at the left edge; on phones the list bleeds to the screen edge so the wall touches it. A line's length is its product count against the biggest category, with a 6% minimum, capped at min(42vw, 13rem) on phones, 17rem from sm and 20rem from lg.

The store map puts the plan beside the mapped-aisle list on desktop (plan sticky, capped to the screen height), and above it on phones. The product page is one column on phones and two from lg, with the white photo well sticky beside the details. Result grids are 1, 2 and 3 columns (base, sm, xl) with 12px gaps.

Touch targets are at least 40px and aim for 44px; small pills stretch their tap area with an invisible pad. Layouts hold from 320px to 1920px with no sideways scroll.

## Elevation & Depth

Flat by default. Depth comes from the floor-to-card step (speckled floor, plain white card) and from borders, not shadows. The few shadows are soft, low and ink-tinted, and each marks a specific role.

### Shadow Vocabulary
- **Search lift** (`box-shadow: 0 8px 20px -8px rgba(22,25,29,0.3)`): Home's search box, the one resting element that lifts off the floor.
- **Hover lift** (`box-shadow: 0 6px 18px -8px rgba(22,25,29,0.25)`): product cards on hover, on devices that can hover.
- **Floating control** (`box-shadow: 0 4px 12px rgba(22,25,29,0.12)`, and `0 6px 20px rgba(22,25,29,0.12)` for the overlay notice): controls and notices that sit over the floor plan.
- **Nav edge** (`box-shadow: 0 -2px 12px rgba(22,25,29,0.06)`): the top edge of the phone bottom nav.

### Named Rules
**The Border Before Shadow Rule.** A card is separated by its 1.5px border, not a shadow. Weight goes up with intent: 1.5px floor border at rest, 1.5px ink border for the selected or actionable panel, 2.5 to 3px ink for search boxes and aisle discs.

## Shapes

Generously rounded, never sharp. The base radius is 14px; cards and panels use 16px; inner wells and list rows 12px; the product photo well 24px. Chips, nav pills, branch picker and most buttons are full pills. Floor tape is the signature shape: a bar flat at the entrance end and fully rounded at the far end, as if taped down from the wall. The 404 page draws a line that stops short; the empty Saved page a dashed outline of a line.

Aisle numbers sit in circles: 64px (product page) and 56px (store map) zone discs with a 2.5px ink ring, 36px discs in the aisle list, 19px discs on the plan itself.

## Components

### Buttons
Ink and sure, pressed with a small scale.
- **Shape:** full pill (9999px) for most; the search button and the product page's full-width "View aisle map" use 11 to 12px corners.
- **Primary:** ink fill, floor-white text, 700 weight, 40 to 48px tall, 16 to 20px side padding.
- **Outline:** white card fill, 1.5px ink border, ink text, 600 weight. Used for "Show more", "Show similar items" and the map's zoom toggle, which sits under the plan, never on it.
- **Press / focus:** `active:scale-[0.97]` (0.98 for full-width), 150ms ease-out on transform only. Focus is a 2px ink outline, 2px offset. Hover effects only under `(hover: hover)`.

### Chips
- **Quiet chip:** white fill, 1.5px floor border, 13px 600 text, 40px tall; the border turns ink on hover. Recent searches, filter pills.
- **Brand picker:** a 40px pill that opens a white popover with a search field and brand rows (name left, muted count right).
- **Filter chip with zone:** the same with an ink border and a small full-tape swatch (16 x 8px) before the label, for an active category filter.
- **Demo chip:** 1.5px ink border, transparent fill, 12px 600 text, "Demo" on phones and "Unofficial demo" from sm. On the map caption it inverts to an ink fill.

### Cards / Containers
- **Product card:** white, 16px corners, 1.5px floor border, 8px padding, with the top right corner kept clear for the heart. A 96px (112px from sm) white photo well with 12px corners, `object-contain`, never cropped. Name 15px 600, two lines max; meta line 12px muted "Brand · [swatch] Category". At the bottom either an aisle pill (ink-bordered pill, a small zone dot, "Aisle 4 · Shelf 2" in 12px 800 tabular) or a muted one-line "No aisle info yet" with a crossed-out pin. Hover: ink border and hover lift.
- **Location panel:** white, 16px corners, 1.5px ink border, 16px padding, a 64px aisle disc, "Aisle X · Shelf Y" at 20px 800, then a full-width ink "View aisle map" button.
- **No aisle panel:** floor-muted fill, no border, a crossed-out pin icon and plain words. Never red.

### Inputs / Fields
- **Home search box:** 58px tall, white, 3px ink border, 16px corners, search lift shadow, a 22px search icon, 17px input text, and an ink Search button inside on the right. Focus draws a 3px outline 2px out in a 70% zone / ink mix.
- **Search page box:** 48px tall, 2.5px ink border, 12px corners, no shadow, with a 40px round clear button. The bar it sits in takes the zone wash inside a category.

### Navigation
- **Header:** floor-coloured, sticky, 64px, bottom border. Back arrow on every page but Home; the PX Mart logo (30px, 8px corners) and "PX Mart Finder" (17px 800, hidden below 420px); the demo chip; then a branch picker pill (white, 1.5px border, short branch name on phones), theme toggle and EN / 繁中 toggle.
- **Sidebar (lg and up):** 224px, 15px items in 12px-cornered rows; the current page is an ink fill with floor text, 600; others muted, turning ink on a white hover fill. Terms and Privacy sit at the bottom in 12px.
- **Bottom nav (phones):** white, four equal items (Home, Search, Saved, Map), 22px icons over 12px labels; the current one is ink with a 3px ink bar along its top edge. The Saved heart fills when current.

### Category floor line (signature)
A row per category: a quiet-tint tape bar 14px tall whose width is the product count, then the name and a muted count. Pointing at or focusing a row lights its tape to full colour, thickens it 1.55x, bolds the name, gives the row a white hover fill and fades the page tint to that zone over 320ms. On the first Home visit the bars tape down from the wall (scaleX 0.04 to 1, 560ms `cubic-bezier(0.23,1,0.32,1)`, 22ms stagger capped at 14 rows); later visits show them at once. Category pages reuse the pattern for subcategories, with a grey line and muted name for an empty one.

### Demo floor plan (signature)
An SVG plan, 360 x 480 units, on a white card with a "Demo layout, not the real floor plan" caption. Ink walls with an entrance gap at the bottom left, three checkouts, eleven aisle blocks. An aisle with data is a 30% zone tint with a zone border and a numbered white disc; the target aisle is full zone with a 2.5px ink border; an aisle without data is hatched grey and unnamed. The route is the only chevron-marked line in the product: an ink line 9 wide under a zone line 5.5 wide, drawn with `pathLength` over 0.7s (`cubic-bezier(0.77,0,0.175,1)`), small white chevrons every 14 units that brighten one after another towards the aisle (0.72s chase), and a zone end dot with an ink ring. The camera glides over 800ms with the same curve, after 150ms, to a frame that holds the entrance, the aisle and the standing spot (zoom at most 1.4).

### Mapped aisle list
Full-width row buttons, 48px tall, 12px corners. Each has a 36px number disc: white with a 2px zone border at rest; selected, an ink disc with floor text and a 3px zone ring, and the row gains a white fill and ink border. 15px section name, 12px muted count.

## Do's and Don'ts

### Do:
- **Do** set `--zone` on the element (or an ancestor) and use the tape, tape-quiet, wash, tint and zone-text mixes; never hard-code a zone hex into a component.
- **Do** keep one line lit at a time and rest every other line at the 42% quiet tint.
- **Do** use ink for every button, the search box border and focus rings.
- **Do** put a product's place first: a big aisle disc and "Aisle X · Shelf Y", or a neutral "No aisle info" panel.
- **Do** label the floor plan "Demo layout, not the real floor plan" wherever it appears, and keep the demo chip in the header.
- **Do** keep text at WCAG AA in both themes, 12px minimum for words, sentence case everywhere.
- **Do** keep motion to the four signature moves (lines taping down, the map route and camera, the photo hand-off at 380ms `cubic-bezier(0.23,1,0.32,1)`, the 320ms zone colour fade), plus 150ms press scales and list fades staggered at most 8 items, and turn movement off under `prefers-reduced-motion`.

### Don't:
- **Don't** put small text on a zone colour; use an ink disc with a zone ring.
- **Don't** use red for anything but saved products.
- **Don't** draw a chevron-marked line anywhere but the route to an aisle.
- **Don't** guess an aisle or draw a product on the plan without real aisle data for that branch.
- **Don't** bring back blue retailer slabs, an icon-tile category grid, or anything that makes the site look like an official PX Mart page.
- **Don't** load fonts from another site; the font is self-hosted and the CSP allows `font-src 'self'` only.
- **Don't** fade text with opacity; ink muted is the lightest text colour.
