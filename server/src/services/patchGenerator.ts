import { createTwoFilesPatch } from 'diff';
import {
  adjustColorForContrast,
  inferControlLabel,
  parseCssColor,
  type AxeViolationSummary,
  type CodePatch,
} from '@accesslayer/shared';
import { createAIProviderFromEnv } from '@accesslayer/shared/ai';

export interface NodeContextInfo {
  selector: string;
  html: string;
  fgColor?: string;
  bgColor?: string;
  contextText?: string;
  src?: string;
  placeholder?: string;
  title?: string;
  className?: string;
  onclick?: string;
  pageTitleHint?: string;
}

function makeUnifiedDiff(selector: string, beforeHtml: string, afterHtml: string): string {
  return createTwoFilesPatch(
    `before (${selector})`,
    `after (${selector})`,
    beforeHtml,
    afterHtml,
    '',
    '',
    { context: 2 },
  );
}

function injectAttrIntoTag(html: string, attrName: string, attrValue: string): string {
  const safeVal = attrValue.replace(/"/g, '&quot;');
  if (new RegExp(`\\s${attrName}=`, 'i').test(html)) {
    return html;
  }
  return html.replace(/^<([a-zA-Z0-9-]+)/, `<$1 ${attrName}="${safeVal}"`);
}

export async function generatePatchesForViolations(
  violations: AxeViolationSummary[],
  nodeContextMap: Map<string, NodeContextInfo>,
  pageTitleHint: string,
): Promise<Map<string, CodePatch[]>> {
  const ai = createAIProviderFromEnv(process.env);
  const byRule = new Map<string, CodePatch[]>();

  for (const v of violations) {
    const patches: CodePatch[] = [];
    const nodes = v.nodes.slice(0, 5);

    for (let i = 0; i < nodes.length; i++) {
      const node = nodes[i]!;
      const selector = node.target[0] || `${v.id}-${i}`;
      const ctx = nodeContextMap.get(selector);
      const beforeHtml = (ctx?.html || node.html || '').trim();
      if (!beforeHtml) continue;

      let afterHtml = beforeHtml;
      let summary = '';
      let source: 'rule' | 'ai' = 'rule';

      switch (v.id) {
        case 'image-alt': {
          const filename = (ctx?.src || '').split('/').pop()?.split('?')[0] || 'image';
          let altText = '';
          if (ai.isConfigured()) {
            const out = await ai.describeImage({
              imageUrl: ctx?.src,
              contextText: ctx?.contextText || '',
              filename,
            });
            altText = out.alt;
            source = out.source;
          } else {
            const clean = filename.replace(/\.[a-z0-9]+$/i, '').replace(/[_-]+/g, ' ').trim();
            altText = clean
              ? `${clean.charAt(0).toUpperCase() + clean.slice(1)}${ctx?.contextText ? ` — ${ctx.contextText.slice(0, 60)}` : ''}`
              : 'Informative graphic';
          }
          afterHtml = injectAttrIntoTag(beforeHtml, 'alt', altText.slice(0, 125));
          summary = `Add descriptive alt attribute ("${altText.slice(0, 60)}")`;
          break;
        }

        case 'button-name':
        case 'link-name':
        case 'label':
        case 'select-name': {
          const inferred = inferControlLabel({
            placeholder: ctx?.placeholder,
            title: ctx?.title,
            className: ctx?.className,
            nearbyText: ctx?.contextText,
          });
          let label = inferred?.label || '';
          if (!label && ctx?.onclick) {
            const m = ctx.onclick.match(/([a-zA-Z0-9_]+)\s*\(/);
            if (m?.[1]) {
              label = m[1].replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^./, (c) => c.toUpperCase());
            }
          }
          if (!label && ai.isConfigured()) {
            const out = await ai.inferLabel({
              tag: beforeHtml.match(/^<([a-z0-9]+)/i)?.[1] || 'button',
              htmlSnippet: beforeHtml.slice(0, 400),
              contextText: ctx?.contextText || '',
              attributes: {},
            });
            label = out.label;
            source = out.source;
          }
          label = label || 'Accessible action';
          afterHtml = injectAttrIntoTag(beforeHtml, 'aria-label', label);
          summary = `Add accessible name aria-label="${label}"`;
          break;
        }

        case 'color-contrast': {
          const fg = parseCssColor(ctx?.fgColor || '#9ca3af') || { r: 156, g: 163, b: 175 };
          const bg = parseCssColor(ctx?.bgColor || '#ffffff') || { r: 255, g: 255, b: 255 };
          const adjusted = adjustColorForContrast(fg, bg, 4.5);
          afterHtml = beforeHtml.includes('style=')
            ? beforeHtml.replace(/style="/i, `style="color: ${adjusted.hex}; `)
            : injectAttrIntoTag(beforeHtml, 'style', `color: ${adjusted.hex};`);
          summary = `Adjust foreground text color to ${adjusted.hex} (${adjusted.ratio.toFixed(2)}:1 >= 4.5:1)`;
          break;
        }

        case 'html-has-lang': {
          afterHtml = '<html lang="en">';
          summary = 'Set lang="en" on root <html> element';
          break;
        }

        case 'document-title': {
          const safeTitle = (pageTitleHint || 'Portal Home').slice(0, 80);
          afterHtml = `<title>${safeTitle}</title>`;
          summary = `Set non-empty document <title>${safeTitle}</title>`;
          break;
        }

        case 'landmark-one-main':
        case 'region': {
          afterHtml = injectAttrIntoTag(beforeHtml, 'role', 'main');
          summary = 'Add semantic <main> or role="main" landmark';
          break;
        }

        case 'bypass': {
          afterHtml = `<a href="#main-content" class="skip-link">Skip to main content</a>\n${beforeHtml}`;
          summary = 'Add "Skip to main content" bypass link at top of <body>';
          break;
        }

        case 'clickable-div': {
          afterHtml = injectAttrIntoTag(
            injectAttrIntoTag(beforeHtml, 'role', 'button'),
            'tabindex',
            '0',
          );
          summary = 'Upgrade clickable <div>/<span> to native <button> or add role="button" + tabindex="0"';
          break;
        }

        case 'table-structure': {
          afterHtml = beforeHtml.replace(/<td(\b[^>]*)>/gi, '<th scope="col"$1>').replace(/<\/td>/gi, '</th>');
          summary = 'Replace header-row <td> cells with <th scope="col">';
          break;
        }

        case 'heading-order': {
          afterHtml = beforeHtml
            .replace(/^<h([4-6])/i, '<h2')
            .replace(/<\/h([4-6])>$/i, '</h2>');
          summary = 'Normalize heading hierarchy (avoid skipping heading levels)';
          break;
        }

        default: {
          afterHtml = `<!-- Review WCAG ${v.id}: ${v.help} -->\n${beforeHtml}`;
          summary = v.help;
        }
      }

      patches.push({
        id: `${v.id}-patch-${i}`,
        ruleId: v.id,
        selector,
        summary,
        beforeHtml,
        afterHtml,
        unifiedDiff: makeUnifiedDiff(selector, beforeHtml, afterHtml),
        source,
      });
    }

    byRule.set(v.id, patches);
  }

  return byRule;
}
