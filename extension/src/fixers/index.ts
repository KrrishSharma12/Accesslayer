import { contrastFixer } from './contrast.js';
import { focusAndKeyboardFixer } from './focus-and-keyboard.js';
import { landmarksAndHeadingsFixer } from './landmarks-and-headings.js';
import { languageAndTitleFixer } from './language-and-title.js';
import { missingAltFixer } from './missing-alt.js';
import { targetSizeFixer } from './target-size.js';
import { unlabeledControlsFixer } from './unlabeled-controls.js';
import type { Fixer } from './types.js';

export const ALL_FIXERS: Fixer[] = [
  languageAndTitleFixer,
  landmarksAndHeadingsFixer,
  missingAltFixer,
  unlabeledControlsFixer,
  contrastFixer,
  focusAndKeyboardFixer,
  targetSizeFixer,
];

export {
  missingAltFixer,
  unlabeledControlsFixer,
  contrastFixer,
  focusAndKeyboardFixer,
  landmarksAndHeadingsFixer,
  languageAndTitleFixer,
  targetSizeFixer,
};
export * from './types.js';
export * from './domUtils.js';
