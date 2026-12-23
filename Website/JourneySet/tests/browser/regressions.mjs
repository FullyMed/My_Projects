// Bugs that were fixed, so they can't come back.
import { check, db, event, open, phone, sleep, task, until, W } from './harness.mjs';

const active = p =>
  p.evaluate(() => {
    const e = document.activeElement;
    return e.tagName + (e.closest('[role=dialog],[role=alertdialog]') ? ' in dialog' : '');
  });

check('dialog: Escape works after a click on blank space inside it', async () => {
  const p = await open(db(), { page: '/app/calendar' });
  await p.getByRole('button', { name: /December 23/ }).click();
  await p.getByRole('dialog').locator('h3').click();
  await p.keyboard.press('Escape');
  await sleep(200);
  return (await p.getByRole('dialog').count()) === 0 || 'still open, focus on ' + (await active(p));
});
check('dialog: Tab stays inside after a click on blank space', async () => {
  const p = await open(db(), { page: '/app/calendar' });
  await p.getByRole('button', { name: /December 23/ }).click();
  await p.getByRole('dialog').locator('h3').click();
  await p.keyboard.press('Tab');
  const a = await active(p);
  if (!a.includes('in dialog')) return a;
  await p.getByRole('dialog').locator('h3').click();
  await p.keyboard.press('Shift+Tab');
  const c = await active(p);
  return c.includes('in dialog') || c;
});
const ime = (p, sel) =>
  p.locator(sel).evaluate(e => {
    e.focus();
    e.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', isComposing: true, keyCode: 229, bubbles: true, cancelable: true })
    );
  });
check('IME: Enter while composing does not add a planner task', async () => {
  const d = db();
  const p = await open(d);
  await p.getByLabel('Task title').fill('買牛');
  await p.getByLabel('Day', { exact: true }).selectOption('Monday');
  await ime(p, '[aria-label="Task title"]');
  await sleep(300);
  return d.planner_tasks.length === 0 || 'saved ' + d.planner_tasks[0].title;
});
check('IME: Enter while composing does not save an event', async () => {
  const d = db();
  const p = await open(d, { page: '/app/calendar' });
  await p.getByRole('button', { name: /December 23/ }).click();
  await p.fill('#event-title', '開會');
  await ime(p, '#event-title');
  await sleep(300);
  return d.events.length === 0 || 'saved';
});
check('goal form: Enter adds the goal', async () => {
  const d = db();
  const p = await open(d, { page: '/app/goals' });
  await p.getByLabel('Goal', { exact: true }).fill('Run');
  await p.getByLabel('Target', { exact: true }).fill('5');
  await p.keyboard.press('Enter');
  await sleep(300);
  return d.goals.length === 1 || 'nothing added';
});
check('event: closing mid-save does not close the next dialog and lose its text', async () => {
  const d = db();
  d.rule = i => (i.m === 'POST' && i.table === 'events' ? { delay: 1200 } : null);
  const p = await open(d, { page: '/app/calendar' });
  await p.getByRole('button', { name: /December 23/ }).click();
  await p.fill('#event-title', 'One');
  await p.getByRole('dialog').getByRole('button', { name: 'Add event' }).click();
  await p
    .getByRole('dialog')
    .getByRole('button', { name: 'Cancel' })
    .click({ timeout: 800 })
    .catch(() => {});
  await sleep(150);
  if (await p.getByRole('dialog').count()) return true; // it refuses to close while saving
  await p.getByRole('button', { name: /December 24/ }).click();
  await p.fill('#event-title', 'Two typed');
  await sleep(1500);
  return (await p.locator('#event-title').count()) === 1 || 'second dialog vanished with its text';
});
check('event: a failed save after closing is not silent', async () => {
  const d = db();
  d.rule = i => (i.m === 'POST' && i.table === 'events' ? { delay: 700, failAfter: true } : null);
  const p = await open(d, { page: '/app/calendar' });
  await p.getByRole('button', { name: /December 23/ }).click();
  await p.fill('#event-title', 'One');
  await p.getByRole('dialog').getByRole('button', { name: 'Add event' }).click();
  await p
    .getByRole('dialog')
    .getByRole('button', { name: 'Cancel' })
    .click({ timeout: 800 })
    .catch(() => {});
  await sleep(1500);
  return (await p.getByRole('alert').count()) > 0 || 'no message at all';
});
check('writes give up when the server never answers', async () => {
  const d = db();
  d.rule = i => (i.m === 'POST' && i.table === 'planner_tasks' ? { hang: true } : null);
  const p = await open(d);
  await p.getByLabel('Task title').fill('X');
  await p.getByLabel('Day', { exact: true }).selectOption('Monday');
  await p.getByRole('button', { name: 'Add task' }).last().click();
  for (let i = 0; i < 30; i++) {
    await p.clock.runFor(1000);
    await sleep(20);
  }
  return (await p.getByRole('alert').count()) > 0 || 'spinner after 30s, no message';
});
check('planner: a task added while the week reloads stays on screen', async () => {
  const d = db({ planner_tasks: [task({ title: 'Old', week_key: W })] });
  let slow = false;
  const p = await open(d);
  await p.getByText('Old').waitFor();
  d.rule = i => (slow && i.m === 'GET' && i.table === 'planner_tasks' ? { delay: 1200 } : null);
  slow = true;
  await p.evaluate(() => window.dispatchEvent(new Event('online')));
  await sleep(300);
  await p.getByLabel('Task title').fill('Fresh');
  await p.getByLabel('Day', { exact: true }).selectOption('Tuesday');
  await p.getByRole('button', { name: 'Add task' }).last().click();
  await sleep(1800);
  return (
    (await p.getByText('Fresh').count()) === 1 ||
    'gone from the screen though saved: ' + d.planner_tasks.map(x => x.title)
  );
});
check('goals: a goal added while the page loads stays on screen', async () => {
  const d = db();
  d.rule = i => (i.m === 'GET' && i.table === 'goals' ? { delay: 1500 } : null);
  const p = await open(d, { page: '/app/goals' });
  await p.getByLabel('Goal', { exact: true }).fill('Fresh goal');
  await p.getByLabel('Target', { exact: true }).fill('5');
  await p.getByRole('button', { name: 'Add goal' }).click();
  await sleep(3600);
  return (await p.getByText('Fresh goal').count()) === 1 || 'missing';
});
check('midnight: today moves on in an open tab', async () => {
  const p = await open(db(), { now: '2026-12-23T23:58:00' });
  await p.locator('[aria-current=date]').waitFor();
  await p.clock.fastForward('05:00');
  await sleep(200);
  await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await sleep(200);
  const x = await p.locator('section[aria-current=date] h3').textContent();
  return x === 'Thursday' || 'still ' + x;
});
check("coming back to the tab shows another device's change", async () => {
  const d = db();
  const p = await open(d);
  await p.getByText('No tasks').first().waitFor();
  d.planner_tasks.push(task({ title: 'From phone', week_key: W }));
  await p.clock.fastForward('10:00');
  await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  return (await until(async () => (await p.getByText('From phone').count()) === 1)) || 'not shown';
});
const many = () => db({ events: ['A', 'B', 'C', 'D'].map(x => event({ title: 'Ev ' + x, date_iso: '2026-12-15' })) });
check('calendar: "+2 more" shows the day instead of a New event form', async () => {
  const p = await open(many(), { page: '/app/calendar' });
  await p.getByText('+2 more').click();
  await sleep(200);
  return (
    ((await p.getByRole('dialog').count()) === 0 && (await p.getByText('Ev D').count()) >= 1) ||
    'opened: ' +
      (await p
        .getByRole('dialog')
        .locator('h3')
        .textContent()
        .catch(() => 'nothing'))
  );
});
check('calendar on a phone: tapping a day with events shows them', async () => {
  const p = await open(many(), {
    page: '/app/calendar',
    ctx: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true },
  });
  await p.locator('.month-day', { hasText: '15' }).first().tap();
  await sleep(400);
  return (
    ((await p.getByRole('dialog').count()) === 0 && (await p.getByRole('heading', { name: 'Ev A' }).isVisible())) ||
    'New event form covers it'
  );
});
check('drawer: focus moves in and Tab stays in', async () => {
  const p = await open(db(), { ctx: phone });
  await p.getByRole('button', { name: 'Open menu' }).click();
  await sleep(400);
  const inside = () => p.evaluate(() => !!document.activeElement.closest('#app-sidebar'));
  if (!(await inside())) return 'focus stayed outside';
  for (let i = 0; i < 25; i++) {
    await p.keyboard.press('Tab');
    if (!(await inside())) return 'left after ' + (i + 1) + ' tabs';
  }
  return true;
});
check('drawer: the logo link closes it', async () => {
  const p = await open(db(), { ctx: phone });
  await p.getByRole('button', { name: 'Open menu' }).click();
  await sleep(400);
  await p.locator('#app-sidebar').getByRole('link', { name: 'JourneySet' }).click();
  await sleep(500);
  return (
    (await p.locator('#app-sidebar').getByRole('button', { name: 'Close menu' }).isVisible()) === false || 'still open'
  );
});
check('dialog: the page behind does not scroll', async () => {
  const p = await open(
    db({ planner_tasks: Array.from({ length: 30 }, (_, i) => task({ title: 'T' + i, week_key: W })) }),
    { ctx: phone }
  );
  await p.getByText('T0', { exact: true }).waitFor();
  await p.getByRole('button', { name: /^Edit/ }).first().click();
  await sleep(400);
  const y0 = await p.evaluate(() => scrollY);
  await p.mouse.move(200, 60);
  await p.mouse.wheel(0, 600);
  await sleep(300);
  const y1 = await p.evaluate(() => scrollY);
  return y0 === y1 || `scrolled ${y0} -> ${y1}`;
});
check('duplicate: a double click makes one copy', async () => {
  const d = db({ planner_tasks: [task({ title: 'Dup', week_key: W })] });
  d.rule = i => (i.m === 'POST' ? { delay: 300 } : null);
  const p = await open(d);
  await p.getByText('Dup').hover();
  await p.getByRole('button', { name: /^Duplicate/ }).dblclick();
  await sleep(900);
  return d.planner_tasks.length === 2 || d.planner_tasks.length - 1 + ' copies';
});
check('error banner goes away after the next save works', async () => {
  const d = db({ planner_tasks: [task({ title: 'E', week_key: W })] });
  let bad = true;
  d.rule = i => (bad && i.m === 'PATCH' ? { fail: true } : null);
  const p = await open(d);
  await p.getByRole('button', { name: /Mark/ }).click();
  await p.getByRole('alert').waitFor();
  bad = false;
  await p.getByRole('button', { name: /Mark/ }).click();
  await sleep(400);
  return (await p.getByRole('alert').count()) === 0 || 'banner still there';
});
check('edit task: a click on the backdrop closes it, like the other dialogs', async () => {
  const p = await open(db({ planner_tasks: [task({ title: 'E', week_key: W })] }));
  await p.getByText('E', { exact: true }).hover();
  await p.getByRole('button', { name: /^Edit/ }).click();
  await sleep(300);
  await p.mouse.click(20, 20);
  await sleep(200);
  return (await p.getByRole('dialog').count()) === 0 || 'still open';
});
check('quote: the same one all day', async () => {
  const p = await open(db());
  const seen = new Set();
  for (let i = 0; i < 6; i++) {
    seen.add(await p.locator('blockquote').textContent());
    await p.reload();
  }
  return seen.size === 1 || seen.size + ' different quotes in 6 reloads';
});
check('sign out: the button says it is working', async () => {
  const d = db();
  d.rule = i => (i.url.pathname.includes('logout') ? { hang: true } : null);
  const p = await open(d);
  const x = p.locator('#app-sidebar').getByRole('button', { name: /Sign/ });
  await x.click();
  await sleep(150);
  return (await x.isDisabled()) || 'no feedback';
});
