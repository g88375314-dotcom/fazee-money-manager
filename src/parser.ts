export type Item = {
  type: string;
  amount: number;
  acc: number;
  to: number;
  category: string;
  comment: string;
  date: string;
  person?: string;
  newAccount?: string;
};
export type Result = { items: Item[]; why?: string };

export const CATS: [string, RegExp][] = [
  ['Food', /\b(food|lunch|dinner|breakfast|chai|tea|coffee|grocer\w*|khana|roti|sabzi|burger|pizza|biryani)\b/i],
  ['Transport', /\b(petrol|fuel|diesel|rickshaw|bus|taxi|fare|kiraya|uber|indrive|careem)\b/i],
  ['Repairs', /\b(repair\w*|mechanic|marammat|service)\b/i],
  ['Bills', /\b(bill|bijli|electric\w*|gas|internet|wifi|recharge|load|rent|water|utility)\b/i],
  ['Shopping', /\b(cloth\w*|kapr\w*|shoes|shopping|daraz|amazon|mall)\b/i],
  ['Health', /\b(medicine|doctor|dawai?|hospital|pharmacy|clinic|test)\b/i],
  ['Education', /\b(school|college|tuition|fees|book\w*|course)\b/i],
];

export const SUGGESTED_CATEGORIES: { name: string; kind: 'expense' | 'income'; parent?: string }[] = [
  { name: 'Groceries', kind: 'expense', parent: 'Food' },
  { name: 'Dining Out', kind: 'expense', parent: 'Food' },
  { name: 'Tea & Coffee', kind: 'expense', parent: 'Food' },
  { name: 'Fuel', kind: 'expense', parent: 'Transport' },
  { name: 'Ride Share', kind: 'expense', parent: 'Transport' },
  { name: 'Electricity', kind: 'expense', parent: 'Bills' },
  { name: 'Internet', kind: 'expense', parent: 'Bills' },
  { name: 'Mobile Load', kind: 'expense', parent: 'Bills' },
  { name: 'Rent', kind: 'expense', parent: 'Bills' },
  { name: 'Medicine', kind: 'expense', parent: 'Health' },
  { name: 'Clothing', kind: 'expense', parent: 'Shopping' },
  { name: 'Education', kind: 'expense' },
  { name: 'Subscriptions', kind: 'expense' },
  { name: 'Maintenance', kind: 'expense' },
  { name: 'Entertainment', kind: 'expense' },
  { name: 'Charity', kind: 'expense' },
  { name: 'Freelance', kind: 'income' },
  { name: 'Bonus', kind: 'income' },
];

const MONTHS = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');
const DAYS = 'sunday monday tuesday wednesday thursday friday saturday'.split(' ');
const pad = (n: number) => String(n).padStart(2, '0');

const KNOWN_ACRONYMS = new Set(['ubl', 'hbl', 'mcb', 'abl', 'nbp', 'bop', 'scb', 'fbl', 'bahl', 'jsb', 'atm', 'bok', 'bip', 'dib', 'mib']);
const IGNORE_ACC_WORDS = new Set([
  'my', 'the', 'a', 'an', 'this', 'that', 'his', 'her', 'their', 'our', 'new', 'old', 'main', 'saving', 'savings',
  'bank', 'cash', 'naqd', 'emergency', 'fund', 'account', 'acc', 'ac', 'wallet', 'card', 'credit', 'debit',
  'petrol', 'fuel', 'food', 'lunch', 'dinner', 'chai', 'tea', 'bill', 'rent', 'salary', 'income', 'gift',
  'expense', 'transfer', 'payment', 'paid', 'spent', 'received', 'deposit', 'from', 'into', 'in', 'to', 'via', 'rs', 'pkr',
  'yesterday', 'today', 'tomorrow', 'kal', 'parson',
]);

export function formatAccountName(raw: string): string {
  return raw.trim().split(/\s+/).map((w) => {
    const low = w.toLowerCase();
    if (KNOWN_ACRONYMS.has(low) || (w.length <= 4 && /^[a-z]+$/i.test(w) && low !== 'jazz' && low !== 'naya' && low !== 'sada' && low !== 'easy' && low !== 'silk')) {
      return low.length <= 3 ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1).toLowerCase();
    }
    if (low === 'easypaisa') return 'Easypaisa';
    if (low === 'jazzcash') return 'JazzCash';
    if (low === 'sadapay') return 'SadaPay';
    if (low === 'nayapay') return 'NayaPay';
    return w[0].toUpperCase() + w.slice(1).toLowerCase();
  }).join(' ');
}

export function takeDate(text: string, created: string): [string, string] {
  const d = new Date(created);
  let m: RegExpMatchArray | null;
  const month = /\b(\d{1,2})\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b/i;
  const last = new RegExp(`\\blast\\s+(${DAYS.join('|')})\\b`, 'i');
  if ((m = text.match(month))) {
    d.setMonth(MONTHS.indexOf(m[2].toLowerCase()), Number(m[1]));
    if (d > new Date(created)) d.setFullYear(d.getFullYear() - 1);
  } else if ((m = text.match(last))) {
    d.setDate(d.getDate() - ((d.getDay() - DAYS.indexOf(m[1].toLowerCase()) + 7) % 7 || 7));
  } else if ((m = text.match(/\b(yesterday|kal)\b/i))) d.setDate(d.getDate() - 1);
  else if ((m = text.match(/\bparson?\b/i))) d.setDate(d.getDate() - 2);
  if (!m) return [text, created];
  return [text.replace(m[0], ''), `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${created.slice(11)}`];
}

let custom: { id: number; name: string }[] = [];
export const setAccounts = (rows: { id: number; name: string }[]) =>
  (custom = [...rows].sort((a, b) => b.name.length - a.name.length));

export function detectNewAccount(text: string, existingNames: string[] = custom.map((a) => a.name)): string | null {
  const patterns = [
    /\b(?:in|into|from|to|via|using|through)\s+(?:my\s+)?([a-z][a-z0-9]{1,18})(?:\s+(?:bank|account|acc|a\/c|wallet|card))?\b/gi,
    /\b([a-z][a-z0-9]{1,18})\s+(?:account|acc|a\/c|bank|wallet|card)\b/gi,
  ];
  const existingLow = new Set(existingNames.map((n) => n.toLowerCase()));
  for (let pi = 0; pi < patterns.length; pi++) {
    const re = patterns[pi];
    let m: RegExpMatchArray | null;
    while ((m = re.exec(text))) {
      const candidate = m[1];
      const low = candidate.toLowerCase();
      const fullMatch = m[0].toLowerCase();
      const hasAccWord = /\b(account|acc|a\/c|bank|wallet|card)\b/.test(fullMatch);
      if (IGNORE_ACC_WORDS.has(low)) continue;
      if (existingLow.has(low) || [...existingLow].some((e) => e.includes(low) || low.includes(e))) continue;
      // Without explicit "account/bank/wallet/card" word, only accept known Pakistani wallets/banks
      if (!hasAccWord && !KNOWN_ACRONYMS.has(low) && !['meezan', 'easypaisa', 'jazzcash', 'sadapay', 'nayapay', 'alfalah', 'askari', 'habib', 'allied', 'faysal', 'summit', 'soneri', 'albaraka', 'jsbank', 'silkbank', 'raast'].includes(low)) {
        continue;
      }
      return formatAccountName(candidate);
    }
  }
  return null;
}

export function parse(message: string, created: string, learned: Record<string, string>, names: string[]): Result {
  if (/\b(udhaa?r|qarz|loan|lent|lend|borrow\w*|returned|gave\b.*\bto)\b/i.test(message))
    return { items: [], why: 'I could not tell who gave whom. Add it in the Udhaar tab.' };
  const [text, date] = takeDate(message, created);
  const parts: string[] = [];
  for (const p of text.split(/\s*(?:;|\n|\band\b|\baur\b|,\s)\s*/i).filter(Boolean)) {
    const prev = parts.length - 1;
    if (prev >= 0 && (!/\d/.test(p) || !/\d/.test(parts[prev]))) parts[prev] += ', ' + p;
    else parts.push(p);
  }
  const items: Item[] = [];
  for (const part of parts) {
    const t = part.toLowerCase();
    const nums = t.match(/\d[\d,]*(\.\d+)?k?\b/g) ?? [];
    if (nums.length !== 1) return { items: [], why: 'I need exactly one clear amount per entry.' };
    const amount = Math.round(parseFloat(nums[0]!.replace(/,/g, '')) * (nums[0]!.endsWith('k') ? 1000 : 1) * 100);
    if (!amount) return { items: [], why: 'The amount is zero.' };

    const words = t.match(/[a-z]+/g) ?? [];
    const category = words.map((w) => learned[w]).find(Boolean)
      ?? names.find((n) => t.includes(n.toLowerCase()))
      ?? CATS.find(([, re]) => re.test(t))?.[0] ?? '';
    const has = (re: RegExp) => re.test(t);
    let acc = has(/\b(cash|naqd)\b/) ? 2 : has(/\bemergency\b/) ? 3 : 1;
    let to = 2;
    let type = '';
    const newAccount = detectNewAccount(part);
    if (has(/\b(fee|charges)\b/)) type = 'fee';
    else if (has(/\b(withdr\w*|nikal\w*)\b/)) {
      type = 'transfer';
      acc = has(/\bemergency\b/) ? 3 : 1;
      to = acc === 3 ? 1 : 2;
    } else if (has(/\b(transfer\w*|move\w*|deposit\w*|jama)\b/)) {
      type = 'transfer';
      const source = t.match(/\bfrom (?:my )?(cash|bank|emergency)|\b(cash|bank|emergency)(?: fund)? se\b/);
      const id = (n?: string) => (n === 'cash' ? 2 : n === 'emergency' ? 3 : 1);
      acc = source ? id(source[1] ?? source[2]) : has(/\bdeposit/) && has(/\bcash\b/) ? 2 : 1;
      to = has(/\bemergency\b/) && acc !== 3 ? 3 : acc !== 1 ? 1 : has(/\bcash\b/) ? 2 : acc; // same = ask
    } else if (has(/\brefund\w*|\bwapas\b/)) type = 'refund';
    else if (has(/\b(salary|tankhwah|received|income|gift|mil[ai])\b/)) type = 'income';
    else if (category || has(/\b(paid|spent|bought|kharch\w*|khareed\w*)\b/)) type = 'expense';
    else if (newAccount && has(/\b(in|into)\b/)) type = 'income';

    const comment = part.replace(nums[0]!, '')
      .replace(/\b(paid|spent|bought|cash|bank|rs|rupees|for|from|on|ka|ke|ki|pe|se)\b/gi, '')
      .replace(/\s+/g, ' ').replace(/^[ ,]+|[ ,]+$/g, '');
    const own = custom.find((a) => t.includes(a.name.toLowerCase()));
    if (own && type === 'transfer' && !t.includes('from ' + own.name.toLowerCase())) { to = own.id; if (acc === own.id) acc = 1; }
    else if (own) acc = own.id;
    items.push({
      type, amount, acc, to, category, comment, date,
      ...(!own && newAccount ? { newAccount } : {}),
    });
  }
  return { items };
}
