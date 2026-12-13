import React, { useEffect, useRef, useState } from 'react';

interface NumberSliderControlProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  disabled?: boolean;
  onChange: (value: number) => void;
}

/**
 * Figma-style numeric parameter control:
 * - Scrub label horizontally to nudge value smoothly
 * - Type exact numbers directly in the monospace field (Enter or blur commits)
 * - Drag precision range slider underneath
 */
export const NumberSliderControl: React.FC<NumberSliderControlProps> = ({
  label,
  value,
  min,
  max,
  step = 1,
  unit = '',
  disabled = false,
  onChange,
}) => {
  const [draft, setDraft] = useState<string>(String(value));
  const [isEditing, setIsEditing] = useState(false);
  const scrubStart = useRef<{ x: number; startVal: number } | null>(null);

  useEffect(() => {
    if (!isEditing) {
      setDraft(String(value));
    }
  }, [value, isEditing]);

  const clampAndRound = (raw: number) => {
    const clamped = Math.max(min, Math.min(max, raw));
    const precision = step < 1 ? Math.ceil(-Math.log10(step)) : 0;
    return Number(clamped.toFixed(precision));
  };

  const commitDraft = () => {
    setIsEditing(false);
    const parsed = parseFloat(draft);
    if (Number.isFinite(parsed)) {
      const next = clampAndRound(parsed);
      onChange(next);
      setDraft(String(next));
    } else {
      setDraft(String(value));
    }
  };

  const handleLabelPointerDown = (e: React.PointerEvent<HTMLSpanElement>) => {
    if (disabled) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    scrubStart.current = { x: e.clientX, startVal: value };
  };

  const handleLabelPointerMove = (e: React.PointerEvent<HTMLSpanElement>) => {
    if (!scrubStart.current || disabled) return;
    const dx = e.clientX - scrubStart.current.x;
    const sensitivity = e.shiftKey ? 0.25 : 1;
    const stepsMoved = Math.round((dx / 3) * sensitivity);
    const next = clampAndRound(scrubStart.current.startVal + stepsMoved * step);
    if (next !== value) {
      onChange(next);
    }
  };

  const handleLabelPointerUp = () => {
    scrubStart.current = null;
  };

  return (
    <div className={`space-y-1.5 ${disabled ? 'opacity-40 pointer-events-none' : ''}`}>
      <div className="flex items-center justify-between gap-2">
        <span
          onPointerDown={handleLabelPointerDown}
          onPointerMove={handleLabelPointerMove}
          onPointerUp={handleLabelPointerUp}
          onPointerCancel={handleLabelPointerUp}
          title="Drag horizontally to scrub value"
          className="text-[11px] font-medium text-zinc-300 select-none cursor-ew-resize hover:text-white transition-colors truncate"
        >
          {label}
        </span>

        <div className="flex items-center bg-[#18181D] border border-white/[0.09] focus-within:border-[#FF5C35] rounded px-1.5 py-0.5 transition-colors shrink-0">
          <input
            type="number"
            value={draft}
            min={min}
            max={max}
            step={step}
            disabled={disabled}
            aria-label={label}
            onFocus={(e) => {
              setIsEditing(true);
              e.currentTarget.select();
            }}
            onChange={(e) => {
              setDraft(e.target.value);
              const parsed = parseFloat(e.target.value);
              if (Number.isFinite(parsed) && parsed >= min && parsed <= max) {
                onChange(clampAndRound(parsed));
              }
            }}
            onBlur={commitDraft}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                commitDraft();
                e.currentTarget.blur();
              } else if (e.key === 'Escape') {
                setIsEditing(false);
                setDraft(String(value));
                e.currentTarget.blur();
              }
            }}
            className="w-12 bg-transparent text-right font-mono tabular-nums text-[11px] text-zinc-100 focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
          />
          {unit && (
            <span className="ml-0.5 font-mono text-[10px] text-zinc-500 select-none">
              {unit}
            </span>
          )}
        </div>
      </div>

      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(Number(e.target.value))}
        className="studio-slider"
      />
    </div>
  );
};
