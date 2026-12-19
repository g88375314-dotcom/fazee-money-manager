export type PalettePreset = {
  id: string;
  name: string;
  main: string;
  mainStrong: string;
  accent: string;
  gold: string;
  darkMain: string;
  darkMainStrong: string;
  darkAccent: string;
  lightBg: string;
  lightBg2: string;
  lightBg3: string;
  lightCard: string;
  lightSurfaceSoft: string;
  lightInk: string;
  lightMuted: string;
  lightSwitch: string;
  darkBg: string;
  darkBg2: string;
  darkBg3: string;
  darkCard: string;
  darkSurfaceSoft: string;
  darkInk: string;
  darkMuted: string;
  darkSwitch: string;
  logo: [string, string, string];
  swatch: [string, string, string];
  chart: string[];
};

export const PRESETS: PalettePreset[] = [
  {
    id: 'mineral',
    name: 'Mineral',
    main: '#1f6468',
    mainStrong: '#14474a',
    accent: '#2e888d',
    gold: '#b58e4c',
    darkMain: '#42a8ad',
    darkMainStrong: '#257075',
    darkAccent: '#73cbd0',
    lightBg: '#e4f0ef',
    lightBg2: '#edf5f4',
    lightBg3: '#d8eae9',
    lightCard: '#f7fcfc',
    lightSurfaceSoft: '#d9e8e7',
    lightInk: '#0f2325',
    lightMuted: '#456164',
    lightSwitch: '#b7cdce',
    darkBg: '#09181a',
    darkBg2: '#0e2427',
    darkBg3: '#071417',
    darkCard: '#112528',
    darkSurfaceSoft: '#183337',
    darkInk: '#eaf6f6',
    darkMuted: '#8fb0b3',
    darkSwitch: '#264449',
    logo: ['#122628', '#257276', '#e2c286'],
    swatch: ['#122628', '#257276', '#e2c286'],
    chart: ['#236D72', '#C29A5B', '#4A6370', '#9E5A63', '#529B9E', '#746A8E', '#84A3AB', '#345459'],
  },
  {
    id: 'midnight',
    name: 'Midnight',
    main: '#244b8f',
    mainStrong: '#163366',
    accent: '#3b6fc7',
    gold: '#b6945b',
    darkMain: '#5a8de3',
    darkMainStrong: '#2f5ba6',
    darkAccent: '#86aff0',
    lightBg: '#e4ecfa',
    lightBg2: '#eef3fc',
    lightBg3: '#d7e3f7',
    lightCard: '#f7faff',
    lightSurfaceSoft: '#d8e3f5',
    lightInk: '#0e1b33',
    lightMuted: '#475c82',
    lightSwitch: '#b7c7e3',
    darkBg: '#091326',
    darkBg2: '#10203d',
    darkBg3: '#070f1f',
    darkCard: '#111f38',
    darkSurfaceSoft: '#1a2e52',
    darkInk: '#ebf2ff',
    darkMuted: '#92a9d1',
    darkSwitch: '#283f69',
    logo: ['#101f3d', '#2856a3', '#d0ddf2'],
    swatch: ['#101f3d', '#2856a3', '#d0ddf2'],
    chart: ['#244B8F', '#C4A066', '#466D8A', '#8F586C', '#5685D1', '#6E6694', '#86A0C2', '#314D78'],
  },
  {
    id: 'botanical',
    name: 'Botanical',
    main: '#256143',
    mainStrong: '#17422d',
    accent: '#3b8761',
    gold: '#b39052',
    darkMain: '#4fad7e',
    darkMainStrong: '#2d7552',
    darkAccent: '#7ec9a2',
    lightBg: '#e3f0e7',
    lightBg2: '#eef6f0',
    lightBg3: '#d6e8dc',
    lightCard: '#f6fcf8',
    lightSurfaceSoft: '#d6e7db',
    lightInk: '#10241a',
    lightMuted: '#446353',
    lightSwitch: '#b5cbbd',
    darkBg: '#091811',
    darkBg2: '#10261b',
    darkBg3: '#08140e',
    darkCard: '#11241b',
    darkSurfaceSoft: '#193528',
    darkInk: '#e8f5ee',
    darkMuted: '#8fb29f',
    darkSwitch: '#274737',
    logo: ['#12261c', '#2b704e', '#dbc493'],
    swatch: ['#12261c', '#2b704e', '#dbc493'],
    chart: ['#256143', '#C5A061', '#496E62', '#A3625C', '#5DA17F', '#786F8E', '#8EA89A', '#345444'],
  },
  {
    id: 'burgundy',
    name: 'Burgundy',
    main: '#822944',
    mainStrong: '#591a2d',
    accent: '#ad4263',
    gold: '#bf985c',
    darkMain: '#cf6182',
    darkMainStrong: '#963552',
    darkAccent: '#e68ea8',
    lightBg: '#f6e6ec',
    lightBg2: '#fbf0f4',
    lightBg3: '#efd8e1',
    lightCard: '#fff7fa',
    lightSurfaceSoft: '#eed6df',
    lightInk: '#2b1019',
    lightMuted: '#734857',
    lightSwitch: '#d9b8c4',
    darkBg: '#1c0b12',
    darkBg2: '#2d121d',
    darkBg3: '#16080e',
    darkCard: '#29121b',
    darkSurfaceSoft: '#3d1c29',
    darkInk: '#faebf0',
    darkMuted: '#c293a3',
    darkSwitch: '#522939',
    logo: ['#2e101c', '#8a2c48', '#e6c690'],
    swatch: ['#2e101c', '#8a2c48', '#e6c690'],
    chart: ['#822944', '#C9A368', '#5B4D66', '#457875', '#B55572', '#8A6F94', '#BA9AA4', '#5C2F3E'],
  },
  {
    id: 'espresso',
    name: 'Espresso',
    main: '#75492e',
    mainStrong: '#52311d',
    accent: '#9e6846',
    gold: '#bf944d',
    darkMain: '#c98e65',
    darkMainStrong: '#8f5a38',
    darkAccent: '#e0b392',
    lightBg: '#f5ebe0',
    lightBg2: '#fbf4ec',
    lightBg3: '#ecddcc',
    lightCard: '#fffaf4',
    lightSurfaceSoft: '#ebdccc',
    lightInk: '#26170e',
    lightMuted: '#705442',
    lightSwitch: '#d6bfa8',
    darkBg: '#1a110c',
    darkBg2: '#2a1b12',
    darkBg3: '#140d09',
    darkCard: '#261a12',
    darkSurfaceSoft: '#38271c',
    darkInk: '#f7eee6',
    darkMuted: '#baa08d',
    darkSwitch: '#4d3627',
    logo: ['#29180f', '#805033', '#e8c98f'],
    swatch: ['#29180f', '#805033', '#e8c98f'],
    chart: ['#75492E', '#C99F5E', '#4A6366', '#9E5654', '#AB7855', '#7F6E82', '#B59E88', '#573D2E'],
  },
  {
    id: 'plum',
    name: 'Plum',
    main: '#5c3980',
    mainStrong: '#3e2459',
    accent: '#8257b0',
    gold: '#be975f',
    darkMain: '#a277cf',
    darkMainStrong: '#6e4799',
    darkAccent: '#c4a3e6',
    lightBg: '#efe7f7',
    lightBg2: '#f6f1fc',
    lightBg3: '#e4d8f2',
    lightCard: '#faf7ff',
    lightSurfaceSoft: '#e4d8f2',
    lightInk: '#1d112b',
    lightMuted: '#5d4975',
    lightSwitch: '#cbbad9',
    darkBg: '#140c21',
    darkBg2: '#211436',
    darkBg3: '#10091b',
    darkCard: '#1e1330',
    darkSurfaceSoft: '#2e1f47',
    darkInk: '#f2ebfa',
    darkMuted: '#a997c2',
    darkSwitch: '#402c5e',
    logo: ['#201233', '#663e8f', '#e5c997'],
    swatch: ['#201233', '#663e8f', '#e5c997'],
    chart: ['#5C3980', '#C9A164', '#46647A', '#A35874', '#8A64B0', '#548A88', '#A193B8', '#45315E'],
  },
  {
    id: 'ocean',
    name: 'Ocean',
    main: '#146585',
    mainStrong: '#0d465c',
    accent: '#278cb3',
    gold: '#b89762',
    darkMain: '#42a8d1',
    darkMainStrong: '#1f7496',
    darkAccent: '#78cae8',
    lightBg: '#dff0f7',
    lightBg2: '#ecf6fb',
    lightBg3: '#cfe7f2',
    lightCard: '#f5fbfe',
    lightSurfaceSoft: '#cfe5f0',
    lightInk: '#0a212b',
    lightMuted: '#3f6373',
    lightSwitch: '#adc9d6',
    darkBg: '#071721',
    darkBg2: '#0c2636',
    darkBg3: '#05121a',
    darkCard: '#0d2230',
    darkSurfaceSoft: '#143347',
    darkInk: '#e6f5fc',
    darkMuted: '#88afc2',
    darkSwitch: '#22475e',
    logo: ['#0d2430', '#167094', '#dfcaa1'],
    swatch: ['#0d2430', '#167094', '#dfcaa1'],
    chart: ['#146585', '#C7A56B', '#486075', '#9E5E64', '#439EC2', '#706B94', '#84ACC2', '#264E61'],
  },
  {
    id: 'graphite',
    name: 'Graphite',
    main: '#363c4a',
    mainStrong: '#20242e',
    accent: '#596378',
    gold: '#b39558',
    darkMain: '#97a1b5',
    darkMainStrong: '#5b6478',
    darkAccent: '#bdc5d4',
    lightBg: '#eceef2',
    lightBg2: '#f4f5f7',
    lightBg3: '#e1e4ea',
    lightCard: '#fbfcfd',
    lightSurfaceSoft: '#dfe3ea',
    lightInk: '#14171f',
    lightMuted: '#575e6e',
    lightSwitch: '#c3c8d4',
    darkBg: '#101217',
    darkBg2: '#181b22',
    darkBg3: '#0c0e12',
    darkCard: '#191c24',
    darkSurfaceSoft: '#252935',
    darkInk: '#f0f2f6',
    darkMuted: '#99a0b0',
    darkSwitch: '#353a47',
    logo: ['#181b22', '#424959', '#dec07c'],
    swatch: ['#181b22', '#424959', '#dec07c'],
    chart: ['#363C4A', '#C4A362', '#4F7478', '#995862', '#646F87', '#7A6E87', '#9CA5B5', '#474F5E'],
  },
];

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

export const isValidHex = (v: unknown): v is string => typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v);

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function rgbToHex(r: number, g: number, b: number): string {
  return (
    '#' +
    [r, g, b]
      .map((x) => clamp(Math.round(x), 0, 255).toString(16).padStart(2, '0'))
      .join('')
  );
}

function hexToHsl(hex: string): [number, number, number] {
  const [r0, g0, b0] = hexToRgb(hex);
  const r = r0 / 255;
  const g = g0 / 255;
  const b = b0 / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l * 100];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return [h * 60, s * 100, l * 100];
}

function hslToHex(h: number, s: number, l: number): string {
  const hue = ((h % 360) + 360) % 360;
  const sat = clamp(s, 0, 100) / 100;
  const lig = clamp(l, 0, 100) / 100;
  const c = (1 - Math.abs(2 * lig - 1)) * sat;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = lig - c / 2;
  let r = 0;
  let g = 0;
  let b = 0;
  if (hue < 60) [r, g, b] = [c, x, 0];
  else if (hue < 120) [r, g, b] = [x, c, 0];
  else if (hue < 180) [r, g, b] = [0, c, x];
  else if (hue < 240) [r, g, b] = [0, x, c];
  else if (hue < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return rgbToHex((r + m) * 255, (g + m) * 255, (b + m) * 255);
}

const rgba = (hex: string, alpha: number | string) => {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
};

function deriveCustom(hex: string): PalettePreset {
  const [h, s, l] = hexToHsl(hex);
  const sat = clamp(s, 14, 78);
  const bgSat = clamp(sat * 0.65, 10, 48);
  const lightMainL = clamp(l, 22, 42);
  const main = hslToHex(h, sat, lightMainL);
  const mainStrong = hslToHex(h, clamp(sat + 4, 14, 82), clamp(lightMainL - 12, 13, 30));
  const accent = hslToHex(h + 10, clamp(sat, 16, 78), clamp(lightMainL + 12, 34, 56));
  const gold = hslToHex(h + 38, clamp(sat * 0.55, 22, 52), 54);
  const darkMain = hslToHex(h, clamp(sat, 18, 72), 58);
  const darkMainStrong = hslToHex(h, clamp(sat, 16, 72), 38);
  const darkAccent = hslToHex(h + 10, clamp(sat, 18, 76), 72);
  const logoStart = hslToHex(h, clamp(sat * 0.6, 12, 42), 14);
  const logoEnd = hslToHex(h, clamp(sat, 18, 72), 36);
  const logoDot = hslToHex(h + 42, clamp(sat * 0.55, 28, 60), 75);
  return {
    id: 'custom',
    name: 'Custom',
    main,
    mainStrong,
    accent,
    gold,
    darkMain,
    darkMainStrong,
    darkAccent,
    lightBg: hslToHex(h, bgSat, 92),
    lightBg2: hslToHex(h + 6, bgSat * 0.85, 95),
    lightBg3: hslToHex(h - 6, bgSat, 88),
    lightCard: hslToHex(h, bgSat * 0.45, 98.5),
    lightSurfaceSoft: hslToHex(h, bgSat * 0.85, 88),
    lightInk: hslToHex(h, clamp(sat * 0.45, 10, 36), 11),
    lightMuted: hslToHex(h, clamp(sat * 0.35, 8, 28), 34),
    lightSwitch: hslToHex(h, clamp(bgSat * 0.8, 10, 32), 76),
    darkBg: hslToHex(h, clamp(sat * 0.65, 12, 48), 8),
    darkBg2: hslToHex(h + 6, clamp(sat * 0.6, 12, 46), 12),
    darkBg3: hslToHex(h - 6, clamp(sat * 0.68, 12, 48), 6.5),
    darkCard: hslToHex(h, clamp(sat * 0.55, 12, 44), 12.5),
    darkSurfaceSoft: hslToHex(h, clamp(sat * 0.52, 12, 42), 18),
    darkInk: hslToHex(h, clamp(sat * 0.35, 10, 30), 94),
    darkMuted: hslToHex(h, clamp(sat * 0.32, 10, 28), 66),
    darkSwitch: hslToHex(h, clamp(sat * 0.42, 12, 34), 25),
    logo: [logoStart, logoEnd, logoDot],
    swatch: [logoStart, main, logoDot],
    chart: [
      main,
      hslToHex(h + 42, 46, 54),
      hslToHex(h + 180, 24, 42),
      hslToHex(h + 148, 36, 48),
      hslToHex(h + 18, 38, 58),
      hslToHex(h + 260, 26, 50),
      hslToHex(h + 210, 24, 62),
      hslToHex(h - 12, 28, 34),
    ],
  };
}

export function getPaletteId(): string {
  const saved = localStorage.getItem('palette') || 'mineral';
  if (saved === 'custom') return 'custom';
  return PRESETS.some((p) => p.id === saved) ? saved : 'mineral';
}

export function getCustomColor(): string {
  const saved = localStorage.getItem('customColor');
  return isValidHex(saved) ? saved.toLowerCase() : '#5b4b8a';
}

export function getActivePalette(id = getPaletteId(), customHex = getCustomColor()): PalettePreset {
  if (id === 'custom' && isValidHex(customHex)) return deriveCustom(customHex);
  return PRESETS.find((p) => p.id === id) ?? PRESETS[0];
}

export function getChartColors(): string[] {
  return getActivePalette().chart;
}

export function getSurfaceRgb(dark: boolean, id = getPaletteId(), customHex = getCustomColor()): [number, number, number] {
  const p = getActivePalette(id, customHex);
  return hexToRgb(dark ? p.darkCard : p.lightCard);
}

export function applyPalette(dark: boolean, id = getPaletteId(), customHex = getCustomColor()): PalettePreset {
  const p = getActivePalette(id, customHex);
  const s = document.documentElement.style;
  const [h, rawS] = hexToHsl(p.main);
  const softSat = clamp(rawS * 0.48, 12, 38);

  const activeMain = dark ? p.darkMain : p.main;
  const activeStrong = dark ? p.darkMainStrong : p.mainStrong;
  const activeAccent = dark ? p.darkAccent : p.accent;
  const activeGold = dark ? p.logo[2] : p.gold;
  const bg = dark ? p.darkBg : p.lightBg;
  const bg2 = dark ? p.darkBg2 : p.lightBg2;
  const bg3 = dark ? p.darkBg3 : p.lightBg3;
  const card = dark ? p.darkCard : p.lightCard;
  const surfaceSoft = dark ? p.darkSurfaceSoft : p.lightSurfaceSoft;
  const ink = dark ? p.darkInk : p.lightInk;
  const muted = dark ? p.darkMuted : p.lightMuted;
  const switchBg = dark ? p.darkSwitch : p.lightSwitch;
  const softLight = hslToHex(h, softSat, 89);
  const softInkLight = hslToHex(h, clamp(rawS, 16, 58), 21);
  const softDark = hslToHex(h, clamp(rawS * 0.55, 14, 38), 17);
  const softInkDark = hslToHex(h, clamp(rawS * 0.65, 18, 58), 84);
  const [mr, mg, mb] = hexToRgb(activeMain);
  const [ir, ig, ib] = hexToRgb(ink);
  const [cr, cg, cb] = hexToRgb(card);

  // Vivid, unmistakable theme-tinted background washes for Liquid Glass & flat mode.
  const meshLight1 = hslToHex(h, clamp(rawS * 0.85, 22, 62), 62);
  const meshLight2 = hslToHex(h + 26, clamp(rawS * 0.6, 18, 48), 72);
  const meshLight3 = hslToHex(h - 24, clamp(rawS * 0.55, 16, 46), 74);
  const meshLight4 = hslToHex(h + 42, 42, 74);

  const meshDark1 = hslToHex(h, clamp(rawS * 0.85, 22, 58), 36);
  const meshDark2 = hslToHex(h + 28, clamp(rawS * 0.62, 18, 46), 28);
  const meshDark3 = hslToHex(h - 22, clamp(rawS * 0.58, 16, 44), 30);
  const meshDark4 = hslToHex(h + 44, 42, 34);

  const bgGrad = `linear-gradient(158deg, ${bg} 0%, ${bg2} 50%, ${bg3} 100%)`;

  const gradLight = `linear-gradient(155deg, ${p.logo[0]} 0%, ${p.main} 100%)`;
  const gradLightGlass = `linear-gradient(155deg, ${rgba(p.logo[0], 0.94)} 0%, ${rgba(p.main, 0.96)} 100%)`;
  const gradLightHover = `linear-gradient(155deg, ${hslToHex(h, clamp(rawS * 0.45, 8, 30), 13)} 0%, ${p.mainStrong} 100%)`;
  const gradDark = `linear-gradient(155deg, ${p.darkMain} 0%, ${p.darkMainStrong} 100%)`;
  const gradDarkHover = `linear-gradient(155deg, ${hslToHex(h, clamp(rawS, 18, 72), 62)} 0%, ${hslToHex(h, clamp(rawS, 16, 72), 45)} 100%)`;

  // Harmonized Info & Vault card surfaces so entire UI reflects the active theme.
  const infoBgLight = `linear-gradient(160deg, ${rgba(hslToHex(h, clamp(rawS * 0.58, 16, 42), 93), 0.96)}, ${rgba(hslToHex(h, clamp(rawS * 0.65, 18, 46), 88), 0.92)})`;
  const infoGlassLight = `linear-gradient(160deg, ${rgba(hslToHex(h, clamp(rawS * 0.6, 18, 44), 94), 'var(--glass-hi, 0.80)')}, ${rgba(hslToHex(h, clamp(rawS * 0.68, 20, 48), 87), 'var(--glass-lo, 0.62)')})`;
  const infoBgDark = `linear-gradient(160deg, ${rgba(hslToHex(h, clamp(rawS * 0.58, 18, 46), 19), 0.94)}, ${rgba(hslToHex(h, clamp(rawS * 0.58, 18, 46), 13), 0.90)})`;
  const infoGlassDark = `linear-gradient(160deg, ${rgba(hslToHex(h, clamp(rawS * 0.62, 20, 48), 23), 'var(--glass-hi, 0.74)')}, ${rgba(hslToHex(h, clamp(rawS * 0.58, 18, 46), 14), 'var(--glass-lo, 0.56)')})`;

  const vh = h - 22;
  const vaultBgLight = `linear-gradient(160deg, ${rgba(hslToHex(vh, clamp(rawS * 0.35, 10, 28), 93), 0.96)}, ${rgba(hslToHex(vh, clamp(rawS * 0.4, 12, 32), 88), 0.92)})`;
  const vaultGlassLight = `linear-gradient(160deg, ${rgba(hslToHex(vh, clamp(rawS * 0.35, 10, 28), 94), 'var(--glass-hi, 0.80)')}, ${rgba(hslToHex(vh, clamp(rawS * 0.42, 12, 32), 88), 'var(--glass-lo, 0.62)')})`;
  const vaultBgDark = `linear-gradient(160deg, ${rgba(hslToHex(vh, clamp(rawS * 0.38, 12, 30), 18), 0.94)}, ${rgba(hslToHex(vh, clamp(rawS * 0.38, 12, 30), 12), 0.90)})`;
  const vaultGlassDark = `linear-gradient(160deg, ${rgba(hslToHex(vh, clamp(rawS * 0.4, 14, 32), 21), 'var(--glass-hi, 0.74)')}, ${rgba(hslToHex(vh, clamp(rawS * 0.38, 12, 30), 13), 'var(--glass-lo, 0.56)')})`;

  s.setProperty('--bg', bg);
  s.setProperty('--bg-grad', bgGrad);
  s.setProperty('--card', card);
  s.setProperty('--surface-soft', surfaceSoft);
  s.setProperty('--ink', ink);
  s.setProperty('--muted', muted);
  s.setProperty('--switch-bg', switchBg);
  s.setProperty('--main', activeMain);
  s.setProperty('--main-strong', activeStrong);
  s.setProperty('--accent', activeAccent);
  s.setProperty('--gold', activeGold);
  s.setProperty('--main-rgb', `${mr}, ${mg}, ${mb}`);
  s.setProperty('--card-rgb', `${cr}, ${cg}, ${cb}`);
  s.setProperty('--edge', dark ? `rgba(255, 255, 255, 0.11)` : `rgba(${ir}, ${ig}, ${ib}, 0.11)`);
  s.setProperty('--hover-edge', dark ? rgba(activeAccent, 0.38) : rgba(p.main, 0.28));
  s.setProperty('--soft', dark ? softDark : softLight);
  s.setProperty('--soft-ink', dark ? softInkDark : softInkLight);
  s.setProperty('--btn-bg', dark
    ? `linear-gradient(180deg, ${hslToHex(h, clamp(rawS * 0.42, 12, 34), 19)} 0%, ${hslToHex(h, clamp(rawS * 0.45, 12, 36), 13)} 100%)`
    : `linear-gradient(180deg, ${hslToHex(h, clamp(rawS * 0.35, 10, 28), 99)} 0%, ${hslToHex(h, clamp(rawS * 0.48, 14, 38), 91)} 100%)`);
  s.setProperty('--btn-hover', dark
    ? `linear-gradient(180deg, ${hslToHex(h, clamp(rawS * 0.45, 14, 36), 24)} 0%, ${hslToHex(h, clamp(rawS * 0.45, 14, 36), 17)} 100%)`
    : `linear-gradient(180deg, ${hslToHex(h, clamp(rawS * 0.42, 12, 32), 96)} 0%, ${hslToHex(h, clamp(rawS * 0.55, 16, 44), 87)} 100%)`);
  s.setProperty('--btn-border', dark ? `rgba(255, 255, 255, 0.14)` : rgba(p.main, 0.18));
  s.setProperty('--glass-surface', dark
    ? `linear-gradient(160deg, rgba(${cr}, ${cg}, ${cb}, var(--glass-hi, 0.78)) 0%, ${rgba(bg, 'var(--glass-lo, 0.58)')} 100%)`
    : `linear-gradient(160deg, rgba(255, 255, 255, var(--glass-hi, 0.84)) 0%, rgba(${cr}, ${cg}, ${cb}, var(--glass-lo, 0.66)) 100%)`);
  s.setProperty('--glass-btn-bg', dark
    ? `linear-gradient(160deg, ${rgba(hslToHex(h, clamp(rawS * 0.48, 14, 38), 22), 'var(--glass-btn-hi, 0.80)')} 0%, ${rgba(bg, 'var(--glass-btn-lo, 0.60)')} 100%)`
    : `linear-gradient(160deg, rgba(255, 255, 255, var(--glass-btn-hi, 0.88)) 0%, ${rgba(surfaceSoft, 'var(--glass-btn-lo, 0.68)')} 100%)`);
  s.setProperty('--glass-btn-hover', dark
    ? `linear-gradient(160deg, ${rgba(hslToHex(h, clamp(rawS * 0.5, 14, 40), 28), 0.88)} 0%, ${rgba(card, 0.74)} 100%)`
    : `linear-gradient(160deg, rgba(255, 255, 255, 0.96) 0%, ${rgba(softLight, 0.82)} 100%)`);
  s.setProperty('--tone-info-bg', dark ? infoBgDark : infoBgLight);
  s.setProperty('--tone-info-glass', dark ? infoGlassDark : infoGlassLight);
  s.setProperty('--tone-info-edge', dark ? rgba(activeAccent, 0.30) : rgba(p.main, 0.24));
  s.setProperty('--tone-info-ink', dark ? activeAccent : p.mainStrong);
  s.setProperty('--tone-vault-bg', dark ? vaultBgDark : vaultBgLight);
  s.setProperty('--tone-vault-glass', dark ? vaultGlassDark : vaultGlassLight);
  s.setProperty('--tone-vault-edge', dark ? rgba(hslToHex(vh, 30, 72), 0.24) : rgba(hslToHex(vh, 32, 34), 0.20));
  s.setProperty('--tone-vault-ink', dark ? hslToHex(vh, 34, 80) : hslToHex(vh, 34, 28));
  s.setProperty('--logo-1', p.logo[0]);
  s.setProperty('--logo-2', p.logo[1]);
  s.setProperty('--logo-dot', p.logo[2]);
  s.setProperty('--primary-grad', dark ? gradDark : gradLight);
  s.setProperty('--primary-grad-glass', dark ? gradDark : gradLightGlass);
  s.setProperty('--primary-grad-hover', dark ? gradDarkHover : gradLightHover);
  s.setProperty('--primary-shadow', rgba(dark ? p.darkMainStrong : p.mainStrong, 0.38));
  s.setProperty('--bubble-mine-bg', dark ? gradDark : gradLight);
  s.setProperty('--bubble-mine-glass', dark ? gradDark : gradLightGlass);
  s.setProperty('--focus-ring', rgba(activeMain, 0.22));
  s.setProperty('--glass-nav-active', dark
    ? `linear-gradient(160deg, ${rgba(p.darkMainStrong, 0.84)}, ${rgba(softDark, 0.76)})`
    : `linear-gradient(160deg, rgba(255, 255, 255, 0.96), ${rgba(softLight, 0.88)})`);
  s.setProperty('--mesh-1', dark ? rgba(meshDark1, 0.38) : rgba(meshLight1, 0.34));
  s.setProperty('--mesh-2', dark ? rgba(meshDark2, 0.30) : rgba(meshLight2, 0.32));
  s.setProperty('--mesh-3', dark ? rgba(meshDark3, 0.28) : rgba(meshLight3, 0.28));
  s.setProperty('--mesh-4', dark ? rgba(meshDark4, 0.22) : rgba(meshLight4, 0.28));

  try {
    const boot: Record<string, string> = {
      '--bg': bg,
      '--bg-grad': bgGrad,
      '--ink': ink,
      '--muted': muted,
      '--logo-1': p.logo[0],
      '--logo-2': p.logo[1],
      '--logo-dot': p.logo[2],
      '--main': activeMain,
      '--gold': activeGold,
      '--mesh-1': s.getPropertyValue('--mesh-1'),
      '--mesh-2': s.getPropertyValue('--mesh-2'),
      '--mesh-3': s.getPropertyValue('--mesh-3'),
      '--mesh-4': s.getPropertyValue('--mesh-4'),
    };
    localStorage.setItem('paletteBoot', JSON.stringify(boot));
    localStorage.setItem('paletteBootDark', dark ? '1' : '0');
  } catch {}

  return p;
}
