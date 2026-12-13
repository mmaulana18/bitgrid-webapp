import React, { useMemo, useRef, useState } from 'react';
import { Code2, Upload } from 'lucide-react';
import { CustomSvgCellConfig } from '../types/bitmap';
import { CUSTOM_SVG_TEMPLATES, parseCustomSvgCell } from '../lib/customSvgCell';

interface CustomSvgEditorProps {
  value: CustomSvgCellConfig;
  onChange: (next: CustomSvgCellConfig) => void;
}

export const CustomSvgEditor: React.FC<CustomSvgEditorProps> = ({
  value,
  onChange,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [showCode, setShowCode] = useState(false);

  const parsed = useMemo(
    () => parseCustomSvgCell(value.svgMarkup),
    [value.svgMarkup]
  );

  const handleSvgFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      if (content.trim()) {
        onChange({
          name: file.name.replace(/\.svg$/i, ''),
          svgMarkup: content,
        });
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="space-y-3 pt-2 border-t border-white/[0.06]">
      <input
        ref={fileInputRef}
        type="file"
        accept=".svg,image/svg+xml"
        onChange={handleSvgFileUpload}
        className="hidden"
      />

      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          {/* Live Miniature Vector Preview */}
          <div className="w-7 h-7 rounded bg-[#18181D] border border-white/10 flex items-center justify-center shrink-0">
            {parsed.valid ? (
              <svg
                viewBox={`${parsed.viewBox.x} ${parsed.viewBox.y} ${parsed.viewBox.width} ${parsed.viewBox.height}`}
                className="w-4 h-4 fill-[#FF5C35]"
                dangerouslySetInnerHTML={{ __html: parsed.innerSvg }}
              />
            ) : (
              <span className="text-[10px] font-mono text-red-400">!</span>
            )}
          </div>
          <div className="min-w-0">
            <div className="text-[11px] font-medium text-zinc-200 truncate">
              {value.name}
            </div>
            <div className="text-[10px] text-zinc-500">
              Custom SVG Pixel Cell
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium bg-[#1D1D24] hover:bg-[#272730] border border-white/10 text-zinc-200 rounded transition-colors cursor-pointer"
          >
            <Upload className="w-3 h-3 text-[#FF5C35]" />
            <span>Upload SVG</span>
          </button>
          <button
            type="button"
            onClick={() => setShowCode((v) => !v)}
            title="Edit raw SVG or path data"
            className={`p-1.5 rounded border transition-colors cursor-pointer ${
              showCode
                ? 'bg-[#FF5C35] border-[#FF5C35] text-white'
                : 'bg-[#18181D] border-white/10 text-zinc-400 hover:text-white'
            }`}
          >
            <Code2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Starter SVG Pattern Glyphs */}
      <div className="grid grid-cols-6 gap-1">
        {CUSTOM_SVG_TEMPLATES.map((tpl) => {
          const tplParsed = parseCustomSvgCell(tpl.svgMarkup);
          const isSelected = value.svgMarkup === tpl.svgMarkup;
          return (
            <button
              key={tpl.name}
              type="button"
              title={tpl.name}
              onClick={() => onChange(tpl)}
              className={`h-8 rounded border flex items-center justify-center transition-colors cursor-pointer ${
                isSelected
                  ? 'bg-[#25252F] border-[#FF5C35]'
                  : 'bg-[#18181D] border-white/[0.08] hover:border-white/25'
              }`}
            >
              <svg
                viewBox={`${tplParsed.viewBox.x} ${tplParsed.viewBox.y} ${tplParsed.viewBox.width} ${tplParsed.viewBox.height}`}
                className={`w-4 h-4 ${
                  isSelected ? 'fill-[#FF5C35]' : 'fill-zinc-300'
                }`}
                dangerouslySetInnerHTML={{ __html: tplParsed.innerSvg }}
              />
            </button>
          );
        })}
      </div>

      {/* Raw SVG / Path Data Editor */}
      {showCode && (
        <div className="space-y-1.5">
          <label className="block text-[10px] text-zinc-400">
            Paste full &lt;svg&gt; markup or a raw SVG path &quot;d&quot; string
          </label>
          <textarea
            rows={3}
            value={value.svgMarkup}
            onChange={(e) =>
              onChange({
                name: 'Custom SVG',
                svgMarkup: e.target.value,
              })
            }
            spellCheck={false}
            className="w-full px-2.5 py-1.5 font-mono text-[10px] leading-relaxed bg-[#141418] border border-white/10 rounded text-zinc-200 focus:outline-none focus:border-[#FF5C35] resize-y"
          />
          {!parsed.valid && parsed.error && (
            <p className="text-[10px] text-red-400">{parsed.error}</p>
          )}
        </div>
      )}
    </div>
  );
};
