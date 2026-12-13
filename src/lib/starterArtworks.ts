import { StarterArtwork } from '../types/bitmap';

export const STARTER_ARTWORKS: StarterArtwork[] = [
  {
    id: 'figma-spectrum',
    name: 'Spectrum Geometry',
    category: 'Poster 9:16',
    aspect: 'portrait',
    width: 720,
    height: 1200,
    defaultText: 'Instant\nBitmap\neffect\nin Figma.',
    previewGradient:
      'linear-gradient(135deg, #F24E1E 0%, #FF7262 28%, #A259FF 55%, #1ABCFE 78%, #0ACF83 100%)',
  },
  {
    id: 'spheres-3d',
    name: 'Gradient Spheres',
    category: 'Square 1:1',
    aspect: 'square',
    width: 960,
    height: 960,
    defaultText: 'Bayer\nMatrix\n8×8.',
    previewGradient:
      'radial-gradient(circle at 30% 30%, #FF7262 0%, #6D28D9 52%, #09090B 100%)',
  },
  {
    id: 'aurora-mesh',
    name: 'Aurora Mesh',
    category: 'Landscape 4:3',
    aspect: 'landscape',
    width: 1120,
    height: 840,
    defaultText: 'Halftone\nStudio.',
    previewGradient:
      'linear-gradient(120deg, #0ACF83 0%, #1ABCFE 48%, #A259FF 100%)',
  },
  {
    id: 'optical-rings',
    name: 'Optical Rings',
    category: 'Square 1:1',
    aspect: 'square',
    width: 960,
    height: 960,
    defaultText: 'Optical\nBitmap.',
    previewGradient:
      'radial-gradient(circle, #FFE066 0%, #FF5C35 45%, #111114 90%)',
  },
  {
    id: 'monolith-glow',
    name: 'Monolith Study',
    category: 'Poster 3:4',
    aspect: 'portrait',
    width: 800,
    height: 1060,
    defaultText: 'Pure\nDither\nPrint.',
    previewGradient:
      'linear-gradient(180deg, #F4F4F6 0%, #71717A 55%, #09090B 100%)',
  },
];

function drawRoundedLobe(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radii: [number, number, number, number]
) {
  const [tl, tr, br, bl] = radii;
  ctx.beginPath();
  ctx.moveTo(x + tl, y);
  ctx.lineTo(x + w - tr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + tr);
  ctx.lineTo(x + w, y + h - br);
  ctx.quadraticCurveTo(x + w, y + h, x + w - br, y + h);
  ctx.lineTo(x + bl, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - bl);
  ctx.lineTo(x, y + tl);
  ctx.quadraticCurveTo(x, y, x + tl, y);
  ctx.closePath();
}

export function drawStarterArtwork(
  canvas: HTMLCanvasElement,
  artworkId: string
): void {
  const meta =
    STARTER_ARTWORKS.find((a) => a.id === artworkId) ?? STARTER_ARTWORKS[0];
  canvas.width = meta.width;
  canvas.height = meta.height;

  const ctx = canvas.getContext('2d')!;
  const { width: w, height: h } = meta;

  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, w, h);

  if (meta.id === 'figma-spectrum') {
    const lobeW = w * 0.59;
    const lobeH = h * 0.335;
    const midX = w * 0.59;
    const r = lobeH / 2;

    // 1. Top-Left Orange-Red Pill
    ctx.save();
    drawRoundedLobe(ctx, 0, 0, lobeW, lobeH, [r, 0, 0, r]);
    ctx.clip();
    const g1 = ctx.createRadialGradient(
      lobeW * 0.56,
      lobeH * 0.5,
      lobeH * 0.08,
      lobeW * 0.5,
      lobeH * 0.5,
      lobeW * 0.65
    );
    g1.addColorStop(0, '#FF4D1A');
    g1.addColorStop(0.55, '#D93B0E');
    g1.addColorStop(0.85, '#7A1E05');
    g1.addColorStop(1, '#120300');
    ctx.fillStyle = g1;
    ctx.fillRect(0, 0, lobeW, lobeH);
    ctx.restore();

    // 2. Top-Right Coral Pill
    ctx.save();
    drawRoundedLobe(ctx, midX, 0, w - midX + r, lobeH, [0, r, r, 0]);
    ctx.clip();
    const g2 = ctx.createRadialGradient(
      w * 0.9,
      lobeH * 0.52,
      lobeH * 0.17,
      w * 0.85,
      lobeH * 0.52,
      lobeW * 0.72
    );
    g2.addColorStop(0, '#FF7D6B');
    g2.addColorStop(0.32, '#FF7262');
    g2.addColorStop(0.65, '#C44538');
    g2.addColorStop(0.92, '#4A120D');
    g2.addColorStop(1, '#080101');
    ctx.fillStyle = g2;
    ctx.fillRect(midX, 0, w - midX, lobeH);
    ctx.restore();

    // 3. Middle-Left Royal Violet Pill
    const y2 = lobeH;
    ctx.save();
    drawRoundedLobe(ctx, 0, y2, lobeW, lobeH, [r, 0, 0, r]);
    ctx.clip();
    const g3 = ctx.createRadialGradient(
      lobeW * 0.56,
      y2 + lobeH * 0.5,
      lobeH * 0.05,
      lobeW * 0.5,
      y2 + lobeH * 0.5,
      lobeW * 0.68
    );
    g3.addColorStop(0, '#A855FF');
    g3.addColorStop(0.52, '#7E35DB');
    g3.addColorStop(0.84, '#3B1178');
    g3.addColorStop(1, '#080212');
    ctx.fillStyle = g3;
    ctx.fillRect(0, y2, lobeW, lobeH);
    ctx.restore();

    // 4. Middle-Right Electric Cyan Circle
    ctx.save();
    const cx4 = midX + (w - midX) * 0.66;
    const cy4 = y2 + lobeH * 0.5;
    const rad4 = lobeH * 0.51;
    ctx.beginPath();
    ctx.arc(cx4, cy4, rad4, 0, Math.PI * 2);
    ctx.clip();
    const g4 = ctx.createRadialGradient(cx4, cy4, rad4 * 0.08, cx4, cy4, rad4 * 1.05);
    g4.addColorStop(0, '#24C8FF');
    g4.addColorStop(0.45, '#129BE0');
    g4.addColorStop(0.8, '#064B78');
    g4.addColorStop(1, '#02121F');
    ctx.fillStyle = g4;
    ctx.fillRect(midX - 40, y2, w - midX + 60, lobeH);
    ctx.restore();

    // 5. Bottom-Left Deep Emerald Drop
    const y3 = lobeH * 2;
    ctx.save();
    drawRoundedLobe(ctx, 0, y3, lobeW, lobeH, [r, 0, r, r]);
    ctx.clip();
    const g5 = ctx.createRadialGradient(
      lobeW * 0.54,
      y3 + lobeH * 0.44,
      lobeH * 0.04,
      lobeW * 0.5,
      y3 + lobeH * 0.48,
      lobeW * 0.64
    );
    g5.addColorStop(0, '#0ACF83');
    g5.addColorStop(0.35, '#078A56');
    g5.addColorStop(0.72, '#034027');
    g5.addColorStop(1, '#010D08');
    ctx.fillStyle = g5;
    ctx.fillRect(0, y3, lobeW, lobeH);
    ctx.restore();
    return;
  }

  if (meta.id === 'spheres-3d') {
    const spheres = [
      {
        cx: w * 0.34,
        cy: h * 0.36,
        r: w * 0.28,
        stops: ['#FFE3C2', '#FF6B4A', '#B8292F', '#29070A', '#000000'],
      },
      {
        cx: w * 0.68,
        cy: h * 0.48,
        r: w * 0.26,
        stops: ['#D9F6FF', '#24C8FF', '#3B42E8', '#140B4D', '#000000'],
      },
      {
        cx: w * 0.46,
        cy: h * 0.72,
        r: w * 0.24,
        stops: ['#E2FFED', '#16E394', '#0A7A68', '#03211D', '#000000'],
      },
    ];

    spheres.forEach((s) => {
      ctx.save();
      ctx.beginPath();
      ctx.arc(s.cx, s.cy, s.r, 0, Math.PI * 2);
      ctx.clip();
      const grad = ctx.createRadialGradient(
        s.cx - s.r * 0.32,
        s.cy - s.r * 0.32,
        s.r * 0.05,
        s.cx,
        s.cy,
        s.r * 1.08
      );
      grad.addColorStop(0, s.stops[0]);
      grad.addColorStop(0.28, s.stops[1]);
      grad.addColorStop(0.62, s.stops[2]);
      grad.addColorStop(0.88, s.stops[3]);
      grad.addColorStop(1, s.stops[4]);
      ctx.fillStyle = grad;
      ctx.fillRect(s.cx - s.r, s.cy - s.r, s.r * 2, s.r * 2);
      ctx.restore();
    });
    return;
  }

  if (meta.id === 'aurora-mesh') {
    ctx.globalCompositeOperation = 'screen';
    const blobs = [
      { x: w * 0.2, y: h * 0.28, r: w * 0.42, c1: '#0ACF83', c2: '#023B26' },
      { x: w * 0.56, y: h * 0.35, r: w * 0.46, c1: '#1ABCFE', c2: '#072A5E' },
      { x: w * 0.8, y: h * 0.62, r: w * 0.44, c1: '#A259FF', c2: '#2B0D5C' },
      { x: w * 0.34, y: h * 0.76, r: w * 0.36, c1: '#FF6B4A', c2: '#4F1006' },
    ];
    blobs.forEach((b) => {
      const g = ctx.createRadialGradient(b.x, b.y, b.r * 0.05, b.x, b.y, b.r);
      g.addColorStop(0, b.c1);
      g.addColorStop(0.45, b.c2);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    });
    ctx.globalCompositeOperation = 'source-over';
    return;
  }

  if (meta.id === 'optical-rings') {
    const cx = w / 2;
    const cy = h / 2;
    const maxR = w * 0.44;
    for (let i = 5; i >= 1; i--) {
      const rOuter = (maxR * i) / 5;
      const g = ctx.createRadialGradient(cx, cy, rOuter * 0.52, cx, cy, rOuter);
      if (i % 2 === 1) {
        g.addColorStop(0, '#000000');
        g.addColorStop(0.45, '#FF5C35');
        g.addColorStop(0.75, '#FFD166');
        g.addColorStop(1, '#000000');
      } else {
        g.addColorStop(0, '#000000');
        g.addColorStop(0.5, '#A259FF');
        g.addColorStop(0.8, '#1ABCFE');
        g.addColorStop(1, '#000000');
      }
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, rOuter, 0, Math.PI * 2);
      ctx.fill();
    }
    return;
  }

  const beam = ctx.createRadialGradient(
    w * 0.5,
    h * 0.34,
    w * 0.04,
    w * 0.5,
    h * 0.42,
    w * 0.58
  );
  beam.addColorStop(0, '#FFFFFF');
  beam.addColorStop(0.38, '#C4C4CE');
  beam.addColorStop(0.72, '#4A4A54');
  beam.addColorStop(1, '#000000');
  ctx.fillStyle = beam;
  ctx.fillRect(0, 0, w, h);

  ctx.save();
  const mw = w * 0.38;
  const mh = h * 0.52;
  const mx = (w - mw) / 2;
  const my = h * 0.24;
  drawRoundedLobe(ctx, mx, my, mw, mh, [mw / 2, mw / 2, 12, 12]);
  const mg = ctx.createLinearGradient(mx, my, mx, my + mh);
  mg.addColorStop(0, '#141418');
  mg.addColorStop(0.55, '#5C5C68');
  mg.addColorStop(1, '#FFFFFF');
  ctx.fillStyle = mg;
  ctx.fill();
  ctx.restore();
}
