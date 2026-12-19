import { uiSay } from './ui';
import { icons } from './icons';
import { all, batch, run } from './db';
import { status } from './budget';
import { takeDate } from './parser';
import { safeJsonParse } from './utils';

type Fmt = { esc: (s: unknown) => string; rs: (p: number) => string };
const money = (s: string) => Math.round(parseFloat(s.replace(/,/g, '')) * (/k$/i.test(s) ? 1000 : 1) * 100);
const A = '(?:rs\\.? )?(\\d[\\d,]*k?)';
const ACC: Record<string, number> = { bank: 1, cash: 2, emergency: 3, 'emergency fund': 3 };

export async function detect(text: string, now: string): Promise<any> {
  const t = text.trim().toLowerCase().replace(/[?.!]+$/, '');
  let m: RegExpMatchArray | null;
  const last = async () => (await all(`SELECT * FROM transactions WHERE deleted=0 AND type!='correction' ORDER BY id DESC LIMIT 1`))[0];
  if ((m = t.match(new RegExp(`^change (?:the )?last(?: one| entry)? to ${A}$`))))
    return { kind: 'change', old: await last(), amount: money(m[1]) };
  if (/^delete (that|the last one|last one|last entry|last)$/.test(t)) return { kind: 'delete', old: await last() };
  if ((m = t.match(new RegExp(`^my (bank|cash|emergency(?: fund)?)(?: balance)? is (?:actually )?${A}(?: actually)?$`))))
    return { kind: 'balance', acc: ACC[m[1]], amount: money(m[2]) };
  if ((m = t.match(new RegExp(`^can i spend ${A}(?: today)?$`)))) return { kind: 'afford', amount: money(m[1]) };
  if ((m = t.match(/^teach (\S+) ?= ?(.*\d.*)$/))) return { kind: 'teach', word: m[1], text: m[2] };
  if ((m = t.match(/^(?:find|search) (.+)$/))) return { kind: 'find', term: m[1] };
  if (/^set .*budget/.test(t)) {
    const [rest, found] = takeDate(t.replace(/\bfrom\b/, ''), now);
    const b = rest.match(new RegExp(`^set (.*?) ?budget (?:to |of )?${A}\\s*$`));
    if (!b) return null;
    let start = found.slice(0, 10);
    // A budget date well in the past means the coming one.
    if (Date.parse(now) - Date.parse(found) > 60 * 86400000) start = `${Number(start.slice(0, 4)) + 1}${start.slice(4)}`;
    return { kind: 'budget', name: b[1].trim(), amount: money(b[2]), start };
  }
  return null;
}

export async function card(m: any, f: Fmt, balances: any[], now: string) {
  const d = safeJsonParse<any>(m.ai, null);
  if (!d || typeof d !== 'object') return `<div class="card">Could not read this command.<div class="actions"><button data-drop="${m.id}">Dismiss</button></div></div>`;
  const done = m.status === 'applied';
  const wrap = (body: string, button = '') => `<div class="card">${body}<div class="actions">${button && !done
    ? `<button class="primary" data-run="${m.id}">${button}</button>` : ''}
    ${done && (d.kind === 'change' || d.kind === 'delete') && d.old ? `<button class="icon-btn" data-revert="${m.id}" title="Undo" aria-label="Undo">${icons.undo}</button>` : ''}
    <button data-drop="${m.id}">Dismiss</button></div></div>`;
  if (d.kind === 'change' || d.kind === 'delete') {
    if (!d.old) return wrap('There is no entry to change.');
    const what = `${f.esc(d.old.type)} of ${f.rs(d.old.amount)}${d.old.comment ? ' (' + f.esc(d.old.comment) + ')' : ''}`;
    if (d.kind === 'delete') return wrap(done ? `Deleted ${what}.` : `Delete ${what}?`, 'Delete');
    return wrap(`${done ? 'Changed' : 'Change'} ${what} to ${f.rs(d.amount)}${done ? '.' : '?'}`, 'Change');
  }
  if (d.kind === 'balance') {
    const a = balances.find((x) => x.id === d.acc);
    if (!a) return wrap('That account is hidden or no longer exists.');
    return wrap(done ? `${f.esc(a.name)} corrected to ${f.rs(d.amount)}.`
      : `${f.esc(a.name)}: app shows ${f.rs(a.balance)}, you say ${f.rs(d.amount)}. Add a correction?`, 'Correct');
  }
  if (d.kind === 'budget') return wrap(done ? 'Budget saved.'
    : `Monthly ${f.esc(d.name || 'overall')} budget of ${f.rs(d.amount)} from ${f.esc(d.start)}?`, 'Create budget');
  if (d.kind === 'teach') return wrap(done ? `Learned: "${f.esc(d.word)}".`
    : `When you type "${f.esc(d.word)}", read it as "${f.esc(d.text)}"?`, 'Learn');
  if (d.kind === 'find') {
    const pattern = `%${String(d.term ?? '').replace(/[\\%_]/g, '\\$&')}%`;
    const rows = await all("SELECT text, created FROM messages WHERE status!='cmd' AND lower(text) LIKE ? ESCAPE '\\' ORDER BY id DESC LIMIT 10",
      [pattern]);
    return wrap(rows.map((r) => `<small>${r.created.slice(0, 10)}: ${f.esc(r.text)}</small>`).join('') || 'Nothing found.');
  }
  const money_ = balances.filter((a) => a.id !== 3).reduce((s, a) => s + a.balance, 0);
  const b = (await status(now.slice(0, 10))).find((x) => x.active && !x.category_id);
  const fits = d.amount <= money_ && (!b || d.amount <= b.limit - b.used);
  return wrap(`${fits ? 'Yes, it fits.' : 'No, it does not fit.'} Bank + Cash: ${f.rs(money_)}. ${b
    ? `Budget left: ${f.rs(b.limit - b.used)}, safe today: ${f.rs(b.safe)}.` : 'No overall budget set.'}`);
}

export async function apply(m: any, balances: any[], now: string) {
  const d = safeJsonParse<any>(m.ai, null);
  if (!d || typeof d !== 'object') return;
  const set: { statement: string; values: unknown[] }[] = [];
  const add = (statement: string, ...values: unknown[]) => set.push({ statement, values });
  if (d.kind === 'change') {
    if (!d.old || !(Number(d.amount) > 0)) return uiSay('No valid entry to change.');
    add('UPDATE transactions SET amount=? WHERE id=?', d.amount, d.old.id);
  }
  if (d.kind === 'delete') {
    if (!d.old) return uiSay('No entry to delete.');
    add('UPDATE transactions SET deleted=1 WHERE id=?', d.old.id);
  }
  if (d.kind === 'balance') {
    const acc = balances.find((a) => a.id === d.acc);
    if (!acc) return uiSay('That account is hidden or no longer exists.');
    if (!(Number(d.amount) >= 0)) return uiSay('Enter a valid amount.');
    const diff = d.amount - acc.balance;
    if (diff) add("INSERT INTO transactions(type,amount,from_acc,to_acc,date) VALUES('correction',?,?,?,?)",
      Math.abs(diff), diff < 0 ? d.acc : null, diff > 0 ? d.acc : null, now);
  }
  if (d.kind === 'teach') add('INSERT OR REPLACE INTO shortcuts VALUES(?,?)', d.word, d.text);
  if (d.kind === 'budget') {
    if (!(Number(d.amount) > 0)) return uiSay('Enter an amount above zero.');
    const cat = d.name ? (await all('SELECT id FROM categories WHERE lower(name)=?', [d.name]))[0] : null;
    if (d.name && !cat) return uiSay('No category called ' + d.name);
    const clash = await all('SELECT id FROM budgets WHERE category_id IS ? AND (end IS NULL OR end>=?)', [cat?.id ?? null, d.start]);
    if (clash.length) return uiSay('A budget for this already covers those dates. End it first.');
    add('INSERT INTO budgets(category_id,amount,start,rollover) VALUES(?,?,?,0)', cat?.id ?? null, d.amount, d.start);
  }
  add("UPDATE messages SET status='applied' WHERE id=?", m.id);
  await batch(set);
}

export async function revert(m: any) {
  const parsed = safeJsonParse<any>(m.ai, null);
  const old = parsed?.old;
  if (!old) return;
  await run('UPDATE transactions SET amount=?, deleted=0 WHERE id=?', [old.amount, old.id]);
  await run("UPDATE messages SET status='dismissed' WHERE id=?", [m.id]);
}
