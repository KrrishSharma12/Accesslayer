'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import type { DisabilityGroup, ImpactLevel, ScanResult } from '@accesslayer/shared';
import { ArrowLeft, Download, Filter, Loader2 } from 'lucide-react';
import { BeforeAfterSlider } from '@/components/BeforeAfterSlider';
import { IssueCard } from '@/components/IssueCard';
import { ScoreGauge } from '@/components/ScoreGauge';
import { fetchScan, getReportDownloadUrl } from '@/lib/api';

export default function ScanDetailPage() {
  const params = useParams<{ id: string }>();
  const scanId = params?.id || '';

  const [scan, setScan] = useState<ScanResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [severityFilter, setSeverityFilter] = useState<ImpactLevel | 'all'>('all');
  const [groupFilter, setGroupFilter] = useState<DisabilityGroup | 'all'>('all');
  const [wcagFilter, setWcagFilter] = useState('');

  useEffect(() => {
    if (!scanId) return;
    setLoading(true);
    fetchScan(scanId)
      .then((res) => {
        setScan(res);
        setError('');
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load scan.'))
      .finally(() => setLoading(false));
  }, [scanId]);

  const filteredIssues = useMemo(() => {
    if (!scan) return [];
    return scan.issues.filter((issue) => {
      if (severityFilter !== 'all' && issue.impact !== severityFilter) return false;
      if (groupFilter !== 'all' && !issue.affectedGroups.includes(groupFilter)) return false;
      if (
        wcagFilter.trim() &&
        !issue.wcagCriterion.toLowerCase().includes(wcagFilter.trim().toLowerCase()) &&
        !issue.ruleId.toLowerCase().includes(wcagFilter.trim().toLowerCase())
      ) {
        return false;
      }
      return true;
    });
  }, [scan, severityFilter, groupFilter, wcagFilter]);

  if (loading) {
    return (
      <div className="py-16 flex flex-col items-center justify-center gap-3 text-slate-700" role="status">
        <Loader2 className="w-7 h-7 animate-spin text-blue-700" aria-hidden="true" />
        <p className="text-sm font-semibold">Loading scan report...</p>
      </div>
    );
  }

  if (error || !scan) {
    return (
      <div className="bg-white rounded-xl border border-rose-200 p-6 space-y-3">
        <h1 className="text-lg font-bold text-rose-900">Unable to load scan</h1>
        <p className="text-sm text-slate-700">{error || 'Scan record not found.'}</p>
        <Link href="/" className="inline-flex items-center gap-1.5 text-sm font-bold text-blue-800 hover:underline">
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          Back to Scanner
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <Link href="/" className="inline-flex items-center gap-1 text-xs font-bold text-blue-800 hover:underline">
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            All Scans
          </Link>
          <h1 className="text-2xl font-extrabold text-slate-950">{scan.title}</h1>
          <p className="text-xs text-slate-600 break-all">
            {scan.url} • Scanned {new Date(scan.createdAt).toLocaleString()}
          </p>
        </div>

        <a
          href={getReportDownloadUrl(scan.scanId)}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-slate-950 text-white text-sm font-bold hover:bg-slate-800 shrink-0"
        >
          <Download className="w-4 h-4" aria-hidden="true" />
          Download Compliance Report (PDF)
        </a>
      </div>

      <ScoreGauge beforeScore={scan.score} afterScore={scan.projectedScore} />

      <section aria-label="Disability Impact Breakdown" className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {(Object.entries(scan.summary.byGroup) as Array<[DisabilityGroup, number]>).map(
          ([group, count]) => (
            <div key={group} className="bg-white rounded-lg border border-slate-200 p-3 text-center">
              <div className="text-xs font-semibold uppercase tracking-wide text-slate-600">{group}</div>
              <div className="text-2xl font-extrabold text-slate-950 mt-0.5">{count}</div>
              <div className="text-[11px] text-slate-600">affected nodes</div>
            </div>
          ),
        )}
      </section>

      {scan.beforeScreenshot && scan.afterScreenshot && (
        <BeforeAfterSlider
          beforeScreenshot={scan.beforeScreenshot}
          afterScreenshot={scan.afterScreenshot}
          beforeScore={scan.score}
          afterScore={scan.projectedScore}
        />
      )}

      <section aria-label="Ranked Accessibility Issues" className="space-y-4">
        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="flex items-center gap-2">
            <Filter className="w-4 h-4 text-blue-800" aria-hidden="true" />
            <h2 className="text-lg font-bold text-slate-950">
              Issues Ranked by User Impact ({filteredIssues.length} of {scan.issues.length})
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div>
              <label htmlFor="filter-severity" className="block font-bold text-slate-700 mb-1">
                Severity
              </label>
              <select
                id="filter-severity"
                value={severityFilter}
                onChange={(e) => setSeverityFilter(e.target.value as ImpactLevel | 'all')}
                className="w-full px-2.5 py-2 rounded border border-slate-300 bg-white text-slate-900"
              >
                <option value="all">All Severities</option>
                <option value="critical">Critical</option>
                <option value="serious">Serious</option>
                <option value="moderate">Moderate</option>
                <option value="minor">Minor</option>
              </select>
            </div>

            <div>
              <label htmlFor="filter-group" className="block font-bold text-slate-700 mb-1">
                Disability Group
              </label>
              <select
                id="filter-group"
                value={groupFilter}
                onChange={(e) => setGroupFilter(e.target.value as DisabilityGroup | 'all')}
                className="w-full px-2.5 py-2 rounded border border-slate-300 bg-white text-slate-900"
              >
                <option value="all">All Groups</option>
                <option value="blind">Blind / Screen Reader</option>
                <option value="low-vision">Low Vision</option>
                <option value="motor">Motor / Keyboard</option>
                <option value="cognitive">Cognitive</option>
                <option value="deaf">Deaf / Hard of Hearing</option>
              </select>
            </div>

            <div>
              <label htmlFor="filter-wcag" className="block font-bold text-slate-700 mb-1">
                WCAG / Rule ID
              </label>
              <input
                id="filter-wcag"
                type="text"
                value={wcagFilter}
                onChange={(e) => setWcagFilter(e.target.value)}
                placeholder="e.g. 1.4.3 or image-alt"
                className="w-full px-2.5 py-2 rounded border border-slate-300 bg-white text-slate-900"
              />
            </div>
          </div>
        </div>

        {filteredIssues.length === 0 ? (
          <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-600">
            No issues match the selected filters.
          </div>
        ) : (
          <div className="space-y-3">
            {filteredIssues.map((issue) => (
              <IssueCard key={issue.id} issue={issue} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
