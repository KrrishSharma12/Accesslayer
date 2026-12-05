// AccessLayer MV3 Background Service Worker

chrome.commands.onCommand.addListener(async (command) => {
  if (command === 'toggle-command-bar') {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab?.id) {
      chrome.tabs.sendMessage(tab.id, { type: 'AL_TOGGLE_COMMAND_BAR' }).catch(() => {
        // Tab may not have content script (e.g. chrome://)
      });
    }
  }
});

declare const __AL_API_BASE_URL__: string | undefined;

const DEFAULT_API_URL =
  typeof __AL_API_BASE_URL__ !== 'undefined'
    ? __AL_API_BASE_URL__
    : 'https://accesslayer.onrender.com';

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message || typeof message.type !== 'string') return false;
  const baseUrl = (message.apiBaseUrl as string | undefined) || DEFAULT_API_URL;

  if (message.type === 'AL_AI_DESCRIBE_IMAGE') {
    fetch(`${baseUrl}/api/ai/describe-image`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(message.payload),
    })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((data) => sendResponse({ ok: true, data }))
      .catch(() => sendResponse({ ok: false }));
    return true;
  }

  if (message.type === 'AL_AI_INFER_LABEL') {
    fetch(`${baseUrl}/api/ai/infer-label`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(message.payload),
    })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((data) => sendResponse({ ok: true, data }))
      .catch(() => sendResponse({ ok: false }));
    return true;
  }

  if (message.type === 'AL_AI_PARSE_COMMAND') {
    fetch(`${baseUrl}/api/ai/parse-command`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(message.payload),
    })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((data) => sendResponse({ ok: true, data }))
      .catch(() => sendResponse({ ok: false }));
    return true;
  }

  if (message.type === 'AL_TELEMETRY') {
    fetch(`${baseUrl}/api/telemetry`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(message.payload),
    }).catch(() => {
      // Best-effort anonymous opt-in telemetry
    });
    return false;
  }

  return false;
});
