export interface GoogleFontEntry {
  family: string;
  category: 'Sans' | 'Display' | 'Serif' | 'Mono' | 'Pixel';
  weights: number[];
}

export const GOOGLE_FONTS_CATALOG: GoogleFontEntry[] = [
  { family: 'Plus Jakarta Sans', category: 'Sans', weights: [400, 500, 600, 700, 800] },
  { family: 'Outfit', category: 'Sans', weights: [400, 500, 600, 700, 800] },
  { family: 'Bricolage Grotesque', category: 'Display', weights: [400, 500, 600, 700, 800] },
  { family: 'Syne', category: 'Display', weights: [400, 500, 600, 700, 800] },
  { family: 'Unbounded', category: 'Display', weights: [400, 500, 600, 700, 800] },
  { family: 'DM Sans', category: 'Sans', weights: [400, 500, 600, 700] },
  { family: 'Manrope', category: 'Sans', weights: [400, 500, 600, 700, 800] },
  { family: 'Urbanist', category: 'Sans', weights: [400, 500, 600, 700, 800] },
  { family: 'Archivo', category: 'Sans', weights: [400, 500, 600, 700, 800] },
  { family: 'Archivo Black', category: 'Display', weights: [400] },
  { family: 'Oswald', category: 'Display', weights: [400, 500, 600, 700] },
  { family: 'Bebas Neue', category: 'Display', weights: [400] },
  { family: 'Anton', category: 'Display', weights: [400] },
  { family: 'Rubik', category: 'Sans', weights: [400, 500, 600, 700, 800] },
  { family: 'Chakra Petch', category: 'Display', weights: [400, 500, 600, 700] },
  { family: 'Montserrat', category: 'Sans', weights: [400, 500, 600, 700, 800] },
  { family: 'Sora', category: 'Sans', weights: [400, 500, 600, 700, 800] },
  { family: 'Silkscreen', category: 'Pixel', weights: [400, 700] },
  { family: 'Pixelify Sans', category: 'Pixel', weights: [400, 500, 600, 700] },
  { family: 'VT323', category: 'Pixel', weights: [400] },
  { family: 'Press Start 2P', category: 'Pixel', weights: [400] },
  { family: 'DotGothic16', category: 'Pixel', weights: [400] },
  { family: 'JetBrains Mono', category: 'Mono', weights: [400, 500, 600, 700] },
  { family: 'IBM Plex Mono', category: 'Mono', weights: [400, 500, 600, 700] },
  { family: 'Space Mono', category: 'Mono', weights: [400, 700] },
  { family: 'Playfair Display', category: 'Serif', weights: [400, 500, 600, 700, 800] },
  { family: 'Fraunces', category: 'Serif', weights: [400, 500, 600, 700] },
  { family: 'Cormorant Garamond', category: 'Serif', weights: [400, 500, 600, 700] },
  { family: 'Bodoni Moda', category: 'Serif', weights: [400, 500, 600, 700] },
  { family: 'Lora', category: 'Serif', weights: [400, 500, 600, 700] },
  { family: 'Source Serif 4', category: 'Serif', weights: [400, 500, 600, 700] },
];

const loadedFonts = new Set<string>(['Plus Jakarta Sans', 'JetBrains Mono']);

/**
 * Dynamically loads any Google Font family stylesheet and resolves once ready for Canvas rendering.
 */
export async function loadGoogleFont(
  family: string,
  weight = 600
): Promise<boolean> {
  const cleanFamily = family.trim();
  if (!cleanFamily) return false;

  const key = `${cleanFamily}:${weight}`;
  if (!loadedFonts.has(cleanFamily)) {
    const id = `gfont-${cleanFamily.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
    if (!document.getElementById(id)) {
      const link = document.createElement('link');
      link.id = id;
      link.rel = 'stylesheet';
      const encoded = encodeURIComponent(cleanFamily).replace(/%20/g, '+');
      // Request common weights; fallback cleanly if single-weight font
      const catalogMatch = GOOGLE_FONTS_CATALOG.find(
        (f) => f.family.toLowerCase() === cleanFamily.toLowerCase()
      );
      const weightsQuery = catalogMatch
        ? catalogMatch.weights.join(';')
        : '400;500;600;700';
      link.href = `https://fonts.googleapis.com/css2?family=${encoded}:wght@${weightsQuery}&display=swap`;
      document.head.appendChild(link);
    }
    loadedFonts.add(cleanFamily);
  }

  try {
    if ('fonts' in document) {
      await document.fonts.load(`${weight} 36px "${cleanFamily}"`);
      await document.fonts.ready;
    }
    loadedFonts.add(key);
    return true;
  } catch {
    return false;
  }
}
