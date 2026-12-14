// In-app replacements for the system alert, confirm and prompt boxes.
function box(message: string, buttons: string[], value?: string): Promise<string | null> {
  return new Promise((done) => {
    const d = document.createElement('dialog');
    d.innerHTML = `<p></p>${value === undefined ? '' : '<input>'}<menu>${buttons.map((b) => `<button>${b}</button>`).join('')}</menu>`;
    d.querySelector('p')!.textContent = message;
    const input = d.querySelector('input');
    if (input) input.value = value!;
    const close = (result: string | null) => { d.remove(); done(result); };
    d.querySelectorAll('button').forEach((b, i) =>
      (b.onclick = () => close(i === buttons.length - 1 ? input?.value ?? 'yes' : null)));
    d.oncancel = () => close(null);
    document.body.append(d);
    d.showModal();
  });
}
export const uiSay = (m: string) => box(m, ['OK']).then(() => undefined);
export const uiConfirm = (m: string) => box(m, ['Cancel', 'Yes']).then((r) => r !== null);
export const uiPrompt = (m: string, value = '') => box(m, ['Cancel', 'Save'], value);
export const spentLabel: Record<string, string> = { expense: 'Spent from', fee: 'Paid from', income: 'Received in',
  refund: 'Refunded to', transfer: 'From', correction: 'Account', lend: 'Given from', receive: 'Received in',
  borrow: 'Received in', repay: 'Paid from' };
