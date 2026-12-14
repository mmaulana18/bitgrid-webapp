export const MAX_UPLOAD_DIMENSION = 1440;

export interface ObjectAnalysis {
  isTransparentCutout: boolean;
  isDarkLogo: boolean;
  hasWhiteBg: boolean;
}

export interface DecodedObjectResult {
  canvas: HTMLCanvasElement;
  width: number;
  height: number;
  analysis: ObjectAnalysis;
}

/**
 * Ensures uploaded SVG files without explicit width/height attributes rasterize crisply
 * by injecting normalized pixel dimensions derived from their viewBox.
 */
async function prepareImageObjectUrl(
  file: File
): Promise<{ url: string; preferredW?: number; preferredH?: number }> {
  const isSvg =
    file.type === 'image/svg+xml' || file.name.toLowerCase().endsWith('.svg');
  if (!isSvg) {
    return { url: URL.createObjectURL(file) };
  }

  try {
    const rawText = await file.text();
    const parser = new DOMParser();
    const doc = parser.parseFromString(rawText, 'image/svg+xml');
    const svgEl = doc.querySelector('svg');
    if (!svgEl) {
      return { url: URL.createObjectURL(file) };
    }

    let vw = parseFloat(svgEl.getAttribute('width') || '0');
    let vh = parseFloat(svgEl.getAttribute('height') || '0');
    const vb = svgEl.getAttribute('viewBox');
    if ((!vw || !vh) && vb) {
      const nums = vb
        .trim()
        .split(/[\s,]+/)
        .map(Number)
        .filter((n) => Number.isFinite(n));
      if (nums.length === 4 && nums[2] > 0 && nums[3] > 0) {
        vw = nums[2];
        vh = nums[3];
      }
    }
    if (!vw || !vh) {
      vw = 1000;
      vh = 1000;
    }

    const scale = 1000 / Math.max(vw, vh);
    const outW = Math.max(64, Math.round(vw * scale));
    const outH = Math.max(64, Math.round(vh * scale));
    svgEl.setAttribute('width', String(outW));
    svgEl.setAttribute('height', String(outH));
    if (!svgEl.getAttribute('xmlns')) {
      svgEl.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    }

    const serialized = new XMLSerializer().serializeToString(svgEl);
    const blob = new Blob([serialized], {
      type: 'image/svg+xml;charset=utf-8',
    });
    return {
      url: URL.createObjectURL(blob),
      preferredW: outW,
      preferredH: outH,
    };
  } catch {
    return { url: URL.createObjectURL(file) };
  }
}

export function analyzeCanvasObject(canvas: HTMLCanvasElement): ObjectAnalysis {
  const sample = document.createElement('canvas');
  const sw = 48;
  const sh = 48;
  sample.width = sw;
  sample.height = sh;
  const ctx = sample.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(canvas, 0, 0, sw, sh);
  const d = ctx.getImageData(0, 0, sw, sh).data;

  let transparentCount = 0;
  let opaqueCount = 0;
  let darkOpaqueCount = 0;

  for (let i = 0; i < d.length; i += 4) {
    const a = d[i + 3];
    if (a < 20) {
      transparentCount++;
    } else {
      opaqueCount++;
      const peak = Math.max(d[i], d[i + 1], d[i + 2]);
      if (peak < 48) darkOpaqueCount++;
    }
  }

  const total = sw * sh;
  const isTransparentCutout = transparentCount / total > 0.12 && opaqueCount > 0;

  const corners = [
    0,
    (sw - 1) * 4,
    (sh - 1) * sw * 4,
    ((sh - 1) * sw + (sw - 1)) * 4,
  ];
  const whiteCorners = corners.filter(
    (idx) =>
      d[idx + 3] > 235 && d[idx] > 240 && d[idx + 1] > 240 && d[idx + 2] > 240
  ).length;
  const hasWhiteBg = !isTransparentCutout && whiteCorners === 4;

  let nonWhiteCount = 0;
  let nonWhiteDarkCount = 0;
  if (hasWhiteBg) {
    for (let i = 0; i < d.length; i += 4) {
      if (d[i] < 230 || d[i + 1] < 230 || d[i + 2] < 230) {
        nonWhiteCount++;
        if (Math.max(d[i], d[i + 1], d[i + 2]) < 55) nonWhiteDarkCount++;
      }
    }
  }

  const isDarkLogo = isTransparentCutout
    ? darkOpaqueCount / Math.max(1, opaqueCount) > 0.65
    : hasWhiteBg &&
      nonWhiteCount > 10 &&
      nonWhiteDarkCount / nonWhiteCount > 0.65;

  return { isTransparentCutout, isDarkLogo, hasWhiteBg };
}

/**
 * Decodes any PNG, JPG, WebP, or SVG File into a crisp bounded HTMLCanvasElement
 * plus object transparency/background analysis.
 */
export async function decodeFileToCanvas(
  file: File,
  maxDim = MAX_UPLOAD_DIMENSION
): Promise<DecodedObjectResult> {
  const { url, preferredW, preferredH } = await prepareImageObjectUrl(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Failed to decode image'));
      el.src = url;
    });

    let w = img.naturalWidth || preferredW || img.width || 1000;
    let h = img.naturalHeight || preferredH || img.height || 1000;
    if (w > maxDim || h > maxDim) {
      const scale = maxDim / Math.max(w, h);
      w = Math.round(w * scale);
      h = Math.round(h * scale);
    }

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);

    const analysis = analyzeCanvasObject(canvas);
    return { canvas, width: w, height: h, analysis };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Generates a lightweight 72x72 thumbnail data URL for the Bulk Queue so 36+ items render with zero lag.
 */
export async function createLightweightThumbnail(file: File): Promise<string | null> {
  try {
    const decoded = await decodeFileToCanvas(file, 96);
    const thumb = document.createElement('canvas');
    thumb.width = 72;
    thumb.height = 72;
    const ctx = thumb.getContext('2d')!;
    const scale = Math.min(64 / decoded.width, 64 / decoded.height);
    const dw = decoded.width * scale;
    const dh = decoded.height * scale;
    ctx.drawImage(decoded.canvas, (72 - dw) / 2, (72 - dh) / 2, dw, dh);
    // Release source canvas memory immediately
    decoded.canvas.width = 0;
    decoded.canvas.height = 0;
    return thumb.toDataURL('image/png');
  } catch {
    return null;
  }
}
