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

export type ConnectionMode = 'none' | 'nearest' | 'angle' | 'organic';

export type ConnectionStyle = 'metaball' | 'ribbon' | 'circuit';

export type TextPlacement = 'bottom-left' | 'center' | 'top-left' | 'bottom-center';

export type TextRenderMode = 'crisp' | 'roughened' | 'dithered';

export type CanvasTool = 'select' | 'hand';

export type EffectDriveMode = 'luminance' | 'alpha';

export type KnockoutBgMode = 'none' | 'white' | 'black';

export type LayerBlendMode =
  | 'source-over'
  | 'multiply'
  | 'screen'
  | 'overlay'
  | 'difference'
  | 'lighten'
  | 'darken';

export type ObjectFillMode =
  | 'original'
  | 'solid'
  | 'linear'
  | 'radial'
  | 'conic'
  | 'mesh'
  | 'sculpt-3d';

export type Sculpt3DStyle = 'inflate' | 'bevel' | 'chrome' | 'iridescent';

export interface GradientStop {
  id: string;
  color: string;
  position: number; // 0 to 100
}

export interface ObjectFillConfig {
  mode: ObjectFillMode;
  solidColor: string;
  stops: GradientStop[];
  angle: number; // 0 to 360
  centerX: number; // 0 to 100
  centerY: number; // 0 to 100
  radius: number; // 15 to 150
  opacity: number; // 0 to 100
  sculptStyle: Sculpt3DStyle;
  depth3d: number; // 10 to 100
  gloss3d: number; // 0 to 100
  lightElevation: number; // 15 to 85 deg
}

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
  values: number[];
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
  letterSpacing: number; // px -6 to 20
  color: string;
  placement: TextPlacement;
  renderMode: TextRenderMode;
}

export type StudioLayerKind = 'starter' | 'image' | 'text';

export interface StudioLayer {
  id: string;
  name: string;
  kind: StudioLayerKind;
  visible: boolean;
  locked: boolean;
  opacity: number; // 0 to 100
  blendMode: LayerBlendMode;
  x: number; // -50 to 50 (% offset from center)
  y: number; // -50 to 50 (% offset from center)
  scale: number; // 10 to 200 (%)
  rotation: number; // -180 to 180 deg
  starterId?: string;
  imageId?: string; // points to offscreen HTMLCanvasElement in memory cache
  width?: number;
  height?: number;
  text?: TextOverlaySettings;
}

export interface BitmapSettings {
  effectEnabled: boolean;
  driveMode: EffectDriveMode;
  preBlur: number; // 0 to 80 px
  objectScale: number; // 25 to 150 %
  knockoutBg: KnockoutBgMode;
  knockoutTolerance: number; // 5 to 80
  objectFill: ObjectFillConfig;
  algorithm: DitherAlgorithm;
  customMatrix: CustomMatrixConfig;
  pixelSize: number; // 2 to 40
  cellShape: CellShape;
  customSvgCell: CustomSvgCellConfig;
  cellRoundness: number; // 0 to 50 (%)
  cellGap: number; // 0 to 60 (%)
  cellRotation: number; // 0 to 360 deg
  sizeModulation: number; // 0 to 100 (%)
  connectionMode: ConnectionMode;
  connectionStyle: ConnectionStyle;
  connectionAngle: number; // 0 to 180 deg
  connectionAngleSpread: number; // 12 to 90 deg
  connectionRadius: number; // 1.0 to 2.8 grid units (strict nearest reach)
  connectionMaxLinks: number; // 1 to 6 closest neighbors per cell
  connectionStrength: number; // 10 to 100 (%)
  colorMode: ColorMode;
  activePaletteId: string;
  maxColorsEnabled: boolean; // When true, strictly quantizes output to <= maxColors (max 5)
  maxColors: number; // 2 to 5
  maxColorOverrides: Array<string | null>; // Optional custom hex per quantized output slot (0..4)
  foregroundColor: string;
  backgroundColor: string;
  transparentBg: boolean;
  contrast: number; // -100 to 100
  brightness: number; // -100 to 100
  threshold: number; // 5 to 95
  saturation: number; // -100 to 100
  hueShift: number; // -180 to 180 deg
  temperature: number; // -100 to 100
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

export interface BulkQueueItem {
  id: string;
  file: File;
  name: string;
  thumbUrl: string | null;
  status: 'queued' | 'processing' | 'done' | 'error';
}
