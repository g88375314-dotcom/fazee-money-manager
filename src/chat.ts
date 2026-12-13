import { all, batch, run } from './db';
import { parse } from './parser';
import { UDHAAR, parseUdhaar, people, unclear } from './udhaar';

type Ctx = { esc: (s: unknown) => string; rs: (p: number) => string; now: () => string;
  balances: () => Promise<any[]>; add: () => void; refresh: () => Promise<void> };
const TYPES = ['expense', 'income', 'transfer', 'refund', 'fee'];

export async function chat(screen: HTMLElement, c: Ctx) {
  const accounts = await c.balances();
  const cats = (await all('SELECT name FROM categories WHERE hidden=0')).map((r) => r.name);
  const learned = Object.fromEntries((await all('SELECT * FROM learned')).map((r) => [r.word, r.category]));
  const messages = (await all("SELECT * FROM messages WHERE status!='dismissed' ORDER BY id DESC LIMIT 20")).reverse();
  const saved = await all('SELECT * FROM transactions WHERE deleted=0 AND message_id IS NOT NULL');
  const persons = await people();
  const select = (cls: string, list: [string | number, string][], value: unknown) =>
    `<select class="${cls}">${list.map(([v, l]) =>
      `<option value="${c.esc(v)}" ${v === value ? 'selected' : ''}>${c.esc(l)}</option>`).join('')}</select>`;
  const accList = accounts.map((a): [number, string] => [a.id, a.name]);

  const reply = (m: any) => {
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
    const u = parseUdhaar(m.text, m.created);
    let r = u ? { items: u, why: '' } : parse(m.text, m.created, learned, cats);
    const asked = r.items.length === 1 && !r.items[0].type && !r.items[0].category ? unclear(m.text, m.created) : null;
    if (asked) r = { items: asked, why: '' };
    if (!r.items.length) return `<div class="card">Pending. ${r.why}<br><button data-drop="${m.id}">Dismiss</button></div>`;
    return `<div class="card" data-msg="${m.id}">${r.items.map((i) => {
      // similar names: leave blank so the user chooses
      const like = persons.filter((x) => x.name.toLowerCase().startsWith((i.person ?? '').toLowerCase()));
      const exact = like.find((x) => x.name.toLowerCase() === i.person?.toLowerCase());
      const person = exact?.name ?? (like.length > 1 ? '' : i.person);
      const udhaar = i.person !== undefined;
      const names = [...new Set([...cats, i.category || 'Other'])];
      return `<fieldset data-date="${i.date}" data-guess="${c.esc(i.category || 'Other')}">
        <b>${c.rs(i.amount)}</b> <small>${i.date.replace('T', ' ')}</small>
        ${i.type ? '' : '<small>What was this?</small>'}
        <div class="chips">${(udhaar ? Object.keys(UDHAAR) : TYPES).map((t) =>
          `<button data-type="${t}" aria-pressed="${t === i.type}">${UDHAAR[t] ?? t}</button>`).join('')}</div>
        <label>Amount<input class="amount" inputmode="decimal" value="${i.amount / 100}"></label>
        <label>Account${select('acc', accList, i.acc)}</label>
        ${udhaar ? `<label>Person ${like.length > 1 && !exact ? '(which one: ' + c.esc(like.map((x) => x.name).join(', ')) + '?)' : ''}
          <input class="person" value="${c.esc(person)}"></label>` : ''}
        <label ${udhaar ? 'hidden' : ''}>To (transfers only)${select('dest', accList, i.to)}</label>
        <label ${udhaar ? 'hidden' : ''}>Category${select('cat', names.map((n) => [n, cats.includes(n) ? n : n + ' (new)']), i.category || 'Other')}</label>
        <label>Comment<input class="note" value="${c.esc(i.comment)}"></label></fieldset>`;
    }).join('')}<button class="primary" data-ok="${m.id}">Confirm</button> <button data-drop="${m.id}">Dismiss</button></div>`;
  };

  screen.innerHTML = `<ul class="balances">${accounts.map((a) => `<li>${c.esc(a.name)}<b>${c.rs(a.balance)}</b></li>`).join('')}</ul>
    ${messages.map((m) => `<p class="bubble mine">${c.esc(m.text)}</p>${reply(m)}`).join('')
      || '<p class="bubble">Try: “Paid 500 cash for petrol”.</p>'}
    <div class="composer"><button id="add" aria-label="Manual entry">+</button>
    <input id="text" placeholder="Type an entry"><button id="send">Send</button></div>`;
  screen.scrollTop = screen.scrollHeight;
  const $ = (id: string) => screen.querySelector<HTMLInputElement>('#' + id)!;
  const on = (sel: string, fn: (b: HTMLButtonElement) => unknown) =>
    screen.querySelectorAll<HTMLButtonElement>(sel).forEach((b) => (b.onclick = () => void fn(b)));
  $('add').onclick = c.add;
  const send = async () => {
    const text = $('text').value.trim();
    if (!text) return;
    $('text').value = '';
    await run("INSERT INTO messages(text,created,status) VALUES(?,?,'pending')", [text, c.now()]);
    await c.refresh();
  };
  $('send').onclick = send;
  $('text').onkeydown = (e) => { if (e.key === 'Enter') send(); };
  on('[data-type]', (b) => b.parentElement!.querySelectorAll('button')
    .forEach((x) => x.setAttribute('aria-pressed', String(x === b))));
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
      if (!type || !(amount > 0) || from === to) return alert('Choose a type, an amount and two different accounts for transfers.');
      const category = ['expense', 'income', 'refund', 'fee'].includes(type) ? v('cat') : null;
      const person = f.querySelector<HTMLInputElement>('.person')?.value.trim() ?? null;
      if (person === '') return alert('Who is this? Enter the name.');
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
