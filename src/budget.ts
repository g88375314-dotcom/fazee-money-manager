import { Capacitor } from '@capacitor/core';
import { budgetTree } from './tree';
import { icons } from './icons';
import { uiSay, uiConfirm, uiPrompt } from './ui';
import { LocalNotifications } from '@capacitor/local-notifications';
import { all, batch, run, setting } from './db';
import { isInvestmentKind, renderCardsSection } from './cards';
import { accountSheet } from './extras';

type Ctx = {
  esc: (s: unknown) => string;
  rs: (p: number) => string;
  now: () => string;
  refresh: () => Promise<void>;
  balances?: () => Promise<any[]>;
  edit?: (row: any) => void;
};
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const date = (s: string) => new Date(s + 'T12:00');
const addDays = (s: string, n: number) => { const d = date(s); d.setDate(d.getDate() + n); return iso(d); };
// The salary day in a month; short months use their last day.
const onDay = (y: number, m: number, day: number) => iso(new Date(y, m, Math.min(day, new Date(y, m + 1, 0).getDate()), 12));
const nextMonth = (s: string, day: number) => onDay(date(s).getFullYear(), date(s).getMonth() + 1, day);
export function nextSalary(s: string, day: number) {
  const same = onDay(date(s).getFullYear(), date(s).getMonth(), day);
  return same > s ? same : nextMonth(s, day);
}

export async function period(today: string) {
  const day = Number(await setting('salary_day') ?? 1);
  const next = nextSalary(today, day);
  const from = onDay(date(next).getFullYear(), date(next).getMonth() - 1, day);
  return { day, from, to: addDays(next, -1) };
}

export async function status(today: string) {
  const day = Number(await setting('salary_day') ?? 1);
  const budgets = await all(`SELECT b.*, c.name FROM budgets b LEFT JOIN categories c ON c.id=b.category_id ORDER BY b.category_id IS NOT NULL, b.start DESC`);
  const accs = await all('SELECT id, name, kind FROM accounts');
  const accById = new Map<number, any>(accs.map((a) => [a.id, a]));
  const rawTx = await all(`SELECT type, amount, category_id, from_acc, to_acc, substr(date,1,10) d FROM transactions
    WHERE deleted=0 AND type IN('expense','fee','refund','transfer')`);
  const spends = rawTx.filter((t) => {
    if (t.type !== 'transfer') return true;
    const toAcc = t.to_acc != null ? accById.get(t.to_acc) : null;
    const fromAcc = t.from_acc != null ? accById.get(t.from_acc) : null;
    // Transfers INTO an investment/savings account from a regular account count as budget spending.
    return !!toAcc && isInvestmentKind(toAcc.kind) && !isInvestmentKind(fromAcc?.kind);
  });
  const kids = await all('SELECT id, parent FROM categories WHERE parent IS NOT NULL');
  const kidsByParent = new Map<number, number[]>();
  for (const k of kids) {
    const list = kidsByParent.get(k.parent);
    if (list) list.push(k.id);
    else kidsByParent.set(k.parent, [k.id]);
  }
  return budgets.map((b) => {
    const childIds = b.category_id ? kidsByParent.get(b.category_id) : undefined;
    const allowed = b.category_id ? new Set<number>([b.category_id, ...(childIds ?? [])]) : null;
    const bNameLow = String(b.name ?? '').toLowerCase();
    const spent = (from: string, to: string) => spends.reduce((s, t) => {
      if (t.d < from || t.d > to) return s;
      if (allowed) {
        if (t.type === 'transfer') {
          const toNameLow = String(accById.get(t.to_acc)?.name ?? '').toLowerCase();
          const matchCat = t.category_id != null && allowed.has(t.category_id);
          const matchAcc = !t.category_id && (toNameLow === bNameLow || bNameLow === 'savings & investment' || bNameLow === 'savings & investments');
          if (!matchCat && !matchAcc) return s;
        } else if (!allowed.has(t.category_id)) {
          return s;
        }
      }
      return s + (t.type === 'refund' ? -t.amount : t.amount);
    }, 0);
    const ended = !!b.end && b.end < today;
    const upcoming = !ended && b.start > today;
    const last = ended ? b.end : today;
    let from: string = b.start;
    let next = nextSalary(from, day);
    let carry = 0;
    while (!upcoming && next <= last) {
      if (b.rollover) carry = Math.max(0, carry + b.amount - spent(from, addDays(next, -1)));
      from = next;
      next = nextSalary(from, day);
    }
    const to = b.end ? (upcoming ? b.end : (b.end < next ? b.end : addDays(next, -1))) : addDays(next, -1);
    const used = spent(from, to);
    const limit = b.amount + carry;
    const active = !ended && !upcoming;
    const daysLeft = Math.max(1, Math.round((date(to).getTime() - date(today).getTime()) / 86400000) + 1);
    return { ...b, from, to, used, limit, ended, active, upcoming, day,
      safe: active ? Math.max(0, Math.floor((limit - used) / daysLeft)) : 0 };
  });
}

export async function summary(c: Ctx) {
  const today = c.now().slice(0, 10);
  const active = (await status(today)).filter((b) => b.active);
  const overall = active.find((b) => !b.category_id);
  const safe = overall ? overall.safe : active.reduce((s, b) => s + b.safe, 0);
  const alerts = active.filter((b) => b.limit > 0 && b.used >= b.limit * 0.8).map((b) =>
    `⚠ ${c.esc(b.name ?? 'Overall')}: ${Math.round((b.used / b.limit) * 100)}% used`);
  const due = (await all('SELECT COUNT(*) n FROM recurring WHERE next<=?', [today]))[0]?.n ?? 0;
  if (due) alerts.push(`${due} recurring payment(s) due: see Budget`);
  return [active.length ? `Safe to spend today: <b>${c.rs(safe)}</b>` : '', ...alerts].filter(Boolean).join('<br>');
}

async function remind(r: { id: number; name: string; next: string }) {
  if (!Capacitor.isNativePlatform()) return;
  const id = 100000 + r.id;
  await LocalNotifications.cancel({ notifications: [{ id }] });
  const at = new Date(r.next + 'T09:00');
  if (at < new Date() || (await LocalNotifications.requestPermissions()).display !== 'granted') return;
  await LocalNotifications.schedule({ notifications: [{ id, title: 'Payment due', body: r.name, schedule: { at } }] });
}

export async function budgetScreen(screen: HTMLElement, c: Ctx, prefetchedBudgets?: Awaited<ReturnType<typeof status>>) {
  const today = c.now().slice(0, 10);
  const budgets = prefetchedBudgets ?? await status(today);
  const cats = await all('SELECT id, name FROM categories WHERE hidden=0 ORDER BY name');
  const recurring = await all('SELECT * FROM recurring ORDER BY next');
  const goals = await all('SELECT * FROM goals');
  const fund = (await all(`SELECT a.opening
    + COALESCE((SELECT SUM(amount) FROM transactions WHERE to_acc=3 AND deleted=0),0)
    - COALESCE((SELECT SUM(amount) FROM transactions WHERE from_acc=3 AND deleted=0),0) n FROM accounts a WHERE id=3`))[0]?.n ?? 0;
  const options = cats.map((x) => `<option value="${x.id}">${c.esc(x.name)}</option>`).join('');
  const field = (id: string, label: string, type = 'text') =>
    `<label>${label}<input id="${id}" type="${type}" ${type === 'text' ? 'inputmode="decimal"' : ''}></label>`;

  const accs = await all('SELECT id, name FROM accounts WHERE COALESCE(hidden,0)=0');
  screen.innerHTML = `
    <div id="tree"></div>
    <div id="cardsBox"></div>
    <details class="card" data-tone="warn"><summary>Recurring payments</summary>
      ${recurring.map((r) => `<div class="row"><span><b>${c.esc(r.name)}</b> · ${c.rs(r.amount)}<small>Next: ${r.next}</small></span>
        <div class="actions"><button class="icon-btn danger" data-stop="${r.id}" title="Remove" aria-label="Remove ${c.esc(r.name)}">${icons.trash}</button></div></div>`).join('') || '<small>No recurring payments yet.</small>'}
      <label>Name<input id="rname"></label>${field('ramount', 'Amount')}${field('rnext', 'Next due date', 'date')}
      <label>Category<select id="rcat">${options}</select></label>
      <label>Account<select id="racc">${accs.map((a) => `<option value="${a.id}">${c.esc(a.name)}</option>`).join('')}</select></label>
      <div class="actions"><button class="primary" id="addRecurring">Save payment</button></div></details>
    <details class="card" data-tone="vault"><summary>Savings goals</summary>
      ${goals.map((g) => {
        const saved = g.name.toLowerCase() === 'emergency fund' ? fund : g.saved;
        return `<div class="goal-item"><small>${c.esc(g.name)}: ${c.rs(saved)} of ${c.rs(g.target)}</small><progress max="${Math.max(1, g.target)}" value="${Math.max(0, saved)}"></progress></div>`;
      }).join('') || '<small>No savings goals yet.</small>'}
      <label>Goal name<input id="gname" value="Emergency Fund"></label>${field('gtarget', 'Target')}
      ${field('gsaved', 'Saved so far (other goals)')}<div class="actions"><button class="primary" id="addGoal">Save goal</button></div></details>`;

  const el = (id: string) => screen.querySelector<HTMLInputElement>('#' + id)!;
  const paisa = (id: string) => Math.round(Number(el(id).value.replace(/,/g, '')) * 100);
  const on = (sel: string, fn: (b: HTMLButtonElement) => unknown) =>
    screen.querySelectorAll<HTMLButtonElement>(sel).forEach((b) => (b.onclick = async () => { await fn(b); }));
  await budgetTree(el('tree'), c, budgets);
  if (c.balances) {
    const accRows = await c.balances();
    const fullCtx = { ...c, balances: c.balances };
    await renderCardsSection(el('cardsBox'), accRows, fullCtx, (id) => accountSheet(id, fullCtx));
  }

  on('#addRecurring', async () => {
    const [name, next] = [el('rname').value.trim(), el('rnext').value];
    if (!name || !next || !(paisa('ramount') > 0)) return uiSay('Enter name, amount and date.');
    await run('INSERT INTO recurring(name,amount,category_id,acc,next,day) VALUES(?,?,?,?,?,?)',
      [name, paisa('ramount'), el('rcat').value || null, el('racc').value || null, next, date(next).getDate()]);
    const [r] = await all('SELECT * FROM recurring ORDER BY id DESC LIMIT 1');
    if (r) await remind(r);
    await c.refresh();
  });
  on('[data-pay],[data-skip]', async (b) => {
    const r = recurring.find((x) => x.id === Number(b.dataset.pay ?? b.dataset.skip));
    if (!r) return;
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
    if (Capacitor.isNativePlatform()) {
      await LocalNotifications.cancel({ notifications: [{ id: 100000 + Number(b.dataset.stop) }] });
    }
    await run('DELETE FROM recurring WHERE id=?', [b.dataset.stop]);
    await c.refresh();
  });
  on('#addGoal', async () => {
    const name = el('gname').value.trim();
    const target = paisa('gtarget');
    const saved = Math.max(0, Number.isFinite(paisa('gsaved')) ? paisa('gsaved') : 0);
    if (!name || !(target > 0)) return uiSay('Enter a name and target.');
    await batch([
      { statement: 'DELETE FROM goals WHERE name=?', values: [name] },
      { statement: 'INSERT INTO goals(name,target,saved) VALUES(?,?,?)', values: [name, target, saved] },
    ]);
    await c.refresh();
  });
}
