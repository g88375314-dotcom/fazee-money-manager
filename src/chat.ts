import { accTone, attachOverlayDismiss, entryTone, setPopupOrigin, uiConfirm, uiSay, spentLabel } from './ui';
import { all, batch, run } from './db';
import { icons } from './icons';
import { CATS, detectNewAccount, parse, Item, Result } from './parser';
import { translate } from './words';
import { accountSheet } from './extras';
import { ACCOUNT_KIND_LABEL, inferAccountKind, type AccountKind } from './cards';
import { apply, card, detect, revert } from './powers';
import { aiError, isQuestion, localQuery, retry } from './ai';
import { UDHAAR, parseUdhaar, people, unclear } from './udhaar';
import { safeJsonParse } from './utils';

type Ctx = {
  esc: (s: unknown) => string;
  rs: (p: number) => string;
  now: () => string;
  balances: () => Promise<any[]>;
  add: () => void;
  edit: (row: any) => void;
  refresh: () => Promise<void>;
  toast?: (text: string, undo?: () => Promise<void>) => void;
};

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

function attachLongPress(el: HTMLElement, onTrigger: (clientX: number, clientY: number) => void) {
  let timer: number | undefined;
  let startX = 0;
  let startY = 0;
  let fired = false;

  const cancel = () => {
    clearTimeout(timer);
    timer = undefined;
    el.classList.remove('pressing');
  };

  el.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    startX = e.clientX;
    startY = e.clientY;
    fired = false;
    el.classList.add('pressing');
    timer = window.setTimeout(() => {
      fired = true;
      el.classList.remove('pressing');
      navigator.vibrate?.(18);
      onTrigger(startX, startY);
    }, 420);
  });
  el.addEventListener('pointermove', (e) => {
    if (timer && (Math.abs(e.clientX - startX) > 10 || Math.abs(e.clientY - startY) > 10)) cancel();
  });
  el.addEventListener('pointerup', cancel);
  el.addEventListener('pointercancel', cancel);
  el.addEventListener('pointerleave', cancel);
  el.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    cancel();
    onTrigger(e.clientX, e.clientY);
  });
  el.addEventListener('click', (e) => {
    if (fired) {
      e.preventDefault();
      e.stopPropagation();
      fired = false;
    }
  }, true);
}

export async function chat(screen: HTMLElement, c: Ctx) {
  const accounts = await c.balances();
  const kinds = await all('SELECT id, name, kind, parent FROM categories WHERE hidden=0 ORDER BY name');
  const mainCats = kinds.filter((k) => !k.parent);
  const cats: string[] = mainCats.map((r) => r.name);
  const allNames: string[] = kinds.map((r) => r.name);
  const childrenOf = (mainName: string) => {
    const p = mainCats.find((k) => k.name.toLowerCase() === mainName.toLowerCase());
    return p ? kinds.filter((k) => k.parent === p.id).map((k) => k.name) : [];
  };
  const fits = (name: string, type: string) => {
    const kind = kinds.find((k) => k.name === name)?.kind;
    return kind === 'both' || (kind === 'income') === (type === 'income');
  };
  const learned = Object.fromEntries((await all('SELECT * FROM learned')).map((r) => [r.word, r.category]));
  const messages = (await all("SELECT * FROM messages WHERE status NOT IN('dismissed','applied') ORDER BY id DESC LIMIT 20")).reverse();
  const msgIds = messages.map((m) => m.id).join(',') || '0';
  const saved = await all(`SELECT * FROM transactions WHERE deleted=0 AND message_id IN (${msgIds})`);
  const persons = await people();
  const select = (cls: string, list: [string | number, string][], value: unknown) =>
    `<select class="${cls}">${list.map(([v, l]) =>
      `<option value="${c.esc(v)}" ${v === value ? 'selected' : ''}>${c.esc(l)}</option>`).join('')}</select>`;
  const accList = accounts.map((a): [string | number, string] => [a.id, a.kind === 'credit' ? `${a.name} (Card)` : a.name]);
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
    return `<div class="done-details" hidden>${itemsHtml}</div>`;
  };

  const reply = (m: any) => {
    if (commands[m.id]) return commands[m.id];
    if (m.status === 'question') {
      const q = localQuery(m.text, c.now().slice(0, 10)) ?? safeJsonParse<{ term: string; from: string; to: string } | null>(m.ai, null);
      const total = q && spends.filter((t) => t.d.slice(0, q.from.length) >= q.from && t.d.slice(0, q.to.length) <= q.to
        && t.words.includes(String(q.term ?? '').toLowerCase())).reduce((s, t) => s + (t.type === 'refund' ? -t.amount : t.amount), 0);
      return `<div class="card" data-tone="info"><p>${q ? `${c.esc(q.term || 'All spending')} (${c.esc(q.from)}${q.to !== q.from ? ' to ' + c.esc(q.to) : ''}): <b class="tone-amt">${c.rs(total)}</b>`
        : 'I need AI for this question. Try: how much on petrol this month?'}</p>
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
      return `<div class="done-wrap" data-done-msg="${m.id}">
        <div class="done-bar" ${tone ? `data-tone="${tone}"` : ''} role="button" tabindex="0" aria-label="${c.esc(detail)}. Hold for edit menu">
          <span class="done-summary">${rows.length ? icons.check : ''}<span class="${tone ? 'tone-amt' : ''}">${c.esc(detail)}</span></span>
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
      const newAccName = i.newAccount && !accounts.some((a) => a.name.toLowerCase() === i.newAccount!.toLowerCase()) ? i.newAccount : '';
      const accOpts: [string | number, string][] = newAccName
        ? [[`__new__:${newAccName}`, `${newAccName} (new)`], ...accList]
        : accList;
      const newAccEsc = newAccName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const isTransferIntoNew = Boolean(newAccName) && i.type === 'transfer'
        && !new RegExp(`\\bfrom\\s+(?:my\\s+)?${newAccEsc}\\b`, 'i').test(m.text);
      const chosenAcc = newAccName && !isTransferIntoNew ? `__new__:${newAccName}` : i.acc;
      const chosenDest = isTransferIntoNew ? `__new__:${newAccName}` : i.to;
      const inferredKind: AccountKind = inferAccountKind(newAccName);
      return `<fieldset data-type="${i.type}" data-date="${i.date}" data-guess="${c.esc(i.category || 'Other')}" data-newacc="${c.esc(newAccName)}">
        <b>${c.rs(i.amount)}</b> <small>${i.date.replace('T', ' ')}</small>
        ${i.type ? '' : '<small>What was this?</small>'}
        <div class="chips">${(udhaar ? Object.keys(UDHAAR) : TYPES).map((t) =>
          `<button data-type="${t}" aria-pressed="${t === i.type}">${UDHAAR[t] ?? t}</button>`).join('')}</div>
        <label>Amount<input class="amount" inputmode="decimal" value="${i.amount / 100}"></label>
        <label><span class="from">${spentLabel[i.type] ?? 'Account'}</span>${select('acc', accOpts, chosenAcc)}</label>
        ${newAccName ? `<label class="newacckind-row">Account type for ${c.esc(newAccName)} (is it an investment/savings account?)
          ${select('newacckind', Object.entries(ACCOUNT_KIND_LABEL) as [string, string][], inferredKind)}
        </label>` : ''}
        <label class="personrow" ${udhaar ? '' : 'hidden'}>Person ${like.length > 1 && !exact ? '(which one: ' + c.esc(like.map((x) => x.name).join(', ')) + '?)' : ''}
          <input class="person" value="${c.esc(person)}"></label>
        <label class="to" ${udhaar || i.type !== 'transfer' ? 'hidden' : ''}>To${select('dest', accOpts, chosenDest)}</label>
        <label class="catrow" ${udhaar || ['transfer', 'fee'].includes(i.type) ? 'hidden' : ''}>Category${select('cat', names.map((n) => [n, allNames.includes(n) ? n : n + ' (new)']), chosenMain)}</label>
        <label class="subrow" ${udhaar || ['transfer', 'fee'].includes(i.type) || !subs.length ? 'hidden' : ''}>Sub-category${select('subcat', [['', `General (${chosenMain})`], ...subs.map((s): [string, string] => [s, s])], chosenSub)}</label>
        <label>Comment<input class="note" value="${c.esc(i.comment)}"></label></fieldset>`;
    }).join('')}<div class="actions"><button class="primary" data-ok="${m.id}">${icons.check} Confirm</button><button data-drop="${m.id}">Dismiss</button></div></div>`;
  };

  /* Fixed compact account strip inside header */
  const accStrip = document.getElementById('accStrip');
  if (accStrip) {
    accStrip.hidden = false;
    accStrip.innerHTML = `<ul class="balances">${accounts.map((a) => {
      const isCard = a.kind === 'credit';
      const owed = Math.max(0, -(Number(a.balance) || 0));
      const tone = isCard ? (owed > 0 ? 'warn' : 'pos') : accTone(a.name, a.balance);
      return `<li data-acc="${a.id}" data-tone="${tone}" role="button" tabindex="0">
        <span>${isCard ? 'Card · ' : ''}${c.esc(a.name)}</span>
        <b class="tone-amt">${isCard ? (owed > 0 ? `${c.rs(owed)} due` : 'Paid') : c.rs(a.balance)}</b>
      </li>`;
    }).join('')}</ul>`;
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
    ${messages.map((m) => `<div class="chat-item" data-chat-id="${m.id}" data-status="${m.status}"><p class="bubble mine">${c.esc(m.text)}</p>${reply(m)}</div>`).join('')
      || '<p class="bubble">Try: “Paid 500 cash for petrol” or “5000 in UBL account”. Hold any saved entry for edit options.</p>'}
    <button id="allok" hidden>Confirm all AI entries</button>
    ${c.now().slice(11, 13) >= '18' && todays.length ? `<div class="card" data-tone="vault"><p>Today: ${todays.length} entries, <b class="tone-amt">${c.rs(todays.reduce((s, t) => s + (t.type === 'refund' ? -t.amount : t.amount), 0))}</b> spent.</p></div>` : ''}
    <div id="chatSuggest" class="suggest-bar" hidden aria-label="Smart suggestions"></div>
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
  const suggestBar = screen.querySelector<HTMLElement>('#chatSuggest')!;

  /* Live smart suggestions while typing (Category, Sub-category, Account & New Account) */
  const renderSuggestions = () => {
    const raw = textInput.value.trim();
    if (!raw) {
      suggestBar.hidden = true;
      suggestBar.innerHTML = '';
      return;
    }
    const low = raw.toLowerCase();
    const tokens = low.split(/\s+/);
    const lastWord = tokens.at(-1) ?? '';
    type Sug = { kind: 'cat' | 'sub' | 'acc' | 'newacc'; label: string; insert: string };
    const list: Sug[] = [];
    const seen = new Set<string>();
    const push = (s: Sug) => {
      const k = `${s.kind}:${s.label.toLowerCase()}`;
      if (!seen.has(k) && list.length < 8) {
        seen.add(k);
        list.push(s);
      }
    };

    // 0. Suggest category / sub-category / budget chat commands when user starts one
    if (/^(?:add|create|make|move|put|set|change|update|rename|delete|remove|hide|increase|decrease)\b/.test(low) && !/^(?:paid|spent|bought|gave)\b/.test(low)) {
      if (/\b(?:cat|sub|inside|under)\b/.test(low)) {
        push({ kind: 'cat', label: 'Add X as a sub category inside Y', insert: 'as a sub category inside ' });
      }
      if (/\b(?:bud|limit)\b/.test(low)) {
        push({ kind: 'cat', label: 'Change budget to amount', insert: 'budget to ' });
        push({ kind: 'cat', label: 'Set budget for category', insert: 'for ' });
      }
    }

    // 1. Detect if user mentions a brand-new account (e.g. "5000 in ubl account")
    const maybeNewAcc = detectNewAccount(raw, accounts.map((a) => a.name));
    if (maybeNewAcc && !/^(?:add|create|rename|move|put|delete|remove|hide)\s+(?:a\s+|new\s+)?(?:category|sub)/.test(low)) {
      push({ kind: 'newacc', label: `+ New account: ${maybeNewAcc}`, insert: '' });
    }

    // 2. Match category from keywords or existing names
    const matchedMain = kinds.find((k) => !k.parent && low.includes(k.name.toLowerCase()))
      ?? (() => {
        const hit = CATS.find(([, re]) => re.test(low))?.[0];
        return hit ? kinds.find((k) => k.name.toLowerCase() === hit.toLowerCase()) : undefined;
      })();

    // If a main category is active, surface its sub-categories immediately!
    if (matchedMain) {
      const subs = kinds.filter((k) => k.parent === matchedMain.id && !low.includes(k.name.toLowerCase()));
      for (const s of subs.slice(0, 4)) push({ kind: 'sub', label: `${matchedMain.name} › ${s.name}`, insert: s.name });
    }

    // 3. Prefix/partial matches for categories & sub-categories
    if (lastWord.length >= 2 && !/^\d/.test(lastWord)) {
      for (const k of kinds) {
        if (k.name.toLowerCase().includes(lastWord) && !low.includes(k.name.toLowerCase())) {
          const parent = k.parent ? kinds.find((p) => p.id === k.parent)?.name : '';
          push({
            kind: k.parent ? 'sub' : 'cat',
            label: parent ? `${parent} › ${k.name}` : k.name,
            insert: k.name,
          });
        }
      }
    }

    // 4. Suggest accounts (including credit cards) if not already mentioned
    const hasAccMention = accounts.some((a) => low.includes(a.name.toLowerCase()));
    if (!hasAccMention && !maybeNewAcc) {
      for (const a of accounts.slice(0, 4)) {
        const tag = a.kind === 'credit' ? ' (Card)' : a.kind === 'cash' ? '' : '';
        push({ kind: 'acc', label: `${a.name}${tag}`, insert: `from ${a.name}` });
      }
    }

    // 5. Fallback top categories if user typed an amount without a category
    if (!matchedMain && /\d/.test(raw) && list.filter((x) => x.kind === 'cat').length < 2) {
      for (const name of cats.slice(0, 3)) {
        if (!low.includes(name.toLowerCase())) push({ kind: 'cat', label: name, insert: name });
      }
    }

    if (!list.length) {
      suggestBar.hidden = true;
      suggestBar.innerHTML = '';
      return;
    }

    const kindBadge: Record<Sug['kind'], string> = {
      cat: 'Category',
      sub: 'Sub',
      acc: 'Account',
      newacc: 'Auto-create',
    };
    suggestBar.hidden = false;
    suggestBar.innerHTML = list.map((s, idx) =>
      `<button type="button" class="sug-chip kind-${s.kind}" data-sug="${idx}" ${s.insert ? '' : 'data-info="1"'}>
        <em>${kindBadge[s.kind]}</em> ${c.esc(s.label)}
      </button>`).join('');
    suggestBar.querySelectorAll<HTMLButtonElement>('[data-sug]').forEach((btn) => {
      btn.onclick = () => {
        const s = list[Number(btn.dataset.sug)];
        if (!s || !s.insert) return;
        const cur = textInput.value.trim();
        // Replace trailing partial token if it matches start of inserted word
        const parts = cur.split(/\s+/);
        const last = parts.at(-1)?.toLowerCase() ?? '';
        if (last.length >= 2 && s.insert.toLowerCase().startsWith(last)) {
          parts[parts.length - 1] = s.insert;
          textInput.value = parts.join(' ') + ' ';
        } else {
          textInput.value = `${cur} ${s.insert} `;
        }
        textInput.focus();
        renderSuggestions();
      };
    });
  };

  const expandComposer = (focusInput = true) => {
    composer.classList.remove('idle');
    if (focusInput && document.activeElement !== textInput) textInput.focus();
  };
  const collapseComposer = () => {
    if (!textInput.value.trim()) {
      composer.classList.add('idle');
      suggestBar.hidden = true;
    }
  };
  composer.addEventListener('click', (e) => {
    if ((e.target as HTMLElement).closest('#add')) return;
    if (composer.classList.contains('idle')) expandComposer(true);
  });
  textInput.addEventListener('focus', () => {
    expandComposer(false);
    renderSuggestions();
  });
  textInput.addEventListener('input', renderSuggestions);
  composer.addEventListener('focusout', () => {
    setTimeout(() => {
      if (!composer.contains(document.activeElement) && !suggestBar.contains(document.activeElement)) {
        collapseComposer();
      }
    }, 150);
  });

  /* Long-press floating context menu for confirmed chat entries */
  const openEntryMenu = (msgId: number) => {
    const m = messages.find((x) => x.id === msgId);
    if (!m) return;
    const rows = saved.filter((t) => t.message_id === msgId);
    const first = rows[0];
    const tag = first
      ? (persons.find((p) => p.id === first.person_id)?.name
        ?? catName(first.category_id)
        ?? accName(first.from_acc ?? first.to_acc))
      : '';
    const title = rows.length
      ? [rows.map((t) => c.rs(t.amount)).join(' + '), tag].filter(Boolean).join(' · ')
      : 'Removed entry';

    const wrap = screen.querySelector<HTMLElement>(`[data-done-msg="${msgId}"]`);
    const details = wrap?.querySelector<HTMLElement>('.done-details');

    const menu = document.createElement('div');
    menu.className = 'ctx-backdrop';
    menu.innerHTML = `<div class="ctx-menu" role="menu" aria-label="Entry options">
      <div class="ctx-title"><b>${c.esc(title)}</b><small>${c.esc(m.text)}</small></div>
      <button type="button" role="menuitem" data-ctx="details">${icons.info} ${details && !details.hidden ? 'Hide details' : 'View details'}</button>
      ${rows.length ? `<button type="button" role="menuitem" data-ctx="edit">${icons.pencil} Edit entry</button>` : ''}
      <button type="button" role="menuitem" data-ctx="undo">${icons.undo} ${rows.length ? 'Undo to draft' : 'Restore as draft'}</button>
      <button type="button" role="menuitem" class="danger" data-ctx="del">${icons.trash} Delete</button>
    </div>`;
    const closeMenu = attachOverlayDismiss(menu);
    menu.addEventListener('click', (e) => { if (e.target === menu) closeMenu(); });
    menu.querySelectorAll<HTMLButtonElement>('[data-ctx]').forEach((btn) => {
      btn.onclick = async () => {
        const act = btn.dataset.ctx;
        closeMenu();
        if (act === 'details' && details) {
          details.hidden = !details.hidden;
        } else if (act === 'edit' && rows[0]) {
          c.edit(rows[0]);
        } else if (act === 'undo') {
          await batch([
            { statement: 'UPDATE transactions SET deleted=1 WHERE message_id=?', values: [msgId] },
            { statement: "UPDATE messages SET status='pending' WHERE id=?", values: [msgId] },
          ]);
          await c.refresh();
        } else if (act === 'del') {
          if (rows.length && !await uiConfirm('Delete this entry?')) return;
          await batch([
            { statement: 'UPDATE transactions SET deleted=1 WHERE message_id=?', values: [msgId] },
            { statement: "UPDATE messages SET status='dismissed' WHERE id=?", values: [msgId] },
          ]);
          await c.refresh();
        }
      };
    });
    document.body.append(menu);
  };

  screen.querySelectorAll<HTMLElement>('[data-done-msg]').forEach((wrap) => {
    const msgId = Number(wrap.dataset.doneMsg);
    const bar = wrap.querySelector<HTMLElement>('.done-bar')!;
    const details = wrap.querySelector<HTMLElement>('.done-details');
    const chatItem = wrap.closest<HTMLElement>('.chat-item');
    const mineBubble = chatItem?.querySelector<HTMLElement>('.bubble.mine');
    attachLongPress(bar, () => { setPopupOrigin(bar); void openEntryMenu(msgId); });
    if (mineBubble) attachLongPress(mineBubble, () => { setPopupOrigin(mineBubble); void openEntryMenu(msgId); });
    bar.addEventListener('click', () => {
      if (details) details.hidden = !details.hidden;
    });
    bar.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openEntryMenu(msgId);
      }
    });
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
  screen.querySelectorAll<HTMLSelectElement>('fieldset .acc, fieldset .dest').forEach((sel) => {
    sel.onchange = () => {
      const f = sel.closest('fieldset')!;
      const kindRow = f.querySelector<HTMLElement>('.newacckind-row');
      if (!kindRow) return;
      const a = f.querySelector<HTMLSelectElement>('.acc')?.value ?? '';
      const d = f.querySelector<HTMLSelectElement>('.dest')?.value ?? '';
      kindRow.hidden = !a.startsWith('__new__:') && !d.startsWith('__new__:');
    };
  });

  const send = async () => {
    const text = $('text').value.trim();
    if (!text) return;
    $('text').value = '';
    suggestBar.hidden = true;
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
    const res = await apply(messages.find((m) => m.id === Number(b.dataset.run)), accounts, c.now());
    await c.refresh();
    if (res && c.toast) {
      c.toast(res.message, res.undoMsg ? () => revert(res.undoMsg!) : undefined);
    }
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

  const saveCard = async (b: HTMLButtonElement): Promise<boolean> => {
    const cardEl = b.closest('[data-msg]');
    if (!cardEl) return false;
    const set: { statement: string; values: unknown[] }[] = [];
    const createdAccs = new Set<string>();
    for (const f of cardEl.querySelectorAll('fieldset')) {
      const v = (cls: string) => f.querySelector<HTMLInputElement>('.' + cls)?.value ?? '';
      const type = f.querySelector<HTMLElement>('[aria-pressed="true"]')?.dataset.type;
      const amount = Math.round(Number(v('amount').replace(/,/g, '')) * 100);
      const isUdhaar = UDHAAR_TYPES.includes(type ?? '');
      const rawFrom = ['expense', 'fee', 'transfer', 'lend', 'repay'].includes(type!) ? v('acc') : '';
      const rawTo = type === 'transfer' ? v('dest') : ['income', 'refund', 'receive', 'borrow'].includes(type!) ? v('acc') : '';
      if (!type || !Number.isFinite(amount) || !(amount > 0) || (rawFrom && rawTo && rawFrom === rawTo)) {
        await uiSay('Choose a type, an amount and two different accounts for transfers.');
        return false;
      }
      const newAccKind = (f.querySelector<HTMLSelectElement>('.newacckind')?.value ?? 'bank') as AccountKind;
      const ensureAcc = (raw: string) => {
        if (!raw.startsWith('__new__:')) return;
        const name = raw.slice('__new__:'.length).trim();
        if (!name || createdAccs.has(name.toLowerCase())) return;
        createdAccs.add(name.toLowerCase());
        set.push({
          statement: 'INSERT INTO accounts(name, opening, hidden, kind) SELECT ?, 0, 0, ? WHERE NOT EXISTS (SELECT 1 FROM accounts WHERE lower(name)=lower(?))',
          values: [name, newAccKind, name],
        });
      };
      ensureAcc(rawFrom);
      ensureAcc(rawTo);
      const fromExpr = !rawFrom ? 'NULL' : rawFrom.startsWith('__new__:') ? '(SELECT id FROM accounts WHERE lower(name)=lower(?) LIMIT 1)' : '?';
      const toExpr = !rawTo ? 'NULL' : rawTo.startsWith('__new__:') ? '(SELECT id FROM accounts WHERE lower(name)=lower(?) LIMIT 1)' : '?';
      const fromVals = !rawFrom ? [] : [rawFrom.startsWith('__new__:') ? rawFrom.slice('__new__:'.length).trim() : Number(rawFrom)];
      const toVals = !rawTo ? [] : [rawTo.startsWith('__new__:') ? rawTo.slice('__new__:'.length).trim() : Number(rawTo)];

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
          VALUES(?,?,${fromExpr},${toExpr},(SELECT id FROM categories WHERE name=?),?,?,?,(SELECT id FROM people WHERE name=?))`,
        values: [type, amount, ...fromVals, ...toVals, category, v('note').trim(), f.dataset.date, Number(b.dataset.ok), person],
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
