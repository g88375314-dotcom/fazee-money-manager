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
  logo: [string, string, string];
  swatch: [string, string, string];
  chart: string[];
};

export const PRESETS: PalettePreset[] = [
  {
    id: 'mineral',
    name: 'Mineral',
    main: '#245f63',
    mainStrong: '#1a474b',
    accent: '#2f7d82',
    gold: '#b59155',
    darkMain: '#3f9b9f',
    darkMainStrong: '#2c787c',
    darkAccent: '#68b8bb',
    logo: ['#1e2027', '#2b676b', '#dfbe82'],
    swatch: ['#1e2027', '#2b676b', '#dfbe82'],
    chart: ['#2A6F73', '#C29A5B', '#4A5568', '#9E5A63', '#5E8B8A', '#7C6F8E', '#8A9BB0', '#405D63'],
  },
  {
    id: 'midnight',
    name: 'Midnight',
    main: '#2b4a7a',
    mainStrong: '#1c3358',
    accent: '#426aa8',
    gold: '#b89b6a',
    darkMain: '#5280c7',
    darkMainStrong: '#345b96',
    darkAccent: '#7ca3e0',
    logo: ['#141d2e', '#2d538c', '#c9d6ec'],
    swatch: ['#141d2e', '#2d538c', '#c9d6ec'],
    chart: ['#2B4A7A', '#C2A16B', '#4B6B8A', '#8E5A6E', '#5F84B8', '#6D688A', '#8A9DB5', '#3B526B'],
  },
  {
    id: 'botanical',
    name: 'Botanical',
    main: '#2d6148',
    mainStrong: '#1e4633',
    accent: '#438264',
    gold: '#b89a64',
    darkMain: '#4d9e77',
    darkMainStrong: '#327857',
    darkAccent: '#78be9b',
    logo: ['#192520', '#2f6b4e', '#dbc596'],
    swatch: ['#192520', '#2f6b4e', '#dbc596'],
    chart: ['#2D6148', '#C6A366', '#4E6B5D', '#A36662', '#64947C', '#7D748E', '#8FA39B', '#3E574A'],
  },
  {
    id: 'burgundy',
    name: 'Burgundy',
    main: '#7a2e43',
    mainStrong: '#571e2f',
    accent: '#a0465f',
    gold: '#be9a62',
    darkMain: '#c25b76',
    darkMainStrong: '#963b54',
    darkAccent: '#dc859c',
    logo: ['#29161d', '#7e3046', '#e2c28e'],
    swatch: ['#29161d', '#7e3046', '#e2c28e'],
    chart: ['#7A2E43', '#C9A46B', '#5A4A5E', '#4F7A78', '#A6546A', '#85708F', '#A38B94', '#5E3845'],
  },
  {
    id: 'espresso',
    name: 'Espresso',
    main: '#6d4a34',
    mainStrong: '#4e3323',
    accent: '#94684b',
    gold: '#c29b5b',
    darkMain: '#b88360',
    darkMainStrong: '#8e5f41',
    darkAccent: '#d6a989',
    logo: ['#261d18', '#785038', '#e3c48e'],
    swatch: ['#261d18', '#785038', '#e3c48e'],
    chart: ['#6D4A34', '#C4A062', '#4F6366', '#9C5B5C', '#9E7458', '#7D6E7D', '#A8988A', '#574337'],
  },
  {
    id: 'plum',
    name: 'Plum',
    main: '#593e73',
    mainStrong: '#3e2954',
    accent: '#7a5a9c',
    gold: '#c09c66',
    darkMain: '#9772bd',
    darkMainStrong: '#704f94',
    darkAccent: '#b89ad6',
    logo: ['#1f1829', '#5f427d', '#e1c594'],
    swatch: ['#1f1829', '#5f427d', '#e1c594'],
    chart: ['#593E73', '#C9A36B', '#4A6275', '#9E5A72', '#8264A1', '#5D8785', '#9B92AB', '#473B59'],
  },
  {
    id: 'ocean',
    name: 'Ocean',
    main: '#1c657e',
    mainStrong: '#124659',
    accent: '#348ba8',
    gold: '#b89c6a',
    darkMain: '#42a3c2',
    darkMainStrong: '#277996',
    darkAccent: '#74c2db',
    logo: ['#142026', '#1e6e8a', '#dbc8a0'],
    swatch: ['#142026', '#1e6e8a', '#dbc8a0'],
    chart: ['#1C657E', '#C4A66E', '#4C5E70', '#9E6166', '#4E9BB3', '#716D8C', '#8CA6B5', '#32505E'],
  },
  {
    id: 'graphite',
    name: 'Graphite',
    main: '#353b47',
    mainStrong: '#22262e',
    accent: '#576175',
    gold: '#b89b62',
    darkMain: '#8e98ab',
    darkMainStrong: '#616b7d',
    darkAccent: '#b4bccb',
    logo: ['#181a1f', '#3d4452', '#d9bc7e'],
    swatch: ['#181a1f', '#3d4452', '#d9bc7e'],
    chart: ['#353B47', '#C4A362', '#527375', '#945B62', '#647087', '#7A6F85', '#9AA3B2', '#474F5E'],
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

const rgba = (hex: string, alpha: number) => {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
};

function deriveCustom(hex: string): PalettePreset {
  const [h, s, l] = hexToHsl(hex);
  const sat = clamp(s, 14, 78);
  const lightMainL = clamp(l, 22, 42);
  const main = hslToHex(h, sat, lightMainL);
  const mainStrong = hslToHex(h, clamp(sat + 4, 14, 82), clamp(lightMainL - 11, 14, 30));
  const accent = hslToHex(h + 10, clamp(sat, 16, 78), clamp(lightMainL + 11, 34, 54));
  const gold = hslToHex(h + 38, clamp(sat * 0.55, 22, 52), 56);
  const darkMain = hslToHex(h, clamp(sat, 18, 72), 54);
  const darkMainStrong = hslToHex(h, clamp(sat, 16, 72), 38);
  const darkAccent = hslToHex(h + 10, clamp(sat, 18, 76), 68);
  const logoStart = hslToHex(h, clamp(sat * 0.5, 10, 34), 14);
  const logoEnd = hslToHex(h, clamp(sat, 18, 72), 34);
  const logoDot = hslToHex(h + 42, clamp(sat * 0.55, 28, 60), 74);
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
    logo: [logoStart, logoEnd, logoDot],
    swatch: [logoStart, main, logoDot],
    chart: [
      main,
      hslToHex(h + 42, 46, 54),
      hslToHex(h + 180, 22, 42),
      hslToHex(h + 148, 34, 48),
      hslToHex(h + 18, 36, 58),
      hslToHex(h + 260, 24, 50),
      hslToHex(h + 210, 22, 62),
      hslToHex(h - 12, 26, 34),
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

export function applyPalette(dark: boolean, id = getPaletteId(), customHex = getCustomColor()): PalettePreset {
  const p = getActivePalette(id, customHex);
  const root = document.documentElement;
  const s = root.style;
  const [h] = hexToHsl(p.main);
  const [, rawS] = hexToHsl(p.main);
  const softSat = clamp(rawS * 0.45, 10, 32);

  const activeMain = dark ? p.darkMain : p.main;
  const activeStrong = dark ? p.darkMainStrong : p.mainStrong;
  const activeAccent = dark ? p.darkAccent : p.accent;
  const activeGold = dark ? p.logo[2] : p.gold;
  const softLight = hslToHex(h, softSat, 92);
  const softInkLight = hslToHex(h, clamp(rawS, 14, 55), 22);
  const softDark = hslToHex(h, clamp(rawS * 0.5, 12, 34), 16);
  const softInkDark = hslToHex(h, clamp(rawS * 0.65, 16, 56), 82);
  const [mr, mg, mb] = hexToRgb(activeMain);

  const meshLight1 = hslToHex(h, clamp(rawS * 0.65, 18, 48), 62);
  const meshLight2 = hslToHex(h + 215, 24, 77);
  const meshLight3 = hslToHex(h + 38, 44, 74);
  const meshLight4 = hslToHex(h + 6, clamp(rawS * 0.42, 14, 34), 72);

  const meshDark1 = hslToHex(h, clamp(rawS * 0.68, 18, 48), 32);
  const meshDark2 = hslToHex(h + 225, 22, 30);
  const meshDark3 = hslToHex(h + 40, 42, 48);
  const meshDark4 = hslToHex(h + 8, clamp(rawS * 0.5, 14, 36), 22);

  const gradLight = `linear-gradient(155deg, ${p.logo[0]} 0%, ${p.main} 100%)`;
  const gradLightGlass = `linear-gradient(155deg, ${rgba(p.logo[0], 0.94)} 0%, ${rgba(p.main, 0.96)} 100%)`;
  const gradLightHover = `linear-gradient(155deg, ${hslToHex(h, clamp(rawS * 0.4, 8, 28), 14)} 0%, ${p.mainStrong} 100%)`;
  const gradDark = `linear-gradient(155deg, ${p.darkMain} 0%, ${p.darkMainStrong} 100%)`;
  const gradDarkHover = `linear-gradient(155deg, ${hslToHex(h, clamp(rawS, 18, 72), 60)} 0%, ${hslToHex(h, clamp(rawS, 16, 72), 44)} 100%)`;

  s.setProperty('--main', activeMain);
  s.setProperty('--main-strong', activeStrong);
  s.setProperty('--accent', activeAccent);
  s.setProperty('--gold', activeGold);
  s.setProperty('--main-rgb', `${mr}, ${mg}, ${mb}`);
  s.setProperty('--soft', dark ? softDark : softLight);
  s.setProperty('--soft-ink', dark ? softInkDark : softInkLight);
  s.setProperty('--hover-edge', dark ? rgba(activeAccent, 0.34) : rgba(p.main, 0.25));
  s.setProperty('--logo-1', p.logo[0]);
  s.setProperty('--logo-2', p.logo[1]);
  s.setProperty('--logo-dot', p.logo[2]);
  s.setProperty('--primary-grad', dark ? gradDark : gradLight);
  s.setProperty('--primary-grad-glass', dark ? gradDark : gradLightGlass);
  s.setProperty('--primary-grad-hover', dark ? gradDarkHover : gradLightHover);
  s.setProperty('--primary-shadow', rgba(dark ? p.darkMainStrong : p.mainStrong, 0.36));
  s.setProperty('--bubble-mine-bg', dark ? gradDark : gradLight);
  s.setProperty('--bubble-mine-glass', dark ? gradDark : gradLightGlass);
  s.setProperty('--focus-ring', rgba(activeMain, 0.20));
  s.setProperty('--glass-nav-active', dark
    ? `linear-gradient(160deg, ${rgba(p.darkMainStrong, 0.78)}, ${rgba(softDark, 0.72)})`
    : `linear-gradient(160deg, rgba(255, 255, 255, 0.95), ${rgba(softLight, 0.86)})`);
  s.setProperty('--mesh-1', dark ? rgba(meshDark1, 0.26) : rgba(meshLight1, 0.24));
  s.setProperty('--mesh-2', dark ? rgba(meshDark2, 0.22) : rgba(meshLight2, 0.26));
  s.setProperty('--mesh-3', dark ? rgba(meshDark3, 0.14) : rgba(meshLight3, 0.22));
  s.setProperty('--mesh-4', dark ? rgba(meshDark4, 0.22) : rgba(meshLight4, 0.25));

  try {
    const boot: Record<string, string> = {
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
