# TDX proxy (Cloudflare Worker)

This Worker keeps the TDX `client_id` and `client_secret` out of the app. The Flutter app calls it without any credentials. The Worker holds the secret, gets its own bearer token, and fetches three kinds of table from TDX:

| Request | Kept at the edge |
|---|---|
| `Rail/THSR/ODFare`: all HSR fares | 7 days |
| `Rail/THSR/GeneralTimetable`: the HSR timetable | 1 day |
| `Rail/TRA/ODFare` with `$filter=OriginStationID eq '1000'`: TRA fares from one station | 7 days |

A backup copy stays for 30 days and is served, with an `X-TFF-Stale: 1` header, only when TDX can't answer. The Worker waits 4 seconds for a token and 8 seconds for a table. Keep the sum under 15 seconds, because that's when the app stops waiting. Cached answers carry an `Age` header, which the app uses to show how old a fare is.

## One-time setup

```bash
cd proxy
npm install
npx wrangler login
npx wrangler secret put TDX_CLIENT_ID
npx wrangler secret put TDX_CLIENT_SECRET
npx wrangler deploy
```

The deploy step prints a URL like `https://tff-tdx-proxy.<subdomain>.workers.dev`, and lists `env.IP_LIMITER` and `env.UPSTREAM_LIMITER` as Rate Limit bindings. Then check the rate limit is on:

```bash
curl https://tff-tdx-proxy.<subdomain>.workers.dev/health
# {"ok":true,"rateLimit":true}
```

`"rateLimit": false` means the limits didn't deploy. That happens with Wrangler 3, which skips the `[[ratelimits]]` block with only a warning. Run `npm install` so you get the Wrangler 4 from `package.json`, then deploy again.

## Point the app at it

Run or build the Flutter app with the proxy URL. Keep the `/api/basic/v2` suffix:

```bash
flutter run --dart-define=TFF_PROXY_BASE_URL=https://tff-tdx-proxy.<subdomain>.workers.dev/api/basic/v2
```

Pass the same `--dart-define` to `flutter build apk` or `flutter build web`, or put it in a gitignored `tdx.env.json` and use `--dart-define-from-file=tdx.env.json`. With `TFF_PROXY_BASE_URL` set, the app sends no credentials at all. Without it, the app calls TDX directly only if you passed the `TDX_CLIENT_ID` and `TDX_CLIENT_SECRET` defines. That mode is for development, and web builds block it.

## Local development

```bash
cp .dev.vars.example .dev.vars   # fill in real values
npm run dev                      # http://localhost:8787
```

To test it:

```bash
curl "http://localhost:8787/api/basic/v2/Rail/TRA/ODFare?\$filter=OriginStationID%20eq%20'1000'"
```

Cloudflare's bot check rejects some default clients (Python's `urllib` gets error 1010). `curl` and the app's own Dart client get through.

`wrangler dev` runs the rate limits locally too, so the 61st request in a minute gets a 429.

## Tests

```bash
npm test
```

These run the Worker in Node with a fake cache, fake rate limiters and a mocked `fetch`, so they never call TDX or Cloudflare. They cover `/health`, the per-IP limit, the shared TDX limit, cache hits and cache times, the backup copy, a refused token, a stalled TDX, empty answers from TDX and refused requests. GitHub Actions runs them on every push too.

## Hardening

- The Worker answers only the three requests in the table above, so it can't be used as an open relay. It writes the TDX URL itself and ignores anything else in the query, so nobody can skip the cache by adding parameters.
- TRA starting stations must be on the list in `src/tra_stations.js`. `scripts/update_stations.py build` writes that file. When it changes, redeploy, or new stations get a `403` and no live fare.
- This matters because the free TDX plan has a monthly limit: 3 points, where a point is 1,500 calls or 150 MB. Every table once a week is about 260 MB a month in one Cloudflare location. If the key runs out, live fares stop until the next month or an upgrade (200 points for NT$200 a month when checked on 2026-12-17).
- An empty or broken answer from TDX is never cached, so it can't stay for a week.
- It accepts `GET`, plus `OPTIONS` for CORS preflight.
- It doesn't pass upstream error details back to clients.
- It has two rate limits, set in `wrangler.toml`:
  - 60 requests a minute per IP, on every proxied request. One search in the app makes at most 3, so a person searching never gets close.
  - 5 calls a minute to TDX in total, counted only when a request misses the edge cache. TDX allows about 5 calls a minute on this key (measured 2026-12-17; the 6th gets a 429). That's enough because each table is fetched once and then kept for days. The first search from a TRA station nobody has used that week counts as one call.

  Both answer with `429`, a `Retry-After: 60` header and `{"error":"rate_limited"}` or `{"error":"upstream_busy"}`. For the second one the Worker serves its backup copy instead if it has one. The app treats a `429` like any failed request and shows saved fares if it has them. Cloudflare counts these limits per data center and only roughly, so a burst can go a little over. If a limit binding is missing, the Worker lets requests through rather than failing, and `/health` shows `"rateLimit": false`.
- A WAF rate limiting rule in the dashboard doesn't fit here, because WAF rules belong to a zone (your own domain) and this Worker runs on `workers.dev`. If you move it to your own domain later, you can add one there as well.
- If you put the web build on a public site, narrow `ALLOWED_ORIGINS` in `wrangler.toml` from `*` to your web app's origin.
