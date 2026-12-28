import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { all, batch, run } from './db';
import { icons } from './icons';
import { attachOverlayDismiss, uiConfirm, uiSay } from './ui';
import { parsePaisa } from './utils';
import {
  ensureInstallmentsCategory,
  getCardInstallments,
  installmentModal,
  installmentRemainingAmount,
  installmentRemainingMonths,
  recordInstallmentPayment,
  type CardInstallment,
} from './installments';

export type AccountKind = 'bank' | 'cash' | 'savings' | 'investment' | 'credit';

export const ACCOUNT_KIND_LABEL: Record<AccountKind, string> = {
  bank: 'Bank',
  cash: 'Cash',
  savings: 'Savings / Emergency Fund',
  investment: 'Investment Account',
  credit: 'Credit Card',
};

export const isInvestmentKind = (kind?: string | null) =>
  kind === 'savings' || kind === 'investment';

export const inferAccountKind = (name: string): AccountKind => {
  if (/card|visa|master/i.test(name)) return 'credit';
  if (/\bcash\b|\bnaqd\b/i.test(name)) return 'cash';
  if (/invest|stock|psx|mutual|equity|crypto|gold|portfolio|sip|etf|bond|committee/i.test(name)) return 'investment';
  if (/saving|emergency|fund|vault|reserve/i.test(name)) return 'savings';
  return 'bank';
};

type Ctx = {
  esc: (s: unknown) => string;
  rs: (p: number) => string;
  now: () => string;
  balances: () => Promise<any[]>;
  refresh: () => Promise<void>;
};

export type CardMetrics = {
  owed: number;
  credit: number;
  limit: number;
  available: number;
  utilization: number;
  lastStatement: string;
  prevStatement: string;
  nextStatement: string;
  dueDate: string;
  daysToDue: number;
  statementSpend: number;
  statementPayments: number;
  statementDue: number;
  unbilled: number;
  minPayment: number;
  estInterest: number;
  cycles: { start: string; end: string; spend: number; payments: number; refunds: number }[];
};

const iso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const clampedDate = (y: number, m: number, day: number) => {
  const safeDay = Math.max(1, Math.min(31, Math.round(day || 1)));
  const last = new Date(y, m + 1, 0).getDate();
  return iso(new Date(y, m, Math.min(safeDay, last), 12));
};

const shortDate = (s: string) =>
  new Date(s + 'T12:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

const diffDays = (from: string, to: string) =>
  Math.round((Date.parse(to + 'T12:00') - Date.parse(from + 'T12:00')) / 86400000);

const addDays = (s: string, n: number) => {
  const d = new Date(s + 'T12:00');
  d.setDate(d.getDate() + n);
  return iso(d);
};

export function cardMetrics(acc: any, txRows: any[], today: string): CardMetrics {
  const td = new Date(today + 'T12:00');
  const stDay = Math.max(1, Math.min(31, Number(acc.statement_day) || 1));
  const dueDay = Math.max(1, Math.min(31, Number(acc.due_day) || 20));
  const limit = Math.max(0, Number(acc.credit_limit) || 0);
  const minPct = Math.max(1, Math.min(100, Number(acc.min_pay_pct) || 5));
  const apr = Math.max(0, Number(acc.apr) || 0);

  const curMonthSt = clampedDate(td.getFullYear(), td.getMonth(), stDay);
  const lastStatement = curMonthSt <= today
    ? curMonthSt
    : clampedDate(td.getFullYear(), td.getMonth() - 1, stDay);
  const lastStDate = new Date(lastStatement + 'T12:00');
  const prevStatement = clampedDate(lastStDate.getFullYear(), lastStDate.getMonth() - 1, stDay);
  const nextStatement = clampedDate(lastStDate.getFullYear(), lastStDate.getMonth() + 1, stDay);

  // Payment due date is the first occurrence of due_day strictly after lastStatement
  const sameMonthDue = clampedDate(lastStDate.getFullYear(), lastStDate.getMonth(), dueDay);
  const dueDate = sameMonthDue > lastStatement
    ? sameMonthDue
    : clampedDate(lastStDate.getFullYear(), lastStDate.getMonth() + 1, dueDay);
  const daysToDue = diffDays(today, dueDate);

  const owed = Math.max(0, -(Number(acc.balance) || 0));
  const credit = Math.max(0, Number(acc.balance) || 0);
  const available = Math.max(0, limit - owed + credit);
  const utilization = limit > 0 ? Math.round((owed / limit) * 100) : 0;

  let statementSpend = 0;
  let statementPayments = 0;
  let unbilled = 0;
  for (const r of txRows) {
    const d = String(r.date).slice(0, 10);
    const isOut = r.from_acc === acc.id;
    const isIn = r.to_acc === acc.id;
    if (d > prevStatement && d <= lastStatement) {
      if (isOut && (r.type === 'expense' || r.type === 'fee' || r.type === 'correction')) statementSpend += r.amount;
      if (isIn && r.type === 'refund') statementSpend -= r.amount;
    }
    if (d > lastStatement) {
      if (isOut && (r.type === 'expense' || r.type === 'fee' || r.type === 'correction')) unbilled += r.amount;
      if (isIn && r.type === 'refund') unbilled -= r.amount;
      if (isIn && r.type === 'transfer') statementPayments += r.amount;
    }
  }
  statementSpend = Math.max(0, statementSpend);
  unbilled = Math.max(0, unbilled);

  const statementDue = Math.max(0, Math.min(owed, statementSpend - statementPayments));
  const minPayment = statementDue > 0
    ? Math.max(Math.min(statementDue, 50000), Math.round((statementDue * minPct) / 100))
    : owed > 0
      ? Math.max(Math.min(owed, 50000), Math.round((owed * minPct) / 100))
      : 0;
  const estInterest = owed > 0 && apr > 0 ? Math.round((owed * (apr / 10000)) / 12) : 0;

  // Build last 6 billing cycles
  const cycles: CardMetrics['cycles'] = [];
  for (let i = 0; i < 6; i++) {
    const end = clampedDate(lastStDate.getFullYear(), lastStDate.getMonth() - i, stDay);
    const start = addDays(clampedDate(lastStDate.getFullYear(), lastStDate.getMonth() - i - 1, stDay), 1);
    let spend = 0;
    let payments = 0;
    let refunds = 0;
    for (const r of txRows) {
      const d = String(r.date).slice(0, 10);
      if (d < start || d > end) continue;
      if (r.from_acc === acc.id && (r.type === 'expense' || r.type === 'fee')) spend += r.amount;
      if (r.to_acc === acc.id && r.type === 'refund') refunds += r.amount;
      if (r.to_acc === acc.id && r.type === 'transfer') payments += r.amount;
    }
    cycles.push({ start, end, spend, payments, refunds });
  }

  return {
    owed, credit, limit, available, utilization,
    lastStatement, prevStatement, nextStatement, dueDate, daysToDue,
    statementSpend, statementPayments, statementDue, unbilled, minPayment, estInterest,
    cycles,
  };
}

export async function scheduleCardReminder(acc: any, dueDate: string, owed: number) {
  if (!Capacitor.isNativePlatform() || owed <= 0) return;
  const id = 200000 + Number(acc.id);
  await LocalNotifications.cancel({ notifications: [{ id }] });
  const remindAt = new Date(addDays(dueDate, -2) + 'T09:00');
  if (remindAt < new Date()) return;
  if ((await LocalNotifications.requestPermissions()).display !== 'granted') return;
  await LocalNotifications.schedule({
    notifications: [{
      id,
      title: `${acc.name} bill due soon`,
      body: `Payment due ${shortDate(dueDate)}`,
      schedule: { at: remindAt },
    }],
  });
}

export function cardDueLabel(m: CardMetrics): { text: string; tone: 'pos' | 'warn' | 'neg' | 'info' } {
  if (m.owed <= 0) return { text: 'Paid up', tone: 'pos' };
  if (m.daysToDue < 0) return { text: `Overdue · ${Math.abs(m.daysToDue)} ${Math.abs(m.daysToDue) === 1 ? 'day' : 'days'} late`, tone: 'neg' };
  if (m.daysToDue === 0) return { text: 'Urgent · Due today', tone: 'neg' };
  if (m.daysToDue <= 5) return { text: `Due soon · in ${m.daysToDue} ${m.daysToDue === 1 ? 'day' : 'days'}`, tone: 'warn' };
  return { text: `Due ${shortDate(m.dueDate)}`, tone: 'info' };
}

export function cardModal(existing: any | null, c: Ctx, onSaved?: () => Promise<void> | void) {
  const isEdit = Boolean(existing);
  const owedNow = existing ? Math.max(0, -(Number(existing.balance) || 0)) : 0;
  const view = document.createElement('div');
  view.className = 'overlay';
  view.innerHTML = `<h2>${isEdit ? 'Edit credit card' : 'Add credit card'}</h2>
    <label>Card name<input name="name" placeholder="e.g. HBL Visa" value="${isEdit ? c.esc(existing.name) : ''}"></label>
    <div class="grid-2">
      <label>Last 4 digits<input name="last4" inputmode="numeric" maxlength="4" placeholder="1234" value="${isEdit ? c.esc(existing.card_last4 ?? '') : ''}"></label>
      <label>Credit limit<input name="limit" inputmode="decimal" placeholder="100000" value="${isEdit && existing.credit_limit ? existing.credit_limit / 100 : ''}"></label>
    </div>
    <div class="grid-2">
      <label>Statement day (1–31)<input name="stday" type="number" min="1" max="31" value="${isEdit ? (existing.statement_day || 1) : 1}"></label>
      <label>Payment due day (1–31)<input name="dueday" type="number" min="1" max="31" value="${isEdit ? (existing.due_day || 20) : 20}"></label>
    </div>
    <div class="grid-2">
      <label>Minimum pay (%)<input name="minpct" type="number" min="1" max="100" value="${isEdit ? (existing.min_pay_pct || 5) : 5}"></label>
      <label>APR % (optional)<input name="apr" inputmode="decimal" placeholder="0" value="${isEdit && existing.apr ? existing.apr / 100 : ''}"></label>
    </div>
    <label>Current balance owed<input name="owed" inputmode="decimal" placeholder="0" value="${owedNow ? owedNow / 100 : '0'}"></label>
    <small>Positive spending on a card increases balance owed; paying the card bill transfers money from Bank/Cash to reduce it.</small>
    <div class="actions">
      <button class="primary ok">${isEdit ? 'Save card' : 'Add card'}</button>
      <button class="no">Cancel</button>
      ${isEdit ? `<button class="drop danger">${icons.trash} Delete</button>` : ''}
    </div>`;
  const closeView = attachOverlayDismiss(view, () => view.remove());
  const val = (n: string) => view.querySelector<HTMLInputElement>(`[name=${n}]`)!.value.trim();
  view.querySelector<HTMLButtonElement>('.no')!.onclick = closeView;
  view.querySelector<HTMLButtonElement>('.ok')!.onclick = async () => {
    const name = val('name');
    const last4 = val('last4').replace(/\D/g, '').slice(0, 4);
    const limitRaw = val('limit');
    const limit = limitRaw ? parsePaisa(limitRaw) : 0;
    const stDay = Math.round(Number(val('stday')));
    const dueDay = Math.round(Number(val('dueday')));
    const minPct = Math.round(Number(val('minpct')) || 5);
    const apr = val('apr') ? Math.round(Number(val('apr')) * 100) : 0;
    const owed = val('owed') ? parsePaisa(val('owed')) : 0;
    if (!name) return uiSay('Enter a card name.');
    if (!Number.isFinite(limit) || limit < 0) return uiSay('Enter a valid credit limit.');
    if (!(stDay >= 1 && stDay <= 31) || !(dueDay >= 1 && dueDay <= 31)) return uiSay('Statement and due days must be between 1 and 31.');
    if (!(minPct >= 1 && minPct <= 100)) return uiSay('Minimum payment % must be between 1 and 100.');
    if (!Number.isFinite(owed) || owed < 0) return uiSay('Enter a valid balance owed (0 or more).');
    if (!Number.isFinite(apr) || apr < 0) return uiSay('Enter a valid APR % (0 or more).');

    if (isEdit) {
      const targetBal = -owed;
      const diff = targetBal - (Number(existing.balance) || 0);
      const ops: { statement: string; values: unknown[] }[] = [{
        statement: 'UPDATE accounts SET name=?, kind=?, credit_limit=?, statement_day=?, due_day=?, apr=?, min_pay_pct=?, card_last4=? WHERE id=?',
        values: [name, 'credit', limit, stDay, dueDay, apr, minPct, last4, existing.id],
      }];
      if (diff) {
        ops.push({
          statement: "INSERT INTO transactions(type,amount,from_acc,to_acc,comment,date) VALUES('correction',?,?,?, 'Card balance adjustment', ?)",
          values: [Math.abs(diff), diff < 0 ? existing.id : null, diff > 0 ? existing.id : null, c.now()],
        });
      }
      await batch(ops);
    } else {
      await run(
        `INSERT INTO accounts(name,opening,hidden,kind,credit_limit,statement_day,due_day,apr,min_pay_pct,card_last4)
         VALUES(?,?,0,'credit',?,?,?,?,?,?)`,
        [name, -owed, limit, stDay, dueDay, apr, minPct, last4],
      );
    }
    closeView();
    await c.refresh();
    if (onSaved) await onSaved();
  };
  view.querySelector<HTMLButtonElement>('.drop')?.addEventListener('click', async () => {
    if (owedNow > 0) return uiSay('Pay off or adjust the card balance to 0 before deleting.');
    if (!(await uiConfirm(`Delete ${existing.name}? Its history stays intact.`))) return;
    await run('UPDATE accounts SET hidden=1 WHERE id=?', [existing.id]);
    closeView();
    await c.refresh();
    if (onSaved) await onSaved();
  });
  document.body.append(view);
  view.querySelector<HTMLInputElement>('[name=name]')?.focus();
}

export async function payCardModal(
  card: any,
  metrics: CardMetrics,
  c: Ctx,
  onPaid?: () => Promise<void> | void,
  initialMode: 'bill' | 'installment' = 'bill',
  preselectEmiId?: number,
) {
  const accs = (await c.balances()).filter((a) => a.id !== card.id && a.kind !== 'credit');
  if (!accs.length) return uiSay('Add a Bank or Cash account first to pay this card.');

  const allEmis = await getCardInstallments(card.id);
  const activeEmis = allEmis.filter((e) => e.status === 'active');
  const cats = await all("SELECT id, name FROM categories WHERE hidden=0 AND COALESCE(kind,'')!='income' ORDER BY name");
  const defaultEmiCatId = await ensureInstallmentsCategory();
  const billDefaultAmt = metrics.statementDue > 0 ? metrics.statementDue : metrics.owed;

  let mode: 'bill' | 'installment' = initialMode;
  let selectedEmi: CardInstallment | undefined =
    activeEmis.find((e) => e.id === preselectEmiId) ?? activeEmis[0];

  const view = document.createElement('div');
  view.className = 'overlay';
  const closeView = attachOverlayDismiss(view, () => view.remove());

  const draw = () => {
    const isBill = mode === 'bill';
    view.innerHTML = `<h2>Pay ${c.esc(card.name)}</h2>
      <div class="pay-mode-tabs" role="tablist" aria-label="Payment type">
        <button type="button" role="tab" aria-selected="${isBill}" class="${isBill ? 'active' : ''}" data-mode="bill">Normal bill</button>
        <button type="button" role="tab" aria-selected="${!isBill}" class="${!isBill ? 'active' : ''}" data-mode="installment">Installment (EMI)${activeEmis.length ? ` · ${activeEmis.length}` : ''}</button>
      </div>
      ${isBill ? `
        <small class="emi-hint">Shopping on your card is already counted as an expense, so paying the normal bill only transfers money from your chosen account to reduce what you owe.</small>
        <small>Owed: <b class="nowrap">${c.rs(metrics.owed)}</b>${metrics.statementDue > 0 ? ` · Statement due: <b class="nowrap">${c.rs(metrics.statementDue)}</b>` : ''}</small>
        ${(metrics.statementDue > 0 || metrics.minPayment > 0 || metrics.owed > 0) ? `<div class="chips">
          ${metrics.statementDue > 0 ? `<button type="button" data-fill="${metrics.statementDue / 100}">Statement ${c.rs(metrics.statementDue)}</button>` : ''}
          ${metrics.minPayment > 0 ? `<button type="button" data-fill="${metrics.minPayment / 100}">Min ${c.rs(metrics.minPayment)}</button>` : ''}
          ${metrics.owed > 0 ? `<button type="button" data-fill="${metrics.owed / 100}">Full ${c.rs(metrics.owed)}</button>` : ''}
        </div>` : ''}
        <label>Pay from<select name="from">${accs.map((a) => `<option value="${a.id}">${c.esc(a.name)} (${c.rs(a.balance)})</option>`).join('')}</select></label>
        <label>Amount<input name="amount" inputmode="decimal" value="${billDefaultAmt ? billDefaultAmt / 100 : ''}"></label>
        <label>Date<input name="date" type="datetime-local" value="${c.now()}"></label>
        <label>Note (optional)<input name="note" value="Card bill payment"></label>
        <div class="actions"><button type="button" class="primary ok">Transfer bill payment</button><button type="button" class="no">Cancel</button></div>
      ` : activeEmis.length && selectedEmi ? (() => {
        const nextNum = Math.min(selectedEmi.total_months, selectedEmi.paid_months + 1);
        const remAfter = Math.max(0, selectedEmi.total_months - nextNum);
        const catId = selectedEmi.category_id ?? defaultEmiCatId;
        return `
          <small class="emi-hint">Paying an installment is saved as an <b>expense</b> in your budget and subtracted from the account you pay from.</small>
          <label>Select installment<select name="emi">${activeEmis.map((e) =>
            `<option value="${e.id}" ${e.id === selectedEmi!.id ? 'selected' : ''}>${c.esc(e.name)} (${e.paid_months}/${e.total_months} paid · ${c.rs(e.monthly_amount)}/mo)</option>`).join('')}</select></label>
          <div class="emi-preview">
            <span class="emi-preview-row"><b>Payment ${nextNum} of ${selectedEmi.total_months}</b><span class="nowrap">${remAfter} left after this</span></span>
            <span class="emi-preview-sub">Remaining before payment: <b class="nowrap">${c.rs(installmentRemainingAmount(selectedEmi))}</b> (${installmentRemainingMonths(selectedEmi)} mo)</span>
          </div>
          <label>Pay from<select name="from">${accs.map((a) => `<option value="${a.id}">${c.esc(a.name)} (${c.rs(a.balance)})</option>`).join('')}</select></label>
          <div class="grid-2">
            <label>Amount<input name="amount" inputmode="decimal" value="${selectedEmi.monthly_amount / 100}"></label>
            <label>Category<select name="cat">${cats.map((k) => `<option value="${k.id}" ${Number(k.id) === Number(catId) ? 'selected' : ''}>${c.esc(k.name)}</option>`).join('')}</select></label>
          </div>
          <label>Date<input name="date" type="datetime-local" value="${c.now()}"></label>
          <label>Note (optional)<input name="note" value="${c.esc(selectedEmi.name)} installment (${nextNum}/${selectedEmi.total_months})"></label>
          <div class="actions">
            <button type="button" class="primary ok">Pay installment</button>
            <button type="button" data-add-emi-modal="1">${icons.plus} New EMI</button>
            <button type="button" class="no">Cancel</button>
          </div>
        `;
      })() : `
        <div class="emi-empty">
          <p>No active installments on <b>${c.esc(card.name)}</b> yet.</p>
          <small>Add an existing or new EMI to track months already paid and log each installment payment as a budget expense.</small>
          <div class="actions">
            <button type="button" class="primary" data-add-emi-modal="1">${icons.plus} Add installment</button>
            <button type="button" class="no">Cancel</button>
          </div>
        </div>
      `}`;

    view.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach((b) => {
      b.onclick = () => {
        mode = b.dataset.mode === 'installment' ? 'installment' : 'bill';
        draw();
      };
    });
    view.querySelector<HTMLButtonElement>('.no')?.addEventListener('click', closeView);
    view.querySelector<HTMLButtonElement>('[data-add-emi-modal]')?.addEventListener('click', () => {
      closeView();
      installmentModal(card, null, c, async () => {
        if (onPaid) await onPaid();
        else await payCardModal(card, metrics, c, onPaid, 'installment');
      });
    });

    if (isBill) {
      const amtInput = view.querySelector<HTMLInputElement>('[name=amount]')!;
      view.querySelectorAll<HTMLButtonElement>('[data-fill]').forEach((b) => (b.onclick = () => { amtInput.value = b.dataset.fill!; }));
      view.querySelector<HTMLButtonElement>('.ok')!.onclick = async () => {
        const amount = parsePaisa(amtInput.value);
        const fromId = Number(view.querySelector<HTMLSelectElement>('[name=from]')!.value);
        const dateVal = view.querySelector<HTMLInputElement>('[name=date]')!.value;
        const note = view.querySelector<HTMLInputElement>('[name=note]')!.value.trim();
        if (!Number.isFinite(amount) || !(amount > 0) || !dateVal) return uiSay('Enter a valid amount and date.');
        await run(
          "INSERT INTO transactions(type,amount,from_acc,to_acc,comment,date) VALUES('transfer',?,?,?,?,?)",
          [amount, fromId, card.id, note || 'Card bill payment', dateVal],
        );
        closeView();
        await c.refresh();
        if (onPaid) await onPaid();
      };
    } else if (activeEmis.length && selectedEmi) {
      const emiSel = view.querySelector<HTMLSelectElement>('[name=emi]')!;
      emiSel.onchange = () => {
        selectedEmi = activeEmis.find((e) => e.id === Number(emiSel.value)) ?? activeEmis[0];
        draw();
      };
      view.querySelector<HTMLButtonElement>('.ok')!.onclick = async () => {
        const amount = parsePaisa(view.querySelector<HTMLInputElement>('[name=amount]')!.value);
        const fromId = Number(view.querySelector<HTMLSelectElement>('[name=from]')!.value);
        const catId = Number(view.querySelector<HTMLSelectElement>('[name=cat]')!.value) || defaultEmiCatId || null;
        const dateVal = view.querySelector<HTMLInputElement>('[name=date]')!.value;
        const note = view.querySelector<HTMLInputElement>('[name=note]')!.value.trim();
        if (!Number.isFinite(amount) || !(amount > 0) || !dateVal) return uiSay('Enter a valid amount and date.');
        await recordInstallmentPayment({ emi: selectedEmi!, fromAccId: fromId, amount, categoryId: catId, dateVal, note });
        closeView();
        await c.refresh();
        if (onPaid) await onPaid();
      };
    }
  };

  document.body.append(view);
  draw();
}

export async function renderCardsSection(
  container: HTMLElement,
  accounts: any[],
  c: Ctx,
  openAccount: (id: number) => void,
) {
  const cards = accounts.filter((a) => a.kind === 'credit');
  if (!cards.length) {
    container.innerHTML = `<div class="card" data-tone="vault">
      <div class="row"><span><h2>Credit Cards</h2><small>Track limits, statement dates, due dates, EMIs, and utilization.</small></span>
      <button class="primary" id="addCardBtn">${icons.plus} Add card</button></div>
    </div>`;
    container.querySelector<HTMLButtonElement>('#addCardBtn')!.onclick = () => cardModal(null, c);
    return;
  }
  const today = c.now().slice(0, 10);
  const ids = cards.map((k) => k.id).join(',');
  const [txRows, allEmis] = await Promise.all([
    all(
      `SELECT type, amount, from_acc, to_acc, date FROM transactions
       WHERE deleted=0 AND (from_acc IN (${ids}) OR to_acc IN (${ids}))`,
    ),
    getCardInstallments(),
  ]);
  const entries = cards.map((card) => {
    const mine = txRows.filter((r) => r.from_acc === card.id || r.to_acc === card.id);
    const activeEmis = allEmis.filter((e) => e.card_id === card.id && e.status === 'active');
    const m = cardMetrics(card, mine, today);
    scheduleCardReminder(card, m.dueDate, m.owed).catch(() => {});
    return { card, m, activeEmis };
  });
  const totalOwed = entries.reduce((s, x) => s + x.m.owed, 0);
  const totalLimit = entries.reduce((s, x) => s + x.m.limit, 0);
  const totalAvail = Math.max(0, totalLimit - totalOwed);
  const overallUtil = totalLimit > 0 ? Math.round((totalOwed / totalLimit) * 100) : 0;

  container.innerHTML = `<div class="card" data-tone="${overallUtil >= 70 ? 'neg' : overallUtil >= 30 ? 'warn' : 'vault'}">
    <div class="row">
      <span><h2>Credit Cards</h2><small>Owed <b class="tone-amt">${c.rs(totalOwed)}</b>${totalLimit > 0 ? ` · Available ${c.rs(totalAvail)} · ${overallUtil}% used` : ''}</small></span>
      <button id="addCardBtn">${icons.plus} Card</button>
    </div>
    ${entries.map(({ card, m, activeEmis }) => {
      const due = cardDueLabel(m);
      const utilCls = m.utilization >= 70 ? 'over' : m.utilization >= 30 ? 'warn' : '';
      const emiMo = activeEmis.reduce((s, e) => s + e.monthly_amount, 0);
      return `<div class="cc-item" data-tone="${due.tone}">
        <div class="cc-head">
          <div class="cc-title">
            <b>${icons.card} ${c.esc(card.name)}${card.card_last4 ? ` <span class="cc-last4">•••• ${c.esc(card.card_last4)}</span>` : ''}</b>
            <small>Stmt ${shortDate(m.nextStatement)} · Due ${shortDate(m.dueDate)}</small>
          </div>
          <span class="cc-badge" data-tone="${due.tone}">${c.esc(due.text)}</span>
        </div>
        <div class="cc-stats">
          <div><small>Owed</small><b>${c.rs(m.owed)}</b></div>
          <div><small>Available</small><b>${c.rs(m.available)}</b></div>
          <div><small>Min due</small><b>${c.rs(m.minPayment)}</b></div>
        </div>
        ${activeEmis.length ? `<div class="cc-emi-summary">
          <span><b>${activeEmis.length} active ${activeEmis.length === 1 ? 'EMI' : 'EMIs'}</b> · <span class="nowrap">${c.rs(emiMo)}/mo</span></span>
          <button type="button" class="link" data-payemi-card="${card.id}">Pay EMI →</button>
        </div>` : ''}
        ${m.limit > 0 ? `<span class="meter-wrap"><span class="meter ${utilCls}"><i style="width:${Math.min(100, m.utilization)}%"></i></span><em class="meter-pct ${utilCls}">${m.utilization}%</em></span><small class="cc-util-sub">${c.rs(m.owed)} of ${c.rs(m.limit)} limit used</small>` : ''}
        <div class="actions">
          ${(m.owed > 0 || activeEmis.length > 0) ? `<button class="primary" data-paycard="${card.id}">${m.owed > 0 ? 'Pay bill' : 'Pay EMI'}</button>` : ''}
          <button data-addemi-card="${card.id}">${icons.plus} EMI</button>
          <button data-opencard="${card.id}">Details</button>
          <button class="icon-btn sm" data-editcard="${card.id}" title="Edit card" aria-label="Edit ${c.esc(card.name)}">${icons.pencil}</button>
        </div>
      </div>`;
    }).join('')}
  </div>`;

  container.querySelector<HTMLButtonElement>('#addCardBtn')!.onclick = () => cardModal(null, c);
  container.querySelectorAll<HTMLButtonElement>('[data-paycard]').forEach((b) => (b.onclick = () => {
    const found = entries.find((x) => x.card.id === Number(b.dataset.paycard));
    if (found) payCardModal(found.card, found.m, c, undefined, found.m.owed > 0 ? 'bill' : 'installment');
  }));
  container.querySelectorAll<HTMLButtonElement>('[data-payemi-card]').forEach((b) => (b.onclick = () => {
    const found = entries.find((x) => x.card.id === Number(b.dataset.payemiCard));
    if (found) payCardModal(found.card, found.m, c, undefined, 'installment');
  }));
  container.querySelectorAll<HTMLButtonElement>('[data-addemi-card]').forEach((b) => (b.onclick = () => {
    const found = entries.find((x) => x.card.id === Number(b.dataset.addemiCard));
    if (found) installmentModal(found.card, null, c);
  }));
  container.querySelectorAll<HTMLButtonElement>('[data-opencard]').forEach((b) => (b.onclick = () => openAccount(Number(b.dataset.opencard))));
  container.querySelectorAll<HTMLButtonElement>('[data-editcard]').forEach((b) => (b.onclick = () => {
    const found = entries.find((x) => x.card.id === Number(b.dataset.editcard));
    if (found) cardModal(found.card, c);
  }));
}
