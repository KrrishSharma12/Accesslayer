# AccessLayer Architecture

> Living architecture document updated as each build phase is completed.

## 1. System Overview & Data Flow
- **User Runtime Layer (`/extension`)**: Bundled `axe-core` runs in the content script (`document_idle` + debounced `MutationObserver`), dispatching violations to pure, reversible fixers (`src/fixers/*`). Optional AI assistance (alt text, ambiguous control labels, fallback command intent) is gated by an explicit user consent toggle and proxied through `/server/src/routes/ai.ts`.
- **Site-Owner Analysis Layer (`/server` + `/dashboard`)**: Playwright loads target URLs (with SSRF protection), runs `axe-core`, computes a weighted accessibility score, generates unified code diffs, re-renders a simulated-fixed preview, and persists results in SQLite.

## 2. Scoring Formula
*(Documented in full in Phase 5 alongside `server/src/services/scorer.ts` and `shared/src/impactWeights.ts`.)*

## 3. Fixer Interface
Every extension fixer implements:
```ts
export interface Fixer {
  id: string;
  matches(violation: AxeViolationSummary): boolean;
  apply(node: Element, ctx: FixerContext): FixerApplyResult | Promise<FixerApplyResult>;
  revert(node: Element): void;
}
```

## 4. Threat Model & Privacy Controls
- **SSRF Mitigation**: `/api/scan` restricts schemes to `http`/`https` and blocks loopback/private/link-local IP ranges unless `ALLOW_DEMO_SITE_SCAN=true` explicitly permits `localhost:4000`.
- **MV3 Compliance**: No `eval`, no remote code execution, `axe-core` and fonts bundled locally, no API keys in extension bundle.
- **Privacy**: AI endpoints receive only minimal cropped/contextual element data when user consent is enabled; telemetry is opt-in and stores only domain + fixer counts.

## 5. Design Decisions Log
- **Phase 0**: Selected native `fetch` in `shared/ai` for Gemini REST calls so the model provider has zero fragile SDK version dependencies and cleanly supports both text and multimodal vision payloads.
- **Phase 0**: Configured Vite multi-entry build for `extension/` to output a self-contained IIFE `content.js` alongside ES-module `background.js` and `popup.html`, avoiding CRX plugin version drift across Vite releases.
