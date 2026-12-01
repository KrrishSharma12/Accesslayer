import type { DisabilityGroup, WcagRuleMeta } from './types.js';

export const WCAG_RULE_CATALOG: Record<string, WcagRuleMeta> = {
  'image-alt': {
    ruleId: 'image-alt',
    title: 'Images must have alternative text',
    plainExplanation:
      'Screen readers announce the alt attribute to blind users. Without it, the user only hears the raw filename or nothing at all.',
    wcagCriterion: '1.1.1 Non-text Content',
    wcagLevel: 'A',
    wcagUrl: 'https://www.w3.org/WAI/WCAG22/Understanding/non-text-content.html',
    affectedGroups: ['blind', 'low-vision'],
    prominenceWeight: 1.35,
    fixerId: 'missing-alt',
  },
  'button-name': {
    ruleId: 'button-name',
    title: 'Buttons must have discernible text',
    plainExplanation:
      'Icon-only or empty buttons give screen-reader and voice-control users no clue what activating the button will do.',
    wcagCriterion: '4.1.2 Name, Role, Value',
    wcagLevel: 'A',
    wcagUrl: 'https://www.w3.org/WAI/WCAG22/Understanding/name-role-value.html',
    affectedGroups: ['blind', 'motor'],
    prominenceWeight: 1.4,
    fixerId: 'unlabeled-controls',
  },
  'link-name': {
    ruleId: 'link-name',
    title: 'Links must have discernible text',
    plainExplanation:
      'Links containing only icons or empty text cannot be understood out of context in screen-reader link lists or voice navigation.',
    wcagCriterion: '2.4.4 Link Purpose (In Context)',
    wcagLevel: 'A',
    wcagUrl: 'https://www.w3.org/WAI/WCAG22/Understanding/link-purpose-in-context.html',
    affectedGroups: ['blind', 'motor', 'cognitive'],
    prominenceWeight: 1.3,
    fixerId: 'unlabeled-controls',
  },
  label: {
    ruleId: 'label',
    title: 'Form elements must have labels',
    plainExplanation:
      'Without a programmatic <label> or aria-label, assistive tech cannot tell users what information to type into an input field.',
    wcagCriterion: '1.3.1 Info and Relationships / 3.3.2 Labels',
    wcagLevel: 'A',
    wcagUrl: 'https://www.w3.org/WAI/WCAG22/Understanding/labels-or-instructions.html',
    affectedGroups: ['blind', 'cognitive', 'motor'],
    prominenceWeight: 1.45,
    fixerId: 'unlabeled-controls',
  },
  'select-name': {
    ruleId: 'select-name',
    title: 'Select dropdowns must have an accessible name',
    plainExplanation:
      'Dropdown menus without a label leave users guessing which option list they are choosing from.',
    wcagCriterion: '4.1.2 Name, Role, Value',
    wcagLevel: 'A',
    wcagUrl: 'https://www.w3.org/WAI/WCAG22/Understanding/name-role-value.html',
    affectedGroups: ['blind', 'cognitive'],
    prominenceWeight: 1.3,
    fixerId: 'unlabeled-controls',
  },
  'color-contrast': {
    ruleId: 'color-contrast',
    title: 'Text must have sufficient color contrast',
    plainExplanation:
      'Low-contrast text fades into the background for people with low vision, color blindness, or anyone reading on a bright screen.',
    wcagCriterion: '1.4.3 Contrast (Minimum)',
    wcagLevel: 'AA',
    wcagUrl: 'https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html',
    affectedGroups: ['low-vision', 'cognitive'],
    prominenceWeight: 1.25,
    fixerId: 'contrast',
  },
  'html-has-lang': {
    ruleId: 'html-has-lang',
    title: 'Page <html> element must have a lang attribute',
    plainExplanation:
      'Screen readers rely on the lang attribute to select the right pronunciation dictionary and speech engine.',
    wcagCriterion: '3.1.1 Language of Page',
    wcagLevel: 'A',
    wcagUrl: 'https://www.w3.org/WAI/WCAG22/Understanding/language-of-page.html',
    affectedGroups: ['blind', 'cognitive'],
    prominenceWeight: 1.15,
    fixerId: 'language-and-title',
  },
  'document-title': {
    ruleId: 'document-title',
    title: 'Documents must have a non-empty <title>',
    plainExplanation:
      'The page title is the very first thing announced when a tab loads and lets users distinguish open browser tabs.',
    wcagCriterion: '2.4.2 Page Titled',
    wcagLevel: 'A',
    wcagUrl: 'https://www.w3.org/WAI/WCAG22/Understanding/page-titled.html',
    affectedGroups: ['blind', 'cognitive'],
    prominenceWeight: 1.15,
    fixerId: 'language-and-title',
  },
  'landmark-one-main': {
    ruleId: 'landmark-one-main',
    title: 'Document should have one main landmark',
    plainExplanation:
      'A main landmark allows keyboard and screen-reader users to jump past repeated navigation straight to the primary content.',
    wcagCriterion: '1.3.1 Info and Relationships',
    wcagLevel: 'A',
    wcagUrl: 'https://www.w3.org/WAI/WCAG22/Understanding/info-and-relationships.html',
    affectedGroups: ['blind', 'motor'],
    prominenceWeight: 1.1,
    fixerId: 'landmarks-and-headings',
  },
  region: {
    ruleId: 'region',
    title: 'All page content should be contained by landmarks',
    plainExplanation:
      'Grouping content into banner, navigation, main, and footer landmarks makes page scanning fast with assistive tech.',
    wcagCriterion: '1.3.1 Info and Relationships',
    wcagLevel: 'A',
    wcagUrl: 'https://www.w3.org/WAI/WCAG22/Understanding/info-and-relationships.html',
    affectedGroups: ['blind'],
    prominenceWeight: 1.0,
    fixerId: 'landmarks-and-headings',
  },
  'heading-order': {
    ruleId: 'heading-order',
    title: 'Heading levels should only increase by one',
    plainExplanation:
      'Skipping heading levels (such as jumping from h1 to h4) confuses users who navigate by heading outline.',
    wcagCriterion: '1.3.1 Info and Relationships',
    wcagLevel: 'A',
    wcagUrl: 'https://www.w3.org/WAI/WCAG22/Understanding/info-and-relationships.html',
    affectedGroups: ['blind', 'cognitive'],
    prominenceWeight: 0.95,
    fixerId: 'landmarks-and-headings',
  },
  'page-has-heading-one': {
    ruleId: 'page-has-heading-one',
    title: 'Page should contain a level-one heading',
    plainExplanation:
      'A clear <h1> establishes the main topic of the page for screen-reader and cognitive accessibility.',
    wcagCriterion: '2.4.6 Headings and Labels',
    wcagLevel: 'AA',
    wcagUrl: 'https://www.w3.org/WAI/WCAG22/Understanding/headings-and-labels.html',
    affectedGroups: ['blind', 'cognitive'],
    prominenceWeight: 1.05,
    fixerId: 'landmarks-and-headings',
  },
  bypass: {
    ruleId: 'bypass',
    title: 'Page must have means to bypass repeated blocks',
    plainExplanation:
      'Without a skip link or landmarks, keyboard users must Tab through every header link on every page.',
    wcagCriterion: '2.4.1 Bypass Blocks',
    wcagLevel: 'A',
    wcagUrl: 'https://www.w3.org/WAI/WCAG22/Understanding/bypass-blocks.html',
    affectedGroups: ['motor', 'blind'],
    prominenceWeight: 1.2,
    fixerId: 'focus-and-keyboard',
  },
  'target-size': {
    ruleId: 'target-size',
    title: 'Touch and click targets must have sufficient size',
    plainExplanation:
      'Tiny buttons and links are difficult to activate accurately for users with tremors, arthritis, or touch devices.',
    wcagCriterion: '2.5.8 Target Size (Minimum)',
    wcagLevel: 'AA',
    wcagUrl: 'https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html',
    affectedGroups: ['motor', 'low-vision'],
    prominenceWeight: 1.15,
    fixerId: 'target-size',
  },
  'focus-visible': {
    ruleId: 'focus-visible',
    title: 'Interactive controls must show a visible focus indicator',
    plainExplanation:
      'Keyboard-only users rely on the focus ring to know which link, button, or field is currently active.',
    wcagCriterion: '2.4.7 Focus Visible',
    wcagLevel: 'AA',
    wcagUrl: 'https://www.w3.org/WAI/WCAG22/Understanding/focus-visible.html',
    affectedGroups: ['motor', 'low-vision'],
    prominenceWeight: 1.25,
    fixerId: 'focus-and-keyboard',
  },
  'clickable-div': {
    ruleId: 'clickable-div',
    title: 'Clickable non-semantic elements must be keyboard accessible',
    plainExplanation:
      'A <div> or <span> with an onclick handler cannot be reached by Tab or activated with Enter/Space unless upgraded to a button or given role/tabindex/key handlers.',
    wcagCriterion: '2.1.1 Keyboard',
    wcagLevel: 'A',
    wcagUrl: 'https://www.w3.org/WAI/WCAG22/Understanding/keyboard.html',
    affectedGroups: ['motor', 'blind'],
    prominenceWeight: 1.35,
    fixerId: 'focus-and-keyboard',
  },
  'table-structure': {
    ruleId: 'table-structure',
    title: 'Data tables must use proper header cells and scope',
    plainExplanation:
      'Without <th> headers and scope attributes, screen readers cannot associate transaction amounts or dates with their column names.',
    wcagCriterion: '1.3.1 Info and Relationships',
    wcagLevel: 'A',
    wcagUrl: 'https://www.w3.org/WAI/WCAG22/Understanding/info-and-relationships.html',
    affectedGroups: ['blind', 'cognitive'],
    prominenceWeight: 1.2,
  },
};

export function getRuleMeta(ruleId: string, fallbackHelp = ''): WcagRuleMeta {
  const existing = WCAG_RULE_CATALOG[ruleId];
  if (existing) return existing;

  return {
    ruleId,
    title: fallbackHelp || ruleId,
    plainExplanation:
      fallbackHelp ||
      `Automated accessibility rule "${ruleId}" failed. Review element semantics and WCAG 2.2 AA requirements.`,
    wcagCriterion: 'WCAG 2.2 AA',
    wcagLevel: 'AA',
    wcagUrl: 'https://www.w3.org/WAI/WCAG22/quickref/',
    affectedGroups: ['blind', 'low-vision'] as DisabilityGroup[],
    prominenceWeight: 1.0,
  };
}
