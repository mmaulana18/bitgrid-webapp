import React, { useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookmarkPlus,
  CopyPlus,
  Eye,
  EyeOff,
  FolderArchive,
  Grid2x2,
  Image as ImageIcon,
  ImagePlus,
  Lock,
  Plus,
  Sparkles,
  Trash2,
  Type,
  Unlock,
} from 'lucide-react';
import {
  BitmapSettings,
  ColorPalette,
  LayerBlendMode,
  StudioLayer,
  StylePreset,
} from '../types/bitmap';
import { STARTER_ARTWORKS } from '../lib/starterArtworks';
import { ColorLibraryPanel } from './ColorLibraryPanel';
import { NumberSliderControl } from './NumberSliderControl';

export type LeftSidebarTab = 'layers' | 'assets';

interface LeftSidebarProps {
  activeTab: LeftSidebarTab;
  onTabChange: (tab: LeftSidebarTab) => void;
  layers: StudioLayer[];
  selectedLayerId: string | null;
  onSelectLayer: (id: string) => void;
  onUpdateLayer: (id: string, patch: Partial<StudioLayer>) => void;
  onMoveLayer: (id: string, direction: 'up' | 'down') => void;
  onReorderLayer: (fromId: string, toId: string) => void;
  onDuplicateLayer: (id: string) => void;
  onDeleteLayer: (id: string) => void;
  onAddTextLayer: () => void;
  onAddStarterLayer: (starterId: string, replaceAll: boolean) => void;
  onUploadFiles: (files: File[]) => void;
  onOpenBulkModal: () => void;
  bulkCount: number;
  settings: BitmapSettings;
  onToggleEffect: () => void;
  onFocusEffect: () => void;
  presets: StylePreset[];
  activePresetId: string | null;
  onSelectPreset: (preset: StylePreset) => void;
  onSaveCustomPreset: (name: string) => void;
  onDeleteCustomPreset: (id: string) => void;
  palettes: ColorPalette[];
  onSelectPalette: (palette: ColorPalette) => void;
  onSavePalette: (palette: ColorPalette) => void;
  onDeletePalette: (id: string) => void;
  onUpdateCustomPalette: (palette: ColorPalette) => void;
}

const BLEND_MODES: Array<{ id: LayerBlendMode; label: string }> = [
  { id: 'source-over', label: 'Normal' },
  { id: 'multiply', label: 'Multiply' },
  { id: 'screen', label: 'Screen' },
  { id: 'overlay', label: 'Overlay' },
  { id: 'difference', label: 'Difference' },
  { id: 'lighten', label: 'Lighten' },
  { id: 'darken', label: 'Darken' },
];

export const LeftSidebar: React.FC<LeftSidebarProps> = ({
  activeTab,
  onTabChange,
  layers,
  selectedLayerId,
  onSelectLayer,
  onUpdateLayer,
  onMoveLayer,
  onReorderLayer,
  onDuplicateLayer,
  onDeleteLayer,
  onAddTextLayer,
  onAddStarterLayer,
  onUploadFiles,
  onOpenBulkModal,
  bulkCount,
  settings,
  onToggleEffect,
  onFocusEffect,
  presets,
  activePresetId,
  onSelectPreset,
  onSaveCustomPreset,
  onDeleteCustomPreset,
  palettes,
  onSelectPalette,
  onSavePalette,
  onDeletePalette,
  onUpdateCustomPalette,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [showPresetForm, setShowPresetForm] = useState(false);
  const [presetName, setPresetName] = useState('');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [dragLayerId, setDragLayerId] = useState<string | null>(null);

  const selectedLayer =
    layers.find((l) => l.id === selectedLayerId) ?? null;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files ? Array.from(e.target.files) : [];
    if (files.length > 0) {
      onUploadFiles(files);
    }
    e.target.value = '';
  };

  const handleSavePreset = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = presetName.trim();
    if (!trimmed) return;
    onSaveCustomPreset(trimmed);
    setPresetName('');
    setShowPresetForm(false);
  };

  const startRename = (layer: StudioLayer) => {
    setRenamingId(layer.id);
    setRenameDraft(layer.name);
  };

  const commitRename = () => {
    if (renamingId && renameDraft.trim()) {
      onUpdateLayer(renamingId, { name: renameDraft.trim() });
    }
    setRenamingId(null);
  };

  return (
    <aside
      aria-label="Layers and Assets sidebar"
      className="w-full lg:w-[264px] shrink-0 flex flex-col bg-[#111114] border-b lg:border-b-0 lg:border-r border-white/[0.08] lg:h-full"
    >
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="image/*,.svg"
        onChange={handleFileChange}
        className="hidden"
      />

      {/* Figma-Style Tabs Header */}
      <div className="h-10 px-3 flex items-center justify-between border-b border-white/[0.07] shrink-0">
        <div className="flex items-center gap-4 h-full">
          {(
            [
              { id: 'layers', label: 'Layers' },
              { id: 'assets', label: 'Assets' },
            ] as const
          ).map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onTabChange(tab.id)}
                className={`h-full text-xs font-medium border-b-2 transition-colors cursor-pointer ${
                  active
                    ? 'border-[#FF5C35] text-white'
                    : 'border-transparent text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onOpenBulkModal}
          title="Bulk Object Batch Processor (36+ files)"
          className="inline-flex items-center gap-1 px-2 py-1 text-[10px] font-medium rounded bg-[#1A1A21] hover:bg-[#25252F] border border-white/10 text-zinc-200 transition-colors cursor-pointer"
        >
          <FolderArchive className="w-3 h-3 text-[#FF5C35]" />
          <span>Bulk{bulkCount > 0 ? ` (${bulkCount})` : ''}</span>
        </button>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto studio-scroll">
        {activeTab === 'layers' ? (
          <div className="divide-y divide-white/[0.07]">
            {/* Pro Layer Action Strip */}
            <div className="px-3 py-2 flex items-center justify-between gap-1 bg-[#0E0E12]">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  title="Add Object / Image Layer (select multiple for Bulk)"
                  className="inline-flex items-center gap-1 px-2 py-1 text-[10px] font-medium rounded bg-[#191920] hover:bg-[#24242E] border border-white/[0.08] text-zinc-200 transition-colors cursor-pointer"
                >
                  <ImagePlus className="w-3 h-3 text-[#FF5C35]" />
                  <span>+ Object</span>
                </button>
                <button
                  type="button"
                  onClick={onAddTextLayer}
                  title="Add Text Layer"
                  className="inline-flex items-center gap-1 px-2 py-1 text-[10px] font-medium rounded bg-[#191920] hover:bg-[#24242E] border border-white/[0.08] text-zinc-200 transition-colors cursor-pointer"
                >
                  <Type className="w-3 h-3 text-zinc-300" />
                  <span>+ Text</span>
                </button>
              </div>

              {selectedLayer && (
                <div className="flex items-center gap-0.5">
                  <button
                    type="button"
                    onClick={() => onDuplicateLayer(selectedLayer.id)}
                    title="Duplicate Layer (Cmd/Ctrl+D)"
                    className="p-1 text-zinc-400 hover:text-white rounded hover:bg-white/5 cursor-pointer"
                  >
                    <CopyPlus className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={layers.length <= 1 || selectedLayer.locked}
                    onClick={() => onDeleteLayer(selectedLayer.id)}
                    title="Delete Layer (Backspace)"
                    className="p-1 text-zinc-400 hover:text-red-400 rounded hover:bg-white/5 disabled:opacity-25 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>

            {/* Top Adjustment Layer: Master Bitgrid Filter */}
            <div className="p-2">
              <div className="flex items-center justify-between gap-1 px-2 py-1.5 rounded bg-[#191517] border border-[#FF5C35]/30 text-xs">
                <button
                  type="button"
                  onClick={onFocusEffect}
                  className="flex-1 min-w-0 flex items-center gap-2 text-left cursor-pointer"
                >
                  <Grid2x2 className="w-3.5 h-3.5 text-[#FF5C35] shrink-0" />
                  <span
                    className={`font-medium text-white truncate ${
                      !settings.effectEnabled ? 'opacity-45 line-through' : ''
                    }`}
                  >
                    Bitgrid FX ({settings.pixelSize}px)
                  </span>
                </button>
                <button
                  type="button"
                  onClick={onToggleEffect}
                  title={
                    settings.effectEnabled
                      ? 'Hide Bitgrid effect'
                      : 'Show Bitgrid effect'
                  }
                  aria-label="Toggle Bitgrid effect layer"
                  className="p-1 text-zinc-300 hover:text-white cursor-pointer"
                >
                  {settings.effectEnabled ? (
                    <Eye className="w-3.5 h-3.5" />
                  ) : (
                    <EyeOff className="w-3.5 h-3.5 text-zinc-600" />
                  )}
                </button>
              </div>
            </div>

            {/* Real Multi-Layer Stack (Top to Bottom, Draggable) */}
            <div className="p-2 space-y-1">
              <div className="px-1.5 pb-1 flex items-center justify-between text-[10px] text-zinc-500">
                <span>Layer Stack ({layers.length})</span>
                <span>Drag to reorder</span>
              </div>

              {layers.map((layer, idx) => {
                const isSelected = layer.id === selectedLayerId;
                const Icon =
                  layer.kind === 'text'
                    ? Type
                    : layer.kind === 'starter'
                      ? Sparkles
                      : ImageIcon;

                return (
                  <div
                    key={layer.id}
                    draggable={!layer.locked}
                    onDragStart={() => setDragLayerId(layer.id)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => {
                      if (dragLayerId && dragLayerId !== layer.id) {
                        onReorderLayer(dragLayerId, layer.id);
                      }
                      setDragLayerId(null);
                    }}
                    onDragEnd={() => setDragLayerId(null)}
                    className={`group flex items-center gap-1 px-2 py-1.5 rounded text-xs border transition-colors ${
                      isSelected
                        ? 'bg-[#FF5C35]/15 border-[#FF5C35]/50 text-white'
                        : 'bg-[#15151A] border-transparent text-zinc-300 hover:bg-white/[0.04]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onSelectLayer(layer.id)}
                      onDoubleClick={() => startRename(layer)}
                      className="flex-1 min-w-0 flex items-center gap-2 text-left cursor-pointer"
                    >
                      <Icon
                        className={`w-3.5 h-3.5 shrink-0 ${
                          isSelected ? 'text-[#FF5C35]' : 'text-zinc-400'
                        }`}
                      />
                      {renamingId === layer.id ? (
                        <input
                          type="text"
                          autoFocus
                          value={renameDraft}
                          onChange={(e) => setRenameDraft(e.target.value)}
                          onBlur={commitRename}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') commitRename();
                            if (e.key === 'Escape') setRenamingId(null);
                          }}
                          className="w-full bg-[#0D0D10] px-1 py-0.5 text-xs text-white rounded border border-[#FF5C35] focus:outline-none"
                        />
                      ) : (
                        <span
                          className={`truncate ${
                            !layer.visible ? 'opacity-40 line-through' : ''
                          }`}
                        >
                          {layer.name}
                        </span>
                      )}
                    </button>

                    {/* Reorder Up/Down, Lock, Visibility */}
                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => onMoveLayer(layer.id, 'up')}
                        title="Move layer up (Cmd/Ctrl+])"
                        className="p-0.5 text-zinc-500 hover:text-white disabled:opacity-20 opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                      >
                        <ArrowUp className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === layers.length - 1}
                        onClick={() => onMoveLayer(layer.id, 'down')}
                        title="Move layer down (Cmd/Ctrl+[)"
                        className="p-0.5 text-zinc-500 hover:text-white disabled:opacity-20 opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                      >
                        <ArrowDown className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateLayer(layer.id, { locked: !layer.locked })
                        }
                        title={layer.locked ? 'Unlock layer' : 'Lock layer'}
                        className={`p-0.5 transition-colors cursor-pointer ${
                          layer.locked
                            ? 'text-[#FF5C35]'
                            : 'text-zinc-600 hover:text-zinc-300 opacity-0 group-hover:opacity-100'
                        }`}
                      >
                        {layer.locked ? (
                          <Lock className="w-3 h-3" />
                        ) : (
                          <Unlock className="w-3 h-3" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateLayer(layer.id, { visible: !layer.visible })
                        }
                        title={layer.visible ? 'Hide layer' : 'Show layer'}
                        className="p-0.5 text-zinc-400 hover:text-white cursor-pointer"
                      >
                        {layer.visible ? (
                          <Eye className="w-3.5 h-3.5" />
                        ) : (
                          <EyeOff className="w-3.5 h-3.5 text-zinc-600" />
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Selected Layer Blending & Transform Inspector */}
            {selectedLayer && (
              <div className="p-3 space-y-3 bg-[#0F0F13]">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-zinc-200 truncate">
                    Layer: {selectedLayer.name}
                  </span>
                  <span className="text-[10px] font-mono text-zinc-500 uppercase">
                    {selectedLayer.kind}
                  </span>
                </div>

                <div className="space-y-1.5">
                  <span className="block text-[10px] text-zinc-400">
                    Blend Mode
                  </span>
                  <select
                    aria-label="Layer blend mode"
                    disabled={selectedLayer.locked}
                    value={selectedLayer.blendMode}
                    onChange={(e) =>
                      onUpdateLayer(selectedLayer.id, {
                        blendMode: e.target.value as LayerBlendMode,
                      })
                    }
                    className="w-full px-2 py-1 text-[11px] bg-[#18181D] border border-white/[0.09] rounded text-zinc-200 focus:outline-none focus:border-[#FF5C35] disabled:opacity-40"
                  >
                    {BLEND_MODES.map((bm) => (
                      <option key={bm.id} value={bm.id} className="bg-[#18181D]">
                        {bm.label}
                      </option>
                    ))}
                  </select>
                </div>

                <NumberSliderControl
                  label="Opacity"
                  value={selectedLayer.opacity}
                  min={0}
                  max={100}
                  unit="%"
                  disabled={selectedLayer.locked}
                  onChange={(opacity) =>
                    onUpdateLayer(selectedLayer.id, { opacity })
                  }
                />

                <div className="grid grid-cols-2 gap-2">
                  <NumberSliderControl
                    label="Pos X"
                    value={selectedLayer.x}
                    min={-50}
                    max={50}
                    unit="%"
                    disabled={selectedLayer.locked}
                    onChange={(x) => onUpdateLayer(selectedLayer.id, { x })}
                  />
                  <NumberSliderControl
                    label="Pos Y"
                    value={selectedLayer.y}
                    min={-50}
                    max={50}
                    unit="%"
                    disabled={selectedLayer.locked}
                    onChange={(y) => onUpdateLayer(selectedLayer.id, { y })}
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <NumberSliderControl
                    label="Scale"
                    value={selectedLayer.scale}
                    min={10}
                    max={200}
                    unit="%"
                    disabled={selectedLayer.locked}
                    onChange={(scale) =>
                      onUpdateLayer(selectedLayer.id, { scale })
                    }
                  />
                  <NumberSliderControl
                    label="Rotate"
                    value={selectedLayer.rotation}
                    min={-180}
                    max={180}
                    unit="°"
                    disabled={selectedLayer.locked}
                    onChange={(rotation) =>
                      onUpdateLayer(selectedLayer.id, { rotation })
                    }
                  />
                </div>
              </div>
            )}

            {/* Style Presets */}
            <div className="p-3 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-zinc-300">
                  Style Presets
                </span>
                <button
                  type="button"
                  onClick={() => setShowPresetForm((v) => !v)}
                  className="inline-flex items-center gap-1 text-[11px] text-zinc-400 hover:text-white transition-colors cursor-pointer"
                >
                  <BookmarkPlus className="w-3 h-3" />
                  <span>Save</span>
                </button>
              </div>

              {showPresetForm && (
                <form
                  onSubmit={handleSavePreset}
                  className="flex items-center gap-1.5"
                >
                  <input
                    type="text"
                    value={presetName}
                    onChange={(e) => setPresetName(e.target.value)}
                    placeholder="Preset name..."
                    maxLength={24}
                    className="flex-1 min-w-0 px-2 py-1 text-[11px] bg-[#18181D] border border-white/10 rounded text-white focus:outline-none focus:border-[#FF5C35]"
                  />
                  <button
                    type="submit"
                    className="px-2 py-1 text-[11px] font-medium bg-[#FF5C35] text-white rounded cursor-pointer"
                  >
                    Add
                  </button>
                </form>
              )}

              <div className="space-y-1.5">
                {presets.map((preset) => {
                  const active = activePresetId === preset.id;
                  return (
                    <div
                      key={preset.id}
                      className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded border transition-colors ${
                        active
                          ? 'bg-[#1C1C23] border-[#FF5C35] text-white'
                          : 'bg-[#16161B] border-white/[0.07] text-zinc-300 hover:border-white/20'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => onSelectPreset(preset)}
                        className="flex-1 min-w-0 flex items-center justify-between gap-2 text-left cursor-pointer"
                      >
                        <span className="text-[11px] font-medium truncate">
                          {preset.name}
                        </span>
                        <span className="flex items-center gap-0.5 shrink-0">
                          {preset.swatches.slice(0, 4).map((hex, i) => (
                            <span
                              key={`${preset.id}-${i}`}
                              className="w-2.5 h-2.5 rounded-[2px] border border-white/15"
                              style={{ backgroundColor: hex }}
                            />
                          ))}
                        </span>
                      </button>
                      {preset.isCustom && (
                        <button
                          type="button"
                          onClick={() => onDeleteCustomPreset(preset.id)}
                          aria-label={`Delete preset ${preset.name}`}
                          className="p-0.5 text-zinc-500 hover:text-red-400 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        ) : (
          <div className="divide-y divide-white/[0.07]">
            {/* Import Single or Bulk Objects */}
            <div className="p-3 space-y-2">
              <span className="block text-[11px] font-semibold text-zinc-300">
                Import Objects
              </span>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full flex flex-col items-center justify-center gap-1.5 py-3.5 px-3 rounded border border-dashed border-white/15 bg-[#16161B] hover:border-[#FF5C35] hover:bg-[#1B1B22] transition-colors cursor-pointer"
              >
                <ImagePlus className="w-4 h-4 text-[#FF5C35]" />
                <span className="text-[11px] font-medium text-zinc-100">
                  Add SVG, PNG, or JPG as Layer
                </span>
                <span className="text-[10px] text-zinc-500">
                  Select multiple files to open Bulk Processor
                </span>
              </button>
            </div>

            {/* Color Library & Brand Theme Generator */}
            <div className="p-3">
              <ColorLibraryPanel
                palettes={palettes}
                activePaletteId={settings.activePaletteId}
                onSelectPalette={onSelectPalette}
                onSavePalette={onSavePalette}
                onDeletePalette={onDeletePalette}
                onUpdateCustomPalette={onUpdateCustomPalette}
                compact
              />
            </div>

            {/* Sample Templates (Never silently wipes your object!) */}
            <div className="p-3 space-y-2">
              <div>
                <span className="block text-[11px] font-semibold text-zinc-300">
                  Sample Templates
                </span>
                <span className="block text-[10px] text-zinc-500 mt-0.5">
                  Add as a new layer or start a fresh canvas (Undo with Ctrl+Z)
                </span>
              </div>

              <div className="space-y-1.5">
                {STARTER_ARTWORKS.map((art) => (
                  <div
                    key={art.id}
                    className="flex items-center gap-2 p-1.5 rounded border bg-[#16161B] border-white/[0.07]"
                  >
                    <span
                      className="w-7 h-7 rounded-xs shrink-0 border border-white/10"
                      style={{ background: art.previewGradient }}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-[11px] font-medium text-zinc-100 truncate">
                        {art.name}
                      </div>
                      <div className="text-[10px] text-zinc-500 font-mono tabular-nums">
                        {art.category}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => onAddStarterLayer(art.id, false)}
                        title="Add as a new layer without removing existing objects"
                        className="inline-flex items-center gap-0.5 px-1.5 py-1 text-[10px] font-medium bg-[#22222B] hover:bg-[#FF5C35] text-zinc-200 hover:text-white rounded transition-colors cursor-pointer"
                      >
                        <Plus className="w-2.5 h-2.5" />
                        <span>Layer</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onAddStarterLayer(art.id, true)}
                        title="Start fresh canvas with this sample template"
                        className="px-1.5 py-1 text-[10px] text-zinc-400 hover:text-white bg-[#1B1B22] rounded transition-colors cursor-pointer"
                      >
                        New
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
