import type { ExtensionSiteSettings, WhitelistedCommandAction } from '@accesslayer/shared';
import { getUniqueSelector, isElementVisible } from '../fixers/domUtils.js';
import { toggleProfileInSettings } from '../profiles/presets.js';
import {
  matchTargetsFuzzy,
  parseVoiceCommand,
  type InteractiveTargetItem,
} from './commandParser.js';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}
interface SpeechRecognitionResultLike {
  0: SpeechRecognitionAlternativeLike;
}
interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}
interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
}

export interface CommandBarDeps {
  getSettings: () => ExtensionSiteSettings;
  updateSettings: (next: ExtensionSiteSettings) => Promise<unknown>;
  announce: (msg: string) => void;
}

const BAR_HOST_ID = 'accesslayer-command-bar-host';

export class CommandBarController {
  private host: HTMLDivElement | null = null;
  private shadow: ShadowRoot | null = null;
  private previousFocus: Element | null = null;
  private isOpen = false;
  private headingIndex = 0;
  private recognition: SpeechRecognitionLike | null = null;
  private deps: CommandBarDeps;

  constructor(deps: CommandBarDeps) {
    this.deps = deps;
  }

  public initShortcut(): void {
    document.addEventListener('keydown', (e) => {
      if (e.altKey && e.shiftKey && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        this.toggle();
      }
    });
  }

  public toggle(): void {
    if (this.isOpen) {
      this.close();
    } else {
      this.open();
    }
  }

  public open(): void {
    if (this.isOpen) return;
    this.previousFocus = document.activeElement;
    this.isOpen = true;
    this.render();
    const input = this.shadow?.querySelector<HTMLInputElement>('#al-cmd-input');
    setTimeout(() => input?.focus(), 20);
  }

  public close(): void {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.stopListening();
    this.host?.remove();
    this.host = null;
    this.shadow = null;
    if (this.previousFocus instanceof HTMLElement) {
      this.previousFocus.focus();
    }
  }

  private speak(text: string): void {
    this.deps.announce(text);
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(text);
        utter.rate = 1.05;
        window.speechSynthesis.speak(utter);
      } catch {
        // Ignore if speech synthesis unavailable
      }
    }
  }

  private stopSpeaking(): void {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }

  private collectTargets(): Array<InteractiveTargetItem & { element: HTMLElement }> {
    const els = Array.from(
      document.querySelectorAll<HTMLElement>(
        'a, button, [role="button"], [role="link"], input[type="submit"], input[type="button"], div[onclick], span[onclick]',
      ),
    );
    const items: Array<InteractiveTargetItem & { element: HTMLElement }> = [];
    for (const el of els) {
      if (el.closest('[data-al-ui="true"]')) continue;
      if (!isElementVisible(el)) continue;
      const label = (
        el.getAttribute('aria-label') ||
        el.textContent ||
        el.getAttribute('title') ||
        (el as HTMLInputElement).value ||
        ''
      )
        .replace(/\s+/g, ' ')
        .trim();
      if (!label) continue;
      items.push({
        label,
        role: el.getAttribute('role') || el.tagName.toLowerCase(),
        selector: getUniqueSelector(el),
        element: el,
      });
    }
    return items;
  }

  private setFeedback(status: string, choices: Array<{ label: string; onPick: () => void }> = []): void {
    const statusEl = this.shadow?.querySelector('#al-cmd-status');
    const choicesEl = this.shadow?.querySelector('#al-cmd-choices');
    if (statusEl) statusEl.textContent = status;
    if (choicesEl) {
      choicesEl.innerHTML = '';
      for (const ch of choices) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'al-choice-btn';
        btn.textContent = ch.label;
        btn.addEventListener('click', ch.onPick);
        choicesEl.appendChild(btn);
      }
    }
  }

  private async runCommand(rawInput: string): Promise<void> {
    const trimmed = rawInput.trim();
    if (!trimmed) return;

    let action = parseVoiceCommand(trimmed);

    // Optional AI intent fallback (strictly whitelisted action schema)
    if (action.type === 'unknown' && this.deps.getSettings().aiEnabled) {
      const targets = this.collectTargets().map((t) => t.label);
      action = await this.callAiCommandFallback(trimmed, targets);
    }

    await this.executeAction(action);
  }

  private async callAiCommandFallback(
    transcript: string,
    availableTargets: string[],
  ): Promise<WhitelistedCommandAction> {
    if (typeof chrome === 'undefined' || !chrome.runtime?.sendMessage) {
      return { type: 'unknown', raw: transcript };
    }
    const settings = this.deps.getSettings();
    return new Promise((resolve) => {
      chrome.runtime.sendMessage(
        {
          type: 'AL_AI_PARSE_COMMAND',
          apiBaseUrl: settings.apiBaseUrl,
          payload: { transcript, availableTargets },
        },
        (res) => {
          if (res?.ok && res.data?.action) {
            resolve(res.data.action as WhitelistedCommandAction);
          } else {
            resolve({ type: 'unknown', raw: transcript });
          }
        },
      );
    });
  }

  private async executeAction(action: WhitelistedCommandAction): Promise<void> {
    const settings = this.deps.getSettings();

    switch (action.type) {
      case 'navigate':
      case 'click': {
        const allTargets = this.collectTargets();
        const matches = matchTargetsFuzzy(action.target, allTargets);
        if (matches.length === 0) {
          const msg = `No visible control matched "${action.target}".`;
          this.setFeedback(msg);
          this.speak(msg);
          return;
        }
        const exact = matches.find(
          (m) => m.label.toLowerCase() === action.target.toLowerCase(),
        );
        const chosenMatches = exact ? [exact] : matches;
        if (chosenMatches.length > 1) {
          const msg = `Found ${chosenMatches.length} matches for "${action.target}". Please pick one below:`;
          this.setFeedback(
            msg,
            chosenMatches.map((m, idx) => ({
              label: `${idx + 1}. ${m.label} (${m.role})`,
              onPick: () => {
                const targetObj = allTargets.find((t) => t.selector === m.selector);
                if (targetObj) {
                  this.activateTarget(targetObj.element, targetObj.label);
                }
              },
            })),
          );
          this.speak(msg);
          return;
        }
        const single = allTargets.find((t) => t.selector === chosenMatches[0]!.selector);
        if (single) {
          this.activateTarget(single.element, single.label);
        }
        return;
      }

      case 'scroll': {
        const dy = action.direction === 'down' ? 480 : -480;
        window.scrollBy({ top: dy, behavior: 'smooth' });
        const msg = `Scrolled ${action.direction}.`;
        this.setFeedback(msg);
        this.speak(msg);
        return;
      }

      case 'read-table': {
        const table = document.querySelector('table');
        if (!table) {
          const msg = 'No data table found on this page.';
          this.setFeedback(msg);
          this.speak(msg);
          return;
        }
        const rows = Array.from(table.querySelectorAll('tr')).slice(0, 6);
        const summary = rows
          .map((tr) =>
            Array.from(tr.querySelectorAll('th, td'))
              .map((c) => c.textContent?.trim())
              .filter(Boolean)
              .join(', '),
          )
          .join('. ');
        const msg = `Reading table: ${summary}`;
        this.setFeedback(msg);
        this.speak(msg);
        return;
      }

      case 'read-headings':
      case 'list-headings': {
        const headings = Array.from(document.querySelectorAll('h1, h2, h3, h4, h5, h6'))
          .filter((h) => !h.closest('[data-al-ui="true"]'))
          .map((h) => `${h.tagName}: ${h.textContent?.trim()}`);
        const msg = headings.length
          ? `Headings on page (${headings.length}): ${headings.join('; ')}`
          : 'No headings found on this page.';
        this.setFeedback(msg);
        this.speak(msg);
        return;
      }

      case 'next-heading': {
        const headings = Array.from(
          document.querySelectorAll<HTMLElement>('h1, h2, h3, h4, h5, h6'),
        ).filter((h) => !h.closest('[data-al-ui="true"]'));
        if (headings.length === 0) {
          this.setFeedback('No headings found.');
          this.speak('No headings found.');
          return;
        }
        const h = headings[this.headingIndex % headings.length]!;
        this.headingIndex++;
        h.setAttribute('tabindex', '-1');
        h.focus();
        h.scrollIntoView({ behavior: 'smooth', block: 'center' });
        const msg = `Heading ${h.tagName}: ${h.textContent?.trim()}`;
        this.setFeedback(msg);
        this.speak(msg);
        return;
      }

      case 'list-links': {
        const links = this.collectTargets()
          .filter((t) => t.role === 'link' || t.role === 'a')
          .slice(0, 12);
        const msg = links.length
          ? `Visible links: ${links.map((l) => l.label).join(', ')}`
          : 'No visible links found.';
        this.setFeedback(
          msg,
          links.map((l) => ({
            label: `Go to ${l.label}`,
            onPick: () => this.activateTarget(l.element, l.label),
          })),
        );
        this.speak(msg);
        return;
      }

      case 'read-page': {
        const main =
          document.querySelector('main, [role="main"], #main-container') || document.body;
        const snippet = (main.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 500);
        const msg = snippet || 'No readable text found.';
        this.setFeedback(`Reading page summary: ${msg}`);
        this.speak(msg);
        return;
      }

      case 'adjust-font': {
        const nextScale = Math.max(100, Math.min(200, settings.profiles.fontScale + action.delta));
        await this.deps.updateSettings({
          ...settings,
          profiles: { ...settings.profiles, fontScale: nextScale },
        });
        const msg = `Font size set to ${nextScale}%.`;
        this.setFeedback(msg);
        this.speak(msg);
        return;
      }

      case 'toggle-high-contrast': {
        const enabled = action.enabled ?? !settings.profiles.highContrastTheme;
        await this.deps.updateSettings({
          ...settings,
          profiles: { ...settings.profiles, highContrastTheme: enabled },
        });
        const msg = `High contrast theme turned ${enabled ? 'on' : 'off'}.`;
        this.setFeedback(msg);
        this.speak(msg);
        return;
      }

      case 'toggle-profile': {
        const currentlyOn = settings.profiles.activeProfiles.includes(action.profile);
        const targetState = action.enabled ?? !currentlyOn;
        if (targetState !== currentlyOn) {
          const nextProfiles = toggleProfileInSettings(settings.profiles, action.profile);
          await this.deps.updateSettings({ ...settings, profiles: nextProfiles });
        }
        const msg = `${action.profile} mode turned ${targetState ? 'on' : 'off'}.`;
        this.setFeedback(msg);
        this.speak(msg);
        return;
      }

      default: {
        const msg = `Sorry, I did not recognize "${action.raw}". Try "go to payments", "read the table", "list headings", or "turn on dyslexia mode".`;
        this.setFeedback(msg);
        this.speak(msg);
      }
    }
  }

  private activateTarget(el: HTMLElement, label: string): void {
    this.close();
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    el.focus();
    el.click();
    this.speak(`Activated ${label}`);
  }

  private startListening(lang = 'en-IN', retried = false): void {
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const Rec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!Rec) {
      this.setFeedback('SpeechRecognition is not available in this browser. Type your command above.');
      return;
    }

    this.stopListening();
    const rec = new Rec();
    rec.lang = lang;
    rec.interimResults = false;
    rec.maxAlternatives = 1;

    const micBtn = this.shadow?.querySelector<HTMLButtonElement>('#al-cmd-mic');
    if (micBtn) micBtn.textContent = 'Listening...';

    rec.onresult = (ev) => {
      const transcript = ev.results?.[0]?.[0]?.transcript || '';
      const input = this.shadow?.querySelector<HTMLInputElement>('#al-cmd-input');
      if (input) input.value = transcript;
      void this.runCommand(transcript);
    };
    rec.onerror = (ev) => {
      const code = ev.error || 'unavailable';
      if (code === 'network' && !retried) {
        this.startListening('en-US', true);
        return;
      }
      if (code === 'network') {
        this.setFeedback(
          'Browser voice recognition needs Google Chrome with internet access to Google speech services (Edge, Brave, and offline environments block it). Type a command above or click a quick command below:',
          [
            { label: 'go to payments', onPick: () => void this.runCommand('go to payments') },
            { label: 'read the table', onPick: () => void this.runCommand('read the table') },
            { label: 'list headings', onPick: () => void this.runCommand('list headings') },
            { label: 'turn on dyslexia mode', onPick: () => void this.runCommand('turn on dyslexia mode') },
          ],
        );
      } else if (code === 'not-allowed' || code === 'service-not-allowed') {
        this.setFeedback(
          'Microphone permission was denied. Allow microphone access for this site or type a command above.',
        );
      } else {
        this.setFeedback(`Voice input error (${code}). Type a command above instead.`);
      }
      this.shadow?.querySelector<HTMLInputElement>('#al-cmd-input')?.focus();
    };
    rec.onend = () => {
      if (micBtn) micBtn.textContent = 'Speak';
    };

    this.recognition = rec;
    try {
      rec.start();
    } catch {
      this.setFeedback('Could not start microphone. Type a command above instead.');
    }
  }

  private stopListening(): void {
    if (this.recognition) {
      try {
        this.recognition.stop();
      } catch {
        // Ignore
      }
      this.recognition = null;
    }
  }

  private render(): void {
    document.getElementById(BAR_HOST_ID)?.remove();

    const host = document.createElement('div');
    host.id = BAR_HOST_ID;
    host.setAttribute('data-al-ui', 'true');
    const shadow = host.attachShadow({ mode: 'open' });

    shadow.innerHTML = `
      <style>
        .al-backdrop {
          position: fixed;
          inset: 0;
          background: rgba(15, 23, 42, 0.65);
          z-index: 2147483645;
          display: flex;
          align-items: flex-start;
          justify-content: center;
          padding-top: 72px;
          font-family: system-ui, -apple-system, sans-serif;
        }
        .al-dialog {
          width: 92%;
          max-width: 560px;
          background: #ffffff;
          color: #0f172a;
          border-radius: 12px;
          border: 3px solid #1d4ed8;
          box-shadow: 0 20px 50px rgba(0, 0, 0, 0.35);
          padding: 18px;
        }
        .al-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 10px;
        }
        .al-title {
          font-size: 16px;
          font-weight: 700;
          margin: 0;
        }
        .al-row {
          display: flex;
          gap: 8px;
        }
        .al-input {
          flex: 1;
          padding: 10px 12px;
          font-size: 15px;
          border: 2px solid #94a3b8;
          border-radius: 8px;
        }
        .al-input:focus, .al-btn:focus, .al-choice-btn:focus {
          outline: 3px solid #2563eb;
          outline-offset: 2px;
        }
        .al-btn {
          padding: 10px 14px;
          font-size: 13px;
          font-weight: 700;
          border-radius: 8px;
          border: none;
          cursor: pointer;
          background: #1e40af;
          color: #ffffff;
        }
        .al-btn-secondary {
          background: #e2e8f0;
          color: #0f172a;
        }
        .al-status {
          margin-top: 12px;
          padding: 10px;
          border-radius: 8px;
          background: #f8fafc;
          border: 1px solid #cbd5e1;
          font-size: 13px;
          line-height: 1.45;
        }
        .al-choices {
          display: flex;
          flex-wrap: wrap;
          gap: 6px;
          margin-top: 8px;
        }
        .al-choice-btn {
          padding: 6px 10px;
          font-size: 12px;
          font-weight: 600;
          border-radius: 6px;
          background: #eff6ff;
          border: 1px solid #1d4ed8;
          color: #1e3a8a;
          cursor: pointer;
        }
        .al-hints {
          margin-top: 10px;
          font-size: 11px;
          color: #475569;
        }
      </style>
      <div class="al-backdrop">
        <div class="al-dialog" role="dialog" aria-modal="true" aria-labelledby="al-cmd-title">
          <div class="al-header">
            <h2 class="al-title" id="al-cmd-title">AccessLayer Voice &amp; Command Bar</h2>
            <div class="al-row">
              <button type="button" id="al-cmd-stop" class="al-btn al-btn-secondary">Stop Speech</button>
              <button type="button" id="al-cmd-close" class="al-btn al-btn-secondary" aria-label="Close command bar">Close</button>
            </div>
          </div>
          <form id="al-cmd-form" class="al-row">
            <input
              id="al-cmd-input"
              class="al-input"
              type="text"
              aria-label="Type or speak an accessibility command"
              placeholder='Try "go to payments", "read the table", "turn on dyslexia mode"'
            />
            <button type="submit" id="al-cmd-run" class="al-btn">Run</button>
            <button type="button" id="al-cmd-mic" class="al-btn al-btn-secondary">Speak</button>
          </form>
          <div id="al-cmd-status" class="al-status" role="status" aria-live="polite">
            Ready. Type a command or click Speak. Press Escape to close.
          </div>
          <div id="al-cmd-choices" class="al-choices"></div>
          <div class="al-hints">
            Examples: "go to payments" • "click proceed to pay" • "read the table" • "list headings" • "next heading" • "increase text size" • "high contrast on"
          </div>
        </div>
      </div>
    `;

    const dialog = shadow.querySelector<HTMLElement>('.al-dialog')!;
    const form = shadow.querySelector<HTMLFormElement>('#al-cmd-form')!;
    const input = shadow.querySelector<HTMLInputElement>('#al-cmd-input')!;
    const closeBtn = shadow.querySelector<HTMLButtonElement>('#al-cmd-close')!;
    const stopBtn = shadow.querySelector<HTMLButtonElement>('#al-cmd-stop')!;
    const micBtn = shadow.querySelector<HTMLButtonElement>('#al-cmd-mic')!;

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      void this.runCommand(input.value);
    });
    closeBtn.addEventListener('click', () => this.close());
    stopBtn.addEventListener('click', () => this.stopSpeaking());
    micBtn.addEventListener('click', () => this.startListening());

    // Focus trap + Escape inside command bar dialog
    dialog.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        this.close();
        return;
      }
      if (e.key === 'Tab') {
        const focusables = Array.from(
          dialog.querySelectorAll<HTMLElement>('button, input, [tabindex]:not([tabindex="-1"])'),
        );
        if (focusables.length === 0) return;
        const first = focusables[0]!;
        const last = focusables[focusables.length - 1]!;
        const active = shadow.activeElement as HTMLElement | null;
        if (e.shiftKey && active === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && active === last) {
          e.preventDefault();
          first.focus();
        }
      }
    });

    document.body.appendChild(host);
    this.host = host;
    this.shadow = shadow;
  }
}
