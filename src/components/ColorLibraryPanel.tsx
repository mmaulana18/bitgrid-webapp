import React, { useState } from 'react';
import { Plus, RefreshCw, Save, Trash2, X } from 'lucide-react';
import { ColorPalette, ColorThemeMood } from '../types/bitmap';
import {
  COLOR_THEME_MOODS,
  generateThemedPalette,
  normalizeHexInput,
} from '../lib/colorLibrary';

interface ColorLibraryPanelProps {
  palettes: ColorPalette[];
  activePaletteId: string;
  onSelectPalette: (palette: ColorPalette) => void;
  onSavePalette: (palette: ColorPalette) => void;
  onDeletePalette: (id: string) => void;
  onUpdateCustomPalette: (palette: ColorPalette) => void;
  compact?: boolean;
}

export const ColorLibraryPanel: React.FC<ColorLibraryPanelProps> = ({
  palettes,
  activePaletteId,
  onSelectPalette,
  onSavePalette,
  onDeletePalette,
  onUpdateCustomPalette,
  compact = false,
}) => {
  const [mood, setMood] = useState<ColorThemeMood>('brand-spectrum');
  const [builderOpen, setBuilderOpen] = useState(false);
  const [draftName, setDraftName] = useState('My Custom Palette');
  const [draftColors, setDraftColors] = useState<string[]>([
    '#FF5C35',
    '#A259FF',
    '#1ABCFE',
    '#0ACF83',
  ]);
  const [draftBg, setDraftBg] = useState('#09090B');
  const [hexInput, setHexInput] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);

  const handleGenerate = () => {
    const generated = generateThemedPalette(mood);
    onSavePalette(generated);
    onSelectPalette(generated);
  };

  const handleAddColor = () => {
    const normalized = normalizeHexInput(hexInput || '#FF5C35');
    if (!normalized) return;
    if (draftColors.length >= 8) return;
    setDraftColors((prev) => [...prev, normalized]);
    setHexInput('');
  };

  const handleSaveBuilder = (e: React.FormEvent) => {
    e.preventDefault();
    if (draftColors.length === 0) return;
    const name = draftName.trim() || 'Untitled Library';
    if (editingId) {
      const updated: ColorPalette = {
        id: editingId,
        name,
        colors: draftColors,
        background: draftBg,
        isCustom: true,
      };
      onUpdateCustomPalette(updated);
      onSelectPalette(updated);
    } else {
      const created: ColorPalette = {
        id: `lib-${Date.now()}`,
        name,
        colors: draftColors,
        background: draftBg,
        isCustom: true,
      };
      onSavePalette(created);
      onSelectPalette(created);
    }
    setBuilderOpen(false);
    setEditingId(null);
  };

  const startNewLibrary = () => {
    const current = palettes.find((p) => p.id === activePaletteId);
    setEditingId(null);
    setDraftName('Custom Library');
    setDraftColors(
      current ? [...current.colors] : ['#FF5C35', '#A259FF', '#1ABCFE', '#0ACF83']
    );
    setDraftBg(current?.background ?? '#000000');
    setBuilderOpen(true);
  };

  const startEditLibrary = (pal: ColorPalette) => {
    setEditingId(pal.id);
    setDraftName(pal.name);
    setDraftColors([...pal.colors]);
    setDraftBg(pal.background ?? '#000000');
    setBuilderOpen(true);
  };

  return (
    <div className="space-y-3">
      {/* Brand-Guided Auto Color Generator */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-medium text-zinc-300">
            Theme Generator
          </span>
          <button
            type="button"
            onClick={startNewLibrary}
            className="inline-flex items-center gap-1 text-[11px] text-zinc-400 hover:text-white transition-colors cursor-pointer"
          >
            <Plus className="w-3 h-3" />
            <span>New Library</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <select
            aria-label="Color theme direction"
            value={mood}
            onChange={(e) => setMood(e.target.value as ColorThemeMood)}
            className="flex-1 min-w-0 px-2 py-1.5 text-[11px] bg-[#18181D] border border-white/[0.09] rounded text-zinc-200 focus:outline-none focus:border-[#FF5C35]"
          >
            {COLOR_THEME_MOODS.map((m) => (
              <option key={m.id} value={m.id} className="bg-[#18181D]">
                {m.label}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={handleGenerate}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium bg-[#FF5C35] hover:bg-[#ff6d4a] text-white rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className="w-3 h-3" />
            <span>Generate</span>
          </button>
        </div>
      </div>

      {/* Custom Color Library Builder / Editor */}
      {builderOpen && (
        <form
          onSubmit={handleSaveBuilder}
          className="p-3 rounded-md bg-[#16161B] border border-white/10 space-y-2.5"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-white">
              {editingId ? 'Edit Color Library' : 'Create Color Library'}
            </span>
            <button
              type="button"
              onClick={() => {
                setBuilderOpen(false);
                setEditingId(null);
              }}
              aria-label="Close palette editor"
              className="text-zinc-500 hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <input
            type="text"
            value={draftName}
            onChange={(e) => setDraftName(e.target.value)}
            placeholder="Palette name"
            maxLength={28}
            className="w-full px-2 py-1.5 text-[11px] bg-[#111114] border border-white/10 rounded text-white focus:outline-none focus:border-[#FF5C35]"
          />

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[10px] text-zinc-400">
              <span>Swatches ({draftColors.length}/8)</span>
              <span>Click swatch to pick color</span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {draftColors.map((hex, idx) => (
                <div
                  key={`${hex}-${idx}`}
                  className="flex items-center gap-1 pl-1 pr-1 py-0.5 rounded bg-[#111114] border border-white/10"
                >
                  <input
                    type="color"
                    value={hex}
                    onChange={(e) => {
                      const next = [...draftColors];
                      next[idx] = e.target.value.toUpperCase();
                      setDraftColors(next);
                    }}
                    className="w-4 h-4 rounded-xs cursor-pointer bg-transparent border-0 p-0"
                  />
                  <span className="font-mono text-[10px] text-zinc-300">
                    {hex}
                  </span>
                  {draftColors.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setDraftColors((prev) => prev.filter((_, i) => i !== idx))
                      }
                      aria-label={`Remove color ${hex}`}
                      className="text-zinc-500 hover:text-red-400 cursor-pointer"
                    >
                      <X className="w-2.5 h-2.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Direct Hex Input to add new swatch */}
          <div className="flex items-center gap-1.5">
            <input
              type="text"
              value={hexInput}
              onChange={(e) => setHexInput(e.target.value)}
              placeholder="#FF5C35"
              maxLength={7}
              className="flex-1 min-w-0 px-2 py-1 font-mono text-[11px] bg-[#111114] border border-white/10 rounded text-white placeholder:text-zinc-600 focus:outline-none focus:border-[#FF5C35]"
            />
            <button
              type="button"
              onClick={handleAddColor}
              disabled={draftColors.length >= 8}
              className="px-2 py-1 text-[11px] font-medium bg-[#22222A] hover:bg-[#2C2C36] text-zinc-200 rounded transition-colors cursor-pointer disabled:opacity-40"
            >
              Add Hex
            </button>
          </div>

          <div className="flex items-center justify-between pt-1">
            <label className="inline-flex items-center gap-1.5 text-[11px] text-zinc-400 cursor-pointer">
              <span>Backdrop</span>
              <input
                type="color"
                value={draftBg}
                onChange={(e) => setDraftBg(e.target.value.toUpperCase())}
                className="w-4 h-4 rounded-xs cursor-pointer bg-transparent border-0 p-0"
              />
              <span className="font-mono text-[10px] text-zinc-300">
                {draftBg}
              </span>
            </label>

            <button
              type="submit"
              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium bg-[#FF5C35] hover:bg-[#ff6d4a] text-white rounded transition-colors cursor-pointer"
            >
              <Save className="w-3 h-3" />
              <span>Save</span>
            </button>
          </div>
        </form>
      )}

      {/* Saved & Built-in Color Libraries List */}
      <div className={compact ? 'space-y-1.5' : 'grid grid-cols-1 gap-1.5'}>
        {palettes.map((pal) => {
          const isActive = pal.id === activePaletteId;
          return (
            <div
              key={pal.id}
              className={`group flex items-center justify-between gap-2 px-2.5 py-1.5 rounded border transition-colors ${
                isActive
                  ? 'bg-[#1D1D25] border-[#FF5C35] text-white'
                  : 'bg-[#16161B] border-white/[0.07] text-zinc-300 hover:border-white/20'
              }`}
            >
              <button
                type="button"
                onClick={() => onSelectPalette(pal)}
                className="flex-1 min-w-0 flex items-center justify-between gap-2 text-left cursor-pointer"
              >
                <span className="text-[11px] font-medium truncate">
                  {pal.name}
                </span>
                <span className="flex items-center gap-0.5 shrink-0">
                  {pal.colors.slice(0, 6).map((hex, i) => (
                    <span
                      key={`${pal.id}-${i}`}
                      className="w-3 h-3 rounded-[2px] border border-white/15"
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </span>
              </button>

              {pal.isCustom && (
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => startEditLibrary(pal)}
                    className="text-[10px] text-zinc-400 hover:text-white px-1 cursor-pointer"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeletePalette(pal.id)}
                    aria-label={`Delete palette ${pal.name}`}
                    className="p-0.5 text-zinc-500 hover:text-red-400 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
