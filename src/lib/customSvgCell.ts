import { CustomSvgCellConfig } from '../types/bitmap';

export interface ParsedSvgCell {
  viewBox: { x: number; y: number; width: number; height: number };
  paths: Path2D[];
  innerSvg: string;
  valid: boolean;
  error?: string;
}

export const CUSTOM_SVG_TEMPLATES: CustomSvgCellConfig[] = [
  {
    name: '4-Point Spark',
    svgMarkup: `<svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path d="M12 1L14.8 9.2L23 12L14.8 14.8L12 23L9.2 14.8L1 12L9.2 9.2Z"/></svg>`,
  },
  {
    name: 'Hollow Ring',
    svgMarkup: `<svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path fill-rule="evenodd" d="M12 2a10 10 0 1 0 0 20a10 10 0 1 0 0-20zm0 4.5a5.5 5.5 0 1 1 0 11a5.5 5.5 0 1 1 0-11z"/></svg>`,
  },
  {
    name: 'Diagonal Pill',
    svgMarkup: `<svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path d="M16.5 3.5a4 4 0 0 1 4 4l-13 13a4 4 0 0 1-5.65-5.65l13-13a4 4 0 0 1 1.65-.35z"/></svg>`,
  },
  {
    name: 'Pixel Heart',
    svgMarkup: `<svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>`,
  },
  {
    name: 'Corner Bracket',
    svgMarkup: `<svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path d="M2 2h12v5H7v15H2V2zm20 20H10v-5h7V2h5v20z"/></svg>`,
  },
  {
    name: 'Chevron Tile',
    svgMarkup: `<svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path d="M4 3h6l9 9-9 9H4l9-9L4 3z"/></svg>`,
  },
];

function numAttr(el: Element, name: string, fallback = 0): number {
  const val = el.getAttribute(name);
  if (!val) return fallback;
  const parsed = parseFloat(val);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function pointsToPathD(pointsStr: string, close: boolean): string {
  const nums = pointsStr
    .trim()
    .split(/[\s,]+/)
    .map(Number)
    .filter((n) => Number.isFinite(n));
  if (nums.length < 4) return '';
  const segs: string[] = [];
  for (let i = 0; i < nums.length - 1; i += 2) {
    segs.push(`${i === 0 ? 'M' : 'L'}${nums[i]} ${nums[i + 1]}`);
  }
  if (close) segs.push('Z');
  return segs.join(' ');
}

function elementToPathD(el: Element): string | null {
  const tag = el.tagName.toLowerCase();
  if (tag === 'path') {
    return el.getAttribute('d');
  }
  if (tag === 'rect') {
    const x = numAttr(el, 'x', 0);
    const y = numAttr(el, 'y', 0);
    const w = numAttr(el, 'width', 0);
    const h = numAttr(el, 'height', 0);
    if (w <= 0 || h <= 0) return null;
    const rx = Math.min(w / 2, numAttr(el, 'rx', numAttr(el, 'ry', 0)));
    if (rx <= 0) {
      return `M${x} ${y}h${w}v${h}h-${w}Z`;
    }
    return `M${x + rx} ${y}h${w - 2 * rx}a${rx} ${rx} 0 0 1 ${rx} ${rx}v${h - 2 * rx}a${rx} ${rx} 0 0 1 -${rx} ${rx}h-${w - 2 * rx}a${rx} ${rx} 0 0 1 -${rx} -${rx}v-${h - 2 * rx}a${rx} ${rx} 0 0 1 ${rx} -${rx}Z`;
  }
  if (tag === 'circle') {
    const cx = numAttr(el, 'cx', 0);
    const cy = numAttr(el, 'cy', 0);
    const r = numAttr(el, 'r', 0);
    if (r <= 0) return null;
    return `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 -${r * 2} 0Z`;
  }
  if (tag === 'ellipse') {
    const cx = numAttr(el, 'cx', 0);
    const cy = numAttr(el, 'cy', 0);
    const rx = numAttr(el, 'rx', 0);
    const ry = numAttr(el, 'ry', 0);
    if (rx <= 0 || ry <= 0) return null;
    return `M${cx - rx} ${cy}a${rx} ${ry} 0 1 0 ${rx * 2} 0a${rx} ${ry} 0 1 0 -${rx * 2} 0Z`;
  }
  if (tag === 'polygon') {
    return pointsToPathD(el.getAttribute('points') ?? '', true);
  }
  if (tag === 'polyline') {
    return pointsToPathD(el.getAttribute('points') ?? '', false);
  }
  return null;
}

const parseCache = new Map<string, ParsedSvgCell>();

/**
 * Safely parses any uploaded SVG file or raw path/SVG string into reusable Path2D shapes
 * and sanitized inner SVG markup for high-speed Canvas rendering + Figma SVG export.
 */
export function parseCustomSvgCell(rawInput: string): ParsedSvgCell {
  const trimmed = rawInput.trim();
  if (parseCache.has(trimmed)) {
    return parseCache.get(trimmed)!;
  }

  if (!trimmed) {
    return {
      viewBox: { x: 0, y: 0, width: 24, height: 24 },
      paths: [],
      innerSvg: '',
      valid: false,
      error: 'Paste SVG markup or upload an .svg file',
    };
  }

  // Allow users to paste just a raw path `d` string (e.g. "M12 2 L22 20 H2 Z")
  const normalizedMarkup = trimmed.startsWith('<')
    ? trimmed
    : `<svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path d="${trimmed.replace(/"/g, '')}"/></svg>`;

  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(normalizedMarkup, 'image/svg+xml');
    const parseErr = doc.querySelector('parsererror');
    const svgEl = doc.querySelector('svg');

    if (parseErr || !svgEl) {
      return {
        viewBox: { x: 0, y: 0, width: 24, height: 24 },
        paths: [],
        innerSvg: '',
        valid: false,
        error: 'Invalid SVG syntax — check tags or path data',
      };
    }

    let vx = 0;
    let vy = 0;
    let vw = 24;
    let vh = 24;

    const vb = svgEl.getAttribute('viewBox');
    if (vb) {
      const nums = vb
        .trim()
        .split(/[\s,]+/)
        .map(Number)
        .filter((n) => Number.isFinite(n));
      if (nums.length === 4 && nums[2] > 0 && nums[3] > 0) {
        [vx, vy, vw, vh] = nums;
      }
    } else {
      const wAttr = numAttr(svgEl, 'width', 24);
      const hAttr = numAttr(svgEl, 'height', 24);
      if (wAttr > 0 && hAttr > 0) {
        vw = wAttr;
        vh = hAttr;
      }
    }

    const shapes = svgEl.querySelectorAll(
      'path, rect, circle, ellipse, polygon, polyline'
    );
    const paths: Path2D[] = [];
    const safePathsSvg: string[] = [];

    shapes.forEach((el) => {
      // Skip hidden or empty fill="none" stroke-only invisible wrappers unless they have no other shapes
      const d = elementToPathD(el);
      if (!d) return;
      try {
        paths.push(new Path2D(d));
        const fillRule = el.getAttribute('fill-rule');
        const ruleAttr =
          fillRule === 'evenodd' ? ' fill-rule="evenodd"' : '';
        safePathsSvg.push(`<path d="${d.replace(/"/g, "'")}"${ruleAttr}/>`);
      } catch {
        // Skip invalid individual path segments
      }
    });

    if (paths.length === 0) {
      return {
        viewBox: { x: vx, y: vy, width: vw, height: vh },
        paths: [],
        innerSvg: '',
        valid: false,
        error: 'No vector shapes (<path>, <circle>, <rect>, <polygon>) found in SVG',
      };
    }

    const result: ParsedSvgCell = {
      viewBox: { x: vx, y: vy, width: vw, height: vh },
      paths,
      innerSvg: safePathsSvg.join(''),
      valid: true,
    };

    if (parseCache.size > 40) {
      parseCache.clear();
    }
    parseCache.set(trimmed, result);
    return result;
  } catch {
    return {
      viewBox: { x: 0, y: 0, width: 24, height: 24 },
      paths: [],
      innerSvg: '',
      valid: false,
      error: 'Unable to parse SVG file',
    };
  }
}
