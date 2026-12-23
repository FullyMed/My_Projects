# Taiwan Fare Finder

A Flutter app that shows what a trip across Taiwan costs before you go. You pick an origin, a destination and a way to travel (HSR, TRA, MRT, bus or YouBike), and it shows the fare for adults, children and seniors with the travel time. HSR and TRA fares come live from Taiwan's TDX open-data platform, and official metro fares ship with the app. Bus and YouBike are estimates.

---

## What it does

- Search one mode between 491 places in 17 cities and counties, or compare several modes side by side on the Compare page. Search and Compare keep their own results, so running one never wipes the other.
- Show the fares TDX publishes. Child and senior are the real concession fares. Student and early-bird discounts depend on the train, so a note says so instead of a guess. A TRA result shows the express price and what a local train costs.
- Say when a trip has no single price. Some metro trips use two companies that each charge their own fare.
- Save routes you take often, and keep a history of recent searches. Re-running a saved route opens it on Search (one mode) or Compare (several modes) with the form filled in.
- Work offline. The app caches your last 100 searches in `shared_preferences`, and offline mode shows those. Metro fares work offline for any route, because they ship with the app.
- Speak English, Traditional Chinese and Indonesian, including the city names in saved routes.
- Fit phones, tablets and desktops: a bottom bar on narrow screens, a side rail on wide ones, and two-column pages from 840 dp.
- Show shimmer placeholders shaped like the real content while results load, and a themed 404 page for unknown routes.
- Work for everyone: every text passes WCAG AA contrast in light and dark mode, tap targets are at least 48 dp, layouts hold up at 200% system text (text wraps or shrinks to fit rather than get cut off), keyboard users on web and desktop get a visible focus ring, screen readers hear what each control is and whether it's selected, and the OS "reduce motion" setting turns off movement.
- Include a Terms of Use and a Privacy Policy, both translated, that say what the app stores and what it sends in API mode.

---

## Stations

All 12 HSR stations, 240 TRA stations and 288 metro and light rail stations (Taipei, New Taipei, Taoyuan Airport, Taichung and Kaohsiung metros, plus the Danhai, Ankeng and Kaohsiung light rails). Stations that share a building or a name count as one place, so the picker has 491 entries, grouped by city. You can search by English or Chinese name.

Left out: the Maokong Gondola, because TDX lists NT$180 for every trip on it, and five TRA stops that aren't open to daily passengers or have no price.

The list is a snapshot from TDX, taken on 2026-12-17. To update it:

```bash
python scripts/update_stations.py fetch   # needs TDX_CLIENT_ID and TDX_CLIENT_SECRET, takes about 5 minutes
python scripts/update_stations.py check   # lists new, renamed and closed stations, and changed metro fares
python scripts/update_stations.py build   # rewrites the app's files and the proxy's station list
```

Then run the tests, and redeploy the proxy if its station list changed.

---

## Where the fares come from

| Mode | Source |
|---|---|
| HSR (高鐵) | TDX, live |
| TRA (台鐵) | TDX, live |
| MRT and light rail | TDX, shipped with the app and dated |
| Bus | Mock estimate |
| YouBike | Mock estimate |

The app fetches HSR and TRA fares from Taiwan's [TDX platform](https://tdx.transportdata.tw/). Metro fares are in `assets/stations/metro.json`, so they also work offline. Bus and YouBike use a seeded mock, so the same route always gets the same numbers. A new install starts in API mode if the build has a proxy URL or (except on web) TDX credentials. You can switch to Mock mode in Settings, where every price is made up. If one mode's live request fails, the others still show, and the app uses the fare it saved earlier for that mode if it has one. Saved estimates keep their "Mock data" badge.

TDX allows only about 5 calls a minute per key, so the app doesn't ask for single routes. It downloads one table for all HSR fares and one per TRA starting station (about 16 KB compressed), keeps them for 12 hours and looks your route up on the device. The free TDX plan also has a monthly limit, so the proxy keeps fare tables for a week.

When a place has no station for a mode, the app marks that mode as not served on this route and still shows the others. Keelung has no HSR station, for example. YouBike counts as not served past 30 km. New Taipei uses Banqiao station, so a trip between New Taipei and Banqiao isn't served by HSR or TRA.

---

## Getting started

You need Flutter and Dart `^3.6.0`. Live HSR and TRA fares also need a free TDX account.

```bash
flutter pub get
flutter run
```

### TDX access

Nothing secret lives in the source code. The app reads its settings from `--dart-define` at build time, which you keep in a gitignored `tdx.env.json` at the project root:

```json
{
  "TFF_PROXY_BASE_URL": "https://<your-worker>.workers.dev/api/basic/v2"
}
```

```bash
flutter run --dart-define-from-file=tdx.env.json
```

Use the proxy for anything you ship. Deploy the Cloudflare Worker in [`proxy/`](proxy/README.md), which keeps the TDX secret on the server, and set only `TFF_PROXY_BASE_URL` as above. A secret baked into the app is a plain string anyone can pull out of the binary (R8 and Dart obfuscation don't hide string constants), and web builds refuse to call TDX directly.

For local development without the proxy, put the raw credentials in the same file instead:

```json
{
  "TDX_CLIENT_ID": "your-client-id",
  "TDX_CLIENT_SECRET": "your-client-secret"
}
```

With neither a proxy URL nor credentials, a new install starts in Mock mode, where every mode uses mock data. [`SECURITY.md`](SECURITY.md) covers the threat model.

---

## Store listings

[`store_listing/app_store.md`](store_listing/app_store.md) and [`store_listing/play_store.md`](store_listing/play_store.md) hold the App Store Connect and Play Console copy for each language: name, subtitle, descriptions, keywords and release notes. Update them whenever features, cities or languages change, so the store page matches the app.

---

## Project structure

```
lib/
├── config/          # build-time settings and the generated station list (places.g.dart)
├── controllers/     # ChangeNotifier controllers (Fare, CompareFare, Favorites, History, Settings, Session)
├── l10n/            # ARB string files (en, zh_Hant, id; zh is a Traditional-character fallback)
├── localization/    # TffLocalizations, which loads the ARB files at runtime
├── models/          # data classes (Location, FareResult, RouteQuery, …)
├── nav.dart         # go_router routes
├── pages/           # Search, Compare, Saved, Settings, Terms, Privacy, Shell, 404
├── services/        # FareService, TdxFareService, MetroFareService, station tables, storage, …
├── theme.dart       # Material 3 theme, spacing and radius tokens
├── ui/              # shared widgets (TffCard, TffButton, TffSkeleton, …)
└── utils/           # IdGenerator, travel_duration (the speed and boarding-time estimate)

test/
├── fixtures/        # real TDX responses (THSR and TRA fares, a timetable sample)
├── localization/    # the four ARB files match each other and have getters
├── services/        # TDX parsing, metro fares, FareService (mock, API, cache, offline, LRU), favorites and history, station search
├── controllers/     # stale-response guard, Search and Compare staying separate
└── widgets/         # full-app flows, the station picker, overflow and cut-off text checks (phone, sideways, desktop, 200% text), keyboard focus
```

---

## Tech stack

| Concern | Library |
|---|---|
| UI | Flutter (Material 3), 3.50.1 (Android build: Gradle 9.5, Android Gradle Plugin 9.3.1, Kotlin 2.4.20, JDK 17 or 21) |
| Font | Radio Canada, four static weights bundled in `assets/fonts/` (SIL OFL), cut from the variable font by `scripts/gen_fonts.py` |
| State | `provider` |
| Navigation | `go_router` |
| Local storage | `shared_preferences` |
| HTTP | `http` |
| Localization | `flutter_localizations` plus the custom `TffLocalizations` |

---

## Adding a string

`TffLocalizations` loads the ARB files in `lib/l10n/` at runtime. To add a string:

1. Add the key and its text to all four ARB files: `app_en.arb`, `app_zh.arb`, `app_zh_Hant.arb` and `app_id.arb`.
2. Add a getter for it in `lib/localization/tff_localizations.dart`.

Leave the generated `AppLocalizations` class alone. The app doesn't use it.

The app's copy follows a plain, friendly style: short sentences, written to "you", no hype, and honest about which fares are estimates. "Writing style" in [`CLAUDE.md`](CLAUDE.md) lists the rules, and [`DESIGN.md`](DESIGN.md) describes the look: colors, type, the parts and the motion.

---

## Commands

```bash
flutter pub get       # install dependencies
flutter run           # run on a connected device or emulator
flutter analyze       # lint
flutter test          # unit and widget tests (115, no network needed)
python scripts/update_stations.py check   # compare the app's stations with a new TDX snapshot
python scripts/gen_fonts.py      # regenerate the static font weights (needs fontTools)
flutter gen-l10n      # regenerate the ARB stubs (rarely needed)
dart run flutter_launcher_icons  # regenerate Android, iOS and web icons from assets/icons/app_icon.png
cd proxy && npm test             # tests for the Cloudflare Worker (no network needed)

# Release builds: pass the proxy settings and obfuscate the Dart code
flutter build apk --release \
  --dart-define-from-file=tdx.env.json \
  --obfuscate --split-debug-info=build/symbols
flutter build ios --release \
  --dart-define-from-file=tdx.env.json \
  --obfuscate --split-debug-info=build/symbols
```

GitHub Actions runs analyze and both test suites on every push that touches this project (`.github/workflows/taiwan-fare-finder.yml` at the repo root). It needs no secrets and never deploys.

Run `dart format` on new files only. Most existing files predate the formatter, and formatting the whole project rewraps about 50 of them.

The main `android/app/src/main/AndroidManifest.xml` must keep the `INTERNET` permission. Flutter's template only adds it to the debug and profile manifests, and without it a release build can't reach the proxy at all.

A Play Store build also needs `android/key.properties` (gitignored) with `storePassword`, `keyPassword`, `keyAlias` and `storeFile` pointing at your upload keystore. The current file still holds `CHANGE_ME` placeholders, and the build falls back to debug signing until you fill them in. Keep `build/symbols/` so you can read obfuscated crash reports.

---

## Open items

- [ ] Register the iOS App ID. The bundle ID is `com.felix.taiwanfarefinder`, the same as Android. Create the matching App ID and provisioning profile in the Apple Developer account before the App Store Connect record. Nobody has built the app in Xcode yet.
- [ ] Host the Privacy Policy and a support page at public URLs. Both stores want a URL, and an in-app screen doesn't count. The text is ready in `lib/pages/privacy_page.dart` and the `privacy*` ARB keys. The store listing files list every field that's still empty.
- [ ] Confirm category, age rating and price for both stores. The store listing files suggest Travel, Everyone/4+ and Free, and Felix still needs to say yes.
- [ ] Set up Android release signing. Create the upload keystore and fill in `android/key.properties`.
- [x] Run the app on an Android emulator. Done 2026-10-24 on a Pixel 6 (Android 14) with a release build. It caught a missing `INTERNET` permission that broke every live search in release builds, plus fixes for TalkBack, the place picker, 200% text and some Indonesian wording. See "Open items" in [`CLAUDE.md`](CLAUDE.md). It ran again on 2026-12-23 after the Flutter and Gradle upgrade.
- [x] Redesign the app as a station sign (2026-12-24): blue sign field, white boards, a solid line for official prices and a dashed one for estimates, a new typeface and a new icon. See [`DESIGN.md`](DESIGN.md).
- [ ] Try it on a real Android phone and on iOS.
- [x] Stop tracking three generated files (2026-12-24). `.gitignore` covers them.
- [x] Redeploy the proxy (done 2026-12-24). It now stops waiting for a stalled TDX early enough to send its backup copy. See [`proxy/README.md`](proxy/README.md).
- [x] Check the stations and fares after TDX's light rail update. On 2026-12-24 every station, metro fare and TRA train time was compared with TDX, through its guest mode (no key, browser only, 20 calls a day), and nothing had changed since 2026-12-17, so the app's data wasn't rebuilt. The one gap: the Ankeng fares weren't compared price by price. Their source date and number of station pairs are the same as before.
- [ ] Rotate the old TDX client secret and update the Worker secret (see [`SECURITY.md`](SECURITY.md)).
- [x] Remove dead code (2026-10-24): the unused `TffFareTable` widget, the `api_not_ready` error nothing could trigger, seven strings no screen showed, and the stale `architecture.md`, `design_system.md` and `ui_components_notes.md`. `CLAUDE.md` and this README are the references.

The full list, ordered and split into what Claude can do and what only Felix can do, is under "Open items" in [`CLAUDE.md`](CLAUDE.md).

The Terms and Privacy contact sections use `maxfelix05@gmail.com`, Felix's own address, which he approved as a stand-in until a dedicated support address exists.
