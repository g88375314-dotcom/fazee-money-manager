import './style.css';
import { all, batch, openDb, run, setting } from './db';
import { backup, restore } from './backup';
import { chat } from './chat';
import { uiConfirm, uiPrompt, spentLabel } from './ui';
import { backButton, dictionary, editBalance, notesScreen } from './extras';
import { setAccounts } from './parser';
import { editEntry } from './udhaar';
import { backupDue, safetySettings, unlock, viewReceipt } from './safety';
import { aiSettings, readPending, retry } from './ai';
import { statsScreen } from './stats';
import { budgetScreen, summary } from './budget';
import { udhaarScreen } from './udhaar';

const $ = <T extends HTMLElement = HTMLInputElement>(id: string) => document.getElementById(id) as T;
const esc = (s: unknown) => String(s ?? '').replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const rs = (p: number) => 'Rs ' + (p / 100).toLocaleString('en-PK');
const paisa = (s: string) => Math.round(Number(s.replace(/,/g, '').trim() || NaN) * 100);
const now = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16);
const options = (rows: any[], selected?: number) =>
  rows.map((r) => `<option value="${r.id}" ${r.id === selected ? 'selected' : ''}>${esc(r.name)}</option>`).join('');

let tab = 'chat';
let search = '';
let filter = '';
let limit = 100; // keeps History fast with thousands of entries

const balances = async () => { const found = await all(`SELECT a.id, a.name, a.opening
  + COALESCE((SELECT SUM(amount) FROM transactions WHERE to_acc=a.id AND deleted=0),0)
  - COALESCE((SELECT SUM(amount) FROM transactions WHERE from_acc=a.id AND deleted=0),0) AS balance
  FROM accounts a WHERE COALESCE(a.hidden,0)=0 ORDER BY a.id`); setAccounts(found); return found; };

function toast(text: string, undo?: () => Promise<void>) {
  const t = $<HTMLDivElement>('toast');
  t.textContent = text;
  if (undo) {
    const b = document.createElement('button');
    b.textContent = 'Undo';
    b.onclick = async () => { await undo(); t.hidden = true; await render(); };
    t.append(b);
  }
  t.hidden = false;
  clearTimeout(Number(t.dataset.timer));
  t.dataset.timer = String(setTimeout(() => (t.hidden = true), 5000));
}

let drawn = '';
async function render() {
  // Keep opened sections open when the same screen redraws.
  const headings = () => [...document.querySelectorAll('#screen summary')];
  const wasOpen = drawn === tab ? headings().filter((h) => h.parentElement!.hasAttribute('open')).map((h) => h.textContent) : [];
  drawn = tab;
  await draw();
  for (const h of headings()) if (wasOpen.includes(h.textContent)) h.parentElement!.setAttribute('open', '');
}
const spentName = (t: string) => ({ lend: 'Lent', receive: 'Got back', borrow: 'Borrowed', repay: 'Repaid' })[t] ?? t[0].toUpperCase() + t.slice(1);

async function draw() {
  const screen = $<HTMLElement>('screen');
  $<HTMLElement>('title').innerHTML = tab === 'chat' ? '<b>Fazee</b><span>Money Manager</span>'
    : `<b>${tab[0].toUpperCase() + tab.slice(1)}</b>`;
  document.querySelectorAll<HTMLButtonElement>('nav button').forEach((b) =>
    b.setAttribute('aria-current', String(b.dataset.id === tab ? 'page' : false)));
  if (!(await setting('setup'))) return setup();
  if (tab === 'chat') {
    await chat(screen, { esc, rs, now, balances, add: () => form(), refresh: render });
    const h = document.createElement('button');
    h.textContent = 'View history ›';
    h.className = 'link';
    h.onclick = () => { tab = 'history'; render(); };
    screen.querySelector('.balances')!.after(h);
    const line = await summary({ esc, rs, now, refresh: render });
    if (line) h.insertAdjacentHTML('beforebegin', `<div class="card">${line}</div>`);
    if (await backupDue()) h.insertAdjacentHTML('afterend', '<small>No backup in the last 7 days. Go to More &gt; Back up.</small>');
    screen.scrollTop = screen.scrollHeight;
    readPending(now().slice(0, 10)).then((changed) => { if (changed && tab === 'chat') render(); });
  } else if (tab === 'history') {
    const rows = await all(`SELECT t.*, c.name category, f.name source, d.name target, p.name person FROM transactions t
      LEFT JOIN categories c ON c.id=t.category_id LEFT JOIN accounts f ON f.id=t.from_acc LEFT JOIN people p ON p.id=t.person_id
      LEFT JOIN accounts d ON d.id=t.to_acc WHERE t.deleted=0 ORDER BY t.date DESC, t.id DESC`);
    screen.innerHTML = `<button id="back">‹ Back to Chat</button>
      <input id="q" type="search" placeholder="Search name, note or amount" aria-label="Search entries" value="${esc(search)}">
      <select id="f" aria-label="Filter by type">${['', 'expense', 'income', 'transfer', 'refund', 'fee', 'correction', 'lend', 'receive', 'borrow', 'repay']
        .map((v) => `<option value="${v}" ${v === filter ? 'selected' : ''}>${v ? spentName(v) : 'All types'}</option>`).join('')}</select>
      <div id="list" aria-live="polite"></div>`;
    $('back').onclick = () => { tab = 'chat'; render(); };
    const list = () => {
      const shown = rows.filter((r) => (!filter || r.type === filter) &&
        `${r.category} ${r.person} ${r.comment} ${r.source} ${r.target} ${r.amount / 100} ${r.date}`.toLowerCase().includes(search.toLowerCase()));
      let day = '';
      $('list').innerHTML = shown.slice(0, limit).map((r) => {
        const head = r.date.slice(0, 10) === day ? '' : `<h2>${new Date((day = r.date.slice(0, 10)) + 'T12:00')
          .toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}</h2>`;
        return `${head}<details class="card"><summary><b>${rs(r.amount)}</b> ${spentName(r.type)}
          <small>${esc(r.person ?? r.category ?? '')} ${esc([r.source, r.target].filter(Boolean).join(' → '))}</small></summary>
          <small>${r.date.slice(11)} ${esc(r.comment)}</small>
          <button data-edit="${r.id}">Edit</button><button data-receipt="${r.id}">Receipt</button>
          <button data-del="${r.id}">Delete</button></details>`;
      }).join('') || '<p class="empty">No entries found. Try another search, or add one from Chat.</p>';
      if (shown.length > limit) {
        const more = document.createElement('button');
        more.textContent = `Show more (${shown.length - limit})`;
        more.onclick = () => { limit += 100; list(); };
        $('list').append(more);
      }
      $('list').querySelectorAll<HTMLButtonElement>('[data-edit],[data-del],[data-receipt]').forEach((b) => (b.onclick = async () => {
        if (b.dataset.receipt) return viewReceipt(Number(b.dataset.receipt), () => toast('Receipt saved'));
        const row = rows.find((r) => r.id === Number(b.dataset.edit ?? b.dataset.del));
        if (b.dataset.edit) return ['correction', 'lend', 'receive', 'borrow', 'repay'].includes(row.type)
          ? editEntry(row, { esc, refresh: render }) : form(row);
        await run('UPDATE transactions SET deleted=1 WHERE id=?', [row.id]);
        await render();
        toast('Deleted ', () => run('UPDATE transactions SET deleted=0 WHERE id=?', [row.id]));
      }));
    };
    $('q').oninput = () => { search = $('q').value; list(); };
    $('f').onchange = () => { filter = $('f').value; list(); };
    list();
  } else if (tab === 'udhaar') {
    await udhaarScreen(screen, { esc, rs, now, refresh: render });
  } else if (tab === 'budget') {
    await budgetScreen(screen, { esc, rs, now, refresh: render });
  } else if (tab === 'stats') {
    await statsScreen(screen, { esc, rs, now, refresh: render });
  } else if (tab === 'notes') {
    await notesScreen(screen, { esc, rs, now, balances, refresh: render });
  } else if (tab === 'more') {
    const cats = await all('SELECT * FROM categories ORDER BY hidden, name');
    screen.innerHTML = `<div class="card"><h2>Backup</h2><button class="primary" id="backup">Back up now</button>
      <label>Restore from file<input type="file" id="file" accept=".json,application/json"></label></div>
      <details class="card"><summary>Accounts</summary><button id="newacc">Add account</button>
      ${(await balances()).map((a) => `<div class="card row"><span>${esc(a.name)}<br><b>${rs(a.balance)}</b></span><button data-amount="${a.id}">Edit amount</button><button data-ren="${a.id}">Rename</button>
        ${a.id === 1 ? '<small>Main account</small>' : `<button data-drop="${a.id}">Delete</button>`}</div>`).join('')}
      </details>
      <details class="card"><summary>Categories</summary><button id="new">Add expense category</button><button id="newin">Add income source</button>
      ${cats.map((c) => `<div class="card row"><span>${esc(c.name)} ${c.hidden ? '(hidden)' : ''}</span>
        <button data-name="${c.id}">Rename</button><button data-hide="${c.id}">${c.hidden ? 'Show' : 'Hide'}</button></div>`).join('')}</details>`;
    $('backup').onclick = () => backup().catch((e) => toast('Backup not shared: ' + e.message));
    $('file').onchange = async () => {
      if (await restore($('file').files![0])) { await render(); toast('Restored'); }
    };
    $('newin').onclick = async () => {
      const n = (await uiPrompt('Income source name'))?.trim();
      if (n) { await run("INSERT INTO categories(name,kind) VALUES(?,'income')", [n]); await render(); }
    };
    const accs = await balances();
    screen.querySelectorAll<HTMLButtonElement>('[data-amount]').forEach((b) =>
      (b.onclick = () => editBalance(Number(b.dataset.amount), { esc, rs, now, balances, refresh: render })));
    $('newacc').onclick = async () => {
      const name = (await uiPrompt('Account name'))?.trim();
      if (!name) return;
      const opening = paisa((await uiPrompt('Money in it now', '0')) ?? '');
      if (!Number.isFinite(opening)) return toast('Not a number.');
      await run('INSERT INTO accounts(name,opening) VALUES(?,?)', [name, opening]);
      await render();
    };
    screen.querySelectorAll<HTMLButtonElement>('[data-ren],[data-drop]').forEach((b) => (b.onclick = async () => {
      const a = accs.find((x) => x.id === Number(b.dataset.ren ?? b.dataset.drop));
      if (b.dataset.ren) {
        const name = (await uiPrompt('Account name', a.name))?.trim();
        if (name) await run('UPDATE accounts SET name=? WHERE id=?', [name, a.id]);
      } else {
        if (a.balance) return toast('Transfer the money out first.');
        if (await uiConfirm(`Delete ${a.name}? Its old entries stay in History.`)) await run('UPDATE accounts SET hidden=1 WHERE id=?', [a.id]);
      }
      await render();
    }));
    const ask = async (old = '') => (await uiPrompt('Category name', old))?.trim();
    $('new').onclick = async () => {
      const n = await ask();
      if (n) { await run('INSERT INTO categories(name) VALUES(?)', [n]); await render(); }
    };
    screen.querySelectorAll<HTMLButtonElement>('[data-name],[data-hide]').forEach((b) => (b.onclick = async () => {
      if (b.dataset.hide) await run('UPDATE categories SET hidden=1-hidden WHERE id=?', [b.dataset.hide]);
      else {
        const n = await ask(cats.find((c) => c.id === Number(b.dataset.name)).name);
        if (n) await run('UPDATE categories SET name=? WHERE id=?', [n, b.dataset.name]);
      }
      await render();
    }));
    await aiSettings(screen, toast);
    await safetySettings(screen, toast, render);
    await dictionary(screen, { esc, rs, now, balances, refresh: render });
  } else {
    screen.innerHTML = '<p class="empty">Arrives in a later stage.</p>';
  }
}

async function setup() {
  const accounts = await balances();
  $<HTMLElement>('screen').innerHTML = `<div class="card"><b>Welcome to Fazee</b><small>1. Enter the money you have now.
    2. Type entries in Chat, like "petrol 500 cash", and confirm.
    3. Back up often from More.</small></div>
    ${accounts.map((a) => `<label>${esc(a.name)}<input id="a${a.id}" inputmode="decimal" value="0"></label>`).join('')}
    <label>Salary day of month<input id="day" type="number" min="1" max="31" value="1"></label>
    <button class="primary" id="done">Start</button>`;
  $('done').onclick = async () => {
    const values = accounts.map((a) => paisa($(`a${a.id}`).value));
    const day = Number($('day').value);
    if (values.some((v) => !Number.isFinite(v) || v < 0) || !(day >= 1 && day <= 31)) return toast('Check the numbers.');
    await batch([
      ...accounts.map((a, i) => ({ statement: 'UPDATE accounts SET opening=? WHERE id=?', values: [values[i], a.id] })),
      { statement: "INSERT OR REPLACE INTO settings VALUES('salary_day',?)", values: [String(day)] },
      { statement: "INSERT OR REPLACE INTO settings VALUES('setup','1')", values: [] },
    ]);
    await render();
  };
}

const KINDS: Record<string, string> = { expense: 'Expense', income: 'Income', transfer: 'Transfer', refund: 'Refund', fee: 'Fee', correction: 'Correction' };

async function form(old?: any) {
  const accounts = await balances();
  const cats = await all('SELECT * FROM categories WHERE hidden=0 OR id=? ORDER BY name', [old?.category_id ?? 0]);
  const draft = old ? null : JSON.parse(localStorage.getItem('draft') ?? 'null');
  const d = draft ?? {
    type: old?.type ?? 'expense', amount: old ? String(old.amount / 100) : '',
    acc: String(old?.from_acc ?? old?.to_acc ?? 1), to: String(old?.to_acc ?? 2),
    cat: String(old?.category_id ?? ''), comment: old?.comment ?? '', date: old?.date ?? now(),
  };
  let type: string = d.type;
  $<HTMLElement>('title').innerHTML = `<b>${old ? 'Edit entry' : 'New entry'}</b>`;
  $<HTMLElement>('screen').innerHTML = `
    <div class="chips" role="group" aria-label="Entry type">${Object.entries(KINDS).filter(([k]) => !old || k !== 'correction')
      .map(([k, v]) => `<button data-kind="${k}">${v}</button>`).join('')}</div>
    <label><span id="amountLabel">Amount</span><input id="amount" inputmode="decimal" placeholder="Rs 0" aria-describedby="error"></label>
    <label><span id="fromLabel">Spent from</span><select id="acc">${options(accounts)}</select></label>
    <label id="toRow">To<select id="to">${options(accounts)}</select></label>
    <label id="catRow"><span id="catLabel">Category</span><select id="cat"></select></label>
    <label>Note (optional)<input id="comment"></label>
    <label>Date and time<input id="date" type="datetime-local"></label>
    <small id="error" class="error" role="alert"></small>
    <button class="primary" id="save">Save</button><button id="cancel">Cancel</button>`;
  const ids = ['amount', 'acc', 'to', 'cat', 'comment', 'date'];
  const keep = () => {
    if (!old) localStorage.setItem('draft', JSON.stringify({ type, ...Object.fromEntries(ids.map((i) => [i, $(i).value])) }));
  };
  // Each type shows only its own fields and categories.
  const fit = (chosen: string) => {
    $<HTMLElement>('amountLabel').textContent = type === 'correction' ? 'Correct balance now' : 'Amount';
    $<HTMLElement>('fromLabel').textContent = spentLabel[type];
    $<HTMLElement>('toRow').hidden = type !== 'transfer';
    $<HTMLElement>('catRow').hidden = !['expense', 'income', 'refund'].includes(type);
    $<HTMLElement>('catLabel').textContent = type === 'income' ? 'Source' : 'Category';
    $('cat').innerHTML = options(cats.filter((c) => c.kind === 'both' || (c.kind === 'income') === (type === 'income')
      || c.id === old?.category_id), Number(chosen));
    document.querySelectorAll<HTMLElement>('[data-kind]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.kind === type)));
  };
  ids.filter((k) => k !== 'cat').forEach((k) => ($(k).value = d[k]));
  for (const k of ['acc', 'to']) if (($(k) as unknown as HTMLSelectElement).selectedIndex < 0) ($(k) as unknown as HTMLSelectElement).selectedIndex = 0;
  fit(d.cat);
  ids.forEach((k) => ($(k).oninput = keep));
  document.querySelectorAll<HTMLButtonElement>('[data-kind]').forEach((b) => (b.onclick = () => {
    type = b.dataset.kind!;
    fit($('cat').value);
    keep();
  }));
  const fail = (message: string, field = 'amount') => {
    $<HTMLElement>('error').textContent = message;
    $(field).setAttribute('aria-invalid', 'true');
    $(field).focus();
  };
  const leave = () => { localStorage.removeItem('draft'); render(); };
  $('cancel').onclick = leave;
  $('save').onclick = async () => {
    ids.forEach((k) => $(k).removeAttribute('aria-invalid'));
    const acc = Number($('acc').value);
    let amount = paisa($('amount').value);
    let from: number | null = ['expense', 'fee', 'transfer'].includes(type) ? acc : null;
    let to: number | null = ['income', 'refund'].includes(type) ? acc : type === 'transfer' ? Number($('to').value) : null;
    if (!Number.isFinite(amount) || amount < 0) return fail('Enter the amount in numbers.');
    if (!$('date').value) return fail('Choose a date.', 'date');
    if (type === 'correction') {
      const diff = amount - accounts.find((a) => a.id === acc).balance;
      amount = Math.abs(diff);
      if (diff > 0) to = acc; else from = acc;
    }
    if (!amount) return fail(type === 'correction' ? 'The balance already matches.' : 'The amount must be above zero.');
    if (from === to) return fail('Choose two different accounts.', 'to');
    const category = ['expense', 'income', 'refund'].includes(type) ? Number($('cat').value) || null : null;
    const values = [type, amount, from, to, category, $('comment').value.trim(), $('date').value];
    ($('save') as unknown as HTMLButtonElement).disabled = true;
    await run(old
      ? 'UPDATE transactions SET type=?,amount=?,from_acc=?,to_acc=?,category_id=?,comment=?,date=? WHERE id=?'
      : 'INSERT INTO transactions(type,amount,from_acc,to_acc,category_id,comment,date) VALUES(?,?,?,?,?,?,?)',
      old ? [...values, old.id] : values);
    leave();
    toast('Saved');
  };
}

document.body.insertAdjacentHTML('beforeend', '<div id="toast" hidden role="status"></div>');
for (const [id, label] of [['chat', 'Chat'], ['udhaar', 'Udhaar'], ['budget', 'Budget'], ['stats', 'Stats'], ['notes', 'Notes'], ['more', 'More']]) {
  const b = document.createElement('button');
  const icon: Record<string, string> = { chat: 'M4 5h16v11H9l-5 4z', udhaar: 'M7 8h13l-4-4M17 16H4l4 4', budget: 'M12 3a9 9 0 1 0 9 9h-9z',
    stats: 'M5 20v-7M12 20V4M19 20v-11', more: 'M5 12h.01M12 12h.01M19 12h.01',
    notes: 'M6 3h12v18H6zM9 8h6M9 12h6M9 16h3' };
  b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${icon[id]}"/></svg>${label}`;
  b.dataset.id = id;
  b.onclick = () => { tab = id; render(); };
  $<HTMLElement>('tabs').append(b);
}
window.addEventListener('unhandledrejection', (e) => toast('Not saved: ' + (e.reason?.message ?? e.reason)));
window.addEventListener('online', () => { retry(); if (tab === 'chat') render(); });
let hiddenAt = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) hiddenAt = Date.now();
  else if (Date.now() - hiddenAt > 30000) unlock();
});
backButton(() => tab === 'chat', () => { tab = 'chat'; render(); }, toast);
unlock().then(openDb).then(render).catch((e) => ($<HTMLElement>('screen').textContent = 'Database could not open: ' + e.message));
