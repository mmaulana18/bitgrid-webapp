import { ColorPalette, ColorThemeMood } from '../types/bitmap';

export const COLOR_LIBRARIES_STORAGE_KEY = 'bitgrid_color_libraries_v1';

/**
 * Locked Bitgrid brand color tokens.
 * Palette generation defaults to harmonies anchored around this dark-studio editorial spectrum.
 */
export const BRAND_TOKENS = {
  obsidian: '#09090B',
  panel: '#111114',
  accent: '#FF5C35',
  spectrum: ['#F24E1E', '#FF7262', '#A259FF', '#1ABCFE', '#0ACF83'],
} as const;

export const COLOR_THEME_MOODS: Array<{
  id: ColorThemeMood;
  label: string;
  description: string;
}> = [
  {
    id: 'brand-spectrum',
    label: 'Brand Spectrum',
    description: 'High-contrast vivid hues tuned for deep obsidian backdrops',
  },
  {
    id: 'obsidian-coral',
    label: 'Obsidian Coral',
    description: 'Bitgrid vermilion-coral anchored with warm amber and slate',
  },
  {
    id: 'electric-darkroom',
    label: 'Darkroom Vivid',
    description: 'Luminous violet, electric cyan, and emerald studio accents',
  },
  {
    id: 'risograph-ink',
    label: 'Risograph Print',
    description: 'Editorial screen-print pigments paired with archival paper',
  },
  {
    id: 'phosphor-mono',
    label: 'Monochrome Glow',
    description: 'Precision tonal ramp centered on a single luminous accent',
  },
];

export const BUILT_IN_PALETTES: ColorPalette[] = [
  {
    id: 'bitgrid-spectrum',
    name: 'Bitgrid Spectrum',
    colors: ['#F24E1E', '#FF7262', '#A259FF', '#1ABCFE', '#0ACF83'],
    background: '#000000',
    mood: 'brand-spectrum',
  },
  {
    id: 'obsidian-coral',
    name: 'Obsidian Coral',
    colors: ['#FF5C35', '#FF8A65', '#FFB74D', '#F4F4F6'],
    background: '#09090B',
    mood: 'obsidian-coral',
  },
  {
    id: 'darkroom-neon',
    name: 'Darkroom Studio',
    colors: ['#A259FF', '#38BDF8', '#10B981', '#F43F5E'],
    background: '#050507',
    mood: 'electric-darkroom',
  },
  {
    id: 'risograph-editorial',
    name: 'Risograph Press',
    colors: ['#FF4D2E', '#FFB800', '#0078BF', '#00A95C'],
    background: '#F4EFE6',
    mood: 'risograph-ink',
  },
  {
    id: 'thermal-infra',
    name: 'Thermal Studio',
    colors: ['#4C1D95', '#C026D3', '#FF5C35', '#FBBF24', '#FEF3C7'],
    background: '#09090B',
    mood: 'brand-spectrum',
  },
  {
    id: 'phosphor-green',
    name: 'Phosphor Matrix',
    colors: ['#059669', '#10B981', '#34D399', '#A7F3D0'],
    background: '#040C08',
    mood: 'phosphor-mono',
  },
];

function hslToHex(h: number, s: number, l: number): string {
  const hue = ((h % 360) + 360) % 360;
  const sat = Math.max(0, Math.min(100, s)) / 100;
  const light = Math.max(0, Math.min(100, l)) / 100;
  const c = (1 - Math.abs(2 * light - 1)) * sat;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = light - c / 2;

  let r = 0;
  let g = 0;
  let b = 0;

  if (hue < 60) {
    r = c;
    g = x;
  } else if (hue < 120) {
    r = x;
    g = c;
  } else if (hue < 180) {
    g = c;
    b = x;
  } else if (hue < 240) {
    g = x;
    b = c;
  } else if (hue < 300) {
    r = x;
    b = c;
  } else {
    r = c;
    b = x;
  }

  const toHex = (n: number) =>
    Math.round((n + m) * 255)
      .toString(16)
      .padStart(2, '0')
      .toUpperCase();
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function randRange(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

/**
 * Generates a cohesive 4-5 color bitmap palette biased toward Bitgrid's dark-studio brand aesthetic.
 */
export function generateThemedPalette(mood: ColorThemeMood): ColorPalette {
  const stamp = Math.floor(Math.random() * 900 + 100);

  if (mood === 'obsidian-coral') {
    const baseHue = randRange(6, 22); // Brand vermilion-coral neighborhood
    return {
      id: `gen-${Date.now()}`,
      name: `Coral Studio ${stamp}`,
      mood,
      background: '#09090B',
      colors: [
        hslToHex(baseHue, randRange(88, 98), randRange(54, 60)),
        hslToHex(baseHue + randRange(12, 24), randRange(86, 96), randRange(62, 69)),
        hslToHex(baseHue - randRange(18, 32), randRange(78, 90), randRange(56, 64)),
        hslToHex(baseHue + randRange(175, 200), randRange(74, 88), randRange(58, 66)),
        '#F4F4F6',
      ],
      isCustom: true,
    };
  }

  if (mood === 'electric-darkroom') {
    const anchor = randRange(190, 290);
    return {
      id: `gen-${Date.now()}`,
      name: `Darkroom ${stamp}`,
      mood,
      background: '#060609',
      colors: [
        hslToHex(anchor, randRange(82, 95), randRange(58, 66)),
        hslToHex(anchor + randRange(45, 70), randRange(82, 95), randRange(60, 68)),
        hslToHex(anchor - randRange(55, 80), randRange(82, 94), randRange(54, 62)),
        hslToHex(anchor + randRange(145, 175), randRange(86, 96), randRange(56, 64)),
      ],
      isCustom: true,
    };
  }

  if (mood === 'risograph-ink') {
    const base = randRange(0, 360);
    return {
      id: `gen-${Date.now()}`,
      name: `Riso Ink ${stamp}`,
      mood,
      background: '#F4EFE6',
      colors: [
        hslToHex(base, randRange(80, 92), randRange(48, 56)),
        hslToHex(base + randRange(105, 145), randRange(78, 90), randRange(44, 52)),
        hslToHex(base + randRange(215, 255), randRange(82, 94), randRange(46, 54)),
        '#141418',
      ],
      isCustom: true,
    };
  }

  if (mood === 'phosphor-mono') {
    // Biased toward brand coral, emerald, cyan, or violet
    const anchors = [14, 152, 198, 268];
    const h = anchors[Math.floor(Math.random() * anchors.length)] + randRange(-12, 12);
    return {
      id: `gen-${Date.now()}`,
      name: `Mono Glow ${stamp}`,
      mood,
      background: '#09090B',
      colors: [
        hslToHex(h, randRange(76, 88), randRange(36, 44)),
        hslToHex(h, randRange(84, 94), randRange(52, 60)),
        hslToHex(h, randRange(88, 96), randRange(68, 76)),
        hslToHex(h, randRange(55, 75), randRange(86, 93)),
      ],
      isCustom: true,
    };
  }

  // Default: 'brand-spectrum' — 5 balanced luminous colors inspired by Bitgrid's locked spectrum
  const shift = randRange(-18, 22);
  const baseHues = [14, 6, 266, 197, 156];
  return {
    id: `gen-${Date.now()}`,
    name: `Spectrum ${stamp}`,
    mood: 'brand-spectrum',
    background: '#000000',
    colors: baseHues.map((bh, idx) =>
      hslToHex(
        bh + shift + randRange(-10, 10),
        randRange(84, 96),
        idx === 1 ? randRange(64, 72) : randRange(52, 62)
      )
    ),
    isCustom: true,
  };
}

export function loadCustomPalettes(): ColorPalette[] {
  try {
    const raw = localStorage.getItem(COLOR_LIBRARIES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCustomPalettes(palettes: ColorPalette[]): void {
  try {
    localStorage.setItem(COLOR_LIBRARIES_STORAGE_KEY, JSON.stringify(palettes));
  } catch {
    // Ignore storage quota errors
  }
}

export function normalizeHexInput(input: string): string | null {
  const clean = input.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(clean)) {
    return `#${clean
      .split('')
      .map((c) => c + c)
      .join('')
      .toUpperCase()}`;
  }
  if (/^[0-9a-fA-F]{6}$/.test(clean)) {
    return `#${clean.toUpperCase()}`;
  }
  return null;
}
