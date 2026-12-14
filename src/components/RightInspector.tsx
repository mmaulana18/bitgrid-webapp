import React, { useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  FileCode2,
  RefreshCw,
  RotateCcw,
  Search,
  Shuffle,
  X,
} from 'lucide-react';
import {
  BitmapSettings,
  CellShape,
  ColorMode,
  ColorPalette,
  ConnectionMode,
  ConnectionStyle,
  DitherAlgorithm,
  TextOverlaySettings,
  TextPlacement,
  TextRenderMode,
} from '../types/bitmap';
import { GOOGLE_FONTS_CATALOG } from '../lib/googleFonts';
import { generateThemedPalette, normalizeHexInput } from '../lib/colorLibrary';
import { NumberSliderControl } from './NumberSliderControl';
import { CustomMatrixEditor } from './CustomMatrixEditor';
import { CustomSvgEditor } from './CustomSvgEditor';
import { ColorLibraryPanel } from './ColorLibraryPanel';
import { ObjectFillEditor } from './ObjectFillEditor';

interface RightInspectorProps {
  settings: BitmapSettings;
  onChange: (patch: Partial<BitmapSettings>) => void;
  activeTextLayer: TextOverlaySettings;
  activeTextLayerName?: string;
  onTextChange: (patch: Partial<TextOverlaySettings>) => void;
  onLoadGoogleFont: (family: string, weight?: number) => Promise<void>;
  palettes: ColorPalette[];
  activeColors: string[];
  onSelectPalette: (palette: ColorPalette) => void;
  onSavePalette: (palette: ColorPalette) => void;
  onDeletePalette: (id: string) => void;
  onUpdateCustomPalette: (palette: ColorPalette) => void;
  onCopySvg: () => Promise<boolean>;
  onExportSvg: () => void;
  onExportPng: () => void;
  focusedSection: 'effect' | 'color' | 'text';
}

const ALGORITHMS: Array<{ id: DitherAlgorithm; label: string }> = [
  { id: 'bayer8', label: 'Bayer 8×8' },
  { id: 'bayer4', label: 'Bayer 4×4' },
  { id: 'bayer2', label: 'Bayer 2×2' },
  { id: 'atkinson', label: 'Atkinson' },
  { id: 'floyd-steinberg', label: 'Floyd–Steinberg' },
  { id: 'halftone', label: 'Halftone' },
  { id: 'scanline', label: 'Scanline' },
  { id: 'stipple', label: 'Stipple' },
  { id: 'custom-matrix', label: 'Custom Matrix' },
];

const CELL_SHAPES: Array<{ id: CellShape; label: string }> = [
  { id: 'square', label: 'Square' },
  { id: 'circle', label: 'Circle' },
  { id: 'diamond', label: 'Diamond' },
  { id: 'cross', label: 'Cross' },
  { id: 'triangle', label: 'Triangle' },
  { id: 'hexagon', label: 'Hexagon' },
  { id: 'slash', label: 'Slash' },
  { id: 'star', label: 'Star' },
  { id: 'custom-svg', label: 'Custom SVG' },
];

const CONNECTION_MODES: Array<{ id: ConnectionMode; label: string }> = [
  { id: 'none', label: 'Off' },
  { id: 'nearest', label: 'Nearest' },
  { id: 'angle', label: 'By Angle' },
  { id: 'organic', label: 'Organic' },
];

const CONNECTION_STYLES: Array<{ id: ConnectionStyle; label: string }> = [
  { id: 'metaball', label: 'Metaball' },
  { id: 'ribbon', label: 'Ribbon' },
  { id: 'circuit', label: 'Circuit' },
];

const QUICK_ANGLES = [0, 45, 90, 135];

const COLOR_MODES: Array<{ id: ColorMode; label: string }> = [
  { id: 'vivid', label: 'Vivid' },
  { id: 'original', label: 'Original' },
  { id: 'rgb-channel', label: 'RGB Split' },
  { id: 'duotone', label: 'Duotone' },
  { id: 'palette', label: 'Library' },
];

const PLACEMENTS: Array<{ id: TextPlacement; label: string }> = [
  { id: 'bottom-left', label: 'Bottom Left' },
  { id: 'top-left', label: 'Top Left' },
  { id: 'center', label: 'Center' },
  { id: 'bottom-center', label: 'Bottom Center' },
];

const TEXT_MODES: Array<{ id: TextRenderMode; label: string }> = [
  { id: 'roughened', label: 'Rough Ink' },
  { id: 'crisp', label: 'Crisp' },
  { id: 'dithered', label: 'Dithered' },
];

const FONT_WEIGHTS = [400, 500, 600, 700, 800];

interface HexColorFieldProps {
  label: string;
  value: string;
  disabled?: boolean;
  onChange: (hex: string) => void;
}

const HexColorField: React.FC<HexColorFieldProps> = ({
  label,
  value,
  disabled = false,
  onChange,
}) => {
  const [draft, setDraft] = useState(value);

  React.useEffect(() => {
    setDraft(value);
  }, [value]);

  const commit = () => {
    const normalized = normalizeHexInput(draft);
    if (normalized) {
      onChange(normalized);
      setDraft(normalized);
    } else {
      setDraft(value);
    }
  };

  return (
    <div
      className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded bg-[#18181D] border border-white/[0.08] ${
        disabled ? 'opacity-40 pointer-events-none' : ''
      }`}
    >
      <span className="text-[11px] text-zinc-300 truncate">{label}</span>
      <div className="flex items-center gap-1.5 shrink-0">
        <input
          type="text"
          value={draft}
          disabled={disabled}
          maxLength={7}
          aria-label={`${label} hex color`}
          onChange={(e) => {
            setDraft(e.target.value);
            const norm = normalizeHexInput(e.target.value);
            if (norm) onChange(norm);
          }}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              commit();
              e.currentTarget.blur();
            }
          }}
          className="w-16 bg-transparent text-right font-mono text-[11px] text-zinc-200 uppercase focus:outline-none"
        />
        <input
          type="color"
          value={value}
          disabled={disabled}
          onChange={(e) => onChange(e.target.value.toUpperCase())}
          className="w-4 h-4 rounded-xs cursor-pointer bg-transparent border-0 p-0"
        />
      </div>
    </div>
  );
};

export const RightInspector: React.FC<RightInspectorProps> = ({
  settings,
  onChange,
  activeTextLayer,
  activeTextLayerName,
  onTextChange,
  onLoadGoogleFont,
  palettes,
  activeColors,
  onSelectPalette,
  onSavePalette,
  onDeletePalette,
  onUpdateCustomPalette,
  onCopySvg,
  onExportSvg,
  onExportPng,
  focusedSection,
}) => {
  const [openSections, setOpenSections] = useState({
    object: true,
    algorithm: true,
    shape: true,
    color: true,
    typography: true,
  });
  const [fontSearch, setFontSearch] = useState('');
  const [fontCategory, setFontCategory] = useState<string>('All');
  const [fontLoading, setFontLoading] = useState(false);
  const [copiedSvg, setCopiedSvg] = useState(false);

  React.useEffect(() => {
    if (focusedSection === 'text') {
      setOpenSections((prev) => ({ ...prev, typography: true }));
    } else if (focusedSection === 'effect') {
      setOpenSections((prev) => ({
        ...prev,
        object: true,
        algorithm: true,
        shape: true,
      }));
    } else if (focusedSection === 'color') {
      setOpenSections((prev) => ({ ...prev, color: true }));
    }
  }, [focusedSection]);

  const toggleSection = (key: keyof typeof openSections) => {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const filteredFonts = useMemo(() => {
    const q = fontSearch.trim().toLowerCase();
    return GOOGLE_FONTS_CATALOG.filter((f) => {
      const catOk = fontCategory === 'All' || f.category === fontCategory;
      const qOk = !q || f.family.toLowerCase().includes(q);
      return catOk && qOk;
    });
  }, [fontSearch, fontCategory]);

  const handleSelectFont = async (family: string) => {
    setFontLoading(true);
    onTextChange({ fontFamily: family });
    await onLoadGoogleFont(family, activeTextLayer.fontWeight);
    setFontLoading(false);
  };

  const handleLoadCustomFontSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = fontSearch.trim();
    if (!trimmed) return;
    await handleSelectFont(trimmed);
  };

  const handleCopySvgClick = async () => {
    const ok = await onCopySvg();
    if (ok) {
      setCopiedSvg(true);
      window.setTimeout(() => setCopiedSvg(false), 1800);
    }
  };

  return (
    <aside
      aria-label="Design properties inspector"
      className="w-full lg:w-[324px] shrink-0 flex flex-col bg-[#111114] border-t lg:border-t-0 lg:border-l border-white/[0.08] lg:h-full"
    >
      {/* Inspector Header */}
      <div className="h-10 px-4 flex items-center justify-between border-b border-white/[0.07] shrink-0">
        <span className="text-xs font-semibold text-white">Design</span>
        <span className="font-mono tabular-nums text-[10px] text-zinc-500">
          {settings.algorithm} · {settings.pixelSize}px
        </span>
      </div>

      {/* Scrollable Figma Property Sections */}
      <div className="flex-1 overflow-y-auto studio-scroll divide-y divide-white/[0.07]">
        {/* Section 0: Object, Pre-Effect & Gradient Fill */}
        <div>
          <button
            type="button"
            onClick={() => toggleSection('object')}
            className="w-full px-4 py-2.5 flex items-center justify-between text-xs font-semibold text-zinc-200 hover:bg-white/[0.02] transition-colors cursor-pointer"
          >
            <span>Object, Gradient &amp; Pre-Effect</span>
            {openSections.object ? (
              <ChevronDown className="w-3.5 h-3.5 text-zinc-500" />
            ) : (
              <ChevronRight className="w-3.5 h-3.5 text-zinc-500" />
            )}
          </button>

          {openSections.object && (
            <div className="px-4 pb-4 space-y-3.5">
              <div className="space-y-1.5">
                <span className="block text-[11px] text-zinc-400">
                  Drive Dither By
                </span>
                <div className="grid grid-cols-2 gap-1 p-0.5 bg-[#18181D] rounded">
                  {(
                    [
                      { id: 'luminance', label: 'Photo / Gradient' },
                      { id: 'alpha', label: 'Shape Alpha (Logo)' },
                    ] as const
                  ).map((mode) => (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => onChange({ driveMode: mode.id })}
                      className={`py-1 px-1.5 text-[10px] font-medium rounded-xs transition-colors truncate cursor-pointer ${
                        settings.driveMode === mode.id
                          ? 'bg-[#2B2B35] text-white'
                          : 'text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      {mode.label}
                    </button>
                  ))}
                </div>
              </div>

              <NumberSliderControl
                label="Pre-Blur (Feather)"
                value={settings.preBlur}
                min={0}
                max={80}
                unit="px"
                onChange={(preBlur) => onChange({ preBlur })}
              />

              <NumberSliderControl
                label="Object Scale"
                value={settings.objectScale}
                min={25}
                max={150}
                unit="%"
                onChange={(objectScale) => onChange({ objectScale })}
              />

              <div className="space-y-1.5">
                <span className="block text-[11px] text-zinc-400">
                  Knockout Solid Background
                </span>
                <div className="grid grid-cols-3 gap-1 p-0.5 bg-[#18181D] rounded">
                  {(
                    [
                      { id: 'none', label: 'Off' },
                      { id: 'white', label: 'White BG' },
                      { id: 'black', label: 'Black BG' },
                    ] as const
                  ).map((ko) => (
                    <button
                      key={ko.id}
                      type="button"
                      onClick={() => onChange({ knockoutBg: ko.id })}
                      className={`py-1 text-[10px] font-medium rounded-xs transition-colors truncate cursor-pointer ${
                        settings.knockoutBg === ko.id
                          ? 'bg-[#2B2B35] text-white'
                          : 'text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      {ko.label}
                    </button>
                  ))}
                </div>
              </div>

              {settings.knockoutBg !== 'none' && (
                <NumberSliderControl
                  label="Knockout Tolerance"
                  value={settings.knockoutTolerance}
                  min={5}
                  max={80}
                  unit="%"
                  onChange={(knockoutTolerance) =>
                    onChange({ knockoutTolerance })
                  }
                />
              )}

              {/* Pro Flat Object -> Solid / Linear / Radial / Conic / Mesh Gradient */}
              <ObjectFillEditor
                fill={settings.objectFill}
                palettes={palettes}
                activePaletteId={settings.activePaletteId}
                onChange={(objectFill) => onChange({ objectFill })}
              />
            </div>
          )}
        </div>

        {/* Section 1: Algorithm & Pixel Grid */}
        <div>
          <button
            type="button"
            onClick={() => toggleSection('algorithm')}
            className="w-full px-4 py-2.5 flex items-center justify-between text-xs font-semibold text-zinc-200 hover:bg-white/[0.02] transition-colors cursor-pointer"
          >
            <span>Algorithm &amp; Pixel Grid</span>
            {openSections.algorithm ? (
              <ChevronDown className="w-3.5 h-3.5 text-zinc-500" />
            ) : (
              <ChevronRight className="w-3.5 h-3.5 text-zinc-500" />
            )}
          </button>

          {openSections.algorithm && (
            <div className="px-4 pb-4 space-y-3.5">
              <div className="grid grid-cols-3 gap-1">
                {ALGORITHMS.map((algo) => {
                  const selected = settings.algorithm === algo.id;
                  return (
                    <button
                      key={algo.id}
                      type="button"
                      onClick={() => onChange({ algorithm: algo.id })}
                      className={`px-2 py-1.5 text-[11px] font-medium rounded border transition-colors truncate cursor-pointer ${
                        selected
                          ? 'bg-[#24242D] border-[#FF5C35] text-white'
                          : 'bg-[#17171C] border-white/[0.07] text-zinc-400 hover:text-zinc-200 hover:border-white/15'
                      }`}
                    >
                      {algo.label}
                    </button>
                  );
                })}
              </div>

              {settings.algorithm === 'custom-matrix' && (
                <CustomMatrixEditor
                  matrix={settings.customMatrix}
                  onChange={(customMatrix) => onChange({ customMatrix })}
                />
              )}

              <NumberSliderControl
                label="Pixel Size"
                value={settings.pixelSize}
                min={2}
                max={40}
                unit="px"
                onChange={(pixelSize) => onChange({ pixelSize })}
              />

              <NumberSliderControl
                label="Grid Gap"
                value={settings.cellGap}
                min={0}
                max={60}
                unit="%"
                onChange={(cellGap) => onChange({ cellGap })}
              />

              <NumberSliderControl
                label="Luminance Scale"
                value={settings.sizeModulation}
                min={0}
                max={100}
                unit="%"
                onChange={(sizeModulation) => onChange({ sizeModulation })}
              />
            </div>
          )}
        </div>

        {/* Section 2: Cell Shape, Roundness & Connected Bridges */}
        <div>
          <button
            type="button"
            onClick={() => toggleSection('shape')}
            className="w-full px-4 py-2.5 flex items-center justify-between text-xs font-semibold text-zinc-200 hover:bg-white/[0.02] transition-colors cursor-pointer"
          >
            <span>Cell Shape &amp; Connected Grid</span>
            {openSections.shape ? (
              <ChevronDown className="w-3.5 h-3.5 text-zinc-500" />
            ) : (
              <ChevronRight className="w-3.5 h-3.5 text-zinc-500" />
            )}
          </button>

          {openSections.shape && (
            <div className="px-4 pb-4 space-y-3.5">
              <div className="grid grid-cols-3 gap-1">
                {CELL_SHAPES.map((shape) => {
                  const selected = settings.cellShape === shape.id;
                  return (
                    <button
                      key={shape.id}
                      type="button"
                      onClick={() => onChange({ cellShape: shape.id })}
                      className={`px-2 py-1.5 text-[11px] font-medium rounded border transition-colors truncate cursor-pointer ${
                        selected
                          ? 'bg-[#24242D] border-[#FF5C35] text-white'
                          : 'bg-[#17171C] border-white/[0.07] text-zinc-400 hover:text-zinc-200 hover:border-white/15'
                      }`}
                    >
                      {shape.label}
                    </button>
                  );
                })}
              </div>

              {settings.cellShape === 'custom-svg' && (
                <CustomSvgEditor
                  value={settings.customSvgCell}
                  onChange={(customSvgCell) => onChange({ customSvgCell })}
                />
              )}

              {settings.cellShape === 'square' && (
                <NumberSliderControl
                  label="Corner Roundness"
                  value={settings.cellRoundness}
                  min={0}
                  max={50}
                  unit="%"
                  onChange={(cellRoundness) => onChange({ cellRoundness })}
                />
              )}

              <NumberSliderControl
                label="Cell Rotation"
                value={settings.cellRotation}
                min={0}
                max={360}
                unit="°"
                onChange={(cellRotation) => onChange({ cellRotation })}
              />

              {/* Universal Proximity-Only Grid Connection Explorer */}
              <div className="space-y-3 pt-2.5 border-t border-white/[0.06]">
                <div className="space-y-1.5">
                  <span className="block text-[11px] font-medium text-zinc-300">
                    Connect Nearby Grid Cells
                  </span>
                  <div className="grid grid-cols-4 gap-1 p-0.5 bg-[#18181D] rounded">
                    {CONNECTION_MODES.map((cm) => (
                      <button
                        key={cm.id}
                        type="button"
                        onClick={() => onChange({ connectionMode: cm.id })}
                        className={`py-1 text-[10px] font-medium rounded-xs transition-colors cursor-pointer ${
                          settings.connectionMode === cm.id
                            ? 'bg-[#FF5C35] text-white'
                            : 'text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        {cm.label}
                      </button>
                    ))}
                  </div>
                </div>

                {settings.connectionMode !== 'none' && (
                  <div className="space-y-3">
                    <div className="space-y-1.5">
                      <span className="block text-[10px] text-zinc-400">
                        Connector Style
                      </span>
                      <div className="grid grid-cols-3 gap-1 p-0.5 bg-[#18181D] rounded">
                        {CONNECTION_STYLES.map((st) => (
                          <button
                            key={st.id}
                            type="button"
                            onClick={() =>
                              onChange({ connectionStyle: st.id })
                            }
                            className={`py-1 text-[10px] font-medium rounded-xs transition-colors cursor-pointer ${
                              settings.connectionStyle === st.id
                                ? 'bg-[#2B2B35] text-white'
                                : 'text-zinc-400 hover:text-zinc-200'
                            }`}
                          >
                            {st.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <NumberSliderControl
                      label="Max Reach (Nearest)"
                      value={settings.connectionRadius}
                      min={1}
                      max={2.8}
                      step={0.05}
                      unit="×"
                      onChange={(connectionRadius) =>
                        onChange({ connectionRadius })
                      }
                    />

                    <NumberSliderControl
                      label="Max Links / Cell"
                      value={settings.connectionMaxLinks}
                      min={1}
                      max={6}
                      onChange={(connectionMaxLinks) =>
                        onChange({ connectionMaxLinks })
                      }
                    />

                    {settings.connectionMode === 'angle' && (
                      <div className="space-y-2">
                        <NumberSliderControl
                          label="Connection Angle"
                          value={settings.connectionAngle}
                          min={0}
                          max={180}
                          unit="°"
                          onChange={(connectionAngle) =>
                            onChange({ connectionAngle })
                          }
                        />
                        <div className="grid grid-cols-4 gap-1">
                          {QUICK_ANGLES.map((deg) => (
                            <button
                              key={deg}
                              type="button"
                              onClick={() =>
                                onChange({ connectionAngle: deg })
                              }
                              className={`py-1 font-mono tabular-nums text-[10px] rounded border transition-colors cursor-pointer ${
                                settings.connectionAngle === deg
                                  ? 'bg-[#25252F] border-[#FF5C35] text-white'
                                  : 'bg-[#17171C] border-white/[0.07] text-zinc-400 hover:text-zinc-200'
                              }`}
                            >
                              {deg}°
                            </button>
                          ))}
                        </div>
                        <NumberSliderControl
                          label="Angle Tolerance"
                          value={settings.connectionAngleSpread}
                          min={12}
                          max={90}
                          unit="°"
                          onChange={(connectionAngleSpread) =>
                            onChange({ connectionAngleSpread })
                          }
                        />
                      </div>
                    )}

                    <NumberSliderControl
                      label="Bridge Thickness"
                      value={settings.connectionStrength}
                      min={10}
                      max={100}
                      unit="%"
                      onChange={(connectionStrength) =>
                        onChange({ connectionStrength })
                      }
                    />
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Section 3: Color, Library & Pro Tone Grading */}
        <div>
          <button
            type="button"
            onClick={() => toggleSection('color')}
            className="w-full px-4 py-2.5 flex items-center justify-between text-xs font-semibold text-zinc-200 hover:bg-white/[0.02] transition-colors cursor-pointer"
          >
            <span>Color &amp; Tone</span>
            {openSections.color ? (
              <ChevronDown className="w-3.5 h-3.5 text-zinc-500" />
            ) : (
              <ChevronRight className="w-3.5 h-3.5 text-zinc-500" />
            )}
          </button>

          {openSections.color && (
            <div className="px-4 pb-4 space-y-3.5">
              <div className="grid grid-cols-5 gap-1 p-0.5 bg-[#18181D] rounded">
                {COLOR_MODES.map((mode) => {
                  const selected = settings.colorMode === mode.id;
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => onChange({ colorMode: mode.id })}
                      className={`py-1 text-[10px] font-medium rounded-xs transition-colors truncate cursor-pointer ${
                        selected
                          ? 'bg-[#2B2B35] text-white'
                          : 'text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      {mode.label}
                    </button>
                  );
                })}
              </div>

              {settings.colorMode === 'palette' && (
                <ColorLibraryPanel
                  palettes={palettes}
                  activePaletteId={settings.activePaletteId}
                  onSelectPalette={onSelectPalette}
                  onSavePalette={onSavePalette}
                  onDeletePalette={onDeletePalette}
                  onUpdateCustomPalette={onUpdateCustomPalette}
                />
              )}

              <div className="space-y-2">
                {settings.colorMode === 'duotone' && (
                  <HexColorField
                    label="Pixel Ink"
                    value={settings.foregroundColor}
                    onChange={(foregroundColor) =>
                      onChange({ foregroundColor })
                    }
                  />
                )}

                <HexColorField
                  label="Backdrop"
                  value={settings.backgroundColor}
                  disabled={settings.transparentBg}
                  onChange={(backgroundColor) => onChange({ backgroundColor })}
                />
              </div>

              {/* Strict Max 5 Colors Output Lock with Full Per-Color Customization */}
              <div className="p-2.5 rounded bg-[#141419] border border-white/[0.08] space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-zinc-200 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={settings.maxColorsEnabled}
                      onChange={(e) =>
                        onChange({ maxColorsEnabled: e.target.checked })
                      }
                      className="w-3.5 h-3.5 rounded accent-[#FF5C35] cursor-pointer"
                    />
                    <span>Fix Max 5 Colors</span>
                  </label>
                  <span className="font-mono tabular-nums text-[10px] text-zinc-400">
                    {activeColors.length}{' '}
                    {activeColors.length === 1 ? 'color' : 'colors'}
                  </span>
                </div>

                {settings.maxColorsEnabled && (
                  <div className="space-y-2.5">
                    <div className="grid grid-cols-4 gap-1">
                      {[2, 3, 4, 5].map((cap) => (
                        <button
                          key={cap}
                          type="button"
                          onClick={() => onChange({ maxColors: cap })}
                          className={`py-0.5 font-mono tabular-nums text-[10px] rounded border transition-colors cursor-pointer ${
                            settings.maxColors === cap
                              ? 'bg-[#25252F] border-[#FF5C35] text-white'
                              : 'bg-[#17171C] border-white/[0.07] text-zinc-400 hover:text-zinc-200'
                          }`}
                        >
                          Max {cap}
                        </button>
                      ))}
                    </div>

                    {activeColors.length > 0 && (
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-1 text-[10px]">
                          <span className="text-zinc-400">
                            Customize Output Colors
                          </span>
                          <div className="flex items-center gap-1">
                            {activeColors.length > 1 && (
                              <button
                                type="button"
                                title="Rotate colors across slots"
                                onClick={() => {
                                  const curr = activeColors.slice(
                                    0,
                                    settings.maxColors
                                  );
                                  const rotated = [
                                    curr[curr.length - 1],
                                    ...curr.slice(0, -1),
                                  ];
                                  onChange({ maxColorOverrides: rotated });
                                }}
                                className="inline-flex items-center gap-0.5 px-1.5 py-0.5 text-zinc-400 hover:text-white bg-[#1A1A21] border border-white/[0.08] rounded transition-colors cursor-pointer"
                              >
                                <Shuffle className="w-2.5 h-2.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              title="Generate custom studio palette for these slots"
                              onClick={() => {
                                const moods = [
                                  'brand-spectrum',
                                  'electric-darkroom',
                                  'obsidian-coral',
                                  'risograph-ink',
                                ] as const;
                                const pal = generateThemedPalette(
                                  moods[Math.floor(Math.random() * moods.length)]
                                );
                                const slotCount = Math.min(
                                  settings.maxColors,
                                  Math.max(2, activeColors.length)
                                );
                                onChange({
                                  maxColorOverrides: pal.colors
                                    .slice(0, slotCount)
                                    .map((c) => c.toUpperCase()),
                                });
                              }}
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 font-medium text-white bg-[#FF5C35] hover:bg-[#ff6d4a] rounded transition-colors cursor-pointer"
                            >
                              <RefreshCw className="w-2.5 h-2.5" />
                              <span>Gen</span>
                            </button>
                            {settings.maxColorOverrides.some(Boolean) && (
                              <button
                                type="button"
                                title="Reset all slots to automatic colors"
                                onClick={() =>
                                  onChange({ maxColorOverrides: [] })
                                }
                                className="inline-flex items-center gap-0.5 px-1.5 py-0.5 text-zinc-400 hover:text-white bg-[#1A1A21] border border-white/[0.08] rounded transition-colors cursor-pointer"
                              >
                                <RotateCcw className="w-2.5 h-2.5" />
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="space-y-1">
                          {activeColors
                            .slice(0, settings.maxColors)
                            .map((hex, slotIdx) => {
                              const isCustom = Boolean(
                                settings.maxColorOverrides[slotIdx]
                              );
                              const updateSlot = (nextHex: string | null) => {
                                const next = Array.from(
                                  {
                                    length: Math.max(
                                      settings.maxColorOverrides.length,
                                      slotIdx + 1
                                    ),
                                  },
                                  (_, i) => settings.maxColorOverrides[i] ?? null
                                );
                                next[slotIdx] = nextHex;
                                onChange({ maxColorOverrides: next });
                              };

                              return (
                                <div
                                  key={`slot-${slotIdx}`}
                                  className="flex items-center gap-1.5 px-2 py-1 rounded bg-[#18181D] border border-white/[0.08]"
                                >
                                  <span className="font-mono tabular-nums text-[10px] text-zinc-500 w-3 shrink-0">
                                    {slotIdx + 1}
                                  </span>
                                  <input
                                    type="color"
                                    value={hex}
                                    aria-label={`Color slot ${slotIdx + 1}`}
                                    onChange={(e) =>
                                      updateSlot(e.target.value.toUpperCase())
                                    }
                                    className="w-4 h-4 rounded-xs cursor-pointer bg-transparent border-0 p-0 shrink-0"
                                  />
                                  <input
                                    type="text"
                                    defaultValue={hex}
                                    key={`${slotIdx}-${hex}`}
                                    maxLength={7}
                                    aria-label={`Color slot ${slotIdx + 1} hex`}
                                    onBlur={(e) => {
                                      const norm = normalizeHexInput(
                                        e.target.value
                                      );
                                      if (norm && norm !== hex) {
                                        updateSlot(norm);
                                      } else {
                                        e.target.value = hex;
                                      }
                                    }}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') {
                                        const norm = normalizeHexInput(
                                          e.currentTarget.value
                                        );
                                        if (norm) updateSlot(norm);
                                        e.currentTarget.blur();
                                      }
                                    }}
                                    className="flex-1 min-w-0 bg-transparent font-mono text-[11px] text-zinc-200 uppercase focus:outline-none"
                                  />
                                  {isCustom ? (
                                    <button
                                      type="button"
                                      title="Revert slot to auto color"
                                      onClick={() => updateSlot(null)}
                                      className="p-0.5 text-zinc-500 hover:text-white cursor-pointer"
                                    >
                                      <X className="w-3 h-3" />
                                    </button>
                                  ) : (
                                    <span className="text-[9px] text-zinc-500 font-mono">
                                      Auto
                                    </span>
                                  )}
                                </div>
                              );
                            })}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="flex items-center gap-4">
                <label className="inline-flex items-center gap-1.5 text-[11px] text-zinc-300 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={settings.transparentBg}
                    onChange={(e) =>
                      onChange({ transparentBg: e.target.checked })
                    }
                    className="w-3.5 h-3.5 rounded accent-[#FF5C35] cursor-pointer"
                  />
                  <span>Transparent BG</span>
                </label>

                <label className="inline-flex items-center gap-1.5 text-[11px] text-zinc-300 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={settings.invert}
                    onChange={(e) => onChange({ invert: e.target.checked })}
                    className="w-3.5 h-3.5 rounded accent-[#FF5C35] cursor-pointer"
                  />
                  <span>Invert Tone</span>
                </label>
              </div>

              <div className="space-y-3 pt-1 border-t border-white/[0.06]">
                <NumberSliderControl
                  label="Contrast"
                  value={settings.contrast}
                  min={-100}
                  max={100}
                  onChange={(contrast) => onChange({ contrast })}
                />
                <NumberSliderControl
                  label="Brightness"
                  value={settings.brightness}
                  min={-100}
                  max={100}
                  onChange={(brightness) => onChange({ brightness })}
                />
                <NumberSliderControl
                  label="Threshold"
                  value={settings.threshold}
                  min={5}
                  max={95}
                  unit="%"
                  onChange={(threshold) => onChange({ threshold })}
                />
                {settings.colorMode !== 'duotone' && (
                  <>
                    <NumberSliderControl
                      label="Saturation"
                      value={settings.saturation}
                      min={-100}
                      max={100}
                      onChange={(saturation) => onChange({ saturation })}
                    />
                    <NumberSliderControl
                      label="Hue Shift"
                      value={settings.hueShift}
                      min={-180}
                      max={180}
                      unit="°"
                      onChange={(hueShift) => onChange({ hueShift })}
                    />
                    <NumberSliderControl
                      label="Temperature"
                      value={settings.temperature}
                      min={-100}
                      max={100}
                      onChange={(temperature) => onChange({ temperature })}
                    />
                  </>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Section 4: Google Fonts Typography (Bound to Active Text Layer) */}
        <div>
          <button
            type="button"
            onClick={() => toggleSection('typography')}
            className="w-full px-4 py-2.5 flex items-center justify-between text-xs font-semibold text-zinc-200 hover:bg-white/[0.02] transition-colors cursor-pointer"
          >
            <span className="truncate">
              Typography
              {activeTextLayerName ? ` · ${activeTextLayerName}` : ''}
            </span>
            {openSections.typography ? (
              <ChevronDown className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
            ) : (
              <ChevronRight className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
            )}
          </button>

          {openSections.typography && (
            <div className="px-4 pb-4 space-y-3.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] text-zinc-400">
                  Show text layer
                </span>
                <label className="inline-flex items-center gap-1.5 text-[11px] text-zinc-200 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={activeTextLayer.enabled}
                    onChange={(e) =>
                      onTextChange({ enabled: e.target.checked })
                    }
                    className="w-3.5 h-3.5 rounded accent-[#FF5C35] cursor-pointer"
                  />
                  <span>Visible</span>
                </label>
              </div>

              <textarea
                rows={3}
                value={activeTextLayer.content}
                disabled={!activeTextLayer.enabled}
                onChange={(e) => onTextChange({ content: e.target.value })}
                placeholder="Type poster headline..."
                className="w-full px-2.5 py-2 text-xs leading-relaxed bg-[#18181D] border border-white/10 rounded text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#FF5C35] disabled:opacity-40 resize-none"
              />

              {/* Google Font Picker & Custom Loader */}
              <div
                className={`space-y-2 ${
                  !activeTextLayer.enabled
                    ? 'opacity-40 pointer-events-none'
                    : ''
                }`}
              >
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-zinc-300 font-medium">Font Family</span>
                  <span className="text-[10px] text-zinc-400 truncate max-w-[160px]">
                    {fontLoading
                      ? 'Loading font...'
                      : activeTextLayer.fontFamily}
                  </span>
                </div>

                <form
                  onSubmit={handleLoadCustomFontSubmit}
                  className="flex items-center gap-1.5"
                >
                  <div className="relative flex-1 min-w-0">
                    <Search className="w-3 h-3 text-zinc-500 absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={fontSearch}
                      onChange={(e) => setFontSearch(e.target.value)}
                      placeholder="Search or type any Google Font..."
                      className="w-full pl-6 pr-2 py-1.5 text-[11px] bg-[#18181D] border border-white/10 rounded text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#FF5C35]"
                    />
                  </div>
                  <button
                    type="submit"
                    className="px-2 py-1.5 text-[11px] font-medium bg-[#22222A] hover:bg-[#2E2E39] text-zinc-200 rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Load
                  </button>
                </form>

                {/* Category Filter Tabs */}
                <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
                  {['All', 'Sans', 'Display', 'Pixel', 'Mono', 'Serif'].map(
                    (cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setFontCategory(cat)}
                        className={`px-2 py-0.5 text-[10px] font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                          fontCategory === cat
                            ? 'bg-[#2A2A34] text-white'
                            : 'text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        {cat}
                      </button>
                    )
                  )}
                </div>

                {/* Scrollable Google Fonts List */}
                <div className="max-h-36 overflow-y-auto studio-scroll rounded border border-white/[0.08] bg-[#16161B] divide-y divide-white/[0.05]">
                  {filteredFonts.map((font) => {
                    const isSelected =
                      activeTextLayer.fontFamily.toLowerCase() ===
                      font.family.toLowerCase();
                    return (
                      <button
                        key={font.family}
                        type="button"
                        onClick={() => handleSelectFont(font.family)}
                        className={`w-full px-2.5 py-1.5 flex items-center justify-between gap-2 text-left text-[11px] transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-[#FF5C35]/15 text-white font-medium'
                            : 'text-zinc-300 hover:bg-white/[0.04]'
                        }`}
                      >
                        <span className="truncate">{font.family}</span>
                        <span className="text-[10px] text-zinc-500 shrink-0">
                          {font.category}
                        </span>
                      </button>
                    );
                  })}
                  {filteredFonts.length === 0 && (
                    <div className="p-2.5 text-[11px] text-zinc-400">
                      Press <span className="text-white font-medium">Load</span>{' '}
                      to fetch &quot;{fontSearch}&quot; directly from Google Fonts.
                    </div>
                  )}
                </div>

                {/* Weight Selector */}
                <div className="grid grid-cols-5 gap-1 pt-1">
                  {FONT_WEIGHTS.map((w) => (
                    <button
                      key={w}
                      type="button"
                      onClick={() => {
                        onTextChange({ fontWeight: w });
                        onLoadGoogleFont(activeTextLayer.fontFamily, w);
                      }}
                      className={`py-1 font-mono text-[10px] rounded border transition-colors cursor-pointer ${
                        activeTextLayer.fontWeight === w
                          ? 'bg-[#25252F] border-[#FF5C35] text-white'
                          : 'bg-[#17171C] border-white/[0.07] text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      {w}
                    </button>
                  ))}
                </div>
              </div>

              <NumberSliderControl
                label="Font Size"
                value={activeTextLayer.fontSize}
                min={3}
                max={22}
                step={0.5}
                unit="%"
                disabled={!activeTextLayer.enabled}
                onChange={(fontSize) => onTextChange({ fontSize })}
              />

              <NumberSliderControl
                label="Line Height"
                value={activeTextLayer.lineHeight}
                min={0.8}
                max={1.8}
                step={0.02}
                disabled={!activeTextLayer.enabled}
                onChange={(lineHeight) => onTextChange({ lineHeight })}
              />

              <NumberSliderControl
                label="Letter Spacing"
                value={activeTextLayer.letterSpacing}
                min={-6}
                max={20}
                step={0.5}
                unit="px"
                disabled={!activeTextLayer.enabled}
                onChange={(letterSpacing) => onTextChange({ letterSpacing })}
              />

              <div className="space-y-1.5">
                <span className="block text-[11px] text-zinc-400">
                  Edge Style
                </span>
                <div className="grid grid-cols-3 gap-1 p-0.5 bg-[#18181D] rounded">
                  {TEXT_MODES.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      disabled={!activeTextLayer.enabled}
                      onClick={() => onTextChange({ renderMode: m.id })}
                      className={`py-1 text-[10px] font-medium rounded-xs transition-colors cursor-pointer disabled:opacity-40 ${
                        activeTextLayer.renderMode === m.id
                          ? 'bg-[#2B2B35] text-white'
                          : 'text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="block text-[11px] text-zinc-400">
                  Placement
                </span>
                <div className="grid grid-cols-2 gap-1">
                  {PLACEMENTS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      disabled={!activeTextLayer.enabled}
                      onClick={() => onTextChange({ placement: p.id })}
                      className={`px-2 py-1 text-[11px] font-medium rounded border transition-colors cursor-pointer disabled:opacity-40 ${
                        activeTextLayer.placement === p.id
                          ? 'bg-[#24242D] border-[#FF5C35] text-white'
                          : 'bg-[#17171C] border-white/[0.07] text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              <HexColorField
                label="Text Color"
                value={activeTextLayer.color}
                disabled={!activeTextLayer.enabled}
                onChange={(color) => onTextChange({ color })}
              />
            </div>
          )}
        </div>
      </div>

      {/* Pinned Export Footer — Copy SVG for direct Figma vector paste */}
      <div className="p-3.5 border-t border-white/[0.08] bg-[#0D0D10] space-y-2 shrink-0">
        <button
          type="button"
          onClick={handleCopySvgClick}
          className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-semibold rounded bg-[#FF5C35] hover:bg-[#ff6d4a] text-white transition-colors whitespace-nowrap cursor-pointer"
        >
          {copiedSvg ? (
            <>
              <Check className="w-3.5 h-3.5" />
              <span>SVG Copied — Paste Directly in Figma</span>
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5" />
              <span>Copy SVG to Clipboard</span>
            </>
          )}
        </button>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onExportSvg}
            className="inline-flex items-center justify-center gap-1.5 py-1.5 px-2.5 text-[11px] font-medium rounded bg-[#18181D] hover:bg-[#22222A] border border-white/10 text-zinc-200 transition-colors whitespace-nowrap cursor-pointer"
          >
            <FileCode2 className="w-3.5 h-3.5" />
            <span>Download SVG</span>
          </button>

          <button
            type="button"
            onClick={onExportPng}
            className="inline-flex items-center justify-center gap-1.5 py-1.5 px-2.5 text-[11px] font-medium rounded bg-[#18181D] hover:bg-[#22222A] border border-white/10 text-zinc-200 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download PNG</span>
          </button>
        </div>
      </div>
    </aside>
  );
};
