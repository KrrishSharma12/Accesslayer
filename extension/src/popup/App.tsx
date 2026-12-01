import React, { useEffect, useState } from 'react';
import type { EngineStateSnapshot } from '../content/engine.js';

export function App() {
  const [snapshot, setSnapshot] = useState<EngineStateSnapshot | null>(null);
  const [error, setError] = useState<string>('');
  const [tabView, setTabView] = useState<'fixes' | 'tree'>('fixes');

  const [targetTabId, setTargetTabId] = useState<number | null>(null);

  const queryActiveTab = async (message: Record<string, unknown>) => {
    const trySend = async (tabId: number) => {
      try {
        const res = await chrome.tabs.sendMessage(tabId, message);
        return res;
      } catch {
        return null;
      }
    };

    if (targetTabId !== null) {
      const res = await trySend(targetTabId);
      if (res?.ok) {
        setSnapshot(res.data as EngineStateSnapshot);
        setError('');
        return;
      }
    }

    const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (activeTab?.id) {
      const res = await trySend(activeTab.id);
      if (res?.ok) {
        setTargetTabId(activeTab.id);
        setSnapshot(res.data as EngineStateSnapshot);
        setError('');
        return;
      }
    }

    // Fallback when popup is opened in its own tab during testing
    const currentTab = await chrome.tabs.getCurrent().catch(() => undefined);
    const allTabs = await chrome.tabs.query({ currentWindow: true });
    for (const tab of allTabs) {
      if (!tab.id || tab.id === currentTab?.id) continue;
      const res = await trySend(tab.id);
      if (res?.ok) {
        setTargetTabId(tab.id);
        setSnapshot(res.data as EngineStateSnapshot);
        setError('');
        return;
      }
    }

    setError('Reload the page or open a standard http/https page to inspect.');
  };

  useEffect(() => {
    void queryActiveTab({ type: 'AL_GET_STATE' });
  }, []);

  const toggleSite = async () => {
    if (!snapshot) return;
    const { host, settings, enabledForSite } = snapshot;
    const disabledHosts = enabledForSite
      ? Array.from(new Set([...settings.disabledHosts, host]))
      : settings.disabledHosts.filter((h) => h !== host);
    await queryActiveTab({
      type: 'AL_UPDATE_SETTINGS',
      payload: { ...settings, disabledHosts },
    });
  };

  return (
    <main className="p-4 space-y-3 text-slate-900 bg-slate-50">
      <header className="flex items-center justify-between border-b border-slate-200 pb-3">
        <div>
          <h1 className="text-base font-bold text-slate-950">AccessLayer</h1>
          <p className="text-xs text-slate-600">{snapshot?.host || 'Active Tab'}</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void queryActiveTab({ type: 'AL_RESCAN' })}
            className="px-2.5 py-1.5 text-xs font-semibold rounded bg-slate-200 text-slate-900 hover:bg-slate-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-700"
          >
            Re-scan
          </button>
          <button
            type="button"
            onClick={() => void toggleSite()}
            aria-pressed={snapshot?.enabledForSite ?? true}
            className={`px-3 py-1.5 text-xs font-semibold rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-700 ${
              snapshot?.enabledForSite
                ? 'bg-emerald-700 text-white hover:bg-emerald-800'
                : 'bg-rose-700 text-white hover:bg-rose-800'
            }`}
          >
            {snapshot?.enabledForSite ? 'Active' : 'Paused'}
          </button>
        </div>
      </header>

      {error && (
        <div role="alert" className="p-2.5 rounded bg-amber-50 border border-amber-300 text-xs text-amber-900">
          {error}
        </div>
      )}

      {snapshot && (
        <>
          <section aria-label="Violation Summary" className="grid grid-cols-3 gap-2 text-center">
            <div className="p-2 bg-white rounded border border-slate-200">
              <div className="text-[11px] font-medium text-slate-600">Before</div>
              <div className="text-lg font-bold text-rose-700">{snapshot.stats.beforeViolations}</div>
            </div>
            <div className="p-2 bg-white rounded border border-slate-200">
              <div className="text-[11px] font-medium text-slate-600">After</div>
              <div className="text-lg font-bold text-emerald-700">{snapshot.stats.afterViolations}</div>
            </div>
            <div className="p-2 bg-white rounded border border-slate-200">
              <div className="text-[11px] font-medium text-slate-600">Repaired</div>
              <div className="text-lg font-bold text-blue-700">{snapshot.stats.fixesApplied}</div>
            </div>
          </section>

          <div className="flex gap-1 border-b border-slate-200 pb-1" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={tabView === 'fixes'}
              onClick={() => setTabView('fixes')}
              className={`px-2.5 py-1 text-xs font-semibold rounded ${
                tabView === 'fixes' ? 'bg-blue-700 text-white' : 'text-slate-700 hover:bg-slate-200'
              }`}
            >
              Fix Log ({snapshot.fixLog.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tabView === 'tree'}
              onClick={() => setTabView('tree')}
              className={`px-2.5 py-1 text-xs font-semibold rounded ${
                tabView === 'tree' ? 'bg-blue-700 text-white' : 'text-slate-700 hover:bg-slate-200'
              }`}
            >
              Names Tree ({snapshot.stats.beforeNamesCount} → {snapshot.stats.afterNamesCount})
            </button>
          </div>

          {tabView === 'fixes' ? (
            <ul className="space-y-1.5 max-h-64 overflow-y-auto pr-1" aria-label="Applied fixes">
              {snapshot.fixLog.length === 0 ? (
                <li className="text-xs text-slate-600 py-4 text-center">
                  No repairs applied yet.
                </li>
              ) : (
                snapshot.fixLog.map((entry) => (
                  <li key={entry.id} className="p-2 bg-white rounded border border-slate-200 text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900">{entry.fixerId}</span>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                          entry.source === 'ai'
                            ? 'bg-purple-100 text-purple-900 border border-purple-300'
                            : 'bg-slate-100 text-slate-800 border border-slate-300'
                        }`}
                      >
                        {entry.source === 'ai'
                          ? `AI (${entry.confidence || 'medium'})`
                          : 'Rule'}
                      </span>
                    </div>
                    <div className="text-slate-700 truncate">{entry.after}</div>
                  </li>
                ))
              )}
            </ul>
          ) : (
            <div className="max-h-64 overflow-y-auto space-y-1.5 text-xs" aria-label="Accessible Names Comparison">
              {snapshot.stats.afterAccessibleNames.slice(0, 30).map((item, idx) => {
                const beforeMatch = snapshot.stats.beforeAccessibleNames.find(
                  (b) => b.selector === item.selector,
                );
                return (
                  <div key={`${item.selector}-${idx}`} className="p-2 bg-white rounded border border-slate-200">
                    <div className="font-semibold text-slate-800">
                      [{item.role}] {item.tag}
                    </div>
                    <div className="text-rose-700">Before: {beforeMatch?.name || '(unnamed)'}</div>
                    <div className="text-emerald-700">After: {item.name}</div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}
    </main>
  );
}
