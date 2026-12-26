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
  ['Repairs', /\b(repair\w*|mechanic|marammat|service|puncture|tuning)\b/i],
  ['Installments', /\b(installment\w*|instalment\w*|qist|kist|emi|lease|financing)\b/i],
  ['Gifts & Events', /\b(marriage|wedding|shaadi|shadi|nikah|walima|mehndi|salami|gift\w*|present|birthday|eid|eidi|dawat|charity|sadaqah|sadqa|zakat|donation|khairat)\b/i],
  ['Home Expenses', /\b(home\s+expenses?|house\s+expenses?|household|ghar\s+(?:ka\s+)?kharch\w*|locks?|switch\s*boards?|bulbs?|hardware|plumber|electrician|paint|furniture|cleaning|ration|rashan)\b/i],
  ['Daily Expenses', /\b(daily\s+expenses?|rozana|pocket\s+money|snacks?|chips|biscuits?|cold\s+drinks?|soda|juice|sweets?|mithai)\b/i],
  ['Personal', /\b(perfume\w*|attar|fragrance|cologne|haircut|barber|salon|grooming|skincare|soap|shampoo)\b/i],
  ['Family', /\b(dad|father|abbu|abba|papa|mom|mother|ammi|amma|mama|sister\w*|baji|behen|aapi|brother\w*|bhai|wife|begum|husband|parents|family|son|daughter)\b/i],
  ['Food', /\b(food|lunch|dinner|breakfast|chai|tea|coffee|grocer\w*|khana|roti|sabzi|burger|pizza|biryani)\b/i],
  ['Transport', /\b(petrol|fuel|diesel|cng|bike|motorcycle|car|rickshaw|bus|taxi|fare|kiraya|uber|indrive|careem|tyre)\b/i],
  ['Bills', /\b(mobile\s+package|package|bundle|sim|data|easyload|super\s+card|top-?up|bill|bijli|electric\w*|gas|internet|wifi|recharge|load|rent|water|utility)\b/i],
  ['Shopping', /\b(unstitched|stitched|tailor|cloth\w*|kapr\w*|suit|shirt|pants|shoes|shopping|daraz|amazon|mall)\b/i],
  ['Health', /\b(medicine|doctor|dawai?|hospital|pharmacy|clinic|test)\b/i],
  ['Education', /\b(school|college|tuition|fees|book\w*|course)\b/i],
];

export const SUGGESTED_CATEGORIES: { name: string; kind: 'expense' | 'income'; parent?: string }[] = [
  { name: 'Home Expenses', kind: 'expense' },
  { name: 'Daily Expenses', kind: 'expense' },
  { name: 'Family', kind: 'expense' },
  { name: 'Gifts & Events', kind: 'expense' },
  { name: 'Installments', kind: 'expense' },
  { name: 'Personal', kind: 'expense' },
  { name: 'Snacks', kind: 'expense', parent: 'Daily Expenses' },
  { name: 'Mobile Package', kind: 'expense', parent: 'Bills' },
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

const EXPLICIT_LOAN_RE = /\b(udha?a?r|qarz|loan|lent|lend|borrow\w*|returned|repaid|paid\s+back|wapas)\b/i;
const NON_LOAN_GAVE_RE = /\b(dad|father|abbu|abba|papa|mom|mother|ammi|amma|mama|sister\w*|baji|behen|aapi|brother\w*|bhai|wife|begum|husband|parents|family|kid|kids|son|daughter|ghar|marriage|wedding|shaadi|shadi|nikah|walima|mehndi|salami|gift\w*|present|birthday|eid|eidi|charity|sadaqah|sadqa|zakat|donation|khairat|tip|package|bill|rent|fee|fees|installment\w*|qist|kist|emi|home\s+expenses?|daily\s+expenses?)\b/i;
const NUM_EXPR_SOURCE = '\\d[\\d,]*(?:\\.\\d+)?k?(?:\\s*\\+\\s*\\d[\\d,]*(?:\\.\\d+)?k?)*';
const ENTRY_VERB_RE = /\b(?:and\s+also|also|bought|purchased|paid|gave|give|given|got|received|transferred|withdrew|withdrawn|deposited|repaid|returned)\b/i;
const OVERRIDE_RE = /[,;]?\s*(?:count|mark|put|treat|log|record|save)(?:\s+(?:it|this|them))?\s+(?:as|in|under|into)\s+([a-z][a-z &]{1,32}?)(?=\s*(?:[,;]|\band\b|\balso\b|\baur\b|$))/i;
const ATTACH_BEFORE_AMT_RE = /\b(?:at|for|of|on|rs|pkr|worth|cost|around|about|=)\s*$/i;

function normalizeInput(raw: string): string {
  return raw
    .replace(/\bals(?=\d)/gi, 'also ')
    .replace(/\bboardfor\b/gi, 'board for')
    .replace(/\bswitchboard\b/gi, 'switch board')
    .replace(/([a-zA-Z]{2,})(\d)/g, '$1 $2')
    .replace(/(\d)([a-zA-Z]{2,})/g, (m, d: string, w: string) =>
      /^(?:st|nd|rd|th)$/i.test(w) ? m : `${d} ${w}`)
    .replace(/\s*\+\s*/g, '+')
    .replace(/\+(?!\d)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function evalAmountExpr(expr: string): { amount: number; isSum: boolean; cleanExpr: string } {
  const parts = expr.split('+').map((s) => s.trim()).filter(Boolean);
  let sum = 0;
  for (const p of parts) {
    const num = parseFloat(p.replace(/,/g, ''));
    if (!Number.isFinite(num)) return { amount: 0, isSum: false, cleanExpr: expr };
    sum += Math.round(num * (p.toLowerCase().endsWith('k') ? 1000 : 1) * 100);
  }
  return { amount: sum, isSum: parts.length > 1, cleanExpr: parts.join('+') };
}

function splitRunOn(text: string): string[] {
  const re = new RegExp(NUM_EXPR_SOURCE, 'gi');
  const matches: { start: number; end: number }[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) matches.push({ start: m.index, end: m.index + m[0].length });
  if (matches.length <= 1) return [text.trim()].filter(Boolean);

  const cutPoints: number[] = [];
  for (let i = 0; i < matches.length - 1; i++) {
    const leftEnd = matches[i].end;
    const rightStart = matches[i + 1].start;
    const gap = text.slice(leftEnd, rightStart);
    const verbMatch = gap.match(ENTRY_VERB_RE);
    if (verbMatch && verbMatch.index !== undefined) {
      let cut = leftEnd + verbMatch.index;
      // Strip a trailing "and" right before the cut verb (e.g., ",count it as X and also 1000")
      const before = text.slice(0, cut).match(/\s+\band\s+$/i);
      if (before) cut -= before[0].length;
      cutPoints.push(cut);
      continue;
    }
    const commaSpent = gap.match(/[,;]\s*spent\b/i);
    if (commaSpent && commaSpent.index !== undefined && !/\b(?:personal|daily|home)\s+spent\b/i.test(gap)) {
      // Only treat ", spent" as a new entry if left side doesn't already look like a modifier pair
      const afterComma = gap.slice(commaSpent.index + 1).trim();
      const leftText = text.slice(0, leftEnd);
      if (!/\bdaily\s+expenses?\b|\bhome\s+expenses?\b/i.test(leftText.slice(-30)) && /^spent\b/i.test(afterComma)) {
        cutPoints.push(leftEnd + commaSpent.index);
        continue;
      }
    }
    if (ATTACH_BEFORE_AMT_RE.test(gap)) {
      const sepMatch = gap.match(/[,;\n]|\b(?:and|aur)\b/i);
      if (sepMatch && sepMatch.index !== undefined) {
        cutPoints.push(leftEnd + sepMatch.index + sepMatch[0].length);
        continue;
      }
      // Single-word label right before next amount (e.g. "petrol 500 lunch 300")
      const words = gap.trim().split(/\s+/);
      if (words.length >= 2) {
        const lastIdx = gap.lastIndexOf(words[words.length - 1]);
        cutPoints.push(leftEnd + lastIdx);
        continue;
      }
    }
    const sepInGap = gap.match(/\s*(?:;|\n|\band\b|\baur\b)\s*/i);
    if (sepInGap && sepInGap.index !== undefined && !/\bcount\b/i.test(gap.slice(0, sepInGap.index))) {
      cutPoints.push(leftEnd + sepInGap.index);
      continue;
    }
    // Default: start new entry at the next amount expression (e.g. "5000 clothes 5000 perfume", "to sister 1400 for mobile")
    cutPoints.push(rightStart);
  }

  const out: string[] = [];
  let prev = 0;
  for (const cut of cutPoints) {
    const seg = text.slice(prev, cut).replace(/^[\s,;]+|[\s,;]+$/g, '').trim();
    if (seg) out.push(seg);
    prev = cut;
  }
  const tail = text.slice(prev).replace(/^[\s,;]+|[\s,;]+$/g, '').trim();
  if (tail) out.push(tail);
  return out;
}

function matchCategory(text: string, learned: Record<string, string>, names: string[]): string {
  const low = text.toLowerCase();
  const words = low.match(/[a-z]+/g) ?? [];
  return words.map((w) => learned[w]).find(Boolean)
    ?? names.find((n) => low.includes(n.toLowerCase()))
    ?? CATS.find(([, re]) => re.test(low))?.[0] ?? '';
}

export function parse(message: string, created: string, learned: Record<string, string>, names: string[]): Result {
  if (EXPLICIT_LOAN_RE.test(message))
    return { items: [], why: 'I could not tell who gave whom. Add it in the Udhaar tab.' };
  if (/\bgave\b.*\bto\b/i.test(message) && !NON_LOAN_GAVE_RE.test(message))
    return { items: [], why: 'I could not tell who gave whom. Add it in the Udhaar tab.' };

  const [dated, date] = takeDate(message, created);
  const text = normalizeInput(dated);
  const numExprRe = new RegExp(NUM_EXPR_SOURCE, 'gi');
  const totalMatches = text.match(numExprRe) ?? [];

  // For standard single/comma-separated entries, keep simple splitting; for run-on paragraphs, use smart boundary cuts.
  let parts: string[] = [];
  if (totalMatches.length > 1) {
    parts = splitRunOn(text);
  } else {
    for (const p of text.split(/\s*(?:;|\n|\band\b|\baur\b|,\s)\s*/i).filter(Boolean)) {
      const prev = parts.length - 1;
      if (prev >= 0 && (!/\d/.test(p) || !/\d/.test(parts[prev]))) parts[prev] += ', ' + p;
      else parts.push(p);
    }
  }

  const items: Item[] = [];
  for (let part of parts) {
    let overrideText = '';
    const ov = part.match(OVERRIDE_RE);
    if (ov) {
      overrideText = ov[1].trim();
      part = part.replace(ov[0], '').trim();
    }
    const nums = part.match(new RegExp(NUM_EXPR_SOURCE, 'gi')) ?? [];
    if (nums.length !== 1) return { items: [], why: 'I need exactly one clear amount per entry.' };
    const { amount, isSum, cleanExpr } = evalAmountExpr(nums[0]!);
    if (!amount) return { items: [], why: 'The amount is zero.' };

    const t = part.toLowerCase();
    const category = (overrideText
      ? matchCategory(overrideText, learned, names) || overrideText.replace(/\b\w/g, (ch) => ch.toUpperCase())
      : '') || matchCategory(part, learned, names);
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
    else if (has(/\b(salary|tankhwah|received|income|gift|mil[ai])\b/) && !has(/\bgave\b.*\b(marriage|wedding|shaadi|shadi|friend|dad|sister|brother|mom)\b/)) type = 'income';
    else if (category || has(/\b(paid|spent|bought|purchased|gave|give|kharch\w*|khareed\w*)\b/)) type = 'expense';
    else if (newAccount && has(/\b(in|into)\b/)) type = 'income';

    let comment = part.replace(nums[0]!, '')
      .replace(/^\s*(?:and\s+)?(?:also|bought|purchased|paid|spent|gave)\b\s*/i, '')
      .replace(/\b(paid|spent|bought|purchased|cash|bank|rs|rupees|for|from|on|at|ka|ke|ki|pe|se)\b/gi, '')
      .replace(/\s*,\s*/g, ', ')
      .replace(/\s+/g, ' ')
      .replace(/^[ ,]+|[ ,]+$/g, '');
    if (isSum) comment = comment ? `${comment} (${cleanExpr})` : cleanExpr;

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
