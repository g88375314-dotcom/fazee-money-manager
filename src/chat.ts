import { uiSay } from './ui';
import { all, batch, run } from './db';
import { parse, Item, Result } from './parser';
import { translate } from './words';
import { spentLabel } from './ui';
import { accountSheet } from './extras';
import { apply, card, detect, revert } from './powers';
import { aiError, isQuestion, localQuery } from './ai';
import { UDHAAR, parseUdhaar, people, unclear } from './udhaar';

type Ctx = { esc: (s: unknown) => string; rs: (p: number) => string; now: () => string;
  balances: () => Promise<any[]>; add: () => void; refresh: () => Promise<void> };
const TYPES = ['expense', 'income', 'transfer', 'refund', 'fee'];

let allAccounts = false;

export async function chat(screen: HTMLElement, c: Ctx) {
  const accounts = await c.balances();
  const kinds = await all('SELECT name, kind FROM categories WHERE hidden=0');
  const cats: string[] = kinds.map((r) => r.name);
  const fits = (name: string, type: string) => {
    const kind = kinds.find((k) => k.name === name)?.kind;
    return kind === 'both' || (kind === 'income') === (type === 'income');
  };
  const learned = Object.fromEntries((await all('SELECT * FROM learned')).map((r) => [r.word, r.category]));
  const messages = (await all("SELECT * FROM messages WHERE status!='dismissed' ORDER BY id DESC LIMIT 20")).reverse();
  const saved = await all('SELECT * FROM transactions WHERE deleted=0 AND message_id IN (SELECT id FROM messages ORDER BY id DESC LIMIT 60)');
  const persons = await people();
  const select = (cls: string, list: [string | number, string][], value: unknown) =>
    `<select class="${cls}">${list.map(([v, l]) =>
      `<option value="${c.esc(v)}" ${v === value ? 'selected' : ''}>${c.esc(l)}</option>`).join('')}</select>`;
  const accList = accounts.map((a): [number, string] => [a.id, a.name]);

  const spends = await all(`SELECT t.type, t.amount, substr(t.date,1,10) d, lower(COALESCE(c.name,'') || ' ' || t.comment) words
    FROM transactions t LEFT JOIN categories c ON c.id=t.category_id WHERE t.deleted=0 AND t.type IN('expense','fee','refund')`);
  const pending = (await all("SELECT COUNT(*) n FROM messages WHERE status='pending'"))[0].n;
  const shortcuts = await all('SELECT * FROM shortcuts');
  const frequent = await all("SELECT text FROM messages WHERE status='done' GROUP BY lower(text) HAVING COUNT(*)>1 ORDER BY COUNT(*) DESC LIMIT 4");
  const chips: string[] = [...new Set<string>([...shortcuts.map((s) => s.word), ...frequent.map((r) => r.text)])].slice(0, 6);
  const commands: Record<number, string> = {};
  for (const m of messages) if (m.status === 'cmd' || m.status === 'applied') commands[m.id] = await card(m, c, accounts, c.now());
  const todays = spends.filter((t) => t.d === c.now().slice(0, 10));
  // Same amount and type saved in the last 10 minutes.
  const twice = (m: any, items: any[]) => items.some((i) => saved.some((t) => t.amount === i.amount && t.type === i.type
    && Math.abs(Date.parse(m.created) - Date.parse(t.date)) <= 600000));
  const words = await all('SELECT * FROM dictionary');
  const readings = new Map<number, Item[] | null>();
  for (const m of messages) readings.set(m.id, await parseUdhaar(translate(m.text, words), m.created));
  const reply = (m: any) => {
    if (commands[m.id]) return commands[m.id];
    if (m.status === 'question') {
      const q = localQuery(m.text, c.now().slice(0, 10)) ?? (m.ai ? JSON.parse(m.ai) : null);
      // The app does the arithmetic, never the AI.
      const total = q && spends.filter((t) => t.d.slice(0, q.from.length) >= q.from && t.d.slice(0, q.to.length) <= q.to
        && t.words.includes(q.term.toLowerCase())).reduce((s, t) => s + (t.type === 'refund' ? -t.amount : t.amount), 0);
      return `<div class="card">${q ? `${c.esc(q.term || 'All spending')} (${c.esc(q.from)}${q.to !== q.from ? ' to ' + c.esc(q.to) : ''}): <b>${c.rs(total)}</b>`
        : 'I need AI for this question. Try: how much on petrol this month?'}<br><button data-drop="${m.id}">Dismiss</button></div>`;
    }
    if (m.status === 'done') {
      const rows = saved.filter((t) => t.message_id === m.id);
      if (!rows.length) return '<div class="card">Removed.</div>';
      const ids = new Set(rows.flatMap((t) => [t.from_acc, t.to_acc]));
      const owed = persons.filter((p) => rows.some((t) => t.person_id === p.id)).map((p) =>
        `${c.esc(p.name)}: ${p.net > 0 ? 'owes you ' + c.rs(p.net) : p.net < 0 ? 'you owe ' + c.rs(-p.net) : 'settled'}.`);
      return `<div class="card">Saved ${rows.map((t) => c.rs(t.amount)).join(' + ')}. ${owed.join(' ')}
        ${accounts.filter((a) => ids.has(a.id)).map((a) => `${a.name}: ${c.rs(a.balance)} left.`).join(' ')}
        <br><button data-undo="${m.id}">Undo</button></div>`;
    }
    const u = readings.get(m.id);
    let r: Result = u ? { items: u, why: '' } : parse(translate(m.text, words), m.created, learned, cats);
    const asked = r.items.length === 1 && !r.items[0].type && !r.items[0].category ? unclear(m.text, m.created) : null;
    if (asked) r = { items: asked, why: '' };
    if (m.ai && !u && (!r.items.length || r.items.some((i) => !i.type))) r = { items: JSON.parse(m.ai), why: '' };
    if (!r.items.length) return `<div class="card">Pending. ${r.why}<br><button data-drop="${m.id}">Dismiss</button></div>`;
    return `<div class="card" data-msg="${m.id}">${twice(m, r.items) ? '<small>⚠ You saved the same amount a few minutes ago.</small>' : ''}${r.items.map((i) => {
      // similar names: leave blank so the user chooses
      const like = persons.filter((x) => x.name.toLowerCase().startsWith((i.person ?? '').toLowerCase()));
      const exact = like.find((x) => x.name.toLowerCase() === i.person?.toLowerCase());
      const person = exact?.name ?? (like.length > 1 ? '' : i.person);
      const udhaar = i.person !== undefined;
      const names = [...new Set([...cats.filter((n) => fits(n, i.type)), i.category || 'Other'])];
      return `<fieldset data-type="${i.type}" data-date="${i.date}" data-guess="${c.esc(i.category || 'Other')}">
        <b>${c.rs(i.amount)}</b> <small>${i.date.replace('T', ' ')}</small>
        ${i.type ? '' : '<small>What was this?</small>'}
        <div class="chips">${(udhaar ? Object.keys(UDHAAR) : TYPES).map((t) =>
          `<button data-type="${t}" aria-pressed="${t === i.type}">${UDHAAR[t] ?? t}</button>`).join('')}</div>
        <label>Amount<input class="amount" inputmode="decimal" value="${i.amount / 100}"></label>
        <label><span class="from">${spentLabel[i.type] ?? 'Account'}</span>${select('acc', accList, i.acc)}</label>
        ${udhaar ? `<label>Person ${like.length > 1 && !exact ? '(which one: ' + c.esc(like.map((x) => x.name).join(', ')) + '?)' : ''}
          <input class="person" value="${c.esc(person)}"></label>` : ''}
        <label ${udhaar ? 'hidden' : ''}>To${select('dest', accList, i.to)}</label>
        <label class="catrow" ${udhaar ? 'hidden' : ''}>Category${select('cat', names.map((n) => [n, cats.includes(n) ? n : n + ' (new)']), i.category || 'Other')}</label>
        <label>Comment<input class="note" value="${c.esc(i.comment)}"></label></fieldset>`;
    }).join('')}<button class="primary" data-ok="${m.id}">Confirm</button> <button data-drop="${m.id}">Dismiss</button></div>`;
  };

  screen.innerHTML = `${pending ? `<small>${pending} pending</small>` : ''}${aiError ? `<small>${c.esc(aiError)}</small>` : ''}<ul class="balances pinned">${accounts.map((a) => `<li data-acc="${a.id}" role="button" tabindex="0">${c.esc(a.name)}<b>${c.rs(a.balance)}</b></li>`).join('')}</ul>
    ${messages.map((m) => `<p class="bubble mine">${c.esc(m.text)}</p>${reply(m)}`).join('')
      || '<p class="bubble">Try: “Paid 500 cash for petrol”.</p>'}
    <button id="allok">Confirm all AI entries</button>
    ${c.now().slice(11, 13) >= '18' && todays.length ? `<div class="card">Today: ${todays.length} entries, ${c.rs(todays.reduce((s, t) => s + (t.type === 'refund' ? -t.amount : t.amount), 0))} spent.</div>` : ''}
    <div class="chips">${chips.map((x) => `<button data-chip="${c.esc(x)}">${c.esc(x)}</button>`).join('')}</div>
    <datalist id="past">${chips.map((x) => `<option value="${c.esc(x)}">`).join('')}</datalist>
    <div class="composer"><button id="add" aria-label="Manual entry">+</button>
    <input id="text" list="past" placeholder="e.g. petrol 500 cash" aria-label="Type an entry"><button id="send">Send</button></div>`;
  screen.scrollTop = screen.scrollHeight;
  const $ = (id: string) => screen.querySelector<HTMLInputElement>('#' + id)!;
  const on = (sel: string, fn: (b: HTMLButtonElement) => unknown) =>
    screen.querySelectorAll<HTMLButtonElement>(sel).forEach((b) => (b.onclick = () => void fn(b)));
  $('add').onclick = c.add;
  const cards = [...screen.querySelectorAll<HTMLElement>('[data-acc]')];
  if (cards.length > 3) {
    const toggle = document.createElement('button');
    const show = () => {
      cards.slice(3).forEach((li) => (li.hidden = !allAccounts));
      toggle.textContent = allAccounts ? 'Show fewer ▴' : `${cards.length - 3} more account(s) ▾`;
    };
    toggle.className = 'wide';
    toggle.onclick = () => { allAccounts = !allAccounts; show(); };
    screen.querySelector('.pinned')!.append(toggle);
    show();
  }
  screen.querySelectorAll<HTMLElement>('[data-acc]').forEach((li) => (li.onclick = () => accountSheet(Number(li.dataset.acc), c)));
  const fromAi = messages.filter((m) => m.status === 'pending' && m.ai)
    .map((m) => screen.querySelector<HTMLButtonElement>(`[data-ok="${m.id}"]`)).filter(Boolean);
  $('allok').hidden = fromAi.length < 2;
  $('allok').onclick = () => fromAi.forEach((b) => b!.click());
  const send = async () => {
    const text = $('text').value.trim();
    if (!text) return;
    $('text').value = '';
    const command = await detect(text, c.now());
    const short = shortcuts.find((s) => s.word === text.toLowerCase());
    const stored = short ? `${text}, ${short.text}` : text;
    await run('INSERT INTO messages(text,created,status,ai) VALUES(?,?,?,?)', [stored, c.now(),
      command ? 'cmd' : isQuestion(stored) ? 'question' : 'pending', command ? JSON.stringify(command) : null]);
    await c.refresh();
  };
  $('send').onclick = send;
  on('[data-chip]', (b) => { $('text').value = b.dataset.chip!; return send(); });
  on('[data-run]', async (b) => {
    b.disabled = true;
    await apply(messages.find((m) => m.id === Number(b.dataset.run)), accounts, c.now());
    await c.refresh();
  });
  on('[data-revert]', async (b) => {
    await revert(messages.find((m) => m.id === Number(b.dataset.revert)));
    await c.refresh();
  });
  $('text').onkeydown = (e) => { if (e.key === 'Enter') send(); };
  on('.chips [data-type]', (b) => {
    const set = b.closest('fieldset')!;
    const type = b.dataset.type!;
    set.dataset.type = type;
    set.querySelector('.from')!.textContent = spentLabel[type];
    const list = set.querySelector<HTMLSelectElement>('.cat')!;
    const chosen = list.value;
    list.replaceChildren(...[...cats.filter((n) => fits(n, type)), 'Other'].filter((n, i, a) => a.indexOf(n) === i)
      .map((n) => new Option(n, n, false, n === chosen)));
  });
  screen.querySelectorAll<HTMLButtonElement>('.chips [data-type]').forEach((b) => b.addEventListener('click', () => b.parentElement!.querySelectorAll('button')
    .forEach((x) => x.setAttribute('aria-pressed', String(x === b)))));
  on('[data-drop]', async (b) => {
    await run("UPDATE messages SET status='dismissed' WHERE id=?", [b.dataset.drop]);
    await c.refresh();
  });
  on('[data-undo]', async (b) => {
    await batch([
      { statement: 'UPDATE transactions SET deleted=1 WHERE message_id=?', values: [b.dataset.undo] },
      { statement: "UPDATE messages SET status='pending' WHERE id=?", values: [b.dataset.undo] },
    ]);
    await c.refresh();
  });
  on('[data-ok]', async (b) => {
    const set: { statement: string; values: unknown[] }[] = [];
    for (const f of b.parentElement!.querySelectorAll('fieldset')) {
      const v = (cls: string) => f.querySelector<HTMLInputElement>('.' + cls)!.value;
      const type = f.querySelector<HTMLElement>('[aria-pressed="true"]')?.dataset.type;
      const amount = Math.round(Number(v('amount').replace(/,/g, '')) * 100);
      const from = ['expense', 'fee', 'transfer', 'lend', 'repay'].includes(type!) ? Number(v('acc')) : null;
      const to = type === 'transfer' ? Number(v('dest')) : ['income', 'refund', 'receive', 'borrow'].includes(type!) ? Number(v('acc')) : null;
      if (!type || !(amount > 0) || from === to) return uiSay('Choose a type, an amount and two different accounts for transfers.');
      const category = ['expense', 'income', 'refund'].includes(type) ? v('cat') : null;
      const person = f.querySelector<HTMLInputElement>('.person')?.value.trim() ?? null;
      if (person === '') return uiSay('Who is this? Enter the name.');
      if (person) set.push({ statement: 'INSERT OR IGNORE INTO people(name) VALUES(?)', values: [person] });
      if (category) {
        set.push({ statement: 'INSERT OR IGNORE INTO categories(name) VALUES(?)', values: [category] });
        const word = v('note').toLowerCase().match(/[a-z]{3,}/)?.[0];
        if (word && category !== f.dataset.guess)
          set.push({ statement: 'INSERT OR REPLACE INTO learned VALUES(?,?)', values: [word, category] });
      }
      set.push({
        statement: `INSERT INTO transactions(type,amount,from_acc,to_acc,category_id,comment,date,message_id,person_id)
          VALUES(?,?,?,?,(SELECT id FROM categories WHERE name=?),?,?,?,(SELECT id FROM people WHERE name=?))`,
        values: [type, amount, from, to, category, v('note').trim(), f.dataset.date, b.dataset.ok, person],
      });
    }
    b.disabled = true;
    set.push({ statement: "UPDATE messages SET status='done' WHERE id=?", values: [b.dataset.ok] });
    await batch(set);
    await c.refresh();
  });
}
