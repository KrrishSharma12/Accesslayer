'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { ScanHistoryItem } from '@accesslayer/shared';
import { ArrowRight, Globe, Loader2, Play, Sparkles } from 'lucide-react';
import { ImpactWidget } from '@/components/ImpactWidget';
import { fetchScanHistory, startScan } from '@/lib/api';

const DEMO_URL =
  process.env.NEXT_PUBLIC_DEMO_SITE_URL ||
  (process.env.NODE_ENV === 'production'
    ? 'https://demositte.vercel.app'
    : 'http://localhost:4000');

export default function HomePage() {
  const router = useRouter();
  const [url, setUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [error, setError] = useState('');
  const [recentScans, setRecentScans] = useState<ScanHistoryItem[]>([]);

  useEffect(() => {
    void fetchScanHistory().then((items) => setRecentScans(items.slice(0, 5)));
  }, []);

  const handleScan = async (targetUrl: string) => {
    const clean = targetUrl.trim();
    if (!clean) {
      setError('Please enter a valid http:// or https:// website URL.');
      return;
    }
    setError('');
    setLoading(true);
    setStatusMessage(`Launching Playwright & axe-core scan for ${clean}...`);

    try {
      const result = await startScan(clean);
      setStatusMessage('Scan complete. Redirecting to results...');
      router.push(`/scan/${encodeURIComponent(result.scanId)}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Scan failed.');
      setStatusMessage('');
      setLoading(false);
    }
  };

  return (
    <div className="space-y-8">
      <section className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-10 shadow-sm space-y-6">
        <div className="max-w-3xl space-y-3">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-blue-50 text-blue-900 border border-blue-200">
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            WCAG 2.2 AA &amp; RPwD Act 2016 Remediation Suite
          </span>
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-950">
            Runtime Accessibility for Users. Permanent Code Fixes for Owners.
          </h1>
          <p className="text-base text-slate-700 leading-relaxed">
            95% of homepages fail basic accessibility checks. Paste any URL below to measure your accessibility score, inspect issues ranked by disability impact, copy production-ready HTML/CSS patch diffs, and export a compliance report.
          </p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleScan(url);
          }}
          className="space-y-3"
        >
          <label htmlFor="scan-url-input" className="block text-sm font-bold text-slate-900">
            Website URL to Audit
          </label>
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Globe
                className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                id="scan-url-input"
                type="url"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://example.com"
                disabled={loading}
                className="w-full pl-10 pr-4 py-3 rounded-lg border border-slate-300 text-sm text-slate-950 bg-white placeholder:text-slate-500"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="px-6 py-3 rounded-lg bg-blue-800 text-white font-bold text-sm hover:bg-blue-900 disabled:opacity-60 inline-flex items-center justify-center gap-2"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  Scanning...
                </>
              ) : (
                <>
                  Scan Website
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </>
              )}
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={() => {
                setUrl(DEMO_URL);
                void handleScan(DEMO_URL);
              }}
              className="px-5 py-3 rounded-lg bg-amber-100 text-amber-950 border border-amber-400 font-bold text-sm hover:bg-amber-200 disabled:opacity-60 inline-flex items-center justify-center gap-2"
            >
              <Play className="w-4 h-4" aria-hidden="true" />
              Try with demo site
            </button>
          </div>

          <div aria-live="polite" className="min-h-[20px] text-sm">
            {statusMessage && <p className="text-blue-800 font-semibold">{statusMessage}</p>}
            {error && (
              <p role="alert" className="text-rose-800 font-semibold">
                {error}
              </p>
            )}
          </div>
        </form>
      </section>

      <ImpactWidget />

      <section aria-label="Recent Audits" className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-950">Recent Site Audits</h2>
          <Link href="/history" className="text-xs font-bold text-blue-800 hover:underline">
            View Full History →
          </Link>
        </div>

        {recentScans.length === 0 ? (
          <p className="text-sm text-slate-600 py-3">
            No scans recorded yet. Click <strong>Try with demo site</strong> above to scan BharatSecure Bank Portal.
          </p>
        ) : (
          <ul className="divide-y divide-slate-200">
            {recentScans.map((item) => (
              <li key={item.scanId} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <Link
                    href={`/scan/${encodeURIComponent(item.scanId)}`}
                    className="font-bold text-sm text-blue-900 hover:underline"
                  >
                    {item.title || item.url}
                  </Link>
                  <div className="text-xs text-slate-600">{item.url}</div>
                </div>
                <div className="flex items-center gap-3 text-xs font-bold">
                  <span className="px-2.5 py-1 rounded bg-rose-100 text-rose-900">
                    Before: {item.score}
                  </span>
                  <span className="px-2.5 py-1 rounded bg-emerald-100 text-emerald-900">
                    After: {item.projectedScore}
                  </span>
                  <span className="text-slate-600">{item.totalIssues} rules failed</span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
