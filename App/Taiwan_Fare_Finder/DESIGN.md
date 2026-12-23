# Design: the station sign

> Written on 2026-12-24 from the finished code. `lib/theme.dart` holds the tokens; if this file and the code disagree, the code is right and this file needs an update.

## The idea

A Taiwanese station sign (站名牌) tells you where you are and where the line goes, in two languages, from across a platform. The app borrows that: a blue sign field, white boards, big place names in both languages, and a line from one place to the other.

The line is the one graphic idea, and it carries a fact:

- **Solid line**: an official price.
- **Dashed line**: an estimate.

It means the same thing on the route sign, on Compare's time board and in the legend. The dashed edge of the "Mock data" badge repeats it. Never use a dashed line as decoration.

## Color

| Role | Light | Dark | Used for |
|---|---|---|---|
| Field | `#1641A8` | `#17378C` | App bar, search form, route sign, icon plates |
| Deep field | `#0F3187` | `#102968` | Side rail, mode picker track, facts strip under a sign |
| Page | `#EDF0F5` | `#0C111B` | Behind the results |
| Board | `#FFFFFF` | `#161D2A` | Cards, place board, sheets |
| Primary | `#1641A8` | `#A3BDFF` | Lines, links, selected choices |
| Text | `#0F1A2E` | `#E6EBF5` | |
| Muted text | `#4A566B` | `#AEB9CC` | |
| Estimate | `#FFE7B8` / `#5C3B00` | `#4A3200` / `#FFDFA3` | The "Mock data" badge and nothing else |

- Blue is the only accent. Amber means "estimate". Red is for errors and for deleting.
- Anything on the blue field is built inside `fieldTheme(context)`, where text is white and controls are white with blue labels. A white board on the field goes back to `boardTheme(context)`.
- No shadows, gradients, blur or see-through badges.
- `test/theme_contrast_test.dart` checks every pair in use: 4.5:1 for text, 3:1 for lines and control edges.

## Type

Radio Canada, one family, width 90, four static weights (400, 500, 600, 700). It's a wayfinding-style sans with open shapes. The width is narrowed so Indonesian labels fit a phone, and `scripts/gen_fonts.py` draws in the "→" the font lacks. Chinese falls back to the system font.

Prices, times and counts use tabular figures. Headings are sentence case. No small all-caps labels.

## Shape and space

- Corners: 6 for plates and badges, 10 for boards, fields and buttons, 16 for the bottom sheet only.
- Boards have a 1 dp edge. Rows inside them are split by hairlines, not by more cards.
- Spacing: 4, 8, 16, 24, 32, 48.

## Parts

| Part | What it does |
|---|---|
| `TffRouteBoard` | Origin and destination on one white board, joined by a vertical line, with the swap button |
| `TffModePicker` | The five modes in one strip. One choice on Search, several on Compare. Falls back to icon-and-label chips when the labels don't fit |
| `TffRouteSign` | The blue sign over a result. Names stack when they don't fit side by side |
| `TffTimeBoard` | Compare's overview: price on the right, a line as long as the trip takes, dashed for estimates |
| `FareResultCard` | Mode, source badge, large adult price, then a row for each other price |
| `TffPlate` | A small blue square with an icon, for empty states and saved routes |
| `TffFieldLayout` | Phone: form on the blue field, results below. From 840 dp: a blue panel on the left |

## Motion

Three effects, all from `TffMotion`, all off with reduced motion:

1. The route line is drawn once from origin to destination (450 ms) when a result arrives.
2. The time board's lines grow one after the other.
3. The two place names change places when you swap them.

Presses take 100 ms and small state changes 160 to 220 ms. Mode choices don't move, because people change them all the time.

## Access

- 48 dp targets on phones. Desktop browsers get Flutter's tighter spacing for a mouse.
- Keyboard focus has a 2 dp ring. On a filled control it sits 3 dp inside the fill (`TffFocusRing(onFill:)`) or 3 dp outside (Material buttons), because on the edge it blends into the blue around it.
- The sign reads as one heading: "Taipei → Kaohsiung".
- Layouts hold at 320 dp and at 200% text. No text ends in "…", and no word breaks in the middle (`cut_text_test.dart`).

## Don't

- Don't call an estimate official, in words or with a solid line.
- Don't add a color for each transport mode. The icon and name already tell them apart.
- Don't use real operators' logos or liveries. The app isn't one of them.
- Don't add a second typeface, or put a card inside a card.
