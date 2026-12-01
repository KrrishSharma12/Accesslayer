# AccessLayer

**Runtime Accessibility Repair for Users. Permanent Code Remediation for Site Owners.**

AccessLayer is a two-part accessibility platform:
1. **User-Side Chrome Extension (`/extension`)**: Detects and repairs WCAG 2.2 AA accessibility barriers on live websites in real time—with personalized disability profiles (Low Vision, Dyslexia, Motor Impairment, Screen Reader) and an accessible voice/keyboard command bar (`Alt+Shift+A`).
2. **Site-Owner Dashboard (`/dashboard` + `/server`)**: Scans any public URL with Playwright + `axe-core`, scores accessibility (`0–100`), ranks issues by user impact, generates copy-pasteable HTML/CSS patch diffs, renders a real before/after preview, and exports a WCAG 2.2 AA compliance PDF report referencing India's RPwD Act 2016 as context.

## Workspaces
- `shared/` — Shared TypeScript types, WCAG rules metadata, impact weights, contrast & label heuristics, and swappable AI provider interface.
- `extension/` — Manifest V3 Chrome extension (TypeScript, Vite, React, Tailwind, bundled `axe-core`).
- `server/` — Express + Playwright + SQLite API server (`http://localhost:3001`).
- `dashboard/` — Next.js App Router SaaS dashboard (`http://localhost:3000`).
- `demo-site/` — "BharatSecure Bank Portal", an intentionally inaccessible demo target (`http://localhost:4000`).

## Quick Start
*(Full setup, architecture diagram, privacy policy, and demo guide will be finalized as phases complete.)*

```bash
cp .env.example .env
npm install
npm run dev
npm run build:extension
```
