import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy } from 'lucide-react';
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

export default function App() {
  const [settings, setSettings] = useState<BitmapSettings>(DEFAULT_SETTINGS);
  const [leftTab, setLeftTab] = useState<LeftSidebarTab>('layers');
  const [selectedLayer, setSelectedLayer] = useState<SelectedLayer>('effect');
  const [focusedInspectorSection, setFocusedInspectorSection] = useState<
    'effect' | 'color' | 'text'
  >('effect');
  const [activeTool, setActiveTool] = useState<CanvasTool>('select');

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
    const t = window.setTimeout(() => setToastMessage(null), 2400);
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
    if (updateText) {
      setSettings((prev) => ({
        ...prev,
        textOverlay: {
          ...prev.textOverlay,
          content: art.defaultText,
        },
      }));
    }
    setRenderVersion((v) => v + 1);
  }, []);

  useEffect(() => {
    loadStarter(STARTER_ARTWORKS[0].id, false);
  }, [loadStarter]);

  const loadImageFile = useCallback(
    (file: File) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        let w = img.naturalWidth || img.width;
        let h = img.naturalHeight || img.height;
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

        setActiveStarterId(null);
        setSourceLabel(file.name || 'Pasted Image');
        setDimensions({ width: w, height: h });
        setSettings((prev) => ({
          ...prev,
          textOverlay: { ...prev.textOverlay, enabled: false },
        }));
        setRenderVersion((v) => v + 1);
        showToast('Image loaded with instant bitmap effect');
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        showToast('Could not read image file');
      };
      img.src = url;
    },
    [showToast]
  );

  // Global Ctrl+V / Cmd+V image paste support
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
      if (!items) return;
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
    </div>
  );
}
