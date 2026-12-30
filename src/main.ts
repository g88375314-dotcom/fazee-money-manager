import './style.css';
import { all, batch, openDb, run, setting } from './db';
import { backup, restore } from './backup';
import { chat } from './chat';
import { icons } from './icons';
import { entryTone, initCustomSelects, uiConfirm, uiPrompt, uiSay, spentLabel } from './ui';
import { backButton, dictionary, notesScreen } from './extras';
import { SUGGESTED_CATEGORIES, setAccounts } from './parser';
import { ACCOUNT_KIND_LABEL, cardModal, type AccountKind } from './cards';
import { adjustInstallmentForTx } from './installments';
import { editEntry, sheet } from './udhaar';
import { debounce, esc, formatRs as rs, localNow as now, middleTruncate, parsePaisa as paisa, rafThrottle, safeJsonParse } from './utils';
import { backupDue, safetySettings, unlock, viewReceipt } from './safety';
import { aiSettings, readPending, retry } from './ai';
import { statsScreen } from './stats';
import { budgetScreen, status as budgetStatus } from './budget';
import { udhaarScreen } from './udhaar';
import { PRESETS, applyPalette, getActivePalette, getCustomColor, getPaletteId, getSurfaceRgb } from './palette';
import {
  DEFAULT_CHAT_BG,
  applyChatBg,
  clearChatBgImage,
  getChatBgCfg,
  loadChatBgImage,
  paintBgTarget,
  readAndCompressImage,
  saveChatBgCfg,
  saveChatBgImage,
  type ChatBgCfg,
  type ChatBgFit,
  type ChatBgPos,
  type ChatBgTint,
} from './wallpaper';

const $ = <T extends HTMLElement = HTMLInputElement>(id: string) => document.getElementById(id) as T;
const options = (rows: any[], selected?: number) =>
  rows.map((r) => `<option value="${r.id}" ${r.id === selected ? 'selected' : ''}>${esc(r.name)}</option>`).join('');

/* Dark mode + Liquid Glass effect controller */
type ThemeMode = 'light' | 'dark' | 'system';
type GlassCfg = { on: boolean; level: number };
const darkQuery = window.matchMedia('(prefers-color-scheme: dark)');
const getTheme = (): ThemeMode => {
  const v = localStorage.getItem('theme');
  return v === 'light' || v === 'dark' || v === 'system' ? v : 'system';
};
const isDark = (mode = getTheme()) => mode === 'dark' || (mode === 'system' && darkQuery.matches);
const getGlass = (): GlassCfg => {
  try {
    const raw = JSON.parse(localStorage.getItem('glass') ?? 'null');
    return { on: raw?.on ?? true, level: typeof raw?.level === 'number' ? raw.level : 65 };
  } catch {
    return { on: true, level: 65 };
  }
};
let chatBgUrl: string | null = null;
let tab = 'chat';
const applyAppearance = (cfg = getGlass(), mode = getTheme(), paletteId = getPaletteId(), customHex = getCustomColor()) => {
  const root = document.documentElement;
  const dark = isDark(mode);
  root.classList.toggle('dark', dark);
  root.classList.toggle('liquid-glass', cfg.on);
  root.style.colorScheme = dark ? 'dark' : 'light';
  applyPalette(dark, paletteId, customHex);
  const [sr, sg, sb] = getSurfaceRgb(dark, paletteId, customHex);
  if (cfg.on) {
    const t = Math.min(100, Math.max(0, cfg.level)) / 100;
    const hi = (0.80 - t * 0.30).toFixed(2);
    const lo = (0.66 - t * 0.34).toFixed(2);
    const navAlpha = (0.76 - t * 0.30).toFixed(2);
    const popupAlpha = (0.84 - t * 0.22).toFixed(2);
    const btnHi = (0.82 - t * 0.26).toFixed(2);
    const btnLo = (0.64 - t * 0.32).toFixed(2);
    const blur = Math.round(14 + t * 22);
    const btnBlur = Math.round(10 + t * 14);
    const popupBlur = Math.round(20 + t * 18);
    const sat = Math.round(155 + t * 65);
    const spec = (0.60 + t * 0.38).toFixed(2);
    const edge = (0.58 + t * 0.34).toFixed(2);
    const darkEdge = (0.14 + t * 0.14).toFixed(2);
    root.style.setProperty('--glass-hi', hi);
    root.style.setProperty('--glass-lo', lo);
    root.style.setProperty('--surface-bg', `rgba(${sr}, ${sg}, ${sb}, ${lo})`);
    root.style.setProperty('--nav-bg', `rgba(${sr}, ${sg}, ${sb}, ${navAlpha})`);
    root.style.setProperty('--popup-alpha', popupAlpha);
    root.style.setProperty('--popup-blur', `${popupBlur}px`);
    root.style.setProperty('--glass-btn-hi', btnHi);
    root.style.setProperty('--glass-btn-lo', btnLo);
    root.style.setProperty('--glass-blur', `${blur}px`);
    root.style.setProperty('--glass-btn-blur', `${btnBlur}px`);
    root.style.setProperty('--glass-sat', `${sat}%`);
    root.style.setProperty('--glass-spec', spec);
    root.style.setProperty('--glass-dark-edge', darkEdge);
    root.style.setProperty('--glass-edge', dark ? `rgba(255, 255, 255, ${darkEdge})` : `rgba(255, 255, 255, ${edge})`);
  } else {
    root.style.setProperty('--glass-hi', '1');
    root.style.setProperty('--glass-lo', '1');
    root.style.setProperty('--surface-bg', `rgba(${sr}, ${sg}, ${sb}, 0.96)`);
    root.style.setProperty('--nav-bg', `rgba(${sr}, ${sg}, ${sb}, 0.94)`);
    root.style.setProperty('--popup-alpha', '0.98');
    root.style.setProperty('--popup-blur', '0px');
    root.style.setProperty('--glass-btn-hi', '1');
    root.style.setProperty('--glass-btn-lo', '1');
    root.style.setProperty('--glass-blur', '0px');
    root.style.setProperty('--glass-btn-blur', '0px');
    root.style.setProperty('--glass-sat', '100%');
    root.style.setProperty('--glass-spec', '0');
    root.style.removeProperty('--glass-dark-edge');
    root.style.removeProperty('--glass-edge');
  }
  applyChatBg(getChatBgCfg(), chatBgUrl, tab, dark);
};
applyAppearance();
darkQuery.addEventListener('change', () => {
  if (getTheme() === 'system') applyAppearance();
});

const syncHeaderHeight = () => {
  const hdr = document.querySelector('header');
  if (!hdr) return;
  const h = Math.ceil(hdr.getBoundingClientRect().height);
  if (h > 0) document.documentElement.style.setProperty('--header-h', `${h}px`);
};
if (typeof ResizeObserver !== 'undefined') {
  const hdr = document.querySelector('header');
  if (hdr) new ResizeObserver(syncHeaderHeight).observe(hdr);
}
window.addEventListener('resize', syncHeaderHeight);
requestAnimationFrame(syncHeaderHeight);

let search = '';
let filter = '';
let limit = 100; // keeps History fast with thousands of entries

const balances = async () => { const found = await all(`SELECT a.id, a.name, a.opening,
  COALESCE(a.kind,'bank') AS kind,
  COALESCE(a.credit_limit,0) AS credit_limit,
  COALESCE(a.statement_day,1) AS statement_day,
  COALESCE(a.due_day,20) AS due_day,
  COALESCE(a.apr,0) AS apr,
  COALESCE(a.min_pay_pct,5) AS min_pay_pct,
  COALESCE(a.card_last4,'') AS card_last4,
  a.opening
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
  $<HTMLElement>('tabs').classList.remove('compact');
  await draw();
  for (const h of headings()) if (wasOpen.includes(h.textContent)) h.parentElement!.setAttribute('open', '');
}
const spentName = (t: string) => ({ lend: 'Lent', receive: 'Got back', borrow: 'Borrowed', repay: 'Repaid' })[t] ?? t[0].toUpperCase() + t.slice(1);
const editRow = (row: any) => ['correction', 'lend', 'receive', 'borrow', 'repay'].includes(row.type)
  ? editEntry(row, { esc, refresh: render }) : form(row);

function fitHeaderRing() {
  const ringBtn = document.getElementById('budgetRing');
  if (!ringBtn || ringBtn.hidden) return;
  const wrap = ringBtn.querySelector<HTMLElement>('.ring-wrap');
  const pctEl = ringBtn.querySelector<HTMLElement>('.ring-pct');
  if (!wrap || !pctEl) return;
  const w = pctEl.offsetWidth;
  const h = pctEl.offsetHeight;
  if (!w || !h) return;
  const stroke = 3;
  const pad = 3;
  const diag = Math.hypot(w, h);
  const needed = (diag + pad * 2 + stroke) / 0.9;
  const size = Math.min(46, Math.max(36, Math.ceil(needed)));
  wrap.style.width = `${size}px`;
  wrap.style.height = `${size}px`;
  const innerDiam = size * 0.9 - stroke;
  const safeDiam = Math.max(16, innerDiam - pad * 2);
  const scale = Math.min(1, safeDiam / Math.max(diag, 1));
  pctEl.style.transform = scale < 0.995 ? `scale(${scale.toFixed(3)})` : '';
}

let ringResizeBound = false;
function bindHeaderRingAdapt() {
  if (ringResizeBound) return;
  ringResizeBound = true;
  window.addEventListener('resize', () => fitHeaderRing());
  document.fonts?.ready.then(() => fitHeaderRing()).catch(() => {});
}

async function updateHeaderRing(): Promise<Awaited<ReturnType<typeof budgetStatus>> | undefined> {
  const ringBtn = $<HTMLButtonElement>('budgetRing');
  if (!(await setting('setup'))) {
    ringBtn.hidden = true;
    return undefined;
  }
  const allBudgets = await budgetStatus(now().slice(0, 10));
  const active = allBudgets.filter((b) => b.active);
  const overall = active.find((b) => !b.category_id);
  const used = overall ? overall.used : active.reduce((s, b) => s + b.used, 0);
  const limit = overall ? overall.limit : active.reduce((s, b) => s + b.limit, 0);
  const pct = limit > 0 ? Math.round((used / limit) * 100) : 0;
  const clamped = Math.min(100, Math.max(0, pct));
  const cls = pct > 100 ? 'over' : pct >= 80 ? 'warn' : '';
  const pctLabel = `${pct}%`;
  ringBtn.hidden = false;
  ringBtn.setAttribute('aria-label', `Budget: ${rs(used)} used${limit > 0 ? ' of ' + rs(limit) : ''} (${pct}%)${pct > 100 ? ', over limit' : pct >= 80 ? ', near limit' : ''}`);
  ringBtn.innerHTML = `<span class="ring-meta"><b>${rs(used)}</b><span>${limit > 0 ? 'of ' + rs(limit) : 'No budget'}</span></span>
    <span class="ring-wrap" aria-hidden="true">
      <svg class="ring-svg" viewBox="0 0 100 100">
        <circle class="ring-track" cx="50" cy="50" r="45" pathLength="100"/>
        <circle class="ring-fill ${cls}" cx="50" cy="50" r="45" pathLength="100" stroke-dasharray="100" stroke-dashoffset="${(100 - clamped).toFixed(2)}"/>
      </svg>
      <span class="ring-pct ${cls}">${pctLabel}</span>
    </span>`;
  fitHeaderRing();
  requestAnimationFrame(fitHeaderRing);
  bindHeaderRingAdapt();
  ringBtn.onclick = () => { tab = 'budget'; render(); };
  return allBudgets;
}

async function draw() {
  const screen = $<HTMLElement>('screen');
  const accStrip = $<HTMLElement>('accStrip');
  const titleSub = tab === 'chat' ? 'Money Manager' : tab[0].toUpperCase() + tab.slice(1);
  $<HTMLElement>('title').innerHTML = `<span class="brand-lockup">${icons.logo}<span class="brand-text"><b>Fazee</b><span>${esc(titleSub)}</span></span></span>`;
  document.querySelectorAll<HTMLButtonElement>('nav button').forEach((b) =>
    b.setAttribute('aria-current', String(b.dataset.id === tab ? 'page' : false)));
  syncNavPill();
  const cachedBudgets = await updateHeaderRing();
  const historyBtn = $<HTMLButtonElement>('historyBtn');
  const isSetupDone = Boolean(await setting('setup'));
  historyBtn.hidden = !isSetupDone;
  if (isSetupDone) {
    historyBtn.innerHTML = icons.history;
    historyBtn.setAttribute('aria-current', tab === 'history' ? 'page' : 'false');
    historyBtn.onclick = () => { tab = tab === 'history' ? 'chat' : 'history'; render(); };
  }
  applyChatBg(getChatBgCfg(), chatBgUrl, tab, isDark());
  if (!isSetupDone) {
    accStrip.hidden = true;
    accStrip.innerHTML = '';
    return setup();
  }
  if (tab !== 'chat') {
    accStrip.hidden = true;
    accStrip.innerHTML = '';
  }
  if (tab === 'chat') {
    await chat(screen, { esc, rs, now, balances, add: () => form(), edit: editRow, refresh: render, toast });
    if (await backupDue()) screen.insertAdjacentHTML('afterbegin', '<small class="muted-note">No backup in the last 7 days. Go to More › Back up.</small>');
    screen.scrollTop = screen.scrollHeight;
    readPending(now().slice(0, 10)).then((changed) => { if (changed && tab === 'chat') render(); });
  } else if (tab === 'history') {
    const rows = await all(`SELECT t.*, c.name category, f.name source, d.name target, p.name person FROM transactions t
      LEFT JOIN categories c ON c.id=t.category_id LEFT JOIN accounts f ON f.id=t.from_acc LEFT JOIN people p ON p.id=t.person_id
      LEFT JOIN accounts d ON d.id=t.to_acc WHERE t.deleted=0 ORDER BY t.date DESC, t.id DESC`);
    screen.innerHTML = `<button id="back">‹ Back to Chat</button>
      <div class="toolbar">
        <input id="q" type="search" placeholder="Search name, note or amount" aria-label="Search entries" value="${esc(search)}">
        <select id="f" aria-label="Filter by type">${['', 'expense', 'income', 'transfer', 'refund', 'fee', 'correction', 'lend', 'receive', 'borrow', 'repay']
          .map((v) => `<option value="${v}" ${v === filter ? 'selected' : ''}>${v ? spentName(v) : 'All types'}</option>`).join('')}</select>
      </div>
      <div id="list" aria-live="polite"></div>`;
    $('back').onclick = () => { tab = 'chat'; render(); };
    const list = () => {
      const needle = search.trim().toLowerCase();
      const shown = rows.filter((r) => (!filter || r.type === filter) && (!needle ||
        [r.category, r.person, r.comment, r.source, r.target, r.amount / 100, r.date].filter(Boolean).join(' ').toLowerCase().includes(needle)));
      let day = '';
      $('list').innerHTML = shown.slice(0, limit).map((r) => {
        const head = r.date.slice(0, 10) === day ? '' : `<h2>${new Date((day = r.date.slice(0, 10)) + 'T12:00')
          .toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}</h2>`;
        const tone = entryTone(r.type);
        return `${head}<details class="card" ${tone ? `data-tone="${tone}"` : ''}><summary><span><b class="${tone ? 'tone-amt' : ''}">${rs(r.amount)}</b> · ${spentName(r.type)}</span>
          <small>${esc(r.person ?? r.category ?? '')} ${esc([r.source, r.target].filter(Boolean).join(' → '))}</small></summary>
          <small>${r.date.slice(11)}${r.comment ? ' · ' + esc(r.comment) : ''}</small>
          <div class="actions">
            <button class="icon-btn sm" data-edit="${r.id}" title="Edit entry" aria-label="Edit entry">${icons.pencil}</button>
            <button class="icon-btn sm" data-receipt="${r.id}" title="Receipt" aria-label="Receipt">${icons.receipt}</button>
            <button class="icon-btn sm danger" data-del="${r.id}" title="Delete entry" aria-label="Delete entry">${icons.trash}</button>
          </div></details>`;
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
        if (b.dataset.edit) return editRow(row);
        await run('UPDATE transactions SET deleted=1 WHERE id=?', [row.id]);
        await adjustInstallmentForTx(row.id, -1);
        await render();
        toast('Deleted ', async () => {
          await run('UPDATE transactions SET deleted=0 WHERE id=?', [row.id]);
          await adjustInstallmentForTx(row.id, 1);
        });
      }));
    };
    const debouncedList = debounce(() => list(), 150);
    $('q').oninput = () => { search = $('q').value; debouncedList(); };
    $('f').onchange = () => { filter = $('f').value; list(); };
    list();
  } else if (tab === 'udhaar') {
    await udhaarScreen(screen, { esc, rs, now, refresh: render });
  } else if (tab === 'budget') {
    await budgetScreen(screen, { esc, rs, now, refresh: render, balances, edit: editRow }, cachedBudgets);
  } else if (tab === 'stats') {
    await statsScreen(screen, { esc, rs, now, refresh: render });
  } else if (tab === 'notes') {
    await notesScreen(screen, { esc, rs, now, balances, refresh: render });
  } else if (tab === 'more') {
    const accs = await balances();
    const cats = await all('SELECT * FROM categories ORDER BY hidden, name');
    const topCats = cats.filter((c) => !c.parent);
    const glass = getGlass();
    let theme = getTheme();
    let paletteId = getPaletteId();
    let customHex = getCustomColor();
    let bgCfg: ChatBgCfg = getChatBgCfg();
    const themeLabel = (m: ThemeMode) => (m === 'dark' ? 'Dark' : m === 'light' ? 'Light' : 'System');
    const activePal = () => getActivePalette(paletteId, customHex);
    const bgSummary = () => (!chatBgUrl ? 'No image' : bgCfg.enabled ? `On · Blur ${bgCfg.blur}px` : 'Off');
    const catRow = (c: any, isSub = false) => `<div class="card row ${isSub ? 'row-sub' : ''}">
      <span>${isSub ? '↳ ' : ''}${esc(c.name)}${c.hidden ? ' <small>(hidden)</small>' : ''}</span>
      <div class="actions">
        <div class="pop-menu" hidden>
          <button class="icon-btn sm" data-name="${c.id}" title="Rename" aria-label="Rename">${icons.pencil}</button>
          ${!isSub && c.kind !== 'income' ? `<button class="icon-btn sm" data-sub="${c.id}" title="Add sub-category" aria-label="Add sub-category">${icons.plus}</button>` : ''}
          <button class="icon-btn sm" data-hide="${c.id}" title="${c.hidden ? 'Show' : 'Hide'}" aria-label="${c.hidden ? 'Show' : 'Hide'}">${c.hidden ? icons.eye : icons.eyeOff}</button>
          <button class="icon-btn sm danger" data-delcat="${c.id}" title="Delete category" aria-label="Delete category">${icons.trash}</button>
        </div>
        <button class="icon-btn sm" data-catmenu="1" title="Category options" aria-label="Category options" aria-expanded="false">${icons.dots}</button>
      </div></div>`;
    screen.innerHTML = `<div class="card" data-tone="vault"><h2>Backup</h2>
        <div class="actions"><button class="primary" id="backup">Back up now</button></div>
        <label>Restore from file<input type="file" id="file" accept=".json,application/json"></label></div>
      <details class="card" data-tone="info"><summary><span>Appearance</span><small id="appState">${themeLabel(theme)} · ${esc(activePal().name)} · Glass ${glass.on ? 'On' : 'Off'}</small></summary>
        <div class="setting-block">
          <span class="setting-label">Dark mode</span>
          <div class="chips" role="group" aria-label="Dark mode">
            <button type="button" data-theme="light" aria-pressed="${theme === 'light'}">Off</button>
            <button type="button" data-theme="dark" aria-pressed="${theme === 'dark'}">On</button>
            <button type="button" data-theme="system" aria-pressed="${theme === 'system'}">Follow system</button>
          </div>
        </div>
        <div class="setting-block">
          <div class="slider-head">
            <span class="setting-label">Color theme</span>
            <span class="ratio-hint" aria-label="60 percent body, 30 percent structure, 10 percent accent">60 · 30 · 10</span>
          </div>
          <div class="ratio-bar" id="ratioBar" aria-hidden="true">
            <i class="r60" style="background:var(--c60)"></i>
            <i class="r30" style="background:var(--c30)"></i>
            <i class="r10" style="background:var(--c10)"></i>
          </div>
          <div class="ratio-legend">
            <span>60% Body</span>
            <span>30% Structure</span>
            <span>10% Accent</span>
          </div>
          <div class="ratio-grid" role="group" aria-label="60-30-10 palettes">
            ${PRESETS.filter((p) => p.ratio).map((p) => {
              const [c60, c30, c10] = p.ratio!;
              return `<button type="button" class="swatch-btn ratio-swatch" data-palette="${p.id}" aria-pressed="${paletteId === p.id}" title="60% ${c60} · 30% ${c30} · 10% ${c10}">
                <span class="swatch-bar" aria-hidden="true"><i style="width:60%;background:${c60}"></i><i style="width:30%;background:${c30}"></i><i style="width:10%;background:${c10}"></i></span>
                <span>${esc(p.name)}</span>
              </button>`;
            }).join('')}
          </div>
          <span class="setting-label setting-sublabel">Classic themes</span>
          <div class="palette-grid" role="group" aria-label="Classic color themes">
            ${PRESETS.filter((p) => !p.ratio).map((p) => `<button type="button" class="swatch-btn" data-palette="${p.id}" aria-pressed="${paletteId === p.id}">
              <span class="swatch-orb" style="background:linear-gradient(135deg, ${p.swatch[0]} 0%, ${p.swatch[1]} 65%, ${p.swatch[2]} 100%)" aria-hidden="true"></span>
              <span>${esc(p.name)}</span>
            </button>`).join('')}
          </div>
          <div class="custom-color-row">
            <label class="custom-color-label" for="customColor">
              <span class="swatch-orb" id="customOrb" style="background:${esc(customHex)}" aria-hidden="true"></span>
              <span>Custom color</span>
              <input type="color" id="customColor" value="${esc(customHex)}" aria-label="Pick custom color">
            </label>
            <span class="color-hex" id="customHex">${esc(customHex.toUpperCase())}</span>
            <button type="button" class="sm-chip-btn" id="useCustom" aria-pressed="${paletteId === 'custom'}">${paletteId === 'custom' ? 'Active' : 'Use'}</button>
          </div>
        </div>
        <label class="toggle-row">
          <span>Apple-style Liquid Glass</span>
          <input type="checkbox" class="switch" id="glassOn" ${glass.on ? 'checked' : ''}>
        </label>
        <label>
          <span class="slider-head"><span>Glass intensity</span><span id="glassVal">${glass.level}%</span></span>
          <input type="range" id="glassLevel" min="0" max="100" value="${glass.level}" ${glass.on ? '' : 'disabled'}>
        </label>
      </details>
      <details class="card" data-tone="vault"><summary><span>Background image</span><small id="bgState">${bgSummary()}</small></summary>
        <div class="bg-preview" id="bgPreview">
          <div class="bg-preview-img" id="bgPrevImg"></div>
          <div class="bg-preview-veil" id="bgPrevVeil"></div>
          <div class="bg-preview-bubbles" id="bgPrevBubbles" ${chatBgUrl ? '' : 'hidden'}>
            <div class="mini-bub out">coffee 450 cash</div>
            <div class="mini-bub in">Saved · Rs 450 Food</div>
          </div>
          <span class="bg-preview-empty" id="bgPrevEmpty" ${chatBgUrl ? 'hidden' : ''}>No image selected</span>
        </div>
        <div class="actions">
          <label class="file-btn">
            <span id="bgPickLabel">${chatBgUrl ? 'Change image' : 'Choose image'}</span>
            <input type="file" id="bgFile" accept="image/*">
          </label>
          <button type="button" class="danger" id="bgRemove" ${chatBgUrl ? '' : 'hidden'}>${icons.trash} Remove</button>
        </div>
        <div class="bg-controls" id="bgControls" ${chatBgUrl ? '' : 'hidden'}>
          <label class="toggle-row">
            <span>Show across app</span>
            <input type="checkbox" class="switch" id="bgEnabled" ${bgCfg.enabled ? 'checked' : ''}>
          </label>
          <label>
            <span class="slider-head"><span>Blur (for readability)</span><span id="bgBlurVal">${bgCfg.blur}px</span></span>
            <input type="range" id="bgBlur" min="0" max="24" value="${bgCfg.blur}">
          </label>
          <label>
            <span class="slider-head"><span>Overlay dim</span><span id="bgDimVal">${bgCfg.dim}%</span></span>
            <input type="range" id="bgDim" min="0" max="85" value="${bgCfg.dim}">
          </label>
          <div class="setting-block">
            <span class="setting-label">Overlay tint</span>
            <div class="chips" role="group" aria-label="Overlay tint">
              ${([['auto', 'Auto'], ['dark', 'Dark'], ['light', 'Light'], ['theme', 'Theme']] as [ChatBgTint, string][])
                .map(([v, l]) => `<button type="button" data-bgtint="${v}" aria-pressed="${bgCfg.tint === v}">${l}</button>`).join('')}
            </div>
          </div>
          <label>
            <span class="slider-head"><span>Image opacity</span><span id="bgOpacityVal">${bgCfg.opacity}%</span></span>
            <input type="range" id="bgOpacity" min="10" max="100" value="${bgCfg.opacity}">
          </label>
          <label>
            <span class="slider-head"><span>Brightness</span><span id="bgBrightVal">${bgCfg.brightness}%</span></span>
            <input type="range" id="bgBright" min="40" max="150" value="${bgCfg.brightness}">
          </label>
          <label>
            <span class="slider-head"><span>Saturation</span><span id="bgSatVal">${bgCfg.saturation}%</span></span>
            <input type="range" id="bgSat" min="0" max="180" value="${bgCfg.saturation}">
          </label>
          <div class="setting-block">
            <span class="setting-label">Fit</span>
            <div class="chips" role="group" aria-label="Background fit">
              ${([['cover', 'Fill'], ['contain', 'Fit'], ['repeat', 'Tile']] as [ChatBgFit, string][])
                .map(([v, l]) => `<button type="button" data-bgfit="${v}" aria-pressed="${bgCfg.fit === v}">${l}</button>`).join('')}
            </div>
          </div>
          <div class="setting-block">
            <span class="setting-label">Position</span>
            <div class="chips" role="group" aria-label="Background position">
              ${([['center', 'Center'], ['top', 'Top'], ['bottom', 'Bottom'], ['left', 'Left'], ['right', 'Right']] as [ChatBgPos, string][])
                .map(([v, l]) => `<button type="button" data-bgpos="${v}" aria-pressed="${bgCfg.pos === v}">${l}</button>`).join('')}
            </div>
          </div>
          <label>
            <span class="slider-head"><span>Zoom</span><span id="bgZoomVal">${bgCfg.zoom}%</span></span>
            <input type="range" id="bgZoom" min="100" max="180" value="${bgCfg.zoom}">
          </label>
          <div class="actions">
            <button type="button" id="bgReset">Reset adjustments</button>
          </div>
        </div>
      </details>
      <details class="card"><summary>Accounts & Cards</summary>
        <div class="actions">
          <button id="newacc">${icons.plus} Add account</button>
          <button class="primary" id="newcard">${icons.card} Credit card</button>
        </div>
        ${accs.map((a) => {
          const isCard = a.kind === 'credit';
          const owed = Math.max(0, -(Number(a.balance) || 0));
          const kindLabel = ACCOUNT_KIND_LABEL[(a.kind as AccountKind) || 'bank'] ?? 'Bank';
          return `<div class="card row"><span>${isCard ? `${icons.card} ` : ''}${esc(a.name)} <small class="acc-kind-tag">${esc(kindLabel)}${isCard && a.card_last4 ? ` ••${esc(a.card_last4)}` : ''}</small><br><b>${isCard ? `${rs(owed)} owed` : rs(a.balance)}</b></span>
          <button class="icon-btn sm" data-accedit="${a.id}" title="Edit account" aria-label="Edit account">${icons.pencil}</button></div>`;
        }).join('')}
      </details>
      <details class="card"><summary>Categories</summary>
        <div class="actions">
          <button id="new">${icons.plus} Expense category</button>
          <button id="newin">${icons.plus} Income source</button>
        </div>
        ${(() => {
          const missing = SUGGESTED_CATEGORIES.filter((s) => !cats.some((c) => c.name.toLowerCase() === s.name.toLowerCase()));
          if (!missing.length) return '';
          return `<div class="sug-cat-block"><small>Suggested categories (tap to add)</small><div class="chips">${missing.map((s) =>
            `<button type="button" class="sug-cat-pill" data-add-sugcat="${esc(s.name)}" data-sug-kind="${s.kind}" data-sug-parent="${esc(s.parent ?? '')}">${icons.plus} ${esc(s.parent ? `${s.parent} › ${s.name}` : s.name)}</button>`).join('')}</div></div>`;
        })()}
        ${topCats.map((c) => catRow(c, false) + cats.filter((s) => s.parent === c.id).map((s) => catRow(s, true)).join('')).join('')}
      </details>`;
    const gOn = screen.querySelector<HTMLInputElement>('#glassOn')!;
    const gLvl = screen.querySelector<HTMLInputElement>('#glassLevel')!;
    const appState = screen.querySelector<HTMLElement>('#appState')!;
    const gVal = screen.querySelector<HTMLElement>('#glassVal')!;
    const cInput = screen.querySelector<HTMLInputElement>('#customColor')!;
    const cOrb = screen.querySelector<HTMLElement>('#customOrb')!;
    const cHex = screen.querySelector<HTMLElement>('#customHex')!;
    const cBtn = screen.querySelector<HTMLButtonElement>('#useCustom')!;
    const bgState = screen.querySelector<HTMLElement>('#bgState')!;
    const bgPrevImg = screen.querySelector<HTMLElement>('#bgPrevImg')!;
    const bgPrevVeil = screen.querySelector<HTMLElement>('#bgPrevVeil')!;
    const bgPrevBubbles = screen.querySelector<HTMLElement>('#bgPrevBubbles')!;
    const bgPrevEmpty = screen.querySelector<HTMLElement>('#bgPrevEmpty')!;
    const bgPickLabel = screen.querySelector<HTMLElement>('#bgPickLabel')!;
    const bgFile = screen.querySelector<HTMLInputElement>('#bgFile')!;
    const bgRemove = screen.querySelector<HTMLButtonElement>('#bgRemove')!;
    const bgControls = screen.querySelector<HTMLElement>('#bgControls')!;
    const bgEnabled = screen.querySelector<HTMLInputElement>('#bgEnabled')!;
    const bgBlur = screen.querySelector<HTMLInputElement>('#bgBlur')!;
    const bgDim = screen.querySelector<HTMLInputElement>('#bgDim')!;
    const bgOpacity = screen.querySelector<HTMLInputElement>('#bgOpacity')!;
    const bgBright = screen.querySelector<HTMLInputElement>('#bgBright')!;
    const bgSat = screen.querySelector<HTMLInputElement>('#bgSat')!;
    const bgZoom = screen.querySelector<HTMLInputElement>('#bgZoom')!;
    const syncBgUI = () => {
      const has = Boolean(chatBgUrl);
      bgControls.hidden = !has;
      bgRemove.hidden = !has;
      bgPrevBubbles.hidden = !has;
      bgPrevEmpty.hidden = has;
      bgPickLabel.textContent = has ? 'Change image' : 'Choose image';
      bgState.textContent = bgSummary();
      bgEnabled.checked = bgCfg.enabled;
      bgBlur.value = String(bgCfg.blur);
      bgDim.value = String(bgCfg.dim);
      bgOpacity.value = String(bgCfg.opacity);
      bgBright.value = String(bgCfg.brightness);
      bgSat.value = String(bgCfg.saturation);
      bgZoom.value = String(bgCfg.zoom);
      screen.querySelector<HTMLElement>('#bgBlurVal')!.textContent = `${bgCfg.blur}px`;
      screen.querySelector<HTMLElement>('#bgDimVal')!.textContent = `${bgCfg.dim}%`;
      screen.querySelector<HTMLElement>('#bgOpacityVal')!.textContent = `${bgCfg.opacity}%`;
      screen.querySelector<HTMLElement>('#bgBrightVal')!.textContent = `${bgCfg.brightness}%`;
      screen.querySelector<HTMLElement>('#bgSatVal')!.textContent = `${bgCfg.saturation}%`;
      screen.querySelector<HTMLElement>('#bgZoomVal')!.textContent = `${bgCfg.zoom}%`;
      screen.querySelectorAll<HTMLButtonElement>('[data-bgtint]').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.bgtint === bgCfg.tint)));
      screen.querySelectorAll<HTMLButtonElement>('[data-bgfit]').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.bgfit === bgCfg.fit)));
      screen.querySelectorAll<HTMLButtonElement>('[data-bgpos]').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.bgpos === bgCfg.pos)));
      paintBgTarget(bgPrevImg, bgPrevVeil, bgCfg, chatBgUrl, isDark(theme), true);
      applyChatBg(bgCfg, chatBgUrl, tab, isDark(theme));
    };
    const commitBg = () => { saveChatBgCfg(bgCfg); syncBgUI(); };
    const commitBgLive = rafThrottle(commitBg);
    syncBgUI();

    bgFile.onchange = async () => {
      const f = bgFile.files?.[0];
      bgFile.value = '';
      if (!f) return;
      try {
        const dataUrl = await readAndCompressImage(f);
        await saveChatBgImage(dataUrl);
        chatBgUrl = dataUrl;
        bgCfg = { ...bgCfg, enabled: true };
        commitBg();
        toast('Background image updated');
      } catch (e: any) {
        toast(e?.message ?? 'Could not load image.');
      }
    };
    bgRemove.onclick = async () => {
      await clearChatBgImage();
      chatBgUrl = null;
      syncBgUI();
      toast('Background image removed');
    };
    bgEnabled.onchange = () => { bgCfg.enabled = bgEnabled.checked; commitBg(); };
    bgBlur.oninput = () => { bgCfg.blur = Number(bgBlur.value); commitBgLive(); };
    bgDim.oninput = () => { bgCfg.dim = Number(bgDim.value); commitBgLive(); };
    bgOpacity.oninput = () => { bgCfg.opacity = Number(bgOpacity.value); commitBgLive(); };
    bgBright.oninput = () => { bgCfg.brightness = Number(bgBright.value); commitBgLive(); };
    bgSat.oninput = () => { bgCfg.saturation = Number(bgSat.value); commitBgLive(); };
    bgZoom.oninput = () => { bgCfg.zoom = Number(bgZoom.value); commitBgLive(); };
    screen.querySelectorAll<HTMLButtonElement>('[data-bgtint]').forEach((b) => (b.onclick = () => {
      bgCfg.tint = b.dataset.bgtint as ChatBgTint;
      commitBg();
    }));
    screen.querySelectorAll<HTMLButtonElement>('[data-bgfit]').forEach((b) => (b.onclick = () => {
      bgCfg.fit = b.dataset.bgfit as ChatBgFit;
      commitBg();
    }));
    screen.querySelectorAll<HTMLButtonElement>('[data-bgpos]').forEach((b) => (b.onclick = () => {
      bgCfg.pos = b.dataset.bgpos as ChatBgPos;
      commitBg();
    }));
    screen.querySelector<HTMLButtonElement>('#bgReset')!.onclick = () => {
      bgCfg = { ...DEFAULT_CHAT_BG, enabled: bgCfg.enabled };
      commitBg();
      toast('Adjustments reset');
    };

    const syncPaletteUI = () => {
      screen.querySelectorAll<HTMLButtonElement>('[data-palette]').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.palette === paletteId)));
      cBtn.setAttribute('aria-pressed', String(paletteId === 'custom'));
      cBtn.textContent = paletteId === 'custom' ? 'Active' : 'Use';
      cOrb.style.background = customHex;
      cHex.textContent = customHex.toUpperCase();
    };
    const updateAppearance = () => {
      const cfg = { on: gOn.checked, level: Number(gLvl.value) };
      localStorage.setItem('glass', JSON.stringify(cfg));
      localStorage.setItem('theme', theme);
      localStorage.setItem('palette', paletteId);
      localStorage.setItem('customColor', customHex);
      gLvl.disabled = !cfg.on;
      appState.textContent = `${themeLabel(theme)} · ${activePal().name} · Glass ${cfg.on ? 'On' : 'Off'}`;
      gVal.textContent = `${cfg.level}%`;
      syncPaletteUI();
      applyAppearance(cfg, theme, paletteId, customHex);
      paintBgTarget(bgPrevImg, bgPrevVeil, bgCfg, chatBgUrl, isDark(theme), true);
    };
    const updateAppearanceLive = rafThrottle(updateAppearance);
    gOn.onchange = updateAppearance;
    gLvl.oninput = updateAppearanceLive;
    screen.querySelectorAll<HTMLButtonElement>('[data-theme]').forEach((b) => (b.onclick = () => {
      theme = b.dataset.theme as ThemeMode;
      screen.querySelectorAll<HTMLButtonElement>('[data-theme]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      updateAppearance();
    }));
    screen.querySelectorAll<HTMLButtonElement>('[data-palette]').forEach((b) => (b.onclick = () => {
      paletteId = b.dataset.palette!;
      updateAppearance();
    }));
    cInput.oninput = () => {
      customHex = cInput.value.toLowerCase();
      paletteId = 'custom';
      updateAppearanceLive();
    };
    cBtn.onclick = () => {
      paletteId = 'custom';
      updateAppearance();
    };

    $('backup').onclick = () => backup().catch((e) => toast('Backup not shared: ' + e.message));
    $('file').onchange = async () => {
      const f = $('file').files?.[0];
      $('file').value = '';
      if (!f) return;
      try {
        if (await restore(f)) { await render(); toast(`Restored ${middleTruncate(f?.name ?? 'backup.json')}`); }
      } catch (e: any) {
        toast(e?.message ?? 'Could not restore backup.');
      }
    };
    $('newin').onclick = async () => {
      const n = (await uiPrompt('Income source name'))?.trim();
      if (n) { await run("INSERT OR IGNORE INTO categories(name,kind) VALUES(?,'income')", [n]); await render(); }
    };
    const cardCtx = { esc, rs, now, balances, refresh: render };
    $('newcard').onclick = () => cardModal(null, cardCtx);
    screen.querySelectorAll<HTMLButtonElement>('[data-accedit]').forEach((b) => (b.onclick = () => {
      const a = accs.find((x) => x.id === Number(b.dataset.accedit));
      if (!a) return;
      if (a.kind === 'credit') { cardModal(a, cardCtx); return; }
      const view = sheet(`<h2>Edit account</h2>
        <label>Account name<input name="name" value="${esc(a.name)}"></label>
        <label>Account type<select name="kind">${Object.entries(ACCOUNT_KIND_LABEL).map(([k, v]) => `<option value="${k}" ${(a.kind || 'bank') === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
        <label>Current balance<input name="amount" inputmode="decimal" value="${a.balance / 100}"></label>
        ${a.id === 1 ? '' : `<div class="actions"><button class="drop danger">${icons.trash} Delete account</button></div>`}`);
      const get = (n: string) => view.querySelector<HTMLInputElement>(`[name=${n}]`)!.value;
      view.querySelector<HTMLButtonElement>('.ok')!.onclick = async () => {
        const name = get('name').trim();
        const kind = (view.querySelector<HTMLSelectElement>('[name=kind]')?.value ?? 'bank') as AccountKind;
        const target = paisa(get('amount'));
        if (!name || !Number.isFinite(target)) return uiSay('Enter a valid name and number.');
        const ops: { statement: string; values: unknown[] }[] = [];
        if (name !== a.name || kind !== a.kind) ops.push({ statement: 'UPDATE accounts SET name=?, kind=? WHERE id=?', values: [name, kind, a.id] });
        const diff = target - a.balance;
        if (diff) {
          ops.push({
            statement: "INSERT INTO transactions(type,amount,from_acc,to_acc,date) VALUES('correction',?,?,?,?)",
            values: [Math.abs(diff), diff < 0 ? a.id : null, diff > 0 ? a.id : null, now()],
          });
        }
        if (ops.length) await batch(ops);
        view.remove();
        await render();
        if (kind === 'credit') {
          const updated = (await balances()).find((x) => x.id === a.id);
          if (updated) cardModal(updated, cardCtx);
        } else {
          toast('Account updated');
        }
      };
      view.querySelector<HTMLButtonElement>('.drop')?.addEventListener('click', async () => {
        if (a.balance) return toast('Transfer the money out first.');
        if (!(await uiConfirm(`Delete ${a.name}? Its old entries stay in History.`))) return;
        await run('UPDATE accounts SET hidden=1 WHERE id=?', [a.id]);
        view.remove();
        await render();
      });
    }));
    $('newacc').onclick = () => {
      const view = sheet(`<h2>Add account</h2>
        <label>Account name<input name="name" placeholder="e.g. UBL, Meezan, PSX, Mutual Fund"></label>
        <label>Is this an investment / savings account?<select name="invest">
          <option value="no">No — regular account (Bank / Cash / Card)</option>
          <option value="savings">Yes — Savings / Emergency Fund</option>
          <option value="investment">Yes — Investment Account</option>
        </select></label>
        <label id="accKindWrap">Account type<select name="kind">${Object.entries(ACCOUNT_KIND_LABEL).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label>
        <small id="investHint" class="muted-note" hidden>Transfers into this account will count as expense-like items in your budget.</small>
        <label>Opening balance<input name="amount" inputmode="decimal" value="0"></label>`);
      const investSel = view.querySelector<HTMLSelectElement>('[name=invest]')!;
      const kindSel = view.querySelector<HTMLSelectElement>('[name=kind]')!;
      const investHint = view.querySelector<HTMLElement>('#investHint')!;
      const syncHint = () => {
        const isInv = kindSel.value === 'savings' || kindSel.value === 'investment';
        investHint.hidden = !isInv;
      };
      investSel.onchange = () => {
        if (investSel.value === 'savings') kindSel.value = 'savings';
        else if (investSel.value === 'investment') kindSel.value = 'investment';
        else if (kindSel.value === 'savings' || kindSel.value === 'investment') kindSel.value = 'bank';
        syncHint();
      };
      kindSel.onchange = () => {
        if (kindSel.value === 'credit') {
          view.remove();
          cardModal(null, cardCtx);
          return;
        }
        investSel.value = kindSel.value === 'savings' ? 'savings' : kindSel.value === 'investment' ? 'investment' : 'no';
        syncHint();
      };
      view.querySelector<HTMLButtonElement>('.ok')!.onclick = async () => {
        const name = view.querySelector<HTMLInputElement>('[name=name]')!.value.trim();
        const kind = kindSel.value as AccountKind;
        const opening = paisa(view.querySelector<HTMLInputElement>('[name=amount]')!.value || '0');
        if (!name) return uiSay('Enter an account name.');
        if (!Number.isFinite(opening)) return uiSay('Enter a valid number.');
        await run('INSERT INTO accounts(name,opening,hidden,kind) VALUES(?,?,0,?)', [name, opening, kind]);
        view.remove();
        await render();
        toast(kind === 'savings' || kind === 'investment' ? `${name} added (counts in budget)` : `${name} added`);
      };
    };
    screen.querySelectorAll<HTMLButtonElement>('[data-add-sugcat]').forEach((b) => (b.onclick = async () => {
      const name = b.dataset.addSugcat!;
      const kind = b.dataset.sugKind || 'expense';
      const parentName = b.dataset.sugParent || '';
      const parent = parentName ? cats.find((c) => c.name.toLowerCase() === parentName.toLowerCase())?.id ?? null : null;
      await run('INSERT OR IGNORE INTO categories(name,kind,parent) VALUES(?,?,?)', [name, kind, parent]);
      await render();
      toast(`${name} added`);
    }));
    screen.querySelectorAll<HTMLButtonElement>('[data-catmenu]').forEach((b) => (b.onclick = () => {
      const menu = b.parentElement!.querySelector<HTMLElement>('.pop-menu');
      if (!menu) return;
      menu.hidden = !menu.hidden;
      b.setAttribute('aria-expanded', String(!menu.hidden));
    }));
    const ask = async (old = '') => (await uiPrompt('Category name', old))?.trim();
    $('new').onclick = async () => {
      const n = await ask();
      if (n) { await run('INSERT OR IGNORE INTO categories(name) VALUES(?)', [n]); await render(); }
    };
    screen.querySelectorAll<HTMLButtonElement>('[data-sub]').forEach((b) => (b.onclick = async () => {
      const parentId = Number(b.dataset.sub);
      const parent = cats.find((c) => c.id === parentId);
      const n = (await uiPrompt(`Sub-category under ${parent.name}`))?.trim();
      if (n) {
        await run('INSERT OR IGNORE INTO categories(name,parent) VALUES(?,?)', [n, parentId]);
        await run('UPDATE categories SET parent=?, hidden=0 WHERE lower(name)=lower(?)', [parentId, n]);
        await render();
      }
    }));
    screen.querySelectorAll<HTMLButtonElement>('[data-delcat]').forEach((b) => (b.onclick = async () => {
      const cid = Number(b.dataset.delcat);
      if (!(await uiConfirm('Delete this category? Existing entries stay uncategorized.'))) return;
      await batch([
        { statement: 'UPDATE transactions SET category_id=NULL WHERE category_id=?', values: [cid] },
        { statement: 'UPDATE categories SET parent=NULL WHERE parent=?', values: [cid] },
        { statement: 'DELETE FROM budgets WHERE category_id=?', values: [cid] },
        { statement: 'DELETE FROM categories WHERE id=?', values: [cid] },
      ]);
      await render();
    }));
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
  }
}

async function setup() {
  const accounts = await balances();
  $<HTMLElement>('screen').innerHTML = `<div class="card"><b>Welcome to Fazee</b><small>1. Enter the money you have now.
    2. Type entries in Chat, like "petrol 500 cash", and confirm.
    3. Back up often from More.</small></div>
    ${accounts.map((a) => `<label>${esc(a.name)}<input id="a${a.id}" inputmode="decimal" value="0"></label>`).join('')}
    <label>Salary day of month<input id="day" type="number" min="1" max="31" value="1"></label>
    <div class="actions"><button class="primary" id="done">Start</button></div>`;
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
  const oldCat = cats.find((c) => c.id === old?.category_id);
  const oldParent = oldCat?.parent ? cats.find((c) => c.id === oldCat.parent) : oldCat;
  const draft = old ? null : safeJsonParse<any>(localStorage.getItem('draft'), null);
  const d = draft ?? {
    type: old?.type ?? 'expense', amount: old ? String(old.amount / 100) : '',
    acc: String(old?.from_acc ?? old?.to_acc ?? 1), to: String(old?.to_acc ?? 2),
    cat: String(oldParent?.id ?? ''), subcat: String(oldCat?.parent ? oldCat.id : ''),
    comment: old?.comment ?? '', date: old?.date ?? now(),
  };
  let type: string = d.type;
  $<HTMLElement>('title').innerHTML = `<span class="brand-lockup">${icons.logo}<span class="brand-text"><b>${old ? 'Edit entry' : 'New entry'}</b><span>Fazee</span></span></span>`;
  $<HTMLElement>('screen').innerHTML = `
    <div class="chips" role="group" aria-label="Entry type">${Object.entries(KINDS).filter(([k]) => !old || k !== 'correction')
      .map(([k, v]) => `<button data-kind="${k}">${v}</button>`).join('')}</div>
    <label><span id="amountLabel">Amount</span><input id="amount" inputmode="decimal" placeholder="Rs 0" aria-describedby="error"></label>
    <label><span id="fromLabel">Spent from</span><select id="acc">${options(accounts)}</select></label>
    <label id="toRow">To<select id="to">${options(accounts)}</select></label>
    <label id="catRow"><span id="catLabel">Category</span><select id="cat"></select></label>
    <label id="subRow" hidden>Sub-category<select id="subcat"></select></label>
    <label>Note (optional)<input id="comment"></label>
    <label>Date and time<input id="date" type="datetime-local"></label>
    <small id="error" class="error" role="alert"></small>
    <div class="actions">
      <button class="primary" id="save">Save</button>
      <button id="cancel">Cancel</button>
      ${old ? `<button class="danger" id="delEntry">${icons.trash} Delete</button>` : ''}
    </div>`;
  const ids = ['amount', 'acc', 'to', 'cat', 'subcat', 'comment', 'date'];
  const keep = () => {
    if (!old) localStorage.setItem('draft', JSON.stringify({ type, ...Object.fromEntries(ids.map((i) => [i, $(i).value])) }));
  };
  const syncSub = (chosenSub = '') => {
    const mainId = Number($('cat').value);
    const main = cats.find((c) => c.id === mainId);
    const subs = !main || $('catRow').hidden ? [] : cats.filter((c) => c.parent === mainId);
    $<HTMLElement>('subRow').hidden = subs.length === 0;
    $('subcat').innerHTML = `<option value="">General (${esc(main?.name ?? '')})</option>` + options(subs, Number(chosenSub));
  };
  // Each type shows only its own fields and categories.
  const fit = (chosenMain: string, chosenSub = '') => {
    $<HTMLElement>('amountLabel').textContent = type === 'correction' ? 'Correct balance now' : 'Amount';
    $<HTMLElement>('fromLabel').textContent = spentLabel[type];
    $<HTMLElement>('toRow').hidden = type !== 'transfer';
    $<HTMLElement>('catRow').hidden = !['expense', 'income', 'refund'].includes(type);
    $<HTMLElement>('catLabel').textContent = type === 'income' ? 'Source' : 'Category';
    $('cat').innerHTML = options(cats.filter((c) => !c.parent && (c.kind === 'both' || (c.kind === 'income') === (type === 'income')
      || c.id === oldParent?.id)), Number(chosenMain));
    syncSub(chosenSub);
    document.querySelectorAll<HTMLElement>('[data-kind]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.kind === type)));
  };
  ids.filter((k) => k !== 'cat' && k !== 'subcat').forEach((k) => ($(k).value = d[k]));
  for (const k of ['acc', 'to']) if (($(k) as unknown as HTMLSelectElement).selectedIndex < 0) ($(k) as unknown as HTMLSelectElement).selectedIndex = 0;
  fit(d.cat, d.subcat);
  ids.forEach((k) => ($(k).oninput = keep));
  $('cat').onchange = () => { syncSub(''); keep(); };
  $('subcat').onchange = keep;
  document.querySelectorAll<HTMLButtonElement>('[data-kind]').forEach((b) => (b.onclick = () => {
    type = b.dataset.kind!;
    fit($('cat').value, $('subcat').value);
    keep();
  }));
  const fail = (message: string, field = 'amount') => {
    $<HTMLElement>('error').textContent = message;
    $(field).setAttribute('aria-invalid', 'true');
    $(field).focus();
  };
  const leave = () => { localStorage.removeItem('draft'); render(); };
  $('cancel').onclick = leave;
  if (old) {
    $('delEntry').onclick = async () => {
      if (!await uiConfirm('Delete this entry?')) return;
      await run('UPDATE transactions SET deleted=1 WHERE id=?', [old.id]);
      await adjustInstallmentForTx(old.id, -1);
      if (old.message_id) {
        const rest = await all('SELECT 1 FROM transactions WHERE message_id=? AND deleted=0 LIMIT 1', [old.message_id]);
        if (!rest.length) await run("UPDATE messages SET status='dismissed' WHERE id=?", [old.message_id]);
      }
      leave();
      toast('Deleted');
    };
  }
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
    const category = ['expense', 'income', 'refund'].includes(type) ? (Number($('subcat').value) || Number($('cat').value) || null) : null;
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
initCustomSelects();
const tabsNav = $<HTMLElement>('tabs');
const navPill = document.createElement('span');
navPill.className = 'nav-pill';
navPill.setAttribute('aria-hidden', 'true');
tabsNav.prepend(navPill);

let navPillInit = false;
let navDragActive = false;
let navDragMoved = false;
let navDragStartX = 0;
let navDragStartLeft = 0;
let navDragWidth = 0;
let navDragHeight = 0;
let navDragHoverBtn: HTMLButtonElement | null = null;
let navDragJustEnded = false;
let navStretchTimer = 0;

function positionNavPill(btn: HTMLButtonElement | null, instant = false) {
  if (!btn) {
    navPill.style.opacity = '0';
    navPill.style.transform = `translate3d(${navDragStartLeft || 0}px, 5px, 0) scale(0.86)`;
    return;
  }
  const prevReady = navPill.classList.contains('ready');
  if (instant && prevReady) navPill.classList.remove('ready');

  const x = btn.offsetLeft;
  const y = btn.offsetTop;
  const w = btn.offsetWidth;
  const h = btn.offsetHeight;

  const isJump = !instant && navPillInit && prevReady && navPill.style.opacity === '1'
    && Math.abs(x - (Number(navPill.dataset.x) || x)) > w * 1.15;

  navPill.style.width = `${w}px`;
  navPill.style.height = `${h}px`;
  navPill.style.opacity = '1';
  navPill.style.transform = isJump
    ? `translate3d(${x}px, ${y}px, 0) scaleX(1.1) scaleY(0.94)`
    : `translate3d(${x}px, ${y}px, 0) scale(1)`;
  navPill.dataset.x = String(x);
  navDragStartLeft = x;

  if (isJump) {
    clearTimeout(navStretchTimer);
    navStretchTimer = window.setTimeout(() => {
      if (!navDragActive) navPill.style.transform = `translate3d(${btn.offsetLeft}px, ${btn.offsetTop}px, 0) scale(1)`;
    }, 110);
  }
  if (instant && prevReady) {
    void navPill.offsetWidth;
    navPill.classList.add('ready');
  }
}

function syncNavPill(instant = false) {
  if (navDragActive) return;
  const activeBtn = tabsNav.querySelector<HTMLButtonElement>(`button[data-id="${tab}"]`);
  positionNavPill(activeBtn, instant || !navPillInit);
  if (!navPillInit && activeBtn) {
    requestAnimationFrame(() => {
      navPillInit = true;
      navPill.classList.add('ready');
      tabsNav.classList.add('pill-ready');
    });
  }
}

for (const [id, label] of [['chat', 'Chat'], ['udhaar', 'Udhaar'], ['budget', 'Budget'], ['stats', 'Stats'], ['notes', 'Notes'], ['more', 'More']]) {
  const b = document.createElement('button');
  const icon: Record<string, string> = { chat: 'M4 5h16v11H9l-5 4z', udhaar: 'M7 8h13l-4-4M17 16H4l4 4', budget: 'M12 3a9 9 0 1 0 9 9h-9z',
    stats: 'M5 20v-7M12 20V4M19 20v-11', more: 'M5 12h.01M12 12h.01M19 12h.01',
    notes: 'M6 3h12v18H6zM9 8h6M9 12h6M9 16h3' };
  b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${icon[id]}"/></svg><span class="nav-label">${label}</span>`;
  b.dataset.id = id;
  b.onclick = () => {
    if (navDragJustEnded) {
      navDragJustEnded = false;
      return;
    }
    tab = id;
    tabsNav.querySelectorAll<HTMLButtonElement>('button').forEach((btn) =>
      btn.setAttribute('aria-current', String(btn.dataset.id === tab ? 'page' : false)));
    syncNavPill();
    render();
  };
  tabsNav.append(b);
}

// Live pill-glide drag/scrub support across the bottom dock
const navButtons = () => [...tabsNav.querySelectorAll<HTMLButtonElement>('button')];
const findTabAt = (clientX: number) => {
  const btns = navButtons();
  const rect = tabsNav.getBoundingClientRect();
  const relX = clientX - rect.left;
  let best: HTMLButtonElement = btns[0];
  let bestDist = Infinity;
  for (const btn of btns) {
    const center = btn.offsetLeft + btn.offsetWidth / 2;
    const d = Math.abs(relX - center);
    if (d < bestDist) {
      bestDist = d;
      best = btn;
    }
  }
  return best;
};

tabsNav.addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return;
  const active = tabsNav.querySelector<HTMLButtonElement>(`button[data-id="${tab}"]`) ?? findTabAt(e.clientX);
  if (!active) return;
  navDragActive = true;
  navDragMoved = false;
  navDragStartX = e.clientX;
  navDragStartLeft = active.offsetLeft;
  navDragWidth = active.offsetWidth;
  navDragHeight = active.offsetHeight;
  navDragHoverBtn = active;
});

window.addEventListener('pointermove', (e) => {
  if (!navDragActive) return;
  const dx = e.clientX - navDragStartX;
  if (!navDragMoved && Math.abs(dx) < 8) return;
  if (!navDragMoved) {
    navDragMoved = true;
    clearTimeout(navStretchTimer);
    navPill.classList.add('dragging');
  }
  const btns = navButtons();
  const minX = btns[0].offsetLeft;
  const last = btns[btns.length - 1];
  const maxX = last.offsetLeft + last.offsetWidth - navDragWidth;
  const clamped = Math.max(minX, Math.min(maxX, navDragStartLeft + dx));
  const y = btns[0].offsetTop;
  navPill.style.width = `${navDragWidth}px`;
  navPill.style.height = `${navDragHeight}px`;
  navPill.style.opacity = '1';
  navPill.style.transform = `translate3d(${clamped}px, ${y}px, 0) scaleX(1.06) scaleY(1.03)`;
  const hovered = findTabAt(e.clientX);
  if (hovered !== navDragHoverBtn) {
    navDragHoverBtn = hovered;
    btns.forEach((btn) => btn.setAttribute('aria-current', String(btn === hovered ? 'page' : false)));
  }
}, { passive: true });

const finishNavDrag = () => {
  if (!navDragActive) return;
  navDragActive = false;
  navPill.classList.remove('dragging');
  if (navDragMoved) {
    navDragJustEnded = true;
    setTimeout(() => { navDragJustEnded = false; }, 120);
    const target = navDragHoverBtn;
    navDragMoved = false;
    if (target?.dataset.id) {
      const nextTab = target.dataset.id;
      const changed = nextTab !== tab;
      tab = nextTab;
      syncNavPill();
      if (changed) render();
      return;
    }
  }
  syncNavPill();
};
window.addEventListener('pointerup', finishNavDrag);
window.addEventListener('pointercancel', finishNavDrag);

// Keep pill aligned cleanly across resizes and compact dock transitions
const navResizeObserver = new ResizeObserver(() => {
  if (navPillInit && !navDragActive) syncNavPill(true);
});
navResizeObserver.observe(tabsNav);
tabsNav.addEventListener('transitionend', (e) => {
  if (e.target === tabsNav && (e.propertyName === 'max-width' || e.propertyName === 'padding')) {
    syncNavPill(true);
  }
});

/* Shrinking Instagram / Apple Photos style bottom dock on scroll & text input focus */
let lastScroll = 0;
$<HTMLElement>('screen').addEventListener('scroll', () => {
  const s = $<HTMLElement>('screen');
  const cur = s.scrollTop;
  if (cur > lastScroll + 8 && cur > 40) tabsNav.classList.add('compact');
  else if (cur < lastScroll - 8 || cur <= 16) tabsNav.classList.remove('compact');
  lastScroll = cur;
}, { passive: true });
document.addEventListener('focusin', (e) => {
  const el = e.target as HTMLElement | null;
  if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') && (el as HTMLInputElement).type !== 'checkbox' && (el as HTMLInputElement).type !== 'range') {
    tabsNav.classList.add('compact');
  }
});
document.addEventListener('focusout', () => {
  setTimeout(() => {
    const active = document.activeElement as HTMLElement | null;
    if (!active || (active.tagName !== 'INPUT' && active.tagName !== 'TEXTAREA')) {
      tabsNav.classList.remove('compact');
    }
  }, 120);
});

window.addEventListener('unhandledrejection', (e) => toast('Not saved: ' + (e.reason?.message ?? e.reason)));
window.addEventListener('online', () => { retry(); if (tab === 'chat') render(); });
let hiddenAt = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) hiddenAt = Date.now();
  else if (Date.now() - hiddenAt > 30000) unlock();
});
backButton(() => tab === 'chat', () => { tab = 'chat'; render(); }, toast);
const splashStarted = Date.now();
const hideSplash = () => {
  const el = document.getElementById('splash');
  if (!el) return;
  const wait = Math.max(0, 950 - (Date.now() - splashStarted));
  setTimeout(() => {
    el.classList.add('hide');
    setTimeout(() => el.remove(), 420);
  }, wait);
};
Promise.all([
  unlock().then(openDb),
  loadChatBgImage().then((u) => { chatBgUrl = u; }),
])
  .then(render)
  .catch((e) => ($<HTMLElement>('screen').textContent = 'Database could not open: ' + e.message))
  .finally(hideSplash);
