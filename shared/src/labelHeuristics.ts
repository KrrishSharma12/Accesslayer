const ICON_CLASS_MAP: Array<[RegExp, string]> = [
  [/search|magnify|find/i, 'Search'],
  [/menu|hamburger|bars|nav/i, 'Open navigation menu'],
  [/close|dismiss|times|cancel|xmark/i, 'Close'],
  [/bell|notif|alert/i, 'Notifications'],
  [/user|profile|account|avatar/i, 'User profile'],
  [/download|export|save/i, 'Download'],
  [/upload|import/i, 'Upload'],
  [/print/i, 'Print'],
  [/edit|pencil|modify/i, 'Edit'],
  [/trash|delete|remove|bin/i, 'Delete'],
  [/settings|cog|gear|config/i, 'Settings'],
  [/help|question|info/i, 'Help and information'],
  [/lock|secure|shield/i, 'Security'],
  [/eye|show|visibility/i, 'Toggle visibility'],
  [/plus|add/i, 'Add'],
  [/minus|subtract/i, 'Remove'],
  [/arrow-left|back|prev/i, 'Back'],
  [/arrow-right|next|forward/i, 'Next'],
  [/home/i, 'Home'],
  [/logout|sign-out|exit/i, 'Sign out'],
  [/refresh|sync|reload/i, 'Refresh'],
  [/filter/i, 'Filter'],
  [/copy|clipboard/i, 'Copy'],
  [/calendar|date/i, 'Select date'],
  [/phone|call/i, 'Call support'],
  [/mail|email|envelope/i, 'Email'],
];

const GLYPH_MAP: Record<string, string> = {
  '🔍': 'Search',
  '🔎': 'Search',
  '☰': 'Open navigation menu',
  '✕': 'Close',
  '✖': 'Close',
  '×': 'Close',
  '🔔': 'Notifications',
  '⬇': 'Download',
  '⤓': 'Download',
  '📥': 'Download',
  '⚙': 'Settings',
  '⚙️': 'Settings',
  '👤': 'Account profile',
  '👁': 'Toggle visibility',
  '👁️': 'Toggle visibility',
  'ℹ': 'Information',
  'ℹ️': 'Information',
  '❓': 'Help',
  '+': 'Add',
  '→': 'Next',
  '←': 'Previous',
  '🏠': 'Home',
  '🔒': 'Security status',
};

export interface LabelCandidateInput {
  textContent?: string;
  ariaLabel?: string;
  placeholder?: string;
  title?: string;
  name?: string;
  id?: string;
  type?: string;
  className?: string;
  iconClasses?: string[];
  svgTitle?: string;
  nearbyText?: string;
  href?: string;
}

export interface InferredLabelResult {
  label: string;
  confidence: 'high' | 'medium' | 'low';
  reason: string;
}

function cleanHumanIdentifier(raw: string): string {
  return raw
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function capitalizeFirst(s: string): string {
  if (!s) return s;
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/**
 * Pure deterministic label inference from DOM attributes, icon classes,
 * SVG titles, placeholders, and nearby text. Returns null when ambiguous.
 */
export function inferControlLabel(input: LabelCandidateInput): InferredLabelResult | null {
  if (input.ariaLabel?.trim()) {
    return {
      label: input.ariaLabel.trim(),
      confidence: 'high',
      reason: 'existing-aria-label',
    };
  }

  if (input.svgTitle?.trim()) {
    return {
      label: input.svgTitle.trim(),
      confidence: 'high',
      reason: 'svg-title',
    };
  }

  if (input.title?.trim()) {
    return {
      label: input.title.trim(),
      confidence: 'high',
      reason: 'title-attribute',
    };
  }

  const text = input.textContent?.trim() ?? '';
  if (text && GLYPH_MAP[text]) {
    return {
      label: GLYPH_MAP[text]!,
      confidence: 'high',
      reason: 'unicode-glyph',
    };
  }

  if (input.placeholder?.trim()) {
    const cleaned = input.placeholder
      .trim()
      .replace(/^enter\s+/i, '')
      .replace(/^e\.g\.?\s*/i, '');
    return {
      label: capitalizeFirst(cleaned),
      confidence: 'high',
      reason: 'placeholder',
    };
  }

  const allClasses = [input.className ?? '', ...(input.iconClasses ?? [])].join(' ');
  for (const [pattern, mapped] of ICON_CLASS_MAP) {
    if (pattern.test(allClasses)) {
      return {
        label: mapped,
        confidence: 'high',
        reason: 'icon-class',
      };
    }
  }

  if (input.nearbyText?.trim()) {
    const nearby = input.nearbyText.replace(/[:*]+$/g, '').trim();
    if (nearby.length >= 2 && nearby.length <= 60) {
      return {
        label: capitalizeFirst(nearby),
        confidence: 'medium',
        reason: 'nearby-text',
      };
    }
  }

  const ident = input.name || input.id;
  if (ident && !/^(btn|input|field|el|item)[_-]?\d+$/i.test(ident)) {
    const human = cleanHumanIdentifier(ident.replace(/^(btn|inp|txt|lnk)[_-]/i, ''));
    if (human.length >= 2 && human.length <= 50) {
      return {
        label: capitalizeFirst(human),
        confidence: 'medium',
        reason: 'name-or-id',
      };
    }
  }

  if (input.href?.trim() && !input.href.startsWith('#') && !input.href.startsWith('javascript:')) {
    const lastSeg = input.href.split('/').filter(Boolean).pop();
    if (lastSeg) {
      const human = cleanHumanIdentifier(lastSeg.replace(/\.[a-z0-9]+$/i, ''));
      if (human.length >= 2) {
        return {
          label: `Open ${human}`,
          confidence: 'low',
          reason: 'href-slug',
        };
      }
    }
  }

  return null;
}
