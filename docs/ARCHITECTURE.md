# AccessLayer Architecture

## 1. System Overview & Data Flow

AccessLayer separates runtime client-side accessibility repair (`/extension`) from permanent server-side site auditing & patch generation (`/server` + `/dashboard`), linked by a shared TypeScript core (`/shared`).

```mermaid
flowchart LR
  User["End User Browser"] --> Ext["MV3 Extension (axe-core + 7 Fixers + Profiles + Voice Bar)"]
  Ext -->|Optional AI consent ON| Proxy["Express Server (/api/ai/*)"]
  Ext -->|Opt-in domain count| Telemetry["Express Telemetry (/api/telemetry)"]
  Proxy --> Cache["MongoDB Cache (ai_cache)"]
  Proxy --> Gemini["AIProvider (Gemini Vision / Heuristic Fallback)"]
  Owner["Site Owner"] --> Dash["Next.js Dashboard (localhost:3000)"]
  Dash --> ScanAPI["POST /api/scan (SSRF Guard + Playwright + axe-core)"]
  ScanAPI --> Scorer["Scorer + Patch Generator"]
  Scorer --> ScansDB["MongoDB (scans)"]
  Dash --> PDF["GET /api/report/:scanId (PDFKit)"]
```

### Runtime Extension Pipeline
1. Content script (`extension/src/content/index.ts`) initializes on `document_idle`.
2. Bundled `axe-core` scans the document (excluding `[data-al-ui="true"]` extension overlays).
3. Baseline violation count and screen-reader accessible-names tree are captured.
4. Matching fixers from `ALL_FIXERS` plus heuristic DOM extra scanners (`scanExtras`) execute inside `try/catch` blocks, batched via `requestIdleCallback`.
5. Each mutation is reversible (`WeakMap` attribute/style/listener snapshots) and logged with `selector`, `issueId`, `before`, `after`, `timestamp`, and `source` (`rule` | `ai`).
6. A debounced `MutationObserver` (450ms) re-runs repair on SPA/dynamic DOM changes.
7. Personalization profiles (`low-vision`, `dyslexia`, `motor`, `screen-reader`) apply CSS variables, locally bundled OpenDyslexic fonts, reading ruler, and `aria-live` announcements.

### Site-Owner Scan Pipeline
1. `POST /api/scan` validates `{ url }` with Zod and enforces `ssrfGuard.ts` (HTTP/HTTPS only, private/loopback/link-local IP blocking, DNS lookup check, dev allowlist for `localhost:4000`).
2. Playwright Chromium opens the target at `1280x800` (30s timeout), injects bundled `axe-core`, collects violations, DOM context, and `beforeScreenshot`.
3. `patchGenerator.ts` builds unified code diffs (`diff`) using deterministic templates + optional Gemini enrichment.
4. Playwright runs a simulated-fixed pass in-page, re-runs `axe-core`, computes the verified `projectedScore`, and captures `afterScreenshot`.
5. Results persist to MongoDB (`scans` collection, or local JSON fallback when `MONGODB_URI` is unset) and feed `/scan/[id]`, `/history`, and `/api/report/:scanId`.

---

## 2. Accessibility Scoring Formula (`shared/src/impactWeights.ts`)

Every failing rule is weighted by severity:
- `critical` = `12`
- `serious` = `7`
- `moderate` = `3`
- `minor` = `1`

For a scan with `violations` and `passesCount`:

$$\text{weightedPenalty} = \sum_{v \in \text{violations}} \text{weight}(v.\text{impact}) \times \left(1 + \log_2(\max(1, |v.\text{nodes}|))\right)$$

$$\text{denominator} = \max\left(10,\ \text{passesCount} + 4 \times |\text{violations}|\right)$$

$$\text{score} = \text{clamp}_{[0, 100]}\left(\text{round}\left(100 \times \exp\left(-\frac{\text{weightedPenalty}}{2.9 \times \text{denominator}}\right)\right)\right)$$

### Issue Impact Ranking
Issues are sorted descending by:
$$\text{rankScore} = \text{weight}(\text{impact}) \times \left(1 + \log_2(\max(1, \text{nodeCount}))\right) \times \text{prominenceWeight}$$

---

## 3. Fixer Interface (`extension/src/fixers/types.ts`)

```ts
export interface Fixer {
  id: string;
  matches(violation: AxeViolationSummary): boolean;
  apply(node: Element, ctx: FixerContext): FixerApplyResult | Promise<FixerApplyResult>;
  revert(node: Element): void;
  scanExtras?(doc: Document, ctx: FixerContext): Element[];
}
```

Implemented fixers:
1. `missing-alt` (`extension/src/fixers/missing-alt.ts`)
2. `unlabeled-controls` (`extension/src/fixers/unlabeled-controls.ts`)
3. `contrast` (`extension/src/fixers/contrast.ts`)
4. `focus-and-keyboard` (`extension/src/fixers/focus-and-keyboard.ts`)
5. `landmarks-and-headings` (`extension/src/fixers/landmarks-and-headings.ts`)
6. `language-and-title` (`extension/src/fixers/language-and-title.ts`)
7. `target-size` (`extension/src/fixers/target-size.ts`)

---

## 4. Threat Model & Privacy Controls

| Risk | Mitigation |
| --- | --- |
| **SSRF via `/api/scan`** | Scheme limited to `http`/`https`; credentials rejected; private/loopback/CGNAT/link-local IPv4 & IPv6 blocked both syntactically and after `dns.lookup`. Only explicit `ALLOW_DEMO_SITE_SCAN=true` allows `localhost:4000`. |
| **API key exposure in extension** | `GEMINI_API_KEY` stays strictly in server `.env`. Extension proxies AI calls through background service worker to `/api/ai/*`. |
| **MV3 CSP / Remote Code** | Zero `eval`, zero CDN scripts; `axe-core` and OpenDyslexic WOFF2 fonts are bundled inside `extension/dist/`. |
| **Voice AI command injection** | AI command fallback returns strictly a Zod-validated `WhitelistedCommandAction` union—never generated JavaScript. |
| **User privacy** | AI endpoints require explicit opt-in consent in the popup and receive only minimal cropped image/element context. Telemetry is opt-in and strips everything except hostname and fixer counts. |
| **Rate limiting & DoS** | `express-rate-limit` on `/api/ai/*` (60/min) and `/api/scan` (12/min); 1MB body limit; 30s Playwright timeout. |

---

## 5. Design Decisions Log
- **esbuild + PostCSS/Tailwind extension bundler (`extension/scripts/build.mjs`)**: Outputs a self-contained IIFE `content.js`, ESM `background.js`, and React/Tailwind `popup.html` quickly without native bundler issues.
- **Swappable AIProvider (`shared/src/ai/`)**: Uses native `fetch` against Gemini REST API + `HeuristicFallbackProvider` so the system degrades gracefully offline or without an API key.
- **MongoDB (`mongodb` driver) + Local JSON fallback**: Persistent cloud storage via MongoDB Atlas (`scans`, `ai_cache`, `telemetry` collections) with automatic local JSON fallback (`LOCAL_DB_PATH`) when `MONGODB_URI` is unset.
