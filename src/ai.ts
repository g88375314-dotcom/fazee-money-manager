import { CapacitorHttp } from '@capacitor/core';
import { SecureStorage } from '@aparajita/capacitor-secure-storage';
import { all, run } from './db';
import { Item, parse } from './parser';
import { translate } from './words';
import { parseUdhaar } from './udhaar';

// Settings and key stay in Android secure storage: never in the database or backups.
type Config = { on: boolean; url: string; model: string; key: string };
const DEFAULT: Config = { on: false, url: 'https://generativelanguage.googleapis.com/v1beta/openai', model: '', key: '' };
const config = async () => ({ ...DEFAULT, ...((await SecureStorage.get('ai')) as Partial<Config> | null) });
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

async function ask(c: Config, system: string, user: string) {
  const r = await CapacitorHttp.post({
    url: c.url.replace(/\/+$/, '') + '/chat/completions',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${c.key}` },
    data: { model: c.model, messages: [{ role: 'system', content: system }, { role: 'user', content: user }] },
    connectTimeout: 15000, readTimeout: 45000,
  });
  if (r.status !== 200) throw new Error(`Request failed (${r.status}). Check the key and model name.`);
  const text: string = r.data.choices[0].message.content;
  return JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1));
}

function validate(data: any, created: string): Item[] {
  const types = ['expense', 'income', 'transfer', 'refund', 'fee', 'lend', 'receive', 'borrow', 'repay'];
  return (Array.isArray(data.items) ? data.items : []).map((x: any): Item => {
    const udhaar = ['lend', 'receive', 'borrow', 'repay'].includes(x.type);
    if (!types.includes(x.type) || !(Number(x.amount) > 0) || (udhaar && !x.person)) throw new Error('AI reply was not usable.');
    const d = new Date(created);
    d.setDate(d.getDate() - Math.min(365, Math.max(0, Math.round(Number(x.days_ago) || 0))));
    const day = new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    return {
      type: x.type, amount: Math.round(Number(x.amount) * 100),
      acc: [1, 2, 3].includes(x.account) ? x.account : 1, to: [1, 2, 3].includes(x.to) ? x.to : 2,
      category: String(x.category ?? '').slice(0, 30), comment: String(x.comment ?? '').slice(0, 200),
      date: day + created.slice(10), ...(udhaar ? { person: String(x.person).slice(0, 40) } : {}),
    };
  });
}

export async function readPending(today: string): Promise<boolean> {
  const c = await config();
  if (busy || !c.on || !c.key || !c.model || !navigator.onLine) return false;
  busy = true;
  let changed = false;
  try {
    const words = await all('SELECT * FROM dictionary');
    const cats = (await all('SELECT name FROM categories WHERE hidden=0')).map((r) => r.name);
    const learned = Object.fromEntries((await all('SELECT * FROM learned')).map((r) => [r.word, r.category]));
    for (const m of await all("SELECT * FROM messages WHERE status IN('pending','question') AND ai IS NULL")) {
      if (tried.has(m.id)) continue;
      let result: unknown;
      if (m.status === 'question') {
        if (localQuery(m.text, today)) continue;
        tried.add(m.id);
        const q = await ask(c, `Turn a spending question into JSON {"term": category or keyword or "", "from": "YYYY-MM-DD", "to": "YYYY-MM-DD"}. Today is ${today}. Categories: ${cats}. JSON only.`, m.text);
        result = { term: String(q.term ?? ''), from: String(q.from), to: String(q.to) };
      } else {
        const u = await parseUdhaar(translate(m.text, words), m.created);
        const r = parse(translate(m.text, words), m.created, learned, cats);
        if (u || (r.items.length && r.items.every((i) => i.type))) continue;
        tried.add(m.id);
        result = validate(await ask(c, `Read a money note in English or Roman Urdu. Reply with JSON only: {"items":[{"type":"expense|income|transfer|refund|fee|lend|receive|borrow|repay","amount":number,"account":1|2|3,"to":1|2|3,"category":string,"comment":string,"person":string,"days_ago":number}]}. Accounts: 1 Bank (default), 2 Cash, 3 Emergency Fund. "to" is only for transfers. lend = I gave a loan, receive = they paid me back, borrow = I took a loan, repay = I paid back. Categories: ${cats}. Never invent an amount; if unsure return {"items":[]}.`, m.text), m.created);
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
  screen.insertAdjacentHTML('beforeend', `<details class="card"><summary>AI (${c.on ? 'on' : 'off'})</summary>
    <small>When on, unclear messages, their date and your category names are sent to the provider. Balances and history are not sent.</small>
    <label>Use AI<select id="aion"><option value="">No</option><option value="1" ${c.on ? 'selected' : ''}>Yes</option></select></label>
    <label>API address<input id="aiurl"></label><label>Model name<input id="aimodel" placeholder="From your provider's list"></label>
    <label>API key<input id="aikey" type="password" placeholder="${c.key ? 'Saved. Leave empty to keep it' : 'Paste key'}"></label>
    <button class="primary" id="aisave">Save AI settings</button></details>`);
  const el = (id: string) => screen.querySelector<HTMLInputElement>('#' + id)!;
  el('aiurl').value = c.url;
  el('aimodel').value = c.model;
  el('aisave').onclick = async () => {
    const url = el('aiurl').value.trim();
    if (!url.startsWith('https://')) return done('The address must start with https://');
    await SecureStorage.set('ai', { on: !!el('aion').value, url, model: el('aimodel').value.trim(), key: el('aikey').value.trim() || c.key });
    el('aikey').value = '';
    retry();
    done('AI settings saved');
  };
}
