import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import { icons } from './icons';
import { all, run } from './db';
import { attachOverlayDismiss, uiConfirm, uiPrompt, uiSay } from './ui';

type Fmt = { esc: (s: unknown) => string; rs: (p: number) => string; now: () => string; balances: () => Promise<any[]>; refresh: () => Promise<void> };

export async function editBalance(id: number, c: Fmt) {
  const a = (await c.balances()).find((x) => x.id === id);
  if (!a) return uiSay('That account is hidden or no longer exists.');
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
  if (!a) return uiSay('That account is hidden or no longer exists.');
  const rows = await all(`SELECT t.*, g.name category, p.name person FROM transactions t
    LEFT JOIN categories g ON g.id=t.category_id LEFT JOIN people p ON p.id=t.person_id
    WHERE t.deleted=0 AND (t.from_acc=? OR t.to_acc=?) ORDER BY t.date DESC`, [id, id]);
  const month = rows.filter((r) => r.date.startsWith(c.now().slice(0, 7)));
  const total = (list: any[]) => list.reduce((s, r) => s + r.amount, 0);
  const spends = month.filter((r) => r.from_acc === id && ['expense', 'fee'].includes(r.type));
  const view = document.createElement('div');
  view.className = 'overlay top';
  view.innerHTML = `<h2>${c.esc(a.name)}: ${c.rs(a.balance)}</h2>
    <ul class="balances"><li data-tone="pos">In this month<b class="tone-amt">${c.rs(total(month.filter((r) => r.to_acc === id)))}</b></li>
    <li data-tone="neg">Out this month<b class="tone-amt">${c.rs(total(month.filter((r) => r.from_acc === id)))}</b></li>
    <li data-tone="warn">Biggest expense<b class="tone-amt">${c.rs(Math.max(0, ...spends.map((r) => r.amount)))}</b></li></ul>
    <div class="actions"><button class="primary edit">${icons.pencil} Edit amount</button><button class="close">Close</button></div>
    ${rows.slice(0, 100).map((r) => `<div class="card" data-tone="${r.to_acc === id ? 'pos' : 'neg'}"><b class="tone-amt">${r.to_acc === id ? '+' : '−'}${c.rs(r.amount)}</b> ${r.type}
      ${c.esc(r.person ?? r.category ?? '')}<small>${r.date.replace('T', ' ')} ${c.esc(r.comment)}</small></div>`).join('') || '<p>No history yet.</p>'}`;
  const closeView = attachOverlayDismiss(view, () => view.remove());
  view.querySelector<HTMLButtonElement>('.close')!.onclick = closeView;
  view.querySelector<HTMLButtonElement>('.edit')!.onclick = async () => { closeView(); await editBalance(id, c); };
  document.body.append(view);
}

export async function notesScreen(screen: HTMLElement, c: Fmt) {
  const notes = await all('SELECT * FROM notes ORDER BY id DESC');
  screen.innerHTML = `<textarea id="note" rows="4" placeholder="Write something to see later"></textarea>
    <div class="actions"><button class="primary" id="add">Save note</button></div>
    ${notes.map((n) => `<div class="card"><p>${c.esc(n.text)}</p>
      <div class="row"><span><small>${n.updated.replace('T', ' ')}</small></span>
      <button class="icon-btn sm" data-edit="${n.id}" title="Edit note" aria-label="Edit note">${icons.pencil}</button></div></div>`).join('') || '<p class="muted-note">No saved notes yet.</p>'}`;
  const area = screen.querySelector('textarea')!;
  area.value = localStorage.getItem('note') ?? '';
  area.oninput = () => localStorage.setItem('note', area.value);
  screen.querySelector<HTMLButtonElement>('#add')!.onclick = async () => {
    if (!area.value.trim()) return;
    await run('INSERT INTO notes(text,updated) VALUES(?,?)', [area.value.trim(), c.now()]);
    localStorage.removeItem('note');
    await c.refresh();
  };
  screen.querySelectorAll<HTMLButtonElement>('[data-edit]').forEach((b) => (b.onclick = () => {
    const n = notes.find((x) => x.id === Number(b.dataset.edit));
    if (!n) return;
    const view = document.createElement('div');
    view.className = 'overlay';
    view.innerHTML = `<h2>Edit note</h2><label>Note<textarea name="text" rows="5">${c.esc(n.text)}</textarea></label>
      <div class="actions"><button class="primary ok">Save</button><button class="no">Cancel</button>
      <button class="drop danger">${icons.trash} Delete</button></div>`;
    const closeView = attachOverlayDismiss(view, () => view.remove());
    view.querySelector<HTMLButtonElement>('.no')!.onclick = closeView;
    view.querySelector<HTMLButtonElement>('.ok')!.onclick = async () => {
      const text = view.querySelector<HTMLTextAreaElement>('textarea')!.value.trim();
      if (!text) return;
      await run('UPDATE notes SET text=?, updated=? WHERE id=?', [text, c.now(), n.id]);
      closeView();
      await c.refresh();
    };
    view.querySelector<HTMLButtonElement>('.drop')!.onclick = async () => {
      if (!(await uiConfirm('Delete this note?'))) return;
      await run('DELETE FROM notes WHERE id=?', [n.id]);
      closeView();
      await c.refresh();
    };
    document.body.append(view);
  }));
}

export async function dictionary(screen: HTMLElement, c: Fmt) {
  const words = await all('SELECT * FROM dictionary ORDER BY word');
  screen.insertAdjacentHTML('afterbegin', `<details class="card"><summary>My dictionary</summary>
    <label>My word<input id="dword" placeholder="e.g. tel"></label><label>It means<input id="dmean" placeholder="e.g. petrol"></label>
    <div class="actions"><button class="primary" id="dadd">Add word</button></div>
    ${words.map((w) => `<div class="row"><span><b>${c.esc(w.word)}</b> = ${c.esc(w.meaning)}</span>
      <button class="icon-btn danger" data-word="${c.esc(w.word)}" title="Remove" aria-label="Remove">${icons.trash}</button></div>`).join('')}</details>`);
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
  if (!Capacitor.isNativePlatform()) return;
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
