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
  /** Optional 60 / 30 / 10 rule palette: [60% body, 30% structure, 10% accent]. */
  ratio?: [string, string, string];
  /** Optional explicit text color on primary/structural button fills. */
  onMain?: string;
  onDarkMain?: string;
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
  {
    id: 'storm',
    name: 'Storm Grey',
    main: '#1C1D20',
    mainStrong: '#121316',
    accent: '#3E4249',
    gold: '#FF5F00',
    darkMain: '#5A6068',
    darkMainStrong: '#393E45',
    darkAccent: '#FF5F00',
    onMain: '#F5F6F7',
    onDarkMain: '#F5F6F7',
    lightBg: '#5A6068',
    lightBg2: '#626871',
    lightBg3: '#4E545C',
    lightCard: '#1C1D20',
    lightSurfaceSoft: '#2A2C31',
    lightInk: '#F3F4F6',
    lightMuted: '#DFE3E8',
    lightSwitch: '#3B3F47',
    darkBg: '#1C1D20',
    darkBg2: '#23252A',
    darkBg3: '#141518',
    darkCard: '#2E3238',
    darkSurfaceSoft: '#3A3F47',
    darkInk: '#F3F4F6',
    darkMuted: '#C7CDD6',
    darkSwitch: '#4A5059',
    logo: ['#1C1D20', '#5A6068', '#FF5F00'],
    swatch: ['#5A6068', '#1C1D20', '#FF5F00'],
    ratio: ['#5A6068', '#1C1D20', '#FF5F00'],
    chart: ['#FF5F00', '#9EA6B2', '#5A6068', '#D96B27', '#7C8591', '#454A52', '#C5CBD4', '#2F3338'],
  },
  {
    id: 'desert',
    name: 'Desert Sand',
    main: '#5B5E3C',
    mainStrong: '#43462B',
    accent: '#767A4F',
    gold: '#FFD21F',
    darkMain: '#767A4F',
    darkMainStrong: '#5B5E3C',
    darkAccent: '#FFD21F',
    onMain: '#F6F2E8',
    onDarkMain: '#F6F2E8',
    lightBg: '#D8C3A0',
    lightBg2: '#DFCDA9',
    lightBg3: '#CDB691',
    lightCard: '#E6D6BA',
    lightSurfaceSoft: '#CEB996',
    lightInk: '#222417',
    lightMuted: '#4A4D33',
    lightSwitch: '#B2A17E',
    darkBg: '#202216',
    darkBg2: '#27291B',
    darkBg3: '#181A10',
    darkCard: '#303322',
    darkSurfaceSoft: '#3D412B',
    darkInk: '#F2E7D3',
    darkMuted: '#C2B79D',
    darkSwitch: '#5B5E3C',
    logo: ['#5B5E3C', '#74784E', '#FFD21F'],
    swatch: ['#D8C3A0', '#5B5E3C', '#FFD21F'],
    ratio: ['#D8C3A0', '#5B5E3C', '#FFD21F'],
    chart: ['#5B5E3C', '#FFD21F', '#8F805E', '#A8915C', '#767A4F', '#C4A86B', '#6A654B', '#43462B'],
  },
  {
    id: 'polar',
    name: 'Polar White',
    main: '#9CC6E0',
    mainStrong: '#76A9C9',
    accent: '#5F9AC0',
    gold: '#E4002B',
    darkMain: '#9CC6E0',
    darkMainStrong: '#5F8FAD',
    darkAccent: '#E4002B',
    onMain: '#122431',
    onDarkMain: '#0E1C26',
    lightBg: '#F1F3F4',
    lightBg2: '#F7F8F9',
    lightBg3: '#E4EAEE',
    lightCard: '#FFFFFF',
    lightSurfaceSoft: '#DDEBF3',
    lightInk: '#13222E',
    lightMuted: '#41596B',
    lightSwitch: '#9CC6E0',
    darkBg: '#0E1821',
    darkBg2: '#13212D',
    darkBg3: '#091117',
    darkCard: '#192938',
    darkSurfaceSoft: '#22374B',
    darkInk: '#F1F3F4',
    darkMuted: '#9CC6E0',
    darkSwitch: '#355169',
    logo: ['#1D3547', '#9CC6E0', '#E4002B'],
    swatch: ['#F1F3F4', '#9CC6E0', '#E4002B'],
    ratio: ['#F1F3F4', '#9CC6E0', '#E4002B'],
    chart: ['#9CC6E0', '#E4002B', '#547D99', '#75A5C4', '#2F5570', '#B3D3E7', '#9E384B', '#406580'],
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

function relLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

const contrastInk = (bgHex: string, darkInk = '#141619', lightInk = '#F6F7F8') =>
  relLuminance(bgHex) > 0.36 ? darkInk : lightInk;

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
  // Dark mode elevation: background (darkest) < card (lighter) < popup (lightest).
  const card = dark ? p.darkCard : p.lightCard;
  const cardIsDark = dark || relLuminance(card) < 0.2;
  document.documentElement.dataset.palette = p.id;
  document.documentElement.dataset.surface = cardIsDark ? 'dark' : 'light';
  const [, , darkBgL] = hexToHsl(bg);
  const [, , darkCardL] = hexToHsl(card);
  const popupSat = clamp(rawS * 0.34, 8, 28);
  const popupL = cardIsDark ? Math.max(darkCardL + 8, darkBgL + 13, 22) : 99.5;
  const popupBg = cardIsDark ? hslToHex(h, popupSat, clamp(popupL, 20, 32)) : '#ffffff';
  const popupEdge = cardIsDark ? rgba(hslToHex(h, clamp(rawS * 0.3, 8, 24), 82), 0.22) : rgba(p.main, 0.16);
  const surfaceSoft = dark ? p.darkSurfaceSoft : p.lightSurfaceSoft;
  const ink = dark ? p.darkInk : p.lightInk;
  const muted = dark ? p.darkMuted : p.lightMuted;
  const switchBg = dark ? p.darkSwitch : p.lightSwitch;
  // 60 / 30 / 10 palette tokens (60% body, 30% structural, 10% accent only).
  const c60 = p.ratio ? (dark ? bg : p.ratio[0]) : bg;
  const c30 = p.ratio ? (dark ? activeMain : p.ratio[1]) : activeMain;
  const c10 = p.ratio ? p.ratio[2] : activeGold;
  const [c10r, c10g, c10b] = hexToRgb(c10);
  const c10Ink = contrastInk(c10);
  const onPrimary = dark
    ? (p.onDarkMain ?? contrastInk(activeMain))
    : (p.onMain ?? contrastInk(activeMain));
  const softLight = hslToHex(h, softSat, 89);
  const softInkLight = hslToHex(h, clamp(rawS, 16, 58), 21);
  const softDark = hslToHex(h, clamp(rawS * 0.55, 14, 38), 18);
  const softInkDark = hslToHex(h, clamp(rawS * 0.65, 18, 58), 84);
  const [mr, mg, mb] = hexToRgb(activeMain);
  const [ir, ig, ib] = hexToRgb(ink);
  const [cr, cg, cb] = hexToRgb(card);
  const [pr, pg, pb] = hexToRgb(popupBg);

  // Subtle hue nudge keeps semantic status colors native to the active palette temperature.
  const hueNudge = (base: number) => {
    const delta = ((h - base + 540) % 360) - 180;
    return (base + clamp(delta * 0.12, -14, 14) + 360) % 360;
  };
  const posH = hueNudge(158);
  const negH = hueNudge(348);
  const warnH = hueNudge(38);
  const posHex = cardIsDark ? hslToHex(posH, 42, 62) : hslToHex(posH, 52, 26);
  const negHex = cardIsDark ? hslToHex(negH, 54, 70) : hslToHex(negH, 52, 38);
  const warnHex = cardIsDark ? hslToHex(warnH, 50, 72) : hslToHex(warnH, 60, 30);

  // Eased multi-stop gradient helper for smooth fades with zero hard bands.
  const easedGrad = (angle: string, c1: string, c2: string, c3?: string) =>
    c3
      ? `linear-gradient(${angle}, ${c1} 0%, ${c2} 50%, ${c3} 100%)`
      : `linear-gradient(${angle}, ${c1} 0%, color-mix(in srgb, ${c1} 68%, ${c2}) 28%, color-mix(in srgb, ${c1} 32%, ${c2}) 68%, ${c2} 100%)`;

  // Subtle ambient washes that preserve the 60% body color.
  const meshLight1 = hslToHex(h, clamp(rawS * 0.65, 16, 48), 64);
  const meshLight2 = hslToHex(h + 20, clamp(rawS * 0.48, 14, 40), 72);
  const meshLight3 = hslToHex(h - 20, clamp(rawS * 0.44, 12, 38), 74);
  const meshLight4 = hslToHex(h + 36, 36, 74);

  const meshDark1 = hslToHex(h, clamp(rawS * 0.72, 18, 52), 34);
  const meshDark2 = hslToHex(h + 24, clamp(rawS * 0.56, 14, 42), 26);
  const meshDark3 = hslToHex(h - 20, clamp(rawS * 0.52, 14, 40), 28);
  const meshDark4 = hslToHex(h + 38, 36, 32);

  const bgGrad = `linear-gradient(158deg, ${bg} 0%, color-mix(in srgb, ${bg} 62%, ${bg2}) 26%, ${bg2} 52%, color-mix(in srgb, ${bg2} 54%, ${bg3}) 78%, ${bg3} 100%)`;

  // Primary / structural buttons follow the 30% color (10% accent stays reserved for micro-accents).
  const gradLight = p.ratio
    ? easedGrad('155deg', p.main, p.mainStrong)
    : easedGrad('155deg', p.logo[0], p.main);
  const gradLightGlass = p.ratio
    ? easedGrad('155deg', rgba(p.main, 0.94), rgba(p.mainStrong, 0.96))
    : easedGrad('155deg', rgba(p.logo[0], 0.94), rgba(p.main, 0.96));
  const gradLightHover = p.ratio
    ? easedGrad('155deg', p.mainStrong, hslToHex(h, clamp(rawS * 0.45, 8, 36), clamp(hexToHsl(p.mainStrong)[2] - 7, 8, 60)))
    : easedGrad('155deg', hslToHex(h, clamp(rawS * 0.45, 8, 30), 13), p.mainStrong);
  const gradDark = easedGrad('155deg', p.darkMain, p.darkMainStrong);
  const gradDarkHover = easedGrad('155deg', hslToHex(h, clamp(rawS, 14, 62), 62), hslToHex(h, clamp(rawS, 12, 62), 44));

  // Harmonized Info, Vault, Pos, Neg, Warn card surfaces with eased fades.
  const infoBgLight = p.ratio && !cardIsDark
    ? easedGrad('160deg', rgba(card, 0.96), rgba(surfaceSoft, 0.92))
    : easedGrad('160deg', rgba(hslToHex(h, clamp(rawS * 0.54, 14, 40), 94), 0.96), rgba(hslToHex(h, clamp(rawS * 0.6, 16, 44), 89), 0.92));
  const infoGlassLight = easedGrad('160deg', rgba(card, 'var(--glass-hi, 0.84)'), rgba(surfaceSoft, 'var(--glass-lo, 0.64)'));
  const infoBgDark = easedGrad('160deg', rgba(hslToHex(h, clamp(rawS * 0.48, 12, 38), clamp(darkCardL + 5, 16, 26)), 0.95), rgba(card, 0.94));
  const infoGlassDark = easedGrad('160deg', rgba(hslToHex(h, clamp(rawS * 0.52, 14, 40), clamp(darkCardL + 8, 19, 30)), 'var(--glass-hi, 0.80)'), rgba(card, 'var(--glass-lo, 0.62)'));

  const vh = h - 22;
  const vaultBgLight = p.ratio && !cardIsDark
    ? easedGrad('160deg', rgba(card, 0.96), rgba(surfaceSoft, 0.86))
    : easedGrad('160deg', rgba(hslToHex(vh, clamp(rawS * 0.34, 10, 26), 94), 0.96), rgba(hslToHex(vh, clamp(rawS * 0.38, 12, 30), 89), 0.92));
  const vaultGlassLight = easedGrad('160deg', rgba(card, 'var(--glass-hi, 0.84)'), rgba(surfaceSoft, 'var(--glass-lo, 0.62)'));
  const vaultBgDark = easedGrad('160deg', rgba(hslToHex(vh, clamp(rawS * 0.32, 10, 26), clamp(darkCardL + 4, 15, 25)), 0.95), rgba(card, 0.94));
  const vaultGlassDark = easedGrad('160deg', rgba(hslToHex(vh, clamp(rawS * 0.36, 12, 28), clamp(darkCardL + 7, 18, 28)), 'var(--glass-hi, 0.80)'), rgba(card, 'var(--glass-lo, 0.62)'));

  const posBgLight = easedGrad('160deg', rgba(hslToHex(posH, 40, 94), 0.96), rgba(hslToHex(posH, 42, 89), 0.92));
  const posBgDark = easedGrad('160deg', rgba(hslToHex(posH, 30, clamp(darkCardL + 5, 16, 24)), 0.95), rgba(card, 0.94));
  const negBgLight = easedGrad('160deg', rgba(hslToHex(negH, 44, 95), 0.96), rgba(hslToHex(negH, 44, 90), 0.92));
  const negBgDark = easedGrad('160deg', rgba(hslToHex(negH, 32, clamp(darkCardL + 5, 16, 24)), 0.95), rgba(card, 0.94));
  const warnBgLight = easedGrad('160deg', rgba(hslToHex(warnH, 52, 95), 0.96), rgba(hslToHex(warnH, 48, 89), 0.92));
  const warnBgDark = easedGrad('160deg', rgba(hslToHex(warnH, 34, clamp(darkCardL + 5, 16, 24)), 0.95), rgba(card, 0.94));

  // Palette-tinted shadows (no flat neutral gray smudges on colored surfaces).
  const shadowInk = cardIsDark ? hslToHex(h, clamp(rawS * 0.5, 12, 38), 3) : hslToHex(h, clamp(rawS * 0.4, 10, 30), 16);
  s.setProperty('--shadow-tint', shadowInk);
  s.setProperty('--c60', c60);
  s.setProperty('--c30', c30);
  s.setProperty('--c10', c10);
  s.setProperty('--c10-rgb', `${c10r}, ${c10g}, ${c10b}`);
  s.setProperty('--c10-ink', c10Ink);
  s.setProperty('--on', onPrimary);
  s.setProperty('--on-primary', onPrimary);
  s.setProperty('--primary-border', cardIsDark ? rgba(p.ratio ? c10 : activeAccent, 0.36) : rgba(p.mainStrong, 0.24));
  s.setProperty('--bg', bg);
  s.setProperty('--bg-grad', bgGrad);
  s.setProperty('--card', card);
  s.setProperty('--surface-bg', cardIsDark ? rgba(card, 0.96) : rgba(card, 0.94));
  s.setProperty('--popup-bg', popupBg);
  s.setProperty('--popup-rgb', `${pr}, ${pg}, ${pb}`);
  s.setProperty('--popup-edge', popupEdge);
  s.setProperty('--surface-soft', surfaceSoft);
  s.setProperty('--ink', ink);
  s.setProperty('--muted', muted);
  s.setProperty('--switch-bg', switchBg);
  s.setProperty('--main', activeMain);
  s.setProperty('--main-strong', activeStrong);
  s.setProperty('--accent', activeAccent);
  s.setProperty('--gold', activeGold);
  const [bgr, bgg, bgb] = hexToRgb(bg);
  s.setProperty('--bg-rgb', `${bgr}, ${bgg}, ${bgb}`);
  s.setProperty('--main-rgb', `${mr}, ${mg}, ${mb}`);
  s.setProperty('--card-rgb', `${cr}, ${cg}, ${cb}`);
  s.setProperty('--edge', cardIsDark ? rgba(hslToHex(h, clamp(rawS * 0.25, 6, 20), 86), 0.14) : rgba(ink, 0.12));
  s.setProperty('--hover-edge', p.ratio ? rgba(c10, cardIsDark ? 0.50 : 0.45) : (cardIsDark ? rgba(activeAccent, 0.40) : rgba(p.main, 0.28)));
  s.setProperty('--soft', cardIsDark ? softDark : softLight);
  s.setProperty('--soft-ink', cardIsDark ? softInkDark : softInkLight);
  s.setProperty('--danger', negHex);
  s.setProperty('--danger-bg', cardIsDark ? rgba(hslToHex(negH, 42, 34), 0.24) : rgba(hslToHex(negH, 46, 95), 0.95));
  s.setProperty('--danger-edge', rgba(negHex, cardIsDark ? 0.30 : 0.24));
  s.setProperty('--btn-bg', cardIsDark
    ? easedGrad('180deg', hslToHex(h, clamp(rawS * 0.32, 8, 26), clamp(darkCardL + 8, 19, 28)), hslToHex(h, clamp(rawS * 0.34, 8, 28), clamp(darkCardL + 2, 13, 21)))
    : easedGrad('180deg', hslToHex(h, clamp(rawS * 0.3, 8, 24), 99), hslToHex(h, clamp(rawS * 0.42, 12, 32), 91)));
  s.setProperty('--btn-hover', cardIsDark
    ? easedGrad('180deg', hslToHex(h, clamp(rawS * 0.36, 10, 28), clamp(darkCardL + 13, 24, 33)), hslToHex(h, clamp(rawS * 0.38, 10, 30), clamp(darkCardL + 7, 18, 26)))
    : easedGrad('180deg', hslToHex(h, clamp(rawS * 0.36, 10, 28), 96), hslToHex(h, clamp(rawS * 0.48, 14, 38), 87)));
  s.setProperty('--btn-border', cardIsDark ? rgba(hslToHex(h, 18, 88), 0.16) : rgba(p.main, 0.24));
  s.setProperty('--glass-surface', cardIsDark
    ? easedGrad('160deg', rgba(hslToHex(h, clamp(rawS * 0.38, 8, 30), clamp(darkCardL + 5, 14, 26)), 'var(--glass-hi, 0.84)'), rgba(card, 'var(--glass-lo, 0.68)'))
    : easedGrad('160deg', 'rgba(255, 255, 255, var(--glass-hi, 0.84))', rgba(card, 'var(--glass-lo, 0.68)')));
  s.setProperty('--glass-btn-bg', cardIsDark
    ? easedGrad('160deg', rgba(hslToHex(h, clamp(rawS * 0.4, 10, 32), clamp(darkCardL + 10, 19, 30)), 'var(--glass-btn-hi, 0.84)'), rgba(card, 'var(--glass-btn-lo, 0.68)'))
    : easedGrad('160deg', 'rgba(255, 255, 255, var(--glass-btn-hi, 0.88))', rgba(surfaceSoft, 'var(--glass-btn-lo, 0.68)')));
  s.setProperty('--glass-btn-hover', cardIsDark
    ? easedGrad('160deg', rgba(hslToHex(h, clamp(rawS * 0.42, 10, 34), clamp(darkCardL + 15, 24, 35)), 0.90), rgba(popupBg, 0.78))
    : easedGrad('160deg', 'rgba(255, 255, 255, 0.96)', rgba(softLight, 0.82)));
  s.setProperty('--tone-pos-bg', cardIsDark ? posBgDark : posBgLight);
  s.setProperty('--tone-pos-edge', rgba(posHex, cardIsDark ? 0.26 : 0.22));
  s.setProperty('--tone-pos-ink', posHex);
  s.setProperty('--tone-pos-shadow', rgba(hslToHex(posH, 48, cardIsDark ? 10 : 28), cardIsDark ? 0.42 : 0.14));
  s.setProperty('--tone-neg-bg', cardIsDark ? negBgDark : negBgLight);
  s.setProperty('--tone-neg-edge', rgba(negHex, cardIsDark ? 0.28 : 0.22));
  s.setProperty('--tone-neg-ink', negHex);
  s.setProperty('--tone-neg-shadow', rgba(hslToHex(negH, 48, cardIsDark ? 10 : 32), cardIsDark ? 0.42 : 0.14));
  s.setProperty('--tone-warn-bg', cardIsDark ? warnBgDark : warnBgLight);
  s.setProperty('--tone-warn-edge', rgba(warnHex, cardIsDark ? 0.28 : 0.26));
  s.setProperty('--tone-warn-ink', warnHex);
  s.setProperty('--tone-warn-shadow', rgba(hslToHex(warnH, 52, cardIsDark ? 10 : 30), cardIsDark ? 0.42 : 0.14));
  s.setProperty('--tone-info-bg', cardIsDark ? infoBgDark : infoBgLight);
  s.setProperty('--tone-info-glass', cardIsDark ? infoGlassDark : infoGlassLight);
  s.setProperty('--tone-info-edge', cardIsDark ? rgba(p.ratio ? c10 : activeAccent, p.ratio ? 0.24 : 0.30) : rgba(p.main, 0.28));
  s.setProperty('--tone-info-ink', cardIsDark ? (p.ratio ? c10 : activeAccent) : (relLuminance(p.mainStrong) > 0.32 ? ink : p.mainStrong));
  s.setProperty('--tone-info-shadow', rgba(cardIsDark ? p.darkMainStrong : p.mainStrong, cardIsDark ? 0.42 : 0.16));
  s.setProperty('--tone-vault-bg', cardIsDark ? vaultBgDark : vaultBgLight);
  s.setProperty('--tone-vault-glass', cardIsDark ? vaultGlassDark : vaultGlassLight);
  s.setProperty('--tone-vault-edge', cardIsDark ? rgba(hslToHex(vh, 30, 72), 0.24) : rgba(hslToHex(vh, 32, 34), 0.20));
  s.setProperty('--tone-vault-ink', cardIsDark ? hslToHex(vh, 34, 80) : hslToHex(vh, 34, 28));
  s.setProperty('--tone-vault-shadow', rgba(hslToHex(vh, 32, cardIsDark ? 8 : 26), cardIsDark ? 0.42 : 0.14));
  s.setProperty('--logo-1', p.logo[0]);
  s.setProperty('--logo-2', p.logo[1]);
  s.setProperty('--logo-dot', p.logo[2]);
  s.setProperty('--primary-grad', dark ? gradDark : gradLight);
  s.setProperty('--primary-grad-glass', dark ? gradDark : gradLightGlass);
  s.setProperty('--primary-grad-hover', dark ? gradDarkHover : gradLightHover);
  s.setProperty('--primary-shadow', rgba(dark ? p.darkMainStrong : p.mainStrong, 0.38));
  s.setProperty('--bubble-mine-bg', dark ? gradDark : gradLight);
  s.setProperty('--bubble-mine-glass', dark ? gradDark : gradLightGlass);
  s.setProperty('--focus-ring', rgba(p.ratio ? c10 : activeMain, cardIsDark ? 0.44 : 0.34));
  s.setProperty('--glass-nav-active', cardIsDark
    ? easedGrad('160deg', rgba(p.darkMainStrong, 0.84), rgba(softDark, 0.76))
    : easedGrad('160deg', 'rgba(255, 255, 255, 0.96)', rgba(softLight, 0.88)));
  s.setProperty('--mesh-1', dark ? rgba(meshDark1, p.ratio ? 0.22 : 0.38) : rgba(meshLight1, p.ratio ? 0.18 : 0.34));
  s.setProperty('--mesh-2', dark ? rgba(meshDark2, p.ratio ? 0.18 : 0.30) : rgba(meshLight2, p.ratio ? 0.16 : 0.32));
  s.setProperty('--mesh-3', dark ? rgba(meshDark3, 0.28) : rgba(meshLight3, 0.28));
  s.setProperty('--mesh-4', dark ? rgba(meshDark4, 0.22) : rgba(meshLight4, 0.28));

  try {
    const boot: Record<string, string> = {
      '--bg': bg,
      '--bg-grad': bgGrad,
      '--card': card,
      '--popup-bg': popupBg,
      '--popup-rgb': `${pr}, ${pg}, ${pb}`,
      '--c60': c60,
      '--c30': c30,
      '--c10': c10,
      '--c10-rgb': `${c10r}, ${c10g}, ${c10b}`,
      '--c10-ink': c10Ink,
      '--on': onPrimary,
      '--on-primary': onPrimary,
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
