// Runs the production build in Chrome against a made-up Supabase that lives in this file.
// The build gets the address https://example.supabase.co, so it can't reach the real database.
import { AsyncLocalStorage } from 'node:async_hooks';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const HOST = 'https://example.supabase.co';
/** A folder of its own for every run, so several can run at the same time. */
const OUT = fs.mkdtempSync(path.join(os.tmpdir(), 'journeyset-tests-'));
const UID = '11111111-1111-4111-8111-111111111111';

/** The date every check starts at, a Wednesday, and its week. */
export const NOW = '2026-12-23T10:00:00';
export const W = '2026-W52';
export const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };
export const sleep = ms => new Promise(done => setTimeout(done, ms));

/** Waits until `fn` is true, up to 8 seconds. Better than a fixed wait, which fails on a busy computer. */
export const until = async fn => {
  for (const end = Date.now() + 8000; Date.now() < end; await sleep(50)) if (await fn()) return true;
  return false;
};

/** Filled in by start(). */
export const site = { url: '', browser: null };

const loadChromium = async () => {
  try {
    // PLAYWRIGHT_CORE can point at a copy installed somewhere else
    const folder = process.env.PLAYWRIGHT_CORE;
    const { chromium } = await import(folder ? pathToFileURL(path.join(folder, 'index.mjs')) : 'playwright-core');
    return chromium;
  } catch {
    console.error('These checks need playwright-core and Google Chrome. Install it without changing package.json:');
    console.error('  npm install --no-save playwright-core');
    process.exit(1);
  }
};

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain',
  '.xml': 'application/xml',
  '.webmanifest': 'application/manifest+json',
  '.woff2': 'font/woff2',
};

/** Serves the build the way Vercel does: the real headers, and every unknown path is the app. */
const serve = () => {
  const { headers } = JSON.parse(fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8')).headers[0];
  const server = http.createServer((request, response) => {
    const name = decodeURIComponent(request.url.split('?')[0]);
    let file = path.join(OUT, name);
    if (!file.startsWith(OUT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      if (name.startsWith('/assets/')) return response.writeHead(404).end();
      file = path.join(OUT, 'index.html');
    }
    for (const { key, value } of headers) {
      // Both of these would turn http://localhost into https
      if (key === 'Strict-Transport-Security') continue;
      response.setHeader(key, value.replace(/upgrade-insecure-requests;?/, ''));
    }
    response.setHeader('content-type', TYPES[path.extname(file)] ?? 'application/octet-stream');
    fs.createReadStream(file).pipe(response);
  });
  return new Promise(done => server.listen(0, '127.0.0.1', () => done(`http://localhost:${server.address().port}`)));
};

export const start = async () => {
  const chromium = await loadChromium();
  process.env.VITE_SUPABASE_URL = HOST;
  process.env.VITE_SUPABASE_ANON_KEY = 'not-a-real-key';
  const { build } = await import('vite');
  await build({ root: ROOT, logLevel: 'error', build: { outDir: OUT, emptyOutDir: true } });
  site.url = await serve();
  site.browser = await chromium.launch({
    channel: 'chrome',
    // Drawing the glass panes without the graphics card is slow
    args: process.platform === 'win32' ? ['--use-angle=d3d11', '--enable-gpu'] : [],
  });
};

export const stop = async () => {
  await site.browser.close();
  fs.rmSync(OUT, { recursive: true, force: true });
};

/** The windows each job opened, so they can be closed when it ends. */
const windows = new AsyncLocalStorage();

/** Runs the jobs a few at a time. More than that and Chrome gets too slow for the results to mean anything. */
export const runJobs = async (jobs, atOnce = 6) => {
  let next = 0;
  const worker = async () => {
    while (next < jobs.length) {
      const job = jobs[next++];
      const opened = [];
      await windows.run(opened, job);
      await Promise.all(opened.map(window => window.close()));
    }
  };
  await Promise.all(Array.from({ length: atOnce }, worker));
};

let n = 0;
const uuid = () => {
  n++;
  return '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
};
const stamp = () => new Date(Date.UTC(2026, 0, 1) + n * 1000).toISOString();
export const task = o => ({
  id: uuid(),
  user_id: UID,
  title: 'Task',
  day_key: 'Monday',
  week_key: '',
  time: null,
  completed: false,
  recurring: 'none',
  copied_to_week: null,
  created_at: stamp(),
  updated_at: stamp(),
  ...o,
});
export const goal = o => ({
  id: uuid(),
  user_id: UID,
  title: 'Goal',
  description: null,
  target_value: 5,
  current_value: 0,
  unit: 'times',
  allow_exceed_target: false,
  created_at: stamp(),
  updated_at: stamp(),
  ...o,
});
export const event = o => ({
  id: uuid(),
  user_id: UID,
  date_iso: '2026-01-01',
  time: null,
  title: 'Event',
  description: null,
  category: 'personal',
  created_at: stamp(),
  updated_at: stamp(),
  ...o,
});
/** What the made-up server holds. `log` lists every request; `rule` can make one misbehave. */
export function db(seed = {}) {
  return {
    planner_tasks: [],
    goals: [],
    events: [],
    profiles: [{ id: uuid(), user_id: UID, email: 'alex@example.com', name: 'Alex' }],
    log: [],
    rule: null,
    ...seed,
  };
}
/**
 * Answers every request to Supabase from `d`. `d.rule(request)` may return { delay }, { hang: true },
 * { fail: true } (never arrives) or { failAfter: true } (saved, but the answer is lost).
 */
export async function mock(ctx, d) {
  const cors = {
    'access-control-allow-origin': '*',
    'access-control-allow-headers': '*',
    'access-control-allow-methods': '*',
    'access-control-expose-headers': '*',
  };
  await ctx.route(HOST + '/**', async route => {
    const q = route.request();
    const u = new URL(q.url());
    const m = q.method();
    if (m === 'OPTIONS') return route.fulfill({ status: 200, headers: cors });
    const json = (body, status = 200) =>
      route
        .fulfill({
          status,
          headers: { ...cors, 'content-type': 'application/json' },
          body: body === null ? '' : JSON.stringify(body),
        })
        .catch(() => {});
    const table = u.pathname.replace('/rest/v1/', '');
    const body = q.postData() ? JSON.parse(q.postData()) : null;
    const info = { m, table, body, url: u };
    d.log.push(info);
    const rule = d.rule?.(info) ?? {};
    if (rule.fail) return route.abort().catch(() => {});
    if (rule.hang) return;
    const single = (q.headers()['accept'] ?? '').includes('vnd.pgrst.object');
    let out,
      status = 200;
    if (u.pathname === '/auth/v1/user')
      out = m === 'PUT' ? { ...session().user, user_metadata: { name: 'Alex', ...body.data } } : session().user;
    else if (u.pathname.startsWith('/auth/v1/logout')) {
      out = null;
      status = 204;
    } else if (u.pathname.startsWith('/auth/v1/token')) out = session();
    else if (u.pathname.startsWith('/auth/v1/')) out = {};
    else if (table === 'rpc/carry_weekly_tasks') {
      const src = d.planner_tasks.filter(
        t => t.recurring === 'weekly' && t.week_key < body.target_week && !t.copied_to_week
      );
      src.forEach(t => {
        t.copied_to_week = body.target_week;
        d.planner_tasks.push(
          task({ ...t, id: uuid(), week_key: body.target_week, completed: false, copied_to_week: null })
        );
      });
      out = src.length;
    } else if (table === 'rpc/delete_my_account') {
      out = null;
      status = 204;
    } else {
      const rows = d[table];
      const eq = [...u.searchParams].filter(([, v]) => /^eq\./.test(v));
      const hit = r => eq.every(([k, v]) => String(r[k]) === v.slice(3));
      if (m === 'GET') {
        out = structuredClone(rows.filter(hit));
        const o = (u.searchParams.get('order') ?? '')
          .split(',')
          .filter(Boolean)
          .map(x => x.split('.')[0]);
        out.sort((a, b) => {
          for (const k of o) {
            if (a[k] < b[k]) return -1;
            if (a[k] > b[k]) return 1;
          }
          return 0;
        });
        const off = +(u.searchParams.get('offset') ?? 0),
          lim = +(u.searchParams.get('limit') ?? 1000);
        out = out.slice(off, off + Math.min(lim, 1000));
      } else if (m === 'POST') {
        const make = { planner_tasks: task, goals: goal, events: event }[table] ?? (x => ({ id: uuid(), ...x }));
        const upsert = (q.headers()['prefer'] ?? '').includes('resolution=merge-duplicates');
        const key = u.searchParams.get('on_conflict') ?? 'id';
        out = [];
        status = 201;
        for (const b of Array.isArray(body) ? body : [body]) {
          const old = b[key] !== undefined && rows.find(r => r[key] === b[key]);
          if (old && !upsert) {
            out = { code: '23505', message: 'duplicate key' };
            status = 409;
            break;
          }
          if (old) {
            Object.assign(old, b, { updated_at: stamp() });
            out.push(old);
          } else {
            const row = make(b);
            rows.push(row);
            out.push(row);
          }
        }
        out = structuredClone(out);
      } else if (m === 'PATCH') {
        const h = rows.filter(hit);
        h.forEach(r => Object.assign(r, body, { updated_at: stamp() }));
        out = structuredClone(h);
      } else if (m === 'DELETE') {
        d[table] = rows.filter(r => !hit(r));
        out = null;
        status = 204;
      }
      if (single && Array.isArray(out)) {
        if (out.length === 1) out = out[0];
        else {
          status = 406;
          out = { code: 'PGRST116', message: 'no rows' };
        }
      }
    }
    if (rule.delay) await new Promise(r => setTimeout(r, rule.delay));
    if (rule.failAfter) return route.abort().catch(() => {});
    return json(out, status);
  });
}
export const session = () => ({
  access_token:
    'x.' +
    Buffer.from(JSON.stringify({ sub: UID, exp: 4102444800, role: 'authenticated' })).toString('base64url') +
    '.y',
  refresh_token: 'r',
  token_type: 'bearer',
  expires_in: 3600,
  expires_at: 4102444800,
  user: {
    id: UID,
    aud: 'authenticated',
    role: 'authenticated',
    email: 'alex@example.com',
    created_at: '2026-01-01T00:00:00Z',
    app_metadata: {},
    user_metadata: { name: 'Alex' },
    identities: [],
  },
});
/** Opens one page in a browser window of its own, signed in, on the made-up server `d`. */
export async function open(
  d,
  { page = '/app/planner', theme = 'light', now = NOW, signedIn = true, ctx: c = {}, compact } = {}
) {
  const ctx = await site.browser.newContext({ viewport: { width: 1440, height: 900 }, ...c });
  windows.getStore()?.push(ctx);
  await mock(ctx, d);
  await ctx.addInitScript(
    ([s, theme, compact]) => {
      if (s && !localStorage.getItem('__seeded')) {
        localStorage.setItem('sb-example-auth-token', s);
        localStorage.setItem('__seeded', '1');
      }
      if (theme && !localStorage.getItem('journeyset:v1:theme'))
        localStorage.setItem('journeyset:v1:theme', JSON.stringify(theme));
      if (compact) localStorage.setItem('journeyset_compact_mode', 'true');
    },
    [signedIn ? JSON.stringify(session()) : null, theme, compact]
  );
  const p = await ctx.newPage();
  p.errors = [];
  p.on('pageerror', e => p.errors.push('pageerror ' + e.message));
  p.on('console', m => {
    if (m.type() === 'error') p.errors.push(m.text());
  });
  await p.clock.install({ time: new Date(now) });
  await p.goto(site.url + page);
  return p;
}

const checks = [];

/** Adds a check. It passes when `fn` returns true; anything else is printed as the reason. */
export const check = (name, fn) => checks.push([name, fn]);

/** Runs the checks whose name contains `only`, six at a time. Returns how many failed. */
export const runChecks = async (only = '') => {
  const list = checks.filter(([name]) => name.includes(only));
  let failed = 0;
  await runJobs(
    list.map(([name, fn]) => async () => {
      const late = sleep(45000).then(() => 'took over 45 seconds');
      const result = await Promise.race([fn(), late]).catch(error => error.message);
      if (result !== true) failed += 1;
      console.log(result === true ? `PASS ${name}` : `FAIL ${name}: ${JSON.stringify(result)}`);
    })
  );
  console.log(`${list.length - failed} of ${list.length} passed`);
  return failed;
};
