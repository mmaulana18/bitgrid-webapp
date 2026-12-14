export type DitherAlgorithm =
  | 'bayer8'
  | 'bayer4'
  | 'bayer2'
  | 'atkinson'
  | 'floyd-steinberg'
  | 'halftone'
  | 'scanline'
  | 'stipple'
  | 'custom-matrix';

export type ColorMode = 'vivid' | 'original' | 'rgb-channel' | 'duotone' | 'palette';

export type CellShape =
  | 'square'
  | 'circle'
  | 'diamond'
  | 'cross'
  | 'triangle'
  | 'hexagon'
  | 'slash'
  | 'star'
  | 'custom-svg';

export type TextPlacement = 'bottom-left' | 'center' | 'top-left' | 'bottom-center';

export type TextRenderMode = 'crisp' | 'roughened' | 'dithered';

export type CanvasTool = 'select' | 'hand';

export type ColorThemeMood =
  | 'brand-spectrum'
  | 'obsidian-coral'
  | 'electric-darkroom'
  | 'risograph-ink'
  | 'phosphor-mono';

export interface ColorPalette {
  id: string;
  name: string;
  colors: string[];
  background?: string;
  mood?: ColorThemeMood;
  isCustom?: boolean;
}

export interface CustomMatrixConfig {
  size: 2 | 3 | 4;
  values: number[]; // length size*size, values 0..(size*size - 1)
}

export interface CustomSvgCellConfig {
  name: string;
  svgMarkup: string;
}

export interface TextOverlaySettings {
  enabled: boolean;
  content: string;
  fontFamily: string;
  fontWeight: number;
  fontSize: number; // relative percentage of canvas width (3 - 22)
  lineHeight: number; // multiplier 0.8 - 1.8
  letterSpacing: number; // px -4 to 20
  color: string;
  placement: TextPlacement;
  renderMode: TextRenderMode;
}

export type EffectDriveMode = 'luminance' | 'alpha';

export type KnockoutBgMode = 'none' | 'white' | 'black';

export interface BitmapSettings {
  effectEnabled: boolean;
  driveMode: EffectDriveMode;
  preBlur: number; // 0 to 80 px (Gaussian feather before dithering)
  objectScale: number; // 25 to 150 % (gives breathing room for blurred edges)
  knockoutBg: KnockoutBgMode;
  knockoutTolerance: number; // 5 to 80
  algorithm: DitherAlgorithm;
  customMatrix: CustomMatrixConfig;
  pixelSize: number; // 2 to 40
  cellShape: CellShape;
  customSvgCell: CustomSvgCellConfig;
  cellGap: number; // 0 to 60 (%)
  cellRotation: number; // 0 to 360 deg
  sizeModulation: number; // 0 to 100 (%) blend luminance into cell size
  colorMode: ColorMode;
  activePaletteId: string;
  foregroundColor: string;
  backgroundColor: string;
  transparentBg: boolean;
  contrast: number; // -100 to 100
  brightness: number; // -100 to 100
  threshold: number; // 5 to 95
  saturation: number; // -100 to 100
  invert: boolean;
  textOverlay: TextOverlaySettings;
}

export interface StylePreset {
  id: string;
  name: string;
  description: string;
  swatches: string[];
  settings: Partial<BitmapSettings>;
  isCustom?: boolean;
}

export interface StarterArtwork {
  id: string;
  name: string;
  category: string;
  aspect: 'portrait' | 'square' | 'landscape';
  width: number;
  height: number;
  defaultText: string;
  previewGradient: string;
}
