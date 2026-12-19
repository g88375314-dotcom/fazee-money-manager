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
