import type { ExtensionSiteSettings } from '@accesslayer/shared';
import { applyProfilesToDocument } from '../profiles/index.js';
import { CommandBarController } from '../voice/index.js';
import { AccessLayerEngine } from './engine.js';
import { saveSettings } from './storage.js';

const engine = new AccessLayerEngine((settings) => {
  const host = window.location.hostname || 'localhost';
  const enabled = settings.enabled && !settings.disabledHosts.includes(host);
  applyProfilesToDocument(document, settings.profiles, enabled);
});

const commandBar = new CommandBarController({
  getSettings: () => engine.getSnapshot().settings,
  updateSettings: async (next) => {
    await saveSettings(next);
    return engine.updateSettings(next);
  },
  announce: (msg) => engine.announce(msg),
});

// Initialize engine and Alt+Shift+A shortcut on document_idle
void engine.init();
commandBar.initShortcut();

if (typeof chrome !== 'undefined' && chrome.runtime?.onMessage) {
  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (!message || typeof message.type !== 'string') return false;

    if (message.type === 'AL_GET_STATE') {
      sendResponse({ ok: true, data: engine.getSnapshot() });
      return false;
    }

    if (message.type === 'AL_RESCAN') {
      engine
        .scanAndRepair()
        .then((data) => sendResponse({ ok: true, data }))
        .catch((err) => sendResponse({ ok: false, error: String(err) }));
      return true;
    }

    if (message.type === 'AL_UPDATE_SETTINGS') {
      const next = message.payload as ExtensionSiteSettings;
      saveSettings(next)
        .then(() => engine.updateSettings(next))
        .then((data) => sendResponse({ ok: true, data }))
        .catch((err) => sendResponse({ ok: false, error: String(err) }));
      return true;
    }

    if (message.type === 'AL_REVERT_ALL') {
      engine.revertAll();
      sendResponse({ ok: true, data: engine.getSnapshot() });
      return false;
    }

    if (message.type === 'AL_TOGGLE_COMMAND_BAR') {
      commandBar.toggle();
      sendResponse({ ok: true });
      return false;
    }

    return false;
  });
}
