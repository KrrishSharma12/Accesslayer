# AccessLayer — 3-Minute Demo Script

**Setup before presenting:**
1. Run `npm run seed` (ensures offline fallback scan is preloaded) and `npm run dev` (starts `demo-site` on `:4000`, `server` on `:3001`, `dashboard` on `:3000`).
2. Load `extension/dist` unpacked in Chrome (`chrome://extensions` -> Developer Mode -> Load Unpacked).
3. Open `http://localhost:4000` ("BharatSecure Bank Portal") and `http://localhost:3000` (AccessLayer Dashboard) in adjacent tabs.

---

## Beat 1 (0:00 – 0:40): The Problem & Baseline Failure
- **Show**: Open `http://localhost:4000` ("BharatSecure Bank Portal") with AccessLayer **Disabled** in the popup.
- **Narrative**: "95% of homepages fail basic accessibility checks. In India, 26M+ people with disabilities rely on digital banking and citizen services under the RPwD Act 2016, yet portals ship like this: unlabeled inputs, icon-only buttons, missing `alt` text, faint contrast, clickable `<div>` tabs, and a keyboard-trapping security modal."
- **Proof**: Open the AccessLayer popup -> **Logs -> Names Tree** to show ~54 baseline axe violations and `(unnamed)` screen-reader elements.

## Beat 2 (0:40 – 1:25): Live Runtime Repair + Profiles
- **Action**: Toggle AccessLayer **Active** in the popup (and optionally toggle **Dyslexia** or **Low Vision** profile).
- **Show**:
  - **Summary tab**: Violation count drops from **54 -> 2** in under 1.5 seconds.
  - **Names Tree tab**: Show `(unnamed)` elements now announcing `"Search"`, `"Notifications"`, `"Enter 12-digit Account No"`, `"BharatSecure Bank emblem"`. Note AI labels are explicitly badged with confidence (`Rule` vs `AI`).
  - **Profiles tab**: Toggle **Dyslexia** (OpenDyslexic font + yellow Reading Ruler) and **Low Vision** (7:1 contrast + 130% scale).
  - Click `"Verify KYC Alert"` and press `Escape` to show AccessLayer breaking the host site's keyboard trap.

## Beat 3 (1:25 – 2:00): Voice & Keyboard Command Bar
- **Action**: Press `Alt+Shift+A` on BharatSecure Bank Portal.
- **Action**: Click **Speak** (or type) `"go to payments"`.
- **Show**: AccessLayer fuzzy-matches the repaired `"Payments"` control, scrolls smoothly to `#payments-section`, highlights it, and confirms both visually and via `SpeechSynthesis`. Try `"read the table"` to hear the transaction ledger spoken aloud.

## Beat 4 (2:00 – 2:40): Site-Owner Dashboard, Patch Diff & PDF Report
- **Action**: Switch to `http://localhost:3000`, click **Try with demo site** (or open the preloaded BharatSecure scan).
- **Show**:
  - Animated **Score Gauge** jumping from **37 -> 96**.
  - Interactive **Before / After Split Slider** comparing real Playwright screenshots.
  - Expand the top-ranked critical issue (`image-alt` or `color-contrast`) to show plain-language impact, affected disability groups, and the copyable **Unified Code Diff**.
  - Click **Download Compliance Report (PDF)** to show the generated WCAG 2.2 AA & RPwD Act 2016 report.

## Beat 5 (2:40 – 3:00): Impact & Honest Closing
- **Show**: Return to `/` and point to the **Community Runtime Impact** widget (opt-in anonymous counts, zero URLs or PII).
- **Close**: "AccessLayer repairs the web for users *today* while giving site owners the exact code patches to fix it *permanently*."
