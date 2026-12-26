import { uiSay } from './ui';
import { icons } from './icons';
import { all, batch, run } from './db';
import { status } from './budget';
import { formatAccountName, takeDate } from './parser';
import { safeJsonParse } from './utils';

type Fmt = { esc: (s: unknown) => string; rs: (p: number) => string };
const money = (s: string) => Math.round(parseFloat(s.replace(/,/g, '')) * (/k$/i.test(s) ? 1000 : 1) * 100);
const A = '(?:rs\\.?\\s*)?(\\d[\\d,]*(?:\\.\\d+)?k?)';
const ACC: Record<string, number> = { bank: 1, cash: 2, emergency: 3, 'emergency fund': 3 };

const SUB_WORD = 'sub[\\s-]?categor(?:y|ies)';
const cleanLabel = (s: string) => s
  .replace(/^(?:the|a|an|my|new|category|cat)\s+/i, '')
  .replace(/\s+(?:category|cat)$/i, '')
  .replace(/\s+/g, ' ')
  .trim();
const titleCase = (s: string) => s.trim().split(/\s+/).filter(Boolean).map((w) => {
  const low = w.toLowerCase();
  if (low === '&' || low === 'and') return w;
  if (/^(ubl|hbl|mcb|abl|nbp|bop|scb|fbl|atm)$/i.test(w)) return w.toUpperCase();
  return w[0].toUpperCase() + w.slice(1).toLowerCase();
}).join(' ');
const isTotalName = (s: string) => /^(|all|total|overall|monthly|main|global)$/i.test(s.trim());

export async function detect(text: string, now: string): Promise<any> {
  const raw = text.trim().replace(/[?.!]+$/, '');
  const t = raw.toLowerCase().replace(/\s+/g, ' ');
  let m: RegExpMatchArray | null;
  const last = async () => (await all(`SELECT * FROM transactions WHERE deleted=0 AND type!='correction' ORDER BY id DESC LIMIT 1`))[0];

  // 1. Edit / delete last transaction
  if ((m = t.match(new RegExp(`^change (?:the )?last(?: one| entry)? to ${A}$`))))
    return { kind: 'change', old: await last(), amount: money(m[1]) };
  if ((m = t.match(/^(?:change|set|move) (?:the )?last(?: one| entry)?(?: category)? (?:to|as|under|in) (.+)$/))) {
    const target = cleanLabel(m[1]);
    if (target && !/\d/.test(target)) return { kind: 'change_cat', old: await last(), category: titleCase(target) };
  }
  if (/^delete (that|the last one|last one|last entry|last)$/.test(t)) return { kind: 'delete', old: await last() };

  // 2. Category & Sub-category commands
  // "Add home expenses as a sub category inside family" / "Create subcategory snacks under daily expenses"
  if ((m = t.match(new RegExp(`^(?:add|create|make|put|move|set)\\s+(.+?)\\s+(?:as\\s+(?:a\\s+)?${SUB_WORD}\\s+)?(?:inside|under|in|into|within)\\s+(?:(?:the|my)\\s+)?(?:category\\s+)?(.+)$`)))) {
    const childRaw = cleanLabel(m[1].replace(new RegExp(`^${SUB_WORD}\\s+`, 'i'), ''));
    const parentRaw = cleanLabel(m[2]);
    const explicitSub = new RegExp(SUB_WORD, 'i').test(t) || /\b(?:inside|under|within)\b/i.test(t) || /^(?:move|put)\b/i.test(t);
    const hasMoney = /\d/.test(t);
    if (explicitSub && !hasMoney && childRaw && parentRaw && childRaw.toLowerCase() !== parentRaw.toLowerCase()) {
      return { kind: 'cat_sub', name: titleCase(childRaw), parent: titleCase(parentRaw), action: /^(?:move|put)\b/i.test(t) ? 'move' : 'add' };
    }
  }
  // "Add category travel" / "Create income category freelance" / "Add new category home expenses"
  if ((m = t.match(/^(?:add|create|make)\s+(?:a\s+|new\s+)?(?:(income|expense)\s+)?categor(?:y|ies)\s+(.+)$/))) {
    const name = cleanLabel(m[2]);
    if (name && !/\d/.test(name)) {
      return { kind: 'cat_add', name: titleCase(name), catKind: m[1] === 'income' ? 'income' : 'expense' };
    }
  }
  // "Rename category home expenses to household" / "Rename home expenses to household"
  if ((m = t.match(/^rename\s+(account|bank|card)\s+(.+?)\s+to\s+(.+)$/))) {
    const from = m[2].trim();
    const to = formatAccountName(m[3].trim());
    if (from && to && from.toLowerCase() !== to.toLowerCase()) return { kind: 'acc_rename', from, to };
  }
  if ((m = t.match(/^rename\s+(?:category\s+)?(.+?)\s+to\s+(.+)$/))) {
    const from = cleanLabel(m[1]);
    const to = cleanLabel(m[2]);
    if (from && to && from.toLowerCase() !== to.toLowerCase()) return { kind: 'cat_rename', from, to: titleCase(to) };
  }
  // "Delete category snacks" / "Remove category snacks" / "Hide category entertainment"
  if ((m = t.match(/^(delete|remove|hide)\s+category\s+(.+)$/))) {
    const name = cleanLabel(m[2]);
    if (name) return { kind: 'cat_del', name, mode: m[1] === 'hide' ? 'hide' : 'delete' };
  }

  // 3. Budget commands (add / set / change / update / increase / decrease / remove)
  if (/\bbudgets?\b/.test(t)) {
    const [rest, found] = takeDate(t.replace(/\bfrom\b/, ''), now);
    let start = found.slice(0, 10);
    if (Date.parse(now) - Date.parse(found) > 60 * 86400000) start = `${Number(start.slice(0, 4)) + 1}${start.slice(4)}`;
    // "Remove budget for snacks" / "Delete total budget"
    if ((m = rest.match(/^(?:remove|delete|clear)\s+(?:(.*?)\s+)?budget(?:\s+(?:for|of|on)\s+(.+))?\s*$/))) {
      const target = cleanLabel(m[2] ?? m[1] ?? '');
      return { kind: 'budget_del', name: isTotalName(target) ? '' : target };
    }
    // "Increase/decrease family budget by 5000"
    if ((m = rest.match(new RegExp(`^(increase|raise|bump|decrease|reduce|lower)\\s+(?:(.*?)\\s+)?budget(?:\\s+(?:for|of|on)\\s+(.+?))?\\s+(?:by|with)\\s+${A}\\s*$`)))) {
      const target = cleanLabel(m[3] ?? m[2] ?? '');
      const delta = money(m[4]) * (/^(increase|raise|bump)$/.test(m[1]) ? 1 : -1);
      return { kind: 'budget_adjust', name: isTotalName(target) ? '' : target, delta, start };
    }
    // "Set budget 15000 for home expenses" / "Add budget 5000 to snacks"
    if ((m = rest.match(new RegExp(`^(?:set|change|update|edit|add|create|make)\\s+(?:new\\s+|monthly\\s+)?budget\\s+(?:to|of|as)?\\s*${A}\\s+(?:for|of|on|to|in|under)\\s+(.+?)\\s*$`)))) {
      const target = cleanLabel(m[2]);
      return { kind: 'budget', name: isTotalName(target) ? '' : target, amount: money(m[1]), start, update: true };
    }
    // "Set home expenses budget to 15000" / "Change budget of family to 25000" / "Update total budget to 80000"
    if ((m = rest.match(new RegExp(`^(?:set|change|update|edit|add|create|make)\\s+(?:(.*?)\\s+)?budget(?:\\s+(?:for|of|on)\\s+(.+?))?\\s+(?:to|of|as|=)?\\s*${A}\\s*$`)))) {
      const target = cleanLabel(m[2] ?? m[1] ?? '');
      return { kind: 'budget', name: isTotalName(target) ? '' : target, amount: money(m[3]), start, update: true };
    }
    // "Add 5000 budget for snacks"
    if ((m = rest.match(new RegExp(`^(?:set|change|update|add|create)\\s+${A}\\s+budget\\s+(?:for|of|on|to|in)\\s+(.+?)\\s*$`)))) {
      const target = cleanLabel(m[2]);
      return { kind: 'budget', name: isTotalName(target) ? '' : target, amount: money(m[1]), start, update: true };
    }
  }

  // 4. Accounts, Goals, Balance corrections, Shortcuts, Search, Affordability
  if ((m = t.match(/^(?:add|create|new)\s+(?:(credit\s+card|card|bank|cash|savings?|investment|emergency(?:\s+fund)?)\s+)?(?:account|wallet)\s+(.+)$/))
    || (m = t.match(/^(?:add|create|new)\s+(credit\s+card)\s+(.+)$/))) {
    const rawKind = (m[1] ?? 'bank').replace(/\s+/g, ' ');
    const accKind = /card/.test(rawKind) ? 'credit'
      : /cash/.test(rawKind) ? 'cash'
        : /invest/.test(rawKind) ? 'investment'
          : /saving|emergency/.test(rawKind) ? 'savings' : 'bank';
    const accName = formatAccountName(m[2].replace(/\b(account|wallet|card)\b/gi, '').trim());
    if (accName && !/\d/.test(accName)) return { kind: 'acc_add', name: accName, accKind };
  }
  if ((m = t.match(new RegExp(`^(?:add|create|set)\\s+goal\\s+(.+?)\\s+(?:for\\s+|of\\s+|to\\s+)?${A}$`)))) {
    return { kind: 'goal_add', name: titleCase(m[1]), target: money(m[2]) };
  }
  if ((m = t.match(new RegExp(`^my (.+?)(?: balance)? is (?:actually )?${A}(?: actually)?$`)))) {
    const accName = m[1].trim().toLowerCase();
    const fixed = ACC[accName];
    if (fixed) return { kind: 'balance', acc: fixed, amount: money(m[2]) };
    const matched = (await all('SELECT id FROM accounts WHERE COALESCE(hidden,0)=0 AND lower(name)=?', [accName]))[0];
    if (matched) return { kind: 'balance', acc: matched.id, amount: money(m[2]) };
  }
  if ((m = t.match(new RegExp(`^can i spend ${A}(?: today)?$`)))) return { kind: 'afford', amount: money(m[1]) };
  if ((m = t.match(/^teach (\S+) ?= ?(.*\d.*)$/))) return { kind: 'teach', word: m[1], text: m[2] };
  if ((m = t.match(/^(?:find|search) (.+)$/))) return { kind: 'find', term: m[1] };
  return null;
}

export async function card(m: any, f: Fmt, balances: any[], now: string) {
  const d = safeJsonParse<any>(m.ai, null);
  if (!d || typeof d !== 'object') return `<div class="card" data-tone="warn">Could not read this command.<div class="actions"><button data-drop="${m.id}">Dismiss</button></div></div>`;
  const done = m.status === 'applied';
  const canUndo = ['change', 'change_cat', 'delete', 'cat_sub', 'cat_add', 'cat_rename', 'cat_del', 'budget', 'budget_adjust', 'budget_del', 'acc_rename'].includes(d.kind);
  const tone = done ? 'pos' : ['delete', 'cat_del', 'budget_del'].includes(d.kind) ? 'neg' : 'info';
  const wrap = (body: string, button = '') => `<div class="card" data-tone="${tone}"><p>${body}</p><div class="actions">${button && !done
    ? `<button class="primary" data-run="${m.id}">${button}</button>` : ''}
    ${done && canUndo ? `<button class="icon-btn" data-revert="${m.id}" title="Undo" aria-label="Undo">${icons.undo}</button>` : ''}
    <button data-drop="${m.id}">Dismiss</button></div></div>`;

  if (d.kind === 'change' || d.kind === 'delete') {
    if (!d.old) return wrap('There is no entry to change.');
    const what = `${f.esc(d.old.type)} of ${f.rs(d.old.amount)}${d.old.comment ? ' (' + f.esc(d.old.comment) + ')' : ''}`;
    if (d.kind === 'delete') return wrap(done ? `Deleted ${what}.` : `Delete ${what}?`, 'Delete');
    return wrap(`${done ? 'Changed' : 'Change'} ${what} to ${f.rs(d.amount)}${done ? '.' : '?'}`, 'Change');
  }
  if (d.kind === 'change_cat') {
    if (!d.old) return wrap('There is no entry to update.');
    return wrap(done ? `Moved last entry to <b>${f.esc(d.category)}</b>.`
      : `Change category of last entry (${f.rs(d.old.amount)}${d.old.comment ? ' · ' + f.esc(d.old.comment) : ''}) to <b>${f.esc(d.category)}</b>?`, 'Update');
  }
  if (d.kind === 'cat_sub') {
    const existingChild = (await all('SELECT id, parent FROM categories WHERE lower(name)=lower(?)', [d.name]))[0];
    const existingParent = (await all('SELECT id FROM categories WHERE lower(name)=lower(?)', [d.parent]))[0];
    const verb = d.action === 'move' || existingChild ? 'Move' : 'Add';
    const note = !existingParent ? `<br><small>Will also create parent category "${f.esc(d.parent)}".</small>` : '';
    return wrap(done
      ? `<b>${f.esc(d.name)}</b> is now a sub-category inside <b>${f.esc(d.parent)}</b>.`
      : `${verb} <b>${f.esc(d.name)}</b> as a sub-category inside <b>${f.esc(d.parent)}</b>?${note}`,
      existingChild ? 'Move sub-category' : 'Add sub-category');
  }
  if (d.kind === 'cat_add') {
    return wrap(done
      ? `Category <b>${f.esc(d.name)}</b> added (${f.esc(d.catKind)}).`
      : `Add new ${f.esc(d.catKind)} category <b>${f.esc(d.name)}</b>?`, 'Add category');
  }
  if (d.kind === 'cat_rename') {
    const existing = (await all('SELECT id, name FROM categories WHERE lower(name)=lower(?)', [d.from]))[0];
    if (!existing && !done) return wrap(`No category named "${f.esc(d.from)}" found.`);
    return wrap(done
      ? `Renamed category to <b>${f.esc(d.to)}</b>.`
      : `Rename category <b>${f.esc(existing?.name ?? d.from)}</b> to <b>${f.esc(d.to)}</b>?`, 'Rename');
  }
  if (d.kind === 'cat_del') {
    const existing = (await all('SELECT id, name FROM categories WHERE lower(name)=lower(?)', [d.name]))[0];
    if (!existing && !done) return wrap(`No category named "${f.esc(d.name)}" found.`);
    return wrap(done
      ? `${d.mode === 'hide' ? 'Hidden' : 'Removed'} category <b>${f.esc(d.name)}</b>.`
      : `${d.mode === 'hide' ? 'Hide' : 'Delete'} category <b>${f.esc(existing?.name ?? d.name)}</b>?`,
      d.mode === 'hide' ? 'Hide' : 'Delete');
  }
  if (d.kind === 'acc_add') {
    return wrap(done
      ? `Account <b>${f.esc(d.name)}</b> added.`
      : `Add new ${f.esc(d.accKind)} account <b>${f.esc(d.name)}</b>?`, 'Add account');
  }
  if (d.kind === 'acc_rename') {
    const existing = (await all('SELECT id, name FROM accounts WHERE lower(name)=lower(?)', [d.from]))[0];
    if (!existing && !done) return wrap(`No account named "${f.esc(d.from)}" found.`);
    return wrap(done
      ? `Renamed account to <b>${f.esc(d.to)}</b>.`
      : `Rename account <b>${f.esc(existing?.name ?? d.from)}</b> to <b>${f.esc(d.to)}</b>?`, 'Rename');
  }
  if (d.kind === 'goal_add') {
    return wrap(done
      ? `Goal <b>${f.esc(d.name)}</b> (${f.rs(d.target)}) added.`
      : `Create savings goal <b>${f.esc(d.name)}</b> for ${f.rs(d.target)}?`, 'Create goal');
  }
  if (d.kind === 'balance') {
    const a = balances.find((x) => x.id === d.acc);
    if (!a) return wrap('That account is hidden or no longer exists.');
    return wrap(done ? `${f.esc(a.name)} corrected to ${f.rs(d.amount)}.`
      : `${f.esc(a.name)}: app shows ${f.rs(a.balance)}, you say ${f.rs(d.amount)}. Add a correction?`, 'Correct');
  }
  if (d.kind === 'budget') {
    const cat = d.name ? (await all('SELECT id, name FROM categories WHERE lower(name)=lower(?)', [d.name]))[0] : null;
    const clash = (await all('SELECT id, amount FROM budgets WHERE category_id IS ? AND (end IS NULL OR end>=?) ORDER BY id DESC LIMIT 1',
      [cat?.id ?? null, d.start]))[0];
    const label = d.name ? titleCase(cat?.name ?? d.name) : 'Total';
    const catNote = d.name && !cat && !done ? `<br><small>Will also create category "${f.esc(label)}".</small>` : '';
    return wrap(done
      ? `<b>${f.esc(label)}</b> budget saved at ${f.rs(d.amount)}.`
      : clash
        ? `Change <b>${f.esc(label)}</b> budget from ${f.rs(clash.amount)} to <b>${f.rs(d.amount)}</b>?`
        : `Set monthly <b>${f.esc(label)}</b> budget to <b>${f.rs(d.amount)}</b> from ${f.esc(d.start)}?${catNote}`,
      clash ? 'Update budget' : 'Set budget');
  }
  if (d.kind === 'budget_adjust') {
    const cat = d.name ? (await all('SELECT id, name FROM categories WHERE lower(name)=lower(?)', [d.name]))[0] : null;
    const label = d.name ? titleCase(cat?.name ?? d.name) : 'Total';
    const clash = (await all('SELECT id, amount FROM budgets WHERE category_id IS ? AND (end IS NULL OR end>=?) ORDER BY id DESC LIMIT 1',
      [cat?.id ?? null, d.start]))[0];
    if (!clash && !done) return wrap(`No active <b>${f.esc(label)}</b> budget found to adjust. Try: "Set ${f.esc(d.name || 'total')} budget to 5000".`);
    const next = Math.max(0, (clash?.amount ?? 0) + Number(d.delta));
    return wrap(done
      ? `Updated <b>${f.esc(label)}</b> budget.`
      : `Change <b>${f.esc(label)}</b> budget from ${f.rs(clash.amount)} to <b>${f.rs(next)}</b>?`, 'Update budget');
  }
  if (d.kind === 'budget_del') {
    const cat = d.name ? (await all('SELECT id, name FROM categories WHERE lower(name)=lower(?)', [d.name]))[0] : null;
    const label = d.name ? titleCase(cat?.name ?? d.name) : 'Total';
    return wrap(done
      ? `Removed <b>${f.esc(label)}</b> budget.`
      : `Delete <b>${f.esc(label)}</b> budget?`, 'Delete budget');
  }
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

export type ApplyResult = { message: string; undoMsg?: { id: number; ai: string } } | null;

export async function apply(m: any, balances: any[], now: string): Promise<ApplyResult> {
  const d = safeJsonParse<any>(m.ai, null);
  if (!d || typeof d !== 'object') return null;
  const set: { statement: string; values: unknown[] }[] = [];
  const add = (statement: string, ...values: unknown[]) => set.push({ statement, values });
  let undoData: Record<string, unknown> | null = null;
  let summary = 'Done.';

  if (d.kind === 'change') {
    if (!d.old || !(Number(d.amount) > 0)) { await uiSay('No valid entry to change.'); return null; }
    add('UPDATE transactions SET amount=? WHERE id=?', d.amount, d.old.id);
    summary = 'Entry amount updated.';
  }
  if (d.kind === 'change_cat') {
    if (!d.old) { await uiSay('No valid entry to change.'); return null; }
    add('INSERT OR IGNORE INTO categories(name, kind) VALUES(?, ?)', d.category, d.old.type === 'income' ? 'income' : 'expense');
    add('UPDATE transactions SET category_id=(SELECT id FROM categories WHERE lower(name)=lower(?) LIMIT 1) WHERE id=?', d.category, d.old.id);
    summary = `Moved last entry to ${d.category}.`;
  }
  if (d.kind === 'delete') {
    if (!d.old) { await uiSay('No entry to delete.'); return null; }
    add('UPDATE transactions SET deleted=1 WHERE id=?', d.old.id);
    summary = 'Last entry deleted.';
  }
  if (d.kind === 'cat_sub') {
    const prevParent = (await all('SELECT id, name FROM categories WHERE lower(name)=lower(?)', [d.parent]))[0];
    const prevChild = (await all('SELECT id, parent, hidden FROM categories WHERE lower(name)=lower(?)', [d.name]))[0];
    if (prevParent && prevChild && prevParent.id === prevChild.id) { await uiSay('A category cannot be inside itself.'); return null; }
    if (!prevParent) add('INSERT OR IGNORE INTO categories(name, kind) VALUES(?, ?)', d.parent, 'expense');
    if (prevChild) {
      undoData = { prevChild };
      add('UPDATE categories SET parent=(SELECT id FROM categories WHERE lower(name)=lower(?) LIMIT 1), hidden=0 WHERE id=?', d.parent, prevChild.id);
    } else {
      undoData = { createdName: d.name };
      add('INSERT INTO categories(name, kind, parent, hidden) VALUES(?, ?, (SELECT id FROM categories WHERE lower(name)=lower(?) LIMIT 1), 0)',
        d.name, 'expense', d.parent);
    }
    summary = `${d.name} added inside ${d.parent}.`;
  }
  if (d.kind === 'cat_add') {
    const exists = (await all('SELECT id FROM categories WHERE lower(name)=lower(?)', [d.name]))[0];
    if (exists) {
      undoData = { prevHiddenId: exists.id };
      add('UPDATE categories SET hidden=0 WHERE id=?', exists.id);
    } else {
      undoData = { createdName: d.name };
      add('INSERT INTO categories(name, kind, hidden) VALUES(?, ?, 0)', d.name, d.catKind ?? 'expense');
    }
    summary = `Category ${d.name} added.`;
  }
  if (d.kind === 'cat_rename') {
    const existing = (await all('SELECT id, name FROM categories WHERE lower(name)=lower(?)', [d.from]))[0];
    if (!existing) { await uiSay('No category called ' + d.from); return null; }
    const conflict = (await all('SELECT id FROM categories WHERE lower(name)=lower(?) AND id!=?', [d.to, existing.id]))[0];
    if (conflict) { await uiSay(`A category named "${d.to}" already exists.`); return null; }
    undoData = { prevId: existing.id, prevName: existing.name };
    add('UPDATE categories SET name=? WHERE id=?', d.to, existing.id);
    summary = `Renamed ${existing.name} to ${d.to}.`;
  }
  if (d.kind === 'cat_del') {
    const existing = (await all('SELECT id, name, hidden, kind, parent FROM categories WHERE lower(name)=lower(?)', [d.name]))[0];
    if (!existing) { await uiSay('No category called ' + d.name); return null; }
    undoData = { prevCat: existing };
    if (d.mode === 'hide') {
      add('UPDATE categories SET hidden=1 WHERE id=?', existing.id);
      summary = `Hidden category ${existing.name}.`;
    } else {
      add('UPDATE categories SET parent=NULL WHERE parent=?', existing.id);
      add('UPDATE transactions SET category_id=NULL WHERE category_id=?', existing.id);
      add('DELETE FROM budgets WHERE category_id=?', existing.id);
      add('DELETE FROM categories WHERE id=?', existing.id);
      summary = `Deleted category ${existing.name}.`;
    }
  }
  if (d.kind === 'acc_add') {
    add('INSERT INTO accounts(name, opening, hidden, kind) SELECT ?, 0, 0, ? WHERE NOT EXISTS (SELECT 1 FROM accounts WHERE lower(name)=lower(?))',
      d.name, d.accKind ?? 'bank', d.name);
    summary = `Account ${d.name} added.`;
  }
  if (d.kind === 'acc_rename') {
    const existing = (await all('SELECT id, name FROM accounts WHERE lower(name)=lower(?)', [d.from]))[0];
    if (!existing) { await uiSay('No account called ' + d.from); return null; }
    undoData = { prevId: existing.id, prevName: existing.name };
    add('UPDATE accounts SET name=? WHERE id=?', d.to, existing.id);
    summary = `Renamed account to ${d.to}.`;
  }
  if (d.kind === 'goal_add') {
    if (!(Number(d.target) > 0)) { await uiSay('Enter a valid target amount.'); return null; }
    add('INSERT INTO goals(name, target, saved) VALUES(?, ?, 0)', d.name, d.target);
    summary = `Goal ${d.name} added.`;
  }
  if (d.kind === 'balance') {
    const acc = balances.find((a) => a.id === d.acc);
    if (!acc) { await uiSay('That account is hidden or no longer exists.'); return null; }
    if (!(Number(d.amount) >= 0)) { await uiSay('Enter a valid amount.'); return null; }
    const diff = d.amount - acc.balance;
    if (diff) add("INSERT INTO transactions(type,amount,from_acc,to_acc,date) VALUES('correction',?,?,?,?)",
      Math.abs(diff), diff < 0 ? d.acc : null, diff > 0 ? d.acc : null, now);
    summary = `${acc.name} balance updated.`;
  }
  if (d.kind === 'teach') {
    add('INSERT OR REPLACE INTO shortcuts VALUES(?,?)', d.word, d.text);
    summary = `Learned "${d.word}".`;
  }
  if (d.kind === 'budget') {
    if (!(Number(d.amount) > 0)) { await uiSay('Enter an amount above zero.'); return null; }
    const cat = d.name ? (await all('SELECT id, name FROM categories WHERE lower(name)=lower(?)', [d.name]))[0] : null;
    const label = d.name ? titleCase(cat?.name ?? d.name) : 'Total';
    if (d.name && !cat) {
      add('INSERT OR IGNORE INTO categories(name, kind, hidden) VALUES(?, ?, 0)', label, 'expense');
      undoData = { createdBudgetCat: label, prevBudget: null };
      add('INSERT INTO budgets(category_id,amount,start,rollover) VALUES((SELECT id FROM categories WHERE lower(name)=lower(?) LIMIT 1),?,?,0)',
        label, d.amount, d.start);
      summary = `${label} budget set.`;
    } else {
      const clash = (await all('SELECT * FROM budgets WHERE category_id IS ? AND (end IS NULL OR end>=?) ORDER BY id DESC LIMIT 1',
        [cat?.id ?? null, d.start]))[0];
      if (clash) {
        undoData = { prevBudget: clash };
        add('UPDATE budgets SET amount=? WHERE id=?', d.amount, clash.id);
        summary = `${label} budget updated.`;
      } else {
        undoData = { insertedCatId: cat?.id ?? null, insertedStart: d.start, insertedAmount: d.amount };
        add('INSERT INTO budgets(category_id,amount,start,rollover) VALUES(?,?,?,0)', cat?.id ?? null, d.amount, d.start);
        summary = `${label} budget set.`;
      }
    }
  }
  if (d.kind === 'budget_adjust') {
    const cat = d.name ? (await all('SELECT id, name FROM categories WHERE lower(name)=lower(?)', [d.name]))[0] : null;
    const label = d.name ? titleCase(cat?.name ?? d.name) : 'Total';
    const clash = (await all('SELECT * FROM budgets WHERE category_id IS ? AND (end IS NULL OR end>=?) ORDER BY id DESC LIMIT 1',
      [cat?.id ?? null, d.start]))[0];
    if (!clash) { await uiSay('No active budget found to adjust.'); return null; }
    const next = Math.max(0, clash.amount + Number(d.delta));
    undoData = { prevBudget: clash };
    add('UPDATE budgets SET amount=? WHERE id=?', next, clash.id);
    summary = `${label} budget updated.`;
  }
  if (d.kind === 'budget_del') {
    const cat = d.name ? (await all('SELECT id, name FROM categories WHERE lower(name)=lower(?)', [d.name]))[0] : null;
    if (d.name && !cat) { await uiSay('No category called ' + d.name); return null; }
    const rows = await all('SELECT * FROM budgets WHERE category_id IS ?', [cat?.id ?? null]);
    if (!rows.length) { await uiSay('No budget found to delete.'); return null; }
    undoData = { deletedBudgets: rows };
    add('DELETE FROM budgets WHERE category_id IS ?', cat?.id ?? null);
    summary = `${d.name ? titleCase(cat?.name ?? d.name) : 'Total'} budget deleted.`;
  }

  const nextAi = undoData ? JSON.stringify({ ...d, undo: undoData }) : m.ai;
  add('UPDATE messages SET ai=?, status=? WHERE id=?', nextAi, 'dismissed', m.id);
  await batch(set);
  const canUndo = Boolean(undoData || ((d.kind === 'change' || d.kind === 'delete') && d.old));
  return { message: summary, ...(canUndo ? { undoMsg: { id: m.id, ai: nextAi } } : {}) };
}

export async function revert(m: any) {
  const d = safeJsonParse<any>(m.ai, null);
  if (!d) return;
  const u = d.undo;
  if ((d.kind === 'change' || d.kind === 'delete') && d.old) {
    await run('UPDATE transactions SET amount=?, deleted=0 WHERE id=?', [d.old.amount, d.old.id]);
  } else if (d.kind === 'change_cat' && d.old) {
    await run('UPDATE transactions SET category_id=? WHERE id=?', [d.old.category_id ?? null, d.old.id]);
  } else if (d.kind === 'cat_sub' && u) {
    if (u.prevChild) await run('UPDATE categories SET parent=?, hidden=? WHERE id=?', [u.prevChild.parent ?? null, u.prevChild.hidden ?? 0, u.prevChild.id]);
    else if (u.createdName) await run('DELETE FROM categories WHERE lower(name)=lower(?)', [u.createdName]);
  } else if (d.kind === 'cat_add' && u) {
    if (u.createdName) await run('DELETE FROM categories WHERE lower(name)=lower(?)', [u.createdName]);
    else if (u.prevHiddenId) await run('UPDATE categories SET hidden=1 WHERE id=?', [u.prevHiddenId]);
  } else if (d.kind === 'cat_rename' && u?.prevId) {
    await run('UPDATE categories SET name=? WHERE id=?', [u.prevName, u.prevId]);
  } else if (d.kind === 'cat_del' && u?.prevCat) {
    const c = u.prevCat;
    await run('INSERT OR REPLACE INTO categories(id,name,hidden,kind,parent) VALUES(?,?,?,?,?)',
      [c.id, c.name, c.hidden ?? 0, c.kind ?? 'expense', c.parent ?? null]);
  } else if (d.kind === 'acc_rename' && u?.prevId) {
    await run('UPDATE accounts SET name=? WHERE id=?', [u.prevName, u.prevId]);
  } else if ((d.kind === 'budget' || d.kind === 'budget_adjust') && u) {
    if (u.prevBudget) await run('UPDATE budgets SET amount=? WHERE id=?', [u.prevBudget.amount, u.prevBudget.id]);
    else if (u.createdBudgetCat) await run('DELETE FROM budgets WHERE category_id=(SELECT id FROM categories WHERE lower(name)=lower(?) LIMIT 1)', [u.createdBudgetCat]);
    else if (u.insertedStart) await run('DELETE FROM budgets WHERE category_id IS ? AND start=? AND amount=?', [u.insertedCatId ?? null, u.insertedStart, u.insertedAmount]);
  } else if (d.kind === 'budget_del' && Array.isArray(u?.deletedBudgets)) {
    for (const b of u.deletedBudgets) {
      await run('INSERT OR REPLACE INTO budgets(id,category_id,amount,start,end,rollover) VALUES(?,?,?,?,?,?)',
        [b.id, b.category_id ?? null, b.amount, b.start, b.end ?? null, b.rollover ?? 0]);
    }
  } else {
    return;
  }
  await run("UPDATE messages SET status='dismissed' WHERE id=?", [m.id]);
}
