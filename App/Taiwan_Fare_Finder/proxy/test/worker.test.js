// Offline tests for the Worker: fake rate limiters, a fake edge cache and a
// mocked fetch, so nothing here calls TDX or Cloudflare. Run with `npm test`.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";

import worker from "../src/worker.js";
import { TRA_STATIONS } from "../src/tra_stations.js";

const API = "/api/basic/v2";
const ROWS = '[{"OriginStationID":"1000"}]';

// Counts calls per key, like the real binding with a fixed limit.
function fakeLimiter(max) {
  const counts = new Map();
  return {
    keys: [],
    async limit({ key }) {
      this.keys.push(key);
      const n = (counts.get(key) || 0) + 1;
      counts.set(key, n);
      return { success: n <= max };
    },
  };
}

let upstreamCalls;
let upstreamStatus;
let upstreamBody;
let tokenCalls;
let cacheStore;

beforeEach(() => {
  upstreamCalls = [];
  upstreamStatus = 200;
  upstreamBody = ROWS;
  tokenCalls = 0;
  cacheStore = new Map();
  globalThis.caches = {
    default: {
      async match(req) {
        const hit = cacheStore.get(req.url);
        return hit ? hit.clone() : undefined;
      },
      async put(req, resp) {
        cacheStore.set(req.url, resp);
      },
    },
  };
  globalThis.fetch = async (url) => {
    const u = String(url);
    if (u.includes("/openid-connect/token")) {
      tokenCalls++;
      return Response.json({ access_token: "test-token", expires_in: 3600 });
    }
    upstreamCalls.push(u);
    return new Response(upstreamBody, { status: upstreamStatus });
  };
});

const ctx = { waitUntil(p) { return p; } };

function env(overrides = {}) {
  return {
    TDX_CLIENT_ID: "id",
    TDX_CLIENT_SECRET: "secret",
    IP_LIMITER: fakeLimiter(60),
    UPSTREAM_LIMITER: fakeLimiter(120),
    ...overrides,
  };
}

function get(path, ip = "203.0.113.7") {
  return new Request(`https://proxy.example${path}`, {
    headers: { "CF-Connecting-IP": ip, Origin: "https://app.example" },
  });
}

// The app's own requests. A different station per call misses the edge cache.
const stations = [...TRA_STATIONS];
const traQuery = (id) =>
  `${API}/Rail/TRA/ODFare?%24format=JSON&%24filter=${encodeURIComponent(`OriginStationID eq '${id}'`)}`;
const fareQuery = (i) => traQuery(stations[i]);

test("health reports whether both limiters are bound", async () => {
  let body = await (await worker.fetch(get("/health"), env(), ctx)).json();
  assert.deepEqual(body, { ok: true, rateLimit: true });

  body = await (await worker.fetch(get("/health"), env({ UPSTREAM_LIMITER: undefined }), ctx)).json();
  assert.deepEqual(body, { ok: true, rateLimit: false });
});

test("an IP over its limit gets 429 with Retry-After and CORS; other IPs don't", async () => {
  const e = env({ IP_LIMITER: fakeLimiter(3) });
  for (let i = 0; i < 3; i++) {
    const r = await worker.fetch(get(fareQuery(i)), e, ctx);
    assert.equal(r.status, 200);
  }
  const blocked = await worker.fetch(get(fareQuery(3)), e, ctx);
  assert.equal(blocked.status, 429);
  assert.equal(blocked.headers.get("Retry-After"), "60");
  assert.equal(blocked.headers.get("Access-Control-Allow-Origin"), "*");
  assert.deepEqual(await blocked.json(), { error: "rate_limited" });
  assert.equal(upstreamCalls.length, 3, "the blocked request never reached TDX");

  const other = await worker.fetch(get(fareQuery(4), "198.51.100.9"), e, ctx);
  assert.equal(other.status, 200);
  assert.deepEqual(e.IP_LIMITER.keys.slice(-1), ["ip:198.51.100.9"]);
});

test("cache hits count per IP but don't use the upstream allowance", async () => {
  const e = env({ UPSTREAM_LIMITER: fakeLimiter(1) });
  const path = fareQuery(0);
  assert.equal((await worker.fetch(get(path), e, ctx)).status, 200); // miss
  for (let i = 0; i < 5; i++) {
    assert.equal((await worker.fetch(get(path), e, ctx)).status, 200); // hits
  }
  assert.equal(upstreamCalls.length, 1);
  assert.equal(e.UPSTREAM_LIMITER.keys.length, 1);
  assert.equal(e.IP_LIMITER.keys.length, 6);
});

test("cache misses over the shared cap get 429 upstream_busy, across IPs", async () => {
  const e = env({ UPSTREAM_LIMITER: fakeLimiter(2) });
  assert.equal((await worker.fetch(get(fareQuery(1), "192.0.2.1"), e, ctx)).status, 200);
  assert.equal((await worker.fetch(get(fareQuery(2), "192.0.2.2"), e, ctx)).status, 200);
  const blocked = await worker.fetch(get(fareQuery(3), "192.0.2.3"), e, ctx);
  assert.equal(blocked.status, 429);
  assert.deepEqual(await blocked.json(), { error: "upstream_busy" });
  assert.equal(upstreamCalls.length, 2);
});

test("disallowed paths are refused before any limiter is touched", async () => {
  const e = env();
  const r = await worker.fetch(get("/api/basic/v2/Bus/Route/City/Taipei"), e, ctx);
  assert.equal(r.status, 403);
  assert.equal(e.IP_LIMITER.keys.length, 0);
});

test("missing or failing limiters let requests through", async () => {
  const none = env({ IP_LIMITER: undefined, UPSTREAM_LIMITER: undefined });
  assert.equal((await worker.fetch(get(fareQuery(0)), none, ctx)).status, 200);

  const broken = { async limit() { throw new Error("binding error"); } };
  const failing = env({ IP_LIMITER: broken, UPSTREAM_LIMITER: broken });
  assert.equal((await worker.fetch(get(fareQuery(1)), failing, ctx)).status, 200);
});

// Forget the fresh copies, as if their time were over. Backups stay.
function expireFreshCopies() {
  for (const url of cacheStore.keys()) {
    if (!url.includes("tff-backup")) cacheStore.delete(url);
  }
}

test("when TDX fails or the shared cap is hit, the last good copy is served", async () => {
  const path = fareQuery(0);
  assert.equal((await worker.fetch(get(path), env(), ctx)).status, 200);
  expireFreshCopies();

  upstreamStatus = 429;
  const old = await worker.fetch(get(path), env(), ctx);
  assert.equal(upstreamCalls.length, 2, "TDX was asked again first");
  assert.equal(old.status, 200);
  assert.equal(old.headers.get("X-TFF-Stale"), "1");
  assert.equal(old.headers.get("Cache-Control"), "no-store");
  assert.equal(old.headers.get("Access-Control-Allow-Origin"), "*");
  assert.equal(await old.text(), ROWS);

  const capped = await worker.fetch(get(path), env({ UPSTREAM_LIMITER: fakeLimiter(0) }), ctx);
  assert.equal(capped.status, 200);
  assert.equal(upstreamCalls.length, 2, "over the cap, TDX isn't called");

  const unknown = await worker.fetch(get(fareQuery(1)), env(), ctx);
  assert.equal(unknown.status, 502);
  assert.deepEqual(await unknown.json(), { error: "tdx_error", status: 429 });
});

test("a token TDX refuses is dropped, so the next request gets a new one", async () => {
  upstreamStatus = 401;
  assert.equal((await worker.fetch(get(fareQuery(0)), env(), ctx)).status, 502);
  upstreamStatus = 200;
  const before = tokenCalls;
  assert.equal((await worker.fetch(get(fareQuery(1)), env(), ctx)).status, 200);
  assert.equal(tokenCalls, before + 1);
});

test("the app's three requests reach TDX in one fixed form", async () => {
  const paths = [
    `${API}/Rail/THSR/ODFare?%24format=JSON`,
    `${API}/Rail/THSR/GeneralTimetable?%24format=JSON`,
    traQuery("7000"),
  ];
  for (const path of paths) {
    assert.equal((await worker.fetch(get(path), env(), ctx)).status, 200, path);
  }
  const root = "https://tdx.transportdata.tw/api/basic/v2/Rail";
  assert.deepEqual(upstreamCalls, [
    `${root}/THSR/ODFare?%24format=JSON`,
    `${root}/THSR/GeneralTimetable?%24format=JSON`,
    `${root}/TRA/ODFare?%24format=JSON&%24filter=OriginStationID%20eq%20%277000%27`,
  ]);
});

test("extra query parameters can't dodge the cache", async () => {
  for (const extra of ["", "&n=1", "&n=2", "&%24top=1", "&tff-backup=1"]) {
    const r = await worker.fetch(get(`${API}/Rail/THSR/ODFare?%24format=JSON${extra}`), env(), ctx);
    assert.equal(r.status, 200);
  }
  assert.equal(upstreamCalls.length, 1);
  assert.deepEqual(upstreamCalls, ["https://tdx.transportdata.tw/api/basic/v2/Rail/THSR/ODFare?%24format=JSON"]);
});

test("anything the app never asks for is refused without calling TDX", async () => {
  const refused = [
    `${API}/Rail/TRA/ODFare`, // the whole table: 57,000 rows
    `${API}/Rail/TRA/ODFare?%24filter=${encodeURIComponent("OriginStationID eq '1000' or true")}`,
    traQuery("9999"), // no such station
    `${API}/Rail/TRA/DailyTimetable/Today`,
    `${API}/Rail/THSR/ODFare/`,
    `${API}/Rail/THSR/../../Bus/Route/City/Taipei`,
    `${API}/Rail/THSR/..%2F..%2FBus`,
    "/constructor",
  ];
  const e = env();
  for (const path of refused) {
    const r = await worker.fetch(get(path), e, ctx);
    assert.equal(r.status, 403, path);
    assert.equal(r.headers.get("Access-Control-Allow-Origin"), "*");
  }
  assert.equal(upstreamCalls.length, 0);
  assert.equal(tokenCalls, 0);
});

test("fares are kept for a week, the timetable for a day, and clients re-check sooner", async () => {
  const first = await worker.fetch(get(traQuery("1000")), env(), ctx);
  assert.equal(first.headers.get("Access-Control-Expose-Headers"), "Age");
  const cases = [[`${API}/Rail/THSR/ODFare`, 604800], [traQuery("1000"), 604800], [`${API}/Rail/THSR/GeneralTimetable`, 86400]];
  for (const [path, seconds] of cases) {
    cacheStore.clear();
    for (const visit of ["miss", "hit"]) {
      const r = await worker.fetch(get(path), env(), ctx);
      assert.equal(r.headers.get("Cache-Control"), "public, max-age=21600", visit);
    }
    const kept = [...cacheStore].map(([url, r]) => [url.includes("tff-backup"), r.headers.get("Cache-Control")]);
    assert.deepEqual(kept, [[false, `public, max-age=${seconds}`], [true, "public, max-age=2592000"]]);
  }
});

test("an empty or broken answer from TDX is never kept", async () => {
  for (const body of ["[]", " [ ] ", "", "<html>maintenance</html>", '{"message":"busy"}']) {
    upstreamBody = body;
    const r = await worker.fetch(get(fareQuery(0)), env(), ctx);
    assert.equal(r.status, 502, body);
    assert.deepEqual(await r.json(), { error: "tdx_bad_answer" });
    assert.equal(cacheStore.size, 0);
  }
  upstreamBody = ROWS;
  assert.equal((await worker.fetch(get(fareQuery(0)), env(), ctx)).status, 200);
  expireFreshCopies();
  upstreamBody = "[]";
  const old = await worker.fetch(get(fareQuery(0)), env(), ctx);
  assert.equal(await old.text(), ROWS, "the last good copy is served instead");
});

// A TDX that accepts the connection and never answers. The fake clock gives up
// at once, but only for a call that set a time limit.
function stallTdx(part) {
  const limits = [];
  const answer = globalThis.fetch;
  globalThis.fetch = (url, init = {}) => {
    if (!String(url).includes(part)) return answer(url, init);
    return new Promise((_, reject) => {
      if (!init.signal) return reject(new Error("STALLED FOREVER: no time limit set"));
      init.signal.addEventListener("abort", () => reject(init.signal.reason));
    });
  };
  const realTimeout = AbortSignal.timeout;
  AbortSignal.timeout = (ms) => {
    limits.push(ms);
    return realTimeout.call(AbortSignal, 1);
  };
  return { limits, restore: () => { AbortSignal.timeout = realTimeout; } };
}

test("when TDX stalls, the last good copy is served before the app gives up", async (t) => {
  const path = fareQuery(0);
  assert.equal((await worker.fetch(get(path), env(), ctx)).status, 200);
  expireFreshCopies();

  const stall = stallTdx("/api/basic/");
  t.after(stall.restore);
  const old = await worker.fetch(get(path), env(), ctx);
  assert.equal(old.status, 200);
  assert.equal(await old.text(), ROWS);

  const unknown = await worker.fetch(get(fareQuery(1)), env(), ctx);
  assert.equal(unknown.status, 502);
  assert.deepEqual(await unknown.json(), { error: "tdx_unreachable" });
  assert.ok(stall.limits.length > 0, "the call to TDX has a time limit");
});

test("a stalled sign-in is given up too, and both waits fit in the app's 15 seconds", async (t) => {
  // A refused token is dropped, so the next request has to ask for a new one.
  upstreamStatus = 401;
  await worker.fetch(get(fareQuery(0)), env(), ctx);
  upstreamStatus = 200;

  const answer = globalThis.fetch;
  const token = stallTdx("/openid-connect/token");
  t.after(token.restore);
  const r = await worker.fetch(get(fareQuery(1)), env(), ctx);
  assert.equal(r.status, 502);
  assert.deepEqual(await r.json(), { error: "tdx_auth_failed" });
  token.restore();
  globalThis.fetch = answer;

  const table = stallTdx("/api/basic/");
  t.after(table.restore);
  await worker.fetch(get(fareQuery(2)), env(), ctx);
  assert.equal(table.limits.length, 2, "one for the token, one for the table");
  assert.ok(table.limits[0] + table.limits[1] <= 13_000, `${table.limits} ms`);
});
