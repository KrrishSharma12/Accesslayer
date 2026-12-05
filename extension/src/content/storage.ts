import type {
  ExtensionSiteSettings,
  FixLogEntry,
  ProfileSettings,
} from '@accesslayer/shared';

export const DEFAULT_PROFILES: ProfileSettings = {
  activeProfiles: [],
  fontScale: 100,
  letterSpacing: 0,
  lineHeight: 1.5,
  contrastTarget: 4.5,
  highContrastTheme: false,
  readingRuler: false,
  enlargeTargets: false,
  boldFocusRing: false,
};

declare const __AL_API_BASE_URL__: string | undefined;

const DEFAULT_API_URL =
  typeof __AL_API_BASE_URL__ !== 'undefined'
    ? __AL_API_BASE_URL__
    : 'https://accesslayer.onrender.com';

export const DEFAULT_SETTINGS: ExtensionSiteSettings = {
  enabled: true,
  disabledHosts: [],
  aiEnabled: false,
  telemetryOptIn: false,
  apiBaseUrl: DEFAULT_API_URL,
  profiles: DEFAULT_PROFILES,
};

const SETTINGS_KEY = 'accesslayer_settings';
const FIXLOG_KEY = 'accesslayer_fixlog';

export async function loadSettings(): Promise<ExtensionSiteSettings> {
  if (typeof chrome === 'undefined' || !chrome.storage?.sync) {
    return structuredClone(DEFAULT_SETTINGS);
  }
  return new Promise((resolve) => {
    chrome.storage.sync.get([SETTINGS_KEY], (res) => {
      const saved = res[SETTINGS_KEY] as Partial<ExtensionSiteSettings> | undefined;
      if (!saved) {
        resolve(structuredClone(DEFAULT_SETTINGS));
        return;
      }
      resolve({
        ...DEFAULT_SETTINGS,
        ...saved,
        profiles: {
          ...DEFAULT_PROFILES,
          ...(saved.profiles || {}),
        },
      });
    });
  });
}

export async function saveSettings(settings: ExtensionSiteSettings): Promise<void> {
  if (typeof chrome === 'undefined' || !chrome.storage?.sync) return;
  return new Promise((resolve) => {
    chrome.storage.sync.set({ [SETTINGS_KEY]: settings }, () => resolve());
  });
}

export async function saveFixLogToStorage(host: string, logs: FixLogEntry[]): Promise<void> {
  if (typeof chrome === 'undefined' || !chrome.storage?.local) return;
  return new Promise((resolve) => {
    chrome.storage.local.set(
      {
        [FIXLOG_KEY]: {
          host,
          updatedAt: Date.now(),
          logs: logs.slice(0, 100),
        },
      },
      () => resolve(),
    );
  });
}
