import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, X } from 'lucide-react';
import { BulkBatchModal } from './components/BulkBatchModal';
import { CanvasStage } from './components/CanvasStage';
import { LeftSidebar, LeftSidebarTab } from './components/LeftSidebar';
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
import { compositeStudioLayers, drawTopTextLayers } from './lib/layerCompositor';
import { decodeFileToCanvas } from './lib/objectLoader';
import { BUILT_IN_PRESETS, DEFAULT_SETTINGS } from './lib/presets';
import { STARTER_ARTWORKS } from './lib/starterArtworks';
import {
  BitmapSettings,
  BulkQueueItem,
  CanvasTool,
  ColorPalette,
  StudioLayer,
  StylePreset,
  TextOverlaySettings,
} from './types/bitmap';

const CUSTOM_PRESETS_KEY = 'bitgrid_custom_presets_v3';
const MAX_HISTORY = 50;

interface HistorySnapshot {
  layers: StudioLayer[];
  settings: BitmapSettings;
  dimensions: { width: number; height: number };
}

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

function cloneSnapshot(snap: HistorySnapshot): HistorySnapshot {
  return {
    layers: snap.layers.map((l) => ({
      ...l,
      text: l.text ? { ...l.text } : undefined,
    })),
    settings: {
      ...snap.settings,
      objectFill: {
        ...snap.settings.objectFill,
        stops: snap.settings.objectFill.stops.map((s) => ({ ...s })),
      },
      customMatrix: {
        ...snap.settings.customMatrix,
        values: [...snap.settings.customMatrix.values],
      },
      customSvgCell: { ...snap.settings.customSvgCell },
      maxColorOverrides: [...(snap.settings.maxColorOverrides ?? [])],
      textOverlay: { ...snap.settings.textOverlay },
    },
    dimensions: { ...snap.dimensions },
  };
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

function createInitialLayers(): StudioLayer[] {
  const art = STARTER_ARTWORKS[0];
  return [
    {
      id: 'layer-text-init',
      name: 'Poster Headline',
      kind: 'text',
      visible: true,
      locked: false,
      opacity: 100,
      blendMode: 'source-over',
      x: 0,
      y: 0,
      scale: 100,
      rotation: 0,
      text: { ...DEFAULT_SETTINGS.textOverlay, content: art.defaultText },
    },
    {
      id: 'layer-starter-init',
      name: art.name,
      kind: 'starter',
      visible: true,
      locked: false,
      opacity: 100,
      blendMode: 'source-over',
      x: 0,
      y: 0,
      scale: 100,
      rotation: 0,
      starterId: art.id,
      width: art.width,
      height: art.height,
    },
  ];
}

const KEYBOARD_SHORTCUTS: Array<{ keys: string; action: string }> = [
  { keys: 'Cmd / Ctrl + Z', action: 'Undo last change' },
  { keys: 'Cmd / Ctrl + Shift + Z', action: 'Redo change' },
  { keys: 'Cmd / Ctrl + D', action: 'Duplicate selected layer' },
  { keys: 'Backspace / Delete', action: 'Delete selected layer' },
  { keys: 'Cmd / Ctrl + ] / [', action: 'Move layer up / down' },
  { keys: 'Cmd / Ctrl + V', action: 'Paste image or Figma SVG' },
  { keys: 'Cmd / Ctrl + Shift + C', action: 'Copy Vector SVG to clipboard' },
  { keys: 'Cmd / Ctrl + E', action: 'Export PNG artwork' },
  { keys: 'Space + Drag / H / V', action: 'Pan canvas / Hand / Pointer' },
  { keys: 'Cmd / Ctrl + + / - / 0 / 1', action: 'Zoom in / out / Fit / 100%' },
  { keys: 'C', action: 'Toggle Before/After compare' },
  { keys: 'Shift + ?', action: 'Open Shortcuts & Guide' },
];

export default function App() {
  const [layers, setLayers] = useState<StudioLayer[]>(() => createInitialLayers());
  const [selectedLayerId, setSelectedLayerId] = useState<string | null>(
    'layer-starter-init'
  );
  const [settings, setSettings] = useState<BitmapSettings>(DEFAULT_SETTINGS);
  const [dimensions, setDimensions] = useState({
    width: STARTER_ARTWORKS[0].width,
    height: STARTER_ARTWORKS[0].height,
  });

  const [leftTab, setLeftTab] = useState<LeftSidebarTab>('layers');
  const [focusedInspectorSection, setFocusedInspectorSection] = useState<
    'effect' | 'color' | 'text'
  >('effect');
  const [activeTool, setActiveTool] = useState<CanvasTool>('select');
  const [compareMode, setCompareMode] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [bulkModalOpen, setBulkModalOpen] = useState(false);
  const [bulkItems, setBulkItems] = useState<BulkQueueItem[]>([]);

  const [activePresetId, setActivePresetId] = useState<string | null>(
    'bitgrid-spectrum'
  );
  const [customPresets, setCustomPresets] = useState<StylePreset[]>(() =>
    loadCustomPresets()
  );
  const [customPalettes, setCustomPalettes] = useState<ColorPalette[]>(() =>
    loadCustomPalettes()
  );

  const [gridInfo, setGridInfo] = useState({
    cols: Math.ceil(STARTER_ARTWORKS[0].width / DEFAULT_SETTINGS.pixelSize),
    rows: Math.ceil(STARTER_ARTWORKS[0].height / DEFAULT_SETTINGS.pixelSize),
  });
  const [activeColors, setActiveColors] = useState<string[]>([]);
  const [renderVersion, setRenderVersion] = useState(0);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [headerCopied, setHeaderCopied] = useState(false);

  const [historyStatus, setHistoryStatus] = useState({
    canUndo: false,
    canRedo: false,
  });

  // Refs for canvas caches and live state snapshots
  const imageCacheRef = useRef<Map<string, HTMLCanvasElement>>(new Map());
  const starterCacheRef = useRef<Map<string, HTMLCanvasElement>>(new Map());
  const compositedCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const outputCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const originalCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const lastRenderRef = useRef<RenderResult | null>(null);
  const headerUploadRef = useRef<HTMLInputElement | null>(null);

  const stateRef = useRef<HistorySnapshot>({ layers, settings, dimensions });
  stateRef.current = { layers, settings, dimensions };

  const historyRef = useRef<{
    past: HistorySnapshot[];
    future: HistorySnapshot[];
    lastBurstAt: number;
  }>({
    past: [],
    future: [],
    lastBurstAt: 0,
  });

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

  const syncHistoryStatus = useCallback(() => {
    setHistoryStatus({
      canUndo: historyRef.current.past.length > 0,
      canRedo: historyRef.current.future.length > 0,
    });
  }, []);

  /**
   * Captures the current studio state before an edit.
   * For rapid slider drags (debounced=true), groups edits within 380ms into one clean undo step.
   */
  const recordHistory = useCallback(
    (debounced = false) => {
      const now = Date.now();
      if (debounced && now - historyRef.current.lastBurstAt < 380) {
        historyRef.current.lastBurstAt = now;
        return;
      }
      historyRef.current.lastBurstAt = debounced ? now : 0;
      historyRef.current.past.push(cloneSnapshot(stateRef.current));
      if (historyRef.current.past.length > MAX_HISTORY) {
        historyRef.current.past.shift();
      }
      historyRef.current.future = [];
      syncHistoryStatus();
    },
    [syncHistoryStatus]
  );

  const handleUndo = useCallback(() => {
    const prev = historyRef.current.past.pop();
    if (!prev) return;
    historyRef.current.future.push(cloneSnapshot(stateRef.current));
    historyRef.current.lastBurstAt = 0;
    setLayers(prev.layers);
    setSettings(prev.settings);
    setDimensions(prev.dimensions);
    setSelectedLayerId((curr) =>
      prev.layers.some((l) => l.id === curr)
        ? curr
        : prev.layers[0]?.id ?? null
    );
    setRenderVersion((v) => v + 1);
    syncHistoryStatus();
    showToast('Undo');
  }, [showToast, syncHistoryStatus]);

  const handleRedo = useCallback(() => {
    const next = historyRef.current.future.pop();
    if (!next) return;
    historyRef.current.past.push(cloneSnapshot(stateRef.current));
    historyRef.current.lastBurstAt = 0;
    setLayers(next.layers);
    setSettings(next.settings);
    setDimensions(next.dimensions);
    setSelectedLayerId((curr) =>
      next.layers.some((l) => l.id === curr)
        ? curr
        : next.layers[0]?.id ?? null
    );
    setRenderVersion((v) => v + 1);
    syncHistoryStatus();
    showToast('Redo');
  }, [showToast, syncHistoryStatus]);

  // Active text layer bound to Typography section
  const activeTextLayerObj = useMemo(() => {
    const selected = layers.find((l) => l.id === selectedLayerId);
    if (selected && selected.kind === 'text' && selected.text) return selected;
    return layers.find((l) => l.kind === 'text' && l.text) ?? null;
  }, [layers, selectedLayerId]);

  const activeTextSettings: TextOverlaySettings = useMemo(() => {
    if (activeTextLayerObj?.text) {
      return {
        ...activeTextLayerObj.text,
        enabled: activeTextLayerObj.visible && activeTextLayerObj.text.enabled,
      };
    }
    return { ...DEFAULT_SETTINGS.textOverlay, enabled: false };
  }, [activeTextLayerObj]);

  const sourceLabel = useMemo(() => {
    const primary =
      layers.find((l) => l.id === selectedLayerId && l.kind !== 'text') ??
      layers.find((l) => l.kind !== 'text' && l.visible) ??
      layers[0];
    return primary?.name ?? 'Untitled Artboard';
  }, [layers, selectedLayerId]);

  // Real-time multi-layer composite + Bitgrid render pipeline
  useEffect(() => {
    const out = outputCanvasRef.current;
    if (!out) return;

    const rafId = window.requestAnimationFrame(() => {
      if (!compositedCanvasRef.current) {
        compositedCanvasRef.current = document.createElement('canvas');
      }
      const comp = compositedCanvasRef.current;

      // 1. Composite all artwork + dithered text layers into the input buffer
      compositeStudioLayers(
        layers,
        imageCacheRef.current,
        starterCacheRef.current,
        dimensions.width,
        dimensions.height,
        comp,
        { skipNonDitheredText: true }
      );

      // 2. Render full un-dithered stack into Original Canvas for Before/After Compare
      if (originalCanvasRef.current) {
        compositeStudioLayers(
          layers,
          imageCacheRef.current,
          starterCacheRef.current,
          dimensions.width,
          dimensions.height,
          originalCanvasRef.current
        );
      }

      // 3. Apply Bitgrid FX engine (gradient fill, feather blur, dithering, angle bridges)
      const result = renderBitmapEffect(comp, out, settings, allPalettes, true);

      // 4. Composite crisp / rough-ink text layers cleanly above the bitmap output
      drawTopTextLayers(layers, dimensions.width, dimensions.height, out);

      lastRenderRef.current = result;
      setGridInfo({ cols: result.cols, rows: result.rows });
      setActiveColors(result.activeColors);
    });

    return () => window.cancelAnimationFrame(rafId);
  }, [layers, settings, dimensions, allPalettes, renderVersion]);

  // --- Layer CRUD operations ---
  const handleSelectLayer = useCallback(
    (id: string) => {
      setSelectedLayerId(id);
      const target = layers.find((l) => l.id === id);
      if (target?.kind === 'text') {
        setFocusedInspectorSection('text');
      } else {
        setFocusedInspectorSection('effect');
      }
    },
    [layers]
  );

  const handleUpdateLayer = useCallback(
    (id: string, patch: Partial<StudioLayer>) => {
      const isDiscrete =
        'visible' in patch ||
        'locked' in patch ||
        'blendMode' in patch ||
        'name' in patch;
      recordHistory(!isDiscrete);
      setLayers((prev) =>
        prev.map((l) => {
          if (l.id !== id) return l;
          const updated: StudioLayer = { ...l, ...patch };
          if (updated.kind === 'text' && updated.text && 'visible' in patch) {
            updated.text = { ...updated.text, enabled: Boolean(patch.visible) };
          }
          return updated;
        })
      );
    },
    [recordHistory]
  );

  const handleMoveLayer = useCallback(
    (id: string, direction: 'up' | 'down') => {
      recordHistory(false);
      setLayers((prev) => {
        const idx = prev.findIndex((l) => l.id === id);
        if (idx === -1) return prev;
        const nextIdx = direction === 'up' ? idx - 1 : idx + 1;
        if (nextIdx < 0 || nextIdx >= prev.length) return prev;
        const copy = [...prev];
        const [item] = copy.splice(idx, 1);
        copy.splice(nextIdx, 0, item);
        return copy;
      });
    },
    [recordHistory]
  );

  const handleReorderLayer = useCallback(
    (fromId: string, toId: string) => {
      if (fromId === toId) return;
      recordHistory(false);
      setLayers((prev) => {
        const fromIdx = prev.findIndex((l) => l.id === fromId);
        const toIdx = prev.findIndex((l) => l.id === toId);
        if (fromIdx === -1 || toIdx === -1) return prev;
        const copy = [...prev];
        const [moved] = copy.splice(fromIdx, 1);
        copy.splice(toIdx, 0, moved);
        return copy;
      });
    },
    [recordHistory]
  );

  const handleDuplicateLayer = useCallback(
    (id: string) => {
      const src = stateRef.current.layers.find((l) => l.id === id);
      if (!src) return;
      recordHistory(false);
      const clone: StudioLayer = {
        ...src,
        id: `layer-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: `${src.name} Copy`,
        locked: false,
        x: Math.min(45, src.x + 4),
        y: Math.min(45, src.y + 4),
        text: src.text ? { ...src.text } : undefined,
      };
      setLayers((prev) => {
        const idx = prev.findIndex((l) => l.id === id);
        const copy = [...prev];
        copy.splice(Math.max(0, idx), 0, clone);
        return copy;
      });
      setSelectedLayerId(clone.id);
      showToast(`Duplicated "${src.name}"`);
    },
    [recordHistory, showToast]
  );

  const handleDeleteLayer = useCallback(
    (id: string) => {
      const current = stateRef.current.layers;
      const target = current.find((l) => l.id === id);
      if (!target || target.locked || current.length <= 1) return;
      recordHistory(false);
      const next = current.filter((l) => l.id !== id);
      setLayers(next);
      setSelectedLayerId((curr) =>
        curr === id ? next[0]?.id ?? null : curr
      );
      showToast(`Deleted "${target.name}"`);
    },
    [recordHistory, showToast]
  );

  const handleAddTextLayer = useCallback(() => {
    recordHistory(false);
    const id = `layer-text-${Date.now()}`;
    const newLayer: StudioLayer = {
      id,
      name: `Text ${stateRef.current.layers.filter((l) => l.kind === 'text').length + 1}`,
      kind: 'text',
      visible: true,
      locked: false,
      opacity: 100,
      blendMode: 'source-over',
      x: 0,
      y: 0,
      scale: 100,
      rotation: 0,
      text: {
        ...DEFAULT_SETTINGS.textOverlay,
        enabled: true,
        content: 'BITGRID STUDIO',
        placement: 'center',
      },
    };
    setLayers((prev) => [newLayer, ...prev]);
    setSelectedLayerId(id);
    setFocusedInspectorSection('text');
    showToast('Added Text layer');
  }, [recordHistory, showToast]);

  const handleAddStarterLayer = useCallback(
    (starterId: string, replaceAll: boolean) => {
      const art =
        STARTER_ARTWORKS.find((a) => a.id === starterId) ?? STARTER_ARTWORKS[0];
      recordHistory(false);
      const id = `layer-starter-${Date.now()}`;
      const newLayer: StudioLayer = {
        id,
        name: art.name,
        kind: 'starter',
        visible: true,
        locked: false,
        opacity: 100,
        blendMode: 'source-over',
        x: 0,
        y: 0,
        scale: 100,
        rotation: 0,
        starterId: art.id,
        width: art.width,
        height: art.height,
      };

      if (replaceAll) {
        const textLayer: StudioLayer = {
          id: `layer-text-${Date.now() + 1}`,
          name: 'Poster Headline',
          kind: 'text',
          visible: true,
          locked: false,
          opacity: 100,
          blendMode: 'source-over',
          x: 0,
          y: 0,
          scale: 100,
          rotation: 0,
          text: {
            ...DEFAULT_SETTINGS.textOverlay,
            enabled: true,
            content: art.defaultText,
          },
        };
        setLayers([textLayer, newLayer]);
        setDimensions({ width: art.width, height: art.height });
        setSettings((prev) => ({
          ...prev,
          driveMode: 'luminance',
          preBlur: 0,
          objectScale: 100,
          knockoutBg: 'none',
        }));
        showToast(`Loaded template "${art.name}" (Cmd/Ctrl+Z to undo)`);
      } else {
        setLayers((prev) => [newLayer, ...prev]);
        showToast(`Added "${art.name}" as new layer`);
      }

      setSelectedLayerId(id);
      setLeftTab('layers');
    },
    [recordHistory, showToast]
  );

  // --- Single Object Layer Import & Multi-File Bulk Queue ---
  const addSingleObjectLayer = useCallback(
    async (file: File, replaceStarterIfFirst = true) => {
      try {
        const decoded = await decodeFileToCanvas(file);
        const imageId = `img-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        imageCacheRef.current.set(imageId, decoded.canvas);

        recordHistory(false);

        const existingLayers = stateRef.current.layers;
        const hasUploadedImage = existingLayers.some((l) => l.kind === 'image');
        const shouldReplaceInitial = replaceStarterIfFirst && !hasUploadedImage;

        const newLayer: StudioLayer = {
          id: `layer-img-${Date.now()}`,
          name: file.name || 'Imported Object',
          kind: 'image',
          visible: true,
          locked: false,
          opacity: 100,
          blendMode: 'source-over',
          x: 0,
          y: 0,
          scale: 100,
          rotation: 0,
          imageId,
          width: decoded.width,
          height: decoded.height,
        };

        if (shouldReplaceInitial) {
          setLayers([newLayer]);
          setDimensions({ width: decoded.width, height: decoded.height });
          setSettings((prev) => ({
            ...prev,
            effectEnabled: true,
            driveMode:
              decoded.analysis.isTransparentCutout || decoded.analysis.isDarkLogo
                ? 'alpha'
                : 'luminance',
            preBlur:
              decoded.analysis.isTransparentCutout || decoded.analysis.hasWhiteBg
                ? 14
                : 0,
            objectScale:
              decoded.analysis.isTransparentCutout || decoded.analysis.hasWhiteBg
                ? 82
                : 100,
            knockoutBg: decoded.analysis.hasWhiteBg ? 'white' : 'none',
            foregroundColor:
              decoded.analysis.isDarkLogo && prev.foregroundColor === '#000000'
                ? '#FF5C35'
                : prev.foregroundColor,
          }));
        } else {
          setLayers((prev) => [newLayer, ...prev]);
        }

        setSelectedLayerId(newLayer.id);
        setLeftTab('layers');
        setRenderVersion((v) => v + 1);

        if (decoded.analysis.isTransparentCutout) {
          showToast(
            `Added "${newLayer.name}" — try Object Gradient or Connected Bridges`
          );
        } else if (decoded.analysis.hasWhiteBg) {
          showToast(
            `Added "${newLayer.name}" — White BG knocked out automatically`
          );
        } else {
          showToast(`Added layer "${newLayer.name}"`);
        }
      } catch {
        showToast('Could not decode file — use SVG, PNG, JPG, or WebP');
      }
    },
    [recordHistory, showToast]
  );

  const handleAddBulkFiles = useCallback(
    (files: File[]) => {
      const nextItems: BulkQueueItem[] = files.map((file, idx) => ({
        id: `bulk-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
        file,
        name: file.name,
        thumbUrl: null,
        status: 'queued',
      }));
      setBulkItems((prev) => [...prev, ...nextItems]);
    },
    []
  );

  const handleUploadFiles = useCallback(
    (files: File[]) => {
      if (files.length === 0) return;
      if (files.length === 1) {
        addSingleObjectLayer(files[0], true);
      } else {
        handleAddBulkFiles(files);
        setBulkModalOpen(true);
        showToast(`Queued ${files.length} objects in Bulk Processor`);
      }
    },
    [addSingleObjectLayer, handleAddBulkFiles, showToast]
  );

  const handleUpdateBulkItem = useCallback(
    (id: string, patch: Partial<BulkQueueItem>) => {
      setBulkItems((prev) =>
        prev.map((it) => (it.id === id ? { ...it, ...patch } : it))
      );
    },
    []
  );

  // Global Cmd/Ctrl+V paste support for images & raw Figma SVG markup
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

      const files: File[] = [];
      const items = e.clipboardData?.items;
      if (items) {
        for (let i = 0; i < items.length; i++) {
          if (items[i].type.startsWith('image/')) {
            const file = items[i].getAsFile();
            if (file) files.push(file);
          }
        }
      }
      if (files.length > 0) {
        e.preventDefault();
        handleUploadFiles(files);
        return;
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
        addSingleObjectLayer(svgFile, true);
      }
    };

    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [handleUploadFiles, addSingleObjectLayer]);

  // --- Settings, Typography, Presets, Palettes ---
  const handleSettingsChange = useCallback(
    (patch: Partial<BitmapSettings>) => {
      recordHistory(true);
      setActivePresetId(null);
      setSettings((prev) => ({ ...prev, ...patch }));
    },
    [recordHistory]
  );

  const handleTextChange = useCallback(
    (patch: Partial<TextOverlaySettings>) => {
      recordHistory(true);
      setLayers((prev) => {
        const selected = prev.find(
          (l) => l.id === selectedLayerId && l.kind === 'text'
        );
        const target = selected ?? prev.find((l) => l.kind === 'text');

        if (!target) {
          const newId = `layer-text-${Date.now()}`;
          const newTextLayer: StudioLayer = {
            id: newId,
            name: 'Poster Headline',
            kind: 'text',
            visible: patch.enabled ?? true,
            locked: false,
            opacity: 100,
            blendMode: 'source-over',
            x: 0,
            y: 0,
            scale: 100,
            rotation: 0,
            text: { ...DEFAULT_SETTINGS.textOverlay, ...patch },
          };
          setSelectedLayerId(newId);
          return [newTextLayer, ...prev];
        }

        return prev.map((l) => {
          if (l.id !== target.id) return l;
          const nextText = {
            ...(l.text ?? DEFAULT_SETTINGS.textOverlay),
            ...patch,
          };
          return {
            ...l,
            visible:
              'enabled' in patch ? Boolean(patch.enabled) : l.visible,
            text: nextText,
          };
        });
      });
    },
    [recordHistory, selectedLayerId]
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

  const handleSelectPreset = useCallback(
    (preset: StylePreset) => {
      recordHistory(false);
      setActivePresetId(preset.id);
      setSettings((prev) => ({
        ...prev,
        ...preset.settings,
        objectFill: preset.settings.objectFill
          ? {
              ...preset.settings.objectFill,
              stops: preset.settings.objectFill.stops.map((s) => ({ ...s })),
            }
          : prev.objectFill,
        effectEnabled: true,
      }));
      showToast(`Applied preset "${preset.name}"`);
    },
    [recordHistory, showToast]
  );

  const handleSaveCustomPreset = useCallback(
    (name: string) => {
      const swatches =
        settings.objectFill.mode !== 'original' &&
        settings.objectFill.mode !== 'solid'
          ? settings.objectFill.stops.slice(0, 3).map((s) => s.color).concat([settings.backgroundColor])
          : settings.colorMode === 'duotone'
            ? [settings.foregroundColor, settings.backgroundColor]
            : ['#F24E1E', '#A259FF', '#1ABCFE', settings.backgroundColor];

      const newPreset: StylePreset = {
        id: `custom-${Date.now()}`,
        name,
        description: 'Saved studio preset',
        swatches,
        isCustom: true,
        settings: {
          driveMode: settings.driveMode,
          preBlur: settings.preBlur,
          objectScale: settings.objectScale,
          knockoutBg: settings.knockoutBg,
          knockoutTolerance: settings.knockoutTolerance,
          objectFill: {
            ...settings.objectFill,
            stops: settings.objectFill.stops.map((s) => ({ ...s })),
          },
          algorithm: settings.algorithm,
          customMatrix: {
            ...settings.customMatrix,
            values: [...settings.customMatrix.values],
          },
          pixelSize: settings.pixelSize,
          cellShape: settings.cellShape,
          customSvgCell: { ...settings.customSvgCell },
          cellRoundness: settings.cellRoundness,
          cellGap: settings.cellGap,
          cellRotation: settings.cellRotation,
          sizeModulation: settings.sizeModulation,
          connectionMode: settings.connectionMode,
          connectionStyle: settings.connectionStyle,
          connectionAngle: settings.connectionAngle,
          connectionAngleSpread: settings.connectionAngleSpread,
          connectionRadius: settings.connectionRadius,
          connectionMaxLinks: settings.connectionMaxLinks,
          connectionStrength: settings.connectionStrength,
          colorMode: settings.colorMode,
          activePaletteId: settings.activePaletteId,
          maxColorsEnabled: settings.maxColorsEnabled,
          maxColors: settings.maxColors,
          maxColorOverrides: [...settings.maxColorOverrides],
          foregroundColor: settings.foregroundColor,
          backgroundColor: settings.backgroundColor,
          transparentBg: settings.transparentBg,
          contrast: settings.contrast,
          brightness: settings.brightness,
          threshold: settings.threshold,
          saturation: settings.saturation,
          hueShift: settings.hueShift,
          temperature: settings.temperature,
          invert: settings.invert,
        },
      };

      setCustomPresets((prev) => {
        const next = [newPreset, ...prev];
        try {
          localStorage.setItem(CUSTOM_PRESETS_KEY, JSON.stringify(next));
        } catch {
          // Ignore quota errors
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
      recordHistory(false);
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
    [recordHistory, showToast]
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
    recordHistory(false);
    setSettings(DEFAULT_SETTINGS);
    setActivePresetId('bitgrid-spectrum');
    showToast('Reset effect parameters (Cmd/Ctrl+Z to undo)');
  }, [recordHistory, showToast]);

  // --- Export Actions ---
  const handleCopySvg = useCallback(async (): Promise<boolean> => {
    const result = lastRenderRef.current;
    if (!result) return false;
    const svgText = buildVectorSvg(result, settings, layers);
    const ok = await copyTextToClipboard(svgText);
    if (ok) {
      showToast('Vector SVG copied — press Cmd/Ctrl+V inside Figma');
    } else {
      showToast('Clipboard blocked — use Download SVG instead');
    }
    return ok;
  }, [settings, layers, showToast]);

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
    const svgText = buildVectorSvg(result, settings, layers);
    const blob = new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.download = `bitgrid-${settings.algorithm}-${Date.now()}.svg`;
    link.href = url;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast('Downloaded vector SVG');
  }, [settings, layers, showToast]);

  const handleExportPng = useCallback(() => {
    const canvas = outputCanvasRef.current;
    if (!canvas) return;
    const link = document.createElement('a');
    link.download = `bitgrid-${settings.algorithm}-${Date.now()}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
    showToast('Downloaded crisp PNG');
  }, [settings.algorithm, showToast]);

  // --- Pro Design Software Keyboard Shortcuts ---
  useEffect(() => {
    const isTypingTarget = (target: EventTarget | null) => {
      if (!(target instanceof HTMLElement)) return false;
      const tag = target.tagName;
      return (
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        target.isContentEditable
      );
    };

    const handleGlobalKeys = (e: KeyboardEvent) => {
      if (isTypingTarget(e.target)) return;
      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();

      if (mod && key === 'z' && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
        return;
      }
      if ((mod && key === 'z' && e.shiftKey) || (mod && key === 'y')) {
        e.preventDefault();
        handleRedo();
        return;
      }
      if (mod && key === 'd') {
        e.preventDefault();
        if (selectedLayerId) handleDuplicateLayer(selectedLayerId);
        return;
      }
      if (mod && e.key === ']') {
        e.preventDefault();
        if (selectedLayerId) handleMoveLayer(selectedLayerId, 'up');
        return;
      }
      if (mod && e.key === '[') {
        e.preventDefault();
        if (selectedLayerId) handleMoveLayer(selectedLayerId, 'down');
        return;
      }
      if (mod && e.shiftKey && key === 'c') {
        e.preventDefault();
        handleCopySvg();
        return;
      }
      if (mod && key === 'e') {
        e.preventDefault();
        handleExportPng();
        return;
      }
      if (
        !mod &&
        (e.key === 'Backspace' || e.key === 'Delete') &&
        !bulkModalOpen &&
        !guideOpen
      ) {
        if (selectedLayerId) {
          e.preventDefault();
          handleDeleteLayer(selectedLayerId);
        }
        return;
      }
      if (e.key === '?' && e.shiftKey) {
        e.preventDefault();
        setGuideOpen((v) => !v);
        return;
      }
      if (e.key === 'Escape') {
        if (guideOpen) setGuideOpen(false);
        else if (bulkModalOpen) setBulkModalOpen(false);
      }
    };

    window.addEventListener('keydown', handleGlobalKeys);
    return () => window.removeEventListener('keydown', handleGlobalKeys);
  }, [
    handleUndo,
    handleRedo,
    handleDuplicateLayer,
    handleMoveLayer,
    handleDeleteLayer,
    handleCopySvg,
    handleExportPng,
    selectedLayerId,
    bulkModalOpen,
    guideOpen,
  ]);

  return (
    <div className="min-h-screen lg:h-screen flex flex-col bg-[#09090B] text-[#F4F4F6] lg:overflow-hidden">
      <input
        ref={headerUploadRef}
        type="file"
        multiple
        accept="image/*,.svg"
        onChange={(e) => {
          const files = e.target.files ? Array.from(e.target.files) : [];
          if (files.length > 0) {
            handleUploadFiles(files);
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
            <rect
              x="13"
              y="0"
              width="5"
              height="5"
              fill="#FF5C35"
              opacity="0.45"
            />
            <rect x="0" y="6.5" width="5" height="5" fill="#A259FF" />
            <rect x="6.5" y="6.5" width="5" height="5" fill="#1ABCFE" />
            <rect x="13" y="6.5" width="5" height="5" fill="#F4F4F6" />
            <rect x="0" y="13" width="5" height="5" fill="#0ACF83" />
            <rect
              x="13"
              y="13"
              width="5"
              height="5"
              fill="#A259FF"
              opacity="0.6"
            />
          </svg>
          <span className="text-[15px] font-bold tracking-tight text-white">
            Bitgrid
          </span>
        </div>

        {/* Zone 2: Clean Single-Line Studio Links */}
        <nav
          aria-label="Workspace navigation"
          className="hidden md:flex items-center gap-6 text-xs font-medium text-zinc-400"
        >
          <button
            type="button"
            onClick={() => headerUploadRef.current?.click()}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Import
          </button>
          <button
            type="button"
            onClick={() => setBulkModalOpen(true)}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Bulk Batch{bulkItems.length > 0 ? ` (${bulkItems.length})` : ''}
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
            onClick={() => setGuideOpen(true)}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Shortcuts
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
          layers={layers}
          selectedLayerId={selectedLayerId}
          onSelectLayer={handleSelectLayer}
          onUpdateLayer={handleUpdateLayer}
          onMoveLayer={handleMoveLayer}
          onReorderLayer={handleReorderLayer}
          onDuplicateLayer={handleDuplicateLayer}
          onDeleteLayer={handleDeleteLayer}
          onAddTextLayer={handleAddTextLayer}
          onAddStarterLayer={handleAddStarterLayer}
          onUploadFiles={handleUploadFiles}
          onOpenBulkModal={() => setBulkModalOpen(true)}
          bulkCount={bulkItems.length}
          settings={settings}
          onToggleEffect={() => {
            recordHistory(false);
            setSettings((prev) => ({
              ...prev,
              effectEnabled: !prev.effectEnabled,
            }));
          }}
          onFocusEffect={() => setFocusedInspectorSection('effect')}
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
          onFilesDrop={handleUploadFiles}
          canUndo={historyStatus.canUndo}
          canRedo={historyStatus.canRedo}
          onUndo={handleUndo}
          onRedo={handleRedo}
          sourceLabel={sourceLabel}
        />

        <RightInspector
          settings={settings}
          onChange={handleSettingsChange}
          activeTextLayer={activeTextSettings}
          activeTextLayerName={activeTextLayerObj?.name}
          onTextChange={handleTextChange}
          onLoadGoogleFont={handleLoadGoogleFont}
          palettes={allPalettes}
          activeColors={activeColors}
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

      {/* Zero-Lag Bulk Object Batch Processor Modal */}
      <BulkBatchModal
        open={bulkModalOpen}
        onClose={() => setBulkModalOpen(false)}
        items={bulkItems}
        onAddFiles={handleAddBulkFiles}
        onRemoveItem={(id) =>
          setBulkItems((prev) => prev.filter((it) => it.id !== id))
        }
        onClearAll={() => setBulkItems([])}
        onUpdateItem={handleUpdateBulkItem}
        onPreviewItemOnCanvas={(file) => addSingleObjectLayer(file, true)}
        settings={settings}
        palettes={allPalettes}
        onNotify={showToast}
      />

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

      {/* Shortcuts & Workflow Guide Modal */}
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
            className="w-full max-w-2xl max-h-[85vh] flex flex-col rounded-lg bg-[#111114] border border-white/15 shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-3.5 flex items-center justify-between border-b border-white/[0.08] shrink-0">
              <h2
                id="guide-modal-title"
                className="text-sm font-semibold text-white"
              >
                Bitgrid Shortcuts &amp; Pro Workflow
              </h2>
              <button
                type="button"
                onClick={() => setGuideOpen(false)}
                aria-label="Close shortcuts guide"
                className="p-1 text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto studio-scroll p-5 space-y-5 text-xs text-zinc-300 leading-relaxed">
              {/* Keyboard Shortcuts Grid */}
              <div className="space-y-2.5">
                <h3 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                  Design Keyboard Shortcuts
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {KEYBOARD_SHORTCUTS.map((sc) => (
                    <div
                      key={sc.keys}
                      className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded bg-[#16161B] border border-white/[0.06]"
                    >
                      <span className="text-zinc-300">{sc.action}</span>
                      <kbd className="font-mono text-[10px] text-zinc-200 bg-[#0D0D10] px-1.5 py-0.5 rounded border border-white/10 shrink-0">
                        {sc.keys}
                      </kbd>
                    </div>
                  ))}
                </div>
              </div>

              {/* Pro Workflow Tips */}
              <div className="space-y-3 pt-3 border-t border-white/[0.08]">
                <h3 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                  How Bitgrid Transforms Objects
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[11px] text-zinc-400">
                  <div className="space-y-1">
                    <div className="font-semibold text-white">
                      1. Flat Logos → Gradients &amp; Feather
                    </div>
                    <p>
                      Drop an SVG/PNG or paste from Figma. Use{' '}
                      <span className="text-zinc-200">Object Fill &amp; Gradient</span>{' '}
                      (Linear, Radial, Conic, Mesh) +{' '}
                      <span className="text-zinc-200">Pre-Blur</span> to give flat
                      shapes smooth tonal transitions for Bitgrid.
                    </p>
                  </div>
                  <div className="space-y-1">
                    <div className="font-semibold text-white">
                      2. Angle-Connected Bridges
                    </div>
                    <p>
                      In <span className="text-zinc-200">Cell Shape &amp; Connected Grid</span>,
                      turn on <span className="text-zinc-200">By Angle (45°)</span> or{' '}
                      <span className="text-zinc-200">Organic</span> with{' '}
                      <span className="text-zinc-200">Corner Roundness</span> to fuse
                      cells into liquid vector ribbons.
                    </p>
                  </div>
                  <div className="space-y-1">
                    <div className="font-semibold text-white">
                      3. Multi-Layer Stack &amp; Sample Templates
                    </div>
                    <p>
                      Stack multiple objects and text with blend modes, opacity,
                      and transforms. Sample Templates in{' '}
                      <span className="text-zinc-200">Assets</span> offer{' '}
                      <span className="text-zinc-200">+ Layer</span> (non-destructive)
                      or <span className="text-zinc-200">New</span> (undoable via Ctrl+Z).
                    </p>
                  </div>
                  <div className="space-y-1">
                    <div className="font-semibold text-white">
                      4. Zero-Lag Bulk Batch (36+ Objects)
                    </div>
                    <p>
                      Drop multiple files onto the canvas or open{' '}
                      <span className="text-zinc-200">Bulk Batch</span> to process
                      dozens of objects sequentially into a single ZIP of SVGs or
                      PNGs without freezing your computer.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="px-5 py-3 border-t border-white/[0.08] bg-[#0D0D10] flex justify-end shrink-0">
              <button
                type="button"
                onClick={() => setGuideOpen(false)}
                className="px-4 py-1.5 text-xs font-semibold bg-[#FF5C35] hover:bg-[#ff6d4a] text-white rounded transition-colors cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
