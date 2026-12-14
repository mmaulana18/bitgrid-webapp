import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Columns2,
  Hand,
  Maximize2,
  Minus,
  MousePointer2,
  Plus,
  Redo2,
  RotateCcw,
  Undo2,
  Upload,
} from 'lucide-react';
import { CanvasTool } from '../types/bitmap';

interface CanvasStageProps {
  outputCanvasRef: React.RefObject<HTMLCanvasElement | null>;
  originalCanvasRef: React.RefObject<HTMLCanvasElement | null>;
  dimensions: { width: number; height: number };
  gridInfo: { cols: number; rows: number };
  transparentBg: boolean;
  compareMode: boolean;
  activeTool: CanvasTool;
  onToolChange: (tool: CanvasTool) => void;
  onToggleCompare: () => void;
  onResetSettings: () => void;
  onFilesDrop: (files: File[]) => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  sourceLabel: string;
}

const MIN_ZOOM = 0.15;
const MAX_ZOOM = 6;

export const CanvasStage: React.FC<CanvasStageProps> = ({
  outputCanvasRef,
  originalCanvasRef,
  dimensions,
  gridInfo,
  transparentBg,
  compareMode,
  activeTool,
  onToolChange,
  onToggleCompare,
  onResetSettings,
  onFilesDrop,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  sourceLabel,
}) => {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const frameRef = useRef<HTMLDivElement | null>(null);

  const [zoom, setZoom] = useState<number>(0.65);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [zoomDraft, setZoomDraft] = useState<string>('65');
  const [editingZoom, setEditingZoom] = useState(false);

  const [spacePressed, setSpacePressed] = useState(false);
  const [isPanning, setIsPanning] = useState(false);
  const panOriginRef = useRef<{
    x: number;
    y: number;
    panX: number;
    panY: number;
  } | null>(null);

  const [splitPos, setSplitPos] = useState<number>(50);
  const [isDraggingSplit, setIsDraggingSplit] = useState(false);
  const [isFileDragging, setIsFileDragging] = useState(false);

  const zoomRef = useRef(zoom);
  const panRef = useRef(pan);
  zoomRef.current = zoom;
  panRef.current = pan;

  useEffect(() => {
    if (!editingZoom) {
      setZoomDraft(String(Math.round(zoom * 100)));
    }
  }, [zoom, editingZoom]);

  const fitToViewport = useCallback(() => {
    const vp = viewportRef.current;
    if (!vp) return;
    const rect = vp.getBoundingClientRect();
    const padX = 96;
    const padY = 112;
    const availW = Math.max(160, rect.width - padX);
    const availH = Math.max(160, rect.height - padY);
    const nextZoom = Math.max(
      MIN_ZOOM,
      Math.min(1.5, Math.min(availW / dimensions.width, availH / dimensions.height))
    );
    setZoom(nextZoom);
    setPan({ x: 0, y: 0 });
  }, [dimensions.width, dimensions.height]);

  useEffect(() => {
    const raf = window.requestAnimationFrame(() => fitToViewport());
    return () => window.cancelAnimationFrame(raf);
  }, [fitToViewport]);

  const zoomAtPoint = useCallback(
    (nextZoomRaw: number, clientX?: number, clientY?: number) => {
      const vp = viewportRef.current;
      const clamped = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, nextZoomRaw));
      if (!vp || clientX === undefined || clientY === undefined) {
        setZoom(clamped);
        return;
      }
      const rect = vp.getBoundingClientRect();
      const cx = clientX - rect.left - rect.width / 2;
      const cy = clientY - rect.top - rect.height / 2;
      const prevZ = zoomRef.current;
      const ratio = clamped / prevZ;
      setPan({
        x: cx - (cx - panRef.current.x) * ratio,
        y: cy - (cy - panRef.current.y) * ratio,
      });
      setZoom(clamped);
    },
    []
  );

  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (e.ctrlKey || e.metaKey) {
        const sensitivity = Math.abs(e.deltaY) < 40 ? 0.012 : 0.0025;
        const factor = Math.exp(-e.deltaY * sensitivity);
        zoomAtPoint(zoomRef.current * factor, e.clientX, e.clientY);
      } else {
        setPan((prev) => ({
          x: prev.x - e.deltaX,
          y: prev.y - e.deltaY,
        }));
      }
    };

    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, [zoomAtPoint]);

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

    const handleKeyDown = (e: KeyboardEvent) => {
      if (isTypingTarget(e.target)) return;

      if (e.code === 'Space' && !e.repeat) {
        e.preventDefault();
        setSpacePressed(true);
        return;
      }

      const mod = e.ctrlKey || e.metaKey;
      if ((mod && (e.key === '=' || e.key === '+')) || (!mod && e.key === '+')) {
        e.preventDefault();
        setZoom((z) => Math.min(MAX_ZOOM, z * 1.25));
      } else if ((mod && e.key === '-') || (!mod && e.key === '-')) {
        e.preventDefault();
        setZoom((z) => Math.max(MIN_ZOOM, z / 1.25));
      } else if ((mod && e.key === '0') || (e.shiftKey && e.key === '!')) {
        e.preventDefault();
        fitToViewport();
      } else if ((mod && e.key === '1') || (e.shiftKey && e.key === ')')) {
        e.preventDefault();
        setZoom(1);
        setPan({ x: 0, y: 0 });
      } else if (!mod && !e.shiftKey && e.key.toLowerCase() === 'h') {
        onToolChange('hand');
      } else if (!mod && !e.shiftKey && e.key.toLowerCase() === 'v') {
        onToolChange('select');
      } else if (!mod && !e.shiftKey && e.key.toLowerCase() === 'c') {
        onToggleCompare();
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        setSpacePressed(false);
        setIsPanning(false);
        panOriginRef.current = null;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [fitToViewport, onToolChange, onToggleCompare]);

  const effectivePanMode = activeTool === 'hand' || spacePressed;

  const handleViewportPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button === 1 || effectivePanMode) {
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      setIsPanning(true);
      panOriginRef.current = {
        x: e.clientX,
        y: e.clientY,
        panX: pan.x,
        panY: pan.y,
      };
    }
  };

  const handleViewportPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isPanning || !panOriginRef.current) return;
    const dx = e.clientX - panOriginRef.current.x;
    const dy = e.clientY - panOriginRef.current.y;
    setPan({
      x: panOriginRef.current.panX + dx,
      y: panOriginRef.current.panY + dy,
    });
  };

  const handleViewportPointerUp = () => {
    setIsPanning(false);
    panOriginRef.current = null;
  };

  const updateSplitFromClientX = useCallback((clientX: number) => {
    const rect = frameRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return;
    const pct = ((clientX - rect.left) / rect.width) * 100;
    setSplitPos(Math.max(2, Math.min(98, pct)));
  }, []);

  const handleFramePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (effectivePanMode || e.button === 1) return;
    if (!compareMode) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDraggingSplit(true);
    updateSplitFromClientX(e.clientX);
  };

  const handleFramePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDraggingSplit || !compareMode) return;
    e.stopPropagation();
    updateSplitFromClientX(e.clientX);
  };

  const handleFramePointerUp = () => {
    setIsDraggingSplit(false);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    if (e.dataTransfer.types.includes('Files') && !isFileDragging) {
      setIsFileDragging(true);
    }
  };

  const handleDragLeave = (e: React.DragEvent) => {
    if (e.currentTarget.contains(e.relatedTarget as Node)) return;
    setIsFileDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsFileDragging(false);
    const validFiles = Array.from(e.dataTransfer.files || []).filter(
      (f) =>
        f.type.startsWith('image/') ||
        /\.(svg|png|jpe?g|webp|gif)$/i.test(f.name)
    );
    if (validFiles.length > 0) {
      onFilesDrop(validFiles);
    }
  };

  const commitZoomDraft = () => {
    setEditingZoom(false);
    const parsed = parseFloat(zoomDraft);
    if (Number.isFinite(parsed)) {
      setZoom(Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, parsed / 100)));
    } else {
      setZoomDraft(String(Math.round(zoom * 100)));
    }
  };

  return (
    <section
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      aria-label="Bitmap canvas workspace"
      className="relative flex-1 flex flex-col min-w-0 bg-[#09090B] overflow-hidden select-none"
    >
      {/* Interactive Pan & Zoom Viewport */}
      <div
        ref={viewportRef}
        onPointerDown={handleViewportPointerDown}
        onPointerMove={handleViewportPointerMove}
        onPointerUp={handleViewportPointerUp}
        onPointerCancel={handleViewportPointerUp}
        className={`relative flex-1 overflow-hidden flex items-center justify-center ${
          isPanning
            ? 'cursor-grabbing'
            : effectivePanMode
              ? 'cursor-grab'
              : 'cursor-default'
        }`}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.22]"
          style={{
            backgroundImage: 'radial-gradient(#3F3F46 1px, transparent 1px)',
            backgroundSize: '20px 20px',
            backgroundPosition: `${pan.x % 20}px ${pan.y % 20}px`,
          }}
        />

        {/* Transformed Artboard Wrapper */}
        <div
          style={{
            transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
            transformOrigin: 'center center',
            willChange: 'transform',
          }}
          className="relative"
        >
          {/* Figma-style Frame Label above the Artboard */}
          <div
            style={{
              transform: `scale(${1 / zoom})`,
              transformOrigin: 'bottom left',
            }}
            className="absolute -top-6 left-0 flex items-center gap-2 text-[11px] whitespace-nowrap pointer-events-none"
          >
            <span className="font-medium text-zinc-400">{sourceLabel}</span>
            <span className="font-mono tabular-nums text-zinc-600">
              {dimensions.width} × {dimensions.height}
            </span>
          </div>

          {/* Crisp Artboard Frame */}
          <div
            ref={frameRef}
            onPointerDown={handleFramePointerDown}
            onPointerMove={handleFramePointerMove}
            onPointerUp={handleFramePointerUp}
            onPointerCancel={handleFramePointerUp}
            style={{
              width: `${dimensions.width}px`,
              height: `${dimensions.height}px`,
            }}
            className={`relative border border-white/15 shadow-[0_28px_90px_rgba(0,0,0,0.8)] overflow-hidden ${
              transparentBg ? 'checker-backdrop' : 'bg-black'
            } ${compareMode && !effectivePanMode ? 'cursor-ew-resize' : ''}`}
          >
            <canvas
              ref={outputCanvasRef}
              className="block w-full h-full pixelated-canvas"
            />

            {/* Original Layer for Before/After Compare */}
            <div
              aria-hidden={!compareMode}
              className={`absolute inset-0 pointer-events-none transition-opacity duration-150 ${
                compareMode ? 'opacity-100' : 'opacity-0'
              }`}
              style={{
                clipPath: `inset(0 ${100 - splitPos}% 0 0)`,
              }}
            >
              <canvas
                ref={originalCanvasRef}
                className="block w-full h-full"
              />
            </div>

            {compareMode && (
              <>
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute top-0 bottom-0 w-[2px] bg-[#FF5C35] shadow-[0_0_12px_rgba(0,0,0,0.9)]"
                  style={{ left: `${splitPos}%` }}
                />
                <div
                  aria-hidden="true"
                  style={{
                    left: `${splitPos}%`,
                    transform: `translate(-50%, -50%) scale(${1 / zoom})`,
                  }}
                  className="pointer-events-none absolute top-1/2 w-7 h-7 rounded-full bg-[#111114] border border-[#FF5C35] flex items-center justify-center shadow-lg"
                >
                  <Columns2 className="w-3.5 h-3.5 text-white" />
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Drag & Drop File Overlay */}
      {isFileDragging && (
        <div className="absolute inset-4 z-30 flex flex-col items-center justify-center gap-3 rounded-lg border-2 border-dashed border-[#FF5C35] bg-[#09090B]/92 backdrop-blur-xs">
          <Upload className="w-8 h-8 text-[#FF5C35]" />
          <p className="text-base font-semibold text-white">
            Drop 1 object to add a layer, or 2+ files for Bulk Batch
          </p>
          <p className="text-xs text-zinc-400">
            Supports SVG, PNG, JPG, or WebP
          </p>
        </div>
      )}

      {/* Compact Figma-Style Bottom Viewport Bar */}
      <div className="relative z-20 h-10 flex items-center justify-between gap-4 px-4 border-t border-white/[0.07] bg-[#0D0D10]">
        {/* Left: Canvas Tools, Undo/Redo, Compare, Reset */}
        <div className="flex items-center gap-1.5 shrink-0">
          <div className="flex items-center p-0.5 bg-[#16161B] border border-white/[0.08] rounded">
            <button
              type="button"
              onClick={() => onToolChange('select')}
              title="Move / Inspect (V)"
              aria-label="Pointer tool"
              className={`p-1 rounded-xs transition-colors cursor-pointer ${
                activeTool === 'select'
                  ? 'bg-[#FF5C35] text-white'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              <MousePointer2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onToolChange('hand')}
              title="Hand / Pan Canvas (H or hold Space)"
              aria-label="Hand tool"
              className={`p-1 rounded-xs transition-colors cursor-pointer ${
                activeTool === 'hand'
                  ? 'bg-[#FF5C35] text-white'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              <Hand className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex items-center p-0.5 bg-[#16161B] border border-white/[0.08] rounded">
            <button
              type="button"
              disabled={!canUndo}
              onClick={onUndo}
              title="Undo (Cmd/Ctrl+Z)"
              aria-label="Undo"
              className="p-1 rounded-xs text-zinc-300 hover:text-white disabled:opacity-30 transition-colors cursor-pointer"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={!canRedo}
              onClick={onRedo}
              title="Redo (Cmd/Ctrl+Shift+Z)"
              aria-label="Redo"
              className="p-1 rounded-xs text-zinc-300 hover:text-white disabled:opacity-30 transition-colors cursor-pointer"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={onToggleCompare}
            title="Split Before/After Compare (C)"
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium rounded border transition-colors whitespace-nowrap cursor-pointer ${
              compareMode
                ? 'bg-[#FF5C35] border-[#FF5C35] text-white'
                : 'bg-[#16161B] border-white/[0.08] text-zinc-300 hover:text-white hover:border-white/20'
            }`}
          >
            <Columns2 className="w-3 h-3" />
            <span>Compare</span>
          </button>

          <button
            type="button"
            onClick={onResetSettings}
            title="Reset effect parameters"
            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded bg-[#16161B] border border-white/[0.08] text-zinc-400 hover:text-white hover:border-white/20 transition-colors whitespace-nowrap cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            <span className="hidden sm:inline">Reset</span>
          </button>
        </div>

        {/* Center: Unboxed Quiet Grid Readout */}
        <div className="hidden xl:flex items-center gap-2 text-[11px] text-zinc-500 font-mono tabular-nums whitespace-nowrap">
          <span>
            Grid {gridInfo.cols} × {gridInfo.rows}
          </span>
          <span aria-hidden="true">·</span>
          <span>Pinch or Ctrl+Scroll to zoom</span>
          <span aria-hidden="true">·</span>
          <span>Space+Drag to pan</span>
        </div>

        {/* Right: Zoom Controls with Direct Numeric Input */}
        <div className="flex items-center gap-1 shrink-0">
          <div className="flex items-center bg-[#16161B] border border-white/[0.08] rounded overflow-hidden">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(MIN_ZOOM, z / 1.25))}
              title="Zoom Out (Cmd/Ctrl -)"
              aria-label="Zoom out"
              className="px-1.5 py-1 text-zinc-400 hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
            >
              <Minus className="w-3 h-3" />
            </button>

            <div className="flex items-center px-1 border-x border-white/[0.06]">
              <input
                type="number"
                value={zoomDraft}
                min={15}
                max={600}
                aria-label="Canvas zoom percentage"
                onFocus={(e) => {
                  setEditingZoom(true);
                  e.currentTarget.select();
                }}
                onChange={(e) => setZoomDraft(e.target.value)}
                onBlur={commitZoomDraft}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    commitZoomDraft();
                    e.currentTarget.blur();
                  } else if (e.key === 'Escape') {
                    setEditingZoom(false);
                    setZoomDraft(String(Math.round(zoom * 100)));
                    e.currentTarget.blur();
                  }
                }}
                className="w-9 bg-transparent text-right font-mono tabular-nums text-[11px] text-zinc-200 focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
              />
              <span className="font-mono text-[10px] text-zinc-500 ml-0.5">
                %
              </span>
            </div>

            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(MAX_ZOOM, z * 1.25))}
              title="Zoom In (Cmd/Ctrl +)"
              aria-label="Zoom in"
              className="px-1.5 py-1 text-zinc-400 hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
            >
              <Plus className="w-3 h-3" />
            </button>
          </div>

          <button
            type="button"
            onClick={fitToViewport}
            title="Zoom to Fit (Cmd/Ctrl 0)"
            className="px-2 py-1 text-[11px] font-medium rounded bg-[#16161B] border border-white/[0.08] text-zinc-300 hover:text-white hover:border-white/20 transition-colors whitespace-nowrap cursor-pointer"
          >
            Fit
          </button>
          <button
            type="button"
            onClick={() => {
              setZoom(1);
              setPan({ x: 0, y: 0 });
            }}
            title="Actual Size 100% (Cmd/Ctrl 1)"
            aria-label="Zoom 100 percent"
            className="p-1 rounded bg-[#16161B] border border-white/[0.08] text-zinc-400 hover:text-white hover:border-white/20 transition-colors cursor-pointer"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </section>
  );
};
