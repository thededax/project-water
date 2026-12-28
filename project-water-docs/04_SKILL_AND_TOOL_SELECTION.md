# 04 — Skill & Development Tool Selection (Project Water)

> **Audit Date:** 2026-12-28  
> **Agent:** Agent 02 (`skill-picker` — Skill Picker & Development Tool Specialist)  
> **Workspace:** `/home/thededax/Documents/project water` (branch: `pilot-mvp`, commit `e4bb34e`)  
> **Constraint Compliance:** Read-only inspection. **No packages, skills, plugins, or global tools were installed**, and **no source code or config files were modified**. No secrets, tokens, or env values were read or printed.

---

## 1. Executive Summary & Mandatory Target Architecture

### Mandatory Target Stack & ₹0 No-Card Rule
All skill, plugin, CLI, and dependency selections in this document are gated against Project Water's mandatory zero-cost architecture:

| Layer | Mandatory Target | Allowed | Explicitly Forbidden |
|---|---|---|---|
| **Frontend** | React + Vite + Tailwind CSS + shadcn/ui + React Router on **Cloudflare Pages** | Static SPA build (`dist/`), responsive web UI | Next.js SSR migration, paid UI kits |
| **Backend API** | **Cloudflare Pages Functions** | Workers-compatible JS/TS, WebCrypto (`jose`) | Firebase Cloud Functions, Express/Node servers, paid compute |
| **Database** | **Cloudflare D1** (SQLite edge DB) | Parameterized SQL, D1 migrations, free tier | Firestore, Supabase, Neon, Postgres, Hyperdrive |
| **Auth** | **Firebase Authentication (Spark plan)** | **Email/Password + Google Sign-In ONLY** | Phone/SMS Auth (OTP), Identity Platform billing, Blaze plan |
| **Storage / Extras** | None (data URLs / static assets / client-generated QR) | Browser `qrcode` SVG/canvas generation | Firebase Storage, Cloudflare R2 (requires billing card), paid SMS/WhatsApp APIs |

### Snapshot Summary
- **Workspace-level agent configs:** **None exist** (`.agents/`, `AGENTS.md`, `GEMINI.md`, `.claude/`, `CLAUDE.md`, `.cursor/`, `.codex/`, `.github/` are all absent).
- **Project deployment configs:** **None exist** (`wrangler.toml`/`wrangler.jsonc`/`cloudflare.config.ts`, `firebase.json`, `.firebaserc`, `functions/`, `components.json` are all absent).
- **Global skills installed (`~/.gemini/config/skills/`):** **39 standalone skills** (mostly GSAP, agent-desktop, marketing/content/LinkedIn/video, SEO orchestrator).
- **Global plugins installed (`~/.gemini/config/plugins/`):** **11 plugins** (`cloudflare`, `firebase`, `chrome-devtools-plugin`, `claude-seo`, `google_maps_platform`, `canva`, `obsidian`, `gdocs`, `gdrive`, `gsheets`, `gslides`).
- **Core `USE` skills count:** **10** (5 Cloudflare + 2 Firebase + 3 Chrome DevTools).
- **Auth / CLI readiness blocker:** Core runtime tools (`node` v24.22.1, `npm` 11.19.1, `git` 2.43.0, `gh` 2.102.0, `google-chrome`, `brave-browser`, `python3` w/ `sqlite3` 3.45.1) are ready, **but `wrangler`, `cf`, `firebase-tools`, `playwright`, and `sqlite3` CLI are NOT installed**, and **zero Cloudflare/Firebase auth env vars or CLI config files are present**.

---

## 2. Complete Inventory Table

Classification key:
- **`USE`** — Directly supports the mandatory target stack for Pilot MVP; activate during build/verify phases.
- **`OPTIONAL`** — Useful only in narrow/secondary scenarios (e.g., landing page SEO, one-time legacy audit, optional bot protection); do not load by default.
- **`NOT NEEDED`** — Outside Project Water scope, incompatible with the ₹0 no-card rule, or duplicates a forbidden service.
- **`MISSING`** — Needed capability for the target stack that is not currently installed anywhere locally or globally.

### 2A. Workspace-Level Configs & Existing Repo Tooling

| Name | Location | Description | Relevant Capability | Installed? | Compatible with stack? | Classification | Dependencies | Risks |
|---|---|---|---|---|---|---|---|---|
| `.agents/` / `.agent/` | Workspace root | Project-local Antigravity skills, rules, and agent configs | Project-specific guardrails & conventions | No (absent) | Yes | MISSING | None | Without it, agents risk drifting into Firestore, Workers-only templates, or AI-slop UI |
| `AGENTS.md` / `GEMINI.md` | Workspace root | Repo-wide engineering instructions auto-loaded by agents | Enforce ₹0 stack, D1/Pages/Firebase Auth rules | No (absent) | Yes | MISSING | None | High drift risk across multi-agent sessions |
| `wrangler.toml` / `wrangler.jsonc` / `functions/` | Workspace root | Cloudflare Pages Functions + D1 binding configuration | Local D1 dev, migrations, edge API routes | No (absent) | Yes | MISSING | `wrangler` | Required before backend API implementation |
| `firebase.json` / `.firebaserc` | Workspace root | Firebase project link & Auth config | Project ID linking (Auth only) | No (absent) | Yes (Auth only) | MISSING | `firebase-tools` (or manual JSON) | Existing repo has `firestore.rules` & `firestore.indexes.json` — must not be used for new data |
| `components.json` | Workspace root | shadcn/ui CLI configuration | Standardized accessible UI primitives | No (absent) | Yes | MISSING | Tailwind v4 + Radix/shadcn deps | Required if adopting shadcn/ui CLI |
| `.claude/` / `.cursor/` / `.codex/` / `.github/` | Workspace root | Other agent / CI configs | CI checks, lint/build workflows | No (absent) | Optional | OPTIONAL | GitHub Actions (free tier) | No automated CI checks currently exist |

### 2B. Global Plugins & Key Target-Stack Skills (`~/.gemini/config/plugins/`)

| Name | Location | Description | Relevant Capability | Installed? | Compatible with stack? | Classification | Dependencies | Risks |
|---|---|---|---|---|---|---|---|---|
| **`cloudflare` (skill)** | `.../plugins/cloudflare/skills/cloudflare/` | Cloudflare product discovery & reference hub (`d1`, `pages`, `pages-functions`, `bindings`, `miniflare`, `observability`) | Primary architecture & D1/Pages Functions reference | Yes (plugin v1.0.4-agy) | Yes (use `d1`, `pages`, `pages-functions` refs) | **USE** | None (docs/refs) | General guide recommends Workers/R2/Queues when unprompted — **ignore R2/Queues/DO/paid add-ons** |
| **`wrangler` (skill)** | `.../plugins/cloudflare/skills/wrangler/` | Wrangler CLI workflows for dev, previews, deploy, D1 | Run Pages Functions + D1 migrations locally & deploy | Yes (plugin v1.0.4-agy) | Yes | **USE** | `wrangler` CLI (MISSING) | Skill tells agents to prefer `cf` if no `wrangler.*` exists — override explicitly in `AGENTS.md` once `wrangler.jsonc` is added |
| **`workers-best-practices` (skill)** | `.../plugins/cloudflare/skills/workers-best-practices/` | Production Workers runtime patterns (applies to Pages Functions) | WebCrypto, bindings, structured logging, limits | Yes (plugin v1.0.4-agy) | Yes | **USE** | None | Verify Pages Functions vs Workers config syntax differences |
| **`workers-development` (skill)** | `.../plugins/cloudflare/skills/workers-development/` | Local dev, binding inspection, logs/traces debugging | Local API + D1 testing & debugging | Yes (plugin v1.0.4-agy) | Yes | **USE** | `wrangler` dev | References Local Explorer/Workers dev; adapt to `wrangler pages dev` |
| **`web-perf` (skill)** | `.../plugins/cloudflare/skills/web-perf/` | Web performance guidance on Cloudflare | Fast loads on Bhagalpur 3G/4G & low-end Android | Yes (plugin v1.0.4-agy) | Yes | **USE** | Browser/DevTools | None |
| `cf-cli` (skill) | `.../plugins/cloudflare/skills/cf-cli/` | Cloudflare beta `cf` CLI (2,900+ API cmds, Workers-focused) | Alternative CLI for D1/API inspection | Yes (plugin v1.0.4-agy) | Partial (beta; Workers-first) | OPTIONAL | `cf` CLI (MISSING) | Beta status; **conflicts with `wrangler` for Pages Functions** — stick to one CLI (`wrangler`) |
| `frameworks-on-cloudflare` (skill) | `.../plugins/cloudflare/skills/frameworks-on-cloudflare/` | Framework deployment on Cloudflare Workers Static Assets | Vite SPA routing concepts | Yes (plugin v1.0.4-agy) | **Conflict** (forbids Pages templates) | OPTIONAL | None | **Explicitly instructs: "Do not select Pages templates..."** — conflicts with mandatory Cloudflare Pages target |
| `cloudflare-app-bootstrap` (skill) | `.../plugins/cloudflare/skills/cloudflare-app-bootstrap/` | Connect bindings, secrets, initial data to first local request | Conceptually useful for initial local D1 wiring | Yes (plugin v1.0.4-agy) | Partial (Workers-first) | OPTIONAL | `wrangler` or `cf` | Assumes Workers config rather than Pages Functions |
| `turnstile-spin` (skill) | `.../plugins/cloudflare/skills/turnstile-spin/` | Cloudflare Turnstile CAPTCHA/bot protection setup | Abuse protection on public signup/order forms | Yes (plugin v1.0.4-agy) | Yes (free tier available) | OPTIONAL | Cloudflare account | Adds UX friction for Bhagalpur customers; verify free tier limits before using |
| Other 15 `cloudflare` skills (`agents-sdk`, `artifacts`, `basin`, `cloudflare-email-service`, `cloudflare-one`, `cloudflare-one-migrations`, `durable-objects`, `flagship`, `gateway-workers`, `k2`, `nextjs-on-cloudflare`, `sandbox-migrate-to-next`, `sandbox-next`, `sandbox-stable`, `workers-profiling`) | `.../plugins/cloudflare/skills/` | AI agents, Next.js, Zero Trust, Sandboxes, DO, Email, profiling | None for pilot MVP | Yes (plugin v1.0.4-agy) | No / Overkill | NOT NEEDED | Various | Scope creep & potential paid add-on risk (e.g., Email, Containers, DO) |
| `cloudflare` MCP (`mcp.cloudflare.com/mcp`) | `.../plugins/cloudflare/mcp.json` | Remote HTTP MCP server for Cloudflare API | Create/inspect D1 DBs, Pages projects, zones | Configured in plugin | Yes | OPTIONAL | Cloudflare auth (NOT connected) | Check account login before relying on MCP; no card/paid actions |
| `cloudflare/rules/workers.md` | `.../plugins/cloudflare/rules/` | Plugin rule (`model_decision`) on compatibility dates, observability, `wrangler types` | Good baseline hygiene for Pages Functions | Yes (plugin v1.0.4-agy) | Yes | USE (rule) | None | Keep `observability` settings verified for Pages Functions compatibility |
| **`firebase_auth_basics` (skill)** | `.../plugins/firebase/skills/firebase_auth_basics/` | Firebase Auth setup (Email/Password, Google Sign-In, ID tokens) | **Core auth implementation** (client SDK + ID token concepts) | Yes (plugin v1.0.3-agy) | Yes (Email/Google ONLY) | **USE** | `firebase` JS SDK (installed `11.10.0`) | Skill also lists Phone/SMS & anonymous — **Phone/SMS strictly FORBIDDEN** |
| **`firebase_basics` (skill)** | `.../plugins/firebase/skills/firebase_basics/` | Firebase CLI setup, project creation, config downloads | Link/create Spark project & web config | Yes (plugin v1.0.3-agy) | Yes (Spark plan only) | **USE** | `npx firebase-tools` (MISSING locally) | Avoid interactive wizards; verify Spark plan (no Blaze) |
| `firebase_security_rules_auditor` (skill) | `.../plugins/firebase/skills/firebase_security_rules_auditor/` | Audits Firestore/Storage security rules | One-time audit/decommission of legacy `firestore.rules` | Yes (plugin v1.0.3-agy) | Legacy only | OPTIONAL | None | Do **NOT** use to expand Firestore |
| `firebase_firestore` / `firestore_rules_creation` / `firestore-rules-author` (agent) | `.../plugins/firebase/` | Firestore database schema & rules authoring | None (legacy repo uses Firestore, target forbids it) | Yes (plugin v1.0.3-agy) | **No (FORBIDDEN)** | NOT NEEDED | Firebase Firestore | **High risk:** accidental use violates target D1 mandate |
| Other 8 `firebase` skills (`extension_to_functions_codebase`, `firebase_ai_logic_basics`, `firebase_app_hosting_basics`, `firebase_crashlytics`, `firebase_data_connect_basics`, `firebase_hosting_basics`, `firebase_remote_config_basics`, `xcode_project_setup`) | `.../plugins/firebase/skills/` | Cloud Functions, App Hosting, Hosting, AI Logic, Data Connect, Crashlytics, Remote Config, iOS Xcode | None for pilot MVP | Yes (plugin v1.0.3-agy) | No | NOT NEEDED | Blaze plan (several) | Blaze/paid card risk (Functions, App Hosting, Data Connect, AI Logic) |
| `firebase/rules/remote-env-auth.md` | `.../plugins/firebase/rules/` | Plugin rule (`always_on`) for non-interactive `FIREBASE_TOKEN` / `GOOGLE_APPLICATION_CREDENTIALS` | Safe headless auth handling | Yes (plugin v1.0.3-agy) | Yes | USE (rule) | Env vars (currently UNSET) | Always-on; never print secret values |
| **`chrome-devtools` (skill)** | `.../plugins/chrome-devtools-plugin/skills/chrome-devtools/` | Chrome DevTools MCP automation, console/network inspection | Functional E2E verification, API debugging, screenshots | Yes (plugin v1.14.0) | Yes | **USE** | `chrome-devtools` MCP + Chrome CDP `:9222` | MCP expects `--browserUrl=http://127.0.0.1:9222` running |
| **`a11y-debugging` (skill)** | `.../plugins/chrome-devtools-plugin/skills/a11y-debugging/` | Accessibility tree, ARIA, focus, tap targets, contrast auditing | Mobile tap targets, contrast, screen-reader quality | Yes (plugin v1.14.0) | Yes | **USE** | `chrome-devtools` MCP | Directly catches AI-slop UX/a11y defects |
| **`debug-optimize-lcp` (skill)** | `.../plugins/chrome-devtools-plugin/skills/debug-optimize-lcp/` | Core Web Vitals LCP profiling & optimization | Verify fast load on throttled mobile networks | Yes (plugin v1.14.0) | Yes | **USE** | `chrome-devtools` MCP | None |
| `cookie-debugging` / `inspect-in-devtools` / `memory-leak-debugging` / `troubleshooting` | `.../plugins/chrome-devtools-plugin/skills/` | Cookie/HttpOnly checks, DevTools UI Q&A, heap snapshots, MCP troubleshooting | Useful only when debugging specific auth/camera/QR leaks | Yes (plugin v1.14.0) | Yes | OPTIONAL | `chrome-devtools` MCP (extra flags for memory/comments) | `html5-qrcode` camera stream leaks could benefit from `memory-leak-debugging` if observed |
| `claude-seo` plugin (33 skills, 21 agents — incl. `seo-local`, `seo-schema`, `seo-technical`, `seo-page`) | `.../plugins/claude-seo/` | Comprehensive SEO/GEO/Schema/Core Web Vitals suite | Local Bhagalpur SEO for public landing page post-MVP | Yes (plugin v3.0.0) | Partial (marketing page only) | OPTIONAL | Optional APIs (DataForSEO/Firecrawl — paid) | Skip paid-API SEO sub-skills; irrelevant for authenticated portals |
| `google_maps_platform` (plugin, 1 skill) | `.../plugins/google_maps_platform/` | Google Maps/Places/Routes APIs | Delivery routing / address pinpointing | Yes (plugin v1.0.0) | **No for prod (card risk)** | NOT NEEDED | Maps Demo Key (proto only) / billing account (prod) | **Violates ₹0 no-card rule in production.** Use plain Bhagalpur locality dropdown + free `https://maps.google.com/?q=` links instead |
| `canva` (plugin, 15 skills + MCP) | `.../plugins/canva/` | Canva design creation/editing/flyers/ads | External marketing flyers / QR sticker printables | Yes (plugin v1.2.0-agy) | Not a code dependency | OPTIONAL | Canva account/MCP | External graphic tool only |
| `gdrive` (plugin, 1 skill) | `.../plugins/gdrive/` | Google Drive CLI (connected: `growtivai@gmail.com`) | Optional doc backup/sharing if requested | Yes (plugin v0.0.13) | External | OPTIONAL | Connected OAuth | Not required for codebase |
| `gdocs`, `gsheets`, `gslides` (3 plugins) | `.../plugins/{gdocs,gsheets,gslides}/` | Google Docs/Sheets/Slides CLIs | External exports/presentations | Yes (not signed in) | External | NOT NEEDED | OAuth sign-in required | None |
| `obsidian` (plugin, 7 skills) | `.../plugins/obsidian/` | Local Obsidian vault notes/canvas | Personal knowledge management | Yes (plugin v1.2.3) | External | NOT NEEDED | Obsidian CLI | None |

### 2C. Standalone Global Skills (`~/.gemini/config/skills/` — 39 Total)

| Name | Location | Description | Relevant Capability | Installed? | Compatible with stack? | Classification | Dependencies | Risks |
|---|---|---|---|---|---|---|---|---|
| `gsap-core` | `.../skills/gsap-core/` | GSAP tweens, transforms, easing, `gsap.matchMedia()`, `prefers-reduced-motion` | Public landing/onboarding motion only | Yes | Yes (if approved) | OPTIONAL | `gsap` npm pkg (NOT installed) | Overuse causes sluggish low-end mobile UX / AI-slop |
| `gsap-react` | `.../skills/gsap-react/` | `useGSAP()` hook, refs, context cleanup on unmount | Safe React 19 lifecycle integration | Yes | Yes (if approved) | OPTIONAL | `gsap` + `@gsap/react` (NOT installed) | Memory leaks if raw `gsap.to` used without cleanup |
| `gsap-performance` | `.../skills/gsap-performance/` | Transform-only 60fps, avoiding layout thrashing, `will-change` | Guardrail if GSAP is used | Yes | Yes (if approved) | OPTIONAL | `gsap` (NOT installed) | None |
| `gsap-scrolltrigger` | `.../skills/gsap-scrolltrigger/` | Scroll-linked animations, pinning, scrub | Marketing landing page only | Yes | Marketing only | OPTIONAL | `gsap` (NOT installed) | **Avoid** on operational delivery/dashboard screens |
| `gsap-timeline` | `.../skills/gsap-timeline/` | Sequenced animation timelines | Landing hero choreography only | Yes | Marketing only | OPTIONAL | `gsap` (NOT installed) | Unnecessary for pilot |
| `gsap-utils`, `gsap-plugins`, `gsap-frameworks` | `.../skills/gsap-*/` | Utility helpers, Flip/Draggable/SVG plugins, Vue/Svelte | Non-React/advanced motion | Yes | Low / N/A (`frameworks`) | NOT NEEDED | `gsap` (NOT installed) | Bundle bloat; `gsap-frameworks` is for Vue/Svelte, not React |
| `agent-desktop`, `agent-desktop-linux` | `.../skills/agent-desktop*/` | Native Linux AT-SPI desktop GUI automation | Fallback GUI testing if Chrome CDP unavailable | Yes | Partial (web prefers Chrome DevTools) | OPTIONAL | `agent-desktop` CLI (installed v1.1.0) | Less reliable for DOM/network inspection than Chrome DevTools MCP |
| `agent-desktop-ffi`, `agent-desktop-macos`, `agent-desktop-windows`, `jev-desktop` | `.../skills/` | C-ABI bindings, macOS/Windows guides, Typesafe API runner | Wrong OS / unneeded runtime | Yes | No | NOT NEEDED | Platform-specific / `TYPESAFE_API_KEY` | Irrelevant on Linux web dev |
| `agent-reach` | `.../skills/agent-reach/` | Multi-platform web research routing | Research tasks (market/competitor lookup) | Yes | Research only | OPTIONAL | Various web backends | Not for app coding/runtime |
| `seo-babu` | `.../skills/seo-babu/` | Master orchestrator for `claude-seo` | Optional post-pilot local Bhagalpur SEO | Yes | Marketing only | OPTIONAL | `claude-seo` plugin | Overkill before MVP launches |
| Marketing / Content / Video / Social skills (23 skills: `marketing-guru`, `research-baba`, `research-baba-long-form`, `audit-skill`, `analytics-dashboard`, `content-matrix`, `gemini-carousel`, `gemini-infographic`, `graphic-designer`, `hook-generator`, `newsletter-voice`, `niche-research`, `pinned-comment`, `post-formatter`, `post-scorer`, `post-writer`, `profile-optimizer`, `quote-post`, `reels-scripting`, `voice-builder`, `youtube-thumbnail`, `meta-automation`, `rlf-catalogue-render`) | `.../skills/` | LinkedIn/Instagram/YouTube content, GrowtivAI research, CNC `.rlf` rendering, browser social automation | None for Project Water engineering build | Yes | No (unrelated domain) | NOT NEEDED | External APIs (Apify/Gemini/Notion/Brave CDP) | Completely unrelated to pilot MVP; ignore |

### 2D. Globally Configured MCP Servers (`~/.gemini/config/mcp_config.json` — Names & Status Only)

| MCP Server Name | Transport | Enabled? | Compatible with Project Water? | Classification | Risks |
|---|---|---|---|---|---|
| `chrome-devtools` | `stdio` (`npx -y chrome-devtools-mcp@latest --browserUrl=http://127.0.0.1:9222`) | Yes | Yes | **USE** | Requires Chrome/Brave running with remote debugging port 9222 |
| `github-mcp-server` | `stdio` (`docker`) | Yes | Optional | OPTIONAL | Repo operations can use `git` / `gh` directly |
| `supabase` | HTTP/unknown | Yes | **No (FORBIDDEN DB)** | NOT NEEDED | **Drift risk:** never use Supabase for Project Water |
| `netlify` | `stdio` (`npx`) | Yes | **No (wrong host)** | NOT NEEDED | **Drift risk:** target host is Cloudflare Pages |
| `openmotion` | HTTP URL | Yes | No | NOT NEEDED | Unrelated motion tool |

*(Note: Built-in Antigravity skills such as `agy-customizations`, `run-workflow`, and `native_swarm*` are mounted automatically by the platform and are intentionally excluded from project-local duplication.)*

### 2E. Existing `package.json` & `node_modules` Inventory

| Package | `package.json` Range | Installed Version | Type | Compatible with Target Stack? | Classification | Notes / Risks |
|---|---|---|---|---|---|---|
| `react` | `^19.3.1` | `19.3.1` | Runtime | Yes | **USE** | React 19 — verify peer dep compatibility when adding shadcn/Radix or Router |
| `react-dom` | `^19.3.1` | `19.3.1` | Runtime | Yes | **USE** | Matches `react` |
| `firebase` | `^11.10.0` | `11.10.0` | Runtime | Partial (**Auth module ONLY**) | **USE (Auth only)** | **Must remove/stop importing `firebase/firestore`**; keep only `firebase/app` + `firebase/auth` |
| `html5-qrcode` | `^2.3.8` | `2.3.8` | Runtime | Yes | **USE** | Client-side QR scanning for Delivery Staff; audit camera cleanup on unmount |
| `lucide-react` | `^0.475.0` | `0.475.0` | Runtime | Yes | **USE** | Icon set used by shadcn/ui |
| `qrcode` | `^1.5.4` | `1.5.4` | Runtime | Yes | **USE** | Client-side QR generation (no storage needed, ₹0 compliant) |
| `tailwindcss` | `^4.0.9` | `4.3.5` | Dev | Yes | **USE** | Tailwind v4 — ensure shadcn/ui uses v4-compatible init/CSS variables |
| `@tailwindcss/vite` | `^4.0.9` | `4.3.5` | Dev | Yes | **USE** | Native Vite integration |
| `vite` | `^6.1.1` | `6.4.6` | Dev | Yes | **USE** | Build tool; SPA output in `dist/` for Cloudflare Pages |
| `@vitejs/plugin-react` | `^4.3.4` | `4.7.0` | Dev | Yes | **USE** | React Fast Refresh + JSX |
| `typescript` | `~5.7.2` | `5.7.3` | Dev | Yes | **USE** | Strict typechecking across frontend & Functions |
| `vitest` | `^3.0.7` | `3.2.7` | Dev | Yes | **USE** | Unit/service tests |
| `@testing-library/react` | `^16.2.0` | `16.3.3` | Dev | Yes | **USE** | Component tests |
| `jsdom` | `^26.0.0` | `26.1.0` | Dev | Yes | **USE** | Test DOM environment |
| `@types/qrcode` / `@types/react` / `@types/react-dom` | `^1.5.5` / `^19.0.10` / `^19.0.4` | Installed | Dev | Yes | **USE** | TS declarations |

**Target candidates verified ABSENT from `node_modules`:** `react-router`, `react-router-dom`, `zod`, `clsx`, `tailwind-merge`, `class-variance-authority`, `gsap`, `@gsap/react`, `wrangler`, `@cloudflare/workers-types`, `jose`, `@radix-ui/react-dialog`, `@radix-ui/react-slot`.

### 2F. Missing Project-Specific Skills / Capabilities

| Name | Description | Relevant Capability | Classification | Dependency | Risk if Missing |
|---|---|---|---|---|---|
| `water-jar-domain` (project skill) | Project Water business invariants | Jar states, deposit ledger, empty-jar return math, weekly subscription schedules, Bhagalpur ₹ pricing | MISSING | None (docs-based) | Agents silently break ledger/deposit invariants |
| `firebase-jwt-edge-auth` (project skill) | Verify Firebase ID tokens inside Cloudflare Pages Functions | Stateless RS256 JWKS verification via WebCrypto/`jose` + D1 role lookup + tenant isolation | MISSING | `jose` | Developers might bypass auth verification or try importing `firebase-admin` |
| `d1-pages-backend` (project skill) | Cloudflare Pages Functions + D1 SQL patterns | Parameterized queries, atomic `DB.batch()` transactions, migration numbering, local `wrangler pages dev` | MISSING | `wrangler`, `@cloudflare/workers-types` | SQL injection, non-atomic jar/payment updates, Workers-vs-Pages config mismatch |
| `shadcn-tailwind4-ops-ui` (project skill) | Authentic mobile-first operational UI guardrails | High-trust utilitarian Bhagalpur UI, Tailwind v4 tokens, shadcn/ui usage, anti-AI-slop rules | MISSING | shadcn/ui primitives | Generic SaaS/AI-slop dashboards, poor mobile tap targets |
| `local-e2e-verification` (project skill) | Pilot verification checklist | Boot Vite + Pages Functions + local D1 + Chrome DevTools visual/a11y/network check | MISSING | `wrangler` + Chrome CDP or Playwright | Shipping broken "Place Order" or auth-redirect loops |

---

## 3. CLI & Auth Readiness Table (Non-Secret)

| Tool / Variable / Config | Status | Version / Path / Detail | Needed For |
|---|---|---|---|
| `node` | INSTALLED | `v24.22.1` (`/home/thededax/.nvm/versions/node/v24.22.1/bin/node`) | Build, Vite, Wrangler, tests |
| `npm` | INSTALLED | `11.19.1` | Package management |
| `npx` | INSTALLED | `11.19.1` | Running local/on-demand CLIs |
| `pnpm` | INSTALLED (unverified) | `/home/thededax/.local/bin/pnpm` (`-v` returned blank) | Not needed (`package-lock.json` uses `npm`) |
| `bun` | MISSING | — | Not needed |
| `git` | INSTALLED | `2.43.0` | Version control |
| `gh` | INSTALLED | `2.102.0` (`~/.config/gh/hosts.yml` EXISTS for `github.com`, user `thededax`, `ssh`) | PRs/issues (`gh auth status` returned blank non-interactively; verify interactively) |
| `wrangler` | **MISSING** | — | **Critical:** local Pages Functions, D1 migrations, deploy |
| `cf` | MISSING | — | Optional (beta); not recommended alongside Wrangler |
| `firebase` / `firebase-tools` | **MISSING** | — | Linking Spark project & Auth provider verification |
| `playwright` (CLI) | MISSING | — | Note: `~/.cache/ms-playwright/` **EXISTS** (`chromium-1234`, `chromium_headless_shell-1234`, `ffmpeg-1011`) |
| `chromium` / `chromium-browser` | MISSING | — | Covered by Chrome/Brave & Playwright cache |
| `google-chrome` | INSTALLED | `159.0.8154.112` | Live browser testing & DevTools CDP |
| `brave-browser` | INSTALLED | `159.1.101.68` | Alternate browser testing |
| `python3` | INSTALLED | `3.12.3` (stdlib `sqlite3` **`3.45.1`**) | Ad-hoc SQL/D1 schema inspection without `sqlite3` CLI |
| `sqlite3` (CLI) | MISSING | — | Nice-to-have; `python3 -m sqlite3` or `wrangler d1 execute --local` covers it |
| `jq` | INSTALLED | `1.7` | JSON inspection |
| `curl` | INSTALLED | `8.5.0` | API smoke tests |
| `agent-desktop` | INSTALLED | `1.1.0` | Optional fallback desktop automation |
| `docker` | INSTALLED | `29.10.2` | Not needed for Project Water |
| `vercel` | MISSING | — | Not needed (target is Cloudflare Pages) |
| Env: `FIREBASE_TOKEN` | **UNSET** | boolean only | Non-interactive Firebase CLI auth |
| Env: `GOOGLE_APPLICATION_CREDENTIALS` | **UNSET** | boolean only | Service account auth (avoid committing keys) |
| Env: `CLOUDFLARE_API_TOKEN` | **UNSET** | boolean only | Non-interactive Wrangler/CF auth |
| Env: `CLOUDFLARE_ACCOUNT_ID` | **UNSET** | boolean only | Wrangler D1/Pages deploy target |
| Env: `CF_API_TOKEN` | **UNSET** | boolean only | Beta `cf` CLI auth |
| File: `~/.config/.wrangler/config/default.toml` | **ABSENT** | — | Wrangler OAuth login state |
| File: `~/.wrangler/config/default.toml` | **ABSENT** | — | Legacy Wrangler OAuth login state |
| File: `~/.config/configstore/firebase-tools.json` | **ABSENT** | — | Firebase CLI login state |
| File: `~/.cloudflare` | **ABSENT** | — | Cloudflare config dir |
| File: `~/.config/gh/hosts.yml` | EXISTS | SSH config for `thededax` | GitHub CLI |
| Plugin OAuth: `gdrive` | CONNECTED | `growtivai@gmail.com` | External Docs backup only |
| Plugin OAuth: `gdocs`, `gsheets`, `gslides` | NOT CONNECTED | — | Not needed |
| Plugin MCP: `cloudflare` | CONFIGURED | Auth status not exposed in `list_plugin_accounts` | Verify login before remote D1/Pages actions |

*(Informational note: global `npm list -g` shows `agent-desktop@1.1.0`, `corepack@0.36.0`, `npm@11.19.1`, and a symlink `skills@1.0.0 -> ./../../../../../Documents/skills`. Sibling directory was intentionally not inspected.)*

---

## 4. Recommended Project-Local `.agents/` and `AGENTS.md` Structure

Follow Antigravity's workspace discovery precedence (workspace `.agents/` overrides `~/.gemini/config/` and uses progressive disclosure). **Do NOT copy global skills** (`cloudflare`, `wrangler`, `firebase_auth_basics`, `chrome-devtools`, `gsap-*`) into the repo.

```text
/home/thededax/Documents/project water/
├── AGENTS.md                           # Concise always-on repo constitution (₹0 stack, Pages+D1+Firebase Auth ONLY, CLI=wrangler)
└── .agents/
    ├── rules/
    │   ├── architecture-guardrails.md  # always_on: Forbids Firestore/Functions/Storage/Phone Auth/R2/Supabase/Netlify/Maps billing
    │   ├── security-auth-d1.md         # model_decision: Firebase JWT RS256 JWKS verification, D1 parameterized SQL, role enforcement
    │   └── operational-ui-policy.md    # model_decision: Anti-AI-slop rules, mobile-first tap targets, no GSAP on ops screens
    ├── agents/
    │   ├── edge-api-builder.md         # Scoped role: Cloudflare Pages Functions + D1 migrations + atomic batches
    │   ├── frontend-ops-builder.md     # Scoped role: React + Vite + Tailwind v4 + shadcn/ui + React Router portals
    │   └── qa-verifier.md              # Scoped role: Vitest + Chrome DevTools a11y/LCP/network/screenshot audit
    └── skills/
        ├── water-jar-domain/
        │   └── SKILL.md                # Jar lifecycle, deposits, empty-jar balance, weekly subscription & ₹ ledger invariants
        ├── firebase-jwt-edge-auth/
        │   └── SKILL.md                # Verify Firebase ID token with `jose` in Pages Functions + D1 user/role lookup
        ├── d1-pages-backend/
        │   └── SKILL.md                # `wrangler pages dev`, `migrations/*.sql`, `DB.batch()`, strict `Env` typing
        ├── shadcn-tailwind4-ops-ui/
        │   └── SKILL.md                # Tailwind v4 + shadcn/ui tokens, Customer/Delivery/Supplier/Admin layout rules
        └── local-e2e-verification/
            └── SKILL.md                # Reproducible smoke test script across auth, order, delivery QR scan, ledger check
```

**Why this stays lean & avoids conflicts:**
1. **`AGENTS.md` explicitly resolves the Cloudflare plugin conflict** (`frameworks-on-cloudflare` pushes Workers Static Assets + `cf` CLI beta; Project Water mandates **Cloudflare Pages + Pages Functions + D1 + `wrangler`**).
2. **`AGENTS.md` explicitly locks Firebase to Auth-only Spark plan**, overriding any temptation from the global `firebase` plugin to pull in `firestore-rules-author`, Cloud Functions, or Storage.
3. **Zero duplication** of global plugin documentation; project skills contain only Project Water's domain invariants and exact glue patterns.

---

## 5. GSAP Selection Decision

**Decision: `OPTIONAL` — DO NOT install or use GSAP for the Pilot MVP core application.**

| Surface | GSAP Decision | Rationale |
|---|---|---|
| **Delivery Staff App** | **FORBIDDEN** | Used outdoors on budget Android phones over patchy Bhagalpur mobile networks while carrying 20L jars. Instant taps, zero animation delay, maximum battery life. |
| **Supplier / Admin Dashboards** | **FORBIDDEN** | Data tables, order queues, jar balances, and payment ledgers require crisp instantaneous state changes — animation adds latency and AI-slop noise. |
| **Customer App (ordering, QR, subscriptions, checkout)** | **FORBIDDEN** | Quick repeat order and delivery status must respond immediately. Use lightweight Tailwind v4 CSS transitions (`transition-colors`, `transition-transform`, 150ms max) only. |
| **QR Scanner Modal** | **FORBIDDEN** | Camera stream (`html5-qrcode`) is already CPU/memory heavy; do not layer JS animation loops over live video. |
| **Public Marketing / Landing Page & First-Time Onboarding** *(post-pilot)* | **OPTIONAL (Parent approval required)** | Subtle hero/section reveal only, if it demonstrably improves clarity without hurting LCP or bundle size. |

**Mandatory Engineering Rules (only if GSAP is ever approved later):**
- Use `gsap-react` (`useGSAP()` hook with scoped container ref) so all tweens revert cleanly on unmount under React 19 StrictMode.
- Wrap all animations in `gsap.matchMedia()` with `{ reduceMotion: "(prefers-reduced-motion: reduce)" }` — skip animations or set `duration: 0` when reduced motion is enabled.
- Do **not** nest `gsap.context()` inside `gsap.matchMedia()` (`matchMedia` creates its own context internally; call `mm.revert()` only).
- Animate **transform aliases and `autoAlpha` only** (`x`, `y`, `scale`, `rotation`, `autoAlpha`); never animate layout-thrashing properties (`width`, `height`, `top`, `left`).
- Avoid `ScrollTrigger` pinning/scrubbing on mobile operational views.
- Current status: **`gsap` and `@gsap/react` are NOT installed** in `package.json`. Keep them out of the pilot bundle.

---

## 6. Recommended Minimal Dependency Additions (For Parent Approval Only — NOT Installed)

Nothing below has been installed. Parent should approve each addition before Phase 4/5 implementation.

### Runtime Dependencies
| Package | Purpose | ₹0 / Workers Safe? | Why Needed | Lighter Alternative? |
|---|---|---|---|---|
| `react-router` (v7) | Client-side routing across `/`, `/customer`, `/supplier`, `/delivery`, `/admin` + protected role routes | Yes (static SPA + `_redirects`) | Repo currently has no router (state-based screen switching only) | Hash/state routing (worse URLs, back button, deep links) |
| `zod` | Runtime schema validation shared across React forms and Pages Functions API handlers | Yes (edge-safe JS) | Validates order quantities, subscriptions, deposit entries, auth payloads | Hand-written validators (more bug-prone) |
| `jose` | Verify Firebase Auth RS256 ID tokens (JWT) against Google JWKS inside Pages Functions | Yes (pure WebCrypto; **zero Node APIs**) | **Critical security gap:** `firebase-admin` does NOT work cleanly on Cloudflare Workers/Pages Functions; `jose` keeps auth verification ₹0 and tiny | Manual `crypto.subtle` JWT verify (error-prone) |
| `clsx` + `tailwind-merge` + `class-variance-authority` | Standard shadcn/ui `cn()` and variant utilities | Yes | Needed if adopting shadcn/ui components | Plain Tailwind strings (messier for shared UI kit) |
| Selective Radix primitives (e.g. `@radix-ui/react-slot`, `@radix-ui/react-dialog`, `@radix-ui/react-label`, `@radix-ui/react-select`) | Accessible shadcn/ui dialogs, drawers, dropdowns, buttons | Yes | Accessible keyboard/focus/ARIA behavior for modals & QR scanner sheets | Wait until shadcn CLI selects exact primitives needed (do **not** bulk-install all Radix packages) |

### Dev Dependencies
| Package | Purpose | ₹0 / Workers Safe? | Why Needed |
|---|---|---|---|
| `wrangler` | Local `pages dev`, local & remote D1 schema migrations (`d1 migrations apply`), Pages deploy | Yes (free tier CLI) | **Currently MISSING** globally and locally; mandatory for D1 + Pages Functions |
| `@cloudflare/workers-types` | TypeScript types for `D1Database`, `PagesFunction`, `EventContext`, `Env` | Yes | Strict compile-time safety across `functions/` API handlers |
| `@playwright/test` *(optional)* | Automated mobile-viewport E2E + screenshot regression checks | Yes (reuses existing `~/.cache/ms-playwright/chromium-1234`!) | Useful in CI/QA; can defer if Chrome DevTools MCP manual checks suffice for pilot |

### Explicitly **DO NOT** Install
- `firebase-admin` — Heavy, Node-centric, incompatible with lean Pages Functions edge runtime; use `jose` instead.
- `gsap` / `@gsap/react` — Defer; unnecessary for pilot operational apps.
- `framer-motion` — Heavy bundle overhead for mobile ops UI.
- `@googlemaps/*` — Billing/credit card required for production (violates ₹0 rule).
- Prisma / heavy ORMs — Unnecessary cold-start/bundle bloat for Pilot MVP; raw parameterized D1 SQL is cleanest and transparent.
- `@supabase/supabase-js` / `netlify-cli` — Wrong stack.

---

## 7. Top Missing Tools & Parent Approvals Needed Before Implementation

1. **Install local dev dependencies (needs approval):** `wrangler` + `@cloudflare/workers-types` (plus `react-router`, `zod`, `jose`, and minimal shadcn/ui utilities when moving to implementation).
2. **Authenticate Cloudflare account (user action):** Run `npx wrangler login` (or set `CLOUDFLARE_API_TOKEN` + `CLOUDFLARE_ACCOUNT_ID` in environment) on a **free account with no R2/paid plans enabled**.
3. **Authenticate Firebase Spark project (user action):** Create/confirm a **Spark-plan (₹0, no billing card)** Firebase project with **only Email/Password + Google Sign-In enabled**, and populate local `.env` / Cloudflare Pages env vars (`VITE_FIREBASE_*` + `FIREBASE_PROJECT_ID` for backend JWT audience/issuer checks). Never commit secrets or tokens.
4. **Create workspace governance files (needs approval):** `AGENTS.md` + `.agents/rules/` + 5 compact project-specific `.agents/skills/` to prevent Cloudflare Workers/R2 drift and Firestore regression.
5. **Confirm Chrome CDP debugging port (for Phase 8 live QA):** Launch Chrome/Brave with remote debugging on `127.0.0.1:9222` so the configured `chrome-devtools` MCP server can capture screenshots, accessibility trees, and LCP metrics (or approve `@playwright/test` reusing `~/.cache/ms-playwright/chromium-1234`).
6. **Verify `gh` CLI interactive auth** if PRs/CI workflows will be pushed via GitHub.
