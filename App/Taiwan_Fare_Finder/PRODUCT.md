# Product

<!-- impeccable:product-schema 1 -->

> Written by Claude on 2026-12-24 from the code, `CLAUDE.md` and the store listings. Lines marked (inferred) haven't been confirmed by Felix.

## Platform

adaptive

## Users

People travelling around Taiwan who want to know what a trip costs before they buy the ticket: residents, students, visitors and Indonesian speakers (inferred from the three languages). They're often on a phone, standing in a station or on a street, in daylight or at night, and in a hurry (inferred).

## Product Purpose

Pick two places and see the fare and travel time, for one kind of transport (Search) or several next to each other (Compare). A result is only useful if people know how far to trust it, so every price says where it came from.

## Positioning

One route, priced across HSR, TRA, metro, bus and YouBike, with official prices and estimates never mixed up.

## Operating Context

- 491 places: every HSR, TRA and metro station.
- HSR and TRA fares are live through TDX, metro fares are official and ship with the app, bus and YouBike are the app's own estimates.
- Works with no connection for saved searches and, in API mode, all metro fares.

## Capabilities and Constraints

- Android, iOS and web. Phone first; tablets and desktops get a side rail and two columns.
- English (default), Traditional Chinese and Indonesian. Indonesian labels are the longest.
- Never call an estimate a real fare. Never guess a price TDX doesn't list.
- The TDX logo and the line 資料介接「交通部TDX平臺」 stay in Settings, under About.
- No accounts, ads or tracking. It doesn't sell tickets.

## Brand Commitments

- Name: Taiwan Fare Finder.
- Voice: plain and friendly, like a local who knows the trains (see "Writing style" in `CLAUDE.md`).

## Accessibility & Inclusion

WCAG AA contrast in light and dark, 48 dp touch targets, screen-reader labels, keyboard focus, reduced motion, and layouts that hold at 200% text. No text is ever cut off with "…".
