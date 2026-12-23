# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

People shopping for Indonesian batik online, mostly on phones, who arrive from search, social shares or a marketplace link. Their job: see the cloth up close, find a motif or piece they like, and go to Shopee or Tokopedia to buy it. A second audience is the shop's own staff, who use the admin panel to manage products, photos, categories, reviews and admin accounts.

## Product Purpose

A catalog of batik with photos, prices in rupiah, descriptions and reviews. Checkout happens on Shopee, Tokopedia or another store; the site records each buy-button click and then sends the visitor on. Success on the public site: a visitor falls for the cloth, browses the collection and opens a product. The main action is "See the collection".

## Positioning

The site lets the cloth and its motifs lead. Motif names and meanings come from checked sources (the Yogyakarta palace, Indonesia's tourism ministry, UNESCO), and the site is honest that the current products and photos are samples.

## Operating Context

- Plain PHP 7.4+ and MySQL on Apache, no build step. Locally XAMPP (MariaDB on port 3307); production is shared hosting.
- Products, categories, photos (URLs) and reviews are entered by staff in the admin panel or by CSV import (and can be exported as CSV). Visitors can't post reviews.
- Preview mode shows sample products when the database is down or empty.

## Capabilities and Constraints

- Don't change the database schema, preview mode or prices without the owner's OK. The 2026-12-22 redesign also left login, security and the admin panel alone; the owner opened those up for improvement on 2026-12-23.
- Three.js is allowed only as a file hosted in the project and loaded only on the pages that need it.
- Must be fast on phones, with a lighter 3D version for weak devices and a still image when 3D isn't available.
- Motifs the owner sells or plans to sell (confirmed 2026-12-22): Parang, Kawung, Truntum, Mega Mendung.

## Brand Commitments

- Name: Prambanan Batik. Favicon: the header logo's four-petal kawung, wax on an ink square with a cotton centre (`assets/favicon/favicon.svg`).
- Voice: plain and friendly, short sentences, no hype words (see "Writing style" in `CLAUDE.md`). No em dashes.
- Cultural respect: check every motif name and meaning against a good source, never put a motif under the wrong name, and never use sacred images as decoration. Prambanan temple is an active Hindu worship site, so the site doesn't draw the temple, its reliefs or deities. Motifs with sacred or palace-only elements (garuda wings, meru mountain, temple, naga, the huk and cemukiran motifs) aren't used as ornament.

## Evidence on Hand

- 8 sample products and 10 sample reviews (`seed.sql`, `get_sample_batik_products()`), with free Unsplash photos. All are samples, to be replaced by the owner's real products and photos.
- No real product photos yet (owner, 2026-12-22).
- The contact email stays the placeholder `hello@prambananbatik.com` for now (owner, 2026-12-22).
- The owner asked that the site say nothing about the business itself: no maker, origin, workshop, founding year, customer counts or invented reviews.

## Product Principles

1. The cloth leads. Pattern, colour and close-up detail come before chrome.
2. Every cultural statement has a source. If it can't be sourced, it isn't said.
3. Never claim what nobody confirmed: about the business, the makers or the products.
4. Every visitor gets the full experience in some form: 3D, lighter 3D, or a still image, and always a working keyboard path.

## Accessibility & Inclusion

WCAG AA contrast on every page, full keyboard use with a skip link and visible focus, 44px touch targets, and the reduced-motion setting respected everywhere.
