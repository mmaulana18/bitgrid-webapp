import React, { useRef, useState } from 'react';
import {
  BookmarkPlus,
  Eye,
  EyeOff,
  Frame,
  Grid2x2,
  Image as ImageIcon,
  ImagePlus,
  Trash2,
  Type,
} from 'lucide-react';
import { BitmapSettings, ColorPalette, StylePreset } from '../types/bitmap';
import { STARTER_ARTWORKS } from '../lib/starterArtworks';
import { ColorLibraryPanel } from './ColorLibraryPanel';

export type LeftSidebarTab = 'layers' | 'assets';
export type SelectedLayer = 'frame' | 'effect' | 'text' | 'source';

interface LeftSidebarProps {
  activeTab: LeftSidebarTab;
  onTabChange: (tab: LeftSidebarTab) => void;
  selectedLayer: SelectedLayer;
  onSelectLayer: (layer: SelectedLayer) => void;
  settings: BitmapSettings;
  onToggleEffect: () => void;
  onToggleText: () => void;
  sourceLabel: string;
  dimensions: { width: number; height: number };
  activeStarterId: string | null;
  onSelectStarter: (id: string) => void;
  onUploadFile: (file: File) => void;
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

export const LeftSidebar: React.FC<LeftSidebarProps> = ({
  activeTab,
  onTabChange,
  selectedLayer,
  onSelectLayer,
  settings,
  onToggleEffect,
  onToggleText,
  sourceLabel,
  dimensions,
  activeStarterId,
  onSelectStarter,
  onUploadFile,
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

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onUploadFile(file);
      e.target.value = '';
    }
  };

  const handleSavePreset = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = presetName.trim();
    if (!trimmed) return;
    onSaveCustomPreset(trimmed);
    setPresetName('');
    setShowPresetForm(false);
  };

  return (
    <aside
      aria-label="Layers and Assets sidebar"
      className="w-full lg:w-[252px] shrink-0 flex flex-col bg-[#111114] border-b lg:border-b-0 lg:border-r border-white/[0.08] lg:h-full"
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handleFileChange}
        className="hidden"
      />

      {/* Figma-Style Layers / Assets Tab Header */}
      <div className="h-10 px-3 flex items-center gap-4 border-b border-white/[0.07] shrink-0">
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

      {/* Scrollable Sidebar Content */}
      <div className="flex-1 overflow-y-auto studio-scroll">
        {activeTab === 'layers' ? (
          <div className="divide-y divide-white/[0.07]">
            {/* Layer Tree */}
            <div className="p-2.5 space-y-0.5">
              {/* Root Artboard Frame */}
              <button
                type="button"
                onClick={() => onSelectLayer('frame')}
                className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded text-xs transition-colors cursor-pointer ${
                  selectedLayer === 'frame'
                    ? 'bg-[#FF5C35]/15 text-white'
                    : 'text-zinc-300 hover:bg-white/[0.04]'
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <Frame className="w-3.5 h-3.5 text-[#FF5C35] shrink-0" />
                  <span className="font-medium truncate">{sourceLabel}</span>
                </span>
                <span className="font-mono tabular-nums text-[10px] text-zinc-500 shrink-0">
                  {dimensions.width}×{dimensions.height}
                </span>
              </button>

              {/* Child Layer 1: Text Overlay */}
              <div
                className={`flex items-center justify-between gap-1 pl-5 pr-1.5 py-1 rounded text-xs transition-colors ${
                  selectedLayer === 'text'
                    ? 'bg-[#FF5C35]/15 text-white'
                    : 'text-zinc-300 hover:bg-white/[0.04]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectLayer('text')}
                  className="flex-1 min-w-0 flex items-center gap-2 text-left cursor-pointer"
                >
                  <Type className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                  <span
                    className={`truncate ${
                      !settings.textOverlay.enabled ? 'opacity-45 line-through' : ''
                    }`}
                  >
                    Poster Typography
                  </span>
                </button>
                <button
                  type="button"
                  onClick={onToggleText}
                  title={
                    settings.textOverlay.enabled
                      ? 'Hide text layer'
                      : 'Show text layer'
                  }
                  aria-label="Toggle text layer visibility"
                  className="p-1 text-zinc-400 hover:text-white cursor-pointer"
                >
                  {settings.textOverlay.enabled ? (
                    <Eye className="w-3.5 h-3.5" />
                  ) : (
                    <EyeOff className="w-3.5 h-3.5 text-zinc-600" />
                  )}
                </button>
              </div>

              {/* Child Layer 2: Bitmap Dither Filter */}
              <div
                className={`flex items-center justify-between gap-1 pl-5 pr-1.5 py-1 rounded text-xs transition-colors ${
                  selectedLayer === 'effect'
                    ? 'bg-[#FF5C35]/15 text-white'
                    : 'text-zinc-300 hover:bg-white/[0.04]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectLayer('effect')}
                  className="flex-1 min-w-0 flex items-center gap-2 text-left cursor-pointer"
                >
                  <Grid2x2 className="w-3.5 h-3.5 text-[#FF5C35] shrink-0" />
                  <span
                    className={`truncate ${
                      !settings.effectEnabled ? 'opacity-45 line-through' : ''
                    }`}
                  >
                    Bitmap Dither ({settings.pixelSize}px)
                  </span>
                </button>
                <button
                  type="button"
                  onClick={onToggleEffect}
                  title={
                    settings.effectEnabled
                      ? 'Hide bitmap effect'
                      : 'Show bitmap effect'
                  }
                  aria-label="Toggle bitmap effect visibility"
                  className="p-1 text-zinc-400 hover:text-white cursor-pointer"
                >
                  {settings.effectEnabled ? (
                    <Eye className="w-3.5 h-3.5" />
                  ) : (
                    <EyeOff className="w-3.5 h-3.5 text-zinc-600" />
                  )}
                </button>
              </div>

              {/* Child Layer 3: Source Image / Gradient */}
              <div
                className={`flex items-center justify-between gap-1 pl-5 pr-1.5 py-1 rounded text-xs transition-colors ${
                  selectedLayer === 'source'
                    ? 'bg-[#FF5C35]/15 text-white'
                    : 'text-zinc-300 hover:bg-white/[0.04]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectLayer('source')}
                  className="flex-1 min-w-0 flex items-center gap-2 text-left cursor-pointer"
                >
                  <ImageIcon className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                  <span className="truncate">Source Artwork</span>
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  title="Replace with image file"
                  className="px-1.5 py-0.5 text-[10px] text-zinc-400 hover:text-white cursor-pointer"
                >
                  Replace
                </button>
              </div>
            </div>

            {/* Quick Style Presets right below Layers */}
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

            {/* Starter Compositions */}
            <div className="p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-zinc-300">
                  Source Canvas
                </span>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1 text-[11px] text-[#FF5C35] hover:text-[#ff7857] transition-colors cursor-pointer"
                >
                  <ImagePlus className="w-3 h-3" />
                  <span>Upload</span>
                </button>
              </div>

              <div className="space-y-1.5">
                {STARTER_ARTWORKS.map((art) => {
                  const selected = activeStarterId === art.id;
                  return (
                    <button
                      key={art.id}
                      type="button"
                      onClick={() => onSelectStarter(art.id)}
                      className={`w-full flex items-center gap-2.5 p-1.5 rounded border text-left transition-colors cursor-pointer ${
                        selected
                          ? 'bg-[#1D1D24] border-[#FF5C35]'
                          : 'bg-[#16161B] border-white/[0.07] hover:border-white/20'
                      }`}
                    >
                      <span
                        className="w-7 h-7 rounded-xs shrink-0 border border-white/10"
                        style={{ background: art.previewGradient }}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block text-[11px] font-medium text-zinc-100 truncate">
                          {art.name}
                        </span>
                        <span className="block text-[10px] text-zinc-500 font-mono tabular-nums">
                          {art.category}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        ) : (
          <div className="divide-y divide-white/[0.07]">
            {/* Upload Custom Image */}
            <div className="p-3 space-y-2">
              <span className="block text-[11px] font-semibold text-zinc-300">
                Import Image
              </span>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full flex flex-col items-center justify-center gap-1.5 py-4 px-3 rounded border border-dashed border-white/15 bg-[#16161B] hover:border-[#FF5C35] hover:bg-[#1B1B22] transition-colors cursor-pointer"
              >
                <ImagePlus className="w-4 h-4 text-[#FF5C35]" />
                <span className="text-[11px] font-medium text-zinc-100">
                  Upload or drop image
                </span>
                <span className="text-[10px] text-zinc-500">
                  PNG, JPG, WebP, SVG · Ctrl+V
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
          </div>
        )}
      </div>
    </aside>
  );
};
