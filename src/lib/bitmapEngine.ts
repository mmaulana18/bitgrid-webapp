import {
  BitmapSettings,
  ColorPalette,
  ObjectFillConfig,
  StudioLayer,
} from '../types/bitmap';
import { BUILT_IN_PALETTES } from './colorLibrary';
import { parseCustomSvgCell } from './customSvgCell';

const BAYER_2X2 = [
  [0, 2],
  [3, 1],
];

const BAYER_4X4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

const BAYER_8X8 = [
  [0, 32, 8, 40, 2, 34, 10, 42],
  [48, 16, 56, 24, 50, 18, 58, 26],
  [12, 44, 4, 36, 14, 46, 6, 38],
  [60, 28, 52, 20, 62, 30, 54, 22],
  [3, 35, 11, 43, 1, 33, 9, 41],
  [51, 19, 59, 27, 49, 17, 57, 25],
  [15, 47, 7, 39, 13, 45, 5, 37],
  [63, 31, 55, 23, 61, 29, 53, 21],
];

export interface RenderedCell {
  gx: number;
  gy: number;
  color: string;
  scale: number;
}

export interface BridgeGeometry {
  color: string;
  p1x: number;
  p1y: number;
  p2x: number;
  p2y: number;
  p3x: number;
  p3y: number;
  p4x: number;
  p4y: number;
  c1x: number;
  c1y: number;
  c2x: number;
  c2y: number;
}

export interface RenderResult {
  width: number;
  height: number;
  cols: number;
  rows: number;
  cellSize: number;
  cells: RenderedCell[];
  bridges: BridgeGeometry[];
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0');
  const num = parseInt(full, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (n: number) =>
    Math.max(0, Math.min(255, Math.round(n)))
      .toString(16)
      .padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function clamp255(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : v;
}

function rotateHueRgb(
  r: number,
  g: number,
  b: number,
  degrees: number
): [number, number, number] {
  const rad = (degrees * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const nr =
    r * (0.213 + cos * 0.787 - sin * 0.213) +
    g * (0.715 - cos * 0.715 - sin * 0.715) +
    b * (0.072 - cos * 0.072 + sin * 0.928);
  const ng =
    r * (0.213 - cos * 0.213 + sin * 0.143) +
    g * (0.715 + cos * 0.285 + sin * 0.14) +
    b * (0.072 - cos * 0.072 - sin * 0.283);
  const nb =
    r * (0.213 - cos * 0.213 - sin * 0.787) +
    g * (0.715 - cos * 0.715 + sin * 0.715) +
    b * (0.072 + cos * 0.928 + sin * 0.072);
  return [clamp255(nr), clamp255(ng), clamp255(nb)];
}

function applyToneAdjustments(
  r: number,
  g: number,
  b: number,
  brightness: number,
  contrast: number,
  saturation: number,
  hueShift: number,
  temperature: number
): [number, number, number] {
  const bOffset = brightness * 1.1;
  const cNorm = contrast * 2.55;
  const cFactor = (259 * (cNorm + 255)) / (255 * (259 - cNorm));

  let nr = clamp255(cFactor * (r + bOffset - 128) + 128);
  let ng = clamp255(cFactor * (g + bOffset - 128) + 128);
  let nb = clamp255(cFactor * (b + bOffset - 128) + 128);

  if (temperature !== 0) {
    const t = temperature * 0.45;
    nr = clamp255(nr + t);
    nb = clamp255(nb - t);
  }

  if (hueShift !== 0) {
    [nr, ng, nb] = rotateHueRgb(nr, ng, nb, hueShift);
  }

  if (saturation !== 0) {
    const gray = 0.299 * nr + 0.587 * ng + 0.114 * nb;
    const satFactor = 1 + saturation / 100;
    nr = clamp255(gray + (nr - gray) * satFactor);
    ng = clamp255(gray + (ng - gray) * satFactor);
    nb = clamp255(gray + (nb - gray) * satFactor);
  }

  return [nr, ng, nb];
}

function makeVividPixelColor(r: number, g: number, b: number): string {
  const maxC = Math.max(r, g, b);
  if (maxC < 8) return '#ffffff';
  const targetPeak = Math.max(maxC, 195 + (maxC / 255) * 60);
  const boost = Math.min(2.6, targetPeak / maxC);
  return rgbToHex(
    clamp255(r * boost),
    clamp255(g * boost),
    clamp255(b * boost)
  );
}

function findNearestPaletteColor(
  r: number,
  g: number,
  b: number,
  paletteRgb: Array<{ hex: string; rgb: [number, number, number] }>
): string {
  let bestHex = paletteRgb[0].hex;
  let bestDist = Infinity;
  for (let i = 0; i < paletteRgb.length; i++) {
    const [pr, pg, pb] = paletteRgb[i].rgb;
    const dr = r - pr;
    const dg = g - pg;
    const db = b - pb;
    const dist = dr * dr * 0.3 + dg * dg * 0.59 + db * db * 0.11;
    if (dist < bestDist) {
      bestDist = dist;
      bestHex = paletteRgb[i].hex;
    }
  }
  return bestHex;
}

function getOrderedThreshold(
  gx: number,
  gy: number,
  settings: BitmapSettings
): number {
  if (settings.algorithm === 'bayer2') {
    return (BAYER_2X2[gy & 1][gx & 1] + 0.5) / 4;
  }
  if (settings.algorithm === 'bayer4') {
    return (BAYER_4X4[gy & 3][gx & 3] + 0.5) / 16;
  }
  if (settings.algorithm === 'custom-matrix') {
    const sz = settings.customMatrix.size;
    const maxVal = sz * sz;
    const mx = ((gx % sz) + sz) % sz;
    const my = ((gy % sz) + sz) % sz;
    const raw = settings.customMatrix.values[my * sz + mx] ?? 0;
    return (Math.max(0, Math.min(maxVal - 1, raw)) + 0.5) / maxVal;
  }
  return (BAYER_8X8[gy & 7][gx & 7] + 0.5) / 64;
}

function hashNoise(gx: number, gy: number): number {
  const n = Math.sin(gx * 127.1 + gy * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

/**
 * Paints a professional Solid / Linear / Radial / Conic / Mesh color gradient directly
 * inside the alpha silhouette of any flat object (via source-atop), transforming flat
 * monochrome icons/logos into vivid multi-tone studio artwork prior to bitmap dithering.
 */
function applyObjectFillToCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  fill: ObjectFillConfig
): void {
  if (fill.mode === 'original' || fill.opacity <= 0) return;

  const sortedStops = [...fill.stops].sort((a, b) => a.position - b.position);
  if (sortedStops.length === 0) return;

  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  ctx.globalAlpha = Math.max(0, Math.min(1, fill.opacity / 100));

  if (fill.mode === 'solid') {
    ctx.fillStyle = fill.solidColor;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
    return;
  }

  if (fill.mode === 'linear') {
    const rad = ((fill.angle - 90) * Math.PI) / 180;
    const cx = width / 2;
    const cy = height / 2;
    const halfLen =
      (Math.abs(width * Math.cos(rad)) + Math.abs(height * Math.sin(rad))) / 2;
    const grad = ctx.createLinearGradient(
      cx - Math.cos(rad) * halfLen,
      cy - Math.sin(rad) * halfLen,
      cx + Math.cos(rad) * halfLen,
      cy + Math.sin(rad) * halfLen
    );
    sortedStops.forEach((s) => {
      grad.addColorStop(Math.max(0, Math.min(1, s.position / 100)), s.color);
    });
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
    return;
  }

  if (fill.mode === 'radial') {
    const cx = (fill.centerX / 100) * width;
    const cy = (fill.centerY / 100) * height;
    const r = (fill.radius / 100) * Math.max(width, height) * 0.72;
    const grad = ctx.createRadialGradient(cx, cy, r * 0.02, cx, cy, Math.max(4, r));
    sortedStops.forEach((s) => {
      grad.addColorStop(Math.max(0, Math.min(1, s.position / 100)), s.color);
    });
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
    return;
  }

  if (fill.mode === 'conic') {
    const cx = (fill.centerX / 100) * width;
    const cy = (fill.centerY / 100) * height;
    const startRad = (fill.angle * Math.PI) / 180;
    if (typeof ctx.createConicGradient === 'function') {
      const grad = ctx.createConicGradient(startRad, cx, cy);
      sortedStops.forEach((s) => {
        grad.addColorStop(Math.max(0, Math.min(1, s.position / 100)), s.color);
      });
      // Smoothly wrap conic seam back to first color
      if (sortedStops[sortedStops.length - 1].position < 99) {
        grad.addColorStop(1, sortedStops[0].color);
      }
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);
    } else {
      ctx.fillStyle = sortedStops[0].color;
      ctx.fillRect(0, 0, width, height);
    }
    ctx.restore();
    return;
  }

  // 'mesh' — 4-point luminous studio mesh glow projected onto the object silhouette
  const off = document.createElement('canvas');
  off.width = width;
  off.height = height;
  const octx = off.getContext('2d')!;
  octx.fillStyle = sortedStops[0].color;
  octx.fillRect(0, 0, width, height);

  const anchors = [
    { x: 0.22, y: 0.26 },
    { x: 0.78, y: 0.28 },
    { x: 0.72, y: 0.78 },
    { x: 0.26, y: 0.76 },
  ];
  const angleRad = (fill.angle * Math.PI) / 180;
  const maxR = Math.max(width, height) * (fill.radius / 100) * 0.8;

  sortedStops.forEach((s, idx) => {
    const base = anchors[idx % anchors.length];
    const rx = base.x - 0.5;
    const ry = base.y - 0.5;
    const px =
      (0.5 + rx * Math.cos(angleRad) - ry * Math.sin(angleRad)) * width;
    const py =
      (0.5 + rx * Math.sin(angleRad) + ry * Math.cos(angleRad)) * height;
    const g = octx.createRadialGradient(px, py, maxR * 0.05, px, py, maxR);
    g.addColorStop(0, s.color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    octx.fillStyle = g;
    octx.fillRect(0, 0, width, height);
  });

  ctx.drawImage(off, 0, 0);
  ctx.restore();
}

function drawSpacedLine(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  align: CanvasTextAlign,
  letterSpacing: number
) {
  if (Math.abs(letterSpacing) < 0.05) {
    ctx.fillText(text, x, y);
    return;
  }

  const chars = Array.from(text);
  const widths = chars.map((ch) => ctx.measureText(ch).width);
  const totalWidth =
    widths.reduce((acc, w) => acc + w, 0) +
    letterSpacing * Math.max(0, chars.length - 1);

  let cursor = x;
  if (align === 'center') cursor = x - totalWidth / 2;
  else if (align === 'right' || align === 'end') cursor = x - totalWidth;

  const prevAlign = ctx.textAlign;
  ctx.textAlign = 'left';
  for (let i = 0; i < chars.length; i++) {
    ctx.fillText(chars[i], cursor, y);
    cursor += widths[i] + letterSpacing;
  }
  ctx.textAlign = prevAlign;
}

export function drawTextOverlay(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  settings: BitmapSettings['textOverlay']
): void {
  if (!settings.enabled || !settings.content.trim()) return;

  const lines = settings.content.split('\n');
  const fontPx = Math.max(16, Math.round((width * settings.fontSize) / 100));
  const lineHeight = Math.round(fontPx * settings.lineHeight);
  const padX = Math.round(width * 0.085);
  const padY = Math.round(height * 0.085);

  ctx.save();
  ctx.font = `${settings.fontWeight} ${fontPx}px "${settings.fontFamily}", "Plus Jakarta Sans", sans-serif`;
  ctx.textBaseline = 'top';
  ctx.fillStyle = settings.color;

  const totalHeight = lines.length * lineHeight;
  let startY = height - padY - totalHeight;
  let align: CanvasTextAlign = 'left';
  let anchorX = padX;

  if (settings.placement === 'top-left') {
    startY = padY;
    align = 'left';
    anchorX = padX;
  } else if (settings.placement === 'center') {
    startY = (height - totalHeight) / 2;
    align = 'center';
    anchorX = width / 2;
  } else if (settings.placement === 'bottom-center') {
    startY = height - padY - totalHeight;
    align = 'center';
    anchorX = width / 2;
  }

  ctx.textAlign = align;

  if (settings.renderMode === 'roughened') {
    const off = document.createElement('canvas');
    off.width = width;
    off.height = height;
    const octx = off.getContext('2d');
    if (octx) {
      octx.font = ctx.font;
      octx.textBaseline = 'top';
      octx.textAlign = align;
      octx.fillStyle = settings.color;
      lines.forEach((line, idx) => {
        drawSpacedLine(
          octx,
          line,
          anchorX,
          startY + idx * lineHeight,
          align,
          settings.letterSpacing
        );
      });

      const img = octx.getImageData(0, 0, width, height);
      const data = img.data;
      const [tr, tg, tb] = hexToRgb(settings.color);

      const step = Math.max(2, Math.round(width / 360));
      for (let y = 0; y < height; y += step) {
        for (let x = 0; x < width; x += step) {
          const i = (y * width + x) * 4;
          const a = data[i + 3];
          if (a === 0) continue;
          const hash =
            Math.abs(Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1;
          const keep = a > 150 || (a > 55 && hash > 0.42);
          for (let dy = 0; dy < step && y + dy < height; dy++) {
            for (let dx = 0; dx < step && x + dx < width; dx++) {
              const j = ((y + dy) * width + (x + dx)) * 4;
              if (keep) {
                data[j] = tr;
                data[j + 1] = tg;
                data[j + 2] = tb;
                data[j + 3] = 246;
              } else {
                data[j + 3] = 0;
              }
            }
          }
        }
      }
      octx.putImageData(img, 0, 0);
      ctx.drawImage(off, 0, 0);
    }
  } else {
    lines.forEach((line, idx) => {
      drawSpacedLine(
        ctx,
        line,
        anchorX,
        startY + idx * lineHeight,
        align,
        settings.letterSpacing
      );
    });
  }

  ctx.restore();
}

function drawRoundedSquarePath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  radius: number
) {
  const r = Math.min(size / 2, Math.max(0, radius));
  if (r <= 0.1) {
    ctx.rect(x, y, size, size);
    return;
  }
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + size - r, y);
  ctx.quadraticCurveTo(x + size, y, x + size, y + r);
  ctx.lineTo(x + size, y + size - r);
  ctx.quadraticCurveTo(x + size, y + size, x + size - r, y + size);
  ctx.lineTo(x + r, y + size);
  ctx.quadraticCurveTo(x, y + size, x, y + size - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawStarPolygon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  innerR: number
) {
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = (Math.PI / 5) * i - Math.PI / 2;
    const px = cx + Math.cos(angle) * r;
    const py = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

function drawHexagon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number
) {
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI / 3) * i - Math.PI / 6;
    const px = cx + Math.cos(angle) * r;
    const py = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

/**
 * Computes concave liquid/metaball Bézier bridges connecting neighboring bitmap cells
 * along a chosen angle (0°-180°, e.g., 45° diagonal ribbons) or organically in all directions.
 */
function computeCellBridges(
  cells: RenderedCell[],
  cols: number,
  rows: number,
  cellSize: number,
  baseDrawSize: number,
  settings: BitmapSettings
): BridgeGeometry[] {
  if (settings.connectionMode === 'none' || settings.connectionStrength <= 0) {
    return [];
  }

  const grid = new Array<RenderedCell | undefined>(cols * rows);
  for (let i = 0; i < cells.length; i++) {
    const c = cells[i];
    grid[c.gy * cols + c.gx] = c;
  }

  const axes: Array<{ dx: number; dy: number; angleDeg: number; isDiag: boolean }> = [
    { dx: 1, dy: 0, angleDeg: 0, isDiag: false },
    { dx: 1, dy: 1, angleDeg: 45, isDiag: true },
    { dx: 0, dy: 1, angleDeg: 90, isDiag: false },
    { dx: -1, dy: 1, angleDeg: 135, isDiag: true },
  ];

  const targetAngle = ((settings.connectionAngle % 180) + 180) % 180;
  const strength = Math.max(0, Math.min(1, settings.connectionStrength / 100));
  const minNeeded = 1.02 - strength * 0.72;

  const activeAxes = axes
    .map((ax) => {
      let weight = 0;
      if (settings.connectionMode === 'organic') {
        weight = ax.isDiag ? 0.84 : 1.0;
      } else {
        const diff = Math.min(
          Math.abs(ax.angleDeg - targetAngle),
          180 - Math.abs(ax.angleDeg - targetAngle)
        );
        // Focused directional cone around chosen angle (~42° half-width)
        weight = diff < 42 ? Math.cos((diff / 42) * (Math.PI / 2)) : 0;
      }
      return { ...ax, weight };
    })
    .filter((ax) => ax.weight > 0.08);

  if (activeAxes.length === 0) return [];

  const bridges: BridgeGeometry[] = [];

  for (let i = 0; i < cells.length; i++) {
    const a = cells[i];
    const axCenter = a.gx * cellSize + cellSize / 2;
    const ayCenter = a.gy * cellSize + cellSize / 2;
    const rA = (baseDrawSize * a.scale) / 2;

    for (let k = 0; k < activeAxes.length; k++) {
      const axis = activeAxes[k];
      const nx = a.gx + axis.dx;
      const ny = a.gy + axis.dy;
      if (nx < 0 || nx >= cols || ny < 0 || ny >= rows) continue;
      const b = grid[ny * cols + nx];
      if (!b) continue;

      const avgScale = (a.scale + b.scale) / 2;
      if (avgScale <= minNeeded) continue;

      const bridgeT =
        Math.min(1, (avgScale - minNeeded) / Math.max(0.12, 1 - minNeeded)) *
        axis.weight;
      if (bridgeT <= 0.05) continue;

      const bxCenter = b.gx * cellSize + cellSize / 2;
      const byCenter = b.gy * cellSize + cellSize / 2;
      const rB = (baseDrawSize * b.scale) / 2;

      const vx = bxCenter - axCenter;
      const vy = byCenter - ayCenter;
      const dist = Math.hypot(vx, vy);
      if (dist < 0.001) continue;

      const ux = vx / dist;
      const uy = vy / dist;
      const px = -uy;
      const py = ux;

      // Tuck attachment points slightly inside each cell for seamless rounded joints
      const aX = axCenter + ux * rA * 0.28;
      const aY = ayCenter + uy * rA * 0.28;
      const bX = bxCenter - ux * rB * 0.28;
      const bY = byCenter - uy * rB * 0.28;

      const hA = rA * (0.58 + 0.36 * bridgeT);
      const hB = rB * (0.58 + 0.36 * bridgeT);
      const midX = (aX + bX) / 2;
      const midY = (aY + bY) / 2;
      const waist = Math.min(hA, hB) * (0.12 + 0.8 * bridgeT * bridgeT);

      bridges.push({
        color: a.color,
        p1x: aX + px * hA,
        p1y: aY + py * hA,
        p2x: bX + px * hB,
        p2y: bY + py * hB,
        p3x: bX - px * hB,
        p3y: bY - py * hB,
        p4x: aX - px * hA,
        p4y: aY - py * hA,
        c1x: midX + px * waist,
        c1y: midY + py * waist,
        c2x: midX - px * waist,
        c2y: midY - py * waist,
      });
    }
  }

  return bridges;
}

export function renderBitmapEffect(
  sourceCanvas: HTMLCanvasElement,
  targetCanvas: HTMLCanvasElement,
  settings: BitmapSettings,
  palettes: ColorPalette[],
  skipLegacyText = false
): RenderResult {
  const width = sourceCanvas.width;
  const height = sourceCanvas.height;

  targetCanvas.width = width;
  targetCanvas.height = height;

  const cellSize = Math.max(2, Math.round(settings.pixelSize));
  const cols = Math.max(1, Math.ceil(width / cellSize));
  const rows = Math.max(1, Math.ceil(height / cellSize));

  const ctx = targetCanvas.getContext('2d')!;
  ctx.clearRect(0, 0, width, height);

  // Stage 1: Prepare object canvas (Knockout solid BG -> Object Fill/Gradient -> Scale -> Gaussian Pre-Blur)
  const preparedCanvas = document.createElement('canvas');
  preparedCanvas.width = width;
  preparedCanvas.height = height;
  const pctx = preparedCanvas.getContext('2d', { willReadFrequently: true })!;

  let workingSource: HTMLCanvasElement = sourceCanvas;

  if (settings.knockoutBg !== 'none') {
    const koCanvas = document.createElement('canvas');
    koCanvas.width = width;
    koCanvas.height = height;
    const kctx = koCanvas.getContext('2d', { willReadFrequently: true })!;
    kctx.drawImage(sourceCanvas, 0, 0);
    const kImg = kctx.getImageData(0, 0, width, height);
    const kd = kImg.data;
    const tol = Math.max(5, settings.knockoutTolerance) * 2.55;
    const softBand = tol * 0.45;
    const targetVal = settings.knockoutBg === 'white' ? 255 : 0;

    for (let i = 0; i < kd.length; i += 4) {
      if (kd[i + 3] === 0) continue;
      const dist = Math.max(
        Math.abs(kd[i] - targetVal),
        Math.abs(kd[i + 1] - targetVal),
        Math.abs(kd[i + 2] - targetVal)
      );
      if (dist <= tol) {
        kd[i + 3] = 0;
      } else if (dist < tol + softBand) {
        const keepRatio = (dist - tol) / softBand;
        kd[i + 3] = Math.round(kd[i + 3] * keepRatio);
      }
    }
    kctx.putImageData(kImg, 0, 0);
    workingSource = koCanvas;
  }

  // Apply flat-object Color / Gradient Fill directly onto the object silhouette
  if (settings.objectFill.mode !== 'original') {
    const fillCanvas = document.createElement('canvas');
    fillCanvas.width = width;
    fillCanvas.height = height;
    const fctx = fillCanvas.getContext('2d')!;
    fctx.drawImage(workingSource, 0, 0);
    applyObjectFillToCanvas(fctx, width, height, settings.objectFill);
    workingSource = fillCanvas;
  }

  const scaleFactor = Math.max(0.25, Math.min(1.5, settings.objectScale / 100));
  const drawW = width * scaleFactor;
  const drawH = height * scaleFactor;
  const drawX = (width - drawW) / 2;
  const drawY = (height - drawH) / 2;

  pctx.save();
  if (settings.preBlur > 0) {
    pctx.filter = `blur(${settings.preBlur}px)`;
  }
  pctx.drawImage(workingSource, drawX, drawY, drawW, drawH);
  pctx.restore();

  // If Bitmap Effect adjustment layer is hidden, render the prepared colored/blurred object directly
  if (!settings.effectEnabled) {
    if (!settings.transparentBg) {
      ctx.fillStyle = settings.backgroundColor;
      ctx.fillRect(0, 0, width, height);
    }
    ctx.drawImage(preparedCanvas, 0, 0);
    if (!skipLegacyText && settings.textOverlay.enabled) {
      drawTextOverlay(ctx, width, height, settings.textOverlay);
    }
    return { width, height, cols, rows, cellSize, cells: [], bridges: [] };
  }

  if (
    !skipLegacyText &&
    settings.textOverlay.enabled &&
    settings.textOverlay.renderMode === 'dithered'
  ) {
    drawTextOverlay(pctx, width, height, settings.textOverlay);
  }

  const sampleCanvas = document.createElement('canvas');
  sampleCanvas.width = cols;
  sampleCanvas.height = rows;
  const sctx = sampleCanvas.getContext('2d', { willReadFrequently: true })!;
  sctx.imageSmoothingEnabled = true;
  sctx.imageSmoothingQuality = 'high';
  sctx.drawImage(preparedCanvas, 0, 0, cols, rows);

  const imageData = sctx.getImageData(0, 0, cols, rows);
  const pixels = imageData.data;

  const total = cols * rows;
  const rBuf = new Float32Array(total);
  const gBuf = new Float32Array(total);
  const bBuf = new Float32Array(total);
  const aBuf = new Float32Array(total);
  const vBuf = new Float32Array(total);

  for (let i = 0; i < total; i++) {
    const idx = i * 4;
    const alpha = pixels[idx + 3] / 255;
    const [nr, ng, nb] = applyToneAdjustments(
      pixels[idx],
      pixels[idx + 1],
      pixels[idx + 2],
      settings.brightness,
      settings.contrast,
      settings.saturation,
      settings.hueShift,
      settings.temperature
    );
    rBuf[i] = nr;
    gBuf[i] = ng;
    bBuf[i] = nb;
    aBuf[i] = alpha;

    let intensity = 0;
    if (settings.driveMode === 'alpha') {
      const bShift = settings.brightness / 220;
      const cMult = 1 + settings.contrast / 120;
      intensity = Math.max(0, Math.min(1, (alpha - 0.5) * cMult + 0.5 + bShift));
      if (alpha < 0.01) intensity = 0;
    } else {
      const luma = (0.299 * nr + 0.587 * ng + 0.114 * nb) / 255;
      const peak = Math.max(nr, ng, nb) / 255;
      intensity = (luma * 0.45 + peak * 0.55) * alpha;
    }

    if (settings.invert) {
      intensity = 1 - intensity;
    }
    vBuf[i] = intensity;
  }

  const activePalette =
    palettes.find((p) => p.id === settings.activePaletteId) ??
    BUILT_IN_PALETTES[0];
  const safePaletteColors =
    activePalette.colors.length > 0
      ? activePalette.colors
      : BUILT_IN_PALETTES[0].colors;
  const paletteRgb = safePaletteColors.map((hex) => ({
    hex,
    rgb: hexToRgb(hex),
  }));

  const thresholdBias = (50 - settings.threshold) / 110;
  const modFactor = Math.max(0, Math.min(1, settings.sizeModulation / 100));

  const computeCellScale = (intensity: number, isHalftone = false): number => {
    const clamped = Math.max(
      0.14,
      Math.min(1.12, Math.sqrt(Math.max(0, intensity)))
    );
    if (isHalftone) return clamped;
    if (modFactor <= 0) return 1;
    return 1 - modFactor + modFactor * clamped;
  };

  const resolveColor = (i: number): string => {
    if (settings.colorMode === 'duotone') {
      return settings.foregroundColor;
    }
    const r = rBuf[i];
    const g = gBuf[i];
    const b = bBuf[i];
    if (settings.colorMode === 'palette') {
      return findNearestPaletteColor(r, g, b, paletteRgb);
    }
    if (
      settings.driveMode === 'alpha' &&
      settings.objectFill.mode === 'original' &&
      Math.max(r, g, b) < 28
    ) {
      return settings.foregroundColor;
    }
    if (settings.colorMode === 'original') {
      return rgbToHex(r, g, b);
    }
    return makeVividPixelColor(r, g, b);
  };

  const cells: RenderedCell[] = [];

  if (settings.colorMode === 'rgb-channel') {
    for (let gy = 0; gy < rows; gy++) {
      for (let gx = 0; gx < cols; gx++) {
        const i = gy * cols + gx;
        if (aBuf[i] < 0.04) continue;
        const t = getOrderedThreshold(gx, gy, settings) - thresholdBias;
        let rv = (rBuf[i] / 255) * aBuf[i];
        let gv = (gBuf[i] / 255) * aBuf[i];
        let bv = (bBuf[i] / 255) * aBuf[i];
        if (settings.invert) {
          rv = 1 - rv;
          gv = 1 - gv;
          bv = 1 - bv;
        }
        const rr = rv > t ? 255 : 0;
        const gg = gv > t ? 255 : 0;
        const bb = bv > t ? 255 : 0;
        if (rr > 0 || gg > 0 || bb > 0) {
          cells.push({
            gx,
            gy,
            color: rgbToHex(rr, gg, bb),
            scale: computeCellScale(vBuf[i]),
          });
        }
      }
    }
  } else if (
    settings.algorithm === 'bayer8' ||
    settings.algorithm === 'bayer4' ||
    settings.algorithm === 'bayer2' ||
    settings.algorithm === 'custom-matrix'
  ) {
    for (let gy = 0; gy < rows; gy++) {
      for (let gx = 0; gx < cols; gx++) {
        const i = gy * cols + gx;
        const val = vBuf[i] + thresholdBias;
        const threshold = getOrderedThreshold(gx, gy, settings);
        if (val > threshold) {
          cells.push({
            gx,
            gy,
            color: resolveColor(i),
            scale: computeCellScale(vBuf[i]),
          });
        }
      }
    }
  } else if (
    settings.algorithm === 'floyd-steinberg' ||
    settings.algorithm === 'atkinson'
  ) {
    const errBuf = new Float32Array(vBuf);
    const cutoff = 0.5 - thresholdBias;

    for (let gy = 0; gy < rows; gy++) {
      for (let gx = 0; gx < cols; gx++) {
        const i = gy * cols + gx;
        const oldVal = errBuf[i];
        const newVal = oldVal > cutoff ? 1 : 0;
        const err = oldVal - newVal;

        if (newVal === 1) {
          cells.push({
            gx,
            gy,
            color: resolveColor(i),
            scale: computeCellScale(vBuf[i]),
          });
        }

        if (settings.algorithm === 'floyd-steinberg') {
          if (gx + 1 < cols) errBuf[i + 1] += (err * 7) / 16;
          if (gy + 1 < rows) {
            if (gx - 1 >= 0) errBuf[i + cols - 1] += (err * 3) / 16;
            errBuf[i + cols] += (err * 5) / 16;
            if (gx + 1 < cols) errBuf[i + cols + 1] += (err * 1) / 16;
          }
        } else {
          const d = err / 8;
          if (gx + 1 < cols) errBuf[i + 1] += d;
          if (gx + 2 < cols) errBuf[i + 2] += d;
          if (gy + 1 < rows) {
            if (gx - 1 >= 0) errBuf[i + cols - 1] += d;
            errBuf[i + cols] += d;
            if (gx + 1 < cols) errBuf[i + cols + 1] += d;
          }
          if (gy + 2 < rows) {
            errBuf[i + cols * 2] += d;
          }
        }
      }
    }
  } else if (settings.algorithm === 'halftone') {
    for (let gy = 0; gy < rows; gy++) {
      for (let gx = 0; gx < cols; gx++) {
        const i = gy * cols + gx;
        const val = Math.max(0, Math.min(1, vBuf[i] + thresholdBias * 0.7));
        if (val > 0.05) {
          cells.push({
            gx,
            gy,
            color: resolveColor(i),
            scale: computeCellScale(val, true),
          });
        }
      }
    }
  } else if (settings.algorithm === 'stipple') {
    for (let gy = 0; gy < rows; gy++) {
      for (let gx = 0; gx < cols; gx++) {
        const i = gy * cols + gx;
        const val = vBuf[i] + thresholdBias;
        if (val > hashNoise(gx, gy)) {
          cells.push({
            gx,
            gy,
            color: resolveColor(i),
            scale: computeCellScale(vBuf[i]),
          });
        }
      }
    }
  } else if (settings.algorithm === 'scanline') {
    for (let gy = 0; gy < rows; gy++) {
      const rowPhase = (gy % 2 === 0 ? 0.28 : 0.62) - thresholdBias;
      for (let gx = 0; gx < cols; gx++) {
        const i = gy * cols + gx;
        const colWave = ((gx % 4) / 4) * 0.18;
        if (vBuf[i] > rowPhase + colWave) {
          cells.push({
            gx,
            gy,
            color: resolveColor(i),
            scale: computeCellScale(vBuf[i]),
          });
        }
      }
    }
  }

  if (!settings.transparentBg) {
    ctx.fillStyle = settings.backgroundColor;
    ctx.fillRect(0, 0, width, height);
  }

  const gapFactor = 1 - settings.cellGap / 100;
  const baseDrawSize = Math.max(1, cellSize * gapFactor);
  const rotRad = (settings.cellRotation * Math.PI) / 180;
  const hasRot = Math.abs(settings.cellRotation % 360) > 0.01;
  const roundFactor = Math.max(0, Math.min(0.5, settings.cellRoundness / 100));

  // Compute directional / organic liquid bridges between adjacent cells
  const bridges = computeCellBridges(
    cells,
    cols,
    rows,
    cellSize,
    baseDrawSize,
    settings
  );

  // Paint bridges first (grouped by color)
  if (bridges.length > 0) {
    const bridgeByColor = new Map<string, BridgeGeometry[]>();
    for (let i = 0; i < bridges.length; i++) {
      const br = bridges[i];
      let arr = bridgeByColor.get(br.color);
      if (!arr) {
        arr = [];
        bridgeByColor.set(br.color, arr);
      }
      arr.push(br);
    }
    bridgeByColor.forEach((group, color) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      for (let i = 0; i < group.length; i++) {
        const br = group[i];
        ctx.moveTo(br.p1x, br.p1y);
        ctx.quadraticCurveTo(br.c1x, br.c1y, br.p2x, br.p2y);
        ctx.lineTo(br.p3x, br.p3y);
        ctx.quadraticCurveTo(br.c2x, br.c2y, br.p4x, br.p4y);
        ctx.closePath();
      }
      ctx.fill();
    });
  }

  const parsedCustomSvg =
    settings.cellShape === 'custom-svg'
      ? parseCustomSvgCell(settings.customSvgCell.svgMarkup)
      : null;

  const colorGroups = new Map<string, RenderedCell[]>();
  for (let i = 0; i < cells.length; i++) {
    const c = cells[i];
    let list = colorGroups.get(c.color);
    if (!list) {
      list = [];
      colorGroups.set(c.color, list);
    }
    list.push(c);
  }

  colorGroups.forEach((group, color) => {
    ctx.fillStyle = color;

    if (
      settings.cellShape === 'custom-svg' &&
      parsedCustomSvg &&
      parsedCustomSvg.valid
    ) {
      const { x: vx, y: vy, width: vw, height: vh } = parsedCustomSvg.viewBox;
      const vMax = Math.max(vw, vh);
      for (let i = 0; i < group.length; i++) {
        const c = group[i];
        const sz = baseDrawSize * c.scale;
        const cx = c.gx * cellSize + cellSize / 2;
        const cy = c.gy * cellSize + cellSize / 2;
        const s = sz / vMax;
        ctx.save();
        ctx.translate(cx, cy);
        if (hasRot) ctx.rotate(rotRad);
        ctx.scale(s, s);
        ctx.translate(-(vx + vw / 2), -(vy + vh / 2));
        for (let p = 0; p < parsedCustomSvg.paths.length; p++) {
          ctx.fill(parsedCustomSvg.paths[p], 'evenodd');
        }
        ctx.restore();
      }
      return;
    }

    if (settings.cellShape === 'square' && !hasRot) {
      if (roundFactor <= 0.01) {
        for (let i = 0; i < group.length; i++) {
          const c = group[i];
          const sz = baseDrawSize * c.scale;
          const offset = (cellSize - sz) / 2;
          ctx.fillRect(
            c.gx * cellSize + offset,
            c.gy * cellSize + offset,
            sz,
            sz
          );
        }
      } else {
        ctx.beginPath();
        for (let i = 0; i < group.length; i++) {
          const c = group[i];
          const sz = baseDrawSize * c.scale;
          const offset = (cellSize - sz) / 2;
          drawRoundedSquarePath(
            ctx,
            c.gx * cellSize + offset,
            c.gy * cellSize + offset,
            sz,
            sz * roundFactor
          );
        }
        ctx.fill();
      }
      return;
    }

    if (settings.cellShape === 'circle' && !hasRot) {
      ctx.beginPath();
      for (let i = 0; i < group.length; i++) {
        const c = group[i];
        const r = (baseDrawSize * c.scale) / 2;
        const cx = c.gx * cellSize + cellSize / 2;
        const cy = c.gy * cellSize + cellSize / 2;
        ctx.moveTo(cx + r, cy);
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
      }
      ctx.fill();
      return;
    }

    for (let i = 0; i < group.length; i++) {
      const c = group[i];
      const sz = baseDrawSize * c.scale;
      const r = sz / 2;
      const cx = c.gx * cellSize + cellSize / 2;
      const cy = c.gy * cellSize + cellSize / 2;

      ctx.save();
      ctx.translate(cx, cy);
      if (hasRot) ctx.rotate(rotRad);

      if (settings.cellShape === 'square' || settings.cellShape === 'custom-svg') {
        if (roundFactor <= 0.01) {
          ctx.fillRect(-r, -r, sz, sz);
        } else {
          ctx.beginPath();
          drawRoundedSquarePath(ctx, -r, -r, sz, sz * roundFactor);
          ctx.fill();
        }
      } else if (settings.cellShape === 'circle') {
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();
      } else if (settings.cellShape === 'diamond') {
        ctx.beginPath();
        ctx.moveTo(0, -r);
        ctx.lineTo(r, 0);
        ctx.lineTo(0, r);
        ctx.lineTo(-r, 0);
        ctx.closePath();
        ctx.fill();
      } else if (settings.cellShape === 'cross') {
        const thick = Math.max(1, sz * 0.34);
        ctx.fillRect(-r, -thick / 2, sz, thick);
        ctx.fillRect(-thick / 2, -r, thick, sz);
      } else if (settings.cellShape === 'triangle') {
        ctx.beginPath();
        ctx.moveTo(0, -r);
        ctx.lineTo(r, r * 0.85);
        ctx.lineTo(-r, r * 0.85);
        ctx.closePath();
        ctx.fill();
      } else if (settings.cellShape === 'hexagon') {
        ctx.beginPath();
        drawHexagon(ctx, 0, 0, r);
        ctx.fill();
      } else if (settings.cellShape === 'slash') {
        ctx.rotate(-Math.PI / 4);
        const thick = Math.max(1, sz * 0.3);
        ctx.fillRect(-r * 1.15, -thick / 2, sz * 1.15, thick);
      } else if (settings.cellShape === 'star') {
        ctx.beginPath();
        drawStarPolygon(ctx, 0, 0, r, r * 0.44);
        ctx.fill();
      }

      ctx.restore();
    }
  });

  if (
    !skipLegacyText &&
    settings.textOverlay.enabled &&
    settings.textOverlay.renderMode !== 'dithered'
  ) {
    drawTextOverlay(ctx, width, height, settings.textOverlay);
  }

  return {
    width,
    height,
    cols,
    rows,
    cellSize,
    cells,
    bridges,
  };
}

/**
 * Generates clean, compact, Figma-pasteable vector SVG markup including
 * rounded-square cells, concave angle-connected metaball bridges, Custom SVG cells,
 * and visible Text layers.
 */
export function buildVectorSvg(
  result: RenderResult,
  settings: BitmapSettings,
  textLayers?: StudioLayer[]
): string {
  const { width, height, cellSize, cells, bridges } = result;
  const gapFactor = 1 - settings.cellGap / 100;
  const baseDrawSize = Math.max(1, cellSize * gapFactor);
  const rotDeg = settings.cellRotation % 360;
  const hasRot = Math.abs(rotDeg) > 0.01;
  const roundFactor = Math.max(0, Math.min(0.5, settings.cellRoundness / 100));
  const hasDynamicScale =
    settings.algorithm === 'halftone' || settings.sizeModulation > 0;
  const canMergeHorizontal =
    settings.cellShape === 'square' &&
    settings.cellGap === 0 &&
    roundFactor <= 0.01 &&
    !hasRot &&
    !hasDynamicScale;

  const parsedCustom =
    settings.cellShape === 'custom-svg'
      ? parseCustomSvgCell(settings.customSvgCell.svgMarkup)
      : null;

  const f = (n: number) => +n.toFixed(2);
  const parts: string[] = [];
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">`
  );

  if (!settings.transparentBg) {
    parts.push(
      `  <rect width="${width}" height="${height}" fill="${settings.backgroundColor}" />`
    );
  }

  // Emit liquid concave bridges grouped by color
  if (bridges.length > 0) {
    const bridgeMap = new Map<string, BridgeGeometry[]>();
    for (let i = 0; i < bridges.length; i++) {
      const b = bridges[i];
      let arr = bridgeMap.get(b.color);
      if (!arr) {
        arr = [];
        bridgeMap.set(b.color, arr);
      }
      arr.push(b);
    }
    bridgeMap.forEach((group, color) => {
      const dCmds: string[] = [];
      for (let i = 0; i < group.length; i++) {
        const b = group[i];
        dCmds.push(
          `M${f(b.p1x)} ${f(b.p1y)}Q${f(b.c1x)} ${f(b.c1y)} ${f(b.p2x)} ${f(b.p2y)}L${f(b.p3x)} ${f(b.p3y)}Q${f(b.c2x)} ${f(b.c2y)} ${f(b.p4x)} ${f(b.p4y)}Z`
        );
      }
      parts.push(`  <path fill="${color}" d="${dCmds.join('')}" />`);
    });
  }

  const colorMap = new Map<string, RenderedCell[]>();
  for (let i = 0; i < cells.length; i++) {
    const c = cells[i];
    let arr = colorMap.get(c.color);
    if (!arr) {
      arr = [];
      colorMap.set(c.color, arr);
    }
    arr.push(c);
  }

  colorMap.forEach((group, color) => {
    if (canMergeHorizontal) {
      group.sort((a, b) => (a.gy !== b.gy ? a.gy - b.gy : a.gx - b.gx));
      const dCmds: string[] = [];
      let i = 0;
      while (i < group.length) {
        const start = group[i];
        let endGx = start.gx;
        while (
          i + 1 < group.length &&
          group[i + 1].gy === start.gy &&
          group[i + 1].gx === endGx + 1
        ) {
          i++;
          endGx = group[i].gx;
        }
        const x = start.gx * cellSize;
        const y = start.gy * cellSize;
        const w = (endGx - start.gx + 1) * cellSize;
        dCmds.push(`M${x} ${y}h${w}v${cellSize}h-${w}z`);
        i++;
      }
      parts.push(`  <path fill="${color}" d="${dCmds.join('')}" />`);
      return;
    }

    if (
      settings.cellShape === 'custom-svg' &&
      parsedCustom &&
      parsedCustom.valid
    ) {
      const { x: vx, y: vy, width: vw, height: vh } = parsedCustom.viewBox;
      const vMax = Math.max(vw, vh);
      const offsetX = f(-(vx + vw / 2));
      const offsetY = f(-(vy + vh / 2));
      parts.push(`  <g fill="${color}">`);
      for (let i = 0; i < group.length; i++) {
        const c = group[i];
        const sz = baseDrawSize * c.scale;
        const cx = f(c.gx * cellSize + cellSize / 2);
        const cy = f(c.gy * cellSize + cellSize / 2);
        const sc = +(sz / vMax).toFixed(4);
        const rotAttr = hasRot ? ` rotate(${f(rotDeg)})` : '';
        parts.push(
          `    <g transform="translate(${cx} ${cy})${rotAttr} scale(${sc}) translate(${offsetX} ${offsetY})">${parsedCustom.innerSvg}</g>`
        );
      }
      parts.push(`  </g>`);
      return;
    }

    if (settings.cellShape === 'circle' && !hasRot) {
      parts.push(`  <g fill="${color}">`);
      for (let i = 0; i < group.length; i++) {
        const c = group[i];
        const r = f((baseDrawSize * c.scale) / 2);
        const cx = f(c.gx * cellSize + cellSize / 2);
        const cy = f(c.gy * cellSize + cellSize / 2);
        parts.push(`    <circle cx="${cx}" cy="${cy}" r="${r}" />`);
      }
      parts.push(`  </g>`);
      return;
    }

    if (settings.cellShape === 'square' && !hasRot && roundFactor > 0.01) {
      parts.push(`  <g fill="${color}">`);
      for (let i = 0; i < group.length; i++) {
        const c = group[i];
        const sz = f(baseDrawSize * c.scale);
        const x = f(c.gx * cellSize + (cellSize - sz) / 2);
        const y = f(c.gy * cellSize + (cellSize - sz) / 2);
        const rx = f(sz * roundFactor);
        parts.push(
          `    <rect x="${x}" y="${y}" width="${sz}" height="${sz}" rx="${rx}" />`
        );
      }
      parts.push(`  </g>`);
      return;
    }

    const dCmds: string[] = [];
    const rotRad = (rotDeg * Math.PI) / 180;
    const cos = Math.cos(rotRad);
    const sin = Math.sin(rotRad);

    const pt = (cx: number, cy: number, dx: number, dy: number) => {
      if (!hasRot) return `${f(cx + dx)} ${f(cy + dy)}`;
      return `${f(cx + dx * cos - dy * sin)} ${f(cy + dx * sin + dy * cos)}`;
    };

    for (let i = 0; i < group.length; i++) {
      const c = group[i];
      const sz = baseDrawSize * c.scale;
      const r = sz / 2;
      const cx = c.gx * cellSize + cellSize / 2;
      const cy = c.gy * cellSize + cellSize / 2;

      if (settings.cellShape === 'square' || settings.cellShape === 'custom-svg') {
        if (!hasRot) {
          dCmds.push(
            `M${f(cx - r)} ${f(cy - r)}h${f(sz)}v${f(sz)}h-${f(sz)}z`
          );
        } else {
          dCmds.push(
            `M${pt(cx, cy, -r, -r)}L${pt(cx, cy, r, -r)}L${pt(cx, cy, r, r)}L${pt(cx, cy, -r, r)}Z`
          );
        }
      } else if (settings.cellShape === 'diamond') {
        dCmds.push(
          `M${pt(cx, cy, 0, -r)}L${pt(cx, cy, r, 0)}L${pt(cx, cy, 0, r)}L${pt(cx, cy, -r, 0)}Z`
        );
      } else if (settings.cellShape === 'triangle') {
        dCmds.push(
          `M${pt(cx, cy, 0, -r)}L${pt(cx, cy, r, r * 0.85)}L${pt(cx, cy, -r, r * 0.85)}Z`
        );
      } else if (settings.cellShape === 'hexagon') {
        const pts: string[] = [];
        for (let k = 0; k < 6; k++) {
          const a = (Math.PI / 3) * k - Math.PI / 6;
          pts.push(pt(cx, cy, Math.cos(a) * r, Math.sin(a) * r));
        }
        dCmds.push(`M${pts[0]}L${pts.slice(1).join('L')}Z`);
      } else if (settings.cellShape === 'star') {
        const pts: string[] = [];
        for (let k = 0; k < 10; k++) {
          const rad = k % 2 === 0 ? r : r * 0.44;
          const a = (Math.PI / 5) * k - Math.PI / 2;
          pts.push(pt(cx, cy, Math.cos(a) * rad, Math.sin(a) * rad));
        }
        dCmds.push(`M${pts[0]}L${pts.slice(1).join('L')}Z`);
      } else if (settings.cellShape === 'slash') {
        const a = -Math.PI / 4 + rotRad;
        const cA = Math.cos(a);
        const sA = Math.sin(a);
        const hw = r * 1.15;
        const hh = Math.max(0.5, sz * 0.15);
        const sp = (dx: number, dy: number) =>
          `${f(cx + dx * cA - dy * sA)} ${f(cy + dx * sA + dy * cA)}`;
        dCmds.push(
          `M${sp(-hw, -hh)}L${sp(hw, -hh)}L${sp(hw, hh)}L${sp(-hw, hh)}Z`
        );
      } else if (settings.cellShape === 'cross') {
        const th = Math.max(0.5, sz * 0.17);
        dCmds.push(
          `M${pt(cx, cy, -r, -th)}L${pt(cx, cy, r, -th)}L${pt(cx, cy, r, th)}L${pt(cx, cy, -r, th)}Z`
        );
        dCmds.push(
          `M${pt(cx, cy, -th, -r)}L${pt(cx, cy, th, -r)}L${pt(cx, cy, th, r)}L${pt(cx, cy, -th, r)}Z`
        );
      } else if (settings.cellShape === 'circle') {
        dCmds.push(
          `M${f(cx - r)} ${f(cy)}a${f(r)} ${f(r)} 0 1 0 ${f(r * 2)} 0a${f(r)} ${f(r)} 0 1 0 -${f(r * 2)} 0Z`
        );
      }
    }
    parts.push(`  <path fill="${color}" d="${dCmds.join('')}" />`);
  });

  // Emit visible text layers (from StudioLayer[] if provided, else fallback to settings.textOverlay)
  const escapeXml = (str: string) =>
    str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const emitTextNode = (t: BitmapSettings['textOverlay'], opacity = 1) => {
    if (!t.enabled || !t.content.trim()) return;
    const lines = t.content.split('\n');
    const fontPx = Math.max(16, Math.round((width * t.fontSize) / 100));
    const lineHeight = Math.round(fontPx * t.lineHeight);
    const padX = Math.round(width * 0.085);
    const padY = Math.round(height * 0.085);
    const totalHeight = lines.length * lineHeight;

    let startY = height - padY - totalHeight + fontPx * 0.85;
    let anchor = 'start';
    let x = padX;

    if (t.placement === 'top-left') {
      startY = padY + fontPx * 0.85;
    } else if (t.placement === 'center') {
      startY = (height - totalHeight) / 2 + fontPx * 0.85;
      anchor = 'middle';
      x = width / 2;
    } else if (t.placement === 'bottom-center') {
      anchor = 'middle';
      x = width / 2;
    }

    const lsAttr = t.letterSpacing !== 0 ? ` letter-spacing="${t.letterSpacing}px"` : '';
    const opAttr = opacity < 1 ? ` opacity="${f(opacity)}"` : '';
    parts.push(
      `  <text x="${x}" y="${Math.round(startY)}" fill="${t.color}" font-family="${escapeXml(t.fontFamily)}, sans-serif" font-weight="${t.fontWeight}" font-size="${fontPx}" text-anchor="${anchor}"${lsAttr}${opAttr}>`
    );
    lines.forEach((line, idx) => {
      parts.push(
        `    <tspan x="${x}" dy="${idx === 0 ? 0 : lineHeight}">${escapeXml(line)}</tspan>`
      );
    });
    parts.push(`  </text>`);
  };

  if (textLayers && textLayers.length > 0) {
    for (let i = textLayers.length - 1; i >= 0; i--) {
      const l = textLayers[i];
      if (l.visible && l.kind === 'text' && l.text && l.text.enabled) {
        emitTextNode(l.text, l.opacity / 100);
      }
    }
  } else if (settings.textOverlay.enabled) {
    emitTextNode(settings.textOverlay, 1);
  }

  parts.push(`</svg>`);
  return parts.join('\n');
}
