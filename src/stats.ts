import { all, run } from './db';
import { status } from './budget';
import { people } from './udhaar';
import { getChartColors } from './palette';

type Ctx = { esc: (s: unknown) => string; rs: (p: number) => string; now: () => string; refresh: () => Promise<void> };
type Mode = 'monthly' | 'weekly' | 'yearly' | 'overall';
type StatTab = 'income' | 'expense';

const PIE_COLORS = [
  '#ff6b63', // coral red
  '#ff9f50', // warm orange
  '#ffc845', // amber yellow
  '#f4e225', // vivid yellow
  '#b4ea54', // lime green
  '#6ed96e', // fresh green
  '#3ec8a8', // teal
  '#4aa3ff', // sky blue
  '#8c7aff', // indigo
  '#f06aa8', // rose pink
];

let periodAnchor = '';
let mode: Mode = 'monthly';
let activeTab: StatTab = 'expense';
const expandedMain = new Set<string>();
const expandedSub = new Set<string>();

const pad = (n: number) => String(n).padStart(2, '0');
const fmtDec = (paisa: number) =>
  `Rs ${(paisa / 100).toLocaleString('en-PK', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const shiftMonth = (m: string, n: number) => {
  const d = new Date(Number(m.slice(0, 4)), Number(m.slice(5, 7)) - 1 + n, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
};
const shiftDays = (isoDate: string, n: number) => {
  const d = new Date(isoDate + 'T12:00');
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
const weekRange = (isoDate: string): [string, string] => {
  const d = new Date(isoDate + 'T12:00');
  const day = (d.getDay() + 6) % 7; // Monday = 0
  const start = shiftDays(isoDate, -day);
  return [start, shiftDays(start, 6)];
};
const shortDay = (iso: string) =>
  new Date(iso + 'T12:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
const monthLabel = (ym: string) =>
  new Date(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)) - 1, 1)
    .toLocaleDateString('en-US', { month: 'short', year: 'numeric' });

const sum = (rows: any[]) => rows.reduce((s, r) => s + (r.type === 'refund' ? -r.amount : r.amount), 0);
const isSpend = (r: any) => ['expense', 'fee', 'refund'].includes(r.type);

type SliceGroup = {
  key: string;
  mainId: number | null;
  name: string;
  total: number;
  color: string;
  subs: { key: string; name: string; total: number; rows: any[] }[];
  rows: any[];
};

function renderPieSvg(groups: SliceGroup[], total: number, esc: (s: unknown) => string): string {
  if (!total || !groups.length) return '';
  const cx = 210;
  const cy = 132;
  const r = 74;
  const toXY = (angleRad: number, radius: number) => [
    cx + Math.cos(angleRad) * radius,
    cy + Math.sin(angleRad) * radius,
  ];

  // Build slice paths and raw label positions
  type LabelItem = {
    key: string;
    name: string;
    pct: number;
    color: string;
    side: 'left' | 'right';
    startX: number;
    startY: number;
    elbowX: number;
    elbowY: number;
    y: number;
  };

  let angle = -Math.PI / 2;
  const paths: string[] = [];
  const labels: LabelItem[] = [];

  for (const g of groups) {
    const share = g.total / total;
    const sweep = share * Math.PI * 2;
    const mid = angle + sweep / 2;
    const [sx, sy] = toXY(angle, r);
    const [ex, ey] = toXY(angle + sweep, r);
    const isSel = expandedMain.has(g.key);

    if (groups.length === 1 || share >= 0.9999) {
      paths.push(`<circle cx="${cx}" cy="${cy}" r="${r}" fill="${g.color}" stroke="var(--card-solid, #1e2024)" stroke-width="1.5" class="pie-slice ${isSel ? 'selected' : ''}" data-pie-key="${esc(g.key)}"/>`);
    } else {
      const large = sweep > Math.PI ? 1 : 0;
      const push = isSel ? 5 : 0;
      const ox = Math.cos(mid) * push;
      const oy = Math.sin(mid) * push;
      paths.push(`<path d="M ${(cx + ox).toFixed(1)} ${(cy + oy).toFixed(1)} L ${(sx + ox).toFixed(1)} ${(sy + oy).toFixed(1)} A ${r} ${r} 0 ${large} 1 ${(ex + ox).toFixed(1)} ${(ey + oy).toFixed(1)} Z"
        fill="${g.color}" stroke="var(--pie-stroke, rgba(20,22,26,0.75))" stroke-width="1.2" class="pie-slice ${isSel ? 'selected' : ''}" data-pie-key="${esc(g.key)}"/>`);
    }

    // Add leader lines only for slices >= 2.5% (max 8 labels to keep chart clean & uncluttered)
    if (share >= 0.025 && labels.length < 8) {
      const [lx0, ly0] = toXY(mid, r + 1);
      const [lx1, ly1] = toXY(mid, r + 16);
      const side: 'left' | 'right' = Math.cos(mid) >= 0 ? 'right' : 'left';
      labels.push({
        key: g.key,
        name: g.name,
        pct: share * 100,
        color: g.color,
        side,
        startX: lx0,
        startY: ly0,
        elbowX: lx1,
        elbowY: ly1,
        y: ly1,
      });
    }
    angle += sweep;
  }

  // Spread overlapping labels vertically on each side
  const minGap = 28;
  for (const side of ['left', 'right'] as const) {
    const sideLabels = labels.filter((l) => l.side === side).sort((a, b) => a.y - b.y);
    for (let i = 1; i < sideLabels.length; i++) {
      if (sideLabels[i].y - sideLabels[i - 1].y < minGap) {
        sideLabels[i].y = sideLabels[i - 1].y + minGap;
      }
    }
    const maxY = 242;
    const minY = 24;
    if (sideLabels.length && sideLabels.at(-1)!.y > maxY) {
      const shift = sideLabels.at(-1)!.y - maxY;
      sideLabels.forEach((l) => (l.y -= shift));
    }
    if (sideLabels.length && sideLabels[0].y < minY) {
      const shift = minY - sideLabels[0].y;
      sideLabels.forEach((l) => (l.y += shift));
    }
  }

  const labelSvg = labels.map((l) => {
    const isRight = l.side === 'right';
    const horizX = isRight ? cx + r + 26 : cx - r - 26;
    const textX = isRight ? horizX + 6 : horizX - 6;
    const anchor = isRight ? 'start' : 'end';
    const shortName = l.name.length > 15 ? l.name.slice(0, 14).trimEnd() + '…' : l.name;
    return `<g class="pie-label" data-pie-key="${esc(l.key)}">
      <path d="M ${l.startX.toFixed(1)} ${l.startY.toFixed(1)} Q ${l.elbowX.toFixed(1)} ${l.elbowY.toFixed(1)} ${horizX.toFixed(1)} ${l.y.toFixed(1)}"
        fill="none" stroke="${l.color}" stroke-width="1.5" stroke-linecap="round"/>
      <text x="${textX.toFixed(1)}" y="${(l.y - 2).toFixed(1)}" text-anchor="${anchor}" class="pie-lbl-name">${esc(shortName)}</text>
      <text x="${textX.toFixed(1)}" y="${(l.y + 12).toFixed(1)}" text-anchor="${anchor}" class="pie-lbl-pct">${l.pct.toFixed(1)} %</text>
    </g>`;
  }).join('');

  return `<svg viewBox="0 0 420 264" class="stats-pie-svg" role="img" aria-label="Category breakdown pie chart">
    ${paths.join('')}
    ${labelSvg}
  </svg>`;
}

export async function statsScreen(screen: HTMLElement, c: Ctx) {
  const THEME_COLORS = getChartColors();
  const today = c.now().slice(0, 10);
  if (!periodAnchor) periodAnchor = today;

  // Determine current period range & label
  let from = '';
  let to = '';
  let periodTitle = '';
  if (mode === 'monthly') {
    const ym = periodAnchor.slice(0, 7);
    from = `${ym}-01`;
    to = `${ym}-31`;
    periodTitle = monthLabel(ym);
  } else if (mode === 'weekly') {
    [from, to] = weekRange(periodAnchor);
    periodTitle = `${shortDay(from)} – ${shortDay(to)}`;
  } else if (mode === 'yearly') {
    const yr = periodAnchor.slice(0, 4);
    from = `${yr}-01-01`;
    to = `${yr}-12-31`;
    periodTitle = yr;
  } else {
    periodTitle = 'All time';
  }

  const [rows, allCats] = await Promise.all([
    all(`SELECT t.*, COALESCE(c.name, CASE t.type WHEN 'fee' THEN 'Fees' ELSE 'Other' END) category, c.parent cat_parent
      FROM transactions t LEFT JOIN categories c ON c.id=t.category_id WHERE t.deleted=0 ORDER BY t.date DESC`),
    all('SELECT id, name, parent, kind FROM categories ORDER BY name'),
  ]);
  const catById = new Map<number, any>(allCats.map((k) => [k.id, k]));

  const inRange = (r: any) => {
    if (mode === 'overall') return true;
    const d = r.date.slice(0, 10);
    return d >= from && d <= to;
  };
  const periodRows = rows.filter(inRange);
  const periodSpends = periodRows.filter(isSpend);
  const periodIncomes = periodRows.filter((r) => r.type === 'income');
  const spentTotal = sum(periodSpends);
  const incomeTotal = sum(periodIncomes);

  // Build hierarchical groups: Main Category -> Sub-categories
  const tabRows = activeTab === 'income' ? periodIncomes : periodSpends;
  const tabTotal = activeTab === 'income' ? incomeTotal : spentTotal;

  const groupMap = new Map<string, { mainId: number | null; name: string; total: number; rows: any[]; subMap: Map<string, { name: string; total: number; rows: any[] }> }>();

  for (const r of tabRows) {
    const val = r.type === 'refund' ? -r.amount : r.amount;
    const cat = r.category_id != null ? catById.get(r.category_id) : null;
    const parentCat = cat?.parent != null ? catById.get(cat.parent) : null;

    const mainId: number | null = parentCat ? parentCat.id : (cat ? cat.id : null);
    const mainName: string = parentCat ? parentCat.name : (cat ? cat.name : r.category);
    const mainKey = mainId != null ? `m-${mainId}` : `n-${mainName.toLowerCase()}`;

    let grp = groupMap.get(mainKey);
    if (!grp) {
      grp = { mainId, name: mainName, total: 0, rows: [], subMap: new Map() };
      groupMap.set(mainKey, grp);
    }
    grp.total += val;
    grp.rows.push(r);

    if (parentCat && cat) {
      const subKey = `s-${cat.id}`;
      let sub = grp.subMap.get(subKey);
      if (!sub) {
        sub = { name: cat.name, total: 0, rows: [] };
        grp.subMap.set(subKey, sub);
      }
      sub.total += val;
      sub.rows.push(r);
    }
  }

  const groups: SliceGroup[] = [...groupMap.entries()]
    .map(([key, g]) => {
      const subs = [...g.subMap.entries()]
        .map(([sKey, s]) => ({ key: sKey, name: s.name, total: s.total, rows: s.rows }))
        .filter((s) => s.total !== 0)
        .sort((a, b) => b.total - a.total);
      return { key, mainId: g.mainId, name: g.name, total: g.total, color: '', subs, rows: g.rows };
    })
    .filter((g) => g.total > 0)
    .sort((a, b) => b.total - a.total)
    .map((g, i) => ({ ...g, color: PIE_COLORS[i % PIE_COLORS.length] }));

  // Secondary analytics (preserved below)
  const month = periodAnchor.slice(0, 7);
  const inMonth = (m: string) => rows.filter((r) => r.date.startsWith(m));
  const cut = month === today.slice(0, 7) ? today.slice(8) : '31';
  const previous = inMonth(shiftMonth(month, -1)).filter((r) => isSpend(r) && r.date.slice(8, 10) <= cut);
  const enough = previous.length >= 5;
  const year = month.slice(0, 4);
  const months = Array.from({ length: 12 }, (_, i) => `${year}-${pad(i + 1)}`)
    .map((m) => ({ m, v: sum(inMonth(m).filter(isSpend)) }));
  const usedMonths = months.filter((x) => x.v > 0).sort((a, b) => b.v - a.v);
  const maxBar = Math.max(1, usedMonths[0]?.v ?? 0);

  const accounts = await all('SELECT * FROM accounts WHERE COALESCE(hidden,0)=0 ORDER BY id');
  const last6 = [-5, -4, -3, -2, -1, 0].map((n) => shiftMonth(today.slice(0, 7), n));
  const deltaByAcc = new Map<number, number[]>(accounts.map((a) => [a.id, [0, 0, 0, 0, 0, 0]]));
  const firstMonth = last6[0];
  for (const r of rows) {
    const mo = r.date.slice(0, 7);
    const bucket = mo <= firstMonth ? 0 : last6.indexOf(mo);
    if (bucket === -1) continue;
    if (r.to_acc != null) {
      const arr = deltaByAcc.get(r.to_acc);
      if (arr) arr[bucket] += r.amount;
    }
    if (r.from_acc != null) {
      const arr = deltaByAcc.get(r.from_acc);
      if (arr) arr[bucket] -= r.amount;
    }
  }
  const lines = accounts.map((a) => {
    const deltas = deltaByAcc.get(a.id)!;
    let running = a.opening;
    return deltas.map((d) => (running += d));
  });
  const high = Math.max(1, ...lines.flat());
  const low = Math.min(0, ...lines.flat());

  const budgets = (await status(today)).filter((b) => b.active);
  const overall = budgets.find((b) => !b.category_id);
  const safe = overall ? overall.safe : budgets.reduce((s, b) => s + b.safe, 0);
  const persons = await people();

  const tips: [string, string][] = [];
  if (month === today.slice(0, 7)) {
    for (const b of budgets) {
      if (b.used >= b.limit * 0.8) {
        tips.push(['pace-' + b.id, `${b.name ?? 'Overall'}: ${c.rs(b.used)} of ${c.rs(b.limit)} used. Keep under ${c.rs(b.safe)} a day until ${b.to}.`]);
      }
    }
    if (incomeTotal - spentTotal >= 100000 && mode === 'monthly') {
      tips.push(['spare', `Income ${c.rs(incomeTotal)} minus spending ${c.rs(spentTotal)} leaves ${c.rs(incomeTotal - spentTotal)}.`]);
    }
    if (budgets.length && budgets.every((b) => b.used < b.limit * 0.8)) {
      tips.push(['good', `Well done: all ${budgets.length} active budget(s) are under 80%.`]);
    }
  }
  const hiddenTips = new Set((await all("SELECT key FROM settings WHERE key LIKE 'tip:%'")).map((r) => r.key));
  const shownTips = tips.filter(([id]) => !hiddenTips.has(`tip:${month}:${id}`)).slice(0, 3);
  const todays = rows.filter((r) => isSpend(r) && r.date.startsWith(today));

  const txList = (items: any[]) => items.map((r) =>
    `<div class="stats-tx-row"><span><b>${c.esc(r.category)}</b><small>${r.date.slice(0, 10)}${r.comment ? ' · ' + c.esc(r.comment) : ''}</small></span><span class="tone-amt">${c.rs(r.amount)}</span></div>`).join('');

  const listHtml = groups.map((g) => {
    const pct = tabTotal > 0 ? Math.round((g.total / tabTotal) * 100) : 0;
    const isOpen = expandedMain.has(g.key);
    const hasSubs = g.subs.length > 0;
    const subTotal = g.subs.reduce((s, x) => s + x.total, 0);
    const directRows = hasSubs ? g.rows.filter((r) => r.category_id === g.mainId || r.category_id == null) : g.rows;
    const directTotal = sum(directRows);

    const childrenHtml = isOpen ? `<div class="stats-sub-list">
      ${hasSubs ? g.subs.map((s) => {
        const sPct = g.total > 0 ? Math.round((s.total / g.total) * 100) : 0;
        const sOpen = expandedSub.has(s.key);
        return `<div class="stats-sub-wrap">
          <button type="button" class="stats-sub-row" data-sub-key="${c.esc(s.key)}" aria-expanded="${sOpen}">
            <span class="stats-sub-badge">${sPct}%</span>
            <span class="stats-sub-name">${c.esc(s.name)} <em class="stats-chev">${sOpen ? '▾' : '▸'}</em></span>
            <b class="stats-cat-amt">${fmtDec(s.total)}</b>
          </button>
          ${sOpen ? `<div class="stats-tx-list">${txList(s.rows)}</div>` : ''}
        </div>`;
      }).join('') : ''}
      ${hasSubs && directTotal > 0 && subTotal > 0 ? `<div class="stats-sub-wrap">
        <button type="button" class="stats-sub-row" data-sub-key="${c.esc(g.key + ':direct')}" aria-expanded="${expandedSub.has(g.key + ':direct')}">
          <span class="stats-sub-badge">${Math.round((directTotal / g.total) * 100)}%</span>
          <span class="stats-sub-name">Direct (${c.esc(g.name)}) <em class="stats-chev">${expandedSub.has(g.key + ':direct') ? '▾' : '▸'}</em></span>
          <b class="stats-cat-amt">${fmtDec(directTotal)}</b>
        </button>
        ${expandedSub.has(g.key + ':direct') ? `<div class="stats-tx-list">${txList(directRows)}</div>` : ''}
      </div>` : ''}
      ${!hasSubs ? `<div class="stats-tx-list">${txList(g.rows)}</div>` : ''}
    </div>` : '';

    return `<div class="stats-cat-group ${isOpen ? 'open' : ''}">
      <button type="button" class="stats-cat-row" data-main-key="${c.esc(g.key)}" aria-expanded="${isOpen}">
        <span class="stats-pct-badge" style="background:${g.color}">${pct}%</span>
        <span class="stats-cat-name">${c.esc(g.name)}${hasSubs ? ` <em class="stats-sub-count">${g.subs.length}</em>` : ''}<em class="stats-chev">${isOpen ? '▾' : '▸'}</em></span>
        <b class="stats-cat-amt">${fmtDec(g.total)}</b>
      </button>
      ${childrenHtml}
    </div>`;
  }).join('');

  screen.innerHTML = `
    <div class="stats-shell">
      <div class="stats-period-bar">
        <div class="stats-period-nav">
          ${mode === 'overall' ? '' : '<button type="button" class="stats-nav-btn" data-step="-1" aria-label="Previous period">‹</button>'}
          <span class="stats-period-title">${c.esc(periodTitle)}</span>
          ${mode === 'overall' ? '' : '<button type="button" class="stats-nav-btn" data-step="1" aria-label="Next period">›</button>'}
        </div>
        <select id="statsMode" class="stats-mode-select" aria-label="Time range">
          <option value="monthly" ${mode === 'monthly' ? 'selected' : ''}>Monthly</option>
          <option value="weekly" ${mode === 'weekly' ? 'selected' : ''}>Weekly</option>
          <option value="yearly" ${mode === 'yearly' ? 'selected' : ''}>Yearly</option>
          <option value="overall" ${mode === 'overall' ? 'selected' : ''}>Overall</option>
        </select>
      </div>

      <div class="stats-tabs" role="tablist" aria-label="Income or Expenses">
        <button type="button" role="tab" aria-selected="${activeTab === 'income'}" class="stats-tab income ${activeTab === 'income' ? 'active' : ''}" data-stat-tab="income">
          Income <b>${fmtDec(incomeTotal)}</b>
        </button>
        <button type="button" role="tab" aria-selected="${activeTab === 'expense'}" class="stats-tab expense ${activeTab === 'expense' ? 'active' : ''}" data-stat-tab="expense">
          Expenses <b>${fmtDec(spentTotal)}</b>
        </button>
      </div>

      <div class="stats-pie-wrap">
        ${tabTotal > 0 ? renderPieSvg(groups, tabTotal, c.esc) : `<p class="muted-note stats-empty">No ${activeTab === 'income' ? 'income' : 'expenses'} ${mode === 'overall' ? 'recorded yet' : 'in this period'}.</p>`}
      </div>

      ${groups.length ? `<div class="stats-cat-list">${listHtml}</div>` : ''}
    </div>

    <details class="card" data-tone="info"><summary><span>Today: <b class="tone-amt">${c.rs(sum(todays))}</b></span></summary>
      ${todays.length ? txList(todays) : '<small>No entries today.</small>'}
      <small>${budgets.length ? 'Safe to spend today: ' + c.rs(safe) : 'No active budget.'}</small>
      ${enough ? `<small>Last month by this day: ${c.rs(sum(previous))}.</small>` : ''}
    </details>

    ${shownTips.length ? `<details class="card" data-tone="warn"><summary><span>Insights (${shownTips.length})</span></summary>
      ${shownTips.map(([id, text]) => `<div class="row"><span>${c.esc(text)}</span><button data-tip="${c.esc(id)}">Dismiss</button></div>`).join('')}
    </details>` : ''}

    ${month === today.slice(0, 7) && budgets.length ? `<details class="card"><summary><span>Budget vs actual</span></summary>
      ${budgets.map((b) => `<small>${c.esc(b.name ?? 'Overall')}: ${c.rs(b.used)} of ${c.rs(b.limit)}<progress max="${b.limit}" value="${b.used}"></progress></small>`).join('')}
    </details>` : ''}

    <details class="card"><summary><span>${year} monthly spending & balances</span></summary>
      <div class="bars" ${usedMonths.length ? '' : 'hidden'}>${months.map((x) =>
        `<button data-month="${x.m}" aria-label="${x.m} ${c.rs(x.v)}"><i style="height:${Math.max(0, x.v / maxBar) * 100}px"></i>${'JFMAMJJASOND'[Number(x.m.slice(5)) - 1]}</button>`).join('')}</div>
      <p>${usedMonths.length ? `Highest: ${usedMonths[0].m} (${c.rs(usedMonths[0].v)}). Lowest: ${usedMonths.at(-1)!.m} (${c.rs(usedMonths.at(-1)!.v)}).` : 'No spending this year.'}</p>
      <svg viewBox="0 0 300 120" width="100%" role="img" aria-label="Account balances over the last 6 months">${lines.map((l, i) =>
        `<polyline fill="none" stroke="${THEME_COLORS[i % THEME_COLORS.length]}" stroke-width="3" stroke-dasharray="${['0', '8 5', '2 4'][i % 3]}" points="${l.map((v, x) =>
          `${x * 58 + 5},${115 - ((v - low) / Math.max(1, high - low)) * 110}`).join(' ')}"/>`).join('')}</svg>
      <p>${accounts.map((a, i) => `<span style="color:${THEME_COLORS[i % THEME_COLORS.length]}">●</span> ${c.esc(a.name)} ${c.rs(lines[i][5])}`).join(' ')}</p>
      <small>Udhaar · Owed to me ${c.rs(persons.reduce((s, p) => s + Math.max(0, p.net), 0))} · I owe ${c.rs(persons.reduce((s, p) => s + Math.max(0, -p.net), 0))}.</small>
    </details>`;

  // Wire controls
  screen.querySelectorAll<HTMLButtonElement>('[data-step]').forEach((b) => {
    b.onclick = () => {
      if (mode === 'overall') return;
      const n = Number(b.dataset.step);
      if (mode === 'monthly') periodAnchor = shiftMonth(periodAnchor.slice(0, 7), n) + '-01';
      else if (mode === 'weekly') periodAnchor = shiftDays(periodAnchor, n * 7);
      else periodAnchor = `${Number(periodAnchor.slice(0, 4)) + n}${periodAnchor.slice(4)}`;
      void statsScreen(screen, c);
    };
  });
  const modeSel = screen.querySelector<HTMLSelectElement>('#statsMode');
  if (modeSel) {
    modeSel.onchange = () => {
      mode = modeSel.value as Mode;
      void statsScreen(screen, c);
    };
  }
  screen.querySelectorAll<HTMLButtonElement>('[data-stat-tab]').forEach((b) => {
    b.onclick = () => {
      activeTab = b.dataset.statTab as StatTab;
      void statsScreen(screen, c);
    };
  });
  const toggleMain = (key: string) => {
    if (expandedMain.has(key)) expandedMain.delete(key);
    else expandedMain.add(key);
    void statsScreen(screen, c);
  };
  screen.querySelectorAll<HTMLButtonElement>('[data-main-key]').forEach((b) => {
    b.onclick = () => toggleMain(b.dataset.mainKey!);
  });
  screen.querySelectorAll<SVGElement>('[data-pie-key]').forEach((el) => {
    el.addEventListener('click', () => toggleMain(el.dataset.pieKey!));
  });
  screen.querySelectorAll<HTMLButtonElement>('[data-sub-key]').forEach((b) => {
    b.onclick = () => {
      const key = b.dataset.subKey!;
      if (expandedSub.has(key)) expandedSub.delete(key);
      else expandedSub.add(key);
      void statsScreen(screen, c);
    };
  });
  screen.querySelectorAll<HTMLButtonElement>('[data-month]').forEach((b) => (b.onclick = () => {
    periodAnchor = b.dataset.month! + '-01';
    mode = 'monthly';
    void statsScreen(screen, c);
  }));
  screen.querySelectorAll<HTMLButtonElement>('[data-tip]').forEach((b) => (b.onclick = async () => {
    await run("INSERT OR REPLACE INTO settings VALUES(?,'1')", [`tip:${month}:${b.dataset.tip}`]);
    await c.refresh();
  }));
}
