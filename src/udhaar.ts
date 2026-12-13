import { LocalNotifications } from '@capacitor/local-notifications';
import { all, batch, run } from './db';
import { Item, takeDate } from './parser';

export const UDHAAR: Record<string, string> = { lend: 'I gave', receive: 'They returned', borrow: 'I borrowed', repay: 'I repaid' };
const A = '(\\d[\\d,]*k?)';
const N = '([\\p{L}]+)';
const RULES: [string, string, boolean][] = [ // type, pattern, is the name first?
  ['repay', `returned ${A} to ${N}`, false], ['repay', `repaid ${N} ${A}`, true], ['repay', `${N} ko ${A} wapas`, true],
  ['receive', `${N} returned ${A}`, true], ['receive', `${N} ne ${A} wapas`, true],
  ['borrow', `borrowed ${A} from ${N}`, false], ['borrow', `${N} se ${A} (?:udhaa?r|qarz)`, true],
  ['lend', `(?:gave|lent) ${A} to ${N}`, false], ['lend', `(?:gave|lent) ${N} ${A}`, true],
  ['lend', `${N} ko ${A} (?:udhaa?r )?diy`, true],
];
const paisa = (s: string) => Math.round(parseFloat(s.replace(/,/g, '')) * (/k$/i.test(s) ? 1000 : 1) * 100);

export function parseUdhaar(message: string, created: string): Item[] | null {
  const [text, date] = takeDate(message, created);
  const acc = /\b(cash|naqd)\b/i.test(text) ? 2 : /\bemergency\b/i.test(text) ? 3 : 1;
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
  for (const [type, pattern, nameFirst] of RULES) {
    const m = clean.match(new RegExp(pattern, 'iu'));
    if (m) return [item(type, paisa(nameFirst ? m[2] : m[1]), nameFirst ? m[1] : m[2])];
  }
  return null;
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
  await LocalNotifications.cancel({ notifications: [{ id }] });
  const at = new Date(due + 'T09:00');
  if (!due || at < new Date()) return;
  if ((await LocalNotifications.requestPermissions()).display !== 'granted') return alert('Allow notifications to get reminders.');
  await LocalNotifications.schedule({ notifications: [{ id, title: 'Udhaar reminder', body: `Due today: ${name}`, schedule: { at } }] });
}

export async function udhaarScreen(screen: HTMLElement, c: { esc: (s: unknown) => string; rs: (p: number) => string;
  now: () => string; refresh: () => Promise<void> }) {
  const list = await people();
  const rows = await all('SELECT * FROM transactions WHERE person_id IS NOT NULL AND deleted=0 ORDER BY date DESC');
  const sum = (sign: number) => list.reduce((s, p) => s + Math.max(0, sign * p.net), 0);
  screen.innerHTML = `<ul class="balances"><li>Owed to me<b>${c.rs(sum(1))}</b></li><li>I owe<b>${c.rs(sum(-1))}</b></li></ul>
    <details class="card"><summary>Add udhaar</summary>
      <label>What happened<select id="type">${Object.entries(UDHAAR).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label>
      <label>Person<input id="person"></label><label>Amount<input id="amount" inputmode="decimal"></label>
      <label>Account<select id="acc"><option value="1">Bank</option><option value="2">Cash</option><option value="3">Emergency Fund</option>
        <option value="0">Old udhaar (balances unchanged)</option></select></label>
      <button class="primary" id="save">Save</button></details>
    ${list.map((p) => `<details class="card"><summary><b>${c.esc(p.name)}</b>: ${p.net > 0 ? 'owes me ' + c.rs(p.net)
      : p.net < 0 ? 'I owe ' + c.rs(-p.net) : 'Settled'}</summary>
      ${rows.filter((r) => r.person_id === p.id).map((r) => `<small>${r.date.slice(0, 10)} ${UDHAAR[r.type]} ${c.rs(r.amount)}</small>`).join('')}
      <label>Due date<input type="date" data-due="${p.id}" value="${p.due ?? ''}"></label></details>`).join('')}`;
  const value = (id: string) => screen.querySelector<HTMLInputElement>('#' + id)!.value.trim();
  screen.querySelector<HTMLButtonElement>('#save')!.onclick = async () => {
    const [type, name, acc] = [value('type'), value('person'), Number(value('acc'))];
    const amount = Math.round(Number(value('amount').replace(/,/g, '')) * 100);
    if (!name || !(amount > 0)) return alert('Enter a person and an amount.');
    const out = type === 'lend' || type === 'repay';
    await batch([
      { statement: 'INSERT OR IGNORE INTO people(name) VALUES(?)', values: [name] },
      { statement: `INSERT INTO transactions(type,amount,from_acc,to_acc,date,person_id)
          VALUES(?,?,?,?,?,(SELECT id FROM people WHERE name=?))`,
        values: [type, amount, out && acc ? acc : null, !out && acc ? acc : null, c.now(), name] },
    ]);
    await c.refresh();
  };
  screen.querySelectorAll<HTMLInputElement>('[data-due]').forEach((i) => (i.onchange = async () => {
    const p = list.find((x) => x.id === Number(i.dataset.due));
    await run('UPDATE people SET due=? WHERE id=?', [i.value, p.id]);
    await remind(p.id, p.name, i.value);
  }));
}
