import { Capacitor } from '@capacitor/core';
import { icons } from './icons';
import { attachOverlayDismiss, entryTone, spentLabel, uiConfirm, uiSay } from './ui';
import { LocalNotifications } from '@capacitor/local-notifications';
import { all, batch, run } from './db';
import { readUdhaar } from './lend';
import { Item, takeDate } from './parser';

export const UDHAAR: Record<string, string> = { lend: 'I gave', receive: 'They returned', borrow: 'I borrowed', repay: 'I repaid' };
const A = '(\\d[\\d,]*k?)';
const N = '([\\p{L}]+)';
const paisa = (s: string) => Math.round(parseFloat(s.replace(/,/g, '')) * (/k$/i.test(s) ? 1000 : 1) * 100);

export async function parseUdhaar(message: string, created: string, prefetchedAccs?: { id: number; name: string }[]): Promise<Item[] | null> {
  const [text, date] = takeDate(message, created);
  const accRows = prefetchedAccs
    ? [...prefetchedAccs].sort((a, b) => b.name.length - a.name.length)
    : await all('SELECT id, name FROM accounts WHERE COALESCE(hidden,0)=0 ORDER BY LENGTH(name) DESC');
  const own = accRows.find((a) => text.toLowerCase().includes(a.name.toLowerCase()));
  const acc: number = own?.id ?? (/\b(cash|naqd)\b/i.test(text) ? 2 : /\bemergency\b/i.test(text) ? 3 : 1);
  const clean = text.replace(/\b(rs|cash|bank|naqd)\b\.?/gi, '').replace(/\s+/g, ' ').trim();
  const item = (type: string, amount: number, person: string, comment = ''): Item =>
    ({ type, amount, person, acc, to: 2, category: '', comment, date });

  const split = clean.match(new RegExp(`^(.+?) ${A},? ${N} will pay (?:me )?${A}$`, 'iu'));
  if (split) {
    const total = paisa(split[2]);
    const share = paisa(split[4]);
    if (share >= total) return null;
    return [{ ...item('expense', total - share, '', split[1]), person: undefined }, item('lend', share, split[3])];
  }
  const found = readUdhaar(text, accRows.map((a) => a.name));
  return found ? [item(found.type, found.amount, found.person)] : null;
}

// "2000 Ahmed": direction unknown, so the preview asks.
export function unclear(message: string, created: string): Item[] | null {
  const m = message.trim().match(new RegExp(`^(?:${A} ${N}|${N} ${A})$`, 'u'));
  return m ? [{ type: '', amount: paisa(m[1] ?? m[4]), person: m[2] ?? m[3], acc: 1, to: 2, category: '', comment: '', date: created }] : null;
}

export const people = () => all(`SELECT p.id, p.name, p.due, COALESCE(SUM(CASE WHEN t.type IN('lend','repay') THEN t.amount
  WHEN t.type IN('borrow','receive') THEN -t.amount END),0) AS net
  FROM people p LEFT JOIN transactions t ON t.person_id=p.id AND t.deleted=0 GROUP BY p.id ORDER BY p.name`);

async function remind(id: number, name: string, due: string) {
  if (!Capacitor.isNativePlatform()) return;
  await LocalNotifications.cancel({ notifications: [{ id }] });
  const at = new Date(due + 'T09:00');
  if (!due || at < new Date()) return;
  if ((await LocalNotifications.requestPermissions()).display !== 'granted') return uiSay('Allow notifications to get reminders.');
  await LocalNotifications.schedule({ notifications: [{ id, title: 'Udhaar reminder', body: `Due today: ${name}`, schedule: { at } }] });
}

type Ctx = { esc: (s: unknown) => string; rs: (p: number) => string; now: () => string; refresh: () => Promise<void> };
const day = (d: string) => new Date(d.slice(0, 10) + 'T12:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const accounts = () => all('SELECT id, name FROM accounts WHERE COALESCE(hidden,0)=0 ORDER BY id');

export function sheet(html: string) {
  const view = document.createElement('div');
  view.className = 'overlay';
  view.innerHTML = html + '<div class="actions"><button class="primary ok">Save</button><button class="no">Cancel</button></div>';
  const closeView = attachOverlayDismiss(view, () => view.remove());
  view.querySelector<HTMLButtonElement>('.no')!.onclick = closeView;
  document.body.append(view);
  return view;
}
const options = (rows: any[], chosen: number, esc: (s: unknown) => string) =>
  rows.map((a) => `<option value="${a.id}" ${a.id === chosen ? 'selected' : ''}>${esc(a.name)}</option>`).join('');

// Edits udhaar and correction entries.
export async function editEntry(r: any, c: Pick<Ctx, 'esc' | 'refresh'>) {
  const incoming = r.type === 'receive' || r.type === 'borrow';
  const person = (await all('SELECT name FROM people WHERE id=?', [r.person_id]))[0]?.name;
  const view = sheet(`<h2>Edit entry</h2><label>Amount<input name="amount" inputmode="decimal" value="${r.amount / 100}"></label>
    ${person !== undefined ? `<label>Person<input name="person" value="${c.esc(person)}"></label>` : ''}
    ${r.from_acc || r.to_acc ? `<label>Account<select name="acc">${options(await accounts(), r.from_acc ?? r.to_acc, c.esc)}</select></label>` : ''}
    <label>Date<input name="date" type="datetime-local" value="${r.date}"></label>
    <div class="actions"><button class="drop danger">${icons.trash} Delete entry</button></div>`);
  const get = (n: string) => view.querySelector<HTMLInputElement>(`[name=${n}]`)?.value.trim();
  view.querySelector<HTMLButtonElement>('.ok')!.onclick = async () => {
    const amount = Math.round(Number(get('amount')!.replace(/,/g, '')) * 100);
    const name = get('person');
    if (!Number.isFinite(amount) || !(amount > 0) || name === '' || !get('date')) return uiSay('Check the amount, name and date.');
    const acc = get('acc') ? Number(get('acc')) : null;
    if (name) await run('INSERT OR IGNORE INTO people(name) VALUES(?)', [name]);
    await run(`UPDATE transactions SET amount=?, date=?, from_acc=?, to_acc=?,
      person_id=(SELECT id FROM people WHERE name=?) WHERE id=?`,
      [amount, get('date'), incoming ? null : acc, incoming ? acc : null, name ?? null, r.id]);
    view.remove();
    await c.refresh();
  };
  view.querySelector<HTMLButtonElement>('.drop')!.onclick = async () => {
    if (!await uiConfirm('Delete this entry?')) return;
    await run('UPDATE transactions SET deleted=1 WHERE id=?', [r.id]);
    if (r.message_id) {
      const rest = await all('SELECT 1 FROM transactions WHERE message_id=? AND deleted=0 LIMIT 1', [r.message_id]);
      if (!rest.length) await run("UPDATE messages SET status='dismissed' WHERE id=?", [r.message_id]);
    }
    view.remove();
    await c.refresh();
  };
}

// Payments first settle the entry they were made for, then the oldest open ones.
function open(rows: any[], loan: string, pay: string) {
  const loans = rows.filter((r) => r.type === loan).sort((a, b) => a.date.localeCompare(b.date))
    .map((r) => ({ ...r, left: r.amount }));
  let spare = 0;
  for (const p of rows.filter((r) => r.type === pay)) {
    const target = loans.find((l) => l.id === p.settles);
    const used = target ? Math.min(target.left, p.amount) : 0;
    if (target) target.left -= used;
    spare += p.amount - used;
  }
  for (const l of loans) { const used = Math.min(l.left, spare); l.left -= used; spare -= used; }
  return loans;
}

export async function udhaarScreen(screen: HTMLElement, c: Ctx) {
  const list = await people();
  const rows = await all('SELECT * FROM transactions WHERE person_id IS NOT NULL AND deleted=0 ORDER BY date DESC');
  const accs = await accounts();
  const sum = (sign: number) => list.reduce((s, p) => s + Math.max(0, sign * p.net), 0);
  const loans = list.flatMap((p) => {
    const mine = rows.filter((r) => r.person_id === p.id);
    return [...open(mine, 'lend', 'receive'), ...open(mine, 'borrow', 'repay')].map((l) => ({ ...l, name: p.name }));
  });
  const accName = (id: number | null) => accs.find((a) => a.id === id)?.name ?? '';
  const actions = (r: any) => `<button class="icon-btn sm" data-edit="${r.id}" title="Edit" aria-label="Edit">${icons.pencil}</button>`;
  const todayIso = c.now().slice(0, 10);
  const dueBadge = (name: string) => {
    const due = list.find((p) => p.name === name)?.due;
    if (!due) return '';
    const diff = Math.round((Date.parse(due + 'T12:00') - Date.parse(todayIso + 'T12:00')) / 86400000);
    if (diff < 0) return ` · <span class="urgency-tag neg">Overdue (${Math.abs(diff)}d late)</span>`;
    if (diff === 0) return ` · <span class="urgency-tag neg">Urgent · Due today</span>`;
    if (diff <= 5) return ` · <span class="urgency-tag warn">Due soon (in ${diff}d)</span>`;
    return ` · Due ${day(due)}`;
  };
  screen.innerHTML = `<ul class="balances"><li data-tone="pos"><span>Owed to me</span><b class="tone-amt">${c.rs(sum(1))}</b></li><li data-tone="neg"><span>I owe</span><b class="tone-amt">${c.rs(sum(-1))}</b></li></ul>
    <details class="card"><summary>Add udhaar</summary>
      <label>What happened<select id="type">${Object.entries(UDHAAR).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label>
      <label>Person<input id="person"></label><label>Amount<input id="amount" inputmode="decimal"></label>
      <label><span id="accLabel">Given from</span><select id="acc">${options(accs, 1, c.esc)}<option value="0">Old udhaar (balances unchanged)</option></select></label>
      <div class="actions"><button class="primary" id="save">Save</button></div></details>
    ${loans.filter((l) => l.left > 0).map((l) => `<div class="card" data-tone="${l.type === 'lend' ? 'pos' : 'neg'}"><div><b>${c.esc(l.name)}</b>
      ${l.type === 'lend' ? 'owes me' : '· I owe'} <b class="tone-amt">${c.rs(l.left)}</b><small>${day(l.date)} · originally ${c.rs(l.amount)}${dueBadge(l.name)}</small></div>
      <div class="actions"><button class="primary" data-paid="${l.id}">${l.type === 'lend' ? 'Has paid' : 'I have paid'}</button>${actions(l)}</div></div>`).join('')}
    <details class="card" data-tone="info"><summary>Udhaar history</summary>
      ${loans.filter((l) => !l.left).map((l) => `<small>Settled: ${c.esc(l.name)} · ${c.rs(l.amount)} · ${day(l.date)}</small>`).join('')}
      ${rows.map((r) => {
        const via = accName(r.from_acc ?? r.to_acc);
        const tone = entryTone(r.type);
        return `<div class="row" ${tone ? `data-tone="${tone}"` : ''}><span>${day(r.date)} · <b>${c.esc(list.find((p) => p.id === r.person_id)?.name)}</b><small><span class="${tone ? 'tone-amt' : ''}">${UDHAAR[r.type]} ${c.rs(r.amount)}</span>${via ? ' · ' + c.esc(via) : ''}</small></span>
        <div class="actions">${actions(r)}</div></div>`;
      }).join('') || '<small>No udhaar entries yet.</small>'}</details>
    <details class="card" data-tone="warn"><summary>Due dates</summary>${list.filter((p) => p.net).map((p) =>
      `<label>${c.esc(p.name)}<input type="date" data-due="${p.id}" value="${p.due ?? ''}"></label>`).join('') || '<small>No open balances to set reminders for.</small>'}</details>`;

  const value = (id: string) => screen.querySelector<HTMLInputElement>('#' + id)!.value.trim();
  const on = (sel: string, fn: (b: HTMLButtonElement) => unknown) =>
    screen.querySelectorAll<HTMLButtonElement>(sel).forEach((b) => (b.onclick = () => void fn(b)));
  const insert = (type: string, amount: number, acc: number, name: string, settles: number | null) => {
    const out = type === 'lend' || type === 'repay';
    return batch([
      { statement: 'INSERT OR IGNORE INTO people(name) VALUES(?)', values: [name] },
      { statement: `INSERT INTO transactions(type,amount,from_acc,to_acc,date,person_id,settles)
          VALUES(?,?,?,?,?,(SELECT id FROM people WHERE name=?),?)`,
        values: [type, amount, out && acc ? acc : null, !out && acc ? acc : null, c.now(), name, settles] },
    ]);
  };
  const kind = screen.querySelector<HTMLSelectElement>('#type')!;
  kind.onchange = () => (screen.querySelector('#accLabel')!.textContent = spentLabel[kind.value]);
  on('#save', async () => {
    const name = value('person');
    const amount = Math.round(Number(value('amount').replace(/,/g, '')) * 100);
    if (!name || !Number.isFinite(amount) || !(amount > 0)) return uiSay('Enter a person and an amount.');
    await insert(value('type'), amount, Number(value('acc')), name, null);
    await c.refresh();
  });
  on('[data-paid]', (b) => {
    const l = loans.find((x) => x.id === Number(b.dataset.paid));
    const view = sheet(`<h2>${c.rs(l.left)}: ${c.esc(l.name)}</h2>
      <label>${l.type === 'lend' ? 'Put the money into' : 'Paid from'}<select>${options(accs, 1, c.esc)}</select></label>`);
    const ok = view.querySelector<HTMLButtonElement>('.ok')!;
    ok.onclick = async () => {
      ok.disabled = true;
      await insert(l.type === 'lend' ? 'receive' : 'repay', l.left, Number(view.querySelector('select')!.value), l.name, l.id);
      view.remove();
      await c.refresh();
    };
  });
  on('[data-edit]', (b) => {
    const row = rows.find((r) => r.id === Number(b.dataset.edit));
    if (row) editEntry(row, c);
  });
  screen.querySelectorAll<HTMLInputElement>('[data-due]').forEach((i) => (i.onchange = async () => {
    const p = list.find((x) => x.id === Number(i.dataset.due));
    await run('UPDATE people SET due=? WHERE id=?', [i.value, p.id]);
    await remind(p.id, p.name, i.value);
  }));
}
