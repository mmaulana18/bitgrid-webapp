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
  isStraight?: boolean;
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
  activeColors: string[];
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

function sampleGradientRgb(
  stops: Array<{ pos: number; r: number; g: number; b: number }>,
  tRaw: number
): [number, number, number] {
  const t = Math.max(0, Math.min(1, tRaw));
  if (stops.length === 1 || t <= stops[0].pos) {
    return [stops[0].r, stops[0].g, stops[0].b];
  }
  const last = stops[stops.length - 1];
  if (t >= last.pos) {
    return [last.r, last.g, last.b];
  }
  for (let i = 0; i < stops.length - 1; i++) {
    const a = stops[i];
    const b = stops[i + 1];
    if (t >= a.pos && t <= b.pos) {
      const span = Math.max(0.0001, b.pos - a.pos);
      const u = (t - a.pos) / span;
      return [
        a.r + (b.r - a.r) * u,
        a.g + (b.g - a.g) * u,
        a.b + (b.b - a.b) * u,
      ];
    }
  }
  return [last.r, last.g, last.b];
}

/**
 * Generates real 3D sculptural shading (Inflate Pillow, Chisel Bevel, Liquid Chrome, Iridescent)
 * directly from a 2D object's alpha silhouette or luminance relief using fast normal-mapped lighting.
 */
function apply3DSculptToCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  fill: ObjectFillConfig,
  sortedStops: Array<{ color: string; position: number }>
): void {
  const maxDim = 340;
  const scale = Math.min(1, maxDim / Math.max(width, height));
  const sw = Math.max(32, Math.round(width * scale));
  const sh = Math.max(32, Math.round(height * scale));
  const total = sw * sh;

  const baseCanvas = document.createElement('canvas');
  baseCanvas.width = sw;
  baseCanvas.height = sh;
  const bctx = baseCanvas.getContext('2d', { willReadFrequently: true })!;
  bctx.drawImage(ctx.canvas, 0, 0, sw, sh);
  const baseData = bctx.getImageData(0, 0, sw, sh).data;

  let transparentCount = 0;
  for (let i = 3; i < baseData.length; i += 4) {
    if (baseData[i] < 24) transparentCount++;
  }
  const isCutout = transparentCount / total > 0.04;

  // Build multi-scale smooth heightfield from alpha cutout (or luminance + dome for full-bleed photos)
  const heightBuf = new Float32Array(total);
  const blurCanvas = document.createElement('canvas');
  blurCanvas.width = sw;
  blurCanvas.height = sh;
  const blctx = blurCanvas.getContext('2d', { willReadFrequently: true })!;

  const radii =
    fill.sculptStyle === 'bevel'
      ? [Math.max(1, sw * 0.012), Math.max(2, sw * 0.028), Math.max(4, sw * 0.055)]
      : [Math.max(1.5, sw * 0.018), Math.max(4, sw * 0.052), Math.max(9, sw * 0.115)];
  const weights =
    fill.sculptStyle === 'bevel' ? [0.55, 0.3, 0.15] : [0.22, 0.38, 0.4];

  for (let pass = 0; pass < radii.length; pass++) {
    blctx.clearRect(0, 0, sw, sh);
    blctx.save();
    blctx.filter = `blur(${radii[pass].toFixed(1)}px)`;
    blctx.drawImage(baseCanvas, 0, 0);
    blctx.restore();
    const bd = blctx.getImageData(0, 0, sw, sh).data;
    const w = weights[pass];

    if (isCutout) {
      for (let i = 0; i < total; i++) {
        heightBuf[i] += (bd[i * 4 + 3] / 255) * w;
      }
    } else {
      for (let i = 0; i < total; i++) {
        const idx = i * 4;
        const luma =
          (0.299 * bd[idx] + 0.587 * bd[idx + 1] + 0.114 * bd[idx + 2]) / 255;
        heightBuf[i] += luma * w;
      }
    }
  }

  // Sculpt profile shaping (dome curvature for inflate/chrome, crisp slope for bevel)
  for (let y = 0; y < sh; y++) {
    const nyCoord = (y / Math.max(1, sh - 1)) * 2 - 1;
    for (let x = 0; x < sw; x++) {
      const i = y * sw + x;
      let h = heightBuf[i];
      if (!isCutout) {
        const nxCoord = (x / Math.max(1, sw - 1)) * 2 - 1;
        const dome = Math.max(0, 1 - (nxCoord * nxCoord + nyCoord * nyCoord) * 0.52);
        h = h * 0.65 + dome * 0.35;
      } else if (fill.sculptStyle === 'inflate' || fill.sculptStyle === 'chrome') {
        // Smooth spherical puff profile
        h = Math.sqrt(Math.max(0, Math.min(1, h)));
      }
      heightBuf[i] = h;
    }
  }

  // Lighting vectors from user angle (azimuth) & lightElevation (altitude)
  const azRad = ((fill.angle - 90) * Math.PI) / 180;
  const elRad = (Math.max(12, Math.min(85, fill.lightElevation)) * Math.PI) / 180;
  const lx = Math.cos(elRad) * Math.cos(azRad);
  const ly = Math.cos(elRad) * Math.sin(azRad);
  const lz = Math.sin(elRad);

  // Blinn-Phong half vector with viewer at (0, 0, 1)
  const hxRaw = lx;
  const hyRaw = ly;
  const hzRaw = lz + 1;
  const hLen = Math.hypot(hxRaw, hyRaw, hzRaw) || 1;
  const hx = hxRaw / hLen;
  const hy = hyRaw / hLen;
  const hz = hzRaw / hLen;

  // Rim bounce light on opposite side for studio depth
  const rxL = -lx * 0.65;
  const ryL = -ly * 0.65;
  const rzL = 0.55;

  const stopsRgb = sortedStops.map((s) => {
    const [r, g, b] = hexToRgb(s.color);
    return { pos: Math.max(0, Math.min(1, s.position / 100)), r, g, b };
  });

  const depthFactor =
    (Math.max(10, Math.min(100, fill.depth3d)) / 100) *
    (fill.sculptStyle === 'bevel' ? 16 : 10.5);
  const glossFactor = Math.max(0, Math.min(1, fill.gloss3d / 100));
  const shininess =
    fill.sculptStyle === 'chrome'
      ? 36
      : fill.sculptStyle === 'bevel'
        ? 28
        : 18;

  const outImg = bctx.createImageData(sw, sh);
  const out = outImg.data;

  for (let y = 0; y < sh; y++) {
    const ym = y > 0 ? y - 1 : 0;
    const yp = y < sh - 1 ? y + 1 : sh - 1;
    for (let x = 0; x < sw; x++) {
      const i = y * sw + x;
      const idx = i * 4;
      const alpha = baseData[idx + 3];
      if (alpha < 6) {
        out[idx + 3] = 0;
        continue;
      }

      const xm = x > 0 ? x - 1 : 0;
      const xp = x < sw - 1 ? x + 1 : sw - 1;

      // Sobel surface gradient
      const tl = heightBuf[ym * sw + xm];
      const tc = heightBuf[ym * sw + x];
      const tr = heightBuf[ym * sw + xp];
      const ml = heightBuf[y * sw + xm];
      const mr = heightBuf[y * sw + xp];
      const bl = heightBuf[yp * sw + xm];
      const bc = heightBuf[yp * sw + x];
      const br = heightBuf[yp * sw + xp];

      const gx = (tr + 2 * mr + br - (tl + 2 * ml + bl)) * 0.25;
      const gy = (bl + 2 * bc + br - (tl + 2 * tc + tr)) * 0.25;

      const nxRaw = -gx * depthFactor;
      const nyRaw = -gy * depthFactor;
      const nLen = Math.hypot(nxRaw, nyRaw, 1) || 1;
      const nx = nxRaw / nLen;
      const ny = nyRaw / nLen;
      const nz = 1 / nLen;

      const ndotl = Math.max(0, nx * lx + ny * ly + nz * lz);
      const rimBounce = Math.max(0, nx * rxL + ny * ryL + nz * rzL);
      const spec =
        Math.pow(Math.max(0, nx * hx + ny * hy + nz * hz), shininess) *
        glossFactor;
      const fresnel = Math.pow(Math.max(0, 1 - nz), 2.1);
      const hVal = heightBuf[i];

      let r = 0;
      let g = 0;
      let b = 0;

      if (fill.sculptStyle === 'chrome') {
        // Liquid chrome environment reflection bands
        const refBand =
          0.5 +
          (nx * lx + ny * ly) * 0.85 +
          Math.sin(nz * 5.2 + hVal * 2.4) * 0.24;
        const [sr, sg, sb] = sampleGradientRgb(stopsRgb, refBand);
        const shade = 0.32 + ndotl * 0.78 + rimBounce * 0.28;
        r = sr * shade + spec * 250 + fresnel * 95;
        g = sg * shade + spec * 252 + fresnel * 105;
        b = sb * shade + spec * 255 + fresnel * 120;
      } else if (fill.sculptStyle === 'iridescent') {
        // Angle-dependent pearlescent spectrum shift across stops
        const iridT =
          (fresnel * 0.82 +
            ndotl * 0.42 +
            (nx * 0.28 - ny * 0.24) +
            hVal * 0.25 +
            2) %
          1;
        const [sr, sg, sb] = sampleGradientRgb(stopsRgb, iridT);
        const shade = 0.36 + ndotl * 0.72 + rimBounce * 0.3;
        r = sr * shade + spec * 225 + fresnel * 68;
        g = sg * shade + spec * 235 + fresnel * 80;
        b = sb * shade + spec * 250 + fresnel * 110;
      } else if (fill.sculptStyle === 'bevel') {
        // Architectural faceted relief
        const facet = Math.max(0, Math.min(1, (ndotl - 0.48) * 1.65 + 0.52));
        const [sr, sg, sb] = sampleGradientRgb(
          stopsRgb,
          facet * 0.78 + hVal * 0.22
        );
        const shade = 0.26 + facet * 0.84 + rimBounce * 0.22;
        r = sr * shade + spec * 240;
        g = sg * shade + spec * 240;
        b = sb * shade + spec * 245;
      } else {
        // 'inflate' — sculptural 3D pillow / balloon lighting
        const t = Math.max(0, Math.min(1, 0.14 + ndotl * 0.68 + hVal * 0.22));
        const [sr, sg, sb] = sampleGradientRgb(stopsRgb, t);
        const shade = 0.28 + ndotl * 0.78 + rimBounce * 0.24;
        r = sr * shade + spec * 230 + fresnel * 55;
        g = sg * shade + spec * 232 + fresnel * 60;
        b = sb * shade + spec * 238 + fresnel * 70;
      }

      out[idx] = clamp255(r);
      out[idx + 1] = clamp255(g);
      out[idx + 2] = clamp255(b);
      out[idx + 3] = alpha;
    }
  }

  bctx.putImageData(outImg, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(baseCanvas, 0, 0, width, height);

  // Release temporary buffers immediately
  baseCanvas.width = 0;
  blurCanvas.width = 0;
}

/**
 * Paints a professional Solid / Linear / Radial / Conic / Mesh / 3D Sculpt fill directly
 * inside the alpha silhouette of any flat object (via source-atop), transforming flat
 * monochrome icons/logos into vivid multi-tone or 3D-lit studio artwork prior to bitmap dithering.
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

  if (fill.mode === 'sculpt-3d') {
    apply3DSculptToCanvas(ctx, width, height, fill, sortedStops);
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
  off.width = 0;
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
 * Deterministic perceptual K-Means color quantizer that strictly caps all output cells
 * to at most `maxColors` (2–5) distinct hex colors with zero flicker across renders.
 */
function quantizeCellsToMaxColors(
  cells: RenderedCell[],
  enabled: boolean,
  maxColors: number,
  overrides: Array<string | null> = []
): string[] {
  if (cells.length === 0) return [];

  const freq = new Map<
    string,
    { hex: string; r: number; g: number; b: number; count: number }
  >();
  for (let i = 0; i < cells.length; i++) {
    const hex = cells[i].color.toUpperCase();
    const existing = freq.get(hex);
    if (existing) {
      existing.count++;
    } else {
      const [r, g, b] = hexToRgb(hex);
      freq.set(hex, { hex, r, g, b, count: 1 });
    }
  }

  const entries = Array.from(freq.values()).sort((a, b) => b.count - a.count);
  const limit = Math.max(2, Math.min(5, Math.round(maxColors)));

  if (!enabled) {
    return entries.map((e) => e.hex);
  }

  const resolveSlotColor = (slotIdx: number, autoHex: string): string => {
    const ov = overrides[slotIdx];
    if (ov && /^#[0-9A-Fa-f]{6}$/.test(ov)) {
      return ov.toUpperCase();
    }
    return autoHex.toUpperCase();
  };

  // Already within limit: preserve exact cluster slots and apply any user slot overrides
  if (entries.length <= limit) {
    const slotColors: string[] = [];
    const remap = new Map<string, string>();
    for (let i = 0; i < entries.length; i++) {
      const finalHex = resolveSlotColor(i, entries[i].hex);
      slotColors.push(finalHex);
      remap.set(entries[i].hex, finalHex);
    }
    for (let i = 0; i < cells.length; i++) {
      const mapped = remap.get(cells[i].color.toUpperCase());
      if (mapped) cells[i].color = mapped;
    }
    return slotColors;
  }

  // Deterministic furthest-point seeding weighted mildly by frequency
  const centroids: Array<{ r: number; g: number; b: number }> = [
    { r: entries[0].r, g: entries[0].g, b: entries[0].b },
  ];

  while (centroids.length < limit) {
    let bestIdx = 0;
    let bestScore = -1;
    for (let i = 0; i < entries.length; i++) {
      const e = entries[i];
      let minDist = Infinity;
      for (let c = 0; c < centroids.length; c++) {
        const dr = e.r - centroids[c].r;
        const dg = e.g - centroids[c].g;
        const db = e.b - centroids[c].b;
        const d = 2 * dr * dr + 4 * dg * dg + 3 * db * db;
        if (d < minDist) minDist = d;
      }
      const score = minDist * Math.pow(e.count, 0.22);
      if (score > bestScore) {
        bestScore = score;
        bestIdx = i;
      }
    }
    centroids.push({
      r: entries[bestIdx].r,
      g: entries[bestIdx].g,
      b: entries[bestIdx].b,
    });
  }

  // 8 fast weighted K-Means refinement iterations
  const assignments = new Int32Array(entries.length);
  const clusterWeights = new Float64Array(limit);
  for (let iter = 0; iter < 8; iter++) {
    const sumR = new Float64Array(limit);
    const sumG = new Float64Array(limit);
    const sumB = new Float64Array(limit);
    const sumW = new Float64Array(limit);

    for (let i = 0; i < entries.length; i++) {
      const e = entries[i];
      let bestC = 0;
      let bestD = Infinity;
      for (let c = 0; c < limit; c++) {
        const dr = e.r - centroids[c].r;
        const dg = e.g - centroids[c].g;
        const db = e.b - centroids[c].b;
        const d = 2 * dr * dr + 4 * dg * dg + 3 * db * db;
        if (d < bestD) {
          bestD = d;
          bestC = c;
        }
      }
      assignments[i] = bestC;
      sumR[bestC] += e.r * e.count;
      sumG[bestC] += e.g * e.count;
      sumB[bestC] += e.b * e.count;
      sumW[bestC] += e.count;
    }

    for (let c = 0; c < limit; c++) {
      clusterWeights[c] = sumW[c];
      if (sumW[c] > 0) {
        centroids[c].r = sumR[c] / sumW[c];
        centroids[c].g = sumG[c] / sumW[c];
        centroids[c].b = sumB[c] / sumW[c];
      }
    }
  }

  // Sort clusters by dominance descending so Slot 1..5 stay stable when editing colors
  const sortedClusterOrder = Array.from({ length: limit }, (_, idx) => idx)
    .filter((idx) => clusterWeights[idx] > 0)
    .sort((a, b) => clusterWeights[b] - clusterWeights[a]);

  const clusterToSlot = new Int32Array(limit).fill(0);
  const slotColors: string[] = [];
  sortedClusterOrder.forEach((clusterIdx, slotIdx) => {
    clusterToSlot[clusterIdx] = slotIdx;
    const autoHex = rgbToHex(
      centroids[clusterIdx].r,
      centroids[clusterIdx].g,
      centroids[clusterIdx].b
    ).toUpperCase();
    slotColors.push(resolveSlotColor(slotIdx, autoHex));
  });

  const remap = new Map<string, string>();
  for (let i = 0; i < entries.length; i++) {
    const slotIdx = clusterToSlot[assignments[i]];
    remap.set(entries[i].hex, slotColors[slotIdx]);
  }

  for (let i = 0; i < cells.length; i++) {
    const mapped = remap.get(cells[i].color.toUpperCase());
    if (mapped) cells[i].color = mapped;
  }

  return slotColors;
}

/**
 * Universal proximity-only grid connection engine:
 * Works with ANY algorithm and ANY cell shape, strictly connecting cells only to their
 * closest nearby neighbors within `connectionRadius` (never connecting distant isolated cells).
 * Supports Metaball (liquid concave necks), Ribbon (geometric bars), and Circuit (sleek traces).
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

  const totalCells = cells.length;
  if (totalCells < 2) return [];

  // Map grid coords -> cell index (-1 means empty)
  const gridIdx = new Int32Array(cols * rows).fill(-1);
  for (let i = 0; i < totalCells; i++) {
    const c = cells[i];
    gridIdx[c.gy * cols + c.gx] = i;
  }

  const maxReach = Math.max(1.0, Math.min(2.8, settings.connectionRadius));
  const stepBound = Math.ceil(maxReach);
  const targetAngle = ((settings.connectionAngle % 180) + 180) % 180;
  const angleSpread = Math.max(10, Math.min(90, settings.connectionAngleSpread));
  const strength = Math.max(0.08, Math.min(1, settings.connectionStrength / 100));
  const maxLinksPerCell =
    settings.connectionMode === 'organic'
      ? Math.max(4, Math.min(6, settings.connectionMaxLinks))
      : Math.max(1, Math.min(6, settings.connectionMaxLinks));

  // Precompute candidate neighbor offsets sorted strictly nearest-first
  const offsets: Array<{
    dx: number;
    dy: number;
    dist: number;
    angleWeight: number;
  }> = [];

  for (let dy = -stepBound; dy <= stepBound; dy++) {
    for (let dx = -stepBound; dx <= stepBound; dx++) {
      if (dx === 0 && dy === 0) continue;
      const dist = Math.hypot(dx, dy);
      if (dist > maxReach + 0.001) continue;

      let angleWeight = 1;
      if (settings.connectionMode === 'angle') {
        let deg = (Math.atan2(dy, dx) * 180) / Math.PI;
        deg = ((deg % 180) + 180) % 180;
        const diff = Math.min(
          Math.abs(deg - targetAngle),
          180 - Math.abs(deg - targetAngle)
        );
        if (diff > angleSpread) continue;
        angleWeight = Math.cos((diff / angleSpread) * (Math.PI / 2) * 0.85);
      }

      offsets.push({ dx, dy, dist, angleWeight });
    }
  }

  if (offsets.length === 0) return [];

  // Nearest Euclidean neighbors first so each cell strictly links to its closest neighbors
  offsets.sort((a, b) => a.dist - b.dist || b.angleWeight - a.angleWeight);

  const linkCounts = new Uint8Array(totalCells);
  const visitedPairs = new Set<number>();
  const bridges: BridgeGeometry[] = [];
  const style = settings.connectionStyle;

  for (let i = 0; i < totalCells; i++) {
    if (linkCounts[i] >= maxLinksPerCell) continue;
    const a = cells[i];
    const axCenter = a.gx * cellSize + cellSize / 2;
    const ayCenter = a.gy * cellSize + cellSize / 2;
    const rA = (baseDrawSize * a.scale) / 2;

    for (let k = 0; k < offsets.length; k++) {
      if (linkCounts[i] >= maxLinksPerCell) break;
      const off = offsets[k];
      const nx = a.gx + off.dx;
      const ny = a.gy + off.dy;
      if (nx < 0 || nx >= cols || ny < 0 || ny >= rows) continue;

      const j = gridIdx[ny * cols + nx];
      if (j === -1 || j === i) continue;

      const lo = i < j ? i : j;
      const hi = i < j ? j : i;
      const pairKey = lo * totalCells + hi;
      if (visitedPairs.has(pairKey)) continue;

      // Respect neighbor link budget in strict Nearest / Angle modes
      if (
        settings.connectionMode !== 'organic' &&
        linkCounts[j] >= maxLinksPerCell
      ) {
        continue;
      }

      const b = cells[j];
      const bxCenter = b.gx * cellSize + cellSize / 2;
      const byCenter = b.gy * cellSize + cellSize / 2;
      const rB = (baseDrawSize * b.scale) / 2;

      const vx = bxCenter - axCenter;
      const vy = byCenter - ayCenter;
      const distPx = Math.hypot(vx, vy);
      if (distPx < 0.001) continue;

      // Smooth proximity falloff: immediate neighbors fuse strongly, edge-of-reach links stay delicate
      const proxRatio = Math.max(
        0.2,
        1 - (off.dist - 1) / Math.max(0.45, maxReach)
      );
      const bridgeT = Math.min(1, strength * proxRatio * off.angleWeight);
      if (bridgeT < 0.06) continue;

      visitedPairs.add(pairKey);
      linkCounts[i]++;
      linkCounts[j]++;

      const ux = vx / distPx;
      const uy = vy / distPx;
      const px = -uy;
      const py = ux;

      if (style === 'circuit') {
        const halfThick = Math.max(
          0.7,
          Math.min(Math.min(rA, rB) * 0.55, cellSize * (0.04 + 0.16 * bridgeT))
        );
        bridges.push({
          color: a.color,
          isStraight: true,
          p1x: axCenter + px * halfThick,
          p1y: ayCenter + py * halfThick,
          p2x: bxCenter + px * halfThick,
          p2y: byCenter + py * halfThick,
          p3x: bxCenter - px * halfThick,
          p3y: byCenter - py * halfThick,
          p4x: axCenter - px * halfThick,
          p4y: ayCenter - py * halfThick,
          c1x: 0,
          c1y: 0,
          c2x: 0,
          c2y: 0,
        });
      } else if (style === 'ribbon') {
        const aX = axCenter + ux * rA * 0.15;
        const aY = ayCenter + uy * rA * 0.15;
        const bX = bxCenter - ux * rB * 0.15;
        const bY = byCenter - uy * rB * 0.15;
        const halfA = Math.max(0.8, rA * (0.28 + 0.58 * bridgeT));
        const halfB = Math.max(0.8, rB * (0.28 + 0.58 * bridgeT));
        bridges.push({
          color: a.color,
          isStraight: true,
          p1x: aX + px * halfA,
          p1y: aY + py * halfA,
          p2x: bX + px * halfB,
          p2y: bY + py * halfB,
          p3x: bX - px * halfB,
          p3y: bY - py * halfB,
          p4x: aX - px * halfA,
          p4y: aY - py * halfA,
          c1x: 0,
          c1y: 0,
          c2x: 0,
          c2y: 0,
        });
      } else {
        // 'metaball' — liquid concave Bézier joint between nearest neighbors
        const aX = axCenter + ux * rA * 0.24;
        const aY = ayCenter + uy * rA * 0.24;
        const bX = bxCenter - ux * rB * 0.24;
        const bY = byCenter - uy * rB * 0.24;

        const hA = Math.max(0.9, rA * (0.52 + 0.42 * bridgeT));
        const hB = Math.max(0.9, rB * (0.52 + 0.42 * bridgeT));
        const midX = (aX + bX) / 2;
        const midY = (aY + bY) / 2;
        const waist = Math.min(hA, hB) * (0.14 + 0.76 * bridgeT * bridgeT);

        bridges.push({
          color: a.color,
          isStraight: false,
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
    return {
      width,
      height,
      cols,
      rows,
      cellSize,
      cells: [],
      bridges: [],
      activeColors: [],
    };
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
    const is3dSculpt = settings.objectFill.mode === 'sculpt-3d';
    if (settings.driveMode === 'alpha' && !is3dSculpt) {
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

  // Strictly enforce max-N color output (<= 5 colors) BEFORE bridge generation so bridges match
  const activeColors = quantizeCellsToMaxColors(
    cells,
    settings.maxColorsEnabled,
    settings.maxColors,
    settings.maxColorOverrides
  );

  // Compute proximity-only bridges between closest neighboring cells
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
        if (br.isStraight) {
          ctx.lineTo(br.p2x, br.p2y);
          ctx.lineTo(br.p3x, br.p3y);
          ctx.lineTo(br.p4x, br.p4y);
        } else {
          ctx.quadraticCurveTo(br.c1x, br.c1y, br.p2x, br.p2y);
          ctx.lineTo(br.p3x, br.p3y);
          ctx.quadraticCurveTo(br.c2x, br.c2y, br.p4x, br.p4y);
        }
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
    activeColors,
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
        if (b.isStraight) {
          dCmds.push(
            `M${f(b.p1x)} ${f(b.p1y)}L${f(b.p2x)} ${f(b.p2y)}L${f(b.p3x)} ${f(b.p3y)}L${f(b.p4x)} ${f(b.p4y)}Z`
          );
        } else {
          dCmds.push(
            `M${f(b.p1x)} ${f(b.p1y)}Q${f(b.c1x)} ${f(b.c1y)} ${f(b.p2x)} ${f(b.p2y)}L${f(b.p3x)} ${f(b.p3y)}Q${f(b.c2x)} ${f(b.c2y)} ${f(b.p4x)} ${f(b.p4y)}Z`
          );
        }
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
