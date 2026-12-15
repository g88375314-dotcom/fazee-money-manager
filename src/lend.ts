const SKIP = new Set(('i have has had gave give given lent lend loan udhaar udhar qarz borrowed borrow took returned repaid paid back ' +
  'received to from form ko se ne me my him her the a of amount money rs rupees cash bank salary account emergency fund funds in on ' +
  'diye diya diay liye liya wapas kiye kiya kar today yesterday kal').split(' '));

export function readUdhaar(text: string, accountNames: string[] = []): { type: string; amount: number; person: string } | null {
  let t = text.toLowerCase();
  for (const n of [...accountNames].sort((a, b) => b.length - a.length)) {
    if (n.trim()) t = t.split(n.toLowerCase()).join(' ');
  }
  const nums = t.match(/\d[\d,]*(\.\d+)?k?\b/g) ?? [];
  if (nums.length !== 1) return null;
  const type = /\bborrow|\btook\b.*\bfrom\b|\bse\b.*(\budha?a?r\b|\bqarz\b|\bliy[ae]\b.*\bloan\b)/.test(t) ? 'borrow'
    : /\brepaid\b|\bpaid back\b(?!.*\bme\b)|\breturned\b.*\bto\b|\bko\b.*\bwapas\b/.test(t) ? 'repay'
    : /\breturned\b|\bpaid me back\b|\bne\b.*\bwapas\b|\breceived\b.*\bback\b/.test(t) ? 'receive'
    : /\b(gave|give|given|lent|lend|diye|diya|diay|udha?a?r|loan)\b/.test(t) ? 'lend' : '';
  if (!type) return null;
  const words: string[] = t.replace(nums[0]!, ' # ').match(/#|\p{L}+/gu) ?? [];
  // A name sits next to a linking word: "to Ali", "Ali ko", "gave Ali".
  const grab = (at: number, step: number) => {
    const found: string[] = [];
    for (let i = at + step; words[i] && !SKIP.has(words[i]) && words[i] !== '#' && found.length < 3; i += step) found.push(words[i]);
    return (step > 0 ? found : found.reverse()).join(' ');
  };
  let person = '';
  for (const [key, step] of [['ko', -1], ['ne', -1], ['se', -1], ['to', 1], ['from', 1], ['returned', -1], ['gave', 1], ['given', 1],
    ['lent', 1], ['lend', 1], ['give', 1], ['repaid', 1]] as [string, number][]) {
    const at = words.indexOf(key);
    if (at >= 0 && (person = grab(at, step))) break;
  }
  if (!person) return null;
  const amount = Math.round(parseFloat(nums[0]!.replace(/,/g, '')) * (nums[0]!.endsWith('k') ? 1000 : 1) * 100);
  return { type, amount, person: person.replace(/(^|\s)\p{L}/gu, (c) => c.toUpperCase()) };
}
