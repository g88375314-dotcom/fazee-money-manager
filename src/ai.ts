import { SecureStorage } from '@aparajita/capacitor-secure-storage';
import { all, run } from './db';
import { Item, parse } from './parser';
import { translate } from './words';
import { parseUdhaar } from './udhaar';
import { isIsoDatePrefix } from './utils';

type Config = { on: boolean };
const config = async (): Promise<Config> => ({
  on: Boolean(((await SecureStorage.get('ai')) as Partial<Config> | null)?.on),
});

export let aiError = '';
const tried = new Set<number>();
let busy = false;
export const retry = () => { tried.clear(); aiError = ''; };

export type Query = { term: string; from: string; to: string };
export function localQuery(text: string, today: string): Query | null {
  const m = text.toLowerCase().match(/^(?:how much (?:did i spend|have i spent)?|kitna kharch)\s*(?:on |for )?([a-z ]*?)\s*(today|this month|last month|this year)?\s*\??$/);
  if (!m) return null;
  const [y, mo] = [Number(today.slice(0, 4)), Number(today.slice(5, 7))];
  const prev = mo === 1 ? `${y - 1}-12` : `${y}-${String(mo - 1).padStart(2, '0')}`;
  const when = m[2] === 'today' ? today : m[2] === 'last month' ? prev : m[2] === 'this year' ? String(y) : today.slice(0, 7);
  return { term: m[1].trim(), from: when, to: when };
}
export const isQuestion = (t: string) => /\?\s*$|^(how much|kitna)\b/i.test(t);

async function askServer(payload: Record<string, unknown>) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 20000);
  try {
    const r = await fetch('/api/ai', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: ctrl.signal,
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(data.error || `AI request failed (${r.status}).`);
    return data;
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw new Error('Request timed out. Please try again.');
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

function validate(data: any, created: string, accIds: number[]): Item[] {
  const types = ['expense', 'income', 'transfer', 'refund', 'fee', 'lend', 'receive', 'borrow', 'repay'];
  return (Array.isArray(data.items) ? data.items : []).map((x: any): Item => {
    const udhaar = ['lend', 'receive', 'borrow', 'repay'].includes(x.type);
    if (!types.includes(x.type) || !(Number(x.amount) > 0) || (udhaar && !x.person)) throw new Error('AI reply was not usable.');
    const d = new Date(created);
    d.setDate(d.getDate() - Math.min(365, Math.max(0, Math.round(Number(x.days_ago) || 0))));
    const day = new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    return {
      type: x.type, amount: Math.round(Number(x.amount) * 100),
      acc: accIds.includes(x.account) ? x.account : 1, to: accIds.includes(x.to) ? x.to : 2,
      category: String(x.category ?? '').slice(0, 30), comment: String(x.comment ?? '').slice(0, 200),
      date: day + created.slice(10), ...(udhaar ? { person: String(x.person).slice(0, 40) } : {}),
    };
  });
}

export async function readPending(today: string): Promise<boolean> {
  const c = await config();
  if (busy || !c.on || !navigator.onLine) return false;
  busy = true;
  let changed = false;
  try {
    const words = await all('SELECT * FROM dictionary');
    const cats = (await all('SELECT name FROM categories WHERE hidden=0')).map((r) => r.name);
    const accs = await all('SELECT id, name FROM accounts WHERE COALESCE(hidden,0)=0 ORDER BY id');
    const accIds = accs.map((a) => a.id);
    const learned = Object.fromEntries((await all('SELECT * FROM learned')).map((r) => [r.word, r.category]));
    for (const m of await all("SELECT * FROM messages WHERE status IN('pending','question') AND ai IS NULL")) {
      if (tried.has(m.id)) continue;
      let result: unknown;
      if (m.status === 'question') {
        if (localQuery(m.text, today)) continue;
        tried.add(m.id);
        const q = await askServer({ mode: 'question', text: m.text, today, categories: cats });
        const from = isIsoDatePrefix(q.from) ? q.from : today.slice(0, 7);
        const to = isIsoDatePrefix(q.to) ? q.to : from;
        result = { term: String(q.term ?? '').slice(0, 60), from, to };
      } else {
        const u = await parseUdhaar(translate(m.text, words), m.created);
        const r = parse(translate(m.text, words), m.created, learned, cats);
        if (u || (r.items.length && r.items.every((i) => i.type))) continue;
        tried.add(m.id);
        result = validate(
          await askServer({ mode: 'parse', text: m.text, today, categories: cats, accounts: accs }),
          m.created,
          accIds,
        );
        if (!(result as Item[]).length) continue;
      }
      await run('UPDATE messages SET ai=? WHERE id=?', [JSON.stringify(result), m.id]);
      changed = true;
    }
    return changed;
  } catch (e) {
    aiError = 'AI: ' + (e as Error).message;
    return true;
  } finally {
    busy = false;
  }
}

export async function aiSettings(screen: HTMLElement, done: (t: string) => void) {
  const c = await config();
  screen.insertAdjacentHTML('beforeend', `<details class="card" data-tone="info"><summary><span>AI Assistant</span><small id="aistate">${c.on ? 'On' : 'Off'}</small></summary>
    <small>When turned on, unclear notes and spending questions are parsed automatically using AI.</small>
    <label class="toggle-row">
      <span>Enable AI parsing</span>
      <input type="checkbox" class="switch" id="aion" ${c.on ? 'checked' : ''}>
    </label>
  </details>`);
  const toggle = screen.querySelector<HTMLInputElement>('#aion')!;
  const stateLabel = screen.querySelector<HTMLElement>('#aistate')!;
  toggle.onchange = async () => {
    const on = toggle.checked;
    await SecureStorage.set('ai', { on });
    stateLabel.textContent = on ? 'On' : 'Off';
    retry();
    done(on ? 'AI is now on' : 'AI is now off');
  };
}
