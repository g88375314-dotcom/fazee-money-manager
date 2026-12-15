import { Capacitor } from '@capacitor/core';
import { uiSay, uiConfirm } from './ui';
import * as XLSX from 'xlsx';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { SecureStorage } from '@aparajita/capacitor-secure-storage';
import { BiometricAuth } from '@aparajita/capacitor-biometric-auth';
import { all, run, setting } from './db';

/* Receipts: stored compressed in the database, so backups include them. */
export function attachReceipt(tx: number, done: () => void) {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'image/*';
  input.onchange = async () => {
    const image = await createImageBitmap(input.files![0]);
    const scale = Math.min(1, 1280 / Math.max(image.width, image.height));
    const canvas = document.createElement('canvas');
    canvas.width = image.width * scale;
    canvas.height = image.height * scale;
    canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height);
    await run('INSERT OR REPLACE INTO receipts VALUES(?,?)', [tx, canvas.toDataURL('image/jpeg', 0.7)]);
    done();
  };
  input.click();
}

export async function viewReceipt(tx: number, changed: () => void) {
  const [r] = await all('SELECT data FROM receipts WHERE tx=?', [tx]);
  if (!r) return attachReceipt(tx, changed);
  const view = document.createElement('div');
  view.className = 'overlay';
  view.innerHTML = '<img alt="Receipt"><button>Close</button><button>Remove</button>';
  view.querySelector('img')!.src = r.data;
  const [close, remove] = view.querySelectorAll('button');
  close.onclick = () => view.remove();
  remove.onclick = async () => {
    if (!await uiConfirm('Remove this receipt?')) return;
    await run('DELETE FROM receipts WHERE tx=?', [tx]);
    view.remove();
  };
  document.body.append(view);
}

export async function exportExcel(from: string, to: string) {
  const book = XLSX.utils.book_new();
  const sheet = (name: string, rows: any[]) => XLSX.utils.book_append_sheet(book, XLSX.utils.json_to_sheet(rows), name);
  const range = [from || '0000', (to || '9999') + 'T99'];
  const tx = await all(`SELECT t.date AS Date, t.type AS Type, t.amount/100.0 AS Amount, f.name AS "From", d.name AS "To",
    c.name AS Category, p.name AS Person, t.comment AS Comment FROM transactions t
    LEFT JOIN accounts f ON f.id=t.from_acc LEFT JOIN accounts d ON d.id=t.to_acc
    LEFT JOIN categories c ON c.id=t.category_id LEFT JOIN people p ON p.id=t.person_id
    WHERE t.deleted=0 AND t.date BETWEEN ? AND ? ORDER BY t.date`, range);
  sheet('Transactions', tx);
  sheet('Accounts', await all(`SELECT a.name AS Account, a.opening/100.0 AS Opening, (a.opening
    + COALESCE((SELECT SUM(amount) FROM transactions WHERE to_acc=a.id AND deleted=0),0)
    - COALESCE((SELECT SUM(amount) FROM transactions WHERE from_acc=a.id AND deleted=0),0))/100.0 AS "Balance now" FROM accounts a`));
  sheet('Udhaar', await all(`SELECT p.name AS Person, COALESCE(SUM(CASE WHEN t.type IN('lend','repay') THEN t.amount
    ELSE -t.amount END),0)/100.0 AS "Owes me (minus: I owe)" FROM people p
    LEFT JOIN transactions t ON t.person_id=p.id AND t.deleted=0 GROUP BY p.id`));
  sheet('Budgets', await all(`SELECT COALESCE(c.name,'Overall') AS Budget, b.amount/100.0 AS Monthly, b.start AS Start, b.end AS End
    FROM budgets b LEFT JOIN categories c ON c.id=b.category_id`));
  sheet('Monthly Summary', await all(`SELECT substr(date,1,7) AS Month,
    SUM(CASE WHEN type='income' THEN amount ELSE 0 END)/100.0 AS Income,
    SUM(CASE WHEN type IN('expense','fee') THEN amount WHEN type='refund' THEN -amount ELSE 0 END)/100.0 AS Spent
    FROM transactions WHERE deleted=0 AND date BETWEEN ? AND ? GROUP BY 1`, range));
  const filename = `fazee-${new Date().toISOString().slice(0, 10)}.xlsx`;
  if (Capacitor.isNativePlatform()) {
    const { uri } = await Filesystem.writeFile({
      path: filename,
      data: XLSX.write(book, { type: 'base64', bookType: 'xlsx' }), directory: Directory.Cache,
    });
    await Share.share({ title: 'Fazee Excel export', files: [uri] });
  } else {
    XLSX.writeFile(book, filename);
  }
}

export async function backupDue() {
  const last = Number(await setting('last_backup') ?? 0);
  return Date.now() - last > 7 * 86400000 && (await all('SELECT 1 FROM transactions LIMIT 1')).length > 0;
}

/* Lock: only a salted hash of the PIN is kept, outside backups. */
type Lock = { salt: string; pin: string; recovery: string; finger: boolean };
const getLock = async () => (await SecureStorage.get('lock')) as Lock | null;
const hash = async (s: string) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))),
  (b) => b.toString(16).padStart(2, '0')).join('');

export async function unlock() {
  const lock = await getLock();
  if (!lock || document.getElementById('lock')) return;
  const view = document.createElement('div');
  view.id = 'lock';
  view.className = 'overlay';
  view.innerHTML = `<h2>Fazee is locked</h2><input type="password" placeholder="PIN or recovery code">
    <button>Unlock</button>${lock.finger ? '<button>Use fingerprint</button>' : ''}`;
  document.body.append(view);
  return new Promise<void>((open) => {
    const input = view.querySelector('input')!;
    const [ok, finger] = view.querySelectorAll('button');
    let fails = 0;
    const done = () => { view.remove(); open(); };
    ok.onclick = async () => {
      const entered = await hash(lock.salt + input.value.trim());
      if (entered === lock.pin) return done();
      if (entered === lock.recovery) {
        await SecureStorage.remove('lock');
        uiSay('Lock removed. Your data is safe. Set a new PIN in More.');
        return done();
      }
      input.value = '';
      if (++fails >= 5) { ok.disabled = true; setTimeout(() => (ok.disabled = false), 30000); }
    };
    if (finger && Capacitor.isNativePlatform()) {
      finger.onclick = () => BiometricAuth.authenticate({ reason: 'Unlock Fazee', cancelTitle: 'Use PIN' }).then(done, () => {});
      finger.click();
    } else if (finger) {
      finger.remove();
    }
  });
}

export async function safetySettings(screen: HTMLElement, toast: (t: string) => void, refresh: () => Promise<void>) {
  const lock = await getLock();
  screen.insertAdjacentHTML('beforeend', `<details class="card" data-tone="pos"><summary>Excel export</summary>
    <label>From<input type="date" id="xfrom"></label><label>To<input type="date" id="xto"></label>
    <small>Leave empty for everything. The range applies to Transactions and Monthly Summary.</small>
    <div class="actions"><button class="primary" id="excel">Export</button></div></details>
    <details class="card" data-tone="warn"><summary>App lock (${lock ? 'on' : 'off'})</summary>
    ${lock ? '<div class="actions"><button id="nolock">Turn lock off</button></div>' : `<label>New PIN (4 or more digits)<input id="pin" type="password" inputmode="numeric"></label>
    ${Capacitor.isNativePlatform() ? '<label>Fingerprint<select id="finger"><option value="">No</option><option value="1">Yes</option></select></label>' : '<input type="hidden" id="finger" value="">'}
    <div class="actions"><button class="primary" id="setlock">Turn lock on</button></div>`}</details>`);
  const el = (id: string) => screen.querySelector<HTMLInputElement>('#' + id)!;
  el('excel').onclick = () => exportExcel(el('xfrom').value, el('xto').value).catch((e) => toast('Export not shared: ' + e.message));
  if (lock) {
    el('nolock').onclick = async () => {
      await unlock(); // confirm the owner first
      await SecureStorage.remove('lock');
      await refresh();
    };
  } else {
    el('setlock').onclick = async () => {
      const pin = el('pin').value;
      if (!/^\d{4,}$/.test(pin)) return toast('Use at least 4 digits.');
      const salt = crypto.randomUUID();
      const code = crypto.randomUUID().slice(0, 8);
      await uiSay(`Write down this recovery code. It is shown only once:\n\n${code}`);
      if (!await uiConfirm('Have you written it down?')) return;
      await SecureStorage.set('lock', { salt, pin: await hash(salt + pin), recovery: await hash(salt + code), finger: !!el('finger').value });
      await refresh();
    };
  }
}
