# AccessLayer

**Runtime Accessibility Repair for Users. Permanent Code Patches for Site Owners.**

AccessLayer is an end-to-end accessibility platform built for WCAG 2.2 AA readiness:
1. **User-Side Chrome Extension (`/extension`)**: Detects and repairs accessibility barriers on live websites in real time using bundled `axe-core`, 7 reversible fixers, disability personalization profiles, and an accessible voice/keyboard command bar (`Alt+Shift+A`).
2. **Site-Owner SaaS Dashboard (`/dashboard` + `/server`)**: Scans any public URL with Playwright + `axe-core`, scores accessibility (`0–100`), ranks issues by disability impact, generates copy-pasteable code patch diffs, renders a real before/after visual comparison, and exports a WCAG 2.2 AA compliance PDF report (referencing India's RPwD Act 2016 as context).

---

## Architecture

```mermaid
flowchart TB
  subgraph Client["User Browser (MV3 Extension)"]
    CS["Content Script (axe-core + MutationObserver)"]
    Fixers["7 Reversible Fixers"]
    Profiles["Personalization Profiles (Low Vision, Dyslexia, Motor, SR)"]
    Voice["Command Bar (Alt+Shift+A, fuse.js, Web Speech API)"]
    Popup["React + Tailwind Popup UI"]
    CS --> Fixers
    CS --> Profiles
    CS --> Voice
    Popup <--> CS
  end

  subgraph Backend["Node.js + Express Server (:3001)"]
    AI["/api/ai/* (Gemini Vision + Heuristic Fallback)"]
    Scan["/api/scan (SSRF Guard + Playwright + Scorer + PatchGen)"]
    Report["/api/report/:id (PDFKit)"]
    Telemetry["/api/telemetry (Opt-in Domain Counts)"]
    DB[(MongoDB: ai_cache, scans, telemetry)]
    AI --> DB
    Scan --> DB
    Telemetry --> DB
    Report --> DB
  end

  subgraph Owner["Site Owner"]
    Dash["Next.js Dashboard (:3000)"]
    Demo["BharatSecure Demo Portal (:4000)"]
  end

  Client -->|Consented AI / Telemetry| Backend
  Dash <--> Backend
  Scan -->|Audits| Demo
```

---

## Live Deployment & Judge Quick Test

- **Backend API (Render + MongoDB Atlas):** https://accesslayer.onrender.com
- **BharatSecure Demo Bank Portal:** https://demositte.vercel.app
- **Extension Release ZIP (for Judges):** Download `AccessLayer-extension.zip` from [GitHub Releases](https://github.com/KrrishSharma12/Accesslayer/releases/latest), unzip it, open `chrome://extensions` → enable **Developer mode** → **Load unpacked** → select the unzipped folder, then visit https://demositte.vercel.app (or press `Alt+Shift+A` for the Command Bar).

---

## Quick Start (Local Development)

### 1. Install & Configure
```bash
cp .env.example .env
# Optional: set GEMINI_API_KEY in .env for AI vision alt-text & label inference
npm install
npx playwright install chromium
```

### 2. Build Extension & Seed Demo Data
```bash
npm run build:extension
npm run seed
```

### 3. Run Everything (Demo Site `:4000`, Server `:3001`, Dashboard `:3000`)
```bash
npm run dev
```

### 4. Load the Chrome Extension
1. Open `chrome://extensions` in Chrome or Edge.
2. Enable **Developer mode**.
3. Click **Load unpacked** and select the `extension/dist` folder.
4. Visit `http://localhost:4000` ("BharatSecure Bank Portal") and click the AccessLayer extension icon, or press `Alt+Shift+A` for the Voice & Keyboard Command Bar.

---

## Environment Variables (`.env.example`)
| Variable | Default | Description |
| --- | --- | --- |
| `AI_PROVIDER` | `gemini` | `gemini` or `heuristic` (offline rules) |
| `GEMINI_API_KEY` | — | Gemini API key (never bundled in extension) |
| `GEMINI_MODEL` | `gemini-2.5-flash` | Vision-capable Gemini model ID |
| `PORT` | `3001` | Express API port |
| `DASHBOARD_ORIGIN` | `http://localhost:3000` | Allowed CORS origin for dashboard |
| `DEMO_SITE_ORIGIN` | `http://localhost:4000` | Demo portal origin |
| `ALLOW_DEMO_SITE_SCAN` | `true` | Allows scanning `localhost:4000` in dev while blocking all other private/loopback IPs |
| `MONGODB_URI` | *(optional)* | MongoDB / MongoDB Atlas connection string (`mongodb+srv://...`); falls back to `LOCAL_DB_PATH` when unset |
| `MONGODB_DB_NAME` | `accesslayer` | MongoDB database name |
| `LOCAL_DB_PATH` | `./data/accesslayer.json` | Local JSON store path (relative to `server/`) used when `MONGODB_URI` is empty |

---

## Testing & Verification
```bash
npm test           # Vitest unit tests (contrast math, label heuristics, scorer, command parser)
npm run test:e2e   # Playwright E2E extension repair test + Dashboard & Popup axe-core audit
npm run lint       # ESLint across all workspaces
npm run typecheck  # Strict TypeScript check across all workspaces
```

---

## Privacy, Ethics & Limitations
- **Repair Layer, Not a Substitute**: AccessLayer improves usability immediately for end users and accelerates remediation for developers, but runtime DOM patching cannot replace semantic source design. Complex canvas apps, custom drag-and-drop widgets, and multi-step flows require human engineering review.
- **AI Transparency**: AI-generated alt text and labels are explicitly badged (`AI` + confidence level) in both the extension fix log and dashboard patches—never silently presented as certain. When offline or unconfigured, AccessLayer gracefully falls back to deterministic heuristics.
- **Privacy First**: Page contents are scanned locally inside the user's browser via bundled `axe-core`. Element snippets/images are sent to `/api/ai/*` **only** when the user enables the AI consent toggle in the popup. Community impact telemetry is opt-in and records only hostname + fix counts (no full URLs, page content, or PII).

## Roadmap (SaaS Tiers)
- **Community (Free)**: Open-source MV3 extension, local profiles, offline voice/keyboard command bar.
- **Pro (Site Owners)**: Automated scheduled URL scans, GitHub PR patch export, regression alerts, PDF compliance packs.
- **Enterprise**: Multi-domain CI/CD accessibility gates, custom WCAG/GIGW/RPwD policy rulesets, private self-hosted AI proxy.

See [ARCHITECTURE.md](file:///c:/Users/krish/OneDrive/Desktop/Projects/AccessLayer/docs/ARCHITECTURE.md) and [DEMO_SCRIPT.md](file:///c:/Users/krish/OneDrive/Desktop/Projects/AccessLayer/docs/DEMO_SCRIPT.md) for deep technical details and presentation flow.
