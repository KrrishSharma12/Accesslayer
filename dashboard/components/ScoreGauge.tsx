'use client';

import React, { useEffect, useState } from 'react';
import { ArrowRight } from 'lucide-react';

interface ScoreGaugeProps {
  beforeScore: number;
  afterScore: number;
}

function getScoreTone(score: number): { stroke: string; label: string; badgeClass: string } {
  if (score >= 85) {
    return {
      stroke: '#047857',
      label: 'Strong AA Readiness',
      badgeClass: 'bg-emerald-100 text-emerald-900 border-emerald-300',
    };
  }
  if (score >= 60) {
    return {
      stroke: '#b45309',
      label: 'Needs Remediation',
      badgeClass: 'bg-amber-100 text-amber-900 border-amber-300',
    };
  }
  return {
    stroke: '#be123c',
    label: 'Critical Barriers',
    badgeClass: 'bg-rose-100 text-rose-900 border-rose-300',
  };
}

export function ScoreGauge({ beforeScore, afterScore }: ScoreGaugeProps) {
  const [displayBefore, setDisplayBefore] = useState(0);
  const [displayAfter, setDisplayAfter] = useState(0);

  useEffect(() => {
    const t = setTimeout(() => {
      setDisplayBefore(beforeScore);
      setDisplayAfter(afterScore);
    }, 80);
    return () => clearTimeout(t);
  }, [beforeScore, afterScore]);

  const radius = 54;
  const circumference = 2 * Math.PI * radius;
  const beforeOffset = circumference - (displayBefore / 100) * circumference;
  const afterOffset = circumference - (displayAfter / 100) * circumference;

  const beforeTone = getScoreTone(beforeScore);
  const afterTone = getScoreTone(afterScore);

  return (
    <section
      aria-label="Accessibility Score Comparison"
      className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm flex flex-col md:flex-row items-center justify-around gap-6"
    >
      <div className="flex flex-col items-center">
        <div className="relative w-36 h-36 flex items-center justify-center">
          <svg className="w-36 h-36 -rotate-90" viewBox="0 0 128 128" aria-hidden="true">
            <circle cx="64" cy="64" r={radius} fill="none" stroke="#e2e8f0" strokeWidth="12" />
            <circle
              cx="64"
              cy="64"
              r={radius}
              fill="none"
              stroke={beforeTone.stroke}
              strokeWidth="12"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={beforeOffset}
              className="transition-all duration-700 ease-out"
            />
          </svg>
          <div className="absolute text-center">
            <div className="text-3xl font-extrabold text-slate-950">{beforeScore}</div>
            <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-600">Before</div>
          </div>
        </div>
        <span className={`mt-2 px-2.5 py-0.5 text-xs font-semibold rounded-full border ${beforeTone.badgeClass}`}>
          {beforeTone.label}
        </span>
      </div>

      <div className="flex flex-col items-center text-center gap-1">
        <ArrowRight className="w-7 h-7 text-blue-700" aria-hidden="true" />
        <span className="text-xs font-bold uppercase tracking-wider text-blue-800">
          +{Math.max(0, afterScore - beforeScore)} pts with AccessLayer
        </span>
        <span className="text-xs text-slate-600 max-w-[200px]">
          Verified by re-running axe-core after applying generated fixes in Playwright
        </span>
      </div>

      <div className="flex flex-col items-center">
        <div className="relative w-36 h-36 flex items-center justify-center">
          <svg className="w-36 h-36 -rotate-90" viewBox="0 0 128 128" aria-hidden="true">
            <circle cx="64" cy="64" r={radius} fill="none" stroke="#e2e8f0" strokeWidth="12" />
            <circle
              cx="64"
              cy="64"
              r={radius}
              fill="none"
              stroke={afterTone.stroke}
              strokeWidth="12"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={afterOffset}
              className="transition-all duration-1000 ease-out"
            />
          </svg>
          <div className="absolute text-center">
            <div className="text-3xl font-extrabold text-slate-950">{afterScore}</div>
            <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-600">After</div>
          </div>
        </div>
        <span className={`mt-2 px-2.5 py-0.5 text-xs font-semibold rounded-full border ${afterTone.badgeClass}`}>
          {afterTone.label}
        </span>
      </div>
    </section>
  );
}
