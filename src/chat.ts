import { accTone, entryTone, uiConfirm, uiSay, spentLabel } from './ui';
import { all, batch, run } from './db';
import { icons } from './icons';
import { parse, Item, Result } from './parser';
import { translate } from './words';
import { accountSheet } from './extras';
import { apply, card, detect, revert } from './powers';
import { aiError, isQuestion, localQuery, retry } from './ai';
import { UDHAAR, parseUdhaar, people, unclear } from './udhaar';
import { safeJsonParse } from './utils';

type Ctx = { esc: (s: unknown) => string; rs: (p: number) => string; now: () => string;
  balances: () => Promise<any[]>; add: () => void; edit: (row: any) => void; refresh: () => Promise<void> };
const TYPES = ['expense', 'income', 'transfer', 'refund', 'fee'];
const UDHAAR_TYPES = ['lend', 'receive', 'borrow', 'repay'];
const TYPE_LABEL: Record<string, string> = {
  ...UDHAAR,
  expense: 'Expense',
  income: 'Income',
  transfer: 'Transfer',
  refund: 'Refund',
  fee: 'Fee',
  correction: 'Correction',
};

let allAccounts = false;

export async function chat(screen: HTMLElement, c: Ctx) {
  const accounts = await c.balances();
  const kinds = await all('SELECT id, name, kind, parent FROM categories WHERE hidden=0 ORDER BY name');
  const mainCats = kinds.filter((k) => !k.parent);
  const cats: string[] = mainCats.map((r) => r.name);
  const allNames: string[] = kinds.map((r) => r.name);
  const childrenOf = (mainName: string) => {
    const p = mainCats.find((k) => k.name === mainName);
    return p ? kinds.filter((k) => k.parent === p.id).map((k) => k.name) : [];
  };
  const fits = (name: string, type: string) => {
    const kind = kinds.find((k) => k.name === name)?.kind;
    return kind === 'both' || (kind === 'income') === (type === 'income');
  };
  const learned = Object.fromEntries((await all('SELECT * FROM learned')).map((r) => [r.word, r.category]));
  const messages = (await all("SELECT * FROM messages WHERE status!='dismissed' ORDER BY id DESC LIMIT 20")).reverse();
  const msgIds = messages.map((m) => m.id).join(',') || '0';
  const saved = await all(`SELECT * FROM transactions WHERE deleted=0 AND message_id IN (${msgIds})`);
  const persons = await people();
  const select = (cls: string, list: [string | number, string][], value: unknown) =>
    `<select class="${cls}">${list.map(([v, l]) =>
      `<option value="${c.esc(v)}" ${v === value ? 'selected' : ''}>${c.esc(l)}</option>`).join('')}</select>`;
  const accList = accounts.map((a): [number, string] => [a.id, a.name]);
  const accName = (id: number | null) => accounts.find((a) => a.id === id)?.name ?? '';
  const catName = (id: number | null) => kinds.find((k) => k.id === id)?.name ?? '';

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
  for (const m of messages) readings.set(m.id, await parseUdhaar(translate(m.text, words), m.created, accounts));

  const renderDetails = (m: any, rows: any[]) => {
    if (!rows.length) {
      return `<div class="done-details" hidden>
        <div class="done-detail-row"><span>Status</span><b>Removed from ledger</b></div>
        <div class="done-detail-row"><span>Date</span><b>${c.esc((m.created ?? '').replace('T', ' '))}</b></div>
        <div class="actions">
          <button class="icon-btn sm" data-undo="${m.id}" title="Restore as draft" aria-label="Restore as draft">${icons.undo}</button>
          <button class="icon-btn sm danger" data-drop="${m.id}" title="Delete" aria-label="Delete">${icons.trash}</button>
        </div>
      </div>`;
    }
    const itemsHtml = rows.map((t) => {
      const person = persons.find((p) => p.id === t.person_id)?.name;
      const cat = catName(t.category_id);
      const from = accName(t.from_acc);
      const to = accName(t.to_acc);
      const accText = from && to ? `${from} → ${to}` : (from || to);
      return `
        <div class="done-detail-row"><span>Type</span><b>${c.esc(TYPE_LABEL[t.type] ?? t.type)}</b></div>
        <div class="done-detail-row"><span>Amount</span><b>${c.rs(t.amount)}</b></div>
        ${person ? `<div class="done-detail-row"><span>Person</span><b>${c.esc(person)}</b></div>` : ''}
        ${cat ? `<div class="done-detail-row"><span>Category</span><b>${c.esc(cat)}</b></div>` : ''}
        ${accText ? `<div class="done-detail-row"><span>Account</span><b>${c.esc(accText)}</b></div>` : ''}
        <div class="done-detail-row"><span>Date</span><b>${c.esc((t.date ?? '').replace('T', ' '))}</b></div>
        ${t.comment ? `<div class="done-detail-row"><span>Note</span><b>${c.esc(t.comment)}</b></div>` : ''}`;
    }).join('');
    return `<div class="done-details" hidden>
      ${itemsHtml}
      <div class="actions">
        <button class="icon-btn sm" data-undo="${m.id}" title="Undo entry" aria-label="Undo entry">${icons.undo}</button>
        <button class="icon-btn sm danger" data-del-msg="${m.id}" title="Delete entry" aria-label="Delete entry">${icons.trash}</button>
      </div>
    </div>`;
  };

  const reply = (m: any) => {
    if (commands[m.id]) return commands[m.id];
    if (m.status === 'question') {
      const q = localQuery(m.text, c.now().slice(0, 10)) ?? safeJsonParse<{ term: string; from: string; to: string } | null>(m.ai, null);
      // The app does the arithmetic, never the AI.
      const total = q && spends.filter((t) => t.d.slice(0, q.from.length) >= q.from && t.d.slice(0, q.to.length) <= q.to
        && t.words.includes(String(q.term ?? '').toLowerCase())).reduce((s, t) => s + (t.type === 'refund' ? -t.amount : t.amount), 0);
      return `<div class="card" data-tone="info">${q ? `${c.esc(q.term || 'All spending')} (${c.esc(q.from)}${q.to !== q.from ? ' to ' + c.esc(q.to) : ''}): <b class="tone-amt">${c.rs(total)}</b>`
        : 'I need AI for this question. Try: how much on petrol this month?'}
        <div class="actions"><button data-drop="${m.id}">Dismiss</button></div></div>`;
    }
    if (m.status === 'done') {
      const rows = saved.filter((t) => t.message_id === m.id);
      const first = rows[0];
      const tone = first ? entryTone(first.type) : '';
      const tag = first
        ? (persons.find((p) => p.id === first.person_id)?.name
          ?? catName(first.category_id)
          ?? accName(first.from_acc ?? first.to_acc))
        : '';
      const detail = rows.length
        ? [rows.map((t) => c.rs(t.amount)).join(' + '), tag].filter(Boolean).join(' · ')
        : 'Removed';
      return `<div class="done-wrap">
        <div class="done-bar" ${tone ? `data-tone="${tone}"` : ''}>
          <span class="done-summary">${rows.length ? icons.check : ''}<span class="${tone ? 'tone-amt' : ''}">${c.esc(detail)}</span></span>
          <div class="done-actions">
            <button class="icon-btn sm" ${rows.length ? `data-edit-msg="${m.id}"` : `data-undo="${m.id}"`} title="Edit entry" aria-label="Edit entry">${icons.pencil}</button>
            <button class="icon-btn sm chev-btn" data-details="${m.id}" title="Entry details" aria-label="Entry details" aria-expanded="false">${icons.chevron}</button>
          </div>
        </div>
        ${renderDetails(m, rows)}
      </div>`;
    }
    const u = readings.get(m.id);
    let r: Result = u ? { items: u, why: '' } : parse(translate(m.text, words), m.created, learned, allNames);
    const asked = r.items.length === 1 && !r.items[0].type && !r.items[0].category ? unclear(m.text, m.created) : null;
    if (asked) r = { items: asked, why: '' };
    if (m.ai && !u && (!r.items.length || r.items.some((i) => !i.type))) {
      const aiItems = safeJsonParse<Item[] | null>(m.ai, null);
      if (Array.isArray(aiItems) && aiItems.length) r = { items: aiItems, why: '' };
    }
    if (!r.items.length) return `<div class="card" data-tone="warn">Pending. ${c.esc(r.why)}<div class="actions"><button data-drop="${m.id}">Dismiss</button></div></div>`;
    const draftTone = entryTone(r.items[0]?.type ?? '') || 'info';
    return `<div class="card" data-tone="${draftTone}" data-msg="${m.id}">${twice(m, r.items) ? '<small>⚠ You saved the same amount a few minutes ago.</small>' : ''}${r.items.map((i) => {
      // similar names: leave blank so the user chooses
      const needle = (i.person ?? '').trim().toLowerCase();
      const like = needle ? persons.filter((x) => x.name.toLowerCase().startsWith(needle)) : [];
      const exact = needle ? like.find((x) => x.name.toLowerCase() === needle) : undefined;
      const person = exact?.name ?? (like.length > 1 ? '' : i.person ?? '');
      const udhaar = i.person !== undefined || UDHAAR_TYPES.includes(i.type);
      const matchedCat = kinds.find((k) => k.name.toLowerCase() === (i.category || '').toLowerCase());
      const parentCat = matchedCat?.parent ? kinds.find((k) => k.id === matchedCat.parent) : matchedCat;
      const chosenMain = parentCat?.name ?? (i.category || 'Other');
      const chosenSub = matchedCat?.parent ? matchedCat.name : '';
      const names = [...new Set([...cats.filter((n) => fits(n, i.type)), ...(parentCat || !i.category ? [chosenMain] : [i.category])])];
      const subs = childrenOf(chosenMain);
      return `<fieldset data-type="${i.type}" data-date="${i.date}" data-guess="${c.esc(i.category || 'Other')}">
        <b>${c.rs(i.amount)}</b> <small>${i.date.replace('T', ' ')}</small>
        ${i.type ? '' : '<small>What was this?</small>'}
        <div class="chips">${(udhaar ? Object.keys(UDHAAR) : TYPES).map((t) =>
          `<button data-type="${t}" aria-pressed="${t === i.type}">${UDHAAR[t] ?? t}</button>`).join('')}</div>
        <label>Amount<input class="amount" inputmode="decimal" value="${i.amount / 100}"></label>
        <label><span class="from">${spentLabel[i.type] ?? 'Account'}</span>${select('acc', accList, i.acc)}</label>
        <label class="personrow" ${udhaar ? '' : 'hidden'}>Person ${like.length > 1 && !exact ? '(which one: ' + c.esc(like.map((x) => x.name).join(', ')) + '?)' : ''}
          <input class="person" value="${c.esc(person)}"></label>
        <label class="to" ${udhaar || i.type !== 'transfer' ? 'hidden' : ''}>To${select('dest', accList, i.to)}</label>
        <label class="catrow" ${udhaar || ['transfer', 'fee'].includes(i.type) ? 'hidden' : ''}>Category${select('cat', names.map((n) => [n, allNames.includes(n) ? n : n + ' (new)']), chosenMain)}</label>
        <label class="subrow" ${udhaar || ['transfer', 'fee'].includes(i.type) || !subs.length ? 'hidden' : ''}>Sub-category${select('subcat', [['', `General (${chosenMain})`], ...subs.map((s): [string, string] => [s, s])], chosenSub)}</label>
        <label>Comment<input class="note" value="${c.esc(i.comment)}"></label></fieldset>`;
    }).join('')}<div class="actions"><button class="primary" data-ok="${m.id}">${icons.check} Confirm</button><button data-drop="${m.id}">Dismiss</button></div></div>`;
  };

  /* Fixed compact account strip inside header */
  const accStrip = document.getElementById('accStrip');
  if (accStrip) {
    accStrip.hidden = false;
    accStrip.innerHTML = `<ul class="balances">${accounts.map((a) => `<li data-acc="${a.id}" data-tone="${accTone(a.name, a.balance)}" role="button" tabindex="0"><span>${c.esc(a.name)}</span><b class="tone-amt">${c.rs(a.balance)}</b></li>`).join('')}</ul>`;
    const cards = [...accStrip.querySelectorAll<HTMLElement>('[data-acc]')];
    if (cards.length > 3) {
      const toggle = document.createElement('button');
      const show = () => {
        cards.slice(3).forEach((li) => (li.hidden = !allAccounts));
        toggle.textContent = allAccounts ? 'Show fewer ▴' : `+${cards.length - 3} more ▾`;
      };
      toggle.className = 'wide';
      toggle.onclick = () => { allAccounts = !allAccounts; show(); };
      accStrip.querySelector('.balances')!.append(toggle);
      show();
    }
    accStrip.querySelectorAll<HTMLElement>('[data-acc]').forEach((li) => {
      const openAcc = () => accountSheet(Number(li.dataset.acc), c);
      li.onclick = openAcc;
      li.onkeydown = (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          openAcc();
        }
      };
    });
  }

  screen.innerHTML = `${pending ? `<small>${pending} pending</small>` : ''}${aiError ? `<div class="ai-err-row" role="alert"><small class="error">${c.esc(aiError)}</small><button type="button" id="aiRetry">Retry</button></div>` : ''}
    ${messages.map((m) => `<div class="chat-item"><p class="bubble mine">${c.esc(m.text)}</p>${reply(m)}</div>`).join('')
      || '<p class="bubble">Try: “Paid 500 cash for petrol”.</p>'}
    <button id="allok" hidden>Confirm all AI entries</button>
    ${c.now().slice(11, 13) >= '18' && todays.length ? `<div class="card" data-tone="vault">Today: ${todays.length} entries, <b class="tone-amt">${c.rs(todays.reduce((s, t) => s + (t.type === 'refund' ? -t.amount : t.amount), 0))}</b> spent.</div>` : ''}
    <div class="chips">${chips.map((x) => `<button data-chip="${c.esc(x)}">${c.esc(x)}</button>`).join('')}</div>
    <datalist id="past">${chips.map((x) => `<option value="${c.esc(x)}">`).join('')}</datalist>
    <div class="composer idle"><button id="add" aria-label="Manual entry" title="Manual entry">${icons.plus}</button>
    <input id="text" list="past" placeholder="e.g. petrol 500 cash" aria-label="Type an entry"><button id="send">Send</button></div>`;
  screen.scrollTop = screen.scrollHeight;

  const $ = (id: string) => screen.querySelector<HTMLInputElement>('#' + id)!;
  const on = (sel: string, fn: (b: HTMLButtonElement) => unknown) =>
    screen.querySelectorAll<HTMLButtonElement>(sel).forEach((b) => (b.onclick = () => void fn(b)));
  const composer = screen.querySelector<HTMLElement>('.composer')!;
  const textInput = $('text');
  const expandComposer = (focusInput = true) => {
    composer.classList.remove('idle');
    if (focusInput && document.activeElement !== textInput) textInput.focus();
  };
  const collapseComposer = () => {
    if (!textInput.value.trim()) composer.classList.add('idle');
  };
  composer.addEventListener('click', (e) => {
    if ((e.target as HTMLElement).closest('#add')) return;
    if (composer.classList.contains('idle')) expandComposer(true);
  });
  textInput.addEventListener('focus', () => expandComposer(false));
  composer.addEventListener('focusout', () => {
    setTimeout(() => {
      if (!composer.contains(document.activeElement)) collapseComposer();
    }, 120);
  });
  $('add').onclick = c.add;
  const aiRetry = screen.querySelector<HTMLButtonElement>('#aiRetry');
  if (aiRetry) aiRetry.onclick = () => { retry(); c.refresh(); };
  const fromAi = messages.filter((m) => m.status === 'pending' && m.ai)
    .map((m) => screen.querySelector<HTMLButtonElement>(`[data-ok="${m.id}"]`)).filter((b): b is HTMLButtonElement => Boolean(b));
  const allOkBtn = screen.querySelector<HTMLButtonElement>('#allok')!;
  allOkBtn.hidden = fromAi.length < 2;

  const syncSub = (set: Element, chosenSub = '') => {
    const type = (set as HTMLElement).dataset.type ?? '';
    const isUdhaar = UDHAAR_TYPES.includes(type);
    const catSelect = set.querySelector<HTMLSelectElement>('.cat');
    const catRow = set.querySelector<HTMLElement>('.catrow');
    const subRow = set.querySelector<HTMLElement>('.subrow');
    const subSelect = set.querySelector<HTMLSelectElement>('.subcat');
    const toRow = set.querySelector<HTMLElement>('.to');
    const personRow = set.querySelector<HTMLElement>('.personrow');
    if (toRow) toRow.hidden = type !== 'transfer';
    if (personRow) personRow.hidden = !isUdhaar;
    if (catRow) catRow.hidden = isUdhaar || ['transfer', 'fee'].includes(type);
    if (!catSelect || !subRow || !subSelect) return;
    const hideCat = !catRow || catRow.hidden;
    const subs = hideCat ? [] : childrenOf(catSelect.value);
    subRow.hidden = subs.length === 0;
    subSelect.replaceChildren(
      new Option(`General (${catSelect.value})`, '', false, chosenSub === ''),
      ...subs.map((s) => new Option(s, s, false, s === chosenSub)),
    );
  };

  screen.querySelectorAll<HTMLSelectElement>('fieldset .cat').forEach((sel) => {
    sel.onchange = () => syncSub(sel.closest('fieldset')!);
  });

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
    const cardEl = b.closest<HTMLElement>('[data-msg]');
    const type = b.dataset.type!;
    set.dataset.type = type;
    if (cardEl) cardEl.dataset.tone = entryTone(type) || 'info';
    set.querySelector('.from')!.textContent = spentLabel[type];
    const list = set.querySelector<HTMLSelectElement>('.cat')!;
    const chosen = list.value;
    const guess = (set as HTMLElement).dataset.guess ?? '';
    const keepGuess = guess && !allNames.includes(guess) ? [guess] : [];
    const opts = [...new Set([...cats.filter((n) => fits(n, type)), ...keepGuess, 'Other'])];
    list.replaceChildren(...opts.map((n) => new Option(allNames.includes(n) ? n : `${n} (new)`, n, false, n === chosen)));
    syncSub(set);
  });
  screen.querySelectorAll<HTMLButtonElement>('.chips [data-type]').forEach((b) => b.addEventListener('click', () => b.parentElement!.querySelectorAll('button')
    .forEach((x) => x.setAttribute('aria-pressed', String(x === b)))));
  on('[data-drop]', async (b) => {
    await run("UPDATE messages SET status='dismissed' WHERE id=?", [b.dataset.drop]);
    await c.refresh();
  });
  on('[data-details]', (b) => {
    const details = b.closest('.done-wrap')?.querySelector<HTMLElement>('.done-details');
    if (!details) return;
    details.hidden = !details.hidden;
    b.setAttribute('aria-expanded', String(!details.hidden));
  });
  on('[data-edit-msg]', (b) => {
    const rows = saved.filter((t) => t.message_id === Number(b.dataset.editMsg));
    if (rows[0]) c.edit(rows[0]);
  });
  on('[data-del-msg]', async (b) => {
    if (!await uiConfirm('Delete this entry?')) return;
    await batch([
      { statement: 'UPDATE transactions SET deleted=1 WHERE message_id=?', values: [b.dataset.delMsg] },
      { statement: "UPDATE messages SET status='dismissed' WHERE id=?", values: [b.dataset.delMsg] },
    ]);
    await c.refresh();
  });
  on('[data-undo]', async (b) => {
    await batch([
      { statement: 'UPDATE transactions SET deleted=1 WHERE message_id=?', values: [b.dataset.undo] },
      { statement: "UPDATE messages SET status='pending' WHERE id=?", values: [b.dataset.undo] },
    ]);
    await c.refresh();
  });
  const saveCard = async (b: HTMLButtonElement): Promise<boolean> => {
    const cardEl = b.closest('[data-msg]');
    if (!cardEl) return false;
    const set: { statement: string; values: unknown[] }[] = [];
    for (const f of cardEl.querySelectorAll('fieldset')) {
      const v = (cls: string) => f.querySelector<HTMLInputElement>('.' + cls)!.value;
      const type = f.querySelector<HTMLElement>('[aria-pressed="true"]')?.dataset.type;
      const amount = Math.round(Number(v('amount').replace(/,/g, '')) * 100);
      const isUdhaar = UDHAAR_TYPES.includes(type ?? '');
      const from = ['expense', 'fee', 'transfer', 'lend', 'repay'].includes(type!) ? Number(v('acc')) : null;
      const to = type === 'transfer' ? Number(v('dest')) : ['income', 'refund', 'receive', 'borrow'].includes(type!) ? Number(v('acc')) : null;
      if (!type || !Number.isFinite(amount) || !(amount > 0) || from === to) {
        await uiSay('Choose a type, an amount and two different accounts for transfers.');
        return false;
      }
      const sub = f.querySelector<HTMLSelectElement>('.subcat')?.value ?? '';
      const category = ['expense', 'income', 'refund'].includes(type) ? (sub || v('cat')) : null;
      const person = isUdhaar ? (f.querySelector<HTMLInputElement>('.person')?.value.trim() ?? '') : null;
      if (isUdhaar && !person) {
        await uiSay('Who is this? Enter the name.');
        return false;
      }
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
        values: [type, amount, from, to, category, v('note').trim(), f.dataset.date, Number(b.dataset.ok), person],
      });
    }
    b.disabled = true;
    set.push({ statement: "UPDATE messages SET status='done' WHERE id=?", values: [Number(b.dataset.ok)] });
    await batch(set);
    return true;
  };
  on('[data-ok]', async (b) => {
    if (await saveCard(b)) await c.refresh();
  });
  allOkBtn.onclick = async () => {
    allOkBtn.disabled = true;
    let savedAny = false;
    for (const btn of fromAi) {
      if (await saveCard(btn)) savedAny = true;
    }
    if (savedAny) await c.refresh();
    else allOkBtn.disabled = false;
  };
}

