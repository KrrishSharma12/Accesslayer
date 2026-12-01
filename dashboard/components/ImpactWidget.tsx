'use client';

import React, { useEffect, useState } from 'react';
import type { TelemetrySummary } from '@accesslayer/shared';
import { Globe, Sparkles, Wrench } from 'lucide-react';
import { fetchTelemetry } from '@/lib/api';

export function ImpactWidget() {
  const [telemetry, setTelemetry] = useState<TelemetrySummary | null>(null);

  useEffect(() => {
    void fetchTelemetry().then(setTelemetry);
  }, []);

  return (
    <section
      aria-label="Live Extension Impact"
      className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-3"
    >
      <div className="flex items-center justify-between">
        <h2 className="text-base font-bold text-slate-950">Community Runtime Impact</h2>
        <span className="text-[11px] font-medium text-slate-600">
          Opt-in anonymous counts only (no URLs or PII)
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 flex items-center gap-3">
          <Wrench className="w-6 h-6 text-blue-700 shrink-0" aria-hidden="true" />
          <div>
            <div className="text-xl font-extrabold text-slate-950">
              {telemetry ? telemetry.totalFixesApplied.toLocaleString() : '0'}
            </div>
            <div className="text-xs text-slate-600">Barriers Repaired Live</div>
          </div>
        </div>

        <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 flex items-center gap-3">
          <Sparkles className="w-6 h-6 text-purple-700 shrink-0" aria-hidden="true" />
          <div>
            <div className="text-xl font-extrabold text-slate-950">
              {telemetry ? telemetry.totalAiFixesApplied.toLocaleString() : '0'}
            </div>
            <div className="text-xs text-slate-600">AI Alt/Label Assists</div>
          </div>
        </div>

        <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 flex items-center gap-3">
          <Globe className="w-6 h-6 text-emerald-700 shrink-0" aria-hidden="true" />
          <div>
            <div className="text-xl font-extrabold text-slate-950">
              {telemetry ? telemetry.uniqueDomainsHelped.toLocaleString() : '0'}
            </div>
            <div className="text-xs text-slate-600">Domains Assisted</div>
          </div>
        </div>
      </div>
    </section>
  );
}
