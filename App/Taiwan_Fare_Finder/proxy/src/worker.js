/**
 * Taiwan Fare Finder — TDX proxy (Cloudflare Worker)
 *
 * Purpose: keep the TDX client id/secret OFF the mobile/web client. The app
 * calls this Worker with no credentials; the Worker holds the secret, fetches
 * and caches its own bearer token, and forwards read-only fare/timetable
 * requests to TDX.
 *
 * Secrets (set with `wrangler secret put`):
 *   TDX_CLIENT_ID
 *   TDX_CLIENT_SECRET
 *
 * Optional vars (wrangler.toml [vars] or dashboard):
 *   ALLOWED_ORIGINS  comma-separated list for CORS; omit or "*" to allow all
 *                    (fare data is public, so "*" is acceptable)
 *
 * Rate limits (wrangler.toml [[ratelimits]], needs Wrangler 4):
 *   IP_LIMITER        per client IP, on every proxied request
 *   UPSTREAM_LIMITER  one shared key, only on cache misses that would call TDX
 * Both are approximate and counted per Cloudflare location. If a binding is
 * missing the Worker lets requests through, and /health reports it.
 *
 * TDX also has a monthly limit, so the Worker asks for nothing but the tables
 * the app uses: see upstreamFor().
 */

import { TRA_STATIONS } from "./tra_stations.js";

const TDX_TOKEN_URL =
  "https://tdx.transportdata.tw/auth/realms/TDXConnect/protocol/openid-connect/token";
const TDX_API_ROOT = "https://tdx.transportdata.tw/api/basic/v2";

const DAY = 24 * 60 * 60;

// How long a table stays fresh at the edge. Fares change about once a year.
const FARES_SECONDS = 7 * DAY;
const TIMETABLE_SECONDS = 1 * DAY;

// A second copy, kept longer and served only when TDX can't answer. TDX allows
// about 5 calls a minute, so a few stray requests are enough to block it.
const BACKUP_SECONDS = 30 * DAY;

// What browsers are told, so they don't add a week of their own on top.
const CLIENT_SECONDS = 6 * 60 * 60;

// Matches the 60-second period in wrangler.toml, for the Retry-After header.
const RATE_LIMIT_PERIOD_SECONDS = 60;

// The app gives up after 15 seconds. These two add up to less, so when TDX
// stalls there is still time to send the backup copy.
const TOKEN_TIMEOUT_MS = 4_000;
const TABLE_TIMEOUT_MS = 8_000;

// Module-scoped token cache (per isolate). Refreshed 60s before expiry.
let cachedToken = null;
let tokenExpiresAt = 0;

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const origin = request.headers.get("Origin");
    const cors = corsHeaders(origin, env);

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: cors });
    }
    if (request.method !== "GET") {
      return json({ error: "method_not_allowed" }, 405, cors);
    }

    // Accept both "/api/basic/v2/Rail/THSR/ODFare" and "/Rail/THSR/ODFare".
    let subPath = url.pathname;
    if (subPath.startsWith("/api/basic/v2/")) {
      subPath = subPath.slice("/api/basic/v2/".length);
    } else if (subPath.startsWith("/")) {
      subPath = subPath.slice(1);
    }

    if (subPath === "" || subPath === "health") {
      // rateLimit: false means a binding is missing (e.g. deployed with
      // Wrangler 3, which ignores [[ratelimits]]) and nothing is limited.
      const rateLimit = Boolean(env.IP_LIMITER && env.UPSTREAM_LIMITER);
      return json({ ok: true, rateLimit }, 200, cors);
    }

    const table = upstreamFor(subPath, url.searchParams);
    if (!table) {
      return json({ error: "request_not_allowed" }, 403, cors);
    }

    // Per-IP limit before anything else, cache hits included: the app has no
    // user ID to key on, and one search makes at most 3 requests.
    const ip = request.headers.get("CF-Connecting-IP") || "unknown";
    if (!(await allowed(env.IP_LIMITER, `ip:${ip}`))) {
      return rateLimited("rate_limited", cors);
    }

    // Serve from the edge cache when possible.
    const cache = caches.default;
    const cacheKey = new Request(table.url);
    const hit = await cache.match(cacheKey);
    if (hit) {
      return forClient(hit, cors, `public, max-age=${CLIENT_SECONDS}`);
    }

    const backupKey = new Request(`${table.url}&tff-backup=1`);
    const backupOr = async (error) => {
      const old = await cache.match(backupKey);
      if (!old) return error;
      const resp = forClient(old, cors, "no-store");
      resp.headers.set("X-TFF-Stale", "1");
      return resp;
    };

    // Shared cap on TDX calls from this location. Many IPs can get around the
    // per-IP limit, so this is what keeps us under TDX's limit per minute.
    if (!(await allowed(env.UPSTREAM_LIMITER, "tdx"))) {
      return backupOr(rateLimited("upstream_busy", cors));
    }

    let token;
    try {
      token = await getToken(env);
    } catch (e) {
      return backupOr(json({ error: "tdx_auth_failed" }, 502, cors));
    }

    let upstream;
    let body;
    try {
      upstream = await fetch(table.url, {
        headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
        signal: AbortSignal.timeout(TABLE_TIMEOUT_MS),
      });
      body = await upstream.text();
    } catch (e) {
      return backupOr(json({ error: "tdx_unreachable" }, 502, cors));
    }

    if (upstream.ok) {
      // Kept for a week, so an empty or broken answer must not get in.
      if (!/^\s*\[\s*\{[^]*\]\s*$/.test(body)) {
        return backupOr(json({ error: "tdx_bad_answer" }, 502, cors));
      }
      const keep = (seconds) =>
        new Response(body, {
          headers: {
            "Content-Type": "application/json; charset=utf-8",
            "Cache-Control": `public, max-age=${seconds}`,
          },
        });
      ctx.waitUntil(cache.put(cacheKey, keep(table.seconds)));
      ctx.waitUntil(cache.put(backupKey, keep(BACKUP_SECONDS)));
      return forClient(keep(CLIENT_SECONDS), cors, `public, max-age=${CLIENT_SECONDS}`);
    }

    // A refused token (e.g. revoked early) must not be reused until it expires.
    if (upstream.status === 401) cachedToken = null;

    // Pass through non-200s without caching, but don't leak upstream detail.
    return backupOr(json({ error: "tdx_error", status: upstream.status }, 502, cors));
  },
};

/**
 * The one TDX request that [path] and [params] stand for, or null when the app
 * never asks for it. The URL is written here instead of passed on, so nothing
 * a caller adds to it can skip the cache and use up the TDX quota.
 */
function upstreamFor(path, params) {
  const url = `${TDX_API_ROOT}/${path}?%24format=JSON`;
  switch (path) {
    case "Rail/THSR/ODFare":
      return { url, seconds: FARES_SECONDS };
    case "Rail/THSR/GeneralTimetable":
      return { url, seconds: TIMETABLE_SECONDS };
    case "Rail/TRA/ODFare": {
      // Too big to send whole, so it comes one starting station at a time.
      const id = /^OriginStationID eq '(\d{4})'$/.exec(params.get("$filter") || "")?.[1];
      if (!TRA_STATIONS.has(id)) return null;
      return {
        url: `${url}&%24filter=OriginStationID%20eq%20%27${id}%27`,
        seconds: FARES_SECONDS,
      };
    }
    default:
      return null;
  }
}

async function getToken(env) {
  const now = Date.now();
  if (cachedToken && now < tokenExpiresAt) return cachedToken;

  if (!env.TDX_CLIENT_ID || !env.TDX_CLIENT_SECRET) {
    throw new Error("missing TDX credentials");
  }

  const resp = await fetch(TDX_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "client_credentials",
      client_id: env.TDX_CLIENT_ID,
      client_secret: env.TDX_CLIENT_SECRET,
    }),
    signal: AbortSignal.timeout(TOKEN_TIMEOUT_MS),
  });

  if (!resp.ok) throw new Error(`token HTTP ${resp.status}`);
  const data = await resp.json();
  const token = data.access_token;
  const expiresIn = Number(data.expires_in);
  if (!token || !Number.isFinite(expiresIn) || expiresIn <= 60) {
    throw new Error("bad token response");
  }

  cachedToken = token;
  tokenExpiresAt = now + (expiresIn - 60) * 1000;
  return token;
}

// A missing binding lets the request through (and /health says so), so a
// config slip degrades to "no limit" instead of taking the app down.
async function allowed(limiter, key) {
  if (!limiter) return true;
  try {
    const { success } = await limiter.limit({ key });
    return success;
  } catch {
    return true;
  }
}

function rateLimited(error, cors) {
  return new Response(JSON.stringify({ error }), {
    status: 429,
    headers: {
      ...cors,
      "Content-Type": "application/json; charset=utf-8",
      "Retry-After": String(RATE_LIMIT_PERIOD_SECONDS),
    },
  });
}

function corsHeaders(origin, env) {
  const raw = (env.ALLOWED_ORIGINS || "*").trim();
  const h = {
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    // The app subtracts Age, so "Last updated" says when TDX sent the fares.
    "Access-Control-Expose-Headers": "Age",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
  if (raw === "*" || !origin) {
    h["Access-Control-Allow-Origin"] = raw === "*" ? "*" : raw;
  } else {
    const list = raw.split(",").map((s) => s.trim());
    h["Access-Control-Allow-Origin"] = list.includes(origin) ? origin : list[0];
  }
  return h;
}

function forClient(resp, cors, cacheControl) {
  const headers = new Headers(resp.headers);
  for (const [k, v] of Object.entries(cors)) headers.set(k, v);
  headers.set("Cache-Control", cacheControl);
  return new Response(resp.body, { status: resp.status, headers });
}

function json(obj, status, cors) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { ...cors, "Content-Type": "application/json; charset=utf-8" },
  });
}
