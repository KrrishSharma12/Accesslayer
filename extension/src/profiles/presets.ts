import type { ProfileId, ProfileSettings } from '@accesslayer/shared';

export interface ProfilePresetDefinition {
  id: ProfileId;
  label: string;
  tagline: string;
  defaults: Partial<ProfileSettings>;
}

export const PROFILE_PRESETS: Record<ProfileId, ProfilePresetDefinition> = {
  'low-vision': {
    id: 'low-vision',
    label: 'Low Vision',
    tagline: 'Larger base text, 7:1 contrast, bold focus ring & large cursor',
    defaults: {
      fontScale: 130,
      contrastTarget: 7,
      boldFocusRing: true,
    },
  },
  dyslexia: {
    id: 'dyslexia',
    label: 'Dyslexia',
    tagline: 'OpenDyslexic font, wider spacing, left-aligned prose, reading ruler',
    defaults: {
      letterSpacing: 0.05,
      lineHeight: 1.8,
      readingRuler: true,
    },
  },
  motor: {
    id: 'motor',
    label: 'Motor / Keyboard',
    tagline: '44x44px minimum click targets, skip links, bold focus, no hover traps',
    defaults: {
      enlargeTargets: true,
      boldFocusRing: true,
    },
  },
  'screen-reader': {
    id: 'screen-reader',
    label: 'Screen Reader',
    tagline: 'Prioritizes alt text, control labels, landmarks & live announcements',
    defaults: {},
  },
};

/**
 * Merges active profile defaults with existing user slider tweaks cleanly.
 */
export function toggleProfileInSettings(
  current: ProfileSettings,
  profileId: ProfileId,
): ProfileSettings {
  const isActive = current.activeProfiles.includes(profileId);
  const nextActive = isActive
    ? current.activeProfiles.filter((id) => id !== profileId)
    : [...current.activeProfiles, profileId];

  if (nextActive.length === 0) {
    return {
      ...current,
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
  }

  // Recompute baseline from all active presets, preserving custom upward tweaks
  let next: ProfileSettings = {
    ...current,
    activeProfiles: nextActive,
    contrastTarget: nextActive.includes('low-vision') ? 7 : 4.5,
    readingRuler: nextActive.includes('dyslexia') ? (isActive ? current.readingRuler : true) : false,
    enlargeTargets: nextActive.includes('motor') ? true : false,
    boldFocusRing:
      nextActive.includes('low-vision') || nextActive.includes('motor') ? true : false,
  };

  if (!isActive) {
    const preset = PROFILE_PRESETS[profileId].defaults;
    if (preset.fontScale && current.fontScale < preset.fontScale) {
      next = { ...next, fontScale: preset.fontScale };
    }
    if (preset.letterSpacing && current.letterSpacing < preset.letterSpacing) {
      next = { ...next, letterSpacing: preset.letterSpacing };
    }
    if (preset.lineHeight && current.lineHeight < preset.lineHeight) {
      next = { ...next, lineHeight: preset.lineHeight };
    }
  }

  return next;
}
