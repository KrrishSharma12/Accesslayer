import React, { useEffect, useState } from 'react';
import type { ExtensionSiteSettings, ProfileId, ProfileSettings } from '@accesslayer/shared';
import { Sliders, ShieldCheck, Sparkles, Terminal, Activity, RotateCcw } from 'lucide-react';
import type { EngineStateSnapshot } from '../content/engine.js';
import { DEFAULT_PROFILES } from '../content/storage.js';
import { PROFILE_PRESETS, toggleProfileInSettings } from '../profiles/presets.js';

type PopupTab = 'summary' | 'profiles' | 'logs';
type LogSubView = 'fixes' | 'tree';

export function App() {
  const [snapshot, setSnapshot] = useState<EngineStateSnapshot | null>(null);
  const [error, setError] = useState<string>('');
  const [activeTab, setActiveTab] = useState<PopupTab>('summary');
  const [logSubView, setLogSubView] = useState<LogSubView>('fixes');
  const [targetTabId, setTargetTabId] = useState<number | null>(null);

  const sendToPage = async (message: Record<string, unknown>) => {
    const trySend = async (tabId: number) => {
      try {
        return await chrome.tabs.sendMessage(tabId, message);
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

    setError('Reload the page or open an http/https tab to activate AccessLayer.');
  };

  useEffect(() => {
    void sendToPage({ type: 'AL_GET_STATE' });
  }, []);

  const updateSettings = async (next: ExtensionSiteSettings) => {
    setSnapshot((prev) => (prev ? { ...prev, settings: next } : prev));
    await sendToPage({ type: 'AL_UPDATE_SETTINGS', payload: next });
  };

  const updateProfiles = async (nextProfiles: ProfileSettings) => {
    if (!snapshot) return;
    await updateSettings({ ...snapshot.settings, profiles: nextProfiles });
  };

  const toggleSite = async () => {
    if (!snapshot) return;
    const { host, settings, enabledForSite } = snapshot;
    const disabledHosts = enabledForSite
      ? Array.from(new Set([...settings.disabledHosts, host]))
      : settings.disabledHosts.filter((h) => h !== host);
    await updateSettings({ ...settings, disabledHosts });
  };

  const openCommandBar = async () => {
    if (targetTabId !== null) {
      await chrome.tabs.sendMessage(targetTabId, { type: 'AL_TOGGLE_COMMAND_BAR' }).catch(() => {});
      window.close();
    }
  };

  const profileOrder: ProfileId[] = ['low-vision', 'dyslexia', 'motor', 'screen-reader'];

  return (
    <main className="p-3.5 space-y-3 text-slate-900 bg-slate-50 min-h-[500px]">
      <header className="flex items-center justify-between border-b border-slate-200 pb-2.5">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-md bg-blue-800 text-white flex items-center justify-center font-bold text-sm">
            A
          </div>
          <div>
            <h1 className="text-sm font-bold text-slate-950 leading-tight">AccessLayer</h1>
            <p className="text-[11px] text-slate-600 leading-tight">{snapshot?.host || 'Active Tab'}</p>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => void sendToPage({ type: 'AL_RESCAN' })}
            className="px-2.5 py-1.5 text-xs font-semibold rounded bg-slate-200 text-slate-900 hover:bg-slate-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-700"
          >
            Re-scan
          </button>
          <button
            type="button"
            onClick={() => void toggleSite()}
            aria-pressed={snapshot?.enabledForSite ?? true}
            className={`px-2.5 py-1.5 text-xs font-semibold rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-700 ${
              snapshot?.enabledForSite
                ? 'bg-emerald-700 text-white hover:bg-emerald-800'
                : 'bg-rose-700 text-white hover:bg-rose-800'
            }`}
          >
            {snapshot?.enabledForSite ? 'Active' : 'Disabled'}
          </button>
        </div>
      </header>

      {error && (
        <div role="alert" className="p-2.5 rounded bg-amber-50 border border-amber-300 text-xs text-amber-950">
          {error}
        </div>
      )}

      {snapshot && (
        <>
          <nav aria-label="Extension Sections" className="grid grid-cols-3 gap-1 bg-slate-200 p-1 rounded-lg" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'summary'}
              onClick={() => setActiveTab('summary')}
              className={`flex items-center justify-center gap-1 py-1.5 text-xs font-semibold rounded-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-700 ${
                activeTab === 'summary' ? 'bg-white text-blue-900 shadow-sm' : 'text-slate-700 hover:text-slate-950'
              }`}
            >
              <Activity className="w-3.5 h-3.5" aria-hidden="true" />
              Summary
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'profiles'}
              onClick={() => setActiveTab('profiles')}
              className={`flex items-center justify-center gap-1 py-1.5 text-xs font-semibold rounded-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-700 ${
                activeTab === 'profiles' ? 'bg-white text-blue-900 shadow-sm' : 'text-slate-700 hover:text-slate-950'
              }`}
            >
              <Sliders className="w-3.5 h-3.5" aria-hidden="true" />
              Profiles ({snapshot.settings.profiles.activeProfiles.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'logs'}
              onClick={() => setActiveTab('logs')}
              className={`flex items-center justify-center gap-1 py-1.5 text-xs font-semibold rounded-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-700 ${
                activeTab === 'logs' ? 'bg-white text-blue-900 shadow-sm' : 'text-slate-700 hover:text-slate-950'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
              Logs ({snapshot.fixLog.length})
            </button>
          </nav>

          {activeTab === 'summary' && (
            <div className="space-y-3" role="tabpanel" aria-label="Repair Summary">
              <section aria-label="Violation Summary" className="grid grid-cols-3 gap-2 text-center">
                <div className="p-2 bg-white rounded-lg border border-slate-200">
                  <div className="text-[11px] font-medium text-slate-600">Before</div>
                  <div className="text-lg font-bold text-rose-700">{snapshot.stats.beforeViolations}</div>
                </div>
                <div className="p-2 bg-white rounded-lg border border-slate-200">
                  <div className="text-[11px] font-medium text-slate-600">After</div>
                  <div className="text-lg font-bold text-emerald-700">{snapshot.stats.afterViolations}</div>
                </div>
                <div className="p-2 bg-white rounded-lg border border-slate-200">
                  <div className="text-[11px] font-medium text-slate-600">Repaired</div>
                  <div className="text-lg font-bold text-blue-800">{snapshot.stats.fixesApplied}</div>
                </div>
              </section>

              <div className="p-2.5 bg-white rounded-lg border border-slate-200 flex items-center justify-between text-xs">
                <div>
                  <span className="font-semibold text-slate-900">Named Elements: </span>
                  <span className="text-slate-700">
                    {snapshot.stats.beforeNamesCount} → {snapshot.stats.afterNamesCount}
                  </span>
                </div>
                <span className="text-[11px] text-slate-600">{snapshot.stats.scanDurationMs}ms</span>
              </div>

              <button
                type="button"
                onClick={() => void openCommandBar()}
                className="w-full py-2 px-3 rounded-lg bg-blue-800 text-white text-xs font-semibold flex items-center justify-center gap-2 hover:bg-blue-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
              >
                <Terminal className="w-3.5 h-3.5" aria-hidden="true" />
                Voice &amp; Keyboard Command Bar (Alt+Shift+A)
              </button>

              <fieldset className="p-2.5 bg-white rounded-lg border border-slate-200 space-y-2">
                <legend className="text-[11px] font-bold uppercase tracking-wide text-slate-700 px-1">
                  Privacy &amp; AI Consent
                </legend>
                <label className="flex items-start gap-2 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={snapshot.settings.aiEnabled}
                    onChange={(e) =>
                      void updateSettings({ ...snapshot.settings, aiEnabled: e.target.checked })
                    }
                    className="mt-0.5 rounded border-slate-400"
                  />
                  <span>
                    <strong className="text-slate-900 inline-flex items-center gap-1">
                      <Sparkles className="w-3 h-3 text-purple-700" aria-hidden="true" />
                      Enable AI alt-text &amp; label inference
                    </strong>
                    <span className="block text-[11px] text-slate-600">
                      Sends only cropped element image/context to local proxy. AI labels are marked.
                    </span>
                  </span>
                </label>

                <label className="flex items-start gap-2 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={snapshot.settings.telemetryOptIn}
                    onChange={(e) =>
                      void updateSettings({ ...snapshot.settings, telemetryOptIn: e.target.checked })
                    }
                    className="mt-0.5 rounded border-slate-400"
                  />
                  <span>
                    <strong className="text-slate-900">Share anonymous impact counts</strong>
                    <span className="block text-[11px] text-slate-600">
                      Opt-in counts by domain only. Zero URLs, content, or PII.
                    </span>
                  </span>
                </label>
              </fieldset>

              <p className="text-[11px] text-slate-600 leading-snug">
                AccessLayer is a runtime repair layer, not a substitute for accessible design; complex workflows still benefit from source-level fixes.
              </p>
            </div>
          )}

          {activeTab === 'profiles' && (
            <div className="space-y-3" role="tabpanel" aria-label="Personalization Profiles">
              <div className="grid grid-cols-2 gap-2">
                {profileOrder.map((pid) => {
                  const preset = PROFILE_PRESETS[pid];
                  const active = snapshot.settings.profiles.activeProfiles.includes(pid);
                  return (
                    <button
                      key={pid}
                      type="button"
                      aria-pressed={active}
                      onClick={() =>
                        void updateProfiles(
                          toggleProfileInSettings(snapshot.settings.profiles, pid),
                        )
                      }
                      className={`p-2 text-left rounded-lg border text-xs transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-700 ${
                        active
                          ? 'bg-blue-50 border-blue-700 text-blue-950'
                          : 'bg-white border-slate-200 text-slate-800 hover:border-slate-400'
                      }`}
                    >
                      <div className="font-bold flex items-center justify-between">
                        <span>{preset.label}</span>
                        {active && <span className="text-[10px] px-1.5 py-0.5 bg-blue-700 text-white rounded">ON</span>}
                      </div>
                      <div className="text-[11px] text-slate-600 mt-0.5 leading-snug">{preset.tagline}</div>
                    </button>
                  );
                })}
              </div>

              <div className="p-2.5 bg-white rounded-lg border border-slate-200 space-y-2.5 text-xs">
                <div>
                  <div className="flex justify-between font-medium text-slate-800">
                    <label htmlFor="al-font-scale">Font Size</label>
                    <span>{snapshot.settings.profiles.fontScale}%</span>
                  </div>
                  <input
                    id="al-font-scale"
                    type="range"
                    min={100}
                    max={200}
                    step={5}
                    value={snapshot.settings.profiles.fontScale}
                    onChange={(e) =>
                      void updateProfiles({
                        ...snapshot.settings.profiles,
                        fontScale: Number(e.target.value),
                      })
                    }
                    className="w-full accent-blue-700"
                  />
                </div>

                <div>
                  <div className="flex justify-between font-medium text-slate-800">
                    <label htmlFor="al-letter-spacing">Letter Spacing</label>
                    <span>{snapshot.settings.profiles.letterSpacing.toFixed(2)}em</span>
                  </div>
                  <input
                    id="al-letter-spacing"
                    type="range"
                    min={0}
                    max={0.16}
                    step={0.01}
                    value={snapshot.settings.profiles.letterSpacing}
                    onChange={(e) =>
                      void updateProfiles({
                        ...snapshot.settings.profiles,
                        letterSpacing: Number(e.target.value),
                      })
                    }
                    className="w-full accent-blue-700"
                  />
                </div>

                <div>
                  <div className="flex justify-between font-medium text-slate-800">
                    <label htmlFor="al-line-height">Line Height</label>
                    <span>{snapshot.settings.profiles.lineHeight.toFixed(1)}</span>
                  </div>
                  <input
                    id="al-line-height"
                    type="range"
                    min={1.4}
                    max={2.2}
                    step={0.1}
                    value={snapshot.settings.profiles.lineHeight}
                    onChange={(e) =>
                      void updateProfiles({
                        ...snapshot.settings.profiles,
                        lineHeight: Number(e.target.value),
                      })
                    }
                    className="w-full accent-blue-700"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2 pt-1 border-t border-slate-100">
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={snapshot.settings.profiles.contrastTarget === 7}
                      onChange={(e) =>
                        void updateProfiles({
                          ...snapshot.settings.profiles,
                          contrastTarget: e.target.checked ? 7 : 4.5,
                        })
                      }
                    />
                    <span>7:1 Contrast</span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={snapshot.settings.profiles.highContrastTheme}
                      onChange={(e) =>
                        void updateProfiles({
                          ...snapshot.settings.profiles,
                          highContrastTheme: e.target.checked,
                        })
                      }
                    />
                    <span>Dark High-Contrast</span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={snapshot.settings.profiles.readingRuler}
                      onChange={(e) =>
                        void updateProfiles({
                          ...snapshot.settings.profiles,
                          readingRuler: e.target.checked,
                        })
                      }
                    />
                    <span>Reading Ruler</span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={snapshot.settings.profiles.enlargeTargets}
                      onChange={(e) =>
                        void updateProfiles({
                          ...snapshot.settings.profiles,
                          enlargeTargets: e.target.checked,
                        })
                      }
                    />
                    <span>44px+ Targets</span>
                  </label>
                </div>
              </div>

              <button
                type="button"
                onClick={() => void updateProfiles(structuredClone(DEFAULT_PROFILES))}
                className="w-full py-1.5 text-xs font-semibold text-slate-700 bg-slate-200 rounded hover:bg-slate-300 flex items-center justify-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                Reset Profile Settings
              </button>
            </div>
          )}

          {activeTab === 'logs' && (
            <div className="space-y-2" role="tabpanel" aria-label="Logs and Accessible Names">
              <div className="flex gap-1 border-b border-slate-200 pb-1.5">
                <button
                  type="button"
                  onClick={() => setLogSubView('fixes')}
                  className={`px-2.5 py-1 text-xs font-semibold rounded ${
                    logSubView === 'fixes' ? 'bg-blue-800 text-white' : 'text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  Fix Log ({snapshot.fixLog.length})
                </button>
                <button
                  type="button"
                  onClick={() => setLogSubView('tree')}
                  className={`px-2.5 py-1 text-xs font-semibold rounded ${
                    logSubView === 'tree' ? 'bg-blue-800 text-white' : 'text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  Names Tree ({snapshot.stats.beforeNamesCount} → {snapshot.stats.afterNamesCount})
                </button>
              </div>

              {logSubView === 'fixes' ? (
                <ul className="space-y-1.5 max-h-72 overflow-y-auto pr-1" aria-label="Applied fixes">
                  {snapshot.fixLog.length === 0 ? (
                    <li className="text-xs text-slate-600 py-4 text-center">No repairs applied yet.</li>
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
                <div className="max-h-72 overflow-y-auto space-y-1.5 text-xs" aria-label="Accessible Names Comparison">
                  {snapshot.stats.afterAccessibleNames.slice(0, 40).map((item, idx) => {
                    const beforeMatch = snapshot.stats.beforeAccessibleNames.find(
                      (b) => b.selector === item.selector,
                    );
                    return (
                      <div key={`${item.selector}-${idx}`} className="p-2 bg-white rounded border border-slate-200">
                        <div className="font-semibold text-slate-800">
                          [{item.role}] {item.tag}
                        </div>
                        <div className="text-rose-700">Before: {beforeMatch?.name || '(unnamed)'}</div>
                        <div className="text-emerald-800">After: {item.name}</div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </>
      )}
    </main>
  );
}
