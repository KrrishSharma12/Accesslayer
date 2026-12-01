import axe from 'axe-core';
import type {
  AxeViolationSummary,
  ExtensionSiteSettings,
  FixLogEntry,
  ImpactLevel,
  ScanStats,
} from '@accesslayer/shared';
import {
  ALL_FIXERS,
  getUniqueSelector,
  revertElementState,
  type DescribeImageInput,
  type DescribeImageOutput,
  type FixerContext,
  type InferLabelInput,
  type InferLabelOutput,
} from '../fixers/index.js';
import { collectAccessibleNames } from './accessibleTree.js';
import { DEFAULT_SETTINGS, loadSettings, saveFixLogToStorage } from './storage.js';

export interface EngineStateSnapshot {
  host: string;
  enabledForSite: boolean;
  settings: ExtensionSiteSettings;
  stats: ScanStats;
  fixLog: FixLogEntry[];
  lastError?: string;
}

function scheduleIdle(): Promise<void> {
  return new Promise((resolve) => {
    if (typeof requestIdleCallback === 'function') {
      requestIdleCallback(() => resolve(), { timeout: 20 });
    } else {
      setTimeout(resolve, 0);
    }
  });
}

async function runAxeScan(doc: Document): Promise<AxeViolationSummary[]> {
  const result = await axe.run(
    {
      include: [doc.documentElement],
      exclude: ['[data-al-ui="true"]'],
    },
    {
      resultTypes: ['violations'],
    },
  );

  return result.violations.map((v) => ({
    id: v.id,
    impact: (v.impact as ImpactLevel) || 'moderate',
    description: v.description,
    help: v.help,
    helpUrl: v.helpUrl,
    tags: v.tags,
    nodes: v.nodes.map((n) => ({
      html: n.html,
      target: n.target.map((t) => (typeof t === 'string' ? t : t.join(' '))),
      failureSummary: n.failureSummary,
    })),
  }));
}

function queryViolationNodes(doc: Document, targets: string[]): Element[] {
  const found: Element[] = [];
  for (const sel of targets) {
    try {
      const el = doc.querySelector(sel);
      if (el && !el.closest('[data-al-ui="true"]')) {
        found.push(el);
      }
    } catch {
      // Ignore invalid shadow/complex selectors
    }
  }
  return found;
}

export class AccessLayerEngine {
  private settings: ExtensionSiteSettings = structuredClone(DEFAULT_SETTINGS);
  private fixLog: FixLogEntry[] = [];
  private baselineCaptured = false;
  private baselineViolations = 0;
  private baselineCritical = 0;
  private baselineNames: ScanStats['beforeAccessibleNames'] = [];
  private latestStats: ScanStats = {
    beforeViolations: 0,
    afterViolations: 0,
    beforeCritical: 0,
    afterCritical: 0,
    fixesApplied: 0,
    aiFixesApplied: 0,
    scanDurationMs: 0,
    beforeNamesCount: 0,
    afterNamesCount: 0,
    beforeAccessibleNames: [],
    afterAccessibleNames: [],
  };
  private observer: MutationObserver | null = null;
  private debounceTimer: ReturnType<typeof setTimeout> | null = null;
  private isRunning = false;
  private liveRegion: HTMLElement | null = null;
  private onProfilesChanged?: (settings: ExtensionSiteSettings) => void;

  constructor(onProfilesChanged?: (settings: ExtensionSiteSettings) => void) {
    this.onProfilesChanged = onProfilesChanged;
  }

  public isSiteEnabled(): boolean {
    const host = window.location.hostname || 'localhost';
    return this.settings.enabled && !this.settings.disabledHosts.includes(host);
  }

  public getSnapshot(): EngineStateSnapshot {
    return {
      host: window.location.hostname || 'localhost',
      enabledForSite: this.isSiteEnabled(),
      settings: this.settings,
      stats: this.latestStats,
      fixLog: this.fixLog,
    };
  }

  public async init(): Promise<void> {
    this.settings = await loadSettings();
    this.onProfilesChanged?.(this.settings);
    this.ensureLiveRegion();

    if (this.isSiteEnabled()) {
      await this.scanAndRepair();
      this.startObserver();
    } else {
      await this.captureBaselineOnly();
    }
  }

  public async updateSettings(next: ExtensionSiteSettings): Promise<EngineStateSnapshot> {
    const wasEnabled = this.isSiteEnabled();
    this.settings = next;
    this.onProfilesChanged?.(this.settings);
    const nowEnabled = this.isSiteEnabled();

    if (!nowEnabled) {
      this.stopObserver();
      this.revertAll();
      await this.captureBaselineOnly();
    } else {
      if (wasEnabled) {
        // Re-apply cleanly if profile settings (like 7:1 contrast or 44px targets) changed
        this.revertAll();
      }
      await this.scanAndRepair();
      this.startObserver();
    }
    return this.getSnapshot();
  }

  private ensureLiveRegion(): void {
    if (this.liveRegion && document.body.contains(this.liveRegion)) return;
    const region = document.createElement('div');
    region.id = 'accesslayer-aria-live';
    region.setAttribute('aria-live', 'polite');
    region.setAttribute('aria-atomic', 'true');
    region.setAttribute('data-al-ui', 'true');
    region.style.cssText =
      'position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0;';
    document.body.appendChild(region);
    this.liveRegion = region;
  }

  public announce(message: string): void {
    if (!this.liveRegion) this.ensureLiveRegion();
    if (this.liveRegion) {
      this.liveRegion.textContent = '';
      setTimeout(() => {
        if (this.liveRegion) this.liveRegion.textContent = message;
      }, 30);
    }
  }

  private async getLocalAiCache<T>(key: string): Promise<T | null> {
    if (typeof chrome === 'undefined' || !chrome.storage?.local) return null;
    return new Promise((resolve) => {
      chrome.storage.local.get(['accesslayer_ai_cache'], (res) => {
        const map = (res['accesslayer_ai_cache'] as Record<string, T> | undefined) || {};
        resolve(map[key] ?? null);
      });
    });
  }

  private async setLocalAiCache<T>(key: string, val: T): Promise<void> {
    if (typeof chrome === 'undefined' || !chrome.storage?.local) return;
    return new Promise((resolve) => {
      chrome.storage.local.get(['accesslayer_ai_cache'], (res) => {
        const map = (res['accesslayer_ai_cache'] as Record<string, T> | undefined) || {};
        map[key] = val;
        // Keep cache bounded to 150 entries
        const keys = Object.keys(map);
        if (keys.length > 150) {
          delete map[keys[0]!];
        }
        chrome.storage.local.set({ accesslayer_ai_cache: map }, () => resolve());
      });
    });
  }

  private hashKey(raw: string): string {
    let h = 2166136261;
    for (let i = 0; i < raw.length; i++) {
      h ^= raw.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return `h${(h >>> 0).toString(16)}_${raw.length}`;
  }

  private async callAiDescribeImage(input: DescribeImageInput): Promise<DescribeImageOutput | null> {
    if (!this.settings.aiEnabled) return null;
    const cacheKey = this.hashKey(`img:${input.imageBase64 || input.imageUrl || input.filename}`);
    const cached = await this.getLocalAiCache<DescribeImageOutput>(cacheKey);
    if (cached) return cached;

    if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
      return new Promise((resolve) => {
        chrome.runtime.sendMessage(
          { type: 'AL_AI_DESCRIBE_IMAGE', payload: input, apiBaseUrl: this.settings.apiBaseUrl },
          (res) => {
            if (res?.ok && res.data) {
              const out = res.data as DescribeImageOutput;
              void this.setLocalAiCache(cacheKey, out);
              resolve(out);
            } else {
              resolve(null);
            }
          },
        );
      });
    }
    return null;
  }

  private async callAiInferLabel(input: InferLabelInput): Promise<InferLabelOutput | null> {
    if (!this.settings.aiEnabled) return null;
    const cacheKey = this.hashKey(`lbl:${input.tag}:${input.htmlSnippet}`);
    const cached = await this.getLocalAiCache<InferLabelOutput>(cacheKey);
    if (cached) return cached;

    if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
      return new Promise((resolve) => {
        chrome.runtime.sendMessage(
          { type: 'AL_AI_INFER_LABEL', payload: input, apiBaseUrl: this.settings.apiBaseUrl },
          (res) => {
            if (res?.ok && res.data) {
              const out = res.data as InferLabelOutput;
              void this.setLocalAiCache(cacheKey, out);
              resolve(out);
            } else {
              resolve(null);
            }
          },
        );
      });
    }
    return null;
  }

  private async captureBaselineOnly(): Promise<void> {
    try {
      const violations = await runAxeScan(document);
      const count = violations.reduce((acc, v) => acc + Math.max(1, v.nodes.length), 0);
      const crit = violations
        .filter((v) => v.impact === 'critical')
        .reduce((acc, v) => acc + Math.max(1, v.nodes.length), 0);
      const names = collectAccessibleNames(document);

      this.baselineViolations = count;
      this.baselineCritical = crit;
      this.baselineNames = names;
      this.baselineCaptured = true;

      this.latestStats = {
        beforeViolations: count,
        afterViolations: count,
        beforeCritical: crit,
        afterCritical: crit,
        fixesApplied: 0,
        aiFixesApplied: 0,
        scanDurationMs: 0,
        beforeNamesCount: names.filter((n) => n.name !== '(unnamed)').length,
        afterNamesCount: names.filter((n) => n.name !== '(unnamed)').length,
        beforeAccessibleNames: names,
        afterAccessibleNames: names,
      };
    } catch {
      // Safe no-op if document is transitioning
    }
  }

  public async scanAndRepair(): Promise<EngineStateSnapshot> {
    if (this.isRunning || !this.isSiteEnabled()) {
      return this.getSnapshot();
    }
    this.isRunning = true;
    const t0 = performance.now();

    try {
      const beforeViolationsList = await runAxeScan(document);
      if (!this.baselineCaptured) {
        this.baselineViolations = beforeViolationsList.reduce(
          (acc, v) => acc + Math.max(1, v.nodes.length),
          0,
        );
        this.baselineCritical = beforeViolationsList
          .filter((v) => v.impact === 'critical')
          .reduce((acc, v) => acc + Math.max(1, v.nodes.length), 0);
        this.baselineNames = collectAccessibleNames(document);
        this.baselineCaptured = true;
      }

      const ctx: FixerContext = {
        document,
        profiles: this.settings.profiles,
        aiEnabled: this.settings.aiEnabled,
        describeImage: (input) => this.callAiDescribeImage(input),
        inferLabel: (input) => this.callAiInferLabel(input),
        announce: (msg) => this.announce(msg),
      };

      const fixerCounts: Record<string, number> = {};
      let newFixes = 0;

      // 1. Apply fixers for axe-core violations
      for (const violation of beforeViolationsList) {
        const matchingFixers = ALL_FIXERS.filter((f) => f.matches(violation));
        if (matchingFixers.length === 0) continue;

        for (const fixer of matchingFixers) {
          for (const nodeInfo of violation.nodes) {
            const targets = queryViolationNodes(document, nodeInfo.target);
            for (const el of targets) {
              try {
                const res = await fixer.apply(el, ctx);
                if (res.applied) {
                  newFixes++;
                  fixerCounts[fixer.id] = (fixerCounts[fixer.id] || 0) + 1;
                  this.fixLog.push({
                    id: `${fixer.id}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
                    fixerId: fixer.id,
                    issueId: res.issueId || violation.id,
                    selector: getUniqueSelector(el),
                    before: res.before,
                    after: res.after,
                    timestamp: Date.now(),
                    source: res.source,
                    confidence: res.confidence,
                    description: res.description,
                  });
                }
              } catch {
                // Never break host page
              }
            }
          }
          await scheduleIdle();
        }
      }

      // 2. Apply heuristic DOM extra scanners (clickable divs, keyboard traps, tables, target size)
      for (const fixer of ALL_FIXERS) {
        if (!fixer.scanExtras) continue;
        let extras: Element[] = [];
        try {
          extras = fixer.scanExtras(document, ctx);
        } catch {
          extras = [];
        }
        for (const el of extras) {
          try {
            const res = await fixer.apply(el, ctx);
            if (res.applied) {
              newFixes++;
              fixerCounts[fixer.id] = (fixerCounts[fixer.id] || 0) + 1;
              this.fixLog.push({
                id: `${fixer.id}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
                fixerId: fixer.id,
                issueId: res.issueId || fixer.id,
                selector: getUniqueSelector(el),
                before: res.before,
                after: res.after,
                timestamp: Date.now(),
                source: res.source,
                confidence: res.confidence,
                description: res.description,
              });
            }
          } catch {
            // Never break host page
          }
        }
        await scheduleIdle();
      }

      // 3. Post-fix verification scan
      const afterViolationsList = await runAxeScan(document);
      const afterCount = afterViolationsList.reduce(
        (acc, v) => acc + Math.max(1, v.nodes.length),
        0,
      );
      const afterCrit = afterViolationsList
        .filter((v) => v.impact === 'critical')
        .reduce((acc, v) => acc + Math.max(1, v.nodes.length), 0);
      const afterNames = collectAccessibleNames(document);

      const durationMs = Math.round(performance.now() - t0);
      this.latestStats = {
        beforeViolations: this.baselineViolations,
        afterViolations: afterCount,
        beforeCritical: this.baselineCritical,
        afterCritical: afterCrit,
        fixesApplied: this.fixLog.length,
        aiFixesApplied: this.fixLog.filter((f) => f.source === 'ai').length,
        scanDurationMs: durationMs,
        beforeNamesCount: this.baselineNames.filter((n) => n.name !== '(unnamed)').length,
        afterNamesCount: afterNames.filter((n) => n.name !== '(unnamed)').length,
        beforeAccessibleNames: this.baselineNames,
        afterAccessibleNames: afterNames,
      };

      const host = window.location.hostname || 'localhost';
      await saveFixLogToStorage(host, this.fixLog);

      if (newFixes > 0 && this.settings.profiles.activeProfiles.includes('screen-reader')) {
        this.announce(`AccessLayer repaired ${newFixes} accessibility issues on this page.`);
      }

      if (newFixes > 0 && this.settings.telemetryOptIn && typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
        chrome.runtime.sendMessage({
          type: 'AL_TELEMETRY',
          apiBaseUrl: this.settings.apiBaseUrl,
          payload: {
            domain: host,
            fixesCount: newFixes,
            aiFixesCount: this.fixLog.slice(-newFixes).filter((f) => f.source === 'ai').length,
            fixerCounts,
          },
        });
      }
    } finally {
      this.isRunning = false;
    }

    return this.getSnapshot();
  }

  public revertAll(): void {
    const fixedNodes = document.querySelectorAll('[data-al-fixed]');
    for (const el of Array.from(fixedNodes)) {
      try {
        revertElementState(el);
      } catch {
        // Ignore
      }
    }
    document.getElementById('accesslayer-focus-styles')?.remove();
    document.getElementById('accesslayer-skip-link')?.remove();
    this.fixLog = [];
    this.baselineCaptured = false;
  }

  public startObserver(): void {
    if (this.observer) return;
    this.observer = new MutationObserver((mutations) => {
      const relevant = mutations.some((m) => {
        const target = m.target as Element | null;
        return target && !target.closest?.('[data-al-ui="true"]');
      });
      if (!relevant) return;

      if (this.debounceTimer) clearTimeout(this.debounceTimer);
      this.debounceTimer = setTimeout(() => {
        void this.scanAndRepair();
      }, 450);
    });

    this.observer.observe(document.body, {
      childList: true,
      subtree: true,
    });
  }

  public stopObserver(): void {
    if (this.observer) {
      this.observer.disconnect();
      this.observer = null;
    }
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }
  }
}
