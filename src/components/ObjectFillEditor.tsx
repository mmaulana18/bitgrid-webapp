import React from 'react';
import { ArrowLeftRight, Plus, RefreshCw, X } from 'lucide-react';
import {
  ColorPalette,
  GradientStop,
  ObjectFillConfig,
  ObjectFillMode,
} from '../types/bitmap';
import { generateThemedPalette } from '../lib/colorLibrary';
import { NumberSliderControl } from './NumberSliderControl';

interface ObjectFillEditorProps {
  fill: ObjectFillConfig;
  palettes: ColorPalette[];
  activePaletteId: string;
  onChange: (next: ObjectFillConfig) => void;
}

const FILL_MODES: Array<{ id: ObjectFillMode; label: string }> = [
  { id: 'original', label: 'Original' },
  { id: 'solid', label: 'Solid' },
  { id: 'linear', label: 'Linear' },
  { id: 'radial', label: 'Radial' },
  { id: 'conic', label: 'Conic' },
  { id: 'mesh', label: 'Mesh' },
];

const CURATED_GRADIENTS: Array<{ name: string; colors: string[] }> = [
  { name: 'Bitgrid Prism', colors: ['#FF5C35', '#A259FF', '#1ABCFE'] },
  { name: 'Solar Flare', colors: ['#FFF3B0', '#FF5C35', '#7F1D1D'] },
  { name: 'Cyber Emerald', colors: ['#0ACF83', '#1ABCFE', '#4C1D95'] },
  { name: 'Chrome Acid', colors: ['#D4FF00', '#10B981', '#09090B'] },
];

export const ObjectFillEditor: React.FC<ObjectFillEditorProps> = ({
  fill,
  palettes,
  activePaletteId,
  onChange,
}) => {
  const isGradient =
    fill.mode === 'linear' ||
    fill.mode === 'radial' ||
    fill.mode === 'conic' ||
    fill.mode === 'mesh';

  const applyColorsAsStops = (colors: string[]) => {
    const safe = colors.slice(0, 5);
    const stops: GradientStop[] = safe.map((color, idx) => ({
      id: `st-${Date.now()}-${idx}`,
      color,
      position:
        safe.length === 1 ? 0 : Math.round((idx / (safe.length - 1)) * 100),
    }));
    onChange({
      ...fill,
      mode: fill.mode === 'original' || fill.mode === 'solid' ? 'linear' : fill.mode,
      stops,
    });
  };

  const handleGenerateBrandGradient = () => {
    const pal = generateThemedPalette('brand-spectrum');
    applyColorsAsStops(pal.colors.slice(0, 4));
  };

  const handleApplyActivePalette = () => {
    const pal = palettes.find((p) => p.id === activePaletteId) ?? palettes[0];
    if (pal) applyColorsAsStops(pal.colors);
  };

  const handleReverseStops = () => {
    const reversed = fill.stops.map((s) => ({
      ...s,
      position: 100 - s.position,
    }));
    onChange({ ...fill, stops: reversed });
  };

  const handleAddStop = () => {
    if (fill.stops.length >= 6) return;
    onChange({
      ...fill,
      stops: [
        ...fill.stops,
        {
          id: `st-${Date.now()}`,
          color: '#0ACF83',
          position: 50,
        },
      ],
    });
  };

  const sortedStops = [...fill.stops].sort((a, b) => a.position - b.position);
  const previewCss =
    fill.mode === 'solid'
      ? fill.solidColor
      : `linear-gradient(90deg, ${sortedStops
          .map((s) => `${s.color} ${s.position}%`)
          .join(', ')})`;

  return (
    <div className="space-y-3 pt-2 border-t border-white/[0.06]">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-medium text-zinc-300">
          Object Fill &amp; Gradient
        </span>
        {isGradient && (
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handleApplyActivePalette}
              title="Use colors from active Color Library"
              className="px-1.5 py-0.5 text-[10px] text-zinc-400 hover:text-white bg-[#18181D] border border-white/[0.08] rounded transition-colors cursor-pointer"
            >
              From Library
            </button>
            <button
              type="button"
              onClick={handleGenerateBrandGradient}
              title="Auto-generate Bitgrid-themed gradient"
              className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-medium text-white bg-[#FF5C35] hover:bg-[#ff6d4a] rounded transition-colors cursor-pointer"
            >
              <RefreshCw className="w-2.5 h-2.5" />
              <span>Auto</span>
            </button>
          </div>
        )}
      </div>

      {/* Mode Selector */}
      <div className="grid grid-cols-3 gap-1">
        {FILL_MODES.map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => onChange({ ...fill, mode: m.id })}
            className={`py-1 px-1.5 text-[10px] font-medium rounded border transition-colors cursor-pointer ${
              fill.mode === m.id
                ? 'bg-[#24242D] border-[#FF5C35] text-white'
                : 'bg-[#17171C] border-white/[0.07] text-zinc-400 hover:text-zinc-200'
            }`}
          >
            {m.label}
          </button>
        ))}
      </div>

      {fill.mode === 'solid' && (
        <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded bg-[#18181D] border border-white/[0.08]">
          <span className="text-[11px] text-zinc-300">Solid Fill</span>
          <div className="flex items-center gap-2">
            <span className="font-mono text-[11px] text-zinc-300 uppercase">
              {fill.solidColor}
            </span>
            <input
              type="color"
              value={fill.solidColor}
              onChange={(e) =>
                onChange({ ...fill, solidColor: e.target.value.toUpperCase() })
              }
              className="w-4 h-4 rounded-xs cursor-pointer bg-transparent border-0 p-0"
            />
          </div>
        </div>
      )}

      {isGradient && (
        <div className="space-y-3">
          {/* Live Gradient Bar Preview */}
          <div
            className="h-5 w-full rounded border border-white/15"
            style={{ background: previewCss }}
          />

          {/* Quick Pro Gradient Swatches */}
          <div className="grid grid-cols-4 gap-1">
            {CURATED_GRADIENTS.map((g) => (
              <button
                key={g.name}
                type="button"
                title={g.name}
                onClick={() => applyColorsAsStops(g.colors)}
                style={{
                  background: `linear-gradient(135deg, ${g.colors.join(', ')})`,
                }}
                className="h-5 rounded border border-white/15 hover:border-white/50 transition-colors cursor-pointer"
              />
            ))}
          </div>

          {/* Gradient Stops Editor */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[10px] text-zinc-400">
              <span>Gradient Stops ({fill.stops.length}/6)</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleReverseStops}
                  title="Reverse stop positions"
                  className="inline-flex items-center gap-0.5 text-zinc-400 hover:text-white cursor-pointer"
                >
                  <ArrowLeftRight className="w-2.5 h-2.5" />
                  <span>Flip</span>
                </button>
                <button
                  type="button"
                  onClick={handleAddStop}
                  disabled={fill.stops.length >= 6}
                  className="inline-flex items-center gap-0.5 text-[#FF5C35] hover:text-[#ff7b59] disabled:opacity-30 cursor-pointer"
                >
                  <Plus className="w-2.5 h-2.5" />
                  <span>Stop</span>
                </button>
              </div>
            </div>

            <div className="space-y-1">
              {fill.stops.map((stop, idx) => (
                <div
                  key={stop.id}
                  className="flex items-center gap-1.5 px-2 py-1 rounded bg-[#16161B] border border-white/[0.07]"
                >
                  <input
                    type="color"
                    value={stop.color}
                    onChange={(e) => {
                      const next = fill.stops.map((s, i) =>
                        i === idx
                          ? { ...s, color: e.target.value.toUpperCase() }
                          : s
                      );
                      onChange({ ...fill, stops: next });
                    }}
                    className="w-4 h-4 rounded-xs cursor-pointer bg-transparent border-0 p-0 shrink-0"
                  />
                  <span className="font-mono text-[10px] text-zinc-300 uppercase flex-1">
                    {stop.color}
                  </span>
                  <div className="flex items-center bg-[#111114] border border-white/[0.08] rounded px-1">
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={stop.position}
                      aria-label={`Stop ${idx + 1} position`}
                      onChange={(e) => {
                        const val = Math.max(
                          0,
                          Math.min(100, Number(e.target.value) || 0)
                        );
                        const next = fill.stops.map((s, i) =>
                          i === idx ? { ...s, position: val } : s
                        );
                        onChange({ ...fill, stops: next });
                      }}
                      className="w-8 bg-transparent text-right font-mono tabular-nums text-[10px] text-zinc-200 focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                    />
                    <span className="text-[9px] text-zinc-500 font-mono">%</span>
                  </div>
                  {fill.stops.length > 2 && (
                    <button
                      type="button"
                      onClick={() =>
                        onChange({
                          ...fill,
                          stops: fill.stops.filter((_, i) => i !== idx),
                        })
                      }
                      aria-label="Remove gradient stop"
                      className="text-zinc-500 hover:text-red-400 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          {(fill.mode === 'linear' ||
            fill.mode === 'conic' ||
            fill.mode === 'mesh') && (
            <NumberSliderControl
              label="Gradient Angle"
              value={fill.angle}
              min={0}
              max={360}
              unit="°"
              onChange={(angle) => onChange({ ...fill, angle })}
            />
          )}

          {(fill.mode === 'radial' || fill.mode === 'conic') && (
            <div className="grid grid-cols-2 gap-2.5">
              <NumberSliderControl
                label="Center X"
                value={fill.centerX}
                min={0}
                max={100}
                unit="%"
                onChange={(centerX) => onChange({ ...fill, centerX })}
              />
              <NumberSliderControl
                label="Center Y"
                value={fill.centerY}
                min={0}
                max={100}
                unit="%"
                onChange={(centerY) => onChange({ ...fill, centerY })}
              />
            </div>
          )}

          {(fill.mode === 'radial' || fill.mode === 'mesh') && (
            <NumberSliderControl
              label="Spread Radius"
              value={fill.radius}
              min={15}
              max={150}
              unit="%"
              onChange={(radius) => onChange({ ...fill, radius })}
            />
          )}
        </div>
      )}

      {fill.mode !== 'original' && (
        <NumberSliderControl
          label="Fill Opacity"
          value={fill.opacity}
          min={0}
          max={100}
          unit="%"
          onChange={(opacity) => onChange({ ...fill, opacity })}
        />
      )}
    </div>
  );
};
