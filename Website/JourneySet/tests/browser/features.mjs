// What each screen does, including when a save fails.
import { check, db, event, goal, open, phone, site, sleep, task, until, W } from './harness.mjs';
import fs from 'node:fs';
const clean = p => p.errors.length === 0 || p.errors.join(' | ');
const dlg = p => p.getByRole('dialog');

check('planner: add with Enter, day defaults to today, day stays, focus stays', async () => {
  const d = db();
  const p = await open(d);
  await p.getByLabel('Task title').fill('Gym');
  await p.keyboard.press('Enter');
  await p.getByText('Gym', { exact: true }).waitFor();
  const x = d.planner_tasks[0];
  if (x.day_key !== 'Wednesday' || x.week_key !== W) return x;
  if ((await p.getByLabel('Day', { exact: true }).inputValue()) !== 'Wednesday') return 'day reset';
  await p.keyboard.type('Two');
  await p.keyboard.press('Enter');
  await sleep(300);
  return (
    (d.planner_tasks.length === 2 && d.planner_tasks[1].title === 'Two' && clean(p)) ||
    d.planner_tasks.map(x => x.title)
  );
});
check('planner: blank title is refused', async () => {
  const d = db();
  const p = await open(d);
  await p.getByLabel('Task title').fill('   ');
  await p.keyboard.press('Enter');
  await sleep(300);
  return d.planner_tasks.length === 0;
});
check('planner: quick ticks end on the last value', async () => {
  const d = db({ planner_tasks: [task({ title: 'E', week_key: W })] });
  d.rule = i => (i.m === 'PATCH' ? { delay: 200 } : null);
  const p = await open(d);
  const x = p.getByRole('button', { name: /Mark/ });
  await x.click();
  await x.click();
  await x.click();
  // Two saves of 200 ms: the first tick, then only the last one
  await until(() => d.log.filter(i => i.m === 'PATCH').length === 2);
  await sleep(600);
  return d.planner_tasks[0].completed === true && (await x.getAttribute('aria-label')).includes('as not completed');
});
check('planner: a tick that cannot be saved goes back', async () => {
  const d = db({ planner_tasks: [task({ title: 'E', week_key: W })] });
  d.rule = i => (i.m === 'PATCH' ? { fail: true } : null);
  const p = await open(d);
  const x = p.getByRole('button', { name: /Mark/ });
  const n0 = await x.getAttribute('aria-label');
  await x.click();
  await p.getByRole('alert').waitFor();
  return (await x.getAttribute('aria-label')) === n0 || 'stays ticked';
});
check('planner: move a task to next week', async () => {
  const d = db({ planner_tasks: [task({ title: 'Mover', week_key: W, time: '09:00' })] });
  const p = await open(d);
  await p.getByText('Mover').hover();
  await p.getByRole('button', { name: 'Edit "Mover"' }).click();
  await p.locator('#task-week').selectOption({ index: 1 });
  await dlg(p).getByRole('button', { name: 'Save' }).click();
  await until(async () => (await dlg(p).count()) === 0);
  if (d.planner_tasks[0].week_key !== '2026-W53' || d.planner_tasks[0].time !== '09:00') return d.planner_tasks[0];
  if (await p.getByText('Mover').count()) return 'still shown';
  await p.getByRole('button', { name: /Next week/ }).click();
  return ((await until(async () => (await p.getByText('Mover').count()) === 1)) && clean(p)) || 'not in next week';
});
check('planner: edit clears the time', async () => {
  const d = db({ planner_tasks: [task({ title: 'E1', week_key: W, time: '09:00' })] });
  const p = await open(d);
  await p.getByText('E1').hover();
  await p.getByRole('button', { name: 'Edit "E1"' }).click();
  await p.fill('#task-time', '');
  await p.keyboard.press('Enter');
  await sleep(400);
  if (await dlg(p).count()) await dlg(p).getByRole('button', { name: 'Save' }).click();
  await sleep(300);
  return d.planner_tasks[0].time === null || d.planner_tasks[0].time;
});
check('planner: delete asks first, Escape cancels, confirm deletes', async () => {
  const d = db({ planner_tasks: [task({ title: 'E1', week_key: W })] });
  const p = await open(d);
  await p.getByText('E1').hover();
  await p.getByRole('button', { name: 'Delete "E1"' }).click();
  await p.keyboard.press('Escape');
  await sleep(200);
  if ((await p.getByRole('alertdialog').count()) || d.planner_tasks.length !== 1) return 'escape';
  await p.getByText('E1').hover();
  await p.getByRole('button', { name: 'Delete "E1"' }).click();
  await p.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click();
  await sleep(400);
  return d.planner_tasks.length === 0 && (await p.getByRole('alertdialog').count()) === 0 && clean(p);
});
check('planner: a failed delete keeps the dialog and says so', async () => {
  const d = db({ planner_tasks: [task({ title: 'E1', week_key: W })] });
  d.rule = i => (i.m === 'DELETE' ? { fail: true } : null);
  const p = await open(d);
  await p.getByText('E1').hover();
  await p.getByRole('button', { name: 'Delete "E1"' }).click();
  await p.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click();
  await sleep(400);
  return (
    (await p.getByRole('alertdialog').getByRole('alert').count()) === 1 &&
    (await p.getByText('E1', { exact: true }).count()) === 1
  );
});
check('planner: weekly tasks are carried once', async () => {
  const d = db({ planner_tasks: [task({ title: 'Weekly', week_key: '2026-W51', recurring: 'weekly' })] });
  const p = await open(d);
  await p.locator('.task-title', { hasText: 'Weekly' }).waitFor();
  await p.reload();
  await sleep(500);
  return d.planner_tasks.filter(x => x.week_key === W).length === 1;
});
check('retry after a lost answer does not make a second task', async () => {
  const d = db();
  let bad = true;
  d.rule = i => (bad && i.m === 'POST' && i.table === 'planner_tasks' ? { failAfter: true } : null);
  const p = await open(d);
  await p.getByLabel('Task title').fill('Once');
  await p.keyboard.press('Enter');
  await p.getByRole('alert').waitFor();
  bad = false;
  await p.keyboard.press('Enter');
  await sleep(500);
  return (
    (d.planner_tasks.length === 1 && (await p.getByText('Once', { exact: true }).count()) === 1) ||
    d.planner_tasks.length
  );
});
check('goals: +1, +10, limit, reached, reset, edit', async () => {
  const d = db({ goals: [goal({ title: 'Read', target_value: 40, current_value: 25 })] });
  const p = await open(d, { page: '/app/goals' });
  await p.getByRole('button', { name: 'Add 10 to "Read"' }).click();
  await p.getByRole('button', { name: 'Add 1 to "Read"' }).click();
  await sleep(300);
  if (d.goals[0].current_value !== 36) return d.goals[0].current_value;
  await p.getByRole('button', { name: 'Add 10 to "Read"' }).click();
  await sleep(300);
  if (d.goals[0].current_value !== 40) return 'over ' + d.goals[0].current_value;
  if (!(await p.locator('.goal-beads.is-reached').count())) return 'no wave';
  if (!(await p.getByText('Completed, 100%').count())) return 'status';
  await p.getByRole('button', { name: 'Reset the progress of "Read"' }).click();
  await p.getByRole('alertdialog').getByRole('button', { name: 'Reset' }).click();
  await sleep(300);
  if (d.goals[0].current_value !== 0) return 'reset';
  await p.getByRole('button', { name: 'Edit "Read"' }).click();
  await p.fill('#goal-title', 'Read more');
  await p.fill('#goal-target', '12.5');
  await dlg(p).getByRole('button', { name: 'Save' }).click();
  await sleep(300);
  return (
    (d.goals[0].title === 'Read more' &&
      d.goals[0].target_value === 12.5 &&
      (await dlg(p).count()) === 0 &&
      clean(p)) ||
    d.goals[0]
  );
});
check('goals: five fast +1 clicks add five', async () => {
  const d = db({ goals: [goal({ title: 'G', target_value: 10 })] });
  d.rule = i => (i.m === 'PATCH' ? { delay: 150 } : null);
  const p = await open(d, { page: '/app/goals' });
  const x = p.getByRole('button', { name: 'Add 1 to "G"' });
  for (let i = 0; i < 5; i++) await x.click();
  await sleep(1300);
  return d.goals[0].current_value === 5 || d.goals[0].current_value;
});
check('goals: a failed +1 goes back and says so', async () => {
  const d = db({ goals: [goal({ title: 'G', target_value: 10, current_value: 3 })] });
  d.rule = i => (i.m === 'PATCH' ? { fail: true } : null);
  const p = await open(d, { page: '/app/goals' });
  await p.getByRole('button', { name: 'Add 1 to "G"' }).click();
  await p.getByRole('alert').waitFor();
  return (await p.getByText('3 / 10 times').count()) === 1;
});
check('goals: target 0 is refused', async () => {
  const d = db();
  const p = await open(d, { page: '/app/goals' });
  await p.getByLabel('Goal', { exact: true }).fill('Z');
  await p.getByLabel('Target', { exact: true }).fill('0');
  await p.keyboard.press('Enter');
  await sleep(300);
  return d.goals.length === 0 && (await p.getByRole('alert').count()) === 1;
});
check('goals: delete', async () => {
  const d = db({ goals: [goal({ title: 'G' })] });
  const p = await open(d, { page: '/app/goals' });
  await p.getByRole('button', { name: 'Delete "G"' }).click();
  await p.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click();
  await sleep(300);
  return d.goals.length === 0 && (await p.getByText('No goals yet').count()) === 1;
});
check('calendar: today selected first, add, edit date moves month, delete from dialog', async () => {
  const d = db();
  const p = await open(d, { page: '/app/calendar' });
  await p.getByRole('heading', { name: 'Wednesday, Dec 23' }).waitFor();
  await p.locator('section').getByRole('button', { name: 'Add event' }).click();
  await p.fill('#event-title', 'Dentist');
  await p.fill('#event-time', '14:30');
  await dlg(p).getByRole('button', { name: 'Add event' }).click();
  await until(async () => (await dlg(p).count()) === 0);
  if (d.events[0]?.date_iso !== '2026-12-23') return d.events;
  await p.getByRole('button', { name: 'Edit "Dentist"' }).click();
  await p.fill('#event-date', '2027-01-05');
  await dlg(p).getByRole('button', { name: /Save/ }).click();
  await until(async () => (await dlg(p).count()) === 0);
  if (d.events[0].date_iso !== '2027-01-05' || d.events[0].time !== '14:30') return d.events[0];
  if (!(await p.getByRole('heading', { name: /January 2027/ }).count())) return 'month did not move';
  await p.getByRole('button', { name: 'Edit "Dentist"' }).click();
  await dlg(p)
    .getByRole('button', { name: /Delete/ })
    .click();
  await p.keyboard.press('Escape');
  await sleep(200);
  if (!(await dlg(p).count())) return 'escape closed both';
  await dlg(p)
    .getByRole('button', { name: /Delete/ })
    .click();
  await p.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click();
  await sleep(400);
  return d.events.length === 0 && (await dlg(p).count()) === 0 && clean(p);
});
check('calendar: This month selects today; search and clear', async () => {
  const p = await open(db({ events: [event({ title: 'Party', date_iso: '2026-11-02' })] }), { page: '/app/calendar' });
  await p.getByRole('button', { name: /Previous month/ }).click();
  await p.getByRole('button', { name: 'This month' }).click();
  if (!(await p.getByRole('heading', { name: 'Wednesday, Dec 23' }).count())) return 'today';
  await p.getByPlaceholder(/Search/).fill('par');
  if (!(await p.getByRole('heading', { name: 'Results (1)' }).count())) return 'search';
  await p.getByRole('button', { name: 'Clear search' }).click();
  return (await p.getByRole('heading', { name: 'Wednesday, Dec 23' }).count()) === 1;
});
check('settings: change the name', async () => {
  const d = db();
  const p = await open(d, { page: '/app/settings' });
  await p.getByRole('button', { name: 'Change name' }).click();
  await p.fill('#your-name', 'A');
  await p.keyboard.press('Enter');
  await sleep(200);
  if (!(await dlg(p).getByRole('alert').count())) return 'short name accepted';
  await p.fill('#your-name', 'Alexandra');
  await p.keyboard.press('Enter');
  await sleep(500);
  return (
    (d.profiles[0].name === 'Alexandra' &&
      (await p.getByText('Alexandra').count()) === 2 &&
      d.log.some(i => i.m === 'PUT' && i.body.data?.name === 'Alexandra') &&
      clean(p)) || [d.profiles, p.errors]
  );
});
check('settings: email me a link', async () => {
  const d = db();
  const p = await open(d, { page: '/app/settings' });
  await p.getByRole('button', { name: 'Email me a link' }).click();
  await sleep(400);
  return (
    d.log.some(i => i.url.pathname.endsWith('/recover')) &&
    (await p.getByText(/We sent a link to alex/).count()) === 1 &&
    clean(p)
  );
});
check('settings: download my data', async () => {
  const d = db({
    planner_tasks: [task({ title: 'T', week_key: W }), task({ title: 'Old', week_key: '2026-W01' })],
    goals: [goal({ title: 'G' })],
    events: [event({ title: 'V' })],
  });
  const p = await open(d, { page: '/app/settings' });
  const [f] = await Promise.all([
    p.waitForEvent('download'),
    p.getByRole('button', { name: 'Download my data' }).click(),
  ]);
  const x = JSON.parse(fs.readFileSync(await f.path(), 'utf8'));
  return (
    (f.suggestedFilename() === 'journeyset-2026-12-23.json' &&
      x.tasks.length === 2 &&
      x.goals.length === 1 &&
      x.events.length === 1 &&
      x.email === 'alex@example.com') || [f.suggestedFilename(), x]
  );
});
check('settings: a failed download says so', async () => {
  const d = db();
  d.rule = i => (i.table === 'goals' ? { fail: true } : null);
  const p = await open(d, { page: '/app/settings' });
  await p.getByRole('button', { name: 'Download my data' }).click();
  await sleep(700);
  return (await p.getByText(/We couldn't get your data/).count()) === 1;
});
check('settings: clear the offline copy', async () => {
  const p = await open(db({ goals: [goal({ title: 'G' })] }), { page: '/app/goals' });
  await p.getByRole('heading', { name: 'G', exact: true }).waitFor();
  await p.getByRole('link', { name: 'Settings' }).click();
  await p.getByRole('button', { name: 'Clear offline copy' }).click();
  await p.getByRole('alertdialog').getByRole('button', { name: 'Clear' }).click();
  await sleep(300);
  return (
    (await p.evaluate(() => Object.keys(localStorage).filter(k => /:(goals|planner|events):/.test(k)).length)) === 0 &&
    (await p.getByRole('alertdialog').count()) === 0
  );
});
check('settings: delete the account needs the email', async () => {
  const d = db();
  const p = await open(d, { page: '/app/settings' });
  await p.getByRole('button', { name: 'Delete account' }).click();
  const x = p.getByRole('alertdialog');
  await p.fill('#delete-confirm-email', 'nope@example.com');
  if (await x.getByRole('button', { name: 'Delete account' }).isEnabled()) return 'enabled';
  await p.keyboard.press('Enter');
  await sleep(200);
  if (d.log.some(i => i.table.includes('delete_my'))) return 'enter deleted';
  await p.fill('#delete-confirm-email', 'ALEX@example.com');
  await p.keyboard.press('Enter');
  await p.waitForURL(u => u.pathname === '/');
  return (
    d.log.some(i => i.table.includes('delete_my')) &&
    (await p.evaluate(() => localStorage.getItem('sb-example-auth-token'))) === null
  );
});
check('sign out clears the data; the other tab signs out too, also offline', async () => {
  const d = db({ goals: [goal({ title: 'G' })] });
  const p = await open(d, { page: '/app/goals' });
  await p.getByRole('heading', { name: 'G', exact: true }).waitFor();
  const p2 = await p.context().newPage();
  await p2.goto(site.url + '/app/planner');
  await p2.locator('#app-sidebar').waitFor();
  d.rule = i => (i.url.pathname.includes('logout') ? { fail: true } : null);
  await p.locator('#app-sidebar').getByRole('button', { name: 'Sign out' }).click();
  await p.waitForURL(u => u.pathname === '/', { timeout: 15000 });
  await sleep(600);
  const left = await p.evaluate(() => Object.keys(localStorage).filter(k => /sb-|:planner:|:goals:|:events:/.test(k)));
  return (left.length === 0 && new URL(p2.url()).pathname === '/') || [left, p2.url()];
});
check('an answer after sign-out does not put data back', async () => {
  const d = db({ goals: [goal({ title: 'G' })] });
  d.rule = i => (i.table === 'goals' ? { delay: 2500 } : null);
  const p = await open(d, { page: '/app/goals' });
  await sleep(400);
  await p.locator('#app-sidebar').getByRole('button', { name: 'Sign out' }).click();
  await sleep(3500);
  return (await p.evaluate(() => Object.keys(localStorage).filter(k => /:goals:/.test(k)).length)) === 0;
});
check('sign-in gives up when the server never answers', async () => {
  const d = db();
  d.rule = i => (i.url.pathname.includes('/token') ? { hang: true } : null);
  const p = await open(d, { page: '/', signedIn: false });
  await p
    .getByRole('button', { name: /^Sign in/ })
    .first()
    .click();
  await p.fill('#email-input', 'a@example.com');
  await p.fill('#password-input', 'x12345678');
  await p.keyboard.press('Enter');
  for (let i = 0; i < 20; i++) {
    await p.clock.runFor(1000);
    await sleep(20);
  }
  return (await dlg(p).getByRole('alert').textContent()).includes("couldn't reach the server");
});
check('offline: the page shows the copy and a notice', async () => {
  const d = db({ planner_tasks: [task({ title: 'Kept', week_key: W })] });
  const p = await open(d);
  await p.getByText('Kept').waitFor();
  d.rule = () => ({ fail: true });
  await p.reload();
  await p.getByText('Kept').waitFor();
  return (await p.getByRole('button', { name: 'Try again' }).count()) === 1;
});
check('drawer on a phone keeps its words in compact mode and closes when the window gets wide', async () => {
  const p = await open(db(), { ctx: phone, compact: true });
  await p.getByRole('button', { name: 'Open menu' }).click();
  await sleep(400);
  if (!(await p.locator('#app-sidebar').getByText('Goal tracker').isVisible())) return 'icons only';
  if (!(await p.evaluate(() => document.querySelector('#main').closest('[inert]') !== null))) return 'page not inert';
  const locked = () => p.evaluate(() => document.documentElement.classList.contains('dialog-open'));
  await p.setViewportSize({ width: 1200, height: 800 });
  if (!(await until(async () => !(await locked())))) return 'still open when wide';
  await p.setViewportSize({ width: 390, height: 844 });
  const close = p.locator('#app-sidebar').getByRole('button', { name: 'Close menu' });
  return ((await until(async () => !(await close.isVisible()))) && !(await locked())) || 'opened again';
});
check('drawer: Escape gives the focus back; the sticky header stays put', async () => {
  const p = await open(
    db({ planner_tasks: Array.from({ length: 30 }, (_, i) => task({ title: 'T' + i, week_key: W })) }),
    { ctx: phone }
  );
  await p.getByText('T9', { exact: true }).waitFor();
  await p.evaluate(() => scrollTo(0, 500));
  await p.getByRole('button', { name: 'Open menu' }).click();
  await sleep(400);
  await sleep(0);
  const top = await p.evaluate(() => [document.querySelector('header.land-nav').getBoundingClientRect().top, scrollY]);
  await p.keyboard.press('Escape');
  await sleep(300);
  return (
    (top[0] === 0 &&
      top[1] === 500 &&
      (await p.evaluate(() => document.activeElement.getAttribute('aria-label'))) === 'Open menu') ||
    top
  );
});
for (const [name, page, seed, text] of [
  ['planner', 'planner', { planner_tasks: [task({ title: 'PrintMe', week_key: W, completed: true })] }, 'PrintMe'],
  ['goals', 'goals', { goals: [goal({ title: 'PrintMe', target_value: 3, current_value: 1 })] }, '33%'],
  ['calendar', 'calendar', { events: [event({ title: 'PrintMe', date_iso: '2026-12-09' })] }, 'PrintMe'],
])
  check('print preview: ' + name, async () => {
    const p = await open(db(seed), { page: '/app/' + page });
    await p.getByRole('button', { name: 'Export' }).click();
    await p.getByRole('menuitem', { name: /Print/ }).click();
    await p.locator('.print-content').getByText(text).first().waitFor();
    await p.emulateMedia({ media: 'print' });
    const o = await p.evaluate(() => [
      getComputedStyle(document.documentElement).overflowY,
      getComputedStyle(document.querySelector('#root')).display,
    ]);
    await p.emulateMedia({ media: 'screen' });
    await p.keyboard.press('Escape');
    await sleep(200);
    return (
      (o[0] === 'visible' && o[1] === 'none' && (await p.locator('.print-content').count()) === 0 && clean(p)) || [
        o,
        p.errors,
      ]
    );
  });
check('text export', async () => {
  const p = await open(db({ planner_tasks: [task({ title: 'Txt', week_key: W })] }));
  await p.getByRole('button', { name: 'Export' }).click();
  const [f] = await Promise.all([p.waitForEvent('download'), p.getByRole('menuitem', { name: /text/ }).click()]);
  return fs.readFileSync(await f.path(), 'utf8').includes('Txt');
});
check('fonts come from our own site and nothing is blocked', async () => {
  const d = db();
  const p = await open(d, { page: '/', signedIn: false });
  const out = [];
  p.on('request', r => {
    if (!r.url().startsWith(site.url) && !r.url().startsWith('data:') && !r.url().startsWith('blob:'))
      out.push(r.url());
  });
  await p.reload();
  await sleep(1500);
  const ok = await p.evaluate(() =>
    document.fonts.ready.then(
      () =>
        ['800 40px "Funnel Display"', '500 16px "Plus Jakarta Sans"'].every(f => document.fonts.check(f)) &&
        [...document.fonts].filter(f => f.status === 'loaded').length
    )
  );
  return (ok >= 2 && out.length === 0 && clean(p)) || [ok, out, p.errors];
});
check('unknown /app page, legal pages, 404 and reset page load cleanly', async () => {
  const p = await open(db(), { page: '/app/nope' });
  await p.getByRole('heading').first().waitFor();
  for (const x of ['/terms', '/privacy', '/nope', '/reset-password']) {
    await p.goto(site.url + x);
    await p.getByRole('heading').first().waitFor();
  }
  return clean(p);
});
