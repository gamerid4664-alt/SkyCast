# Curated Gallery Patterns for Skycast & Skylix

## 1. Navigation Bar (`navbar.gallery`)
- Single sticky `56px` architectural bar with a `1px` bottom hairline (`border-white/8`):
  - **Left:** `SKYCAST` geometric brand mark + live telemetry status dot.
  - **Center:** Keyboard-first city search pill (`/` or `⌘K` shortcut) + horizontal pinned city chips (max 5).
  - **Right:** Segmented `°C | °F` switch + high-contrast **✦ Skylix** trigger button.

## 2. Hero Telemetry (`supahero.io` + `selected.site`)
- Asymmetric focal layout combining an oversized light-weight temperature readout (`text-[clamp(4.5rem,8vw,7rem)] font-light tracking-tighter leading-none tabular-nums`) with crisp `11px` uppercase monospace metadata (`tracking-[0.14em]`).
- Anchor the 1-sentence **Skylix Live Briefing** strip directly inside the hero card so actionable guidance is visible above the fold.

## 3. Asymmetric Bento Grid (`bentogrids.com` + `saaspo.com`)
- **Desktop 12-Column Layout (`gap-3.5`):**
  - **Row 1:** `col-span-7` (Hero Weather + 24-Hour Temperature Curve) + `col-span-5` (Skylix Copilot Preview & Quick Prompts).
  - **Row 2:** `col-span-5` (7-Day Thermal Range Bars) + `col-span-4` (Solar Trajectory Arc & Wind Compass) + `col-span-3` (AQI, UV Index & Humidity Stack).
- **Mobile Stack:** Single-column stack preserving Hero -> Skylix Briefing -> 24h Strip -> 7-Day Outlook -> Gauges.

## 4. Skylix Prompts & Drawer CTAs (`cta.gallery`)
- Situational prompt chips (e.g., *"Rain window tonight?"*, *"Safe UV hours for a run?"*) styled as tactile dark pills (`bg-[#181B22] border-white/10 hover:border-white/25`) with a directional `↗` icon that shifts `2px` on hover.

## 5. Grounded Status Footer (`footer.design`)
- Compact single-row architectural footer separated by `border-t border-white/8`:
  - **Left:** `SKYCAST • OPEN-METEO TELEMETRY`
  - **Center:** `SKYLIX AI COPILOT`
  - **Right:** `PRESS / TO SEARCH • ESC TO CLOSE`