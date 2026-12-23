---
name: Prambanan Batik
description: A quiet cloth museum. Plain cotton, one line of hot wax, then dye.
colors:
  cotton: "#efece4"
  cotton-deep: "#e2ded2"
  ink: "#141414"
  ink-soft: "#4f4b44"
  wax: "#d9a441"
  glow: "#ffd27a"
  star: "#8a5212"
  parang-indigo: "#1d3263"
  parang-deep: "#0e1a33"
  kawung-soga: "#6b3b1b"
  kawung-deep: "#2b170b"
  truntum-red: "#7d2419"
  truntum-deep: "#2f0e09"
  mega-mendung-blue: "#1f5592"
  mega-mendung-deep: "#0b2240"
  admin-surface: "#faf9f5"
  admin-border: "#d6d1c4"
  danger: "#a8321f"
typography:
  display:
    fontFamily: "Bricolage Grotesque, Segoe UI, Roboto, Helvetica Neue, Arial, sans-serif"
    fontSize: "clamp(3rem, 1.1rem + 7.2vw, 6rem)"
    fontWeight: 700
    lineHeight: 0.94
    letterSpacing: "-0.04em"
  headline:
    fontFamily: "Bricolage Grotesque, Segoe UI, Roboto, Helvetica Neue, Arial, sans-serif"
    fontSize: "clamp(2.25rem, 1.2rem + 4vw, 4.25rem)"
    fontWeight: 700
    lineHeight: 1.02
    letterSpacing: "-0.035em"
  lede:
    fontFamily: "Bricolage Grotesque, Segoe UI, Roboto, Helvetica Neue, Arial, sans-serif"
    fontSize: "clamp(1.125rem, 1rem + 0.45vw, 1.375rem)"
    fontWeight: 400
    lineHeight: 1.45
  body:
    fontFamily: "Bricolage Grotesque, Segoe UI, Roboto, Helvetica Neue, Arial, sans-serif"
    fontSize: "1.0625rem"
    fontWeight: 400
    lineHeight: 1.6
  label:
    fontFamily: "Bricolage Grotesque, Segoe UI, Roboto, Helvetica Neue, Arial, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 600
    lineHeight: 1.3
rounded:
  none: "0px"
  admin-field: "2px"
spacing:
  gutter: "clamp(1.25rem, 4vw, 3rem)"
  wide: "1320px"
components:
  button-primary:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.cotton}"
    rounded: "{rounded.none}"
    padding: "0.75rem 1.5rem"
    height: "48px"
  button-primary-hover:
    backgroundColor: "{colors.parang-indigo}"
    textColor: "{colors.cotton}"
  button-primary-on-dark:
    backgroundColor: "{colors.cotton}"
    textColor: "{colors.ink}"
    rounded: "{rounded.none}"
  button-primary-on-dark-hover:
    backgroundColor: "{colors.glow}"
    textColor: "{colors.ink}"
  button-secondary:
    backgroundColor: "transparent"
    textColor: "{colors.ink}"
    rounded: "{rounded.none}"
    padding: "0.75rem 1.5rem"
  story-label:
    backgroundColor: "{colors.cotton}"
    textColor: "{colors.ink}"
    rounded: "{rounded.none}"
    padding: "clamp(1.5rem, 3vw, 2.25rem)"
    width: "min(100%, 30rem)"
  motif-chip:
    backgroundColor: "transparent"
    textColor: "{colors.ink}"
    rounded: "{rounded.none}"
    height: "48px"
  admin-button:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.cotton}"
    rounded: "{rounded.none}"
    height: "40px"
  admin-input:
    backgroundColor: "#ffffff"
    textColor: "{colors.ink}"
    rounded: "{rounded.admin-field}"
    padding: "0.6rem 0.8rem"
---

# Design System: Prambanan Batik

## Overview

**Creative North Star: "The Canting Table"**

Batik gets its pattern by keeping dye out: hot wax goes on with a canting, the cloth goes into the dye, and the waxed lines stay the colour of the cotton. The site is built on that one fact. The home page is a single large cloth, drawn in WebGL, that a canting waxes row by row as you scroll; then the dye rises from the bottom, the wax lifts off, and the finished batik pulls back so you can pick a motif. Every other page borrows a piece of the same cloth: the collection head, the 404 page, the product's motif note and the social card all show the motif in cotton lines on its own dye.

The mood is a quiet cloth museum at night: plain unbleached cotton, amber wax, deep dye, ink type, a lot of space, nothing that glitters. Colour fills whole surfaces rather than sitting in thin lines. There is one typeface, set very large and tight for display and calm for reading. The admin panel is the same material, turned down: cotton page, ink text, an indigo sidebar, wax only for the current page.

Motif shapes come from one place (`motifs.php`), and each motif carries a cited source for its name and meaning. Sacred images (temple reliefs, deities, garuda wings, meru, naga) are never used as decoration.

**Key Characteristics:**
- One cloth, one story: plain cotton, wax, dye, finished batik.
- Each motif brings its own dye, and the page colour follows the motif on show.
- One self-hosted typeface, Bricolage Grotesque, from 6rem display down to 0.875rem labels.
- Square corners everywhere; borders and filled blocks instead of shadows.
- Motion only where it explains the process; still pictures stand in for it.

## Colors

Unbleached cotton and ink, amber wax, and four dyes, each tied to a motif.

### Primary
- **Unbleached Cotton** (cotton): the page and the cloth. Flat cloth in the shader renders exactly this colour, so text that sits on the cloth keeps its contrast.
- **Lamp Ink** (ink): all text on cotton, primary buttons, focus rings on light grounds.

### Secondary
- **Hot Wax** (wax): the line the canting draws, the progress bar, text selection, the current page in the admin sidebar. Never used for text on cotton.
- **Tip Glow** (glow): the fresh wax at the canting tip, focus rings and hover fills on dark grounds.

### Tertiary (the dyes)
- **Parang Indigo** (parang-indigo) with **Night Indigo** (parang-deep): the default dye; the collection head, the 404 page and the picker sit on the deep shade.
- **Kawung Soga** (kawung-soga / kawung-deep), **Truntum Mengkudu Red** (truntum-red / truntum-deep), **Mega Mendung Cirebon Blue** (mega-mendung-blue / mega-mendung-deep): set on `html[data-motif]` by the motif picker and by product pages whose name names a motif. CSS reads them as `--dye` and `--deep`.

### Neutral
- **Ink Soft** (ink-soft): secondary text on cotton (7.4:1).
- **Cotton Deep** (cotton-deep): scrollbar track, quiet fills.
- **Star Brown** (star): filled rating stars on cotton (4.9:1).
- **Admin Sheet** (admin-surface) and **Admin Rule** (admin-border): cards, tables and their borders in the admin panel.
- **Brick** (danger): delete buttons and error borders (white text 5.9:1).

### Named Rules
**The Dye Follows the Cloth Rule.** A dark surface takes `--deep`, never a fixed indigo, so it changes when the motif changes.

**The Wax Is Not Ink Rule.** Wax and glow are for lines, fills, rings and marks. Text on cotton is ink or ink-soft; text on a dye is cotton.

## Typography

**Display Font:** Bricolage Grotesque (with Segoe UI, Roboto, Arial)
**Body Font:** Bricolage Grotesque
**Label Font:** Bricolage Grotesque

**Character:** One grotesque with optical sizing does all the work: heavy and tight at display sizes, open and plain at body size. Self-hosted (latin and latin-ext woff2), so the CSP allows `font-src 'self'` only.

### Hierarchy
- **Display** (700, clamp 3rem to 6rem, 0.94): the home headline, the collection and 404 titles. Never tighter than -0.04em, never larger than 6rem.
- **Headline** (700, clamp 2.25rem to 4.25rem, 1.02): section titles, legal page titles, the reviews heading.
- **Lede** (400, clamp 1.125rem to 1.375rem, 1.45): the line under a display title, ink-soft on cotton.
- **Body** (400, 1.0625rem, 1.6): reading text, 65 to 75 characters a line (`max-width: 70ch` on legal and review text).
- **Label** (600, 0.875rem): form labels, category tags, captions. Sentence case, never uppercase, never above a heading.

### Named Rules
**The No Eyebrow Rule.** Nothing small sits above a heading: no kickers, no section numbers. Context goes after the heading or in the lede.

## Layout

Content sits in a `1320px` container with a fluid gutter (clamp 1.25rem to 3rem). The home page is one sticky stage (100svh) with the story copy scrolling over it; each stage of the copy sits on a solid cotton label like a museum wall card. At 900px and up the finished cloth pulls back to the right and the picker sits on the left; below 900px the cloth lifts to the top and the picker starts at 40svh. Below 600px the picker runs edge to edge and the product grid is one column. The collection uses a 4:5 card grid; the product page keeps the photo sticky beside the details from 900px. Every page is checked from 320px to 1920px with no sideways scroll.

## Elevation & Depth

Flat. There are no drop shadows on the public site or in the admin panel, with one exception: the magnifier lens, which floats over a photo and needs a soft edge to read as a lens. Depth comes from the cloth itself (folds lit from the upper left, a faint cotton slub, a darker hem at the edges) and from tonal blocks: cotton labels on the cloth, deep dye panels on cotton.

### Named Rules
**The Flat Sheet Rule.** If something needs to stand out, give it a solid ground or a 1.5px ink border, not a shadow.

## Shapes

Square corners throughout (0px), including buttons, chips, cards, labels and photos. The admin panel's text fields alone round to 2px. Round shapes are reserved for things that are round: the spinner, the reviewer avatar, the canting's wax bowl.

## Components

### Buttons
- **Shape:** square (0px), at least 48px tall (44px small).
- **Primary:** ink with cotton text; on a dye, cotton with ink text.
- **Hover / Focus:** hover fills with the current dye (glow on dark grounds), only with a fine pointer. Press scales to 0.97 in 160ms. Focus is a 2px ring 3px out, ink on cotton and glow on dye.
- **Secondary:** transparent with a currentColor border; fills ink (or cotton on dark) on hover.
- **Quiet:** underlined text link with a 44px hit area.

### Chips (motif filter)
- **Style:** a small motif swatch beside the name, 2px rule border on cotton, at least 48px tall.
- **State:** the current motif is filled ink with `aria-current="page"`.

### Cards / Containers
- **Corner Style:** square.
- **Background:** none on cotton; the photo (4:5) carries the card, with a shimmer while it loads.
- **Shadow Strategy:** none (see Elevation).
- **Internal Padding:** title and rating sit under the photo; the whole card is clickable through the title link.

### Inputs / Fields
- **Style:** 2px ink border on cotton (public), 1.5px admin-border on white (admin, 2px radius). 16px text on phones.
- **Focus:** public fields take the ink focus ring; admin fields take an ink border plus a wax ring.

### Navigation
- **Style:** two text links on the right, the logo mark (a kawung flower) on the left. The current page is underlined and carries `aria-current="page"`. On the home page the header floats over the cloth; on dyed pages it sits on the deep dye.
- **Admin:** an indigo sidebar with the current page in wax and a 3px wax edge; below 768px it becomes a sideways-scrolling bar.

### The Cloth (signature component)
Plain WebGL1 in `assets/js/cloth.js`. The canting waxes seven rows, one unbroken line; the dye rises with an uneven edge; the wax lifts; the cloth pulls back and follows the mouse through a spring. A lighter version (fewer segments, 30fps, no ripple) runs on weak devices; reduced motion, no WebGL or no JavaScript show `.story-still`, an SVG of the same cloth that steps through the same stages.

### Collection filters
Search, category and sort in one row (stacked on phones), 2px ink borders, 50px tall, with a Show button of the same height. The motif chips sit below. Choosing with the mouse sends the form; from the keyboard you press Show.

### Photo Morph and Dye Rise
Two short motions that explain where you're going. A product's photo grows from the list into its page (a view transition, where the browser has them). Choosing a motif lets the dye rise over the collection's cloth from the bottom (1.1s, once). With reduced motion both are off and the end state shows at once.

### Admin Lists
Row buttons are outlined; one ink button per page is the main action. Filters sit above the table, messages above everything. Any box that scrolls sideways is `position: relative`, so hidden labels stay inside it.

### Story Label
A cotton block (max 30rem) that holds each stage's text over the cloth, so text never sits on the pattern.

### Product Magnifier
A 200px lens at 2.5x with a mouse; tap to zoom and drag to pan on touch; a "Zoom in" toggle with arrow keys and Escape on a keyboard.

## Do's and Don'ts

### Do:
- **Do** take every motif shape from `motifs.php` and show its source next to its meaning.
- **Do** set dark surfaces with `--deep` and `--dye` so they follow the motif on show.
- **Do** keep display text at or below 6rem and at or above -0.04em tracking.
- **Do** keep hover effects inside `(hover: hover) and (pointer: fine)` and give every pressable thing `scale(0.97)` on press.
- **Do** give every moving piece a still equivalent for reduced motion and no WebGL.

### Don't:
- **Don't** put small labels or numbers above headings.
- **Don't** use rows of icon cards, gradient text, glass, or a cream page with thin gold lines.
- **Don't** use temple reliefs, deities, garuda wings, meru, naga, huk or cemukiran as decoration.
- **Don't** round corners or add drop shadows (the magnifier lens is the only one).
- **Don't** load fonts or scripts from another host; the CSP allows only the site's own.
