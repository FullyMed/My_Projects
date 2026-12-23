# CLAUDE.md

Guidance for Claude Code (claude.ai/code) when working in this repository.

---

## Commands

```bash
flutter pub get          # install dependencies
flutter run              # run on a connected device or emulator
flutter analyze          # lint (flutter_lints)
flutter test             # unit + widget tests (test/, 115 tests, real TDX fixtures)
flutter gen-l10n         # regenerate the ARB localization stubs (rarely needed)
flutter build apk        # build Android
flutter build ios        # build iOS
dart format <file>       # format NEW files only (see Key constraints)
python scripts/update_stations.py check  # what changed at TDX (also: fetch, build)
python scripts/gen_fonts.py  # regenerate the static font weights (needs fontTools)
cd proxy && npm test     # Worker tests (Node's built-in runner, fakes only, no network)
```

CI: `.github/workflows/taiwan-fare-finder.yml` (at the repo root) runs analyze, the Flutter tests and the Worker tests on GitHub for every push that touches this project. It uses no secrets and deploys nothing. Its actions are pinned to a commit. When you upgrade Flutter, change `flutter-version` there too.

---

## Architecture

### Dependency graph

```
UI (pages, ui/) → Controllers (ChangeNotifier) → Services → LocalStorageService
                  SessionController             → UserService
                                                           → FareService (mock + TDX cache)
                                                                ├─ TdxFareService (HSR, TRA) → TdxAuthService
                                                                ├─ MetroFareService (bundled fares)
                                                                └─ StationTables (assets/stations/*.json)
                                                           → FavoritesService
                                                           → HistoryService
                                                           → SettingsService
                                                           → AnalyticsService (stub)
                                                           → LocationService (static)
```

- Services are stateless, `const`-constructible classes injected with `Provider`.
- Controllers extend `ChangeNotifier` and are exposed with `ChangeNotifierProvider` / `ChangeNotifierProxyProvider2`.
- Pages read controllers with `context.watch<T>()` / `context.read<T>()`.

### User binding pattern

Every user-scoped controller (`FareController`, `CompareFareController`, `FavoritesController`, `HistoryController`, `SettingsController`) implements `bindUser(String? userId)` and exposes a `boundUserId` getter. In `main.dart`, each one is a `ChangeNotifierProxyProvider2<SessionController, XService, XController>`. When `SessionController` emits a new user, the `update` callback checks `if (next.boundUserId != userId)` and then calls `Future.microtask(() => controller.bindUser(userId))`, so `notifyListeners` never runs mid-build. A new controller that needs per-user data must follow the same pattern, including the `boundUserId` guard against redundant re-binds.

These providers use `lazy: false`, so every controller binds at startup. A lazy provider binds only when a page first reads it. That's how a re-run started from the Saved page once reached an unbound controller whose `search()` returned without doing anything (fixed 2026-10-01). Keep `lazy: false` on any new user-bound controller.

Search and Compare have separate fare state. `SearchPage` watches `FareController` and `ComparePage` watches `CompareFareController`, an empty subclass in `fare_controller.dart` that exists so `Provider` can expose both types. Both share one `FareService` and so one on-device cache. The shell keeps both pages alive (`indexedStack`), and with a single shared controller a comparison overwrote what Search showed, and the other way round. Settings' "clear offline data" clears the cache through `FareController` and then calls `CompareFareController.clearResults()`. Settings also calls `reloadCacheStats()` when it opens, because the other controller may have written to the cache.

Each page refills its form from its controller's `lastQuery` whenever a new query id appears (`_syncFormWith`), so a re-run from Saved shows the right origin, destination and modes. The result card, favorite button and retry act on `lastQuery` (the route that was searched), not on whatever the form holds now. `FareController.search` tags each call with a sequence number and drops responses from superseded searches.

### Localization: two systems, one in use

1. `TffLocalizations` (`lib/localization/tff_localizations.dart`) is what the app uses. It loads `lib/l10n/app_<tag>.arb` at runtime through `rootBundle`, and all UI code calls `TffLocalizations.of(context).someKey`. This is the source of truth.
2. The gen-l10n stubs (`lib/l10n/app_localizations*.dart`) are generated from `l10n.yaml` but never used at runtime. Don't call `AppLocalizations.of(context)` in UI code. A build regenerates them when the ARB files change, so they show up in diffs.

To add a string, add it to all four ARB files (`app_en.arb`, `app_zh.arb`, `app_zh_Hant.arb`, `app_id.arb`) and add a getter to `TffLocalizations`. A missing locale file falls back to `app_en.arb`.

Locale tags: `en`, `zh`, `zh_Hant`, `id`. There is no Simplified Chinese. `app_zh.arb` holds the same Traditional text as `app_zh_Hant.arb` (a fallback for a bare `zh` locale), and Settings offers only English / 繁體中文 / Bahasa Indonesia. The app always uses the locale picked in Settings (default `en`), never the device locale.

Use `l10n.modeLabel(mode)` / `l10n.modesLabel(modes)` for transport-mode names, and `LocationService.routeLabel(origin, destination, l10n.locale)` to show a stored route. History and favorites store English query tokens like `"Taipei"`; never display those raw.

### Writing style

All user-facing text (the ARB strings in every language, the store listings, the web metadata, `pubspec.yaml`'s description) and the human docs (`README.md`, `SECURITY.md`, `proxy/README.md`) went through the Humanizer and Stop Slop skills on 2026-10-15. Keep new copy in the same voice:

- Plain and friendly, like a local who knows the trains. Talk to "you", keep sentences short, and say what happens in concrete terms ("Search it once while you're online and it'll be here offline too").
- Be honest about the data. Bus and YouBike prices are estimates, and so is everything in Mock mode. Never call them real fares. Metro fares are official but dated, so say "official", never "live". Don't guess a price TDX doesn't list (student, early-bird): leave it out and say why. Also never say the app works "fully offline": offline mode shows the last 100 searches, plus metro fares in API mode.
- No em dashes (use commas, periods or parentheses), no curly quotes or apostrophes, no hype words ("seamless", "vibrant", "ultimate", "in seconds"), no "-ly" filler adverbs, and no "not X, it's Y" contrasts.
- Sentence-case headings and section titles. Keep proper names capitalized: "Terms of Use", "Privacy Policy", "HSR", "YouBike".
- One name per thing. A bookmarked route is a "saved route" (`favorites` in code, 收藏路線 in Chinese, "rute tersimpan" in Indonesian). The offline cache counts are "saved searches" and "saved fares". Buttons use verbs ("Compare fares", not "Fare comparison").
- UI verbs: "Pick" or "Choose" for selections, "Tap" for buttons.
- Chinese uses 你 in UI strings and 您 in the legal pages. Indonesian uses "Anda" throughout.
- Indonesian: the Live badge is "Terkini", because "Langsung" already means a direct train (no transfer) on the same card. The Saved tab is "Tersimpan" (a noun, not the verb "Simpan").
- The legal pages keep standard legal wording where it matters ("as is", "fitness for a particular purpose"). When you change their text, bump `termsLastUpdated` / `privacyLastUpdated` in all four ARB files.

### Fare data flow

`SearchPage` → `FareController.search(origin, destination, modes, offline, dataMode)` → `FareService.search(...)`. `ComparePage` does the same through `CompareFareController`.

- Offline on: shows saved fares only. In API mode it adds the metro fares that ship with the app, whatever else was picked, and Compare says which modes aren't saved ("Not saved for offline use: HSR"). It writes nothing to the cache. An empty result surfaces the `'offline_no_cache'` error key.
- Default: a new install starts in API mode when the build has a proxy URL (or, outside web, TDX credentials), and in Mock mode otherwise (`AppConfig.hasLiveFares` → `SettingsService.defaultDataMode`, since 2026-12-17). A saved choice is never changed, so an older install stays in Mock until someone switches it. `flutter test` runs without defines, so tests that pump the app start in Mock.
- `DataMode.mock`: `_searchMock` seeds a deterministic FNV-1a hash with `(queryKey | mode)`, so the same route always gets the same fares and duration.
- `DataMode.api`: `_searchApi` sends HSR and TRA to `TdxFareService`, MRT to `MetroFareService`, and uses the mock for bus and YouBike. A mode that can't make the trip (Keelung has no HSR; New Taipei and Banqiao share one station) throws `RouteNotServedException` (`lib/services/route_exceptions.dart`). `_searchApi` catches it per mode, skips that mode and returns it in `FareSearchResponse.unservedModes` → `FareController.unservedModes`. The UI shows "Not served on this route: HSR" above the other results on Compare, or a "No service on this route" empty state on Search. A metro trip that needs two companies' tickets throws `SplitFareException` and lands in `splitFareModes`, which the UI explains instead of adding two prices together. All modes are fetched at the same time, and one that fails doesn't stop the others (since 2026-12-23; before, one failed download threw away every fare). A failed mode shows its own saved fare with the "Saved" badge and the `'showing_cached_results'` snack key. With nothing saved it lands in `failedModes`, and Compare says "Couldn't get a fare right now: HSR". The search fails with `'search_failed'` only when there is nothing at all to show. It never falls back to mock, and a saved mock fare never stands in for a real one.
- Estimates: up to 30 km (`cityBusMaxKm`) a bus is priced as a city bus. Past that it's a coach: about NT$1.75 a km at 70 km/h. YouBike costs NT$10 per started half hour for 4 hours, then NT$20, then NT$40, with one price for everyone. In API mode a YouBike trip over 30 km is "not served".
- Cache: up to 100 queries, evicted least-recently-used by `updatedAt`, kept per `userId` (`_writeForUser` leaves other users' rows alone). `replaceCache` drops every older row of the same query first, so a mock HSR fare can't come back offline after API mode said "not served". The card's "Last updated" shows `fetchedAt` (`createdAt`), never `updatedAt`, which moves each time a saved result is opened.
- `FareSource`: `mock` (deterministic fake, "Mock data" badge), `live` (from TDX, blue "Live" badge), `official` (metro fares shipped with the app, blue "Official price" badge, date without a time), `cache` (from local storage, grey "Saved" badge). `replaceCache` stores everything as `cache`; `FareResult.isMock` still knows a saved estimate by its `mock_` ID, and the card then shows "Mock data" next to "Saved".
- `FareBreakdown`'s student, child and senior are nullable, and the card skips a missing one. `FareResult.notes` (`FareNote`) holds the lines under the prices, as keys the card translates.

Error and snack keys (`'offline_no_cache'`, `'search_failed'`, `'showing_cached_results'`) are raw strings the UI looks up through `TffLocalizations`.

### TDX API integration

`AppConfig.tdxProxyBaseUrl` (`lib/config/app_config.dart`, from `--dart-define=TFF_PROXY_BASE_URL`) picks one of two ways in:

- Proxy mode (set): `TdxFareService` prefixes every request with the proxy URL and sends no `Authorization` header. The Cloudflare Worker in `proxy/` holds the secret and adds the token. This is the only supported release setup. Web builds refuse a direct call, so the secret can never land in `main.dart.js`.
- Direct mode (unset): `TdxAuthService` (`lib/services/tdx_auth_service.dart`) runs the OAuth2 `client_credentials` flow with `AppConfig.tdxClientId` / `tdxClientSecret` (from the `TDX_CLIENT_ID` / `TDX_CLIENT_SECRET` defines, usually in a gitignored `tdx.env.json`) and keeps the token in memory, refreshing it 60 s before expiry. No secret is stored in source. Without credentials, `getToken()` throws and the search falls back to cache. Local development only.

**Download whole tables, never one route.** TDX allows about 5 calls a minute on this key (measured 2026-12-17: the 6th gets a 429) and 3 points a month (1 point = 1,500 calls or 150 MB), and all users share the key. `TdxFareService._table` downloads the HSR fares, the HSR timetable, and one TRA fare table per starting station (240 rows, `$filter=OriginStationID eq '1000'`). It keeps each in memory for 12 hours (the last 10) and looks the route up in it. The Worker keeps fares for 7 days and the timetable for 1. All of TRA in one table would be 60 MB, so that isn't an option. Anything new that's fetched from TDX should follow the same pattern.

The Worker accepts only those three requests, and only TRA stations listed in `proxy/src/tra_stations.js` (generated). A new kind of request needs a change in `upstreamFor()` in `proxy/src/worker.js`, a test and a redeploy. The app reads the response's `Age` header, so "Last updated" says when the fares left TDX, not when the Worker handed over its copy.

Every request has a 15-second timeout (`requestTimeout`); `http` has none of its own, and a stalled connection used to load forever. The Worker's own waits must add up to less than that (4 s for the token plus 8 s for the table), so that its backup copy still arrives when TDX stalls. The HSR timetable only gives the travel time, so the fare waits at most 4 s for it (`timetableGrace`) and then uses the speed estimate. Station IDs must match `^[0-9A-Za-z]{2,10}$`. The app decodes TDX responses as UTF-8 from the raw bytes and checks their shape; any mismatch throws and the caller falls back to cache. Never use `resp.body`: without a charset header it decodes as Latin-1, which breaks the `成自` matching. `TdxFareService` takes an optional `http.Client` (passed through `FareService(httpClient:)`) so tests can serve fixtures, and creates its default client on first use.

What `TdxFareService` (`lib/services/tdx_fare_service.dart`) fetches:

- HSR: `THSR/ODFare`, plus `THSR/GeneralTimetable` for the shortest direct-train duration. With no direct trains it falls back to the speed estimate. Adult = `TicketType 1 / FareClass 1 / CabinClass 1`. Child and senior both use the concession fare `FareClass 9 / CabinClass 1` (half price, e.g. Taipei→Zuoying 1490 / 745).
- TRA: `TRA/ODFare`. Adult = `成自` (express) or `成復` (local), child = `孩自` / `孩復`, senior = `愛孩自` / `愛孩復`. The express price is shown when an express runs straight through, with a note that gives the local price; otherwise the local price, with a note that says why. Distance and the fastest direct train come from `assets/stations/tra.json`, built from TRA's timetable; a trip with a change uses the speed estimate.
- There is no student price. Neither railway has a fixed student ticket, so a note says discounts depend on the train. (Until 2026-12-17 the app guessed 85%.) TRA's youth fare of 12 January 2027 works the same way.
- `fetch` throws `ArgumentError` for any other mode. `_searchApi` never sends other modes to it.

`MetroFareService` (`lib/services/metro_fare_service.dart`) reads `assets/stations/metro.json`: one adult/student/child/senior price set per station pair in eight systems (TRTC, NTMC, TYMC, NTDLRT, NTALRT, TMRT, KRTC, KLRT), with minutes and km where TDX has them. `StationTables` loads both files on first use. Each grid is a string of two base-36 digits per cell, so one lookup doesn't decode a whole table. Taipei's child fare needs a note (children registered in Taipei or New Taipei only).

### Updating stations and metro fares

`lib/config/places.g.dart`, `assets/stations/*.json` and `proxy/src/tra_stations.js` are generated by `scripts/update_stations.py` from the newest `research/tdx-<date>/raw` folder. Never edit them by hand. `fetch` downloads a new snapshot (needs a TDX key in the environment, about 5 minutes; written but never run yet), `check` lists new, renamed and closed stations and changed metro fares, `build` rewrites the files. Names, joins and exceptions are the tables at the top of the script. After a build: run the tests, look at the diff of `places.g.dart`, and redeploy the Worker if its list changed.

Tests (`test/`):
- `services/tdx_fare_service_test.dart` parses real TDX responses captured through the proxy (`test/fixtures/`: fare rows from 2026-12-17, timetable rows from 2026-10-01), served by a `MockClient` with no charset header.
- `services/fare_service_test.dart` covers mock determinism, not-served, cache fallback, offline mode, LRU (100), keeping other users' rows, saved mock fares staying marked, one mode failing while the others work, and the bus and YouBike estimates.
- `services/metro_fare_service_test.dart` covers real metro prices, split fares, not-served, and that every metro station has a price to another one.
- `services/location_service_test.dart` covers 臺/台, search ranking, old tokens, and that every code and name is unique. `widgets/location_picker_test.dart` covers the picker (a city opens, search, 200% text), `widgets/api_mode_metro_test.dart` official and split metro fares at 200% text in Indonesian, and `widgets/saved_mock_badge_test.dart` the badges and time on saved cards.
- `services/settings_service_test.dart` covers which data source a new install starts with, and that a saved choice stays, also when someone taps a setting before the saved ones have loaded.
- `services/saved_routes_test.dart` covers de-duplication that ignores mode order, keeping other users' rows, the 50-entry history limit, and one damaged row not hiding the rest.
- `localization/arb_files_test.dart` checks that all four ARB files have the same keys and placeholders, that `zh` and `zh_Hant` match, and that every key has a getter.
- `controllers/fare_controller_test.dart` covers the stale-response guard and Search/Compare independence.
- `widgets/` drives the real `TffApp`: the search → compare → favorite → Saved flow, Settings open/close, a zh_Hant history re-run onto Compare, overflow checks of every page at 375 dp in Indonesian and in a 1280×640 desktop window, every page with real content at 375 dp with 200% system text in Indonesian, with no price or route name cut off (`large_text_layout_test.dart`), and keyboard Tab/Space on the Settings choices with a visible focus ring (`keyboard_focus_test.dart`).
- `widgets/cut_text_test.dart` renders every page with the real font in three languages at 100, 130 and 200% text and fails on any cut-off text and on any word that breaks in the middle (not for Chinese, which may wrap anywhere). `widgets/landscape_test.dart` checks that Search and Compare use the full height on a sideways phone, `widgets/status_bar_test.dart` the status bar icons, `widgets/compare_offline_test.dart` the offline notes on Compare, and `widgets/search_form_test.dart` the swap button with one place and the "list full" message.
- `theme_contrast_test.dart` checks every color pair in use against WCAG AA in both themes. `widgets/route_sign_test.dart` covers the station-sign parts: solid or dashed line, the drawn line, reduced motion, stacked names, the dashed-line legend, the mode picker and its focus ring.

`AppRouter.router` is a static singleton that a second `TffApp` in the same isolate can't reuse, so each widget test file pumps `TffApp` exactly once (one `testWidgets` per file, unless it pumps something smaller).

### Location model

`Location` (`lib/models/location.dart`) is the canonical origin/destination: an `id`, a `queryToken`, English and Chinese names, the city, coordinates, and `codes` such as `['TRA:0980', 'THSR:0990', 'TRTC:BL22']`. `stationId('TRA')` gives the ID in one system, and `metroStations` the metro ones. Stations that share a building or a name within 700 m are one place, so one pick works for every mode.

Tokens are what history, saved routes and the cache store. The 13 old places keep their English names (`Taipei`), so old saved routes still work. New places use a station code (`tra:7000`). Any code of a place resolves to it, so joining two places later can't orphan a saved route. Never change the token of a place that has shipped.

`Location.fromRaw(String raw)` wraps an unresolved name as a `Location`. History and favorites use it when `LocationService.findByAnyName` can't resolve a stored name any more. The result is display-only, and its `queryToken` is the raw string.

`LocationService` (`lib/services/location_service.dart`) is static-only and reads `places` from `places.g.dart`:
- `popular()`: a short curated list shown before the user has any history.
- `filter(query)`: case-insensitive search across names and aliases, best match first. 臺 counts as 台; spaces, punctuation and a trailing "station" / 站 don't matter.
- `findByAnyName(raw)`: a token, a station code or an exact name.
- `displayName(raw, locale)` / `routeLabel(origin, destination, locale)`: localized names for stored query tokens (history, favorites, result subtitles).
- `groupByCityEn(locations)`: groups locations by English city name, in `cityOrder`, for the sections in `LocationPickerSheet`.
- `roadKm(a, b)`: straight-line distance × 1.25, for bus, YouBike and mock results.

`LocationPickerSheet` builds a city's rows only when it's opened, because New Taipei has over 100. Its list sits in its own transparent `Material`: an `Ink` paints on the nearest one, and on the sheet's, scrolled rows showed behind the title and search box.

### Shared UI components (`lib/ui/`)

| Widget | Purpose |
|---|---|
| `TffPageScaffold` | Standard page: blue app bar, safe area, padding (`onClose` for pushed pages, `edgeToEdge` for Search and Compare) |
| `TffFieldLayout` | What Search and Compare share: the form on the blue field, the results on the page. Two columns from 840 dp |
| `TffRouteBoard` | White board with both `LocationField`s, the line between them and `TffSwapButton`. The names cross on a swap |
| `TffModePicker` | The five modes in one strip, single or multiple choice. Chips that wrap when the labels don't fit |
| `TffRouteSign` | Blue sign with both places in both languages, over a result. Names stack when they don't fit |
| `tff_route_line.dart` | `RouteLineKind` (`pending`, `official`, `estimate`) and the painters. Solid = official price, dashed = estimate |
| `TffTimeBoard` | Compare's overview: price and a line as long as the trip takes, plus the dashed-line legend |
| `FareResultCard` | One fare result: mode title + source badge, the adult price, then the passenger types that have a price as label-and-price rows, then notes. Search puts a `TffRouteSign` on top (`sign`) |
| `TffPlate` / `TffModeIcon` | Small blue square with an icon; the mode icons (HSR has its own drawn glyph) |
| `TffCard` | White board with a hairline edge. Its child sits on a transparent `Material`, so `InkWell` ripples inside it are visible |
| `TffButton` | `TffPrimaryButton` (presses scale to 0.97) and `TffTextButton` (48 dp minimum, label can shrink) |
| `TffOneLine` | One line of text that shrinks to fit instead of ending in "…" (buttons, page titles, Compare's sort menu) |
| `TffBadge` | Small solid label ("Live", "Mock data", "Saved"); `dashed` for estimates |
| `TffFocusRing` | Draws a 2 dp outline on an `InkWell` control while it has keyboard focus. Pass `onFill` on a filled control |
| `TffErrorCard` | Inline error with an optional retry action |
| `TffEmptyState` | Empty state: plate, title, short copy |
| `TffSkeleton` | Shimmer placeholders shaped like the result card, the time board and the saved routes |
| `TffAdaptive` | Breakpoints (phone / tablet / desktop) and navigation helpers (`useNavRail`, `isWide`, …) |
| `LocationField` / `LocationPickerSheet` | Origin/destination field, and the bottom sheet for picking a `Location` |
| `LegalSection` | Titled paragraph block for the Terms of Use and Privacy Policy pages |
| `fare_format.dart` / `text_width.dart` | `formatFare`, `formatMinutes`, `formatFacts`; `textWidth` measures a label to choose between side by side and stacked |

### Routes

Defined in `lib/nav.dart` with `go_router`:

| Path | Widget |
|---|---|
| `/search` | `SearchPage` (initial) |
| `/compare` | `ComparePage` |
| `/saved` | `SavedPage` |
| `/settings` | `SettingsPage` (pushed with fade+slide, outside the shell) |
| `/terms` | `TermsPage` (pushed with fade+slide, outside the shell) |
| `/privacy` | `PrivacyPolicyPage` (pushed with fade+slide, outside the shell) |

`/search`, `/compare` and `/saved` sit in a `StatefulShellRoute.indexedStack` that `ShellPage` renders. `AppRoutes` holds the path constants. Settings, Terms and Privacy close with `closePushedPage(context)` (in `nav.dart`), which pops when it can and otherwise goes to Search. On web you can open these pages straight from a URL with nothing to pop, and `context.pop()` threw there. `GoRouter.errorBuilder` renders `NotFoundPage` (`lib/pages/not_found_page.dart`) for unknown routes. It reuses `TffPageScaffold`, `TffEmptyState` and `TffPrimaryButton` and links back to `AppRoutes.search`; its strings (`notFoundTitle`, `notFoundBody`, `notFoundBackToSearch`) follow the normal ARB + getter pattern.

`TermsPage` (`lib/pages/terms_page.dart`) and `PrivacyPolicyPage` (`lib/pages/privacy_page.dart`) are scrollable legal pages built from `LegalSection` blocks. You reach them from Settings: the "Read more" and "Terms of Use" rows under Privacy. Their text lives only in the ARB files (`terms*` / `privacy*` keys). The Contact sections use `maxfelix05@gmail.com` as a stand-in support address; swap it for a dedicated one before a wide release. The store listing files cover the matching Privacy Policy URL requirement.

### Theme and design tokens

`lib/theme.dart` defines:
- `lightTheme` / `darkTheme` (Material 3) and the `TffSignColors` extension (the blue field, which stays dark in both themes). Every Material button gets a 2 dp focus outline (`_focusSide`).
- `fieldTheme(context)` for anything on the blue field, `boardTheme(context)` for a white board on it. Use these instead of setting colors by hand.
- `AppSpacing`: spacing scale (`xs` 4 → `xxl` 48)
- `AppRadius`: `sm` 6, `md` 10, `lg` 16 (bottom sheet only)
- `TffMotion`: duration tokens (`press` 100 ms, `fast` 160 ms, `medium` 220 ms, `draw` 450 ms for the route line), a strong ease-out curve, and `TffMotion.of(context, d)`, which returns zero when the OS asks for reduced motion

Fonts: `pubspec.yaml` declares four static weights (`RadioCanada-Regular/Medium/SemiBold/Bold.ttf`). Flutter doesn't map `FontWeight` onto a variable font's `wght` axis: with only the variable file bundled, every weight rendered as Regular (measured, 2026-10-22). `scripts/gen_fonts.py` cuts the static files from `RadioCanada-VariableFont_wdth,wght.ttf` at width 90 and draws in the "→" the font lacks. The variable file stays in `assets/fonts/` as the source but isn't bundled. `_buildTheme` sets the family on the text styles too: `ThemeData.fontFamily` alone doesn't reach the app bar, button and dialog styles, which fell back to Roboto.

### Responsive layout

`TffAdaptive` (`lib/ui/tff_adaptive.dart`) is the single source of truth for breakpoints:

| Helper | Condition | Use for |
|---|---|---|
| `isPhone` | `< 600 dp` | Compact-only styling |
| `isMedium` | `600–840 dp` | Large phone / small tablet |
| `isExpanded` | `840–1200 dp` | Tablet / small laptop |
| `isLarge` | `>= 1200 dp` | Laptop / desktop |
| `useBottomNav` | `< 840 dp` | Show `BottomNavigationBar` |
| `useNavRail` | `>= 840 dp` | Show `NavigationRail` |
| `useExtendedNavRail` | `>= 1200 dp` | Show the labelled `NavigationRail` |
| `isWide` | `>= 840 dp` | Switch to a two-column layout |

Navigation shell (`ShellPage`): below 840 dp a `BottomNavigationBar`, 840–1200 dp a compact `NavigationRail`, from 1200 dp an extended `NavigationRail` with labels.

Content pages use `TffAdaptive.isWide(context)` rather than raw `constraints.maxWidth`, so the content breakpoint stays in step with navigation. Keep the `LayoutBuilder` → `ConstrainedBox` → `crossAxisAlignment.stretch` pattern, especially in `settings_page.dart`.

`SavedPage` (`/saved`) uses tabs (Saved routes / History) below 840 dp and two side-by-side panels from 840 dp.
- It creates its `TabController` in `initState`, not with a lazy `late final` initializer. Wide layouts never build the tab bar, so a lazy one first ran inside `dispose()` and threw.
- Re-running a saved route (`_rerunSaved`) navigates first (one mode → Search, several → Compare), then searches on that page's controller and adds a history entry.
- Tapping anywhere on a tile re-runs it. Below 480 dp the "Search again" button shrinks to an icon so the route name has room.
- Removing a saved route or history entry updates the list before the storage write finishes, because a swiped `Dismissible` must leave the tree on the next build.

Narrow-width rules, learned from real overflows:
- Don't give a dropdown a fixed width next to a label. Share the row with `Expanded`/`Flexible`: Compare's sort row splits 2:3, with the dropdown capped at 220 and `isExpanded: true`.
- Put button groups that sit next to text in a `Wrap`, so they can drop to the next line.
- Indonesian labels are the longest, and the phone layout test covers them.

### Design rules

The app was redesigned on 2026-12-24 as "the station sign". [`DESIGN.md`](DESIGN.md) describes the look and the reasons; `PRODUCT.md` says who it's for. These rules, most of them from the 2026-10-22 pass, still hold:

- Color: one accent, blue. Amber (`tertiaryContainer`) is used only to flag estimates (the "Mock data" badge). Don't add more accents, and no color per transport mode.
- Line: solid = official price, dashed = estimate, everywhere (`RouteLineKind`). Never use a dashed line for anything else.
- Surfaces: a flat page, solid boards with a hairline edge, and the blue field. No shadows, gradients or blur.
- Badges use solid container colors, never a color with opacity over the card, so their contrast doesn't depend on what's underneath. Live = `primaryContainer`, Mock data = `tertiaryContainer`, Saved = `surfaceContainerHighest`.
- Contrast: every text pair passes WCAG AA (4.5:1) in both themes, and icons and control fills pass 3:1. `test/theme_contrast_test.dart` checks them. Add a pair there when you use a new one.
- Touch: interactive elements are at least 48 dp. The mode picker's cells are at least 48 dp, `TffTextButton` has `minimumSize: 48`, Settings choices have `minHeight: 48`, and the swap button is a 48 dp `IconButton`.
- Feedback: anything tappable inside a `TffCard` uses `InkWell` (never a bare `GestureDetector`). Use `Ink` instead of `Container` when the tappable thing has its own background, so the ripple paints above it.
- Keyboard: Material buttons get a 2 dp outline when focused (from the theme; 3 dp outside a filled button). Custom `InkWell` controls are wrapped in `TffFocusRing`; a filled one passes `onFill`, which puts the ring 3 dp inside the fill, because on the edge it blends into the blue around it. The ring shows only in keyboard highlight mode.
- Screen readers: Settings choices announce `selected` in a mutually exclusive group; the offline switch is merged with its label; location fields read as a button with their value ("Origin, Taipei"); fare tier rows read as one item ("Child, NT$745"); city groups announce `expanded`; picker items announce `selected`. A `Semantics(excludeSemantics: true)` drops its child's tap action, so give it its own `onTap` (as `LocationField` does). Without it the location fields weren't clickable for TalkBack (found on the emulator, 2026-10-24).
- Bottom sheets use `useRootNavigator: true`. On a tab's own navigator the sheet sat above the shell's bottom bar, and the nav tabs stayed tappable under it.
- Type: tabular figures (`FontFeature.tabularFigures()`) on every price and count so digits line up. The adult price is the largest text on a page.
- Motion: use `TffMotion` tokens with `TffMotion.of(context, …)`. Presses take 100 ms; small state changes 160–220 ms with the strong ease-out; pushed pages 260 ms in and 180 ms out. With reduced motion, pushed pages only fade (no slide), the swap icon doesn't turn, the skeleton holds still, and the button press doesn't scale, and the route and time lines are there at once. Mode cells don't move on selection, because you switch them many times a session.
- Large text: don't put fixed-ratio grids or fixed-height boxes around text. Rows that pair a label with a button or value need `Expanded`/`Flexible` on the text side; a `TffTextButton` inside a `Row` goes in `Flexible` (plus `Align` to keep it at the end). `large_text_layout_test.dart` renders every page at 200% text in Indonesian.
- No text ends in "…" anywhere (widened from prices and route names on 2026-12-23). Let it wrap, or use `TffOneLine` where only one line fits. Don't add `maxLines` with `TextOverflow.ellipsis`; the few left are on short labels that `cut_text_test.dart` checks. The adult price sits in a `FittedBox(scaleDown)` so it shrinks instead; the student/child/senior rows are a `Wrap`, so the price drops under the label; and Saved tiles move their buttons under the route above 150% text. The Saved page's tab labels sit in a `FittedBox(scaleDown)` too, since a `Tab` is one line and "Rute tersimpan" was clipped at 200%. On the emulator at 200%, NT$1,490 showed as "NT$1.4…" and a saved route as "Taipei → Ka…". The large-text test now fails if any `NT$…` or `A → B` text is cut off (an ellipsis is not an overflow error, so `takeException()` missed it).
- Words don't break in the middle either: when a label shares a row, measure it with `textWidth` and stack it if a word won't fit (see `_SortControl` in `compare_page.dart`).
- In a `Row`, don't put `Flexible` beside `Expanded` to right-align something: the unused half stays empty at the end. Use `Expanded` + `Align`, or a `Wrap` with `spaceBetween`.
- Status bar: the app bar is blue in both themes, so both set `systemOverlayStyle` to white icons themselves.
- Wide screens: Search and Compare show the form as a blue panel (340 to 460 dp) beside the results. Their bottom padding goes inside each scrolling column, not around both: outside, a sideways phone loses that strip for good. In the Saved page's two-column layout, both column headers have the same 48 dp minimum height so the lists start level.

### Utilities

`IdGenerator` (`lib/utils/id_generator.dart`) makes microsecond-timestamp + random-suffix IDs for `RouteQuery` and similar models. Never use `DateTime.now()` alone for an ID.

`estimateTravelMinutes` (`lib/utils/travel_duration.dart`) is the single source of truth for the speed + boarding-time formula. Both `FareService._durationByMode` (mock) and `TdxFareService._durationFallback` (API fallback) call it, so tune the values only there.

### App icon

`assets/icons/app_icon.png` (1024×1024) is a white sign on blue with a ring, a line and a dot (from here to there), drawn by `scripts/gen_icon.py` with plain Pillow shapes. `flutter_launcher_icons` reads it for Android, iOS and web, driven by its block in `pubspec.yaml`. Regenerate every platform's icons with:

```bash
dart run flutter_launcher_icons
```

To change the design, edit `scripts/gen_icon.py`, then run it and the command above.

---

## Key constraints

- Never break localization. Every new user-facing string needs an entry in all four ARB files and a getter in `TffLocalizations`, written in the voice described in "Writing style".
- Follow `DESIGN.md` and "Design rules": one accent, solid = official and dashed = estimate, 48 dp targets, `InkWell` + `TffFocusRing` for custom controls, `TffMotion` for every animation.
- Never hardcode fare values. All fares go through the mock in `FareService._mock`, the TDX path or the generated metro table.
- Keep the TDX credit (logo and the line 資料介接「交通部TDX平臺」) in Settings → About. TDX's terms ask for it.
- Keep the fallbacks. `DataMode.api` uses mock for bus and YouBike, a mode that fails falls back to its own saved fare, and a missing station or a failed download affects only that mode, never the whole search. All of them must keep working.
- Search and Compare state stay separate. Never make both pages watch the same fare controller again.
- HSR and TRA are live through TDX. Don't revert them to `UnimplementedError`. Adding a mode to the API path means a branch in `FareService._fetchMode` (and `_serves`) and its stations in `scripts/update_stations.py`.
- Offline must always work. The cache and the offline toggle have to function whatever the API is doing.
- Use `Location` for UI inputs. Never pass raw city-name strings from the UI to controllers; resolve them through `LocationService` and pass `location.queryToken` for cache keys and station lookups. To display a stored token, go through `LocationService.routeLabel` / `displayName` so it's localized.
- Run `flutter analyze` and `flutter test` before calling a change done. Last clean on 2026-12-24 (115 tests; 65 `deprecated_member_use` infos and nothing else).
- Flutter version: the old laptop ran Flutter 3.29.3; on 2026-12-07 the project moved to a new laptop with Flutter 3.50.1 (`C:\flutter`). That Flutter's `flutter_localizations` needs `intl ^0.20.3`, so `pubspec.yaml` now says `intl: ^0.20.2` instead of the exact `0.20.2` (still fine on 3.29.3), and `pubspec.lock` moved 13 packages. Flutter also added an `analyzer: exclude:` block (build and platform folders) to `analysis_options.yaml`. On 3.50.1, `flutter analyze` reports 41 infos and no errors or warnings: all `deprecated_member_use`, because Flutter 3.47 deprecated `package:flutter/material.dart` in favour of `package:material_ui/material_ui.dart`. Moving the imports over is a separate change; 32 tests pass.
- Android build on Flutter 3.50.1 (2026-12-07): Flutter 3.50.1 refuses Gradle below 9.3.1, so the Android build moved to Gradle 9.5.0 (`gradle-wrapper.properties`), Android Gradle Plugin 9.3.1 and Kotlin 2.4.20 (`settings.gradle`), the versions in Flutter 3.50.1's own template. Flutter's migrator added `android.builtInKotlin=false` and `android.newDsl=false` to `gradle.properties`, which keep the old DSL (`kotlinOptions`, `minifyEnabled`) and the `kotlin-android` plugin working under AGP 9; leave them until `app/build.gradle` is moved to the new DSL. Also in `gradle.properties`: the hardcoded `org.gradle.java.home` (the old laptop's JDK 17 path) is gone, and Flutter now picks the JDK through `flutter config --jdk-dir` (JDK 21 on the new laptop, because Java 25 is too new for Gradle 8 and the default there). `kotlin.incremental=false` is new too, because Kotlin's incremental cache fails with "Could not close incremental caches" when the project (D:) and the pub cache (C:) are on different drives. NDK 28.2.13676358 was installed with `sdkmanager --package_file`, because cmd splits `ndk;28.2...` on the semicolon. Debug and release APKs both build (the release one debug-signed until the upload keystore is back). The release APK is 51.7 MB instead of 24.3 MB only because AGP 9 stores native libraries uncompressed; the dex is smaller. The release APK ran on the emulator on 2026-12-23 without problems. The build warns that `package_info_plus` and `shared_preferences_android` still apply the Kotlin Gradle Plugin, which a future Flutter won't accept; upgrade those two packages before the next Flutter upgrade.
- Upload keystore: `android/key.properties` points to `C:\Users\felix\keys\taiwan-fare-finder-upload.jks` on the old laptop. It wasn't copied to the new laptop as of 2026-12-07. Until it is, and `storeFile` points to the new location, release builds are debug-signed (the build prints a warning).
- Keep `<uses-permission android:name="android.permission.INTERNET"/>` in `android/app/src/main/AndroidManifest.xml`. Flutter's template puts it only in the debug and profile manifests, so until 2026-10-24 every release build failed every live search with "Failed host lookup" (debug runs and the web build hid it).
- Don't run `dart format .` across the repo in an unrelated change. Most files predate the formatter, and it rewraps about 50 of them, which buries the real diff. Format only new files.
- `AnalyticsService` is a stub that only calls `debugPrint`. Don't add real tracking without a consent UI.
- Keep the store copy in sync. `store_listing/app_store.md` and `store_listing/play_store.md` hold the App Store Connect and Play Console copy for en, zh-Hant and id. When features, cities or languages change, update them in the same change and recheck the character limits.
- Loading states use shimmer skeletons, not spinners. Every list or card that loads async data (fare results, saved routes, history) shows a `TffSkeleton` shaped like the real content while its controller's `isLoading` is true. A small inline spinner is fine only for a short busy state on a button or row the user just tapped (like `_DangerAction` in `settings_page.dart`), never for a page or list load.

---

## Open items

Carried over between sessions. Read this before assuming the project is finished.

### Redesign: the station sign (2026-12-24, not committed yet)

At Felix's request, every screen was redesigned (Impeccable, taste-skill and Emil Kowalski skills). `DESIGN.md` has the concept and rules. What a fare is, where it comes from and how search works didn't change. New: both languages on the route sign, the time board on Compare, the sort menu only when there are two or more results, a new icon, and the `estimateLineLegend` string in all four ARB files. Terms of Use moved from About to Privacy in Settings. `TffModeChip` and the Plus Jakarta Sans files are gone (in git history).

Checks: analyze, 115 Flutter tests, 15 Worker tests, a web run at 320 to 1920 px (light and dark, three languages, loading, error, not served, empty, keyboard focus), and the release APK on the emulator with live fares, dark mode and 200% text in Indonesian.

Still to do:
- Look at it on a real phone, and at the icon on a home screen (not seen there yet).
- Take the store screenshots from this version (none exist yet).

### 2026-12-23 fix pass (committed in `697524f`, Worker deployed 2026-12-24)

A full check of the app, the Worker and the docs. These were found and fixed, each with a test:
- One failed download threw away every fare. A Compare with HSR, TRA and MRT showed nothing if only HSR failed.
- Offline Compare in API mode showed nothing unless the exact same search was saved, even for metro fares that ship with the app.
- When TDX stalled, the app gave up before the Worker sent its backup copy. Deployed 2026-12-24.
- A slow HSR timetable held back the HSR fare. Now the fare waits 4 seconds for it at most.
- Tapping a setting right after opening the app saved the defaults over the real settings.
- One damaged saved route, history entry or query hid the whole list.
- Saving a 101st route did nothing and said nothing. Now a message says the list is full.
- The swap button did nothing until both places were picked.
- Bus and YouBike estimates were wrong for long trips (Taipei to Hualien by bus NT$56 and 428 minutes).
- Text was cut off with "…" in many places at large text sizes and in Indonesian.
- The status bar icons were white on the pale page in light mode (found on the emulator).
- Compare lost a strip of its height on a sideways phone (found on the emulator).

New: the GitHub Actions workflow (see "Commands"). Its first run on GitHub passed.

Checks: analyze, 103 Flutter tests, 15 Worker tests, `npm audit` with 0 problems, `wrangler deploy --dry-run`, a clean copy without the gitignored files, a web run against the live proxy, and the release APK on the emulator (live fares, airplane mode, dark mode, 200% text, Indonesian, landscape).

Still to do:
- ~~Deploy the Worker~~. Claude deployed it on 2026-12-24 at Felix's request (version `0102802d`; the one before was `af32a3dd`, for `npx wrangler rollback`). Checked live: `/health`, HSR fares and timetable, a fresh TRA table, and a 403 for anything else.
- ~~Check the stations after TDX's light rail change~~. On 2026-12-24 every station, metro fare and TRA train time was compared with TDX, through its guest mode (no key, browser only, 20 calls a day), and nothing had changed since 2026-12-17, so the app's data wasn't rebuilt. The one gap: the Ankeng fares weren't compared price by price. Their source date and number of station pairs are the same as before.
- ~~Stop tracking the three generated files~~. Committed by Felix on 2026-12-24 (`46b15bd`).
- Idea, not done: a first start could follow the phone's language. Today it always starts in English, on purpose (see "Localization").

### All stations and official metro fares (2026-12-17, committed, Worker deployed)

Plan: `docs/plans/2026-12-17-all-stations.md`. Data, TDX limits and credit rules: `research/tdx-2026-12-17/NOTES.md`. The app now has 491 places (12 HSR, 240 TRA, 288 metro stations), official metro fares, express and local TRA prices, real TRA times, no guessed student price, the TDX credit, and updated Terms, Privacy Policy and store text. Checks: analyze, 76 Flutter tests, 13 Worker tests, `wrangler deploy --dry-run`, and a web run with live fares (Taipei to Hualien TRA NT$583, Banqiao to HSR Chiayi NT$1,050, Taipei City Hall to Tamsui MRT NT$55) in light and dark, English and Chinese.

Still to do:
- ~~Redeploy the Worker~~. Claude deployed it on 2026-12-17 at Felix's request (version `af32a3dd`; the one before was `ae14ef38`, for `npx wrangler rollback`). Checked live: `/health` shows `"rateLimit": true`, HSR fares and timetable and a fresh TRA table come through, a repeat comes from the cache, and other requests get 403. App builds made before this change get no live TRA fares from it; none are published.
- ~~After 2026-12-18, check the new Danhai and Ankeng light rail data~~. Done 2026-12-24, nothing changed (see above).
- ~~A fresh install starts in Mock~~. It starts in API mode now (see "Fare data flow"). Checked in a web build with empty storage against the new Worker: Taipei to Hualien TRA NT$583, "Live".
- ~~Bus estimates are poor for long trips~~. Fixed 2026-12-23: past 30 km they use coach price and speed.
- Left out on purpose: the Maokong Gondola (TDX lists NT$180 for every trip), TRA 5998 南方小站, and four TRA stops with no price.

### 2026-12-17 fix pass (committed and pushed, `a535356`)

A full check of the app found these, all fixed with tests first:
- Live fares broke for everyone after about 5 new routes a minute (the TDX limit). See "Download whole tables" under "TDX API integration".
- New Taipei to Banqiao failed the whole search in API mode, because both use one station. It's now "not served".
- A stalled connection left the search loading forever; requests now time out after 15 seconds.
- Saved estimates showed only "Saved", so a made-up fare looked real. Saved cards also showed the time they were last opened as "Last updated".
- An old mock HSR fare could come back offline for a route without HSR.
- Saving a search deleted other users' saved fares (hidden so far, since the app has one local user).
- Typing 臺北, 臺中 or 臺南 found nothing.
- Changing the form during a search could save the wrong route to history.
- The Worker keeps a backup of each table and serves it (header `X-TFF-Stale: 1`) when TDX fails or the shared cap is hit, drops a token TDX refuses, and caps TDX calls at 5 a minute instead of 120. Deployed the same day (see above).
- The Privacy Policy said the route never leaves the device (changed the same day: the relay sees the starting TRA station), and "no service" and "search failed" have clearer text in all languages.

### Next chat: start here (updated 2026-10-24)

The fix pass (`7b9e6f6`), the writing pass (`8b7f424`) and the design pass (`a385eb7`) are all committed by Felix. The 2026-10-24 emulator fixes, proxy rate limits and cleanup are committed too (`f25d85e`), and the new-laptop toolchain changes are in `12df697`.

New-laptop check (2026-12-11): the working tree is clean; `flutter analyze` shows the expected 41 `deprecated_member_use` infos and nothing else; 32 Flutter tests and 6 proxy tests pass; live HSR and TRA fares come back through the proxy (Taipei → Zuoying, HTTP 200). Still not done on this laptop:
- ~~The rate limits aren't deployed~~. Felix logged Wrangler in on this laptop and deployed them on 2026-12-11 (version `ae14ef38`). The live `/health` returns `{"ok":true,"rateLimit":true}`, and HSR and TRA fares still come back through the proxy, including uncached routes, so the TDX secret survived the deploy. Right after a deploy `/health` can still answer from the old version for a few seconds.
- `npx wrangler login` waits only 2 minutes for the Allow click in the browser, then fails with "Timed out waiting for authorization code". Sign in to dash.cloudflare.com first, then run it.
- PowerShell's execution policy on this laptop blocks `npx.ps1` ("running scripts is disabled on this system"). In PowerShell type `npx.cmd` (and `npm.cmd`) instead, or use Git Bash, where plain `npx` works.
- `android/key.properties` still holds the `CHANGE_ME` placeholders and the old laptop's keystore path, so release builds are debug-signed (fine until publishing).
- The only emulator image is `Medium_Phone_API_37.0` (the 2026-10-24 run used a Pixel 6 on Android 14). The release APK ran on it on 2026-12-23.
- `flutter doctor` flags Visual Studio as missing. That only matters for Windows desktop builds, which this project doesn't ship.

Done 2026-10-24: item 1, the Android emulator run (Pixel 6, Android 14, release APK built with `--dart-define-from-file=tdx.env.json`). It checked the five font weights, 48 dp targets (measured from the accessibility tree), light and dark mode, live HSR/TRA fares through the proxy, "not served" (Keelung + HSR), offline mode with and without a cached route, cache fallback with the network off, en / zh_Hant / id, and 200% system text. It found and fixed:
- No `INTERNET` permission in the main Android manifest, so every release build failed every live search. This would have shipped to the Play Store.
- `LocationField` wasn't clickable for TalkBack (`excludeSemantics` with no `onTap`).
- The location picker sheet opened on the tab's navigator, so the bottom nav stayed visible and tappable under it.
- At 200% text the adult price was cut to "NT$1.4…" and saved routes to "Taipei → Ka…". The large-text test now checks for this.
- Indonesian used "Langsung" for both Live and Direct on the same card, and "Favorit" / "Simpan" where the rest of the copy says "rute tersimpan".

Small things seen on the device and left alone (Felix's call):
- ~~Settings has both a back arrow and a close ✕ in the app bar~~ (only the ✕ since the 2026-12-24 redesign).
- Tapping the "Offline mode" label doesn't toggle the switch (only the switch does; TalkBack gets the merged row).
- ~~`TffEmptyState` is narrower than the cards around it~~ (lines up since the 2026-12-24 redesign).
- ~~A fresh install defaults to Mock data~~ (API when the build can reach TDX, since 2026-12-17).
- Right after a cold emulator boot the first lookup can fail with "Failed host lookup" even with the permission; Retry works once the emulator's network is up.

Claude can do these (ask Felix first, then follow the rules in this file):
1. ~~Run the app on the Android emulator~~ (done 2026-10-24, see above). A real phone is still worth a look before release.
2. ~~Add rate limiting to the proxy~~ (written 2026-10-24, committed in `f25d85e`, deployed 2026-12-11). The Worker uses two `[[ratelimits]]` bindings: `IP_LIMITER` (60 per minute per `CF-Connecting-IP`, on every proxied request) and `UPSTREAM_LIMITER` (120 per minute, lowered to 5 on 2026-12-17, on one shared key, only on edge-cache misses, so it caps TDX calls whatever the IP or query). Over a limit the Worker answers 429 with `Retry-After: 60`. A missing binding lets requests through, and `/health` then shows `"rateLimit": false`. Wrangler went from 3 to 4 (`proxy/package.json`), because Wrangler 3 drops `[[ratelimits]]` with only a warning. `proxy/package.json` is now `"type": "module"`, and `npm test` runs `proxy/test/worker.test.js` (6 tests). Checked with a `wrangler deploy --dry-run` (both bindings listed) and with `wrangler dev`, where the 61st request from one IP got a 429. A WAF rule can't do this job, because WAF rules belong to a zone and the Worker runs on `workers.dev`. Felix deploys: `cd proxy`, `npm install`, `npx wrangler deploy`, then `curl .../health`. The app shows a 429 like any failed search ("Couldn't get fares", or saved fares if it has them); a person searching won't hit 60 a minute. `npm audit` was cleared with a plain `npm audit fix` on 2026-12-17 (never use `--force`; it downgrades Wrangler).
3. ~~Clean up dead code and stale docs~~ (done 2026-10-24, committed in `f25d85e`). Deleted `lib/ui/tff_fare_table.dart`, the `api_not_ready` error (its branches in `search_page.dart` and `compare_page.dart`, the `UnimplementedError` check in `fare_controller.dart`, the `errorApiNotReady` string and getter) and the stale `architecture.md`, `design_system.md` and `ui_components_notes.md`. A scan for strings nothing reads also removed six more from all four ARB files and `TffLocalizations`: `noResultsBody`, `offlineDataBadge`, `duration`, `transfers`, `fareByCategory`, `selectAtLeastOneMode`. Every remaining file in `lib/` is imported somewhere. Analyze and 32 tests pass. All of it is in git history if a piece is ever wanted back.

Only Felix can do these (Claude can explain the steps):
4. Create the Android upload keystore and fill in `android/key.properties` (passwords).
5. Host the Privacy Policy and a Support page at public URLs, then add them to both store listing files.
6. Confirm category, age rating and price (suggested: Travel, Everyone/4+, Free).
7. Register the iOS App ID `com.felix.taiwanfarefinder` (needs the Apple Developer account; an iOS build needs a Mac).
8. Rotate the TDX client secret in the TDX portal, then `npx wrangler secret put TDX_CLIENT_SECRET` (see `SECURITY.md`).
9. ~~Stop tracking three generated files~~ (committed 2026-12-24).

### Details

- Register the iOS App ID. The bundle ID is `com.felix.taiwanfarefinder` (tests: `.RunnerTests`), matching Android; it changed from the template's `com.mycompany.CounterApp` on 2026-10-01. The App ID and provisioning profile still need creating in the Apple Developer account before an App Store Connect record. Nobody has built it in Xcode (this machine runs Windows).
- The store listings need real public URLs. Both stores require a Privacy Policy URL, and Apple also wants a Support URL; an in-app screen doesn't count. The text to host is ready in `lib/pages/privacy_page.dart` and the `privacy*` ARB keys, and each store listing file lists the fields still empty.
- Category, age rating and price are still only suggestions in both store listing files (Travel, Everyone/4+, Free). Felix needs to confirm them before submission.
- Android release signing isn't set up. `android/key.properties` still holds `CHANGE_ME` placeholders and points at a keystore that doesn't exist, so release builds fall back to debug signing and can't go to the Play Store. Felix has to create the keystore himself, since it involves passwords.
- The proxy's rate limits are live since 2026-12-11 (see item 2). Its CORS still allows `*`. See the checklist in `SECURITY.md`; that file also tracks rotating the old TDX secret.
- Stopping a background `wrangler dev` from Claude's shell leaves `workerd.exe` (and the `node` wrangler process) running and still serving port 8787. Stop them by PID afterwards (check `Get-NetTCPConnection -LocalPort 8787`).
- Run on the Android emulator (Pixel 6, Android 14) on 2026-10-24 as a release build; not yet on a real phone or on iOS. Driving it without a screen: `adb exec-out screencap -p` for screenshots, `adb shell uiautomator dump` for the accessibility tree (node bounds in px, density 420 → divide by 2.625 for dp), `adb shell input tap x y` to tap, `adb shell settings put system font_scale 2.0` for large text (set it back to 1.0 after), `adb shell svc wifi disable` / `svc data disable` to test the cache fallback. In Git Bash set `MSYS_NO_PATHCONV=1` so `/sdcard/...` paths aren't rewritten. `adb` lives in `%LOCALAPPDATA%\Android\Sdk\platform-tools`, not on PATH.
- A release rebuild can reuse stale Dart and asset output: on 2026-10-24 a 22-second `flutter build apk --release` shipped the old ARB strings and widgets. Before trusting an APK, check it, e.g. `unzip -p build/app/outputs/flutter-apk/app-release.apk assets/flutter_assets/lib/l10n/app_id.arb | grep tabSaved`. If it's stale, delete `.dart_tool/flutter_build` and `build/app/intermediates/flutter` and build again.
- Reviewing the web build in the desktop app's browser pane: after changing the viewport size, Flutter sometimes keeps laying out at the old size, so screenshots come back cropped or tiled. Reload the page after resizing. To see populated screens, seed `localStorage` keys `flutter.tff_user`, `flutter.tff_settings`, `flutter.tff_favorites`, `flutter.tff_history` (each value is a JSON string of the JSON object).
- Mock data is coarse. Distances come from real coordinates since 2026-12-17, but the speeds and prices are still made up, so MRT or YouBike between distant cities gives believable-looking, meaningless numbers. In Mock mode Keelung + HSR also gets a mock fare; only API mode reports "not served".
- Not a TODO: the Terms and Privacy contact sections use `maxfelix05@gmail.com` on purpose. It's Felix's own address, approved as a stand-in until a dedicated support address exists.
