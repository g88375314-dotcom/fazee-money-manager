import { all, batch, run } from './db';
import { icons } from './icons';
import { attachOverlayDismiss, uiConfirm, uiSay } from './ui';
import { parsePaisa } from './utils';

export type CardInstallment = {
  id: number;
  card_id: number;
  name: string;
  total_amount: number;
  monthly_amount: number;
  total_months: number;
  paid_months: number;
  category_id: number | null;
  category_name?: string | null;
  due_day: number;
  start_date: string;
  status: 'active' | 'completed';
  notes: string;
};

export type InstallmentCtx = {
  esc: (s: unknown) => string;
  rs: (p: number) => string;
  now: () => string;
  refresh: () => Promise<void>;
};

export async function ensureInstallmentsCategory(): Promise<number> {
  const existing = await all("SELECT id FROM categories WHERE lower(name)='installments' LIMIT 1");
  if (existing.length) return Number(existing[0].id);
  await run("INSERT OR IGNORE INTO categories(name, kind, hidden) VALUES('Installments', 'expense', 0)");
  const created = await all("SELECT id FROM categories WHERE lower(name)='installments' LIMIT 1");
  return Number(created[0]?.id ?? 0);
}

export async function getCardInstallments(cardId?: number): Promise<CardInstallment[]> {
  const sql = cardId != null
    ? `SELECT i.*, c.name AS category_name FROM card_installments i
       LEFT JOIN categories c ON c.id=i.category_id
       WHERE i.card_id=? ORDER BY i.status='completed', i.due_day, i.id DESC`
    : `SELECT i.*, c.name AS category_name FROM card_installments i
       LEFT JOIN categories c ON c.id=i.category_id
       ORDER BY i.status='completed', i.due_day, i.id DESC`;
  const rows = await all(sql, cardId != null ? [cardId] : []);
  return rows.map((r) => ({
    ...r,
    id: Number(r.id),
    card_id: Number(r.card_id),
    total_amount: Number(r.total_amount) || 0,
    monthly_amount: Number(r.monthly_amount) || 0,
    total_months: Math.max(1, Number(r.total_months) || 1),
    paid_months: Math.max(0, Number(r.paid_months) || 0),
    category_id: r.category_id != null ? Number(r.category_id) : null,
    due_day: Math.max(1, Math.min(31, Number(r.due_day) || 1)),
    status: (Number(r.paid_months) >= Number(r.total_months) || r.status === 'completed') ? 'completed' : 'active',
    notes: String(r.notes ?? ''),
  }));
}

export function installmentRemainingMonths(emi: CardInstallment): number {
  return Math.max(0, emi.total_months - emi.paid_months);
}

export function installmentRemainingAmount(emi: CardInstallment): number {
  const remMonths = installmentRemainingMonths(emi);
  if (remMonths <= 0) return 0;
  return remMonths * emi.monthly_amount;
}

export async function recordInstallmentPayment(opts: {
  emi: CardInstallment;
  fromAccId: number;
  amount: number;
  categoryId: number | null;
  dateVal: string;
  note: string;
}): Promise<void> {
  const { emi, fromAccId, amount, dateVal, note } = opts;
  const catId = opts.categoryId || (await ensureInstallmentsCategory()) || null;
  const nextPaid = Math.min(emi.total_months, emi.paid_months + 1);
  const nextStatus = nextPaid >= emi.total_months ? 'completed' : 'active';
  const finalNote = note.trim() || `${emi.name} installment (${nextPaid}/${emi.total_months})`;

  await batch([
    {
      statement: `INSERT INTO transactions(type,amount,from_acc,to_acc,category_id,comment,date,installment_id)
                  VALUES('expense',?,?,NULL,?,?,?,?)`,
      values: [amount, fromAccId, catId, finalNote, dateVal, emi.id],
    },
    {
      statement: 'UPDATE card_installments SET paid_months=?, status=? WHERE id=?',
      values: [nextPaid, nextStatus, emi.id],
    },
  ]);
}

// Safely sync paid_months when an installment expense transaction is deleted (-1) or restored (+1).
export async function adjustInstallmentForTx(txId: number, delta: -1 | 1): Promise<void> {
  const rows = await all('SELECT installment_id FROM transactions WHERE id=? LIMIT 1', [txId]);
  const emiId = rows[0]?.installment_id;
  if (!emiId) return;
  const emiRows = await all('SELECT id, paid_months, total_months FROM card_installments WHERE id=? LIMIT 1', [emiId]);
  if (!emiRows.length) return;
  const total = Math.max(1, Number(emiRows[0].total_months) || 1);
  const nextPaid = Math.max(0, Math.min(total, Number(emiRows[0].paid_months) + delta));
  const nextStatus = nextPaid >= total ? 'completed' : 'active';
  await run('UPDATE card_installments SET paid_months=?, status=? WHERE id=?', [nextPaid, nextStatus, emiId]);
}

export const revertInstallmentIfLinked = (txId: number) => adjustInstallmentForTx(txId, -1);

export async function installmentModal(
  card: { id: number; name: string; due_day?: number },
  existing: CardInstallment | null,
  c: InstallmentCtx,
  onSaved?: () => Promise<void> | void,
) {
  const isEdit = Boolean(existing);
  const defaultCatId = await ensureInstallmentsCategory();
  const cats = await all("SELECT id, name FROM categories WHERE hidden=0 AND COALESCE(kind,'')!='income' ORDER BY name");
  const selectedCatId = existing?.category_id ?? defaultCatId;
  const initialTotal = existing ? existing.total_amount / 100 : '';
  const initialMonths = existing ? existing.total_months : 12;
  const initialMonthly = existing ? existing.monthly_amount / 100 : '';
  const initialPaid = existing ? existing.paid_months : 0;
  const initialDueDay = existing ? existing.due_day : Math.max(1, Math.min(31, Number(card.due_day) || 20));
  const initialStart = existing?.start_date || c.now().slice(0, 10);

  const view = document.createElement('div');
  view.className = 'overlay';
  view.innerHTML = `<h2>${isEdit ? 'Edit installment' : 'Add installment (EMI)'}</h2>
    <small class="emi-card-sub">Card: <b>${c.esc(card.name)}</b></small>
    <label>Item / plan name<input name="name" placeholder="e.g. Mobile, AC, Laptop" value="${isEdit ? c.esc(existing!.name) : ''}"></label>
    <div class="grid-2">
      <label>Total value<input name="total" inputmode="decimal" placeholder="120000" value="${initialTotal}"></label>
      <label>Total months<input name="months" type="number" min="1" max="120" inputmode="numeric" value="${initialMonths}"></label>
    </div>
    <div class="grid-2">
      <label>Monthly installment<input name="monthly" inputmode="decimal" placeholder="Auto-calculated" value="${initialMonthly}"></label>
      <label>Due day (1–31)<input name="dueday" type="number" min="1" max="31" value="${initialDueDay}"></label>
    </div>
    <div class="emi-paid-box">
      <div class="emi-paid-head">
        <span>Months already paid</span>
        <div class="emi-stepper">
          <button type="button" class="icon-btn sm" data-step="-1" aria-label="Decrease paid months">−</button>
          <input name="paid" type="number" min="0" max="${initialMonths}" inputmode="numeric" value="${initialPaid}">
          <button type="button" class="icon-btn sm" data-step="1" aria-label="Increase paid months">+</button>
        </div>
      </div>
      <div class="emi-chips" data-chips></div>
      <div class="emi-preview" data-preview></div>
    </div>
    <div class="grid-2">
      <label>Budget category<select name="cat">${cats.map((k) => `<option value="${k.id}" ${Number(k.id) === Number(selectedCatId) ? 'selected' : ''}>${c.esc(k.name)}</option>`).join('')}</select></label>
      <label>Start date<input name="start" type="date" value="${c.esc(initialStart)}"></label>
    </div>
    <label>Notes (optional)<input name="notes" placeholder="e.g. 0% markup plan" value="${isEdit ? c.esc(existing!.notes) : ''}"></label>
    <small class="emi-hint">Already-paid months only track your progress. Future payments made with “Pay installment” are added as expenses in your budget and subtracted from the account you pay from.</small>
    <div class="actions">
      <button type="button" class="primary ok">${isEdit ? 'Save changes' : 'Save installment'}</button>
      <button type="button" class="no">Cancel</button>
      ${isEdit ? `<button type="button" class="drop danger">${icons.trash} Delete</button>` : ''}
    </div>`;

  const closeView = attachOverlayDismiss(view, () => view.remove());
  const el = <T extends HTMLElement>(sel: string) => view.querySelector<T>(sel)!;
  const totalIn = el<HTMLInputElement>('[name=total]');
  const monthsIn = el<HTMLInputElement>('[name=months]');
  const monthlyIn = el<HTMLInputElement>('[name=monthly]');
  const paidIn = el<HTMLInputElement>('[name=paid]');
  const chipsBox = el<HTMLDivElement>('[data-chips]');
  const previewBox = el<HTMLDivElement>('[data-preview]');
  let manualMonthly = isEdit;

  const autoCalcMonthly = () => {
    if (manualMonthly) return;
    const t = parsePaisa(totalIn.value);
    const m = Math.max(1, Math.round(Number(monthsIn.value) || 0));
    if (Number.isFinite(t) && t > 0 && m > 0) {
      monthlyIn.value = String(Math.round(t / m) / 100);
    }
  };

  const renderPaidControls = () => {
    const m = Math.max(1, Math.min(120, Math.round(Number(monthsIn.value) || 1)));
    let p = Math.max(0, Math.min(m, Math.round(Number(paidIn.value) || 0)));
    paidIn.max = String(m);
    if (String(p) !== paidIn.value && document.activeElement !== paidIn) paidIn.value = String(p);

    const monthlyPaisa = parsePaisa(monthlyIn.value);
    const validMonthly = Number.isFinite(monthlyPaisa) && monthlyPaisa > 0 ? monthlyPaisa : 0;
    const remMonths = Math.max(0, m - p);
    const remAmt = remMonths * validMonthly;

    if (m <= 24) {
      chipsBox.hidden = false;
      chipsBox.innerHTML = Array.from({ length: m }, (_, i) => {
        const n = i + 1;
        return `<button type="button" class="emi-chip${n <= p ? ' paid' : ''}" data-month="${n}" aria-pressed="${n <= p}" title="Mark ${n} of ${m} paid">${n}</button>`;
      }).join('');
      chipsBox.querySelectorAll<HTMLButtonElement>('[data-month]').forEach((b) => {
        b.onclick = () => {
          const n = Number(b.dataset.month);
          paidIn.value = String(n === p ? n - 1 : n);
          renderPaidControls();
        };
      });
    } else {
      chipsBox.hidden = true;
      chipsBox.innerHTML = '';
    }

    const pct = Math.round((p / m) * 100);
    previewBox.innerHTML = `
      <span class="emi-preview-row"><b>${p} of ${m} paid</b> (${pct}%)<span class="nowrap">${remMonths} ${remMonths === 1 ? 'month' : 'months'} left</span></span>
      ${validMonthly > 0 ? `<span class="emi-preview-sub">Remaining balance: <b class="nowrap">${c.rs(remAmt)}</b> (${c.rs(validMonthly)}/mo)</span>` : '<span class="emi-preview-sub">Enter total value &amp; months to see remaining amount.</span>'}`;
  };

  totalIn.oninput = () => { autoCalcMonthly(); renderPaidControls(); };
  monthsIn.oninput = () => { autoCalcMonthly(); renderPaidControls(); };
  monthlyIn.oninput = () => {
    manualMonthly = monthlyIn.value.trim().length > 0;
    renderPaidControls();
  };
  paidIn.oninput = () => renderPaidControls();

  view.querySelectorAll<HTMLButtonElement>('[data-step]').forEach((b) => {
    b.onclick = () => {
      const m = Math.max(1, Math.min(120, Math.round(Number(monthsIn.value) || 1)));
      const cur = Math.max(0, Math.round(Number(paidIn.value) || 0));
      const next = Math.max(0, Math.min(m, cur + Number(b.dataset.step)));
      paidIn.value = String(next);
      renderPaidControls();
    };
  });

  renderPaidControls();
  el<HTMLButtonElement>('.no').onclick = closeView;

  el<HTMLButtonElement>('.ok').onclick = async () => {
    const name = el<HTMLInputElement>('[name=name]').value.trim();
    const totalMonths = Math.round(Number(monthsIn.value));
    const paidMonths = Math.round(Number(paidIn.value) || 0);
    const dueDay = Math.round(Number(el<HTMLInputElement>('[name=dueday]').value));
    const startDate = el<HTMLInputElement>('[name=start]').value || c.now().slice(0, 10);
    const catId = Number(el<HTMLSelectElement>('[name=cat]').value) || defaultCatId || null;
    const notes = el<HTMLInputElement>('[name=notes]').value.trim();
    let totalAmt = totalIn.value.trim() ? parsePaisa(totalIn.value) : 0;
    let monthlyAmt = monthlyIn.value.trim() ? parsePaisa(monthlyIn.value) : 0;

    if (!name) return uiSay('Enter a name for this installment.');
    if (!(totalMonths >= 1 && totalMonths <= 120)) return uiSay('Total months must be between 1 and 120.');
    if (!(monthlyAmt > 0) && totalAmt > 0) monthlyAmt = Math.round(totalAmt / totalMonths);
    if (!(totalAmt > 0) && monthlyAmt > 0) totalAmt = monthlyAmt * totalMonths;
    if (!(monthlyAmt > 0) || !(totalAmt > 0)) return uiSay('Enter a valid total value or monthly installment.');
    if (paidMonths < 0 || paidMonths > totalMonths) return uiSay(`Months already paid must be between 0 and ${totalMonths}.`);
    if (!(dueDay >= 1 && dueDay <= 31)) return uiSay('Due day must be between 1 and 31.');

    const status = paidMonths >= totalMonths ? 'completed' : 'active';
    if (isEdit) {
      await run(
        `UPDATE card_installments
         SET name=?, total_amount=?, monthly_amount=?, total_months=?, paid_months=?, category_id=?, due_day=?, start_date=?, status=?, notes=?
         WHERE id=?`,
        [name, totalAmt, monthlyAmt, totalMonths, paidMonths, catId, dueDay, startDate, status, notes, existing!.id],
      );
    } else {
      await run(
        `INSERT INTO card_installments(card_id,name,total_amount,monthly_amount,total_months,paid_months,category_id,due_day,start_date,status,notes)
         VALUES(?,?,?,?,?,?,?,?,?,?,?)`,
        [card.id, name, totalAmt, monthlyAmt, totalMonths, paidMonths, catId, dueDay, startDate, status, notes],
      );
    }
    closeView();
    await c.refresh();
    if (onSaved) await onSaved();
  };

  view.querySelector<HTMLButtonElement>('.drop')?.addEventListener('click', async () => {
    if (!(await uiConfirm(`Delete "${existing!.name}" installment plan? Past paid expense entries stay in History.`))) return;
    await run('DELETE FROM card_installments WHERE id=?', [existing!.id]);
    closeView();
    await c.refresh();
    if (onSaved) await onSaved();
  });

  document.body.append(view);
  el<HTMLInputElement>('[name=name]').focus();
}

export function renderInstallmentsMarkup(
  emis: CardInstallment[],
  c: Pick<InstallmentCtx, 'esc' | 'rs'>,
  cardId: number,
): string {
  const active = emis.filter((e) => e.status === 'active');
  const completed = emis.filter((e) => e.status === 'completed');
  const monthlyTotal = active.reduce((s, e) => s + e.monthly_amount, 0);
  const remTotal = active.reduce((s, e) => s + installmentRemainingAmount(e), 0);

  const rowHtml = (e: CardInstallment) => {
    const pct = Math.min(100, Math.round((e.paid_months / e.total_months) * 100));
    const remM = installmentRemainingMonths(e);
    const remA = installmentRemainingAmount(e);
    const done = e.status === 'completed';
    return `<div class="emi-item${done ? ' is-done' : ''}">
      <div class="emi-head">
        <div class="emi-title">
          <b>${c.esc(e.name)}</b>
          <small>${done
            ? `Completed · ${e.total_months}/${e.total_months} paid`
            : `${e.paid_months}/${e.total_months} paid · ${remM} left · Due day ${e.due_day}`}</small>
        </div>
        <div class="emi-amt">
          <b class="nowrap">${c.rs(e.monthly_amount)}/mo</b>
          ${!done ? `<small class="nowrap">${c.rs(remA)} left</small>` : `<small class="emi-done-tag">Done</small>`}
        </div>
      </div>
      <span class="meter"><i style="width:${pct}%"></i></span>
      <div class="emi-actions">
        ${!done ? `<button type="button" class="primary" data-pay-emi="${e.id}">Pay installment</button>` : ''}
        <button type="button" class="icon-btn sm" data-edit-emi="${e.id}" title="Edit installment" aria-label="Edit ${c.esc(e.name)}">${icons.pencil}</button>
      </div>
    </div>`;
  };

  return `<div class="card emi-card" data-tone="info">
    <div class="row">
      <span>
        <h2>Installments (EMI)</h2>
        <small>${active.length
          ? `${active.length} active · <b class="nowrap">${c.rs(monthlyTotal)}/mo</b> · <span class="nowrap">${c.rs(remTotal)} left</span>`
          : 'Track ongoing EMIs and mark already-paid months'}</small>
      </span>
      <button type="button" class="primary" data-add-emi="${cardId}">${icons.plus} Add EMI</button>
    </div>
    ${active.length ? `<div class="emi-list">${active.map(rowHtml).join('')}</div>`
      : '<p class="muted-note">No active installments yet. Tap “Add EMI” to add an ongoing or new installment plan.</p>'}
    ${completed.length ? `<details class="emi-completed"><summary>Completed (${completed.length})</summary><div class="emi-list">${completed.map(rowHtml).join('')}</div></details>` : ''}
  </div>`;
}
