import type { ProfileSettings } from '@accesslayer/shared';

const PROFILE_STYLE_ID = 'accesslayer-profile-styles';
const READING_RULER_ID = 'accesslayer-reading-ruler';

let rulerMouseHandler: ((e: MouseEvent) => void) | null = null;
let rulerFocusHandler: ((e: FocusEvent) => void) | null = null;

function getFontUrl(file: string): string {
  if (typeof chrome !== 'undefined' && chrome.runtime?.getURL) {
    return chrome.runtime.getURL(`fonts/${file}`);
  }
  return `fonts/${file}`;
}

function updateReadingRuler(doc: Document, enabled: boolean): void {
  const existing = doc.getElementById(READING_RULER_ID);
  if (!enabled) {
    existing?.remove();
    if (rulerMouseHandler) {
      doc.removeEventListener('mousemove', rulerMouseHandler);
      rulerMouseHandler = null;
    }
    if (rulerFocusHandler) {
      doc.removeEventListener('focusin', rulerFocusHandler);
      rulerFocusHandler = null;
    }
    return;
  }

  let ruler = existing as HTMLDivElement | null;
  if (!ruler) {
    ruler = doc.createElement('div');
    ruler.id = READING_RULER_ID;
    ruler.setAttribute('data-al-ui', 'true');
    ruler.setAttribute('aria-hidden', 'true');
    ruler.style.cssText = [
      'position: fixed',
      'left: 0',
      'right: 0',
      'top: 40vh',
      'height: 36px',
      'pointer-events: none',
      'z-index: 2147483635',
      'background: rgba(254, 240, 138, 0.22)',
      'border-top: 2px solid rgba(202, 138, 4, 0.65)',
      'border-bottom: 2px solid rgba(202, 138, 4, 0.65)',
      'transition: top 0.06s linear',
    ].join(';');
    doc.body.appendChild(ruler);
  }

  if (!rulerMouseHandler) {
    rulerMouseHandler = (e: MouseEvent) => {
      const r = doc.getElementById(READING_RULER_ID);
      if (r) r.style.top = `${Math.max(0, e.clientY - 18)}px`;
    };
    doc.addEventListener('mousemove', rulerMouseHandler, { passive: true });
  }

  if (!rulerFocusHandler) {
    rulerFocusHandler = (e: FocusEvent) => {
      const target = e.target as Element | null;
      if (!target || target.closest('[data-al-ui="true"]')) return;
      const rect = target.getBoundingClientRect();
      const r = doc.getElementById(READING_RULER_ID);
      if (r && rect.height > 0) {
        r.style.top = `${Math.max(0, rect.top + rect.height / 2 - 18)}px`;
      }
    };
    doc.addEventListener('focusin', rulerFocusHandler);
  }
}

export function applyProfilesToDocument(
  doc: Document,
  profiles: ProfileSettings,
  enabled: boolean,
): void {
  const existingStyle = doc.getElementById(PROFILE_STYLE_ID);
  if (!enabled) {
    existingStyle?.remove();
    updateReadingRuler(doc, false);
    return;
  }

  const isLowVision = profiles.activeProfiles.includes('low-vision');
  const isDyslexia = profiles.activeProfiles.includes('dyslexia');
  const isMotor = profiles.activeProfiles.includes('motor');

  const rules: string[] = [];

  // Base CSS variables on :root
  rules.push(`
    :root {
      --al-font-scale: ${profiles.fontScale}%;
      --al-letter-spacing: ${profiles.letterSpacing}em;
      --al-line-height: ${profiles.lineHeight};
    }
  `);

  if (profiles.fontScale > 100) {
    rules.push(`
      html {
        font-size: ${profiles.fontScale}% !important;
      }
    `);
  }

  if (profiles.letterSpacing > 0 || profiles.lineHeight > 1.55) {
    rules.push(`
      body *:not([data-al-ui="true"]):not([data-al-ui="true"] *) {
        letter-spacing: ${profiles.letterSpacing}em !important;
        line-height: ${profiles.lineHeight} !important;
      }
    `);
  }

  if (isDyslexia) {
    const regUrl = getFontUrl('OpenDyslexic-Regular.woff2');
    const boldUrl = getFontUrl('OpenDyslexic-Bold.woff2');
    rules.push(`
      @font-face {
        font-family: 'AccessLayerOpenDyslexic';
        src: url('${regUrl}') format('woff2');
        font-weight: 400;
        font-style: normal;
        font-display: swap;
      }
      @font-face {
        font-family: 'AccessLayerOpenDyslexic';
        src: url('${boldUrl}') format('woff2');
        font-weight: 700;
        font-style: normal;
        font-display: swap;
      }
      body, body p, body div, body span, body li, body td, body th, body input, body button, body select, body a {
        font-family: 'AccessLayerOpenDyslexic', Verdana, Arial, sans-serif !important;
        word-spacing: 0.14em !important;
      }
      body p, body li {
        text-align: left !important;
        max-width: 72ch !important;
        font-style: normal !important;
      }
      em, i {
        font-style: normal !important;
        text-decoration: underline dotted rgba(15, 45, 92, 0.45) !important;
      }
    `);
  }

  if (isLowVision) {
    // Large high-visibility SVG cursor
    const cursorSvg = encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 24 24"><path fill="#000" stroke="#fff" stroke-width="2" d="M4 2l14 10-6 1.5 3.5 6.5-2.5 1.3-3.5-6.5L4 19z"/></svg>`,
    );
    rules.push(`
      body {
        cursor: url("data:image/svg+xml,${cursorSvg}") 2 2, auto !important;
      }
    `);
  }

  if (profiles.highContrastTheme) {
    rules.push(`
      html, body {
        background-color: #0b0f19 !important;
        background-image: none !important;
        color: #f8fafc !important;
      }
      body *:not([data-al-ui="true"]):not([data-al-ui="true"] *):not(img):not(svg):not(path):not(circle):not(rect):not(line) {
        color: #f8fafc !important;
        border-color: #94a3b8 !important;
        text-shadow: none !important;
      }
      body header:not([data-al-ui="true"]),
      body nav:not([data-al-ui="true"]),
      body main:not([data-al-ui="true"]),
      body footer:not([data-al-ui="true"]),
      body section:not([data-al-ui="true"]),
      body article:not([data-al-ui="true"]),
      body aside:not([data-al-ui="true"]),
      body table:not([data-al-ui="true"]),
      body th:not([data-al-ui="true"]),
      body td:not([data-al-ui="true"]),
      body .card:not([data-al-ui="true"]),
      body .top-bar:not([data-al-ui="true"]),
      body .nav-strip:not([data-al-ui="true"]),
      body .advisory-ticker:not([data-al-ui="true"]),
      body .site-footer:not([data-al-ui="true"]),
      body .modal-box:not([data-al-ui="true"]) {
        background-color: #111827 !important;
        background-image: none !important;
      }
      body .modal-backdrop:not([data-al-ui="true"]) {
        background-color: rgba(0, 0, 0, 0.8) !important;
      }
      body div:not(.card):not(.top-bar):not(.nav-strip):not(.advisory-ticker):not(.site-footer):not(.modal-box):not(.modal-backdrop):not([data-al-ui="true"]),
      body span:not([data-al-ui="true"]),
      body p:not([data-al-ui="true"]),
      body li:not([data-al-ui="true"]) {
        background-color: transparent !important;
      }
      body input:not([data-al-ui="true"]),
      body select:not([data-al-ui="true"]),
      body textarea:not([data-al-ui="true"]) {
        background-color: #1e293b !important;
        color: #f8fafc !important;
        border: 2px solid #94a3b8 !important;
      }
      body input::placeholder,
      body textarea::placeholder {
        color: #cbd5e1 !important;
        opacity: 1 !important;
      }
      body a:not([data-al-ui="true"]),
      body [role="link"]:not([data-al-ui="true"]) {
        color: #fde047 !important;
        text-decoration: underline !important;
      }
      body button:not([data-al-ui="true"]),
      body [role="button"]:not([data-al-ui="true"]),
      body input[type="submit"]:not([data-al-ui="true"]) {
        background-color: #1e293b !important;
        color: #ffffff !important;
        border: 2px solid #fde047 !important;
      }
      body svg:not([data-al-ui="true"] svg) {
        color: #f8fafc !important;
      }
      body img:not([data-al-ui="true"] img) {
        background-color: transparent !important;
      }
    `);
  }

  if (isMotor) {
    rules.push(`
      /* Reduce sticky hover dependence for motor/keyboard users */
      @media (hover: hover) {
        *:hover {
          transition-duration: 0.01ms !important;
        }
      }
    `);
  }

  const cssText = rules.join('\n');
  let styleEl = existingStyle as HTMLStyleElement | null;
  if (!styleEl) {
    styleEl = doc.createElement('style');
    styleEl.id = PROFILE_STYLE_ID;
    styleEl.setAttribute('data-al-ui', 'true');
    (doc.head || doc.documentElement).appendChild(styleEl);
  }
  styleEl.textContent = cssText;

  updateReadingRuler(doc, profiles.readingRuler);
}
