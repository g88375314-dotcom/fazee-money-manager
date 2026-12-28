export const esc = (s: unknown) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export const formatRs = (p: number) =>
  'Rs ' + ((Number.isFinite(p) ? p : 0) / 100).toLocaleString('en-PK');

export const parsePaisa = (raw: string): number => {
  const cleaned = raw.replace(/,/g, '').trim();
  if (!cleaned) return NaN;
  return Math.round(Number(cleaned) * 100);
};

export const localNow = () =>
  new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16);

export const isIsoDatePrefix = (s: unknown): s is string =>
  typeof s === 'string' && /^\d{4}(?:-(?:0[1-9]|1[0-2])(?:-(?:0[1-9]|[12]\d|3[01]))?)?$/.test(s);

export function safeJsonParse<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== 'string' || !raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function debounce<T extends (...args: any[]) => void>(fn: T, wait = 150) {
  let timer: number | undefined;
  return (...args: Parameters<T>) => {
    clearTimeout(timer);
    timer = window.setTimeout(() => fn(...args), wait);
  };
}

export function rafThrottle<T extends (...args: any[]) => void>(fn: T) {
  let raf = 0;
  let lastArgs: Parameters<T> | null = null;
  return (...args: Parameters<T>) => {
    lastArgs = args;
    if (raf) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      const pending = lastArgs;
      lastArgs = null;
      if (pending) fn(...pending);
    });
  };
}

// Keep start and version/file extension visible when truncating file names.
export function middleTruncate(name: string, maxLen = 28): string {
  const s = String(name ?? '');
  if (s.length <= maxLen) return s;
  const dot = s.lastIndexOf('.');
  const ext = dot > 0 && s.length - dot <= 8 ? s.slice(dot) : '';
  const avail = maxLen - ext.length - 1;
  if (avail < 8) return `${s.slice(0, Math.max(4, maxLen - 5))}…${s.slice(-4)}`;
  const head = Math.ceil(avail * 0.6);
  const tail = Math.floor(avail * 0.4);
  return `${s.slice(0, head)}…${s.slice(s.length - ext.length - tail)}`;
}

