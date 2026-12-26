// In-app replacements for the system alert, confirm and prompt boxes.
function box(message: string, buttons: string[], value?: string): Promise<string | null> {
  return new Promise((done) => {
    const d = document.createElement('dialog');
    d.setAttribute('aria-modal', 'true');
    d.innerHTML = `<p></p>${value === undefined ? '' : '<input>'}<menu>${buttons.map((b, i) =>
      `<button type="button" class="${i === buttons.length - 1 ? 'primary' : ''}">${b}</button>`).join('')}</menu>`;
    d.querySelector('p')!.textContent = message;
    const input = d.querySelector('input');
    const btns = d.querySelectorAll('button');
    if (input) input.value = value!;
    const close = (result: string | null) => { d.remove(); done(result); };
    btns.forEach((b, i) => (b.onclick = () => close(i === buttons.length - 1 ? input?.value ?? 'yes' : null)));
    if (input) {
      input.onkeydown = (e) => {
        if (e.key === 'Enter') { e.preventDefault(); close(input.value); }
      };
    }
    d.oncancel = (e) => { e.preventDefault(); close(null); };
    document.body.append(d);
    d.showModal();
    if (input) { input.focus(); input.select(); }
    else btns[btns.length - 1]?.focus();
  });
}

export function attachOverlayDismiss(view: HTMLElement, onClose?: () => void) {
  view.setAttribute('role', 'dialog');
  view.setAttribute('aria-modal', 'true');
  const close = () => {
    window.removeEventListener('keydown', onKey);
    onClose?.();
    view.remove();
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

  const close = attachOverlayDismiss(backdrop, () => backdrop.remove());
  closeBtn.onclick = close;
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) close();
  });

  const host = sel.closest('dialog') ?? document.body;
  host.append(backdrop);
  activeBtn?.scrollIntoView({ block: 'center' });
}

let selectsBound = false;
export function initCustomSelects() {
  if (selectsBound) return;
  selectsBound = true;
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
    sel.blur();
    openSelectSheet(sel);
  }, true);
  document.addEventListener('click', (e) => {
    const sel = shouldIntercept(e.target);
    if (!sel) return;
    e.preventDefault();
    e.stopPropagation();
    if (!document.querySelector('.sel-backdrop')) openSelectSheet(sel);
  }, true);
  document.addEventListener('keydown', (e) => {
    const sel = shouldIntercept(e.target);
    if (!sel) return;
    if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      openSelectSheet(sel);
    }
  }, true);
}

