import { uiSay, uiConfirm, uiPrompt } from './ui';
import { LocalNotifications } from '@capacitor/local-notifications';
import { all, batch, run, setting } from './db';

type Ctx = { esc: (s: unknown) => string; rs: (p: number) => string; now: () => string; refresh: () => Promise<void> };
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const date = (s: string) => new Date(s + 'T12:00');
const addDays = (s: string, n: number) => { const d = date(s); d.setDate(d.getDate() + n); return iso(d); };
// The salary day in a month; short months use their last day.
const onDay = (y: number, m: number, day: number) => iso(new Date(y, m, Math.min(day, new Date(y, m + 1, 0).getDate()), 12));
const nextMonth = (s: string, day: number) => onDay(date(s).getFullYear(), date(s).getMonth() + 1, day);
function nextSalary(s: string, day: number) {
  const same = onDay(date(s).getFullYear(), date(s).getMonth(), day);
  return same > s ? same : nextMonth(s, day);
}

export async function status(today: string) {
  const day = Number(await setting('salary_day') ?? 1);
  const budgets = await all(`SELECT b.*, c.name FROM budgets b LEFT JOIN categories c ON c.id=b.category_id ORDER BY b.category_id IS NOT NULL, b.start DESC`);
  const spends = await all(`SELECT type, amount, category_id, substr(date,1,10) d FROM transactions
    WHERE deleted=0 AND type IN('expense','fee','refund')`);
  return budgets.map((b) => {
    const spent = (from: string, to: string) => spends.filter((t) => t.d >= from && t.d <= to &&
      (!b.category_id || t.category_id === b.category_id))
      .reduce((s, t) => s + (t.type === 'refund' ? -t.amount : t.amount), 0);
    const ended = !!b.end && b.end < today;
    const last = ended ? b.end : today;
    let from: string = b.start;
    let next = nextSalary(from, day);
    let carry = 0;
    while (next <= last) {
      if (b.rollover) carry = Math.max(0, carry + b.amount - spent(from, addDays(next, -1)));
      from = next;
      next = nextSalary(from, day);
    }
    const to = b.end && b.end < next ? b.end : addDays(next, -1);
    const used = spent(from, to);
    const limit = b.amount + carry;
    const active = !ended && b.start <= today;
    const daysLeft = Math.round((date(to).getTime() - date(today).getTime()) / 86400000) + 1;
    return { ...b, from, to, used, limit, ended, active, day,
      safe: active ? Math.max(0, Math.floor((limit - used) / daysLeft)) : 0 };
  });
}

export async function summary(c: Ctx) {
  const today = c.now().slice(0, 10);
  const active = (await status(today)).filter((b) => b.active);
  const overall = active.find((b) => !b.category_id);
  const safe = overall ? overall.safe : active.reduce((s, b) => s + b.safe, 0);
  const alerts = active.filter((b) => b.used >= b.limit * 0.8).map((b) =>
    `⚠ ${c.esc(b.name ?? 'Overall')}: ${Math.round((b.used / b.limit) * 100)}% used`);
  const due = (await all('SELECT COUNT(*) n FROM recurring WHERE next<=?', [today]))[0].n;
  if (due) alerts.push(`${due} recurring payment(s) due: see Budget`);
  return [active.length ? `Safe to spend today: <b>${c.rs(safe)}</b>` : '', ...alerts].filter(Boolean).join('<br>');
}

async function remind(r: { id: number; name: string; next: string }) {
  const id = 100000 + r.id;
  await LocalNotifications.cancel({ notifications: [{ id }] });
  const at = new Date(r.next + 'T09:00');
  if (at < new Date() || (await LocalNotifications.requestPermissions()).display !== 'granted') return;
  await LocalNotifications.schedule({ notifications: [{ id, title: 'Payment due', body: r.name, schedule: { at } }] });
}

export async function budgetScreen(screen: HTMLElement, c: Ctx) {
  const today = c.now().slice(0, 10);
  const budgets = await status(today);
  const cats = await all('SELECT id, name FROM categories WHERE hidden=0 ORDER BY name');
  const recurring = await all('SELECT * FROM recurring ORDER BY next');
  const goals = await all('SELECT * FROM goals');
  const fund = (await all(`SELECT a.opening
    + COALESCE((SELECT SUM(amount) FROM transactions WHERE to_acc=3 AND deleted=0),0)
    - COALESCE((SELECT SUM(amount) FROM transactions WHERE from_acc=3 AND deleted=0),0) n FROM accounts a WHERE id=3`))[0].n;
  const options = cats.map((x) => `<option value="${x.id}">${c.esc(x.name)}</option>`).join('');
  const field = (id: string, label: string, type = 'text') =>
    `<label>${label}<input id="${id}" type="${type}" ${type === 'text' ? 'inputmode="decimal"' : ''}></label>`;

  const accs = await all('SELECT id, name FROM accounts WHERE COALESCE(hidden,0)=0');
  const live = budgets.filter((b) => b.active);
  const total = live.find((b) => !b.category_id)?.limit;
  const given = live.filter((b) => b.category_id).reduce((s, b) => s + b.limit, 0);
  screen.innerHTML = `
    <ul class="balances"><li>Total budget<b>${total ? c.rs(total) : 'Not set'}</b></li><li>In categories<b>${c.rs(given)}</b></li>
      ${total ? `<li>${total >= given ? 'Unassigned' : 'Over total'}<b>${c.rs(Math.abs(total - given))}</b></li>` : ''}</ul>
    ${recurring.filter((r) => r.next <= today).map((r) => `<div class="card">Due: <b>${c.esc(r.name)}</b> ${c.rs(r.amount)}
      <br><button data-pay="${r.id}">Record</button><button data-skip="${r.id}">Skip</button></div>`).join('')}
    ${budgets.map((b) => `<div class="card"><b>${c.esc(b.name ?? 'Overall')}</b>
      <small>${b.from} to ${b.to}${b.ended ? ' (ended)' : b.active ? '' : ' (not started)'}</small>
      <progress max="${b.limit}" value="${b.used}"></progress>
      ${c.rs(b.used)} of ${c.rs(b.limit)}, ${b.used > b.limit ? 'over by ' + c.rs(b.used - b.limit) : c.rs(b.limit - b.used) + ' left'}
      <br>${b.end && b.end <= today ? `<button data-copy="${b.id}">Copy to next month</button>` : `<button data-end="${b.id}">End today</button>`}
      <button data-remove="${b.id}">Delete</button></div>`).join('') || '<p>No budgets yet.</p>'}
    <details class="card" id="new"><summary>New budget</summary>
      <label>For<select id="cat"><option value="">Total (all spending)</option>${options}</select></label>
      <button id="newcat">+ New category</button>
      ${field('amount', 'Monthly amount')}${field('start', 'Start date', 'date')}${field('end', 'End date (optional)', 'date')}
      <label>Carry unused money forward<select id="roll"><option value="0">No</option><option value="1">Yes</option></select></label>
      <button class="primary" id="addBudget">Save budget</button></details>
    <details class="card"><summary>Recurring payments</summary>
      ${recurring.map((r) => `<small>${c.esc(r.name)}: ${c.rs(r.amount)}, next ${r.next}
        <button data-stop="${r.id}">Remove</button></small>`).join('')}
      <label>Name<input id="rname"></label>${field('ramount', 'Amount')}${field('rnext', 'Next due date', 'date')}
      <label>Category<select id="rcat">${options}</select></label>
      <label>Account<select id="racc">${accs.map((a) => `<option value="${a.id}">${c.esc(a.name)}</option>`).join('')}</select></label>
      <button class="primary" id="addRecurring">Save payment</button></details>
    <details class="card"><summary>Savings goals</summary>
      ${goals.map((g) => {
        const saved = g.name.toLowerCase() === 'emergency fund' ? fund : g.saved;
        return `<small>${c.esc(g.name)}: ${c.rs(saved)} of ${c.rs(g.target)}<progress max="${g.target}" value="${saved}"></progress></small>`;
      }).join('')}
      <label>Goal name<input id="gname" value="Emergency Fund"></label>${field('gtarget', 'Target')}
      ${field('gsaved', 'Saved so far (other goals)')}<button class="primary" id="addGoal">Save goal</button></details>`;

  const el = (id: string) => screen.querySelector<HTMLInputElement>('#' + id)!;
  const paisa = (id: string) => Math.round(Number(el(id).value.replace(/,/g, '')) * 100);
  const on = (sel: string, fn: (b: HTMLButtonElement) => unknown) =>
    screen.querySelectorAll<HTMLButtonElement>(sel).forEach((b) => (b.onclick = async () => { await fn(b); }));
  el('start').value = today;

  on('#newcat', async () => {
    const name = (await uiPrompt('Category name'))?.trim();
    if (!name) return;
    await run('INSERT OR IGNORE INTO categories(name) VALUES(?)', [name]);
    await c.refresh();
    document.querySelector<HTMLDetailsElement>('#new')!.open = true;
    const select = document.querySelector<HTMLSelectElement>('#cat')!;
    select.value = [...select.options].find((o) => o.text === name)?.value ?? '';
  });
  on('#addBudget', async () => {
    const [cat, start, end] = [el('cat').value || null, el('start').value, el('end').value || null];
    if (!(paisa('amount') > 0) || !start || (end && end < start)) return uiSay('Check the amount and dates.');
    if (budgets.some((b) => b.category_id === (cat && Number(cat)) && (!b.end || b.end >= start) && (!end || end >= b.start)))
      return uiSay('A budget for this already covers those dates. End it first.');
    await run('INSERT INTO budgets(category_id,amount,start,end,rollover) VALUES(?,?,?,?,?)',
      [cat, paisa('amount'), start, end, Number(el('roll').value)]);
    await c.refresh();
  });
  on('[data-end]', async (b) => {
    if (!await uiConfirm('End this budget today?')) return;
    await run('UPDATE budgets SET end=? WHERE id=?', [today, b.dataset.end]);
    await c.refresh();
  });
  on('[data-copy]', (b) => {
    const old = budgets.find((x) => x.id === Number(b.dataset.copy));
    el('cat').value = String(old.category_id ?? '');
    el('amount').value = String(old.amount / 100);
    el('roll').value = String(old.rollover);
    el('start').value = nextSalary(old.end, old.day);
    screen.querySelector<HTMLDetailsElement>('#new')!.open = true;
    el('amount').scrollIntoView();
  });
  on('[data-remove]', async (b) => {
    if (!await uiConfirm('Delete this budget? Your entries stay.')) return;
    await run('DELETE FROM budgets WHERE id=?', [b.dataset.remove]);
    await c.refresh();
  });
  on('#addRecurring', async () => {
    const [name, next] = [el('rname').value.trim(), el('rnext').value];
    if (!name || !next || !(paisa('ramount') > 0)) return uiSay('Enter name, amount and date.');
    await run('INSERT INTO recurring(name,amount,category_id,acc,next,day) VALUES(?,?,?,?,?,?)',
      [name, paisa('ramount'), el('rcat').value, el('racc').value, next, date(next).getDate()]);
    const [r] = await all('SELECT * FROM recurring ORDER BY id DESC LIMIT 1');
    await remind(r);
    await c.refresh();
  });
  on('[data-pay],[data-skip]', async (b) => {
    const r = recurring.find((x) => x.id === Number(b.dataset.pay ?? b.dataset.skip));
    b.disabled = true;
    const next = nextMonth(r.next, r.day);
    const set = [{ statement: 'UPDATE recurring SET next=? WHERE id=?', values: [next, r.id] as unknown[] }];
    if (b.dataset.pay) set.push({ statement: `INSERT INTO transactions(type,amount,from_acc,category_id,comment,date)
      VALUES('expense',?,?,?,?,?)`, values: [r.amount, r.acc, r.category_id, r.name, c.now()] });
    await batch(set);
    await remind({ ...r, next });
    await c.refresh();
  });
  on('[data-stop]', async (b) => {
    await LocalNotifications.cancel({ notifications: [{ id: 100000 + Number(b.dataset.stop) }] });
    await run('DELETE FROM recurring WHERE id=?', [b.dataset.stop]);
    await c.refresh();
  });
  on('#addGoal', async () => {
    const name = el('gname').value.trim();
    if (!name || !(paisa('gtarget') > 0)) return uiSay('Enter a name and target.');
    await batch([
      { statement: 'DELETE FROM goals WHERE name=?', values: [name] },
      { statement: 'INSERT INTO goals(name,target,saved) VALUES(?,?,?)', values: [name, paisa('gtarget'), paisa('gsaved') || 0] },
    ]);
    await c.refresh();
  });
}
