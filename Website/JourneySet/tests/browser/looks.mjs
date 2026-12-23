// Contrast, tap targets, sideways scrolling and console errors on every app screen and dialog,
// in all five themes, on a desktop and a phone, and at eight window widths.
import { db, event, goal, open, phone, runJobs, sleep, task, W } from './harness.mjs';

const themes = ['light', 'dark', 'sky', 'gold', 'forest'];
const seed = () =>
  db({
    planner_tasks: [
      ['Monday', 'Water the plants', null, true, 'weekly'],
      ['Wednesday', 'Call the dentist', '10:15', false],
      ['Wednesday', 'Gym', '18:00', true, 'weekly'],
      ['Thursday', 'Prepare slides for the quarterly review', '11:00', false],
    ].map(([day_key, title, time, completed, recurring = 'none']) =>
      task({ day_key, title, time, completed, recurring, week_key: W })
    ),
    goals: [
      goal({ title: 'Run', target_value: 12, current_value: 5 }),
      goal({ title: 'Read books', description: 'One a month', target_value: 5, current_value: 5 }),
      goal({
        title: 'Practise guitar',
        target_value: 300,
        current_value: 135,
        unit: 'minutes',
        allow_exceed_target: true,
      }),
    ],
    events: ['work', 'personal', 'health', 'social', 'other'].map((c, i) =>
      event({ title: 'Event ' + c, date_iso: i < 2 ? '2026-12-23' : '2026-12-1' + i, time: '10:00', category: c })
    ),
  });

/** Runs inside the page. */
const measure = () => {
  const lin = c => {
    c /= 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const L = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  const parse = c => {
    const m = c.match(/[\d.]+/g)?.map(Number) ?? [0, 0, 0, 0];
    return m.length < 4 ? [...m, 1] : m;
  };
  const over = (a, b) => (a[3] >= 1 ? a : [0, 1, 2].map(i => a[i] * a[3] + b[i] * (1 - a[3])).concat(1));
  const bg = e => {
    const st = [];
    for (let x = e; x; x = x.parentElement) {
      // A finished bead gets its colour from a layer under the check mark
      const c = parse(getComputedStyle(x, x.matches('.bead.is-full') ? '::before' : null).backgroundColor);
      if (c[3] > 0) st.push(c);
      if (c[3] >= 1) break;
      if (getComputedStyle(x).position === 'fixed' && c[3] === 0 && !x.parentElement) break;
    }
    let r = [255, 255, 255, 1];
    st.reverse().forEach(c => (r = over(c, r)));
    return r;
  };
  const scope = [...document.querySelectorAll('[role=dialog],[role=alertdialog]')].pop() ?? document.body;
  const bad = [];
  for (const e of scope.querySelectorAll('*')) {
    if (e.closest('option,.print-content,.theme-pane,[inert]')) continue;
    const cs = getComputedStyle(e);
    const r = e.getBoundingClientRect();
    if (!r.width || cs.visibility === 'hidden' || r.width <= 1) continue;
    let op = 1;
    for (let x = e; x; x = x.parentElement) op *= +getComputedStyle(x).opacity;
    if (op < 0.99) continue;
    const text = [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim());
    const isIcon = e.tagName === 'svg';
    if (text || isIcon) {
      if (e.closest('[disabled],[aria-disabled=true]')) continue;
      const B = bg(e);
      const c = over(parse(cs.color), B);
      const a = L(c),
        z = L(B);
      const k = (Math.max(a, z) + 0.05) / (Math.min(a, z) + 0.05);
      const need = isIcon || parseFloat(cs.fontSize) >= 24 ? 3 : 4.5;
      if (k < need) bad.push([k.toFixed(2), (e.textContent.trim() || e.outerHTML).slice(0, 40)].join(' '));
    }
  }
  const small = [];
  if (matchMedia('(pointer: coarse)').matches)
    for (const e of scope.querySelectorAll('button,a,select,input')) {
      const r = e.getBoundingClientRect();
      if (
        r.width > 1 &&
        getComputedStyle(e).visibility !== 'hidden' &&
        (r.height < 24 || r.width < 24) &&
        e.type !== 'checkbox'
      )
        small.push((e.ariaLabel || e.textContent).slice(0, 30) + ` ${r.width | 0}x${r.height | 0}`);
    }
  const wide =
    document.documentElement.scrollWidth > innerWidth
      ? [document.documentElement.scrollWidth + ' > ' + innerWidth]
      : [];
  return { bad: [...new Set(bad)], small, wide };
};

/** Returns how many screens have a problem. */
export const checkLooks = async () => {
  const report = [];
  const run = async (name, p) => {
    await sleep(350);
    const r = await p.evaluate(measure);
    if (r.bad.length || r.small.length || r.wide.length || p.errors.length)
      report.push(name + ' ' + JSON.stringify({ ...r, errors: p.errors }));
    count++;
  };
  let count = 0;
  const devices = { desk: { viewport: { width: 1440, height: 900 } }, phone };
  const jobs = themes.flatMap(th => Object.entries(devices).map(([k, c]) => [th, k, c]));
  const screens = jobs.map(([th, k, c]) => async () => {
    const g = (pg, ctx) => open(seed(), { page: '/app/' + pg, theme: th, ctx });
    let p = await g('planner', c);
    await p.getByText('Gym').first().waitFor();
    await run(`${th} ${k} planner`, p);
    if (k === 'desk') await p.getByText('Call the dentist').hover();
    await p.getByRole('button', { name: 'Edit "Call the dentist"' }).click();
    await run(`${th} ${k} edit task`, p);
    await p.keyboard.press('Escape');
    if (k === 'desk') await p.getByText('Call the dentist').hover();
    await p.getByRole('button', { name: 'Delete "Call the dentist"' }).click();
    await run(`${th} ${k} delete`, p);
    await p.keyboard.press('Escape');
    if (k === 'phone') {
      await p.getByRole('button', { name: 'Open menu' }).click();
      await run(`${th} drawer`, p);
    }
    p = await g('goals', c);
    await p.getByText('Read books').waitFor();
    await run(`${th} ${k} goals`, p);
    await p.getByRole('button', { name: 'Edit "Run"' }).click();
    await run(`${th} ${k} edit goal`, p);
    p = await g('calendar', c);
    await p.getByRole('heading', { name: 'Event work' }).waitFor();
    await run(`${th} ${k} calendar`, p);
    await p.getByRole('button', { name: 'Edit "Event work"' }).click();
    await run(`${th} ${k} event`, p);
    p = await g('settings', c);
    await p.getByRole('button', { name: 'Email me a link' }).click();
    await run(`${th} ${k} settings`, p);
    await p.getByRole('button', { name: 'Change name' }).click();
    await p.fill('#your-name', 'A');
    await p.keyboard.press('Enter');
    await run(`${th} ${k} name`, p);
    await p.keyboard.press('Escape');
    await p.getByRole('button', { name: 'Delete account' }).click();
    await run(`${th} ${k} account`, p);
  });
  const widths = [320, 375, 480, 768, 1023, 1024, 1280, 1920].map(width => async () => {
    for (const pg of ['planner', 'goals', 'calendar', 'settings']) {
      const p = await open(seed(), { page: '/app/' + pg, theme: 'light', ctx: { viewport: { width, height: 800 } } });
      await sleep(500);
      await run(`${width}px ${pg}`, p);
    }
  });
  await runJobs([...screens, ...widths]);
  report.forEach(x => console.log(x));
  console.log(count, 'screens,', report.length, 'with problems');
  return report.length;
};
