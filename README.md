# FamilyPassportMap

FamilyPassportMap is a personal, family-friendly web app for tracking which places you and your family have visited — the 50 US states on a US map, and 195 countries on a world map you explore one continent at a time.

**[▶ Try the demo](https://bobbyjoecool.github.io/FamilyPassportMap/)**: the whole app running in your browser with a made-up family. No sign-in; nothing is saved, and reloading starts over.

## Screenshots

*Shown with demo data (fictional family members).*

![US map: one person's visited states filled in with their color](docs/screenshots/us-map.png)

| Compare family members side by side | Every state, with who's been there |
|---|---|
| ![US Compare view](docs/screenshots/us-compare.png) | ![US List view](docs/screenshots/us-list.png) |
| **World map, zoomed to one continent** | **People, with per-person counters** |
| ![World Map view zoomed to Europe](docs/screenshots/world-map.png) | ![People page](docs/screenshots/people.png) |

<p align="center"><img src="docs/screenshots/mobile.png" alt="The app at phone width with bottom navigation" width="260"></p>
<p align="center"><em>The same app on a phone, with mobile bottom navigation.</em></p>

## Status

| | |
|---|---|
| **Implemented** | Interactive US map (50 states) and world map (195 countries, one continent at a time); People with colors and profile pictures; visited counters; Compare and List views for US and World; Sign-in with Microsoft, Google, GitHub or passkeys, with a Sign-in methods page to add and remove them; private, per-account People (up to 10) and owner-only photos; account deletion; installable PWA. Live at [passport.bobbyjoecool.dev](https://passport.bobbyjoecool.dev), in a Docker container on a home server (Voyager) since v2.5.0 (previously Azure App Service). A **guest demo** on GitHub Pages runs the same app in the browser with a made-up family (an in-browser fake API, no server). |
| **Tested** | Unit tests (`npm test`) for the server (every sign-in method, including real passkey checks with a software authenticator, ownership checks, people, visits, private photos, the primary person, legacy data adoption, account deletion), the shared reference data, and the web app's API calls, components and pages. Playwright end-to-end tests (`npm run test:e2e`) cover every user flow, on desktop and phone sizes (passkeys through Chrome's virtual authenticator), plus the guest demo build. API contract tests run the same scenarios against the real server and the demo's fake API, so the demo can't drift from the real rules. |
| **Planned** | **Link** and **Join**, so accounts can see or co-manage each other's People. Blended Compare coloring is deferred. See [`PHASES.md`](PHASES.md). |

## What it does

- **Interactive US map** — click a state to mark it as visited.
- **Family members** — add people (a name, a chosen color, and an optional profile picture) and track each person's visited states independently.
- **Visited counters** — "n/50 states" and "n/195 countries" badges next to each person (People page, and the matching Map/Compare views).
- **Compare view** — see two or more family members' maps side by side.
- **List view** — see all 50 states in a list, with each visited person's profile-picture icon shown next to the states they've been to.
- **World section** — a separate 🌍 World area for tracking countries (195: the UN member and observer states). Its **World Map** zooms to one continent at a time for marking countries (each country is labeled with its three-letter code, and tiny countries like Vatican City or Tuvalu get a clickable dot), **World Compare** shows people's world maps side by side on a shared continent view, and **World List** groups every country by continent. Country and state tracking are fully independent.
- **Installable PWA** — works and looks right on phone, tablet, and desktop, and can be installed like a native app.
- **Private accounts** — sign in with your Microsoft account. You see and manage only the People you own: nobody else can see them, their maps or their photos. Photos are shrunk to small avatars and served only to you.

### Accounts

- **Signing in:** anyone with a Microsoft account (personal, or work or school) can sign up. Signed out, you can see only the sign-in page and a short privacy page (`/privacy`) explaining what's stored.
- **"You":** on your first sign-in, a short welcome step adds you as your first Person (your name and a color). It's marked **You** on the People page and can't be deleted on its own. If you'd already added yourself as an ordinary Person, use **Set as me** on that Person. It becomes "You", and any states and countries on your old "You" are merged into it.
- **Up to 10 People** per account, yourself included.
- **Deleting your account:** **Delete account** in the account menu (your avatar, top right) permanently deletes your account and everything in it: your People, their visits and their photos. Signing in again starts fresh.

## How to use it

1. Sign in with Microsoft, then pick your name and color on the welcome step.
2. On **People**, add the other People you want to track, each with a name, a color, and (optionally) a profile picture.
3. Open **US**, pick a Person on the **Map** tab, and click a state or use **Edit state visits** to mark it. The state fills in with that Person's color.
4. Switch to the **Compare** tab to see two or more people's maps side by side.
5. Switch to the **List** tab to see every state at a glance, with icons showing who's visited each one.
6. Open **World**, pick a continent on the **Map** tab, and click a country or use **Edit country visits** to mark it. Switching between US and World keeps the same tab open.

## Tech stack

- **Frontend:** React + TypeScript (Vite), Tailwind CSS, installable as a PWA
- **Backend:** Node.js + TypeScript (Express), with sign-in through Microsoft, Google and GitHub (OAuth / OpenID Connect), and passkeys (WebAuthn), and server-side sessions
- **Database:** SQLite via Prisma
- **Hosting:** a Docker container (`Dockerfile`) on Voyager, a home server, behind a Cloudflare tunnel at `passport.bobbyjoecool.dev` (Azure App Service's free tier before v2.5.0); the guest demo on GitHub Pages (`npm run build:demo`, published by `.github/workflows/demo-pages.yml`)
- **Testing:** Vitest unit tests for the server, the shared package and the web app (React Testing Library), run with `npm test`; Playwright end-to-end tests of every user flow against local servers, run with `npm run test:e2e`

## Project structure & docs

Local development uses Node.js 24, the same major version as CI and Docker. Run `npm ci` and `npm run build` before running `npm test`. For browser tests, run `npx playwright install chromium` and `npm run test:e2e`. CI runs both suites on pushes to `main` and pull requests.

- [`PHASES.md`](PHASES.md) — the phased build plan from initial setup through v1.0.0 (US states), v2.0.0 (countries/world map) and v2.3.0 (login and accounts), with version numbers per phase
- [`CONTEXT.md`](CONTEXT.md) and [`docs/adr/`](docs/adr/) — the domain glossary (User, Person, Owner, Primary Person…) and the architecture decisions behind them
- [`docs/`](docs/) — one self-contained design spec per phase
- [SQLite migration history](apps/server/prisma/migrations/README.md) describes each checked-in migration and preserves its recorded checksum.
- [Voyager backup and restore](docs/Phase-13-Sign-In-Methods.md#step-9-back-up-the-data-folder) covers snapshots of SQLite and photos.
- [`CHANGELOG.md`](CHANGELOG.md) — what shipped in each version
- [`e2e/`](e2e/) — Playwright end-to-end tests, one spec per user flow, with a fake sign-in so they never reach Microsoft (plan: [`docs/test-plan.md`](docs/test-plan.md))
- `.claude/CLAUDE.md` — local, gitignored working instructions for Claude Code when developing this repo
- `DevNotes/` — local, gitignored working notes and logs (not part of the shipped app)

The root `package.json` defines workspace commands and the Node version. Each workspace manifest declares its dependencies and commands, and `package-lock.json` records the resolved versions. `.prettierrc.json` holds formatter settings, and `.claude/launch.json` defines the local editor launch profiles. These files use strict JSON.

## Roadmap

v1.0.0 shipped the US-states feature set; v2.0.0 added countries on a world map (Phases 8–11); v2.3.0 added Microsoft sign-in and private accounts (Phase 12); v2.4.0 adds a guest demo on GitHub Pages (Phase 14); v2.5.0 adds Google, GitHub and passkey sign-in and moves hosting to Voyager (Phase 13). Next up is **Link** and **Join**, so Users can see each other's People, or share in managing them as a Family. Blended/overlap coloring in Compare is still deliberately deferred. See [`PHASES.md`](PHASES.md).
