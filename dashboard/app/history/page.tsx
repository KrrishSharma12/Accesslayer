'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import type { ScanHistoryItem } from '@accesslayer/shared';
import { fetchScanHistory } from '@/lib/api';

export default function HistoryPage() {
  const [scans, setScans] = useState<ScanHistoryItem[]>([]);

  useEffect(() => {
    void fetchScanHistory().then(setScans);
  }, []);

  const orderedForChart = [...scans].reverse();
  const width = 700;
  const height = 180;
  const pad = 28;

  const pointsBefore = orderedForChart
    .map((s, idx) => {
      const x =
        orderedForChart.length === 1
          ? width / 2
          : pad + (idx / (orderedForChart.length - 1)) * (width - pad * 2);
      const y = height - pad - (s.score / 100) * (height - pad * 2);
      return `${x},${y}`;
    })
    .join(' ');

  const pointsAfter = orderedForChart
    .map((s, idx) => {
      const x =
        orderedForChart.length === 1
          ? width / 2
          : pad + (idx / (orderedForChart.length - 1)) * (width - pad * 2);
      const y = height - pad - (s.projectedScore / 100) * (height - pad * 2);
      return `${x},${y}`;
    })
    .join(' ');

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-950">Scan History &amp; Score Trend</h1>
        <p className="text-sm text-slate-600">
          Track accessibility scores before and after AccessLayer remediation across audited pages.
        </p>
      </div>

      {orderedForChart.length > 0 && (
        <section
          aria-label="Score Trend Chart"
          className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-3"
        >
          <div className="flex items-center justify-between text-xs font-semibold">
            <h2 className="text-base font-bold text-slate-950">Score Trend (0–100)</h2>
            <div className="flex items-center gap-4">
              <span className="text-rose-700">● Baseline Score</span>
              <span className="text-emerald-700">● Repaired Score</span>
            </div>
          </div>

          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="w-full h-44 bg-slate-50 rounded-lg border border-slate-200"
            role="img"
            aria-label="Line chart comparing baseline and repaired accessibility scores over recent scans"
          >
            <line x1={pad} y1={pad} x2={pad} y2={height - pad} stroke="#94a3b8" strokeWidth="1" />
            <line x1={pad} y1={height - pad} x2={width - pad} y2={height - pad} stroke="#94a3b8" strokeWidth="1" />
            {orderedForChart.length > 1 && (
              <>
                <polyline fill="none" stroke="#be123c" strokeWidth="3" points={pointsBefore} />
                <polyline fill="none" stroke="#047857" strokeWidth="3" points={pointsAfter} />
              </>
            )}
            {orderedForChart.map((s, idx) => {
              const x =
                orderedForChart.length === 1
                  ? width / 2
                  : pad + (idx / (orderedForChart.length - 1)) * (width - pad * 2);
              const yB = height - pad - (s.score / 100) * (height - pad * 2);
              const yA = height - pad - (s.projectedScore / 100) * (height - pad * 2);
              return (
                <g key={s.scanId}>
                  <circle cx={x} cy={yB} r="5" fill="#be123c" />
                  <circle cx={x} cy={yA} r="5" fill="#047857" />
                </g>
              );
            })}
          </svg>
        </section>
      )}

      <section aria-label="Scanned Sites Table" className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
        <table className="w-full text-left text-sm border-collapse">
          <caption className="sr-only">History of accessibility scans</caption>
          <thead className="bg-slate-100 border-b border-slate-200 text-xs uppercase text-slate-700">
            <tr>
              <th scope="col" className="px-4 py-3">Site</th>
              <th scope="col" className="px-4 py-3">Baseline</th>
              <th scope="col" className="px-4 py-3">After Fix</th>
              <th scope="col" className="px-4 py-3">Issues</th>
              <th scope="col" className="px-4 py-3">Critical</th>
              <th scope="col" className="px-4 py-3">Scanned At</th>
              <th scope="col" className="px-4 py-3">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {scans.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-slate-600">
                  No scan history yet. Run your first scan from the home page.
                </td>
              </tr>
            ) : (
              scans.map((s) => (
                <tr key={s.scanId} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <div className="font-bold text-slate-950">{s.title}</div>
                    <div className="text-xs text-slate-600">{s.url}</div>
                  </td>
                  <td className="px-4 py-3 font-bold text-rose-700">{s.score}</td>
                  <td className="px-4 py-3 font-bold text-emerald-700">{s.projectedScore}</td>
                  <td className="px-4 py-3">{s.totalIssues}</td>
                  <td className="px-4 py-3">{s.criticalCount}</td>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    {new Date(s.createdAt).toLocaleString()}
                  </td>
                  <td className="px-4 py-3">
                    <Link
                      href={`/scan/${encodeURIComponent(s.scanId)}`}
                      className="text-xs font-bold text-blue-800 hover:underline"
                    >
                      Inspect Report →
                    </Link>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </section>
    </div>
  );
}
