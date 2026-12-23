import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { load } from './load.mjs';

const [week, sorting, goals, text, saves, ids, timeout, quotes] = await Promise.all(
  [
    'src/utils/weekKey.ts',
    'src/utils/sorting.ts',
    'src/utils/goalProgress.ts',
    'src/utils/exportWeekText.ts',
    'src/utils/latestSave.ts',
    'src/utils/newId.ts',
    'src/utils/withTimeout.ts',
    'src/data/quotes.ts',
  ].map(load)
);

const wait = ms => new Promise(done => setTimeout(done, ms));
const localDate = d => [d.getFullYear(), d.getMonth() + 1, d.getDate()].join('-');

/** Runs `check` as if the computer were in each of these places. */
const inTimeZones = check => {
  const before = process.env.TZ;
  try {
    for (const zone of ['Asia/Taipei', 'America/Los_Angeles', 'Europe/London', 'America/Santiago', 'Pacific/Auckland']) {
      process.env.TZ = zone;
      check(zone);
    }
  } finally {
    if (before === undefined) delete process.env.TZ;
    else process.env.TZ = before;
  }
};

describe('week keys', () => {
  test('follow the ISO year around New Year', () => {
    assert.equal(week.dateToWeekKey(new Date(2026, 11, 23)), '2026-W52');
    assert.equal(week.dateToWeekKey(new Date(2027, 0, 3)), '2026-W53');
    assert.equal(week.dateToWeekKey(new Date(2027, 0, 4)), '2027-W01');
    assert.equal(week.dateToWeekKey(new Date(2024, 11, 30)), '2025-W01');
  });

  test('turn into the right Monday and back, for every week and in every time zone', () => {
    inTimeZones(zone => {
      for (let day = 0; day < 7 * 160; day += 7) {
        const monday = new Date(2025, 0, 6 + day);
        const key = week.dateToWeekKey(monday);
        assert.equal(localDate(week.weekKeyToMonday(key)), localDate(monday), `${key} in ${zone}`);
      }
    });
  });

  test('read as a range', () => {
    assert.equal(week.weekLabel('2026-W52'), 'Dec 21 to 27, 2026');
    assert.equal(week.weekLabel('2026-W53'), 'Dec 28 to Jan 3, 2027');
  });
});

describe('sorting', () => {
  test('puts the earliest first and no time last', () => {
    const list = [{ time: '14:00' }, {}, { time: '09:30' }].sort(sorting.byTime);
    assert.deepEqual(list.map(x => x.time), ['09:30', '14:00', undefined]);
  });

  test('puts the date before the time', () => {
    const list = [
      { dateISO: '2026-12-24', time: '08:00' },
      { dateISO: '2026-12-23' },
      { dateISO: '2026-12-23', time: '20:00' },
    ].sort(sorting.byDateThenTime);
    assert.deepEqual(list.map(x => `${x.dateISO} ${x.time}`), ['2026-12-23 20:00', '2026-12-23 undefined', '2026-12-24 08:00']);
  });
});

describe('goal progress', () => {
  const goal = (currentValue, targetValue, allowExceedTarget = false) => ({ currentValue, targetValue, allowExceedTarget });

  test('stops at 0 and at the target, unless it can go past', () => {
    assert.equal(goals.addProgress(goal(0, 5), -1), 0);
    assert.equal(goals.addProgress(goal(5, 5), 1), 5);
    assert.equal(goals.addProgress(goal(5, 5, true), 1), 6);
    assert.equal(goals.addProgress(goal(35, 40), 10), 40);
  });

  test('takes 1 off a goal that is already past its target', () => {
    assert.equal(goals.addProgress(goal(8, 5), -1), 7);
    assert.equal(goals.addProgress(goal(8, 5), 1), 8);
  });

  test('has no rounding dust', () => {
    assert.equal(goals.addProgress(goal(0.1, 5), 0.2), 0.3);
  });

  test('only a finished goal reads 100%', () => {
    assert.equal(goals.goalPercent(goal(299, 300)), 99);
    assert.equal(goals.goalPercent(goal(300, 300)), 100);
    assert.equal(goals.goalPercent(goal(8, 5)), 100);
    assert.equal(goals.goalPercent(goal(8, 5, true)), 160);
    assert.equal(goals.percent(0, 0), 0);
  });

  test('says where it is', () => {
    assert.equal(goals.goalStatus(goal(0, 5)), 'Not started');
    assert.equal(goals.goalStatus(goal(1, 5)), 'In progress');
    assert.equal(goals.goalStatus(goal(5, 5)), 'Completed');
  });
});

test('the text export has every day, in time order, and only that week', () => {
  const task = (title, dayKey, extra) => ({ title, dayKey, weekKey: '2026-W52', completed: false, recurring: 'none', ...extra });
  const out = text.weekAsText(
    [
      task('Gym', 'Monday', { time: '18:00', recurring: 'weekly' }),
      task('Call', 'Monday', { time: '09:00', completed: true }),
      task('Other week', 'Monday', { weekKey: '2026-W51' }),
    ],
    '2026-W52'
  );
  assert.match(out, /^Weekly plan, week of December 21, 2026 \(2026-W52\)\n/);
  assert.match(out, /Monday:\n {2}✓ Call \(09:00\)\n {2}○ Gym \(18:00\) \[weekly\]\n/);
  assert.match(out, /Sunday:\n {2}No tasks/);
  assert.doesNotMatch(out, /Other week/);
});

describe('saving quick changes', () => {
  test('one at a time, and the last value wins', async () => {
    const sent = [];
    let open = 0;
    const save = saves.createLatestSave(
      async (_id, value) => {
        open += 1;
        assert.equal(open, 1, 'two saves at once');
        await wait(5);
        open -= 1;
        sent.push(value);
        return true;
      },
      () => assert.fail('nothing to undo')
    );
    await Promise.all([save('a', 0, 1), save('a', 1, 2), save('a', 2, 3)]);
    assert.deepEqual(sent, [1, 3]);
  });

  test('a failure goes back to what the server has', async () => {
    const undone = [];
    let calls = 0;
    const save = saves.createLatestSave(
      async () => {
        await wait(5);
        calls += 1;
        return calls === 1;
      },
      (id, value) => undone.push([id, value])
    );
    const [first] = await Promise.all([save('a', 0, 1), save('a', 1, 2)]);
    assert.equal(first, false);
    assert.deepEqual(undone, [['a', 1]]);
  });

  test('two items do not wait for each other', async () => {
    const order = [];
    const save = saves.createLatestSave(
      async id => {
        await wait(id === 'slow' ? 40 : 1);
        order.push(id);
        return true;
      },
      () => undefined
    );
    await Promise.all([save('slow', 0, 1), save('fast', 0, 1)]);
    assert.deepEqual(order, ['fast', 'slow']);
  });
});

test('new ids are UUIDs, also where crypto.randomUUID is missing', () => {
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
  assert.match(ids.newId(), uuid);
  Object.defineProperty(crypto, 'randomUUID', { value: undefined, configurable: true });
  try {
    const made = new Set(Array.from({ length: 200 }, ids.newId));
    assert.equal(made.size, 200);
    made.forEach(id => assert.match(id, uuid));
  } finally {
    delete crypto.randomUUID;
  }
});

test('withTimeout gives up, and passes everything else on', async () => {
  await assert.rejects(timeout.withTimeout(new Promise(() => undefined), 5), /Timed out/);
  assert.equal(await timeout.withTimeout(Promise.resolve(7), 50), 7);
  await assert.rejects(timeout.withTimeout(Promise.reject(new Error('no')), 50), /no/);
});

test('the quote stays the same all day, changes the next day, and the button never repeats it', () => {
  const at = (month, day, hour) => quotes.quoteOfTheDay(new Date(2026, month, day, hour));
  assert.equal(at(11, 23, 0), at(11, 23, 23));
  for (let day = 1; day < 366; day++) assert.notEqual(at(0, day, 9), at(0, day + 1, 9));
  for (const quote of quotes.quotes) assert.notEqual(quotes.anotherQuote(quote), quote);
});

test('the CSP is the same in vercel.json and index.html', async () => {
  const { readFile } = await import('node:fs/promises');
  const read = name => readFile(new URL(`../${name}`, import.meta.url), 'utf8');
  const header = JSON.parse(await read('vercel.json')).headers[0].headers.find(h => h.key === 'Content-Security-Policy').value;
  const meta = (await read('index.html')).match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)[1];
  const rules = csp => csp.split(';').map(rule => rule.trim()).filter(Boolean);
  // A <meta> tag can't carry these two.
  const headerOnly = ["frame-ancestors 'none'", 'upgrade-insecure-requests'];
  assert.deepEqual(rules(header).filter(rule => !headerOnly.includes(rule)), rules(meta));
});

test('the forms and the database agree on the limits', async () => {
  const { readFile } = await import('node:fs/promises');
  const limits = await load('src/constants/limits.ts');
  const sql = await readFile(new URL('../supabase/migrations/20261223090000_rls_speed_and_limits.sql', import.meta.url), 'utf8');
  assert.equal(sql.match(/char_length\(title\) BETWEEN 1 AND (\d+)/g).length, 3);
  for (const [, max] of sql.matchAll(/char_length\(title\) BETWEEN 1 AND (\d+)/g)) assert.equal(+max, limits.MAX_TITLE);
  for (const [, max] of sql.matchAll(/char_length\(description\) <= (\d+)/g)) assert.equal(+max, limits.MAX_DESCRIPTION);
  assert.equal(+sql.match(/char_length\(name\) <= (\d+)/)[1], limits.MAX_NAME);
  for (const [, max] of sql.matchAll(/_value <= (\d+)/g)) assert.equal(+max, limits.MAX_GOAL_VALUE);
});
