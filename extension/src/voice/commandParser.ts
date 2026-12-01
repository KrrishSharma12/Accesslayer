import Fuse from 'fuse.js';
import type { ProfileId, WhitelistedCommandAction } from '@accesslayer/shared';

export interface InteractiveTargetItem {
  label: string;
  role: string;
  selector: string;
}

/**
 * Pure offline intent + slot parser for voice and typed accessibility commands.
 */
export function parseVoiceCommand(rawInput: string): WhitelistedCommandAction {
  const text = rawInput.trim().toLowerCase().replace(/\s+/g, ' ');
  if (!text) return { type: 'unknown', raw: rawInput };

  // Scroll commands
  if (/^(scroll\s+)?(down|page down)$/.test(text)) {
    return { type: 'scroll', direction: 'down' };
  }
  if (/^(scroll\s+)?(up|page up)$/.test(text)) {
    return { type: 'scroll', direction: 'up' };
  }

  // Reading / listing commands
  if (/read\s+(the\s+)?table/.test(text)) {
    return { type: 'read-table' };
  }
  if (/read\s+(the\s+)?heading(s|\s+list)?/.test(text)) {
    return { type: 'read-headings' };
  }
  if (/read\s+(this\s+|the\s+)?page/.test(text)) {
    return { type: 'read-page' };
  }
  if (/list\s+links|show\s+links/.test(text)) {
    return { type: 'list-links' };
  }
  if (/list\s+headings|show\s+headings/.test(text)) {
    return { type: 'list-headings' };
  }
  if (/next\s+heading|jump\s+(to\s+)?heading/.test(text)) {
    return { type: 'next-heading' };
  }

  // Text size adjustments
  if (/(increase|bigger|larger|zoom in)\s*(text|font)?(\s*size)?/.test(text)) {
    return { type: 'adjust-font', delta: 15 };
  }
  if (/(decrease|smaller|reduce|zoom out)\s*(text|font)?(\s*size)?/.test(text)) {
    return { type: 'adjust-font', delta: -15 };
  }

  // High contrast toggle
  if (/high\s*contrast/.test(text)) {
    const off = /\b(off|disable|stop)\b/.test(text);
    const on = /\b(on|enable|start)\b/.test(text);
    return { type: 'toggle-high-contrast', enabled: off ? false : on ? true : undefined };
  }

  // Profile toggles
  const profilePatterns: Array<[RegExp, ProfileId]> = [
    [/dyslexia/, 'dyslexia'],
    [/low\s*vision/, 'low-vision'],
    [/motor|keyboard(\s*only)?/, 'motor'],
    [/screen\s*reader/, 'screen-reader'],
  ];
  for (const [pat, profile] of profilePatterns) {
    if (pat.test(text)) {
      const off = /\b(off|disable|stop)\b/.test(text);
      const on = /\b(on|enable|start)\b/.test(text);
      return {
        type: 'toggle-profile',
        profile,
        enabled: off ? false : on ? true : undefined,
      };
    }
  }

  // Navigation / click slot extraction
  const goToMatch = text.match(/^(?:go\s+to|open|navigate\s+to|visit)\s+(.+)$/);
  if (goToMatch?.[1]) {
    return { type: 'navigate', target: goToMatch[1].trim() };
  }

  const clickMatch = text.match(/^(?:click|press|activate|select)\s+(.+)$/);
  if (clickMatch?.[1]) {
    return { type: 'click', target: clickMatch[1].trim() };
  }

  return { type: 'unknown', raw: rawInput };
}

/**
 * Fuzzy-matches a requested target phrase against visible page controls using fuse.js.
 */
export function matchTargetsFuzzy(
  query: string,
  candidates: InteractiveTargetItem[],
): InteractiveTargetItem[] {
  const clean = query.trim();
  if (!clean || candidates.length === 0) return [];

  // Exact or substring case-insensitive match first
  const lower = clean.toLowerCase();
  const direct = candidates.filter((c) => c.label.toLowerCase().includes(lower));
  if (direct.length > 0) {
    return direct.slice(0, 5);
  }

  const fuse = new Fuse(candidates, {
    keys: ['label'],
    threshold: 0.45,
    includeScore: true,
  });
  return fuse
    .search(clean)
    .slice(0, 5)
    .map((r) => r.item);
}
