import { parseCssColor, type RgbColor } from '@accesslayer/shared';

export interface SavedNodeState {
  attrs: Map<string, string | null>;
  styles: Map<string, string>;
  listeners: Array<{ type: string; fn: EventListener; options?: boolean | AddEventListenerOptions }>;
  createdNodes: Element[];
  originalTitle?: string;
}

const savedStates = new WeakMap<Element, SavedNodeState>();

export function getSavedState(el: Element): SavedNodeState {
  let state = savedStates.get(el);
  if (!state) {
    state = {
      attrs: new Map(),
      styles: new Map(),
      listeners: [],
      createdNodes: [],
    };
    savedStates.set(el, state);
  }
  return state;
}

export function clearSavedState(el: Element): void {
  savedStates.delete(el);
}

export function setAttrReversible(el: Element, name: string, value: string): void {
  const state = getSavedState(el);
  if (!state.attrs.has(name)) {
    state.attrs.set(name, el.getAttribute(name));
  }
  el.setAttribute(name, value);
}

export function setStyleReversible(
  el: HTMLElement,
  prop: string,
  value: string,
  priority: '' | 'important' = 'important',
): void {
  const state = getSavedState(el);
  if (!state.styles.has(prop)) {
    state.styles.set(prop, el.style.getPropertyValue(prop));
  }
  el.style.setProperty(prop, value, priority);
}

export function addListenerReversible(
  el: Element,
  type: string,
  fn: EventListener,
  options?: boolean | AddEventListenerOptions,
): void {
  const state = getSavedState(el);
  el.addEventListener(type, fn, options);
  state.listeners.push({ type, fn, options });
}

export function revertElementState(el: Element): void {
  const state = savedStates.get(el);
  if (!state) return;

  for (const [attr, prev] of state.attrs.entries()) {
    if (prev === null) {
      el.removeAttribute(attr);
    } else {
      el.setAttribute(attr, prev);
    }
  }

  if (el instanceof HTMLElement) {
    for (const [prop, prev] of state.styles.entries()) {
      if (!prev) {
        el.style.removeProperty(prop);
      } else {
        el.style.setProperty(prop, prev);
      }
    }
  }

  for (const l of state.listeners) {
    el.removeEventListener(l.type, l.fn, l.options);
  }

  for (const created of state.createdNodes) {
    created.remove();
  }

  el.removeAttribute('data-al-fixed');
  el.removeAttribute('data-al-source');
  el.removeAttribute('data-al-confidence');
  savedStates.delete(el);
}

export function getUniqueSelector(el: Element): string {
  if (el.id) {
    return `#${CSS.escape(el.id)}`;
  }
  const parts: string[] = [];
  let cur: Element | null = el;
  let depth = 0;
  while (cur && cur.nodeType === Node.ELEMENT_NODE && depth < 8) {
    let seg = cur.tagName.toLowerCase();
    if (cur.id) {
      parts.unshift(`#${CSS.escape(cur.id)}`);
      break;
    }
    const parent: Element | null = cur.parentElement;
    if (parent) {
      const sameTag = Array.from(parent.children).filter((c) => c.tagName === cur!.tagName);
      if (sameTag.length > 1) {
        const idx = sameTag.indexOf(cur) + 1;
        seg += `:nth-of-type(${idx})`;
      }
    }
    parts.unshift(seg);
    cur = parent;
    depth++;
  }
  return parts.join(' > ');
}

export function isElementVisible(el: Element): boolean {
  if (!(el instanceof HTMLElement)) return true;
  const style = window.getComputedStyle(el);
  if (style.display === 'none' || style.visibility === 'hidden') return false;
  if (Number(style.opacity) === 0) return false;
  const rect = el.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
}

export function getEffectiveBackgroundColor(el: Element): RgbColor {
  let cur: Element | null = el;
  while (cur) {
    const bgStr = window.getComputedStyle(cur).backgroundColor;
    const parsed = parseCssColor(bgStr);
    if (parsed && (parsed.a === undefined || parsed.a > 0.1)) {
      return { r: parsed.r, g: parsed.g, b: parsed.b };
    }
    cur = cur.parentElement;
  }
  return { r: 255, g: 255, b: 255 };
}

export function getSurroundingText(el: Element, maxLen = 180): string {
  const parts: string[] = [];
  const card = el.closest('section, article, form, .card, [role="region"], div');
  if (card) {
    const heading = card.querySelector('h1, h2, h3, h4, h5, h6, .promo-title, .brand-name');
    if (heading?.textContent?.trim()) {
      parts.push(heading.textContent.trim());
    }
  }
  const parentText = el.parentElement?.textContent?.replace(/\s+/g, ' ').trim();
  if (parentText && parentText.length <= maxLen) {
    parts.push(parentText);
  }
  const link = el.closest('a, button');
  if (link?.textContent?.trim()) {
    parts.push(link.textContent.trim());
  }
  return Array.from(new Set(parts)).join(' | ').slice(0, maxLen);
}
