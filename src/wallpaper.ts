export type ChatBgFit = 'cover' | 'contain' | 'repeat';
export type ChatBgPos = 'center' | 'top' | 'bottom' | 'left' | 'right';
export type ChatBgTint = 'auto' | 'dark' | 'light' | 'theme';

export type ChatBgCfg = {
  enabled: boolean;
  blur: number;
  dim: number;
  opacity: number;
  brightness: number;
  saturation: number;
  zoom: number;
  fit: ChatBgFit;
  pos: ChatBgPos;
  tint: ChatBgTint;
};

export const DEFAULT_CHAT_BG: ChatBgCfg = {
  enabled: true,
  blur: 4,
  dim: 32,
  opacity: 90,
  brightness: 95,
  saturation: 100,
  zoom: 100,
  fit: 'cover',
  pos: 'center',
  tint: 'auto',
};

const IDB_NAME = 'fazee-wallpaper';
const IDB_STORE = 'images';
const IDB_KEY = 'chat';
const CFG_KEY = 'chatBg';

const clamp = (n: number, lo: number, hi: number, fallback: number) =>
  Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : fallback;

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(IDB_STORE)) {
        req.result.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

let cachedImage: string | null | undefined = undefined;

export async function loadChatBgImage(): Promise<string | null> {
  if (cachedImage !== undefined) return cachedImage;
  try {
    const idb = await openDb();
    cachedImage = await new Promise<string | null>((resolve) => {
      const tx = idb.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(IDB_KEY);
      req.onsuccess = () => resolve(typeof req.result === 'string' ? req.result : null);
      req.onerror = () => resolve(null);
    });
    return cachedImage;
  } catch {
    cachedImage = null;
    return null;
  }
}

export async function saveChatBgImage(dataUrl: string): Promise<void> {
  cachedImage = dataUrl;
  const idb = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = idb.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).put(dataUrl, IDB_KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function clearChatBgImage(): Promise<void> {
  cachedImage = null;
  try {
    const idb = await openDb();
    await new Promise<void>((resolve) => {
      const tx = idb.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).delete(IDB_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {}
}

export function getChatBgCfg(): ChatBgCfg {
  try {
    const raw = JSON.parse(localStorage.getItem(CFG_KEY) ?? 'null');
    if (!raw || typeof raw !== 'object') return { ...DEFAULT_CHAT_BG };
    const fit: ChatBgFit = raw.fit === 'contain' || raw.fit === 'repeat' ? raw.fit : 'cover';
    const pos: ChatBgPos = ['center', 'top', 'bottom', 'left', 'right'].includes(raw.pos) ? raw.pos : 'center';
    const tint: ChatBgTint = ['auto', 'dark', 'light', 'theme'].includes(raw.tint) ? raw.tint : 'auto';
    return {
      enabled: raw.enabled !== false,
      blur: clamp(Number(raw.blur), 0, 24, DEFAULT_CHAT_BG.blur),
      dim: clamp(Number(raw.dim), 0, 85, DEFAULT_CHAT_BG.dim),
      opacity: clamp(Number(raw.opacity), 10, 100, DEFAULT_CHAT_BG.opacity),
      brightness: clamp(Number(raw.brightness), 40, 150, DEFAULT_CHAT_BG.brightness),
      saturation: clamp(Number(raw.saturation), 0, 180, DEFAULT_CHAT_BG.saturation),
      zoom: clamp(Number(raw.zoom), 100, 180, DEFAULT_CHAT_BG.zoom),
      fit,
      pos,
      tint,
    };
  } catch {
    return { ...DEFAULT_CHAT_BG };
  }
}

export function saveChatBgCfg(cfg: ChatBgCfg) {
  try {
    localStorage.setItem(CFG_KEY, JSON.stringify(cfg));
  } catch {}
}

export function readAndCompressImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read image.'));
    reader.onload = () => {
      const rawUrl = String(reader.result ?? '');
      if (!rawUrl.startsWith('data:image/')) return reject(new Error('Please choose a valid image file.'));
      const img = new Image();
      img.onerror = () => resolve(rawUrl);
      img.onload = () => {
        const maxSide = 1600;
        const { width, height } = img;
        if (!width || !height || (width <= maxSide && height <= maxSide && file.size <= 900_000)) {
          return resolve(rawUrl);
        }
        try {
          const scale = Math.min(1, maxSide / Math.max(width, height));
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(width * scale));
          canvas.height = Math.max(1, Math.round(height * scale));
          const ctx = canvas.getContext('2d');
          if (!ctx) return resolve(rawUrl);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          const mime = file.type === 'image/png' && file.size <= 1_400_000 ? 'image/png' : 'image/jpeg';
          resolve(canvas.toDataURL(mime, 0.84));
        } catch {
          resolve(rawUrl);
        }
      };
      img.src = rawUrl;
    };
    reader.readAsDataURL(file);
  });
}

function veilColor(cfg: ChatBgCfg, dark: boolean): string {
  const alpha = (cfg.dim / 100).toFixed(2);
  if (cfg.tint === 'dark') return `rgba(8, 10, 14, ${alpha})`;
  if (cfg.tint === 'light') return `rgba(255, 255, 255, ${alpha})`;
  if (cfg.tint === 'theme') {
    const mainRgb = getComputedStyle(document.documentElement).getPropertyValue('--main-rgb').trim() || '36, 95, 99';
    return `rgba(${mainRgb}, ${alpha})`;
  }
  return dark ? `rgba(8, 10, 14, ${alpha})` : `rgba(250, 251, 253, ${alpha})`;
}

const decodedUrlCache = new Set<string>();

export function paintBgTarget(
  imgEl: HTMLElement | null,
  veilEl: HTMLElement | null,
  cfg: ChatBgCfg,
  imageUrl: string | null,
  dark: boolean,
  isPreview = false,
) {
  if (!imgEl || !veilEl) return;
  if (!imageUrl) {
    imgEl.style.backgroundImage = '';
    imgEl.dataset.src = '';
    veilEl.style.background = 'transparent';
    return;
  }
  const applyStyles = () => {
    const safeUrl = imageUrl.replace(/"/g, '\\"');
    const bleed = cfg.blur > 0 ? Math.round((isPreview ? cfg.blur * 0.7 : cfg.blur) * 2 + 8) : 0;
    imgEl.style.inset = bleed ? `-${bleed}px` : '0';
    imgEl.style.backgroundImage = `url("${safeUrl}")`;
    imgEl.dataset.src = imageUrl;
    imgEl.style.backgroundRepeat = cfg.fit === 'repeat' ? 'repeat' : 'no-repeat';
    imgEl.style.backgroundSize = cfg.fit === 'repeat' ? `${Math.round(cfg.zoom * (isPreview ? 0.65 : 1.8))}px auto` : cfg.fit;
    imgEl.style.backgroundPosition = cfg.pos;
    imgEl.style.opacity = (cfg.opacity / 100).toFixed(2);
    const blurPx = isPreview ? (cfg.blur * 0.55).toFixed(1) : String(cfg.blur);
    imgEl.style.filter = `blur(${blurPx}px) brightness(${cfg.brightness}%) saturate(${cfg.saturation}%)`;
    imgEl.style.transform = cfg.fit === 'repeat' ? 'none' : `scale(${(cfg.zoom / 100).toFixed(2)})`;
    veilEl.style.background = veilColor(cfg, dark);
  };
  if (imgEl.dataset.src === imageUrl || decodedUrlCache.has(imageUrl)) {
    applyStyles();
    return;
  }
  // Keep the current image visible while decoding the next one to avoid mid-swap flashing.
  const loader = new Image();
  loader.decoding = 'async';
  loader.src = imageUrl;
  const commit = () => {
    decodedUrlCache.add(imageUrl);
    if (imgEl.isConnected) applyStyles();
  };
  if (typeof loader.decode === 'function') {
    loader.decode().then(commit, commit);
  } else {
    loader.onload = commit;
    loader.onerror = commit;
  }
}

export function applyChatBg(cfg: ChatBgCfg, imageUrl: string | null, _activeTab: string, dark: boolean) {
  const layer = document.getElementById('chatBgLayer');
  const show = Boolean(cfg.enabled && imageUrl);
  document.documentElement.classList.toggle('has-chat-bg', show);
  if (!layer) return;
  layer.hidden = !show;
  const imgEl = layer.querySelector<HTMLElement>('.chat-bg-img');
  const veilEl = layer.querySelector<HTMLElement>('.chat-bg-veil');
  paintBgTarget(imgEl, veilEl, cfg, show ? imageUrl : null, dark, false);
}
