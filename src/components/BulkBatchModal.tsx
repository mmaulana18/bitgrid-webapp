import React, { useEffect, useRef, useState } from 'react';
import JSZip from 'jszip';
import {
  CheckCircle2,
  Download,
  Eye,
  FolderArchive,
  Layers,
  Loader2,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { BitmapSettings, BulkQueueItem, ColorPalette } from '../types/bitmap';
import { buildVectorSvg, renderBitmapEffect } from '../lib/bitmapEngine';
import {
  createLightweightThumbnail,
  decodeFileToCanvas,
} from '../lib/objectLoader';

interface BulkBatchModalProps {
  open: boolean;
  onClose: () => void;
  items: BulkQueueItem[];
  onAddFiles: (files: File[]) => void;
  onRemoveItem: (id: string) => void;
  onClearAll: () => void;
  onUpdateItem: (id: string, patch: Partial<BulkQueueItem>) => void;
  onPreviewItemOnCanvas: (file: File) => void;
  settings: BitmapSettings;
  palettes: ColorPalette[];
  onNotify: (msg: string) => void;
}

type BulkFormat = 'svg' | 'png' | 'both';

export const BulkBatchModal: React.FC<BulkBatchModalProps> = ({
  open,
  onClose,
  items,
  onAddFiles,
  onRemoveItem,
  onClearAll,
  onUpdateItem,
  onPreviewItemOnCanvas,
  settings,
  palettes,
  onNotify,
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const cancelRef = useRef(false);
  const thumbGeneratingRef = useRef<Set<string>>(new Set());

  const [format, setFormat] = useState<BulkFormat>('svg');
  const [autoDetectPerFile, setAutoDetectPerFile] = useState(true);
  const [maxDimension, setMaxDimension] = useState<number>(1000);
  const [isExporting, setIsExporting] = useState(false);
  const [progress, setProgress] = useState<{ current: number; total: number }>({
    current: 0,
    total: 0,
  });

  // Generate compact 72px thumbnails lazily 1-by-1 so loading 36+ files never lags the browser
  useEffect(() => {
    if (!open) return;
    let cancelled = false;

    const pending = items.filter(
      (it) => it.thumbUrl === null && !thumbGeneratingRef.current.has(it.id)
    );
    if (pending.length === 0) return;

    (async () => {
      for (const item of pending) {
        if (cancelled) break;
        thumbGeneratingRef.current.add(item.id);
        const url = await createLightweightThumbnail(item.file);
        if (!cancelled) {
          onUpdateItem(item.id, { thumbUrl: url ?? '' });
        }
        // Yield a frame between thumbnails to keep UI silky-smooth at 60fps
        await new Promise((r) => window.setTimeout(r, 8));
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [open, items, onUpdateItem]);

  if (!open) return null;

  const handleFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const list = e.target.files ? Array.from(e.target.files) : [];
    if (list.length > 0) {
      onAddFiles(list);
    }
    e.target.value = '';
  };

  const handleDropFiles = (e: React.DragEvent) => {
    e.preventDefault();
    const dropped = Array.from(e.dataTransfer.files).filter(
      (f) =>
        f.type.startsWith('image/') ||
        /\.(svg|png|jpe?g|webp|gif)$/i.test(f.name)
    );
    if (dropped.length > 0) {
      onAddFiles(dropped);
    }
  };

  /**
   * Non-blocking sequential batch processor:
   * - Reuses a single offscreen target canvas
   * - Processes 1 file per timer tick to keep CPU/RAM flat and prevent UI freezes
   * - Bundles all outputs into ONE clean .zip archive
   */
  const runBatchExport = async () => {
    if (items.length === 0 || isExporting) return;
    cancelRef.current = false;
    setIsExporting(true);
    setProgress({ current: 0, total: items.length });

    const zip = new JSZip();
    const outCanvas = document.createElement('canvas');
    let succeeded = 0;

    for (let i = 0; i < items.length; i++) {
      if (cancelRef.current) break;
      const item = items[i];
      onUpdateItem(item.id, { status: 'processing' });
      setProgress({ current: i + 1, total: items.length });

      // Yield to browser paint loop before heavy work so UI stays responsive
      await new Promise((r) => window.setTimeout(r, 16));

      try {
        const decoded = await decodeFileToCanvas(item.file, maxDimension);
        const perFileSettings: BitmapSettings = autoDetectPerFile
          ? {
              ...settings,
              effectEnabled: true,
              driveMode:
                decoded.analysis.isTransparentCutout || decoded.analysis.isDarkLogo
                  ? 'alpha'
                  : settings.driveMode,
              knockoutBg:
                decoded.analysis.hasWhiteBg && settings.knockoutBg === 'none'
                  ? 'white'
                  : settings.knockoutBg,
              textOverlay: { ...settings.textOverlay, enabled: false },
            }
          : {
              ...settings,
              effectEnabled: true,
              textOverlay: { ...settings.textOverlay, enabled: false },
            };

        const renderRes = renderBitmapEffect(
          decoded.canvas,
          outCanvas,
          perFileSettings,
          palettes,
          true
        );

        const baseName = item.name.replace(/\.[^.]+$/, '') || `object-${i + 1}`;

        if (format === 'svg' || format === 'both') {
          const svg = buildVectorSvg(renderRes, perFileSettings);
          zip.file(`${baseName}-bitgrid.svg`, svg);
        }

        if (format === 'png' || format === 'both') {
          const pngBlob = await new Promise<Blob | null>((resolve) =>
            outCanvas.toBlob((b) => resolve(b), 'image/png')
          );
          if (pngBlob) {
            zip.file(`${baseName}-bitgrid.png`, pngBlob);
          }
        }

        // Release pixel memory immediately after each object
        decoded.canvas.width = 0;
        decoded.canvas.height = 0;
        onUpdateItem(item.id, { status: 'done' });
        succeeded++;
      } catch {
        onUpdateItem(item.id, { status: 'error' });
      }
    }

    outCanvas.width = 0;
    outCanvas.height = 0;

    if (!cancelRef.current && succeeded > 0) {
      const zipBlob = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(zipBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `bitgrid-batch-${succeeded}-${format}.zip`;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      onNotify(`Exported ${succeeded} objects into ZIP (${format.toUpperCase()})`);
    } else if (cancelRef.current) {
      onNotify('Batch export cancelled');
    }

    setIsExporting(false);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="bulk-studio-title"
      onClick={() => !isExporting && onClose()}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        onDragOver={(e) => e.preventDefault()}
        onDrop={handleDropFiles}
        className="w-full max-w-3xl max-h-[86vh] flex flex-col rounded-lg bg-[#111114] border border-white/15 shadow-2xl overflow-hidden"
      >
        <input
          ref={inputRef}
          type="file"
          multiple
          accept="image/*,.svg"
          onChange={handleFilePick}
          className="hidden"
        />

        {/* Header */}
        <div className="px-5 py-3.5 flex items-center justify-between border-b border-white/[0.08] shrink-0">
          <div className="flex items-center gap-2.5">
            <Layers className="w-4 h-4 text-[#FF5C35]" />
            <div>
              <h2
                id="bulk-studio-title"
                className="text-sm font-semibold text-white"
              >
                Bulk Object Processor
              </h2>
              <p className="text-[11px] text-zinc-400">
                Apply your current Bitgrid style to 36+ SVGs or images in one
                non-blocking ZIP export
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isExporting}
            onClick={onClose}
            aria-label="Close bulk processor"
            className="p-1 text-zinc-400 hover:text-white disabled:opacity-30 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Controls Bar */}
        <div className="px-5 py-3 bg-[#0D0D10] border-b border-white/[0.07] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={isExporting}
              onClick={() => inputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#1C1C23] hover:bg-[#262630] border border-white/10 text-white rounded transition-colors cursor-pointer disabled:opacity-40"
            >
              <Upload className="w-3.5 h-3.5 text-[#FF5C35]" />
              <span>Add Files</span>
            </button>

            {items.length > 0 && (
              <button
                type="button"
                disabled={isExporting}
                onClick={onClearAll}
                className="px-2.5 py-1.5 text-xs text-zinc-400 hover:text-red-400 transition-colors cursor-pointer disabled:opacity-40"
              >
                Clear ({items.length})
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs">
            <label className="inline-flex items-center gap-1.5 text-[11px] text-zinc-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={autoDetectPerFile}
                disabled={isExporting}
                onChange={(e) => setAutoDetectPerFile(e.target.checked)}
                className="w-3.5 h-3.5 rounded accent-[#FF5C35] cursor-pointer"
              />
              <span>Auto-detect logo/white BG</span>
            </label>

            <div className="flex items-center gap-1.5">
              <span className="text-[11px] text-zinc-400">Max Size</span>
              <input
                type="number"
                min={256}
                max={1600}
                step={64}
                disabled={isExporting}
                value={maxDimension}
                onChange={(e) =>
                  setMaxDimension(
                    Math.max(256, Math.min(1600, Number(e.target.value) || 1000))
                  )
                }
                className="w-16 px-1.5 py-1 bg-[#18181D] border border-white/10 rounded font-mono tabular-nums text-[11px] text-right text-zinc-200 focus:outline-none focus:border-[#FF5C35]"
              />
              <span className="font-mono text-[10px] text-zinc-500">px</span>
            </div>

            <div className="flex items-center p-0.5 bg-[#18181D] rounded border border-white/[0.08]">
              {(['svg', 'png', 'both'] as const).map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  disabled={isExporting}
                  onClick={() => setFormat(fmt)}
                  className={`px-2 py-1 text-[10px] font-medium uppercase rounded-xs transition-colors cursor-pointer ${
                    format === fmt
                      ? 'bg-[#FF5C35] text-white'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {fmt}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Queue Grid Body */}
        <div className="flex-1 overflow-y-auto studio-scroll p-5">
          {items.length === 0 ? (
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="w-full py-16 px-6 flex flex-col items-center justify-center gap-2.5 rounded-lg border-2 border-dashed border-white/12 bg-[#141419] hover:border-[#FF5C35] transition-colors cursor-pointer"
            >
              <FolderArchive className="w-8 h-8 text-[#FF5C35]" />
              <p className="text-sm font-semibold text-white">
                Drop 10, 36, or 100+ SVG / PNG / JPG objects here
              </p>
              <p className="text-xs text-zinc-400 max-w-md text-center">
                Files are queued lightweight and processed sequentially one-by-one
                into a single ZIP archive so your computer stays fast and lag-free.
              </p>
            </button>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
              {items.map((item) => (
                <div
                  key={item.id}
                  className={`group relative flex flex-col rounded-md border overflow-hidden transition-colors ${
                    item.status === 'processing'
                      ? 'bg-[#1D1D25] border-[#FF5C35]'
                      : item.status === 'done'
                        ? 'bg-[#16161C] border-emerald-500/40'
                        : 'bg-[#16161B] border-white/[0.08]'
                  }`}
                >
                  <div className="h-20 bg-[#0D0D10] flex items-center justify-center relative overflow-hidden">
                    {item.thumbUrl ? (
                      <img
                        src={item.thumbUrl}
                        alt={item.name}
                        className="max-w-[64px] max-h-[64px] object-contain"
                      />
                    ) : (
                      <div className="w-6 h-6 rounded bg-white/5" />
                    )}

                    {item.status === 'processing' && (
                      <div className="absolute inset-0 bg-black/65 flex items-center justify-center">
                        <Loader2 className="w-4 h-4 text-[#FF5C35] animate-spin" />
                      </div>
                    )}
                    {item.status === 'done' && (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 absolute top-1.5 right-1.5" />
                    )}
                  </div>

                  <div className="px-2 py-1.5 flex items-center justify-between gap-1">
                    <span className="text-[10px] text-zinc-300 truncate flex-1">
                      {item.name}
                    </span>
                    <button
                      type="button"
                      disabled={isExporting}
                      title="Preview this object on main canvas"
                      onClick={() => {
                        onPreviewItemOnCanvas(item.file);
                        onClose();
                      }}
                      className="p-0.5 text-zinc-400 hover:text-white cursor-pointer"
                    >
                      <Eye className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      disabled={isExporting}
                      title="Remove from queue"
                      onClick={() => onRemoveItem(item.id)}
                      className="p-0.5 text-zinc-500 hover:text-red-400 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer Progress & Action */}
        <div className="px-5 py-3 border-t border-white/[0.08] bg-[#0D0D10] flex items-center justify-between gap-4 shrink-0">
          <div className="flex-1 min-w-0">
            {isExporting ? (
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-zinc-300">
                  <span>
                    Processing {progress.current} / {progress.total} objects...
                  </span>
                  <span>
                    {Math.round(
                      (progress.current / Math.max(1, progress.total)) * 100
                    )}
                    %
                  </span>
                </div>
                <div className="h-1.5 w-full bg-[#1C1C23] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#FF5C35] transition-all duration-150"
                    style={{
                      width: `${(progress.current / Math.max(1, progress.total)) * 100}%`,
                    }}
                  />
                </div>
              </div>
            ) : (
              <span className="text-[11px] text-zinc-400 font-mono tabular-nums">
                {items.length} {items.length === 1 ? 'object' : 'objects'} queued
                · Active effect: {settings.algorithm} ({settings.pixelSize}px)
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isExporting ? (
              <button
                type="button"
                onClick={() => {
                  cancelRef.current = true;
                }}
                className="px-3.5 py-2 text-xs font-medium bg-[#1C1C23] hover:bg-red-500/20 border border-white/10 text-zinc-200 rounded transition-colors cursor-pointer"
              >
                Cancel
              </button>
            ) : (
              <button
                type="button"
                disabled={items.length === 0}
                onClick={runBatchExport}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#FF5C35] hover:bg-[#ff6d4a] text-white rounded transition-colors disabled:opacity-35 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>
                  Process &amp; Download ZIP ({items.length})
                </span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
