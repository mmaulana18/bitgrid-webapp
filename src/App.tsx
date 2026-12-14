import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, X } from 'lucide-react';
import { CanvasStage } from './components/CanvasStage';
import {
  LeftSidebar,
  LeftSidebarTab,
  SelectedLayer,
} from './components/LeftSidebar';
import { RightInspector } from './components/RightInspector';
import {
  buildVectorSvg,
  renderBitmapEffect,
  RenderResult,
} from './lib/bitmapEngine';
import {
  BUILT_IN_PALETTES,
  loadCustomPalettes,
  saveCustomPalettes,
} from './lib/colorLibrary';
import { loadGoogleFont } from './lib/googleFonts';
import { BUILT_IN_PRESETS, DEFAULT_SETTINGS } from './lib/presets';
import { drawStarterArtwork, STARTER_ARTWORKS } from './lib/starterArtworks';
import {
  BitmapSettings,
  CanvasTool,
  ColorPalette,
  StylePreset,
} from './types/bitmap';

const CUSTOM_PRESETS_KEY = 'bitgrid_custom_presets_v2';
const MAX_UPLOAD_DIMENSION = 1440;

function loadCustomPresets(): StylePreset[] {
  try {
    const raw = localStorage.getItem(CUSTOM_PRESETS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to execCommand fallback for sandboxed iframes
    }
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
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

/**
 * Inspects an uploaded canvas to detect transparent cutouts, dark/black logos,
 * or flat objects on solid white backgrounds so Bitgrid auto-configures a great result.
 */
function analyzeUploadedObject(canvas: HTMLCanvasElement): {
  isTransparentCutout: boolean;
  isDarkLogo: boolean;
  hasWhiteBg: boolean;
} {
  const sample = document.createElement('canvas');
  const sw = 64;
  const sh = 64;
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

  // Check the 4 corners for a solid white background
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

  // Check if non-white opaque pixels are predominantly dark (e.g. black icon/logo)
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

export default function App() {
  const [settings, setSettings] = useState<BitmapSettings>(DEFAULT_SETTINGS);
  const [leftTab, setLeftTab] = useState<LeftSidebarTab>('layers');
  const [selectedLayer, setSelectedLayer] = useState<SelectedLayer>('effect');
  const [focusedInspectorSection, setFocusedInspectorSection] = useState<
    'effect' | 'color' | 'text'
  >('effect');
  const [activeTool, setActiveTool] = useState<CanvasTool>('select');
  const [guideOpen, setGuideOpen] = useState(false);

  const [activePresetId, setActivePresetId] = useState<string | null>(
    'bitgrid-spectrum'
  );
  const [customPresets, setCustomPresets] = useState<StylePreset[]>(() =>
    loadCustomPresets()
  );
  const [customPalettes, setCustomPalettes] = useState<ColorPalette[]>(() =>
    loadCustomPalettes()
  );

  const [activeStarterId, setActiveStarterId] = useState<string | null>(
    STARTER_ARTWORKS[0].id
  );
  const [sourceLabel, setSourceLabel] = useState<string>(
    STARTER_ARTWORKS[0].name
  );
  const [compareMode, setCompareMode] = useState(false);
  const [dimensions, setDimensions] = useState({
    width: STARTER_ARTWORKS[0].width,
    height: STARTER_ARTWORKS[0].height,
  });
  const [gridInfo, setGridInfo] = useState({
    cols: Math.ceil(STARTER_ARTWORKS[0].width / DEFAULT_SETTINGS.pixelSize),
    rows: Math.ceil(STARTER_ARTWORKS[0].height / DEFAULT_SETTINGS.pixelSize),
  });
  const [renderVersion, setRenderVersion] = useState(0);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [headerCopied, setHeaderCopied] = useState(false);

  const sourceCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const outputCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const originalCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const lastRenderRef = useRef<RenderResult | null>(null);
  const headerUploadRef = useRef<HTMLInputElement | null>(null);

  const allPresets = useMemo(
    () => [...BUILT_IN_PRESETS, ...customPresets],
    [customPresets]
  );

  const allPalettes = useMemo(
    () => [...BUILT_IN_PALETTES, ...customPalettes],
    [customPalettes]
  );

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const t = window.setTimeout(() => setToastMessage(null), 2800);
    return () => window.clearTimeout(t);
  }, [toastMessage]);

  const loadStarter = useCallback((artworkId: string, updateText = false) => {
    if (!sourceCanvasRef.current) {
      sourceCanvasRef.current = document.createElement('canvas');
    }
    const art =
      STARTER_ARTWORKS.find((a) => a.id === artworkId) ?? STARTER_ARTWORKS[0];
    drawStarterArtwork(sourceCanvasRef.current, art.id);
    setActiveStarterId(art.id);
    setSourceLabel(art.name);
    setDimensions({ width: art.width, height: art.height });
    setSettings((prev) => ({
      ...prev,
      driveMode: 'luminance',
      preBlur: 0,
      objectScale: 100,
      knockoutBg: 'none',
      textOverlay: updateText
        ? { ...prev.textOverlay, content: art.defaultText }
        : prev.textOverlay,
    }));
    setRenderVersion((v) => v + 1);
  }, []);

  useEffect(() => {
    loadStarter(STARTER_ARTWORKS[0].id, false);
  }, [loadStarter]);

  const loadImageFile = useCallback(
    async (file: File) => {
      const { url, preferredW, preferredH } = await prepareImageObjectUrl(file);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        let w = img.naturalWidth || preferredW || img.width || 1000;
        let h = img.naturalHeight || preferredH || img.height || 1000;
        if (w > MAX_UPLOAD_DIMENSION || h > MAX_UPLOAD_DIMENSION) {
          const scale = MAX_UPLOAD_DIMENSION / Math.max(w, h);
          w = Math.round(w * scale);
          h = Math.round(h * scale);
        }
        if (!sourceCanvasRef.current) {
          sourceCanvasRef.current = document.createElement('canvas');
        }
        sourceCanvasRef.current.width = w;
        sourceCanvasRef.current.height = h;
        const ctx = sourceCanvasRef.current.getContext('2d')!;
        ctx.clearRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);

        const analysis = analyzeUploadedObject(sourceCanvasRef.current);

        setActiveStarterId(null);
        setSourceLabel(file.name || 'Pasted Object');
        setDimensions({ width: w, height: h });

        setSettings((prev) => ({
          ...prev,
          effectEnabled: true,
          driveMode:
            analysis.isTransparentCutout || analysis.isDarkLogo
              ? 'alpha'
              : 'luminance',
          preBlur:
            analysis.isTransparentCutout || analysis.hasWhiteBg ? 14 : 0,
          objectScale:
            analysis.isTransparentCutout || analysis.hasWhiteBg ? 78 : 100,
          knockoutBg: analysis.hasWhiteBg ? 'white' : 'none',
          foregroundColor:
            analysis.isDarkLogo && prev.foregroundColor === '#000000'
              ? '#FF5C35'
              : prev.foregroundColor,
          textOverlay: { ...prev.textOverlay, enabled: false },
        }));

        setRenderVersion((v) => v + 1);
        if (analysis.isTransparentCutout) {
          showToast(
            'Object detected — auto-applied Shape Alpha & 14px Pre-Blur feather'
          );
        } else if (analysis.hasWhiteBg) {
          showToast(
            'White background knocked out — adjust Pre-Blur in Object & Pre-Effect'
          );
        } else {
          showToast('Image loaded — adjust Pre-Blur or Threshold in Design panel');
        }
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        showToast('Could not read file — try PNG, JPG, WebP, or standard SVG');
      };
      img.src = url;
    },
    [showToast]
  );

  // Global Ctrl+V / Cmd+V support for BOTH raster images AND raw SVG markup (e.g. Figma "Copy as SVG")
  useEffect(() => {
    const handlePaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }
      const items = e.clipboardData?.items;
      if (items) {
        for (let i = 0; i < items.length; i++) {
          if (items[i].type.startsWith('image/')) {
            const file = items[i].getAsFile();
            if (file) {
              e.preventDefault();
              loadImageFile(file);
              return;
            }
          }
        }
      }

      const plainText = e.clipboardData?.getData('text/plain')?.trim() ?? '';
      if (plainText.includes('<svg') && plainText.includes('</svg>')) {
        e.preventDefault();
        const svgStart = plainText.indexOf('<svg');
        const svgEnd = plainText.lastIndexOf('</svg>') + 6;
        const cleanSvg = plainText.slice(svgStart, svgEnd);
        const svgFile = new File([cleanSvg], 'figma-object.svg', {
          type: 'image/svg+xml',
        });
        loadImageFile(svgFile);
      }
    };
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [loadImageFile]);

  // Real-time bitmap render pipeline
  useEffect(() => {
    const src = sourceCanvasRef.current;
    const out = outputCanvasRef.current;
    if (!src || !out || src.width === 0 || src.height === 0) return;

    const rafId = window.requestAnimationFrame(() => {
      if (originalCanvasRef.current) {
        originalCanvasRef.current.width = src.width;
        originalCanvasRef.current.height = src.height;
        const octx = originalCanvasRef.current.getContext('2d');
        if (octx) {
          octx.clearRect(0, 0, src.width, src.height);
          octx.drawImage(src, 0, 0);
        }
      }

      const result = renderBitmapEffect(src, out, settings, allPalettes);
      lastRenderRef.current = result;
      setGridInfo({ cols: result.cols, rows: result.rows });
    });

    return () => window.cancelAnimationFrame(rafId);
  }, [settings, allPalettes, renderVersion]);

  const handleSettingsChange = useCallback((patch: Partial<BitmapSettings>) => {
    setActivePresetId(null);
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleTextChange = useCallback(
    (patch: Partial<BitmapSettings['textOverlay']>) => {
      setSettings((prev) => ({
        ...prev,
        textOverlay: { ...prev.textOverlay, ...patch },
      }));
    },
    []
  );

  const handleLoadGoogleFont = useCallback(
    async (family: string, weight = 600) => {
      const ok = await loadGoogleFont(family, weight);
      setRenderVersion((v) => v + 1);
      if (ok) {
        showToast(`Loaded Google Font: ${family}`);
      }
    },
    [showToast]
  );

  const handleSelectLayer = useCallback((layer: SelectedLayer) => {
    setSelectedLayer(layer);
    if (layer === 'text') {
      setFocusedInspectorSection('text');
    } else if (layer === 'effect' || layer === 'frame') {
      setFocusedInspectorSection('effect');
    } else if (layer === 'source') {
      setLeftTab('assets');
    }
  }, []);

  const handleSelectPreset = useCallback((preset: StylePreset) => {
    setActivePresetId(preset.id);
    setSettings((prev) => ({
      ...prev,
      ...preset.settings,
      effectEnabled: true,
      textOverlay: prev.textOverlay,
    }));
  }, []);

  const handleSaveCustomPreset = useCallback(
    (name: string) => {
      const swatches =
        settings.colorMode === 'duotone'
          ? [settings.foregroundColor, settings.backgroundColor]
          : ['#F24E1E', '#A259FF', '#1ABCFE', settings.backgroundColor];
      const newPreset: StylePreset = {
        id: `custom-${Date.now()}`,
        name,
        description: 'Saved preset',
        swatches,
        isCustom: true,
        settings: {
          algorithm: settings.algorithm,
          customMatrix: settings.customMatrix,
          pixelSize: settings.pixelSize,
          cellShape: settings.cellShape,
          customSvgCell: settings.customSvgCell,
          cellGap: settings.cellGap,
          cellRotation: settings.cellRotation,
          sizeModulation: settings.sizeModulation,
          colorMode: settings.colorMode,
          activePaletteId: settings.activePaletteId,
          foregroundColor: settings.foregroundColor,
          backgroundColor: settings.backgroundColor,
          transparentBg: settings.transparentBg,
          contrast: settings.contrast,
          brightness: settings.brightness,
          threshold: settings.threshold,
          saturation: settings.saturation,
          invert: settings.invert,
        },
      };
      setCustomPresets((prev) => {
        const next = [newPreset, ...prev];
        try {
          localStorage.setItem(CUSTOM_PRESETS_KEY, JSON.stringify(next));
        } catch {
          // Ignore storage quota errors
        }
        return next;
      });
      setActivePresetId(newPreset.id);
      showToast(`Saved preset "${name}"`);
    },
    [settings, showToast]
  );

  const handleDeleteCustomPreset = useCallback((id: string) => {
    setCustomPresets((prev) => {
      const next = prev.filter((p) => p.id !== id);
      try {
        localStorage.setItem(CUSTOM_PRESETS_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
    setActivePresetId((curr) => (curr === id ? null : curr));
  }, []);

  const handleSelectPalette = useCallback(
    (palette: ColorPalette) => {
      setActivePresetId(null);
      setSettings((prev) => ({
        ...prev,
        colorMode: 'palette',
        activePaletteId: palette.id,
        backgroundColor: palette.background ?? prev.backgroundColor,
        foregroundColor: palette.colors[0] ?? prev.foregroundColor,
      }));
      showToast(`Applied palette: ${palette.name}`);
    },
    [showToast]
  );

  const handleSavePalette = useCallback(
    (palette: ColorPalette) => {
      setCustomPalettes((prev) => {
        const next = [palette, ...prev];
        saveCustomPalettes(next);
        return next;
      });
      showToast(`Saved palette "${palette.name}"`);
    },
    [showToast]
  );

  const handleUpdateCustomPalette = useCallback(
    (palette: ColorPalette) => {
      setCustomPalettes((prev) => {
        const next = prev.map((p) => (p.id === palette.id ? palette : p));
        saveCustomPalettes(next);
        return next;
      });
      showToast(`Updated palette "${palette.name}"`);
    },
    [showToast]
  );

  const handleDeletePalette = useCallback((id: string) => {
    setCustomPalettes((prev) => {
      const next = prev.filter((p) => p.id !== id);
      saveCustomPalettes(next);
      return next;
    });
    setSettings((prev) =>
      prev.activePaletteId === id
        ? { ...prev, activePaletteId: BUILT_IN_PALETTES[0].id }
        : prev
    );
  }, []);

  const handleResetSettings = useCallback(() => {
    setSettings((prev) => ({
      ...DEFAULT_SETTINGS,
      textOverlay: {
        ...DEFAULT_SETTINGS.textOverlay,
        enabled: activeStarterId !== null,
        content: prev.textOverlay.content,
      },
    }));
    setActivePresetId('bitgrid-spectrum');
    showToast('Reset parameters to defaults');
  }, [activeStarterId, showToast]);

  const handleCopySvg = useCallback(async (): Promise<boolean> => {
    const result = lastRenderRef.current;
    if (!result) return false;
    const svgText = buildVectorSvg(result, settings);
    const ok = await copyTextToClipboard(svgText);
    if (ok) {
      showToast('Vector SVG copied — press Cmd/Ctrl+V inside Figma');
    } else {
      showToast('Clipboard blocked — use Download SVG instead');
    }
    return ok;
  }, [settings, showToast]);

  const handleHeaderCopySvg = async () => {
    const ok = await handleCopySvg();
    if (ok) {
      setHeaderCopied(true);
      window.setTimeout(() => setHeaderCopied(false), 1800);
    }
  };

  const handleExportSvg = useCallback(() => {
    const result = lastRenderRef.current;
    if (!result) return;
    const svgText = buildVectorSvg(result, settings);
    const blob = new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.download = `bitgrid-${settings.algorithm}-${Date.now()}.svg`;
    link.href = url;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast('Downloaded vector SVG');
  }, [settings, showToast]);

  const handleExportPng = useCallback(() => {
    const canvas = outputCanvasRef.current;
    if (!canvas) return;
    const link = document.createElement('a');
    link.download = `bitgrid-${settings.algorithm}-${Date.now()}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
    showToast('Downloaded crisp PNG');
  }, [settings.algorithm, showToast]);

  return (
    <div className="min-h-screen lg:h-screen flex flex-col bg-[#09090B] text-[#F4F4F6] lg:overflow-hidden">
      <input
        ref={headerUploadRef}
        type="file"
        accept="image/*"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) {
            loadImageFile(file);
            e.target.value = '';
          }
        }}
        className="hidden"
      />

      {/* Strict 3-Zone Figma-Style Top Bar */}
      <header className="h-12 shrink-0 flex items-center justify-between gap-8 px-5 border-b border-white/[0.08] bg-[#0D0D10]">
        {/* Zone 1: Brand Wordmark (Locked Brand Identity) */}
        <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
          <svg
            width="18"
            height="18"
            viewBox="0 0 18 18"
            fill="none"
            aria-hidden="true"
            className="shrink-0"
          >
            <rect x="0" y="0" width="5" height="5" fill="#FF5C35" />
            <rect x="6.5" y="0" width="5" height="5" fill="#F4F4F6" />
            <rect x="13" y="0" width="5" height="5" fill="#FF5C35" opacity="0.45" />
            <rect x="0" y="6.5" width="5" height="5" fill="#A259FF" />
            <rect x="6.5" y="6.5" width="5" height="5" fill="#1ABCFE" />
            <rect x="13" y="6.5" width="5" height="5" fill="#F4F4F6" />
            <rect x="0" y="13" width="5" height="5" fill="#0ACF83" />
            <rect x="13" y="13" width="5" height="5" fill="#A259FF" opacity="0.6" />
          </svg>
          <span className="text-[15px] font-bold tracking-tight text-white">
            Bitgrid
          </span>
        </div>

        {/* Zone 2: Clean Single-Line Editor Links */}
        <nav
          aria-label="Workspace navigation"
          className="hidden md:flex items-center gap-6 text-xs font-medium text-zinc-400"
        >
          <button
            type="button"
            onClick={() => headerUploadRef.current?.click()}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Import Image
          </button>
          <button
            type="button"
            onClick={() => {
              setLeftTab('layers');
              setFocusedInspectorSection('effect');
            }}
            className={`transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              leftTab === 'layers' && focusedInspectorSection === 'effect'
                ? 'text-white underline underline-offset-8 decoration-[#FF5C35] decoration-2'
                : 'hover:text-white'
            }`}
          >
            Layers
          </button>
          <button
            type="button"
            onClick={() => {
              setLeftTab('assets');
              setFocusedInspectorSection('color');
            }}
            className={`transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              leftTab === 'assets'
                ? 'text-white underline underline-offset-8 decoration-[#FF5C35] decoration-2'
                : 'hover:text-white'
            }`}
          >
            Color Library
          </button>
          <button
            type="button"
            onClick={() => {
              setSelectedLayer('text');
              setFocusedInspectorSection('text');
            }}
            className={`transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              focusedInspectorSection === 'text'
                ? 'text-white underline underline-offset-8 decoration-[#FF5C35] decoration-2'
                : 'hover:text-white'
            }`}
          >
            Typography
          </button>
          <button
            type="button"
            onClick={() => setGuideOpen(true)}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            How It Works
          </button>
        </nav>

        {/* Zone 3: Single Primary Action (Copy SVG for Figma) */}
        <div className="shrink-0">
          <button
            type="button"
            onClick={handleHeaderCopySvg}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#FF5C35] hover:bg-[#ff6d4a] rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {headerCopied ? (
              <>
                <Check className="w-3.5 h-3.5" />
                <span>SVG Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span>Copy SVG</span>
              </>
            )}
          </button>
        </div>
      </header>

      {/* 3-Column Figma Workstation */}
      <main className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden">
        <LeftSidebar
          activeTab={leftTab}
          onTabChange={setLeftTab}
          selectedLayer={selectedLayer}
          onSelectLayer={handleSelectLayer}
          settings={settings}
          onToggleEffect={() =>
            setSettings((prev) => ({
              ...prev,
              effectEnabled: !prev.effectEnabled,
            }))
          }
          onToggleText={() =>
            setSettings((prev) => ({
              ...prev,
              textOverlay: {
                ...prev.textOverlay,
                enabled: !prev.textOverlay.enabled,
              },
            }))
          }
          sourceLabel={sourceLabel}
          dimensions={dimensions}
          activeStarterId={activeStarterId}
          onSelectStarter={(id) => loadStarter(id, true)}
          onUploadFile={loadImageFile}
          presets={allPresets}
          activePresetId={activePresetId}
          onSelectPreset={handleSelectPreset}
          onSaveCustomPreset={handleSaveCustomPreset}
          onDeleteCustomPreset={handleDeleteCustomPreset}
          palettes={allPalettes}
          onSelectPalette={handleSelectPalette}
          onSavePalette={handleSavePalette}
          onDeletePalette={handleDeletePalette}
          onUpdateCustomPalette={handleUpdateCustomPalette}
        />

        <CanvasStage
          outputCanvasRef={outputCanvasRef}
          originalCanvasRef={originalCanvasRef}
          dimensions={dimensions}
          gridInfo={gridInfo}
          transparentBg={settings.transparentBg}
          compareMode={compareMode}
          activeTool={activeTool}
          onToolChange={setActiveTool}
          onToggleCompare={() => setCompareMode((v) => !v)}
          onResetSettings={handleResetSettings}
          onFileDrop={loadImageFile}
          sourceLabel={sourceLabel}
        />

        <RightInspector
          settings={settings}
          onChange={handleSettingsChange}
          onTextChange={handleTextChange}
          onLoadGoogleFont={handleLoadGoogleFont}
          palettes={allPalettes}
          onSelectPalette={handleSelectPalette}
          onSavePalette={handleSavePalette}
          onDeletePalette={handleDeletePalette}
          onUpdateCustomPalette={handleUpdateCustomPalette}
          onCopySvg={handleCopySvg}
          onExportSvg={handleExportSvg}
          onExportPng={handleExportPng}
          focusedSection={focusedInspectorSection}
        />
      </main>

      {/* Transient Feedback Toast */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-14 left-1/2 -translate-x-1/2 z-50 px-3.5 py-2 text-xs font-medium text-white bg-[#1A1A22] border border-white/15 rounded shadow-xl whitespace-nowrap"
        >
          {toastMessage}
        </div>
      )}

      {/* Workflow Guide Modal (User-Triggered Only) */}
      {guideOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="guide-modal-title"
          onClick={() => setGuideOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-lg bg-[#111114] border border-white/15 shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-3.5 flex items-center justify-between border-b border-white/[0.08]">
              <h2
                id="guide-modal-title"
                className="text-sm font-semibold text-white"
              >
                How Bitgrid Processes Objects into Bitmap Effects
              </h2>
              <button
                type="button"
                onClick={() => setGuideOpen(false)}
                aria-label="Close guide"
                className="p-1 text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs text-zinc-300 leading-relaxed">
              <div className="space-y-1">
                <h3 className="font-semibold text-white">
                  1. Bring Any Object or Figma Shape
                </h3>
                <p className="text-zinc-400">
                  Drag &amp; drop a PNG, SVG, or JPG, or copy directly from Figma
                  using <span className="text-zinc-200 font-medium">Copy as SVG</span>{' '}
                  (or <span className="text-zinc-200 font-medium">Copy as PNG</span>)
                  and press <span className="font-mono text-zinc-200">Cmd/Ctrl+V</span>{' '}
                  anywhere on the canvas.
                </p>
              </div>

              <div className="space-y-1">
                <h3 className="font-semibold text-white">
                  2. Soften Hard Edges with Pre-Blur (The Secret Step)
                </h3>
                <p className="text-zinc-400">
                  Ordered dithering (Bayer 8×8) turns midtones into pixel
                  checkerboards. Flat solid logos have no midtones until you add{' '}
                  <span className="text-zinc-200 font-medium">Pre-Blur (Feather)</span>{' '}
                  in <span className="text-zinc-200 font-medium">Object &amp; Pre-Effect</span>.
                  For dark or black logos, use{' '}
                  <span className="text-zinc-200 font-medium">Shape Alpha</span>;
                  for logos on white paper, enable{' '}
                  <span className="text-zinc-200 font-medium">Knockout White BG</span>.
                </p>
              </div>

              <div className="space-y-1">
                <h3 className="font-semibold text-white">
                  3. Customize Grid &amp; Paste Vector Back into Figma
                </h3>
                <p className="text-zinc-400">
                  Dial <span className="text-zinc-200 font-medium">Pixel Size</span>,{' '}
                  <span className="text-zinc-200 font-medium">Custom Matrix</span>, or
                  upload your own <span className="text-zinc-200 font-medium">Custom SVG</span>{' '}
                  pixel cell. Click <span className="text-[#FF5C35] font-medium">Copy SVG</span>{' '}
                  and press <span className="font-mono text-zinc-200">Cmd/Ctrl+V</span>{' '}
                  inside Figma for native editable vectors.
                </p>
              </div>
            </div>

            <div className="px-5 py-3 border-t border-white/[0.08] bg-[#0D0D10] flex justify-end">
              <button
                type="button"
                onClick={() => setGuideOpen(false)}
                className="px-4 py-1.5 text-xs font-semibold bg-[#FF5C35] hover:bg-[#ff6d4a] text-white rounded transition-colors cursor-pointer"
              >
                Got It
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
