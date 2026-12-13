import React from 'react';
import { Shuffle } from 'lucide-react';
import { CustomMatrixConfig } from '../types/bitmap';

interface CustomMatrixEditorProps {
  matrix: CustomMatrixConfig;
  onChange: (next: CustomMatrixConfig) => void;
}

const MATRIX_PRESETS: Record<
  'bayer' | 'diagonal' | 'cluster' | 'bars',
  Record<2 | 3 | 4, number[]>
> = {
  bayer: {
    2: [0, 2, 3, 1],
    3: [0, 7, 3, 6, 5, 2, 4, 1, 8],
    4: [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5],
  },
  diagonal: {
    2: [0, 2, 2, 1],
    3: [0, 3, 6, 3, 6, 8, 6, 8, 1],
    4: [0, 3, 7, 11, 3, 7, 11, 15, 7, 11, 15, 4, 11, 15, 4, 1],
  },
  cluster: {
    2: [0, 1, 2, 3],
    3: [8, 4, 7, 3, 0, 1, 6, 2, 5],
    4: [12, 5, 6, 13, 4, 0, 1, 7, 11, 3, 2, 8, 15, 10, 9, 14],
  },
  bars: {
    2: [0, 3, 0, 3],
    3: [0, 4, 8, 0, 4, 8, 0, 4, 8],
    4: [0, 5, 10, 15, 1, 6, 11, 14, 0, 5, 10, 15, 1, 6, 11, 14],
  },
};

export const CustomMatrixEditor: React.FC<CustomMatrixEditorProps> = ({
  matrix,
  onChange,
}) => {
  const maxVal = matrix.size * matrix.size - 1;

  const setSize = (size: 2 | 3 | 4) => {
    onChange({
      size,
      values: [...MATRIX_PRESETS.bayer[size]],
    });
  };

  const cycleCell = (index: number, delta: number) => {
    const next = [...matrix.values];
    const current = next[index] ?? 0;
    next[index] = (current + delta + (maxVal + 1)) % (maxVal + 1);
    onChange({ ...matrix, values: next });
  };

  const applyPreset = (key: 'bayer' | 'diagonal' | 'cluster' | 'bars') => {
    onChange({
      size: matrix.size,
      values: [...MATRIX_PRESETS[key][matrix.size]],
    });
  };

  const randomize = () => {
    const count = matrix.size * matrix.size;
    const arr = Array.from({ length: count }, (_, i) => i);
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    onChange({ ...matrix, values: arr });
  };

  return (
    <div className="space-y-2.5 pt-2 border-t border-white/[0.06]">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-medium text-zinc-300">
          Custom Threshold Matrix
        </span>
        <div className="flex items-center gap-1">
          {([2, 3, 4] as const).map((sz) => (
            <button
              key={sz}
              type="button"
              onClick={() => setSize(sz)}
              className={`px-1.5 py-0.5 text-[10px] font-mono rounded transition-colors cursor-pointer ${
                matrix.size === sz
                  ? 'bg-[#FF5C35] text-white'
                  : 'bg-[#1A1A20] text-zinc-400 hover:text-white'
              }`}
            >
              {sz}×{sz}
            </button>
          ))}
        </div>
      </div>

      {/* Interactive Click-to-Paint Matrix Cells */}
      <div
        className="grid gap-1"
        style={{
          gridTemplateColumns: `repeat(${matrix.size}, minmax(0, 1fr))`,
        }}
      >
        {matrix.values.slice(0, matrix.size * matrix.size).map((val, idx) => {
          const ratio = maxVal > 0 ? val / maxVal : 0;
          return (
            <button
              key={idx}
              type="button"
              onClick={() => cycleCell(idx, 1)}
              onContextMenu={(e) => {
                e.preventDefault();
                cycleCell(idx, -1);
              }}
              title="Left click to increase threshold, right click to decrease"
              style={{
                backgroundColor: `rgba(255, 92, 53, ${0.12 + ratio * 0.78})`,
              }}
              className="h-8 rounded border border-white/10 font-mono tabular-nums text-[11px] font-medium text-white hover:border-white/40 transition-colors cursor-pointer"
            >
              {val}
            </button>
          );
        })}
      </div>

      <div className="flex items-center justify-between gap-1">
        <div className="flex items-center gap-1 flex-wrap">
          {(
            [
              { id: 'bayer', label: 'Bayer' },
              { id: 'diagonal', label: 'Diag' },
              { id: 'cluster', label: 'Cluster' },
              { id: 'bars', label: 'Bars' },
            ] as const
          ).map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => applyPreset(p.id)}
              className="px-2 py-1 text-[10px] font-medium bg-[#18181D] border border-white/[0.08] text-zinc-300 hover:text-white hover:border-white/20 rounded transition-colors cursor-pointer"
            >
              {p.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={randomize}
          title="Randomize matrix pattern"
          className="inline-flex items-center gap-1 px-2 py-1 text-[10px] font-medium bg-[#18181D] border border-white/[0.08] text-zinc-300 hover:text-white hover:border-white/20 rounded transition-colors cursor-pointer shrink-0"
        >
          <Shuffle className="w-3 h-3" />
          <span>Shuffle</span>
        </button>
      </div>
    </div>
  );
};
