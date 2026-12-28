// Track the most recent interaction target so every popup/menu grows from its trigger button.
type OriginRect = { left: number; top: number; width: number; height: number };
let lastOriginRect: OriginRect | null = null;
let lastOriginAt = 0;

const reducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

const toRect = (el?: Element | OriginRect | null): OriginRect | null => {
  if (!el) return null;
  if ('getBoundingClientRect' in el) {
    const r = el.getBoundingClientRect();
    if (r.width === 0 && r.height === 0) return null;
    return { left: r.left, top: r.top, width: r.width, height: r.height };
  }
  return el;
};

export function setPopupOrigin(target: Element | OriginRect | null) {
  const r = toRect(target);
  if (!r) return;
  lastOriginRect = r;
  lastOriginAt = performance.now();
}

function getFreshOrigin(explicit?: Element | OriginRect | null): OriginRect | null {
  const direct = toRect(explicit);
  if (direct) return direct;
  if (lastOriginRect && performance.now() - lastOriginAt < 700) return lastOriginRect;
  return null;
}

function computeOriginVars(surface: HTMLElement, origin: OriginRect | null) {
  if (!origin) {
    return { dx: 0, dy: 28, sx: 0.9, sy: 0.9, tx: '50%', ty: '50%' };
  }
  const s = surface.getBoundingClientRect();
  if (s.width === 0 || s.height === 0) {
    return { dx: 0, dy: 24, sx: 0.9, sy: 0.9, tx: '50%', ty: '50%' };
  }
  const ocx = origin.left + origin.width / 2;
  const ocy = origin.top + origin.height / 2;
  const scx = s.left + s.width / 2;
  const scy = s.top + s.height / 2;
  const isFullOverlay = surface.classList.contains('overlay');
  const dx = Math.round(ocx - scx);
  const dy = Math.round(ocy - scy);
  const tx = `${Math.max(0, Math.min(100, Math.round(((ocx - s.left) / s.width) * 100)))}%`;
  const ty = `${Math.max(0, Math.min(100, Math.round(((ocy - s.top) / s.height) * 100)))}%`;
  const sx = isFullOverlay ? 0.88 : Math.max(0.24, Math.min(0.65, origin.width / s.width));
  const sy = isFullOverlay ? 0.88 : Math.max(0.22, Math.min(0.65, origin.height / s.height));
  return { dx, dy, sx, sy, tx, ty };
}

const originMap = new WeakMap<HTMLElement, OriginRect | null>();

export function animateOriginOpen(surface: HTMLElement, explicitOrigin?: Element | OriginRect | null) {
  const origin = getFreshOrigin(explicitOrigin);
  originMap.set(surface, origin);
  if (reducedMotion()) return;
  const isFull = surface.classList.contains('overlay');
  const { dx, dy, sx, sy, tx, ty } = computeOriginVars(surface, origin);
  surface.style.transformOrigin = isFull ? `${tx} ${ty}` : 'center center';
  const fromTransform = isFull
    ? `scale(${sx}, ${sy})`
    : `translate3d(${dx}px, ${dy}px, 0) scale(${sx}, ${sy})`;
  surface.animate(
    [
      { opacity: isFull ? 0.35 : 0, transform: fromTransform },
      { opacity: 1, transform: 'translate3d(0, 0, 0) scale(1, 1)' },
    ],
    {
      duration: isFull ? 280 : 300,
      easing: 'cubic-bezier(0.22, 1.18, 0.36, 1)',
      fill: 'none',
    },
  );
}

export function animateOriginClose(
  surface: HTMLElement,
  done: () => void,
  backdrop?: HTMLElement | null,
) {
  if (surface.dataset.closing === '1') return;
  surface.dataset.closing = '1';
  if (reducedMotion()) {
    done();
    return;
  }
  const isFull = surface.classList.contains('overlay');
  const origin = originMap.get(surface) ?? null;
  const { dx, dy, sx, sy, tx, ty } = computeOriginVars(surface, origin);
  surface.style.transformOrigin = isFull ? `${tx} ${ty}` : 'center center';
  const toTransform = isFull
    ? `scale(${sx}, ${sy})`
    : `translate3d(${dx}px, ${dy}px, 0) scale(${sx}, ${sy})`;
  backdrop?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, easing: 'ease-out', fill: 'forwards' });
  const anim = surface.animate(
    [
      { opacity: 1, transform: 'translate3d(0, 0, 0) scale(1, 1)' },
      { opacity: 0, transform: toTransform },
    ],
    {
      duration: isFull ? 170 : 160,
      easing: 'cubic-bezier(0.4, 0, 1, 1)',
      fill: 'forwards',
    },
  );
  anim.onfinish = () => done();
  anim.oncancel = () => done();
}

// In-app replacements for the system alert, confirm and prompt boxes.
function box(message: string, buttons: string[], value?: string, code?: string): Promise<string | null> {
  return new Promise((done) => {
    const d = document.createElement('dialog');
    d.setAttribute('aria-modal', 'true');
    d.innerHTML = `<p></p>${code ? '<code class="code-text"></code>' : ''}${value === undefined ? '' : '<input>'}<menu>${buttons.map((b, i) =>
      `<button type="button" class="${i === buttons.length - 1 ? 'primary' : ''}">${b}</button>`).join('')}</menu>`;
    d.querySelector('p')!.textContent = message;
    if (code) d.querySelector('code')!.textContent = code;
    const input = d.querySelector('input');
    const btns = d.querySelectorAll('button');
    if (input) input.value = value!;
    const close = (result: string | null) => {
      animateOriginClose(d, () => {
        d.remove();
        done(result);
      });
    };
    btns.forEach((b, i) => (b.onclick = () => close(i === buttons.length - 1 ? input?.value ?? 'yes' : null)));
    if (input) {
      input.onkeydown = (e) => {
        if (e.key === 'Enter') { e.preventDefault(); close(input.value); }
      };
    }
    d.oncancel = (e) => { e.preventDefault(); close(null); };
    document.body.append(d);
    d.showModal();
    animateOriginOpen(d);
    if (input) { input.focus(); input.select(); }
    else btns[btns.length - 1]?.focus();
  });
}

export function attachOverlayDismiss(view: HTMLElement, onClose?: () => void) {
  view.setAttribute('role', 'dialog');
  view.setAttribute('aria-modal', 'true');
  const close = () => {
    window.removeEventListener('keydown', onKey);
    const surface = view.querySelector<HTMLElement>('.sel-sheet, .ctx-menu') ?? view;
    const backdrop = surface !== view ? view : null;
    animateOriginClose(surface, () => {
      onClose?.();
      view.remove();
    }, backdrop);
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && view.isConnected && !document.querySelector('dialog[open]')) {
      e.preventDefault();
      close();
    }
  };
  window.addEventListener('keydown', onKey);
  return close;
}

export const uiSay = (m: string) => box(m, ['OK']).then(() => undefined);
export const uiSayCode = (m: string, code: string) => box(m, ['OK'], undefined, code).then(() => undefined);
export const uiConfirm = (m: string) => box(m, ['Cancel', 'Yes']).then((r) => r !== null);
export const uiPrompt = (m: string, value = '') => box(m, ['Cancel', 'Save'], value);
export const spentLabel: Record<string, string> = { expense: 'Spent from', fee: 'Paid from', income: 'Received in',
  refund: 'Refunded to', transfer: 'From', correction: 'Account', lend: 'Given from', receive: 'Received in',
  borrow: 'Received in', repay: 'Paid from' };
export type Tone = 'pos' | 'neg' | 'warn' | 'info' | 'vault' | '';
export const entryTone = (type: string): Tone =>
  ['income', 'refund', 'receive'].includes(type) ? 'pos'
    : ['expense', 'fee', 'borrow'].includes(type) ? 'neg'
    : ['lend', 'repay'].includes(type) ? 'warn'
    : type === 'transfer' ? 'info'
    : '';
export const accTone = (name: string, balance: number): Tone =>
  balance < 0 ? 'neg'
    : /emergency|saving|vault|reserve/i.test(name) ? 'vault'
    : /bank|card|jazz|easypaisa|sadapay|nayapay|raast/i.test(name) ? 'info'
    : 'pos';

// Global frosted-glass picker sheet replacing the native OS <select> popup everywhere.
function getSelectTitle(sel: HTMLSelectElement): string {
  const aria = sel.getAttribute('aria-label')?.trim();
  if (aria) return aria;
  const label = sel.closest('label');
  if (label) {
    const clone = label.cloneNode(true) as HTMLElement;
    clone.querySelectorAll('select, input, textarea, button, small').forEach((n) => n.remove());
    const text = clone.textContent?.replace(/\s+/g, ' ').trim();
    if (text) return text;
  }
  return 'Choose option';
}

function openSelectSheet(sel: HTMLSelectElement) {
  if (document.querySelector('.sel-backdrop')) return;
  const title = getSelectTitle(sel);
  const backdrop = document.createElement('div');
  backdrop.className = 'sel-backdrop';
  const sheet = document.createElement('div');
  sheet.className = 'sel-sheet';
  sheet.setAttribute('role', 'listbox');
  sheet.setAttribute('aria-label', title);

  const head = document.createElement('div');
  head.className = 'sel-head';
  const heading = document.createElement('b');
  heading.textContent = title;
  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'sel-close';
  closeBtn.setAttribute('aria-label', 'Close');
  closeBtn.textContent = '✕';
  head.append(heading, closeBtn);

  const list = document.createElement('div');
  list.className = 'sel-list';

  let activeBtn: HTMLButtonElement | null = null;
  for (const opt of Array.from(sel.options)) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'sel-opt';
    btn.setAttribute('role', 'option');
    const isSel = opt.selected;
    btn.setAttribute('aria-selected', String(isSel));
    btn.disabled = opt.disabled;
    if (isSel) {
      btn.classList.add('active');
      activeBtn = btn;
    }
    const lbl = document.createElement('span');
    lbl.textContent = opt.textContent ?? opt.value;
    btn.append(lbl);
    if (isSel) {
      const check = document.createElement('span');
      check.className = 'sel-check';
      check.setAttribute('aria-hidden', 'true');
      check.textContent = '✓';
      btn.append(check);
    }
    btn.onclick = () => {
      const changed = sel.value !== opt.value;
      sel.value = opt.value;
      close();
      if (changed) {
        sel.dispatchEvent(new Event('input', { bubbles: true }));
        sel.dispatchEvent(new Event('change', { bubbles: true }));
      }
    };
    list.append(btn);
  }

  sheet.append(head, list);
  backdrop.append(sheet);

  const close = attachOverlayDismiss(backdrop);
  closeBtn.onclick = close;
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) close();
  });

  const host = sel.closest('dialog') ?? document.body;
  host.append(backdrop);
  animateOriginOpen(sheet, sel);
  activeBtn?.scrollIntoView({ block: 'center' });
}

let selectsBound = false;
export function initCustomSelects() {
  if (selectsBound) return;
  selectsBound = true;

  // Record the exact trigger button/element on every user click or press.
  const captureOrigin = (e: Event) => {
    const target = e.target as Element | null;
    if (!target || target.classList.contains('sel-backdrop') || target.classList.contains('ctx-backdrop')) return;
    const trigger = target.closest('button, select, a, summary, [role="button"], .done-bar, .bubble.mine, .balances li[data-acc]') ?? target;
    setPopupOrigin(trigger);
  };
  document.addEventListener('pointerdown', captureOrigin, true);
  document.addEventListener('click', captureOrigin, true);

  // Automatically animate every dynamically added .overlay and .ctx-menu from its origin trigger.
  const obs = new MutationObserver((records) => {
    for (const rec of records) {
      for (const node of Array.from(rec.addedNodes)) {
        if (!(node instanceof HTMLElement)) continue;
        if (node.classList.contains('overlay')) {
          animateOriginOpen(node);
        } else if (node.classList.contains('ctx-backdrop')) {
          const menu = node.querySelector<HTMLElement>('.ctx-menu');
          if (menu) animateOriginOpen(menu);
        }
      }
    }
  });
  obs.observe(document.body, { childList: true });

  const shouldIntercept = (t: EventTarget | null): HTMLSelectElement | null => {
    if (!(t instanceof HTMLSelectElement)) return null;
    if (t.disabled || t.multiple || t.size > 1) return null;
    return t;
  };
  document.addEventListener('mousedown', (e) => {
    const sel = shouldIntercept(e.target);
    if (!sel) return;
    e.preventDefault();
    e.stopPropagation();
    setPopupOrigin(sel);
    sel.blur();
    openSelectSheet(sel);
  }, true);
  document.addEventListener('click', (e) => {
    const sel = shouldIntercept(e.target);
    if (!sel) return;
    e.preventDefault();
    e.stopPropagation();
    setPopupOrigin(sel);
    if (!document.querySelector('.sel-backdrop')) openSelectSheet(sel);
  }, true);
  document.addEventListener('keydown', (e) => {
    const sel = shouldIntercept(e.target);
    if (!sel) return;
    if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      setPopupOrigin(sel);
      openSelectSheet(sel);
    }
  }, true);
}

