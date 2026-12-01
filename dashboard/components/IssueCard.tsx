'use client';

import React, { useState } from 'react';
import ReactDiffViewer, { DiffMethod } from 'react-diff-viewer-continued';
import type { ScanIssue } from '@accesslayer/shared';
import { ChevronDown, ChevronUp, Copy, Check, ExternalLink } from 'lucide-react';

interface IssueCardProps {
  issue: ScanIssue;
}

const IMPACT_BADGES: Record<string, string> = {
  critical: 'bg-rose-100 text-rose-900 border-rose-300',
  serious: 'bg-orange-100 text-orange-900 border-orange-300',
  moderate: 'bg-amber-100 text-amber-900 border-amber-300',
  minor: 'bg-slate-100 text-slate-800 border-slate-300',
};

export function IssueCard({ issue }: IssueCardProps) {
  const [expanded, setExpanded] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleCopy = async (patchId: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(patchId);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Clipboard fallback ignored
    }
  };

  return (
    <article className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
      <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`px-2 py-0.5 text-xs font-bold uppercase rounded border ${
                IMPACT_BADGES[issue.impact] || IMPACT_BADGES.minor
              }`}
            >
              {issue.impact}
            </span>
            <span className="px-2 py-0.5 text-xs font-semibold rounded bg-blue-50 text-blue-900 border border-blue-200">
              WCAG {issue.wcagCriterion} ({issue.wcagLevel})
            </span>
            <span className="text-xs font-semibold text-slate-600">
              {issue.nodeCount} affected {issue.nodeCount === 1 ? 'element' : 'elements'}
            </span>
          </div>
          <h3 className="text-base font-bold text-slate-950">{issue.title}</h3>
          <p className="text-sm text-slate-700">{issue.plainExplanation}</p>
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            <span className="text-xs font-semibold text-slate-600">Who is affected:</span>
            {issue.affectedGroups.map((grp) => (
              <span
                key={grp}
                className="px-2 py-0.5 text-[11px] font-medium rounded-full bg-slate-100 text-slate-800 border border-slate-300"
              >
                {grp}
              </span>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <a
            href={issue.wcagUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold rounded-lg border border-slate-300 text-slate-800 hover:bg-slate-100"
          >
            WCAG Guide
            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
          </a>
          <button
            type="button"
            aria-expanded={expanded}
            onClick={() => setExpanded((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-blue-800 text-white hover:bg-blue-900"
          >
            {expanded ? 'Hide Code Patch' : `View Patch (${issue.patches.length})`}
            {expanded ? (
              <ChevronUp className="w-4 h-4" aria-hidden="true" />
            ) : (
              <ChevronDown className="w-4 h-4" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {expanded && (
        <div className="border-t border-slate-200 bg-slate-50 p-4 space-y-4">
          {issue.patches.length === 0 ? (
            <p className="text-xs text-slate-600">
              No automatic patch snippet available for this rule; manual semantic review recommended.
            </p>
          ) : (
            issue.patches.map((patch) => (
              <div key={patch.id} className="bg-white rounded-lg border border-slate-200 p-3 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold text-slate-900">{patch.summary}</div>
                    <div className="text-[11px] text-slate-600 font-mono">
                      Selector: {patch.selector}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {patch.source === 'ai' && (
                      <span className="px-2 py-0.5 text-[10px] font-semibold rounded bg-purple-100 text-purple-900 border border-purple-300">
                        AI-suggested text
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleCopy(patch.id, patch.afterHtml)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded bg-slate-900 text-white hover:bg-slate-800"
                    >
                      {copiedId === patch.id ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                          Copied Patch
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                          Copy Fixed HTML
                        </>
                      )}
                    </button>
                  </div>
                </div>

                <div className="overflow-x-auto rounded border border-slate-200 text-xs">
                  <ReactDiffViewer
                    oldValue={patch.beforeHtml}
                    newValue={patch.afterHtml}
                    splitView={false}
                    compareMethod={DiffMethod.WORDS}
                    hideLineNumbers={false}
                  />
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </article>
  );
}
