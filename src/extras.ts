import { App } from '@capacitor/app';
import { all, run } from './db';
import { uiConfirm, uiPrompt, uiSay } from './ui';

type Fmt = { esc: (s: unknown) => string; rs: (p: number) => string; now: () => string; balances: () => Promise<any[]>; refresh: () => Promise<void> };

export async function editBalance(id: number, c: Fmt) {
  const a = (await c.balances()).find((x) => x.id === id);
  const typed = await uiPrompt(`New amount in ${a.name}`, String(a.balance / 100));
  if (typed === null) return;
  const amount = Math.round(Number(typed.replace(/,/g, '') || NaN) * 100);
  if (!Number.isFinite(amount)) return uiSay('That is not a number.');
  const diff = amount - a.balance;
  if (diff) await run("INSERT INTO transactions(type,amount,from_acc,to_acc,date) VALUES('correction',?,?,?,?)",
    [Math.abs(diff), diff < 0 ? id : null, diff > 0 ? id : null, c.now()]);
  await c.refresh();
}

export async function accountSheet(id: number, c: Fmt) {
  const a = (await c.balances()).find((x) => x.id === id);
  const rows = await all(`SELECT t.*, g.name category, p.name person FROM transactions t
    LEFT JOIN categories g ON g.id=t.category_id LEFT JOIN people p ON p.id=t.person_id
    WHERE t.deleted=0 AND (t.from_acc=? OR t.to_acc=?) ORDER BY t.date DESC`, [id, id]);
  const month = rows.filter((r) => r.date.startsWith(c.now().slice(0, 7)));
  const total = (list: any[]) => list.reduce((s, r) => s + r.amount, 0);
  const spends = month.filter((r) => r.from_acc === id && ['expense', 'fee'].includes(r.type));
  const view = document.createElement('div');
  view.className = 'overlay top';
  view.innerHTML = `<h2>${c.esc(a.name)}: ${c.rs(a.balance)}</h2>
    <ul class="balances"><li>In this month<b>${c.rs(total(month.filter((r) => r.to_acc === id)))}</b></li>
    <li>Out this month<b>${c.rs(total(month.filter((r) => r.from_acc === id)))}</b></li>
    <li>Biggest expense<b>${c.rs(Math.max(0, ...spends.map((r) => r.amount)))}</b></li></ul>
    <button class="edit">Edit amount</button><button class="close">Close</button>
    ${rows.slice(0, 100).map((r) => `<div class="card"><b>${r.to_acc === id ? '+' : '−'}${c.rs(r.amount)}</b> ${r.type}
      ${c.esc(r.person ?? r.category ?? '')}<small>${r.date.replace('T', ' ')} ${c.esc(r.comment)}</small></div>`).join('') || '<p>No history yet.</p>'}`;
  view.querySelector<HTMLButtonElement>('.close')!.onclick = () => view.remove();
  view.querySelector<HTMLButtonElement>('.edit')!.onclick = async () => { view.remove(); await editBalance(id, c); };
  document.body.append(view);
}

export async function notesScreen(screen: HTMLElement, c: Fmt) {
  const notes = await all('SELECT * FROM notes ORDER BY id DESC');
  screen.innerHTML = `<textarea id="note" rows="4" placeholder="Write something to see later"></textarea>
    <button class="primary" id="add">Save note</button>
    ${notes.map((n) => `<div class="card"><p>${c.esc(n.text)}</p><small>${n.updated.replace('T', ' ')}</small>
      <button data-edit="${n.id}">Edit</button><button data-del="${n.id}">Delete</button></div>`).join('')}`;
  const area = screen.querySelector('textarea')!;
  area.value = localStorage.getItem('note') ?? '';
  area.oninput = () => localStorage.setItem('note', area.value);
  screen.querySelector<HTMLButtonElement>('#add')!.onclick = async () => {
    if (!area.value.trim()) return;
    await run('INSERT INTO notes(text,updated) VALUES(?,?)', [area.value.trim(), c.now()]);
    localStorage.removeItem('note');
    await c.refresh();
  };
  screen.querySelectorAll<HTMLButtonElement>('[data-edit],[data-del]').forEach((b) => (b.onclick = async () => {
    const n = notes.find((x) => x.id === Number(b.dataset.edit ?? b.dataset.del));
    if (b.dataset.del) {
      if (await uiConfirm('Delete this note?')) await run('DELETE FROM notes WHERE id=?', [n.id]);
    } else {
      const text = (await uiPrompt('Edit note', n.text))?.trim();
      if (text) await run('UPDATE notes SET text=?, updated=? WHERE id=?', [text, c.now(), n.id]);
    }
    await c.refresh();
  }));
}

export async function dictionary(screen: HTMLElement, c: Fmt) {
  const words = await all('SELECT * FROM dictionary ORDER BY word');
  screen.insertAdjacentHTML('afterbegin', `<details class="card"><summary>My dictionary</summary>
    <label>My word<input id="dword" placeholder="e.g. tel"></label><label>It means<input id="dmean" placeholder="e.g. petrol"></label>
    <button class="primary" id="dadd">Add word</button>
    ${words.map((w) => `<small>${c.esc(w.word)} = ${c.esc(w.meaning)} <button data-word="${c.esc(w.word)}">Remove</button></small>`).join('')}</details>`);
  const value = (id: string) => screen.querySelector<HTMLInputElement>('#' + id)!.value.trim().toLowerCase();
  screen.querySelector<HTMLButtonElement>('#dadd')!.onclick = async () => {
    if (!value('dword') || !value('dmean')) return uiSay('Fill in both boxes.');
    await run('INSERT OR REPLACE INTO dictionary VALUES(?,?)', [value('dword'), value('dmean')]);
    await c.refresh();
  };
  screen.querySelectorAll<HTMLButtonElement>('[data-word]').forEach((b) => (b.onclick = async () => {
    await run('DELETE FROM dictionary WHERE word=?', [b.dataset.word]);
    await c.refresh();
  }));
}

// Back closes a popup, then returns to Chat, then needs a second press to exit.
export function backButton(atHome: () => boolean, goHome: () => void, toast: (t: string) => void) {
  let last = 0;
  App.addListener('backButton', () => {
    if (document.getElementById('lock')) return App.exitApp();
    const dialog = document.querySelector('dialog');
    if (dialog) return dialog.dispatchEvent(new Event('cancel'));
    const sheet = document.querySelector('.overlay');
    if (sheet) return sheet.remove();
    if (!atHome()) return goHome();
    if (Date.now() - last < 2000) return App.exitApp();
    last = Date.now();
    toast('Press back again to close');
  });
}
