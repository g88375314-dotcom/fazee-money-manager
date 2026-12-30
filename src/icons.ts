const svg = (d: string, size = 18, extra = '') =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${d}</svg>`;

export const icons = {
  logo: `<svg class="brand-mark" width="36" height="36" viewBox="0 0 64 64" fill="none" aria-hidden="true">
    <defs>
      <clipPath id="fazee-clip"><rect width="64" height="64" rx="16"/></clipPath>
      <linearGradient id="fazee-bg" x1="4" y1="2" x2="60" y2="62" gradientUnits="userSpaceOnUse">
        <stop style="stop-color:var(--logo-1,#122628)"/>
        <stop offset="0.55" style="stop-color:color-mix(in srgb, var(--logo-1,#122628) 55%, var(--logo-2,#257276))"/>
        <stop offset="1" style="stop-color:var(--logo-2,#257276)"/>
      </linearGradient>
      <linearGradient id="fazee-top" x1="12" y1="11" x2="50" y2="28" gradientUnits="userSpaceOnUse">
        <stop stop-color="#FFFFFF"/>
        <stop offset="1" stop-color="#E4EDF2"/>
      </linearGradient>
      <linearGradient id="fazee-leaf" x1="12" y1="48" x2="40" y2="26" gradientUnits="userSpaceOnUse">
        <stop style="stop-color:var(--logo-2,#257276)"/>
        <stop offset="1" style="stop-color:var(--logo-dot,#E2C286)"/>
      </linearGradient>
      <linearGradient id="fazee-bar" x1="30" y1="54" x2="56" y2="26" gradientUnits="userSpaceOnUse">
        <stop style="stop-color:var(--logo-2,#257276)"/>
        <stop offset="1" style="stop-color:var(--logo-dot,#E2C286)"/>
      </linearGradient>
    </defs>
    <g clip-path="url(#fazee-clip)">
      <rect width="64" height="64" fill="url(#fazee-bg)"/>
      <path d="M-4 32 C2 12, 16 0, 38 -4 L-4 -4 Z" fill="var(--logo-dot,#E2C286)" fill-opacity="0.18"/>
      <path d="M64 14 C44 24, 22 40, -2 62 L-2 68 L68 68 Z" fill="#000000" fill-opacity="0.18"/>
      <path d="M22 68 C42 62, 56 48, 68 28 L68 68 Z" fill="var(--logo-dot,#E2C286)" fill-opacity="0.22"/>
      <path d="M11 32.5 C11 18.5 18 11 33.5 11 H49.5 C46 19.2 39.8 22.8 30.5 22.8 C21.5 22.8 15.5 25.8 11 32.5 Z" fill="url(#fazee-top)"/>
      <path d="M11.8 50.5 C12.8 36 20.8 27 38.5 26.8 C35.5 39.6 26.8 47.6 13.8 49.4 Z" fill="url(#fazee-leaf)"/>
      <path d="M13 49 C18.5 41 25.5 35 34.8 30" stroke="url(#fazee-bg)" stroke-width="2.3" stroke-linecap="round"/>
      <rect x="30" y="45" width="4.6" height="9" rx="1.6" fill="url(#fazee-bar)" fill-opacity="0.46"/>
      <rect x="36.8" y="40.5" width="4.6" height="13.5" rx="1.6" fill="url(#fazee-bar)" fill-opacity="0.68"/>
      <rect x="43.6" y="35.5" width="4.6" height="18.5" rx="1.6" fill="url(#fazee-bar)" fill-opacity="0.86"/>
      <rect x="50.4" y="29.8" width="4.6" height="24.2" rx="1.6" fill="url(#fazee-bar)"/>
      <path d="M27.5 45 C36 41.2 44.2 35.2 52.2 25.6" stroke="var(--logo-dot,#E2C286)" stroke-width="2.8" stroke-linecap="round"/>
      <path d="M47 25.8 L54.6 22.6 L53.6 30.6 Z" fill="var(--logo-dot,#E2C286)"/>
    </g>
    <rect x="0.75" y="0.75" width="62.5" height="62.5" rx="15.25" stroke="rgba(255,255,255,0.22)" stroke-width="1.5"/>
  </svg>`,
  pencil: svg('<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4Z"/>', 16),
  undo: svg('<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>', 16),
  trash: svg('<path d="M3 6h18"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M10 11v6M14 11v6"/>', 16),
  dots: svg('<circle cx="12" cy="5" r="1.5" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none"/><circle cx="12" cy="19" r="1.5" fill="currentColor" stroke="none"/>', 16),
  plus: svg('<path d="M12 5v14M5 12h14"/>', 16),
  tag: svg('<path d="M12 2H2v10l9.29 9.29c.94.94 2.48.94 3.42 0l6.58-6.58c.94-.94.94-2.48 0-3.42L12 2Z"/><circle cx="7" cy="7" r="1.2" fill="currentColor" stroke="none"/>', 16),
  receipt: svg('<path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z"/><path d="M8 7h8M8 11h8M8 15h5"/>', 16),
  check: svg('<path d="M20 6 9 17l-5-5"/>', 15),
  close: svg('<path d="M18 6 6 18M6 6l12 12"/>', 16),
  repeat: svg('<path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="m7 22-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/>', 16),
  chevron: svg('<path d="m6 9 6 6 6-6"/>', 16),
  eye: svg('<path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>', 16),
  eyeOff: svg('<path d="M9.88 9.88a3 3 0 1 0 4.24 4.24"/><path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"/><path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61"/><line x1="2" x2="22" y1="2" y2="22"/>', 16),
  history: svg('<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l3 2"/>', 18),
  card: svg('<rect x="2" y="5" width="20" height="14" rx="3"/><path d="M2 10h20"/><path d="M6 15h4"/>', 16),
  info: svg('<circle cx="12" cy="12" r="9"/><path d="M12 16v-4"/><path d="M12 8h.01"/>', 16),
};
