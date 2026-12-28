import { all, batch, run } from './db';
import { nextSalary, period, status } from './budget';
import { icons } from './icons';
import { sheet } from './udhaar';
import { attachOverlayDismiss, uiConfirm, uiPrompt, uiSay } from './ui';
import { SUGGESTED_CATEGORIES } from './parser';
import { isInvestmentKind } from './cards';
import { revertInstallmentIfLinked } from './installments';

type Ctx = { esc: (s: unknown) => string; rs: (p: number) => string; now: () => string; refresh: () => Promise<void> };
const open = new Set<string>(['total']);
const openSug = new Set<string>();
const openUnbud = new Set<string>();
const paisa = (s: string) => Math.round(Number(s.replace(/,/g, '') || NaN) * 100);
const shortDate = (s: string) => new Date(s + 'T12:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

const toCamel = (s: string) => s.replace(/-([a-z])/g, (_, ch) => ch.toUpperCase());
const roundBudget = (paisaAmt: number) => {
  const rs = paisaAmt / 100;
  if (rs <= 0) return 0;
  const step = rs < 2000 ? 100 : rs < 10000 ? 500 : rs < 100000 ? 1000 : 5000;
  return Math.max(step, Math.round(rs / step) * step) * 100;
};

export async function budgetTree(box: HTMLElement, c: Ctx, prefetchedBudgets?: Awaited<ReturnType<typeof status>>) {
  const today = c.now().slice(0, 10);
  const { day, from, to } = await period(today);
  const cats = await all("SELECT id, name, parent, hidden FROM categories WHERE COALESCE(kind,'')!='income' ORDER BY name");
  const budgets = prefetchedBudgets ?? await status(today);
  const live = budgets.filter((b) => b.active);
  const upcoming = budgets.filter((b) => b.upcoming);
  const own = (id: number | null) => live.find((b) => b.category_id === id);
  const entries = await all(`SELECT t.*, COALESCE(g.name,'Other') category FROM transactions t LEFT JOIN categories g ON g.id=t.category_id
    WHERE t.deleted=0 AND t.type IN('expense','fee','refund') AND substr(t.date,1,10) BETWEEN ? AND ? ORDER BY t.date DESC`, [from, to]);
  const total = (list: any[]) => list.reduce((s, t) => s + (t.type === 'refund' ? -t.amount : t.amount), 0);
  const passed = Math.min(100, Math.max(0, ((Date.parse(today) - Date.parse(from)) / (Date.parse(to) - Date.parse(from) || 1)) * 100));

  const accs = await all('SELECT id, name, kind FROM accounts');
  const accById = new Map<number, any>(accs.map((a) => [a.id, a]));
  const isInvestTransfer = (t: any) => {
    if (t.type !== 'transfer') return false;
    const toAcc = t.to_acc != null ? accById.get(t.to_acc) : null;
    const fromAcc = t.from_acc != null ? accById.get(t.from_acc) : null;
    return !!toAcc && isInvestmentKind(toAcc.kind) && !isInvestmentKind(fromAcc?.kind);
  };
  const rawPeriodTransfers = await all(`SELECT t.*, COALESCE(d.name,'Investment') category FROM transactions t LEFT JOIN accounts d ON d.id=t.to_acc
    WHERE t.deleted=0 AND t.type='transfer' AND substr(t.date,1,10) BETWEEN ? AND ? ORDER BY t.date DESC`, [from, to]);
  const investEntries = rawPeriodTransfers.filter(isInvestTransfer);
  const investTotal = investEntries.reduce((s, t) => s + t.amount, 0);

  // History for smart spending-average suggestions (expenses, fees, refunds, investment transfers)
  const histTx = await all(`SELECT type, amount, category_id, from_acc, to_acc, substr(date,1,7) mo
    FROM transactions WHERE deleted=0 AND type IN('expense','fee','refund','transfer')`);
  const spendTx = histTx.filter((t) => ['expense', 'fee', 'refund'].includes(t.type));
  const investHistTx = histTx.filter(isInvestTransfer);
  const transferTx = histTx.filter((t) => t.type === 'transfer' && !isInvestTransfer(t));
  const activeMonths = [...new Set([...spendTx, ...investHistTx].map((t) => t.mo))].sort();
  const monthCount = Math.max(1, activeMonths.length);

  type Suggestion = {
    key: string;
    catId: number | null;
    name: string;
    avg: number;
    suggested: number;
    months: number;
    count: number;
    existing?: any;
  };
  const suggestions: Suggestion[] = [];
  const hasAnyTotal = !!own(null) || upcoming.some((u) => !u.category_id);

  // Per-category average suggestions for categories with recorded spending
  const catSpendMap = new Map<number, { total: number; months: Set<string>; count: number }>();
  for (const t of spendTx) {
    if (!t.category_id) continue;
    const prev = catSpendMap.get(t.category_id) ?? { total: 0, months: new Set<string>(), count: 0 };
    prev.total += t.type === 'refund' ? -t.amount : t.amount;
    prev.months.add(t.mo);
    prev.count += 1;
    catSpendMap.set(t.category_id, prev);
  }
  for (const [cid, info] of catSpendMap.entries()) {
    if (info.total <= 0) continue;
    const cat = cats.find((k) => k.id === cid && !k.hidden);
    if (!cat) continue;
    const denom = activeMonths.length >= 2 ? monthCount : 1;
    const avg = Math.round(info.total / denom);
    const suggested = roundBudget(avg);
    const cur = own(cid);
    const hasUp = upcoming.some((u) => u.category_id === cid);
    if (!cur && !hasUp) {
      suggestions.push({
        key: `cat-${cid}`,
        catId: cid,
        name: cat.parent ? `${cats.find((p) => p.id === cat.parent)?.name ?? ''} › ${cat.name}`.replace(/^ › /, '') : cat.name,
        avg,
        suggested,
        months: info.months.size,
        count: info.count,
      });
    } else if (cur && activeMonths.length >= 2 && Math.abs(suggested - cur.amount) >= Math.max(50000, cur.amount * 0.2)) {
      suggestions.push({
        key: `adj-${cid}`,
        catId: cid,
        name: cat.name,
        avg,
        suggested,
        months: info.months.size,
        count: info.count,
        existing: cur,
      });
    }
  }
  suggestions.sort((a, b) => b.avg - a.avg);

  const investHistTotal = investHistTx.reduce((s, t) => s + t.amount, 0);
  const totalHistSpend = total(spendTx) + investHistTotal;
  const avgTotalSpend = totalHistSpend > 0 ? Math.round(totalHistSpend / monthCount) : 0;
  if (!hasAnyTotal && avgTotalSpend > 0) {
    suggestions.unshift({
      key: 'total',
      catId: null,
      name: 'Total budget',
      avg: avgTotalSpend,
      suggested: roundBudget(avgTotalSpend),
      months: monthCount,
      count: spendTx.length + investHistTx.length,
    });
  }

  // Per-account suggestion for Emergency Fund & investment accounts with recorded transfers
  const invByAcc = new Map<number, { name: string; total: number; months: Set<string>; count: number }>();
  for (const t of investHistTx) {
    const toAcc = accById.get(t.to_acc);
    if (!toAcc) continue;
    const prev = invByAcc.get(toAcc.id) ?? { name: toAcc.name, total: 0, months: new Set<string>(), count: 0 };
    prev.total += t.amount;
    prev.months.add(t.mo);
    prev.count += 1;
    invByAcc.set(toAcc.id, prev);
  }
  const avgInvest = investHistTotal > 0
    ? Math.round(investHistTotal / Math.max(1, new Set(investHistTx.map((t) => t.mo)).size))
    : 0;
  const avgTransfers = transferTx.length
    ? Math.round(transferTx.reduce((s, t) => s + t.amount, 0) / Math.max(1, new Set(transferTx.map((t) => t.mo)).size))
    : 0;

  // A group with budgeted sub-categories is their sum.
  const groups = cats.filter((x) => !x.parent).map((g) => {
    const kids = cats.filter((k) => k.parent === g.id);
    const funded = kids.filter((k) => own(k.id));
    const mine = own(g.id);
    const ids = [g.id, ...kids.map((k) => k.id)];
    const rows = entries.filter((t) => ids.includes(t.category_id));
    return { g, kids, funded, rows, limit: funded.length ? funded.reduce((s, k) => s + own(k.id).limit, 0) : mine?.limit ?? 0,
      used: mine && !funded.length ? mine.used : total(rows), shown: !!mine || funded.length > 0 };
  }).filter((x) => x.shown);
  const assigned = groups.reduce((s, x) => s + x.limit, 0);
  const overall = own(null);

  const line = (key: string, name: string, used: number, limit: number, body: string, level: number) => {
    const isOpen = open.has(key);
    const hasLimit = limit > 0;
    const percent = hasLimit ? Math.round((used / limit) * 100) : 0;
    const isOver = hasLimit && used > limit;
    const tone = level === 0 && hasLimit ? (isOver ? 'neg' : percent >= 80 ? 'warn' : 'pos') : '';
    const meterCls = isOver ? 'over' : percent >= 80 ? 'warn' : '';
    const chev = `<span class="bh-chev" aria-hidden="true">${isOpen ? '▴' : '▾'}</span>`;
    const inner = hasLimit
      ? `<span class="bh-top">
          <span class="bh-title"><b>${c.esc(name)}</b>${chev}</span>
          <span class="bh-amt nowrap">${c.rs(limit)}</span>
        </span>
        <span class="meter-wrap">
          <span class="meter ${meterCls}"><i style="width:${Math.min(100, Math.max(0, percent))}%"></i><u style="left:${passed}%" title="Today"></u></span>
          <em class="meter-pct ${meterCls}">${percent}%</em>
        </span>
        <span class="figures">
          <span>Spent <strong class="nowrap">${c.rs(used)}</strong></span>
          <span class="nowrap ${isOver ? 'fig-over' : percent >= 80 ? 'fig-warn' : 'fig-left'}">${isOver ? 'Over limit · ' + c.rs(used - limit) : percent >= 80 ? 'Near limit · ' + c.rs(limit - used) + ' left' : c.rs(limit - used) + ' left'}</span>
        </span>`
      : `<span class="bh-top">
          <span class="bh-title"><b>${c.esc(name)}</b>${chev}</span>
          <span class="bh-amt nowrap">${c.rs(used)}</span>
        </span>
        <span class="figures">
          <span>No limit set</span>
          <span class="nowrap">${level === 0 ? 'Use “Set total” below' : 'Spent this period'}</span>
        </span>`;
    return `<div class="budget level${level}" ${tone ? `data-tone="${tone}"` : ''}><button type="button" class="head" data-open="${key}" aria-expanded="${isOpen}">${inner}</button>${isOpen ? body : ''}</div>`;
  };
  const list = (rows: any[]) => rows.map((t) => `<div class="row"><span><b class="nowrap">${c.rs(t.amount)}</b> · ${c.esc(t.category)}
    <small>${t.date.slice(0, 10)}${t.comment ? ' · ' + c.esc(t.comment) : ''}</small></span>
    <button class="icon-btn sm" data-entry="${t.id}" title="Edit entry" aria-label="Edit entry">${icons.pencil}</button></div>`).join('')
    || '<small class="budget-empty">No entries in this period.</small>';

  // Pencil to edit + three-dots menu for rename / + sub-category / remove
  const tools = (id: number | null, group: boolean) => `<div class="budget-tools">
    <button class="icon-btn sm" data-edit="${id}" title="Edit budget" aria-label="Edit budget">${icons.pencil}</button>
    <div class="pop-menu" hidden>
      ${id ? `<button class="icon-btn sm" data-name="${id}" title="Rename category" aria-label="Rename category">${icons.tag}</button>` : ''}
      ${group && id ? `<button class="icon-btn sm" data-add="${id}" title="Add sub-category" aria-label="Add sub-category">${icons.plus}</button>` : ''}
      <button class="icon-btn sm danger" data-remove="${id}" title="Remove budget" aria-label="Remove budget">${icons.trash}</button>
    </div>
    <button class="icon-btn sm" data-menu="1" title="More options" aria-label="More options" aria-expanded="false">${icons.dots}</button>
  </div>`;

  const investHtml = investEntries.length ? (() => {
    const byAcc = new Map<number, { name: string; total: number; rows: any[] }>();
    for (const t of investEntries) {
      const acc = accById.get(t.to_acc);
      const id = acc?.id ?? 0;
      const name = acc?.name ?? 'Investment';
      const cur = byAcc.get(id) ?? { name, total: 0, rows: [] as any[] };
      cur.total += t.amount;
      cur.rows.push(t);
      byAcc.set(id, cur);
    }
    const items = [...byAcc.values()].sort((a, b) => b.total - a.total);
    const invOpen = open.has('invest-transfers');
    const subRows = items.map((it) => `<div class="sub-cat-row">
      <div class="row"><span><b>${c.esc(it.name)}</b> <small>Transferred <span class="nowrap">${c.rs(it.total)}</span> · ${it.rows.length} ${it.rows.length === 1 ? 'transfer' : 'transfers'}</small></span></div>
      ${list(it.rows)}
    </div>`).join('');
    return `<div class="budget level1 budget-vault" data-tone="vault">
      <button type="button" class="head" data-open="invest-transfers" aria-expanded="${invOpen}">
        <span class="bh-top">
          <span class="bh-title"><b>Savings &amp; Investments</b><span class="bh-chev" aria-hidden="true">${invOpen ? '▴' : '▾'}</span></span>
          <span class="bh-amt tone-amt nowrap">${c.rs(investTotal)}</span>
        </span>
        <span class="figures">
          <span class="bh-meta"><span class="bh-badge">Budgeted</span><span>Counts as expense</span></span>
          <span class="nowrap">${investEntries.length} ${investEntries.length === 1 ? 'transfer' : 'transfers'}</span>
        </span>
      </button>
      ${invOpen ? subRows : ''}
    </div>`;
  })() : '';
  const body = groups.map((x) => {
    const unbudKids = x.kids.filter((k) => !x.funded.some((f) => f.id === k.id) && !k.hidden);
    const unbudKidsHtml = unbudKids.map((k) => {
      const kRows = entries.filter((t) => t.category_id === k.id);
      const kSpent = total(kRows);
      return `<div class="sub-cat-row">
        <div class="row">
          <span><b>${c.esc(k.name)}</b> <small>Spent ${c.rs(kSpent)} · No budget</small></span>
          <div class="actions">
            <button class="icon-btn sm" data-edit="${k.id}" title="Set budget" aria-label="Set budget">${icons.pencil}</button>
          </div>
        </div>
        ${kRows.length ? list(kRows) : ''}
      </div>`;
    }).join('');
    const directRows = x.rows.filter((t) => t.category_id === x.g.id);
    return line('c' + x.g.id, x.g.name, x.used, x.limit, tools(x.g.id, true)
      + (x.funded.length ? x.funded.map((k) => {
        const rows = entries.filter((t) => t.category_id === k.id);
        return line('c' + k.id, k.name, own(k.id).used, own(k.id).limit, tools(k.id, false) + list(rows), 2);
      }).join('') : '')
      + unbudKidsHtml
      + (x.funded.length || unbudKids.length ? (directRows.length ? list(directRows) : '') : list(x.rows)), 1);
  }).join('') + investHtml;
  const limit = overall?.limit ?? assigned;
  const ended = budgets.filter((b) => b.ended);

  const upcomingTotals = upcoming.filter((b) => !b.category_id);
  const upcomingTotal = upcomingTotals[0]?.limit
    ?? upcoming.filter((b) => b.category_id).reduce((s, b) => s + b.limit, 0);
  const upcomingCard = upcoming.length ? `<div class="card" data-tone="info">
    <div class="row">
      <span><h2>Upcoming budgets</h2><small>Total planned: <b class="tone-amt">${c.rs(upcomingTotal)}</b></small></span>
      ${upcomingTotals.length > 1 ? `<button class="danger" data-dedupe="1">Remove duplicates (${upcomingTotals.length - 1})</button>` : ''}
    </div>
    ${upcoming.map((b) => `<div class="upcoming-item">
      <div class="upcoming-info">
        <b>${c.esc(b.name ?? 'Total budget')} · ${c.rs(b.limit)}</b>
        <small>${shortDate(b.from)}${b.end ? ' – ' + shortDate(b.end) : ' onwards'}</small>
      </div>
      <div class="actions">
        <button class="icon-btn sm" data-edit-id="${b.id}" title="Edit budget" aria-label="Edit budget">${icons.pencil}</button>
        <button class="icon-btn sm danger" data-remove-id="${b.id}" title="Remove budget" aria-label="Remove budget">${icons.trash}</button>
      </div>
    </div>`).join('')}
  </div>` : '';

  // Group budget suggestions by Main Category (main category expands to sub-category suggestions)
  const totalSug = suggestions.find((s) => s.catId === null);
  type SugGroup = {
    key: string;
    mainId: number;
    name: string;
    avg: number;
    suggested: number;
    count: number;
    mainSug?: Suggestion;
    children: Suggestion[];
  };
  const sugGroupMap = new Map<number, SugGroup>();
  for (const s of suggestions) {
    if (s.catId === null) continue;
    const cat = cats.find((k) => k.id === s.catId);
    if (!cat) continue;
    const parentCat = cat.parent ? cats.find((p) => p.id === cat.parent) : cat;
    const mainId = parentCat?.id ?? cat.id;
    const mainName = parentCat?.name ?? cat.name;
    let grp = sugGroupMap.get(mainId);
    if (!grp) {
      grp = { key: `sg-${mainId}`, mainId, name: mainName, avg: 0, suggested: 0, count: 0, children: [] };
      sugGroupMap.set(mainId, grp);
    }
    grp.avg += s.avg;
    grp.count += s.count;
    if (cat.parent) {
      grp.children.push({ ...s, name: cat.name });
    } else {
      grp.mainSug = s;
    }
  }
  const sugGroups = [...sugGroupMap.values()].map((g) => {
    const childSum = g.children.reduce((s, ch) => s + ch.suggested, 0);
    g.suggested = g.mainSug ? g.mainSug.suggested : roundBudget(g.avg);
    if (g.children.length && !g.mainSug) g.suggested = childSum || roundBudget(g.avg);
    // If parent has no direct suggestion row yet, synthesize an apply key for the combined parent budget
    if (!g.mainSug) {
      const synthetic: Suggestion = {
        key: `grp-${g.mainId}`,
        catId: g.mainId,
        name: g.name,
        avg: g.avg,
        suggested: g.suggested,
        months: monthCount,
        count: g.count,
        existing: own(g.mainId),
      };
      suggestions.push(synthetic);
      g.mainSug = synthetic;
    }
    g.children.sort((a, b) => b.avg - a.avg);
    return g;
  }).sort((a, b) => b.avg - a.avg);

  const renderSugItem = (s: Suggestion, isChild = false) => `<div class="${isChild ? 'sug-child-row' : 'sug-row'}">
    <div class="sug-info">
      <b>${c.esc(s.name)}</b>
      <small>Avg ${c.rs(s.avg)}/mo · ${s.count} ${s.count === 1 ? 'entry' : 'entries'}${s.existing ? ` · Currently ${c.rs(s.existing.amount)}` : ''}</small>
    </div>
    <div class="actions">
      <button class="${isChild ? '' : 'primary'}" data-apply-sug="${s.key}">${s.existing ? 'Update' : 'Apply'} ${c.rs(s.suggested)}</button>
      <button class="icon-btn sm" data-edit-sug="${s.key}" title="Customize budget" aria-label="Customize budget">${icons.pencil}</button>
    </div>
  </div>`;

  const suggestionsCard = (totalSug || sugGroups.length || avgTransfers > 0) ? `<div class="card" data-tone="info">
    <div class="row"><span><h2>Suggested budgets</h2><small>${activeMonths.length >= 2 ? `Based on your ${activeMonths.length}-month spending average` : 'Based on your recorded spending'}</small></span></div>
    ${totalSug ? renderSugItem(totalSug) : ''}
    ${sugGroups.slice(0, 8).map((g) => {
      const hasKids = g.children.length > 0;
      const isExp = openSug.has(g.key);
      if (!hasKids) return renderSugItem(g.mainSug!);
      return `<div class="sug-group">
        <div class="sug-parent-row">
          <button type="button" class="sug-toggle" data-open-sug="${g.key}" aria-expanded="${isExp}">
            <b>${c.esc(g.name)} <em class="stats-sub-count">${g.children.length}</em> <em class="stats-chev">${isExp ? '▾' : '▸'}</em></b>
            <small>Avg ${c.rs(g.avg)}/mo · ${g.count} ${g.count === 1 ? 'entry' : 'entries'}</small>
          </button>
          <div class="actions">
            <button class="primary" data-apply-sug="${g.mainSug!.key}">${g.mainSug!.existing ? 'Update' : 'Apply'} ${c.rs(g.suggested)}</button>
            <button class="icon-btn sm" data-edit-sug="${g.mainSug!.key}" title="Customize budget" aria-label="Customize budget">${icons.pencil}</button>
          </div>
        </div>
        ${isExp ? `<div class="sug-children">${g.children.map((ch) => renderSugItem(ch, true)).join('')}</div>` : ''}
      </div>`;
    }).join('')}
    ${avgInvest > 0 ? `<small class="sug-foot">Includes avg ${c.rs(avgInvest)}/mo transferred to Emergency Fund / investments.</small>` : ''}
    ${avgTransfers > 0 ? `<small class="sug-foot">Other transfers: avg ${c.rs(avgTransfers)}/mo (not counted as spending).</small>` : ''}
  </div>` : '';

  // Group unbudgeted categories by Main Category (expandable)
  const unbudgeted = cats.filter((k) => !k.hidden && !own(k.id) && !upcoming.some((u) => u.category_id === k.id));
  const unbudMains = cats.filter((k) => !k.hidden && !k.parent && (
    unbudgeted.some((u) => u.id === k.id) || unbudgeted.some((u) => u.parent === k.id)
  ));
  const missingSugCats = SUGGESTED_CATEGORIES.filter((s) => s.kind === 'expense' && !cats.some((k) => k.name.toLowerCase() === s.name.toLowerCase())).slice(0, 6);
  const renderCatActions = (k: any, isMain: boolean) => `<div class="actions">
    <button class="icon-btn sm" data-edit="${k.id}" title="Set budget" aria-label="Set budget">${icons.pencil}</button>
    <div class="pop-menu" hidden>
      <button class="icon-btn sm" data-name="${k.id}" title="Rename" aria-label="Rename">${icons.tag}</button>
      ${isMain ? `<button class="icon-btn sm" data-add="${k.id}" title="Add sub-category" aria-label="Add sub-category">${icons.plus}</button>` : ''}
      <button class="icon-btn sm danger" data-delcat="${k.id}" title="Delete category" aria-label="Delete category">${icons.trash}</button>
    </div>
    <button class="icon-btn sm" data-menu="1" title="More options" aria-label="More options" aria-expanded="false">${icons.dots}</button>
  </div>`;
  const unbudgetedCard = (unbudMains.length || missingSugCats.length) ? `<details class="card"><summary><span>Categories without budget (${unbudgeted.length})</span></summary>
    ${missingSugCats.length ? `<div class="sug-cat-block"><small>Quick-add suggested categories</small><div class="chips">${missingSugCats.map((s) =>
      `<button type="button" class="sug-cat-pill" data-add-sugcat="${c.esc(s.name)}" data-parent="${c.esc(s.parent ?? '')}">${icons.plus} ${c.esc(s.parent ? `${s.parent} › ${s.name}` : s.name)}</button>`).join('')}</div></div>` : ''}
    ${unbudMains.map((m) => {
      const kids = unbudgeted.filter((k) => k.parent === m.id);
      const uKey = `u-${m.id}`;
      const isExp = openUnbud.has(uKey);
      if (!kids.length) {
        return `<div class="row"><span><b>${c.esc(m.name)}</b></span>${renderCatActions(m, true)}</div>`;
      }
      return `<div class="unbud-group">
        <div class="row">
          <button type="button" class="sug-toggle" data-open-unbud="${uKey}" aria-expanded="${isExp}">
            <b>${c.esc(m.name)} <em class="stats-sub-count">${kids.length}</em> <em class="stats-chev">${isExp ? '▾' : '▸'}</em></b>
          </button>
          ${renderCatActions(m, true)}
        </div>
        ${isExp ? `<div class="unbud-children">${kids.map((k) => `<div class="row"><span>${c.esc(k.name)}</span>${renderCatActions(k, false)}</div>`).join('')}</div>` : ''}
      </div>`;
    }).join('')}</details>` : '';

  const hasTotal = !!overall || upcomingTotals.length > 0;
  const shownTotalUsed = overall ? overall.used : (total(groups.flatMap((x) => x.rows)) + investTotal);
  box.innerHTML = `<small class="budget-period">Current period · ${shortDate(from)} – ${shortDate(to)}</small>
    ${line('total', 'Total budget', shownTotalUsed, limit, body, 0)}
    ${overall ? `<small class="budget-summary-line">Assigned: <span class="nowrap">${c.rs(assigned)}</span> · ${limit >= assigned ? 'Unassigned' : 'Over total by'}: <span class="nowrap">${c.rs(Math.abs(limit - assigned))}</span>${investTotal > 0 ? ` · Includes <span class="nowrap">${c.rs(investTotal)}</span> saved/invested` : ''}</small>` : ''}
    ${upcomingCard}
    <div class="actions">
      <button class="primary" data-add="0">${icons.plus} Category</button>
      <button data-edit="null">${icons.pencil} ${hasTotal ? 'Edit total' : 'Set total'}</button>
    </div>
    ${suggestionsCard}
    ${unbudgetedCard}
    ${ended.map((b) => `<div class="row"><small>${c.esc(b.name ?? 'Total')} ended ${b.to}</small>
      <button data-again="${b.id}">${icons.undo} Start again</button></div>`).join('')}`;

  const on = (name: string, fn: (value: string, btn: HTMLButtonElement) => unknown) =>
    box.querySelectorAll<HTMLButtonElement>(`[data-${name}]`).forEach((b) => (b.onclick = () => void fn(b.dataset[toCamel(name)]!, b)));
  const id = (v: string) => (v === 'null' ? null : Number(v));

  on('menu', (_v, b) => {
    const menu = b.parentElement!.querySelector<HTMLElement>('.pop-menu');
    if (!menu) return;
    menu.hidden = !menu.hidden;
    b.setAttribute('aria-expanded', String(!menu.hidden));
  });
  on('add-sugcat', async (name, b) => {
    const pName = b.dataset.parent ?? '';
    const parent = pName ? cats.find((k) => k.name.toLowerCase() === pName.toLowerCase())?.id ?? null : null;
    await run('INSERT OR IGNORE INTO categories(name,kind,parent) VALUES(?,?,?)', [name, 'expense', parent]);
    await c.refresh();
  });

  const openBudgetModal = (cat: number | null, existing?: any, presetAmount?: number) => {
    const fallbackUpcoming = cat === null ? upcomingTotals[0] : upcoming.find((u) => u.category_id === cat);
    const b = existing ?? own(cat) ?? fallbackUpcoming;
    if (!b && cat && cats.some((k) => k.parent === cat && own(k.id))) return uiSay('This total is the sum of its sub-categories. Edit those.');
    const initialAmount = presetAmount !== undefined ? presetAmount / 100 : (b ? b.amount / 100 : '');
    const view = sheet(`<h2>${b ? 'Edit' : 'Set'} budget</h2>
      <label>Amount<input name="amount" inputmode="decimal" value="${initialAmount}"></label>
      <label>Start date<input name="start" type="date" value="${b?.start ?? from}"></label>
      <label>End date (optional)<input name="end" type="date" value="${b?.end ?? ''}"></label>
      <label>Carry unused money forward<select name="roll"><option value="0">No</option><option value="1" ${b?.rollover ? 'selected' : ''}>Yes</option></select></label>
      ${b ? `<div class="actions"><button class="drop danger">${icons.trash} Delete budget</button></div>` : ''}`);
    const get = (n: string) => view.querySelector<HTMLInputElement>(`[name=${n}]`)!.value;
    view.querySelector<HTMLButtonElement>('.ok')!.onclick = async () => {
      const [amount, start, end] = [paisa(get('amount')), get('start'), get('end') || null];
      if (!(amount > 0) || !start || (end && end < start)) return uiSay('Check the amount and dates.');
      const ops: { statement: string; values: unknown[] }[] = [];
      if (b) {
        ops.push({ statement: 'UPDATE budgets SET amount=?, start=?, end=?, rollover=? WHERE id=?', values: [amount, start, end, Number(get('roll')), b.id] });
        if (cat === null) {
          ops.push({ statement: 'DELETE FROM budgets WHERE category_id IS NULL AND id!=? AND start=?', values: [b.id, start] });
        }
      } else {
        // Prevent accidental duplicate rows for the same slot and start date
        if (cat === null) ops.push({ statement: 'DELETE FROM budgets WHERE category_id IS NULL AND start=?', values: [start] });
        else ops.push({ statement: 'DELETE FROM budgets WHERE category_id=? AND start=?', values: [cat, start] });
        ops.push({ statement: 'INSERT INTO budgets(amount,start,end,rollover,category_id) VALUES(?,?,?,?,?)', values: [amount, start, end, Number(get('roll')), cat] });
      }
      await batch(ops);
      view.remove();
      await c.refresh();
    };
    view.querySelector<HTMLButtonElement>('.drop')?.addEventListener('click', async () => {
      if (!(await uiConfirm('Delete this budget?'))) return;
      await run('DELETE FROM budgets WHERE id=?', [b.id]);
      view.remove();
      await c.refresh();
    });
  };

  on('apply-sug', async (key) => {
    const s = suggestions.find((x) => x.key === key);
    if (!s) return;
    if (s.existing) {
      await run('UPDATE budgets SET amount=? WHERE id=?', [s.suggested, s.existing.id]);
    } else {
      const ops: { statement: string; values: unknown[] }[] = [];
      if (s.catId === null) ops.push({ statement: 'DELETE FROM budgets WHERE category_id IS NULL AND start=?', values: [from] });
      else ops.push({ statement: 'DELETE FROM budgets WHERE category_id=? AND start=?', values: [s.catId, from] });
      ops.push({ statement: 'INSERT INTO budgets(category_id,amount,start,rollover) VALUES(?,?,?,0)', values: [s.catId, s.suggested, from] });
      await batch(ops);
    }
    await c.refresh();
  });
  on('edit-sug', (key) => {
    const s = suggestions.find((x) => x.key === key);
    if (!s) return;
    openBudgetModal(s.catId, s.existing, s.suggested);
  });
  on('dedupe', async () => {
    if (upcomingTotals.length <= 1) return;
    const keepId = upcomingTotals[0].id;
    await run('DELETE FROM budgets WHERE category_id IS NULL AND start>? AND id!=?', [today, keepId]);
    await c.refresh();
  });

  on('open', async (key) => { open.has(key) ? open.delete(key) : open.add(key); await budgetTree(box, c, budgets); });
  on('open-sug', async (key) => { openSug.has(key) ? openSug.delete(key) : openSug.add(key); await budgetTree(box, c, budgets); });
  on('open-unbud', async (key) => { openUnbud.has(key) ? openUnbud.delete(key) : openUnbud.add(key); await budgetTree(box, c, budgets); });
  on('add', (value) => {
    const parent = Number(value) || null;
    const view = document.createElement('div');
    view.className = 'overlay';
    view.innerHTML = `<h2>${parent ? 'New sub-category' : 'New category'}</h2>
      <label>Name<input name="name" placeholder="${parent ? 'e.g. Coffee' : 'e.g. Groceries'}"></label>
      <label>Monthly budget amount (optional)<input name="amount" inputmode="decimal" placeholder="Leave empty or tap Skip"></label>
      <div class="actions">
        <button class="primary ok">Save</button>
        <button class="skip">Skip amount</button>
        <button class="no">Cancel</button>
      </div>`;
    document.body.append(view);
    const closeView = attachOverlayDismiss(view, () => view.remove());
    const get = (n: string) => view.querySelector<HTMLInputElement>(`[name=${n}]`)!.value.trim();
    view.querySelector<HTMLButtonElement>('.no')!.onclick = closeView;

    const saveCat = async (withAmount: boolean) => {
      const name = get('name');
      if (!name) return uiSay('Enter a category name.');
      const rawAmount = get('amount');
      const amount = withAmount && rawAmount ? paisa(rawAmount) : 0;
      if (withAmount && rawAmount && !(amount > 0)) return uiSay('Enter a valid amount above zero, or tap Skip amount.');

      await run('INSERT OR IGNORE INTO categories(name) VALUES(?)', [name]);
      const [cat] = await all('SELECT id FROM categories WHERE lower(name)=lower(?)', [name]);
      if (cat.id === parent || (parent && cats.some((k) => k.parent === cat.id))) return uiSay('That category is already a group.');
      if (amount > 0 && own(cat.id)) return uiSay('It already has a budget. Edit that one.');
      if (amount > 0 && parent && own(parent) && !(await uiConfirm('The group total will become the sum of its sub-categories. Continue?'))) return;

      const ops: { statement: string; values: unknown[] }[] = [
        { statement: 'UPDATE categories SET parent=?, hidden=0 WHERE id=?', values: [parent, cat.id] },
      ];
      if (amount > 0) {
        if (parent) ops.push({ statement: 'DELETE FROM budgets WHERE category_id=?', values: [parent] });
        ops.push({ statement: 'DELETE FROM budgets WHERE category_id=? AND start=?', values: [cat.id, from] });
        ops.push({ statement: 'INSERT INTO budgets(category_id,amount,start,rollover) VALUES(?,?,?,0)', values: [cat.id, amount, from] });
      }
      await batch(ops);
      open.add('c' + (parent ?? cat.id));
      closeView();
      await c.refresh();
    };

    view.querySelector<HTMLButtonElement>('.ok')!.onclick = () => void saveCat(true);
    view.querySelector<HTMLButtonElement>('.skip')!.onclick = () => void saveCat(false);
  });
  on('edit', (value) => openBudgetModal(id(value)));
  on('edit-id', (value) => {
    const b = budgets.find((x) => x.id === Number(value));
    if (b) openBudgetModal(b.category_id ?? null, b);
  });
  on('name', async (v) => {
    const old = cats.find((x) => x.id === Number(v));
    const name = (await uiPrompt('New name', old.name))?.trim();
    if (!name) return;
    if (cats.some((x) => x.id !== old.id && x.name.toLowerCase() === name.toLowerCase())) return uiSay('That name is already used.');
    await run('UPDATE categories SET name=? WHERE id=?', [name, old.id]);
    await c.refresh();
  });
  on('remove', async (v) => {
    if (!(await uiConfirm('Remove this budget? Categories and entries stay.'))) return;
    const ids = [id(v), ...(id(v) ? cats.filter((k) => k.parent === id(v)).map((k) => k.id) : [])];
    await batch(ids.map((x) => ({ statement: 'DELETE FROM budgets WHERE category_id IS ?', values: [x] })));
    await c.refresh();
  });
  on('remove-id', async (v) => {
    if (!(await uiConfirm('Remove this upcoming budget?'))) return;
    await run('DELETE FROM budgets WHERE id=?', [Number(v)]);
    await c.refresh();
  });
  on('delcat', async (v) => {
    const cid = Number(v);
    if (!(await uiConfirm('Delete this category? Existing entries will stay uncategorized.'))) return;
    await batch([
      { statement: 'UPDATE transactions SET category_id=NULL WHERE category_id=?', values: [cid] },
      { statement: 'UPDATE categories SET parent=NULL WHERE parent=?', values: [cid] },
      { statement: 'DELETE FROM budgets WHERE category_id=?', values: [cid] },
      { statement: 'DELETE FROM categories WHERE id=?', values: [cid] },
    ]);
    await c.refresh();
  });
  on('again', async (v) => {
    const b = budgets.find((x) => x.id === Number(v));
    await run('UPDATE budgets SET start=?, end=NULL WHERE id=?', [nextSalary(b.to, day), b.id]);
    await c.refresh();
  });
  on('entry', (v) => {
    const t = [...entries, ...investEntries].find((x) => x.id === Number(v));
    if (!t) return;
    const isTxTransfer = t.type === 'transfer';
    const view = sheet(`<h2>Edit ${isTxTransfer ? 'transfer' : 'entry'}</h2><label>Amount<input name="amount" inputmode="decimal" value="${t.amount / 100}"></label>
      ${isTxTransfer ? '' : `<label>Category<select name="cat">${cats.map((x) => `<option value="${x.id}" ${x.id === t.category_id ? 'selected' : ''}>${c.esc(x.name)}</option>`).join('')}</select></label>`}
      <label>Note<input name="note" value="${c.esc(t.comment)}"></label><label>Date<input name="date" type="datetime-local" value="${t.date}"></label>
      <div class="actions"><button class="drop danger">${icons.trash} Delete ${isTxTransfer ? 'transfer' : 'entry'}</button></div>`);
    const get = (n: string) => view.querySelector<HTMLInputElement>(`[name=${n}]`)!.value;
    const done = async (sql: string, values: unknown[]) => { await run(sql, values); view.remove(); await c.refresh(); };
    view.querySelector<HTMLButtonElement>('.ok')!.onclick = () => {
      if (!(paisa(get('amount')) > 0) || !get('date')) return void uiSay('Check the amount and date.');
      if (isTxTransfer) {
        done('UPDATE transactions SET amount=?, comment=?, date=? WHERE id=?',
          [paisa(get('amount')), get('note'), get('date'), t.id]);
      } else {
        done('UPDATE transactions SET amount=?, category_id=?, comment=?, date=? WHERE id=?',
          [paisa(get('amount')), get('cat'), get('note'), get('date'), t.id]);
      }
    };
    view.querySelector<HTMLButtonElement>('.drop')!.onclick = async () => {
      if (await uiConfirm('Delete this entry?')) {
        await revertInstallmentIfLinked(t.id);
        await done('UPDATE transactions SET deleted=1 WHERE id=?', [t.id]);
      }
    };
  });
}
