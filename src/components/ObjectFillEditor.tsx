import React from 'react';
import { ArrowLeftRight, Plus, RefreshCw, Sparkles, X } from 'lucide-react';
import {
  ColorPalette,
  ColorThemeMood,
  GradientStop,
  ObjectFillConfig,
  ObjectFillMode,
  Sculpt3DStyle,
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
  { id: 'sculpt-3d', label: '3D Sculpt' },
];

const SCULPT_STYLES: Array<{ id: Sculpt3DStyle; label: string }> = [
  { id: 'inflate', label: 'Inflate' },
  { id: 'bevel', label: 'Bevel' },
  { id: 'chrome', label: 'Chrome' },
  { id: 'iridescent', label: 'Iridescent' },
];

const CURATED_GRADIENTS: Array<{ name: string; colors: string[] }> = [
  { name: 'Bitgrid Prism', colors: ['#FF5C35', '#A259FF', '#1ABCFE'] },
  { name: 'Solar Flare', colors: ['#FFF3B0', '#FF5C35', '#7F1D1D'] },
  { name: 'Cyber Emerald', colors: ['#0ACF83', '#1ABCFE', '#4C1D95'] },
  { name: 'Liquid Chrome', colors: ['#181826', '#A259FF', '#FF5C35', '#FFF3E6'] },
];

const CURATED_SOLIDS = [
  '#FF5C35',
  '#A259FF',
  '#1ABCFE',
  '#0ACF83',
  '#FFD166',
  '#F4F4F6',
];

const GENERATOR_MOODS: ColorThemeMood[] = [
  'brand-spectrum',
  'electric-darkroom',
  'obsidian-coral',
  'risograph-ink',
];

function hslToHex(h: number, s: number, l: number): string {
  const hue = ((h % 360) + 360) % 360;
  const sat = Math.max(0, Math.min(100, s)) / 100;
  const lig = Math.max(0, Math.min(100, l)) / 100;
  const c = (1 - Math.abs(2 * lig - 1)) * sat;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = lig - c / 2;
  let r = 0;
  let g = 0;
  let b = 0;
  if (hue < 60) [r, g, b] = [c, x, 0];
  else if (hue < 120) [r, g, b] = [x, c, 0];
  else if (hue < 180) [r, g, b] = [0, c, x];
  else if (hue < 240) [r, g, b] = [0, x, c];
  else if (hue < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];

  const toHex = (v: number) =>
    Math.round((v + m) * 255)
      .toString(16)
      .padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
}

function generateStudioSolidColor(): string {
  const hue = Math.floor(Math.random() * 360);
  const sat = 74 + Math.floor(Math.random() * 22);
  const lig = 50 + Math.floor(Math.random() * 18);
  return hslToHex(hue, sat, lig);
}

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
    fill.mode === 'mesh' ||
    fill.mode === 'sculpt-3d';

  const applyColorsAsStops = (
    colors: string[],
    targetMode?: ObjectFillMode,
    nextAngle?: number
  ) => {
    const safe = colors.slice(0, 5);
    const stops: GradientStop[] = safe.map((color, idx) => ({
      id: `st-${Date.now()}-${idx}`,
      color: color.toUpperCase(),
      position:
        safe.length === 1 ? 0 : Math.round((idx / (safe.length - 1)) * 100),
    }));
    onChange({
      ...fill,
      mode:
        targetMode ??
        (fill.mode === 'original' || fill.mode === 'solid'
          ? 'linear'
          : fill.mode),
      angle: nextAngle ?? fill.angle,
      stops,
    });
  };

  const handleGenerateSolid = () => {
    const nextColor = generateStudioSolidColor();
    onChange({
      ...fill,
      mode: 'solid',
      solidColor: nextColor,
    });
  };

  const handleGenerateGradient = () => {
    const mood =
      GENERATOR_MOODS[Math.floor(Math.random() * GENERATOR_MOODS.length)];
    const pal = generateThemedPalette(mood);
    const stopCount = 3 + Math.floor(Math.random() * 2); // 3 or 4 stops
    const nextAngle = Math.floor(Math.random() * 24) * 15;
    applyColorsAsStops(
      pal.colors.slice(0, stopCount),
      fill.mode === 'original' || fill.mode === 'solid' ? 'linear' : fill.mode,
      nextAngle
    );
  };

  const handleApplyActivePalette = () => {
    const pal = palettes.find((p) => p.id === activePaletteId) ?? palettes[0];
    if (!pal || pal.colors.length === 0) return;

    if (fill.mode === 'solid') {
      const currIdx = pal.colors.findIndex(
        (c) => c.toUpperCase() === fill.solidColor.toUpperCase()
      );
      const nextColor = pal.colors[(currIdx + 1) % pal.colors.length];
      onChange({ ...fill, solidColor: nextColor.toUpperCase() });
    } else {
      applyColorsAsStops(pal.colors);
    }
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
          color: generateStudioSolidColor(),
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
          Object Fill, Gradient &amp; 3D
        </span>

        <div className="flex items-center gap-1">
          {fill.mode !== 'original' && (
            <button
              type="button"
              onClick={handleApplyActivePalette}
              title={
                fill.mode === 'solid'
                  ? 'Pick next color from active Color Library'
                  : 'Use colors from active Color Library'
              }
              className="px-1.5 py-0.5 text-[10px] text-zinc-400 hover:text-white bg-[#18181D] border border-white/[0.08] rounded transition-colors cursor-pointer"
            >
              Library
            </button>
          )}
          <button
            type="button"
            onClick={
              fill.mode === 'solid'
                ? handleGenerateSolid
                : handleGenerateGradient
            }
            title={
              fill.mode === 'solid'
                ? 'Generate random vibrant solid color'
                : 'Generate fresh studio gradient'
            }
            className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-medium text-white bg-[#FF5C35] hover:bg-[#ff6d4a] rounded transition-colors cursor-pointer"
          >
            <RefreshCw className="w-2.5 h-2.5" />
            <span>{fill.mode === 'solid' ? 'Gen Color' : 'Generate'}</span>
          </button>
        </div>
      </div>

      {/* Mode Selector (includes 3D Sculpt) */}
      <div className="grid grid-cols-3 gap-1">
        {FILL_MODES.map((m) => {
          const is3d = m.id === 'sculpt-3d';
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => onChange({ ...fill, mode: m.id })}
              className={`py-1 px-1.5 text-[10px] font-medium rounded border transition-colors cursor-pointer inline-flex items-center justify-center gap-1 ${
                is3d ? 'col-span-3' : ''
              } ${
                fill.mode === m.id
                  ? 'bg-[#24242D] border-[#FF5C35] text-white'
                  : 'bg-[#17171C] border-white/[0.07] text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {is3d && <Sparkles className="w-3 h-3 text-[#FF5C35]" />}
              <span>{m.label}</span>
            </button>
          );
        })}
      </div>

      {fill.mode === 'solid' && (
        <div className="space-y-2.5">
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
                  onChange({
                    ...fill,
                    solidColor: e.target.value.toUpperCase(),
                  })
                }
                className="w-4 h-4 rounded-xs cursor-pointer bg-transparent border-0 p-0"
              />
            </div>
          </div>

          <div className="grid grid-cols-6 gap-1">
            {CURATED_SOLIDS.map((hex) => (
              <button
                key={hex}
                type="button"
                title={hex}
                onClick={() => onChange({ ...fill, solidColor: hex })}
                style={{ backgroundColor: hex }}
                className={`h-5 rounded border transition-colors cursor-pointer ${
                  fill.solidColor.toUpperCase() === hex
                    ? 'border-white'
                    : 'border-white/15 hover:border-white/50'
                }`}
              />
            ))}
          </div>
        </div>
      )}

      {/* 3D Sculpt Material & Lighting Controls */}
      {fill.mode === 'sculpt-3d' && (
        <div className="space-y-3 p-2.5 rounded bg-[#141419] border border-white/[0.08]">
          <div className="space-y-1.5">
            <span className="block text-[10px] font-medium text-zinc-400">
              3D Surface Material
            </span>
            <div className="grid grid-cols-4 gap-1 p-0.5 bg-[#0F0F13] rounded">
              {SCULPT_STYLES.map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => onChange({ ...fill, sculptStyle: st.id })}
                  className={`py-1 text-[10px] font-medium rounded-xs transition-colors cursor-pointer ${
                    fill.sculptStyle === st.id
                      ? 'bg-[#FF5C35] text-white'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>
          </div>

          <NumberSliderControl
            label="3D Relief Depth"
            value={fill.depth3d}
            min={10}
            max={100}
            unit="%"
            onChange={(depth3d) => onChange({ ...fill, depth3d })}
          />

          <NumberSliderControl
            label="Specular Gloss"
            value={fill.gloss3d}
            min={0}
            max={100}
            unit="%"
            onChange={(gloss3d) => onChange({ ...fill, gloss3d })}
          />

          <div className="grid grid-cols-2 gap-2.5">
            <NumberSliderControl
              label="Light Angle"
              value={fill.angle}
              min={0}
              max={360}
              unit="°"
              onChange={(angle) => onChange({ ...fill, angle })}
            />
            <NumberSliderControl
              label="Light Height"
              value={fill.lightElevation}
              min={15}
              max={85}
              unit="°"
              onChange={(lightElevation) =>
                onChange({ ...fill, lightElevation })
              }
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
              <span>
                {fill.mode === 'sculpt-3d'
                  ? `3D Color Ramp (${fill.stops.length}/6)`
                  : `Gradient Stops (${fill.stops.length}/6)`}
              </span>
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
                    <span className="text-[9px] text-zinc-500 font-mono">
                      %
                    </span>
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
