import { all, run } from './db';
import { status } from './budget';
import { people } from './udhaar';
import { getChartColors } from './palette';

type Ctx = { esc: (s: unknown) => string; rs: (p: number) => string; now: () => string; refresh: () => Promise<void> };
let month = '';

const shift = (m: string, n: number) => {
  const d = new Date(Number(m.slice(0, 4)), Number(m.slice(5, 7)) - 1 + n, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};
const sum = (rows: any[]) => rows.reduce((s, r) => s + (r.type === 'refund' ? -r.amount : r.amount), 0);
const isSpend = (r: any) => ['expense', 'fee', 'refund'].includes(r.type);

export async function statsScreen(screen: HTMLElement, c: Ctx) {
  const COLORS = getChartColors();
  const today = c.now().slice(0, 10);
  month ||= today.slice(0, 7);
  const rows = await all(`SELECT t.*, COALESCE(c.name, CASE t.type WHEN 'fee' THEN 'Fees' ELSE 'Other' END) category
    FROM transactions t LEFT JOIN categories c ON c.id=t.category_id WHERE t.deleted=0 ORDER BY t.date DESC`);
  const inMonth = (m: string) => rows.filter((r) => r.date.startsWith(m));
  const spends = inMonth(month).filter(isSpend);
  const spent = sum(spends);
  const income = sum(inMonth(month).filter((r) => r.type === 'income'));
  const list = (items: any[]) => items.map((r) =>
    `<small>${r.date.slice(0, 10)} ${r.type} ${c.esc(r.category)} ${c.rs(r.amount)} ${c.esc(r.comment)}</small>`).join('')
    || '<small>No entries.</small>';

  // Compare the same number of days, and only with enough data.
  const cut = month === today.slice(0, 7) ? today.slice(8) : '31';
  const previous = inMonth(shift(month, -1)).filter((r) => isSpend(r) && r.date.slice(8, 10) <= cut);
  const enough = previous.length >= 5;

  const names: string[] = [...new Set<string>(spends.map((r) => r.category))];
  const slices = names.map((n) => ({ n, v: sum(spends.filter((r) => r.category === n)) }))
    .filter((s) => s.v > 0).sort((a, b) => b.v - a.v);
  const total = slices.reduce((s, x) => s + x.v, 0);
  let at = 0;
  const gradient = slices.map((s, i) => `${COLORS[i % 8]} ${at}% ${(at += (s.v / total) * 100)}%`).join(',');

  const year = month.slice(0, 4);
  const months = Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, '0')}`)
    .map((m) => ({ m, v: sum(inMonth(m).filter(isSpend)) }));
  const used = months.filter((x) => x.v > 0).sort((a, b) => b.v - a.v);
  const max = Math.max(1, used[0]?.v ?? 0);

  const accounts = await all('SELECT * FROM accounts WHERE COALESCE(hidden,0)=0 ORDER BY id');
  const last6 = [-5, -4, -3, -2, -1, 0].map((n) => shift(today.slice(0, 7), n));
  const deltaByAcc = new Map<number, number[]>(accounts.map((a) => [a.id, [0, 0, 0, 0, 0, 0]]));
  const firstMonth = last6[0];
  for (const r of rows) {
    const mo = r.date.slice(0, 7);
    const bucket = mo <= firstMonth ? 0 : last6.indexOf(mo);
    if (bucket === -1) continue;
    if (r.to_acc != null) {
      const arr = deltaByAcc.get(r.to_acc);
      if (arr) arr[bucket] += r.amount;
    }
    if (r.from_acc != null) {
      const arr = deltaByAcc.get(r.from_acc);
      if (arr) arr[bucket] -= r.amount;
    }
  }
  const lines = accounts.map((a) => {
    const deltas = deltaByAcc.get(a.id)!;
    let running = a.opening;
    return deltas.map((d) => (running += d));
  });
  const high = Math.max(1, ...lines.flat());
  const low = Math.min(0, ...lines.flat());

  const budgets = (await status(today)).filter((b) => b.active);
  const overall = budgets.find((b) => !b.category_id);
  const safe = overall ? overall.safe : budgets.reduce((s, b) => s + b.safe, 0);
  const persons = await people();

  // Suggestions describe the current month only.
  const tips: [string, string][] = [];
  if (month === today.slice(0, 7)) {
    for (const s of slices) {
      const before = sum(previous.filter((r) => r.category === s.n));
      if (enough && before > 0 && s.v > before * 1.2 && s.v - before >= 50000)
        tips.push(['up-' + s.n, `${s.n}: ${c.rs(s.v)} so far, against ${c.rs(before)} by this day last month.`]);
    }
    for (const b of budgets)
      if (b.used >= b.limit * 0.8) tips.push(['pace-' + b.id,
        `${b.name ?? 'Overall'}: ${c.rs(b.used)} of ${c.rs(b.limit)} used. Keep under ${c.rs(b.safe)} a day until ${b.to}.`]);
    for (const b of budgets.filter((x) => x.category_id)) {
      const over = [1, 2, 3].map((n) => sum(rows.filter((r) => isSpend(r) && r.category_id === b.category_id &&
        r.date.startsWith(shift(month, -n))))).filter((v) => v > b.amount).length;
      if (over >= 2) tips.push(['often-' + b.id, `${b.name} passed ${c.rs(b.amount)} in ${over} of the last 3 months.`]);
    }
    for (const n of names) {
      const small = spends.filter((r) => r.category === n && r.amount <= 50000);
      if (small.length >= 5) tips.push(['small-' + n, `${small.length} small ${n} payments add up to ${c.rs(sum(small))}.`]);
    }
    if (income - spent >= 100000) tips.push(['spare', `Income ${c.rs(income)} minus spending ${c.rs(spent)} leaves
      ${c.rs(income - spent)}. You could move some to your Emergency Fund.`]);
    if (budgets.length && budgets.every((b) => b.used < b.limit * 0.8))
      tips.push(['good', `Well done: all ${budgets.length} active budget(s) are under 80%.`]);
  }
  const hidden = new Set((await all("SELECT key FROM settings WHERE key LIKE 'tip:%'")).map((r) => r.key));
  const shown = tips.filter(([id]) => !hidden.has(`tip:${month}:${id}`)).slice(0, 3);
  const todays = rows.filter((r) => isSpend(r) && r.date.startsWith(today));

  screen.innerHTML = `
    <details class="card" data-tone="info"><summary><span>Today: <b class="tone-amt">${c.rs(sum(todays))}</b></span></summary>
      ${list(todays)}<small>${budgets.length ? 'Safe to spend today: ' + c.rs(safe) : 'No active budget.'}</small></details>
    <label>Month<input type="month" id="month" value="${month}"></label>
    <ul class="balances"><li data-tone="pos"><span>Income</span><b class="tone-amt">${c.rs(income)}</b></li><li data-tone="neg"><span>Spent</span><b class="tone-amt">${c.rs(spent)}</b></li><li data-tone="${income - spent >= 0 ? 'vault' : 'neg'}"><span>Saved</span><b class="tone-amt">${c.rs(income - spent)}</b></li></ul>
    <p>${enough ? `Last month by this day: ${c.rs(sum(previous))}.` : 'Not enough data yet to compare with last month.'}</p>
    <h2>Suggestions</h2>${shown.map(([id, text]) => `<div class="card" data-tone="${id.startsWith('good') ? 'pos' : id.startsWith('spare') ? 'vault' : 'warn'}"><p>${c.esc(text)}</p>
      <div class="actions"><button data-tip="${c.esc(id)}">Dismiss</button></div></div>`).join('') || '<p class="muted-note">Nothing to suggest right now.</p>'}
    <h2>Categories</h2>${total ? `<div class="donut" style="background:conic-gradient(${gradient})"></div>
      ${slices.map((s, i) => `<details class="card"><summary><span><span style="color:${COLORS[i % 8]}">●</span>
        ${c.esc(s.n)}: ${c.rs(s.v)}</span></summary>${list(spends.filter((r) => r.category === s.n))}</details>`).join('')}`
      : '<p class="muted-note">No spending this month.</p>'}
    ${month === today.slice(0, 7) && budgets.length ? `<h2>Budget vs actual</h2>${budgets.map((b) =>
      `<small>${c.esc(b.name ?? 'Overall')}: ${c.rs(b.used)} of ${c.rs(b.limit)}<progress max="${b.limit}" value="${b.used}"></progress></small>`).join('')}` : ''}
    <h2>${year}</h2><div class="bars" ${used.length ? '' : 'hidden'}>${months.map((x) =>
      `<button data-month="${x.m}" aria-label="${x.m} ${c.rs(x.v)}"><i style="height:${Math.max(0, x.v / max) * 100}px"></i>${'JFMAMJJASOND'[Number(x.m.slice(5)) - 1]}</button>`).join('')}</div>
    <p>${used.length ? `Highest: ${used[0].m} (${c.rs(used[0].v)}). Lowest: ${used.at(-1)!.m} (${c.rs(used.at(-1)!.v)}).` : 'No spending this year.'}</p>
    <h2>Balances, last 6 months</h2><svg viewBox="0 0 300 120" width="100%" role="img" aria-label="Account balances over the last 6 months">${lines.map((l, i) =>
      `<polyline fill="none" stroke="${COLORS[i % 8]}" stroke-width="3" stroke-dasharray="${['0', '8 5', '2 4'][i % 3]}" points="${l.map((v, x) =>
        `${x * 58 + 5},${115 - ((v - low) / Math.max(1, high - low)) * 110}`).join(' ')}"/>`).join('')}</svg>
    <p>${accounts.map((a, i) => `<span style="color:${COLORS[i % 8]}">●</span> ${c.esc(a.name)} ${c.rs(lines[i][5])}`).join(' ')}</p>
    <h2>Udhaar</h2><p>Owed to me ${c.rs(persons.reduce((s, p) => s + Math.max(0, p.net), 0))}.
      I owe ${c.rs(persons.reduce((s, p) => s + Math.max(0, -p.net), 0))}.</p>`;

  const input = screen.querySelector<HTMLInputElement>('#month')!;
  input.onchange = () => { if (input.value) { month = input.value; c.refresh(); } };
  screen.querySelectorAll<HTMLButtonElement>('[data-month]').forEach((b) => (b.onclick = () => {
    month = b.dataset.month!;
    c.refresh();
  }));
  screen.querySelectorAll<HTMLButtonElement>('[data-tip]').forEach((b) => (b.onclick = async () => {
    await run("INSERT OR REPLACE INTO settings VALUES(?,'1')", [`tip:${month}:${b.dataset.tip}`]);
    await c.refresh();
  }));
}
