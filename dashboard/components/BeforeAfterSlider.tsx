'use client';

import React, { useState } from 'react';

interface BeforeAfterSliderProps {
  beforeScreenshot: string;
  afterScreenshot: string;
  beforeScore: number;
  afterScore: number;
}

export function BeforeAfterSlider({
  beforeScreenshot,
  afterScreenshot,
  beforeScore,
  afterScore,
}: BeforeAfterSliderProps) {
  const [splitPct, setSplitPct] = useState(50);

  return (
    <section
      aria-label="Before and After Visual Preview"
      className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold text-slate-950">Before / After Visual Preview</h2>
          <p className="text-xs text-slate-600">
            Drag the slider or use the arrow keys to compare the original render (Score {beforeScore}) with the repaired render (Score {afterScore}).
          </p>
        </div>
        <div className="flex items-center gap-3 text-xs font-semibold">
          <span className="px-2.5 py-1 rounded bg-rose-100 text-rose-900 border border-rose-300">
            Left: Before ({beforeScore})
          </span>
          <span className="px-2.5 py-1 rounded bg-emerald-100 text-emerald-900 border border-emerald-300">
            Right: After ({afterScore})
          </span>
        </div>
      </div>

      <div className="relative w-full overflow-hidden rounded-lg border border-slate-300 bg-slate-100 aspect-[16/10]">
        {/* After (full underneath) */}
        <img
          src={afterScreenshot}
          alt={`Repaired page preview achieving score ${afterScore}`}
          className="absolute inset-0 w-full h-full object-cover object-top"
        />

        {/* Before (clipped to left splitPct%) */}
        <div
          className="absolute inset-0 overflow-hidden"
          style={{ clipPath: `inset(0 ${100 - splitPct}% 0 0)` }}
        >
          <img
            src={beforeScreenshot}
            alt={`Original page preview scoring ${beforeScore}`}
            className="w-full h-full object-cover object-top"
          />
        </div>

        {/* Vertical divider line */}
        <div
          aria-hidden="true"
          className="absolute top-0 bottom-0 w-1 bg-blue-700 shadow-lg pointer-events-none"
          style={{ left: `${splitPct}%` }}
        >
          <div className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-8 h-8 rounded-full bg-blue-700 text-white flex items-center justify-center text-xs font-bold shadow-md border-2 border-white">
            ↔
          </div>
        </div>
      </div>

      <div className="flex items-center gap-3">
        <label htmlFor="before-after-range" className="text-xs font-semibold text-slate-700 whitespace-nowrap">
          Comparison Split ({splitPct}%)
        </label>
        <input
          id="before-after-range"
          type="range"
          min={0}
          max={100}
          value={splitPct}
          onChange={(e) => setSplitPct(Number(e.target.value))}
          className="w-full accent-blue-700"
        />
      </div>
    </section>
  );
}
