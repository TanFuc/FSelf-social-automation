---
name: FSelf Social Automation SaaS
description: Cohesive, calm, high-legibility operational interface for managing multi-brand social accounts, posting prompts, approvals, and GMT+7 publishing schedules.
colors:
  surface-canvas: "#F8FAFC"
  surface-card: "#FFFFFF"
  surface-subtle: "#F1F5F9"
  border-default: "#E2E8F0"
  border-strong: "#CBD5E1"
  text-primary: "#0F172A"
  text-secondary: "#475569"
  text-muted: "#64748B"
  text-inverse: "#FFFFFF"
  primary: "#0F766E"
  primary-hover: "#115E59"
  primary-soft: "#CCFBF1"
  status-ok-fg: "#15803D"
  status-ok-bg: "#DCFCE7"
  status-warn-fg: "#B45309"
  status-warn-bg: "#FEF3C7"
  status-danger-fg: "#B91C1C"
  status-danger-bg: "#FEE2E2"
  status-info-fg: "#1D4ED8"
  status-info-bg: "#DBEAFE"
typography:
  page-title:
    fontFamily: "'Be Vietnam Pro', Inter, system-ui, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 700
    lineHeight: 1.25
    letterSpacing: "-0.02em"
  section-title:
    fontFamily: "'Be Vietnam Pro', Inter, system-ui, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 600
    lineHeight: 1.35
    letterSpacing: "-0.01em"
  body:
    fontFamily: "'Be Vietnam Pro', Inter, system-ui, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 400
    lineHeight: 1.55
    letterSpacing: "0em"
  label:
    fontFamily: "'Be Vietnam Pro', Inter, system-ui, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 600
    lineHeight: 1.3
    letterSpacing: "0.01em"
  mono:
    fontFamily: "'JetBrains Mono', ui-monospace, SFMono-Regular, monospace"
    fontSize: "0.8125rem"
    fontWeight: 500
    lineHeight: 1.5
    letterSpacing: "0em"
rounded:
  sm: "6px"
  md: "10px"
  lg: "14px"
  pill: "9999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "16px"
  lg: "24px"
  xl: "32px"
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.text-inverse}"
    rounded: "{rounded.sm}"
    padding: "10px 18px"
    height: "44px"
  button-primary-hover:
    backgroundColor: "{colors.primary-hover}"
    textColor: "{colors.text-inverse}"
  button-secondary:
    backgroundColor: "{colors.surface-card}"
    textColor: "{colors.text-primary}"
    rounded: "{rounded.sm}"
    padding: "10px 16px"
    height: "44px"
  card:
    backgroundColor: "{colors.surface-card}"
    textColor: "{colors.text-primary}"
    rounded: "{rounded.md}"
    padding: "20px"
  badge-ok:
    backgroundColor: "{colors.status-ok-bg}"
    textColor: "{colors.status-ok-fg}"
    rounded: "{rounded.pill}"
    padding: "4px 10px"
  badge-warn:
    backgroundColor: "{colors.status-warn-bg}"
    textColor: "{colors.status-warn-fg}"
    rounded: "{rounded.pill}"
    padding: "4px 10px"
  badge-danger:
    backgroundColor: "{colors.status-danger-bg}"
    textColor: "{colors.status-danger-fg}"
    rounded: "{rounded.pill}"
    padding: "4px 10px"
  badge-info:
    backgroundColor: "{colors.status-info-bg}"
    textColor: "{colors.status-info-fg}"
    rounded: "{rounded.pill}"
    padding: "4px 10px"
---

# Design System — FSelf Social Automation SaaS

## Overview

FSelf Social Automation SaaS is an **Operate-mode** Vietnamese web workspace where a busy shop owner or operator manages multiple brands, multiple social accounts per platform, AI posting prompt templates, revision-bound approvals, GMT+7 schedules, and zero-cost/R2 safety guards.

Design priorities:
- **Calm, high-legibility clarity:** Light-first neutral surfaces reduce eye strain during daily review sessions; color communicates state and hierarchy rather than decoration.
- **Safety-visible UX:** `dry_run`, `allowlisted`, `QUOTA_UNKNOWN`, stale stock, and locked prompt safety rules are always unmistakable at a glance.
- **Mobile-first responsiveness:** Operators frequently approve drafts or check schedules on a phone (`375px`) right after sending media in Telegram, as well as configuring brands/prompts on desktop (`1280px+`).

## Colors

- **Surfaces:** `surface-canvas` (`#F8FAFC`) forms the page backdrop; `surface-card` (`#FFFFFF`) frames grouped controls and records; `surface-subtle` (`#F1F5F9`) separates table headers, code/prompt variable trays, and secondary panels.
- **Ink:** `text-primary` (`#0F172A`) on `#FFFFFF`/`#F8FAFC` achieves > 15:1 contrast; `text-secondary` (`#475569`) exceeds 7:1 for descriptions and timestamps; `text-muted` (`#64748B`) is reserved for helper hints and disabled labels (still >= 4.5:1 on white).
- **Primary Accent:** Deep coastal teal (`#0F766E`, hover `#115E59`, soft tint `#CCFBF1`) is the single brand-neutral operational accent across active navigation, primary CTAs, selected brand pill, and focus rings.
- **Semantic Statuses (never mix with primary CTA):**
  - **OK (`#15803D` / `#DCFCE7`):** `APPROVED`, `READY`, `VERIFIED`, `ALLOWLISTED`, `HEALTHY`.
  - **Warn (`#B45309` / `#FEF3C7`):** `DRY_RUN`, `NEEDS_INPUT`, `PENDING`, `QUOTA_UNKNOWN`, `STOCK_EXPIRING`.
  - **Danger (`#B91C1C` / `#FEE2E2`):** `BLOCKED`, `REVOKED`, `ERROR`, `REJECTED`, `R2_BLOCKED`, `KILL_SWITCH_ON`.
  - **Info (`#1D4ED8` / `#DBEAFE`):** `MANUAL_PACK` (Facebook Personal), `SCHEDULED`, `MOCK_MODE`.

## Typography

- **Primary UI font:** `Be Vietnam Pro` (full Vietnamese diacritic legibility at small UI sizes), falling back to `Inter`, `system-ui`, `sans-serif`.
- **Monospace font:** `JetBrains Mono` for brand slugs, external account IDs, prompt `{{variables}}`, revision hashes, and `GMT+7` timestamps (`tabular-nums`).
- **Reading measure:** Cap long captions, prompt editors, and helper text to `65ch–75ch` so operators can scan captions accurately.

## Layout

- **Responsive Breakpoints (strictly tested via Playwright):**
  - **Mobile (`< 768px`, tested at `375×812`):** Fixed desktop sidebar collapses into a slide-over drawer + persistent bottom quick-nav for core operator routes (Overview, Social, Prompts, Drafts, Schedule). Multi-column tables convert into stacked **Record Cards** with clear key/value rows. Zero horizontal page overflow (`scrollWidth <= clientWidth`).
  - **Tablet (`768px – 1023px`, tested at `768×1024`):** Collapsible rail/drawer + 2-column summary and card grids.
  - **Desktop (`>= 1024px`, tested at `1280×800` & `1440×900`):** `256px` fixed left sidebar with top **Brand Switcher** dropdown + main content container (`max-width: 1200px`, `24px`–`32px` padding).
- **Touch targets:** Every interactive control (buttons, tabs, toggles, checkboxes, nav items, variable chips) maintains at least `44×44px` hit area on mobile.

## Elevation & Depth

- Flat-first hierarchy using crisp `1px solid #E2E8F0` borders and tonal surface separation (`#F8FAFC` canvas → `#FFFFFF` cards).
- Subtle shadow (`0 1px 2px rgba(15, 23, 42, 0.05)`) on cards and elevated shadow (`0 10px 25px rgba(15, 23, 42, 0.12)`) only on modals, drawers, and dropdown menus. No heavy glassmorphism or neon glows.

## Shapes

- Consistent restrained corners: `6px` for buttons, inputs, and chips; `10px` for cards and alert banners; `14px` for modals/drawers; `9999px` pills for status badges and platform tags.

## Components

- **AppShell & Brand Switcher:** Always displays the active Brand (`name` + `slug`), global `PUBLISH_MODE` / `R2` guard indicator, and quick switch between N brands without page reload.
- **Social Account Card / Row:** Groups by platform (`Facebook Page`, `Instagram`, `Threads`, `Facebook Personal`) and clearly shows `display_name`, `external_id`, `publish_mode`, `allowlisted`, `daily_post_limit`, credential status (`Connected / Missing / Revoked` — never raw token), and `Verify` / `Rotate Token` / `Revoke` actions.
- **Prompt Editor & Variable Tray:** Monospace/clean multi-line editor with scope selector (`Brand Default` / `Platform` / `Account`), clickable safe-variable chips (`{{product_name}}`, `{{size_raw}}`, `{{tone}}`, ...), read-only locked banner reminding that `output-contract` cannot be overridden, version history list with 1-click **Rollback**, and **Dry-run Preview** drawer.
- **Draft Approval Card:** Side-by-side (desktop) or stacked (mobile) media thumbnail + platform-specific caption + revision badge + stock expiry countdown (`GMT+7`) + explicit per-account **Approve Revision** button.
- **System Guard Strip:** Compact persistent status bar on Overview & System pages showing R2 status, Quota freshness, Disk free, Telegram poller state, and Kill Switch.

## Do's and Don'ts

- **Do** display all timestamps in `GMT+7 (Asia/Ho_Chi_Minh)` with `tabular-nums`.
- **Do** keep `44px` minimum interactive height on mobile and convert dense tables into cards below `768px`.
- **Do** visually distinguish `DRY_RUN`, `MANUAL_PACK`, and `LIVE / SEMI_AUTO` accounts with semantic badges.
- **Don't** display plaintext OAuth/Page tokens, signed R2 URLs, or internal secrets anywhere in the UI.
- **Don't** fabricate unverified brand addresses, hotlines, prices, or engagement metrics in empty states — show explicit `Chưa cấu hình` / `Chờ xác nhận` labels instead.
- **Don't** use loud gradients, competing brand rainbow palettes, or dense unscrollable tables on mobile.
