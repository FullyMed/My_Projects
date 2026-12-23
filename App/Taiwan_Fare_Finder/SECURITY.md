# Security

Taiwan Fare Finder runs on the user's device. The only server is a small TDX relay (the Cloudflare Worker in `proxy/`), and it stores nothing about users. The app has no accounts, logins, payments, personal data, WebViews or deep links, and its only outside data source is Taiwan's public TDX open-data API, reached through that relay. So the risks worth worrying about are the TDX account and the release build, not user data.

## What's in place

### The TDX secret stays out of the app

- No secret lives in the source. `AppConfig` (`lib/config/app_config.dart`) reads everything from `--dart-define`, normally passed in from a gitignored `tdx.env.json` passed with `--dart-define-from-file`. The app compiles in no credentials file.
- The Worker in `proxy/` holds `TDX_CLIENT_ID` and `TDX_CLIENT_SECRET` as Worker secrets. It answers only the three requests the app makes (HSR fares, HSR timetable, TRA fares from one known station) and writes the TDX URL itself, so extra query parameters can't skip the cache. It gets its own bearer token and caches fares at the edge for 7 days and the timetable for 1 day. A 30-day backup copy is served only when TDX can't answer. Empty or broken answers are never cached.
- The Worker rate-limits itself (`[[ratelimits]]` in `proxy/wrangler.toml`, which needs Wrangler 4): 60 requests a minute per IP, and 5 TDX calls a minute in total (TDX's own limit is about 5) for requests that miss the edge cache. Over either limit it answers `429`. `/health` shows `"rateLimit": true` when both limits are active.
- You point the app at the Worker with `--dart-define=TFF_PROXY_BASE_URL=...`. In proxy mode the app never calls `TdxAuthService`.
- Direct mode (the `TDX_CLIENT_ID` and `TDX_CLIENT_SECRET` defines) is for local development only. A release built that way contains the secret as a plain string. R8 and Dart's `--obfuscate` don't hide string constants; this was checked against a release APK. Ship with the proxy.
- Web builds refuse to call TDX directly when no proxy is set (`TdxFareService.fetch` throws), so the secret can't end up in `main.dart.js`.
- Without credentials, `getToken()` throws and HSR and TRA fall back to saved fares. There's no mock fallback for HSR and TRA.

### Network

- All TDX traffic uses HTTPS, and `lib/` contains no cleartext endpoints.
- The bearer token lives in memory only. The app never writes it to disk.
- The app decodes TDX responses as UTF-8 and checks their shape (`is List`, `is Map`, positive integers). A malformed or hostile response raises a handled exception, and that mode falls back to its saved fare.
- The app downloads whole fare tables and finds the route on the device. The HSR tables are the same for everyone. The TRA table is per starting station, so the relay can see where a TRA search starts, but not where it ends. The Privacy Policy says so.
- Metro fares ship with the app and need no request.
- Every request times out after 15 seconds. The relay gives up on TDX after 4 seconds for the token and 8 for the table, so its backup copy still arrives in time.

### Local storage

- `shared_preferences` holds only low-risk data that never leaves the device: search history, saved routes, the fare cache and a random user ID. No secrets, no personal data.
- `android:allowBackup="false"` keeps that data out of Android cloud backups.

### Android release build

- The app ID is `com.felix.taiwanfarefinder` (it used to be the template's `com.mycompany.CounterApp`), and `MainActivity.kt` lives in the matching package.
- Release builds turn on R8 `minifyEnabled` and `shrinkResources`, with rules in `proguard-rules.pro`.
- The toolchain matches the versions this Flutter release was tested with: Gradle 9.5.0, AGP 9.3.1, Kotlin 2.4.20. An earlier mix of AGP 8.3.2 and Kotlin 2.2.21 crashed R8. The root `android/build.gradle` also had a "sourceCompatibility has been finalized" failure, which is fixed.
- Release signing uses `android/key.properties` (gitignored) only when it's filled in and points at a keystore that exists. Otherwise the build falls back to debug signing so local `flutter run --release` still works. That fallback build can't go to the Play Store.
- Store builds also need Dart obfuscation:
  `flutter build apk --release --dart-define-from-file=tdx.env.json --obfuscate --split-debug-info=build/symbols`

### Dependencies

- The font ships with the app (five static Plus Jakarta Sans weights in `assets/fonts/`, SIL OFL, generated locally from the bundled variable font by `scripts/gen_fonts.py`). The `google_fonts` runtime download is gone.
- The remaining packages are mainstream and current: `http`, `shared_preferences`, `provider`, `go_router`, `intl`, `package_info_plus`.

### CI

- `.github/workflows/taiwan-fare-finder.yml` runs the analyzer and both test suites. It has read-only access to the repository, uses no secrets and deploys nothing. Its actions are pinned to a commit, because a tag can be moved to other code.

## Checklist

Done:
- [x] Worker deployed with its TDX secrets set (the live proxy answers).
- [x] `lib/config/tdx_credentials.dart` and the old local test APKs are deleted.

Still open:
- [ ] Rotate the TDX client secret in the TDX portal, then update the Worker with `npx wrangler secret put TDX_CLIENT_SECRET`. An earlier value sat in plain text in a local file and a test APK, so treat it as exposed. This hasn't been confirmed as done.
- [x] Redeploy the Worker for the 2026-12-23 change (done 2026-12-24). It waits less long for TDX and changes no security rule.
- [x] Redeploy the Worker (done 2026-12-17, `/health` shows `"rateLimit": true`). The new version caps TDX calls at 5 a minute and refuses everything the app doesn't ask for. The one before it forwarded any `Rail/THSR/*` or `Rail/TRA/*` request, up to 120 a minute, so someone could have used up the monthly TDX quota.
- [ ] Create an upload keystore, fill in `android/key.properties`, and keep the `.jks` file outside the repo.
- [ ] Keep `build/symbols/` from every obfuscated build so you can read crash traces.
- [ ] Run `flutter pub outdated` now and then.

## Reporting

This is a personal project. For anything security-sensitive, open a private issue or contact the maintainer directly.
