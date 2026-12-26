import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import { icons } from './icons';
import { all, run } from './db';
import { attachOverlayDismiss, uiConfirm, uiPrompt, uiSay } from './ui';
import { cardDueLabel, cardMetrics, cardModal, payCardModal } from './cards';
import { getCardInstallments, installmentModal, renderInstallmentsMarkup } from './installments';

type Fmt = {
  esc: (s: unknown) => string;
  rs: (p: number) => string;
  now: () => string;
  balances: () => Promise<any[]>;
  refresh: () => Promise<void>;
  edit?: (row: any) => void;
};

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
  const isCard = a.kind === 'credit';
  const rows = await all(`SELECT t.*, g.name category, p.name person, f.name source, d.name target FROM transactions t
    LEFT JOIN categories g ON g.id=t.category_id LEFT JOIN people p ON p.id=t.person_id
    LEFT JOIN accounts f ON f.id=t.from_acc LEFT JOIN accounts d ON d.id=t.to_acc
    WHERE t.deleted=0 AND (t.from_acc=? OR t.to_acc=?) ORDER BY t.date DESC, t.id DESC`, [id, id]);
  const today = c.now().slice(0, 10);
  const month = rows.filter((r) => r.date.startsWith(c.now().slice(0, 7)));
  const total = (list: any[]) => list.reduce((s, r) => s + r.amount, 0);
  const spends = month.filter((r) => r.from_acc === id && ['expense', 'fee'].includes(r.type));
  const cm = isCard ? cardMetrics(a, rows, today) : null;
  const dueInfo = cm ? cardDueLabel(cm) : null;
  const cardEmis = isCard ? await getCardInstallments(id) : [];
  const activeCardEmis = cardEmis.filter((e) => e.status === 'active');
  const shortD = (s: string) => new Date(s + 'T12:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  const utilCls = cm ? (cm.utilization >= 70 ? 'over' : cm.utilization >= 30 ? 'warn' : '') : '';

  const view = document.createElement('div');
  view.className = 'overlay top';
  view.innerHTML = `<h2>${isCard ? `${icons.card} ` : ''}${c.esc(a.name)}${isCard && a.card_last4 ? ` <span class="cc-last4">•••• ${c.esc(a.card_last4)}</span>` : ''}: ${isCard ? c.rs(cm!.owed) + ' owed' : c.rs(a.balance)}</h2>
    ${isCard && cm ? `
      <div class="card" data-tone="${dueInfo!.tone}">
        <div class="cc-head">
          <div>
            <b>Statement & due dates</b>
            <small>Last statement: ${shortD(cm.lastStatement)} · Next: ${shortD(cm.nextStatement)}</small>
          </div>
          <span class="cc-badge" data-tone="${dueInfo!.tone}">${c.esc(dueInfo!.text)}</span>
        </div>
        <div class="cc-stats">
          <div><small>Available</small><b>${c.rs(cm.available)}</b></div>
          <div><small>Statement due</small><b>${c.rs(cm.statementDue)}</b></div>
          <div><small>Unbilled</small><b>${c.rs(cm.unbilled)}</b></div>
        </div>
        <div class="cc-stats">
          <div><small>Min payment</small><b>${c.rs(cm.minPayment)}</b></div>
          <div><small>Credit limit</small><b>${cm.limit > 0 ? c.rs(cm.limit) : 'Not set'}</b></div>
          <div><small>Est. monthly int.</small><b>${cm.estInterest > 0 ? c.rs(cm.estInterest) : 'Rs 0'}</b></div>
        </div>
        ${cm.limit > 0 ? `<span class="meter-wrap"><span class="meter ${utilCls}"><i style="width:${Math.min(100, cm.utilization)}%"></i></span><em class="meter-pct ${utilCls}">${cm.utilization}%</em></span>` : ''}
        <div class="actions">
          ${(cm.owed > 0 || activeCardEmis.length > 0) ? `<button class="primary pay-card">${cm.owed > 0 ? 'Pay bill / EMI' : 'Pay EMI'}</button>` : ''}
          <button class="edit">${icons.pencil} Edit card</button>
          <button class="close">Close</button>
        </div>
      </div>
      ${renderInstallmentsMarkup(cardEmis, c, id)}
      <details class="card" data-tone="info"><summary>Statement cycles (last 6 months)</summary>
        ${cm.cycles.map((cy) => `<div class="row">
          <span><b>${shortD(cy.start)} – ${shortD(cy.end)}</b><small>Payments ${c.rs(cy.payments)}${cy.refunds ? ` · Refunds ${c.rs(cy.refunds)}` : ''}</small></span>
          <b>${c.rs(cy.spend)}</b>
        </div>`).join('')}
      </details>
    ` : `
      <ul class="balances"><li data-tone="pos"><span>In this month</span><b class="tone-amt">${c.rs(total(month.filter((r) => r.to_acc === id)))}</b></li>
      <li data-tone="neg"><span>Out this month</span><b class="tone-amt">${c.rs(total(month.filter((r) => r.from_acc === id)))}</b></li>
      <li data-tone="warn"><span>Biggest expense</span><b class="tone-amt">${c.rs(Math.max(0, ...spends.map((r) => r.amount)))}</b></li></ul>
      <div class="actions"><button class="primary edit">${icons.pencil} Edit amount</button><button class="close">Close</button></div>
    `}
    ${rows.slice(0, 100).map((r) => {
      const flow = r.type === 'transfer' && r.source && r.target ? ` · ${c.esc(r.source)} → ${c.esc(r.target)}` : '';
      const sub = [r.person ?? r.category ?? '', flow ? flow.slice(3) : ''].filter(Boolean).join(' · ');
      return `<div class="card row acc-tx-row" data-tone="${r.to_acc === id ? 'pos' : 'neg'}" ${c.edit ? `data-edit-tx="${r.id}" role="button" tabindex="0"` : ''}>
        <span>
          <span class="acc-tx-main"><b class="tone-amt">${r.to_acc === id ? '+' : '−'}${c.rs(r.amount)}</b> ${c.esc(r.type)}${r.installment_id ? ' <span class="emi-tx-tag">EMI</span>' : ''}${sub ? ' · ' + c.esc(sub) : ''}</span>
          <small class="acc-tx-meta">${r.date.replace('T', ' ')}${r.comment ? ' · ' + c.esc(r.comment) : ''}</small>
        </span>
        ${c.edit ? `<button class="icon-btn sm" data-edit-tx-btn="${r.id}" title="Edit entry" aria-label="Edit entry">${icons.pencil}</button>` : ''}
      </div>`;
    }).join('') || '<p class="muted-note">No history yet.</p>'}`;
  const closeView = attachOverlayDismiss(view, () => view.remove());
  view.querySelector<HTMLButtonElement>('.close')!.onclick = closeView;
  view.querySelector<HTMLButtonElement>('.edit')!.onclick = async () => {
    closeView();
    if (isCard) cardModal(a, c);
    else await editBalance(id, c);
  };
  view.querySelector<HTMLButtonElement>('.pay-card')?.addEventListener('click', () => {
    closeView();
    payCardModal(a, cm!, c, () => accountSheet(id, c), cm!.owed > 0 ? 'bill' : 'installment');
  });
  view.querySelector<HTMLButtonElement>('[data-add-emi]')?.addEventListener('click', () => {
    closeView();
    installmentModal(a, null, c, () => accountSheet(id, c));
  });
  view.querySelectorAll<HTMLButtonElement>('[data-edit-emi]').forEach((b) => {
    b.onclick = () => {
      const emi = cardEmis.find((e) => e.id === Number(b.dataset.editEmi));
      if (!emi) return;
      closeView();
      installmentModal(a, emi, c, () => accountSheet(id, c));
    };
  });
  view.querySelectorAll<HTMLButtonElement>('[data-pay-emi]').forEach((b) => {
    b.onclick = () => {
      const emiId = Number(b.dataset.payEmi);
      closeView();
      payCardModal(a, cm!, c, () => accountSheet(id, c), 'installment', emiId);
    };
  });
  if (c.edit) {
    const openEdit = (txId: number) => {
      const row = rows.find((r) => r.id === txId);
      if (!row) return;
      closeView();
      c.edit!(row);
    };
    view.querySelectorAll<HTMLElement>('[data-edit-tx]').forEach((el) => {
      el.onclick = () => openEdit(Number(el.dataset.editTx));
      el.onkeydown = (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          openEdit(Number(el.dataset.editTx));
        }
      };
    });
    view.querySelectorAll<HTMLButtonElement>('[data-edit-tx-btn]').forEach((b) => {
      b.onclick = (e) => {
        e.stopPropagation();
        openEdit(Number(b.dataset.editTxBtn));
      };
    });
  }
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
    const popup = document.querySelector<HTMLElement>('.sel-backdrop, .ctx-backdrop');
    if (popup) return popup.remove();
    const sheet = document.querySelector('.overlay');
    if (sheet) return sheet.remove();
    if (!atHome()) return goHome();
    if (Date.now() - last < 2000) return App.exitApp();
    last = Date.now();
    toast('Press back again to close');
  });
}
