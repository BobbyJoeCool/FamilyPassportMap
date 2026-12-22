# FamilyPassportMap — Phase Plan

This is the build plan and version tracker for FamilyPassportMap. Each phase after initial setup ships as a `0.x.0` release; once every phase below is built and stabilized, that stabilization pass ships as `1.0.0`. The post-v1.0 World round (Phases 8–11) follows the same pattern one level up: each phase ships as `1.x.0`, and its stabilization pass ships as `2.0.0`.

Each phase has a matching self-contained design spec in [`docs/`](docs/) — written so it can be handed to a fresh Claude Desktop session with **no repo access** and still make sense. Every spec doc opens with the decisions it inherits from earlier phases and closes with the decisions the next phase must inherit from it.

| Phase | Version | Name | Spec doc | Status |
|---|---|---|---|---|
| 0 | — (pre-release) | Environment & Tech Stack Setup | [docs/Phase-0-Environment-Setup.md](docs/Phase-0-Environment-Setup.md) | **Complete** |
| 1 | v0.1.0 | Data Layer & People Management | [docs/Phase-1-Data-Layer-People.md](docs/Phase-1-Data-Layer-People.md) | **Complete** |
| 2 | v0.2.0 | Interactive Map (Single-Person View) | [docs/Phase-2-Interactive-Map.md](docs/Phase-2-Interactive-Map.md) | **Complete** |
| 3 | v0.3.0 | Compare View (Side-by-Side) | [docs/Phase-3-Compare-View.md](docs/Phase-3-Compare-View.md) | **Complete** |
| 4 | v0.4.0 | List View | [docs/Phase-4-List-View.md](docs/Phase-4-List-View.md) | **Complete** |
| 5 | v0.5.0 | Responsive Design & PWA Packaging | [docs/Phase-5-Responsive-PWA.md](docs/Phase-5-Responsive-PWA.md) | **Complete** |
| 6 | v0.6.0 | Azure Deployment Pipeline | [docs/Phase-6-Azure-Deployment.md](docs/Phase-6-Azure-Deployment.md) | **Complete** |
| 7 | v0.7.0 | Polish, Validation & Hardening | [docs/Phase-7-Polish-Hardening.md](docs/Phase-7-Polish-Hardening.md) | **Complete** |
| — | **v1.0.0** | **Official Release** | (no separate spec doc — a stabilization pass over Phase 7's output) | **Complete** |
| — | v1.1.0 | Visited-State Counter | (no spec doc — small, self-contained addition, by explicit agreement with the user) | **Complete (v1.1.0 shipped)** |

## Post-v1.0 round: World Map & Countries (→ v2.0.0)

A second, parallel tracking system — countries visited, on a world map zoomed one continent at a time — mirroring the US Map/Compare/List experience as its own independent "World" section. Design rationale and the decisions behind it: [`DevNotes/Plans/v2.0-World-Map-Countries.md`](DevNotes/Plans/v2.0-World-Map-Countries.md) (approved 2026-09-16). Each phase below still gets its own self-contained spec doc, per the versioning convention's rule for larger scope.

| Phase | Version | Name | Spec doc | Status |
|---|---|---|---|---|
| 8 | v1.2.0 | World Data Layer & Countries API | [docs/Phase-8-World-Data-Layer.md](docs/Phase-8-World-Data-Layer.md) | **Complete (v1.2.0 shipped)** |
| 9 | v1.3.0 | World Map (continent zoom) | [docs/Phase-9-World-Map.md](docs/Phase-9-World-Map.md) | **Complete (v1.3.0 shipped)** |
| 10 | v1.4.0 | World Compare & World List | [docs/Phase-10-World-Compare-List.md](docs/Phase-10-World-Compare-List.md) | **Complete (v1.4.0 shipped)** |
| 11 | v1.5.0 | World Polish & Hardening | [docs/Phase-11-World-Polish-Hardening.md](docs/Phase-11-World-Polish-Hardening.md) | **Complete (v1.5.0 shipped)** |
| — | **v2.0.0** | **World Release** | (no separate spec doc — a stabilization pass over Phase 11's output) | **Complete** |
| — | v2.1.0 | Map Legibility: darker borders + country codes | (no spec doc — small, self-contained addition; details in `CHANGELOG.md`) | **Complete (v2.1.0 shipped)** |
| — | v2.2.0 | Navigation: People / US / World with shared sub-tabs | (no spec doc — small, self-contained change by agreement with the user; details in `CHANGELOG.md`. Supersedes the nav described in Phases 9–10: `WorldTabs` became the shared `SectionTabs`, and US pages moved to `/us/*`) | **Complete (v2.2.0 shipped)** |

## Post-v2.0: Accounts

Login, per-User data, and (later) Link/Join between Users. Domain terms are in [`CONTEXT.md`](CONTEXT.md); ownership model in [ADR 0002](docs/adr/0002-people-have-one-owner-families-group-users.md). Per [ADR 0001](docs/adr/0001-specs-in-documentation-tickets-in-github.md), each phase's spec lives in `docs/` and its implementation tickets are GitHub issues linked from the spec.

| Phase | Version | Name | Spec doc | Status |
|---|---|---|---|---|
| 12 | v2.3.0 | Login & Accounts (Microsoft sign-in, Primary Person, per-User data) | [docs/Phase-12-Login-Accounts.md](docs/Phase-12-Login-Accounts.md) (tickets: [#1–#13](https://github.com/BobbyJoeCool/FamilyPassportMap/issues)) | **Complete (v2.3.0 shipped)**. All tickets built, the automated tests pass, and the manual local checklist passed (2026-10-25). Sign-in was switched from Google to Microsoft mid-phase (#13). |
| 13 | v2.5.0 | Sign-in Methods and Move to Voyager (Microsoft, Google, GitHub and passkeys; add and remove methods from the account menu; hosting moves from Azure to Voyager at `passport.bobbyjoecool.dev`) | [docs/Phase-13-Sign-In-Methods.md](docs/Phase-13-Sign-In-Methods.md) (tickets: [#27–#34, #37](https://github.com/BobbyJoeCool/FamilyPassportMap/issues/27); email codes (#30) were built, then removed before release) | **Complete (v2.5.0 shipped)**. Merged 2026-11-20 (#38); live on Voyager at `passport.bobbyjoecool.dev` since 2026-11-21, with the Azure deploy workflow disabled. |
| 14 | v2.4.0 | Guest Demo on GitHub Pages (in-browser copy with a made-up family, resets on reload) | [docs/Phase-14-Guest-Demo.md](docs/Phase-14-Guest-Demo.md) (tickets: [#20–#25](https://github.com/BobbyJoeCool/FamilyPassportMap/issues/20)) | **Complete (v2.4.0 shipped)**. Merged 2026-11-20 (#26); the demo is published on GitHub Pages. Built before Phase 13, so it takes v2.4.0 and Phase 13 moves to v2.5.0. |

Phase 13 includes the move from Azure to Voyager (its spec has the runbook), so every sign-in callback and the passkey domain are registered once, for `passport.bobbyjoecool.dev`.

Maintenance releases with no phase of their own:

| Version | Name | Status |
|---|---|---|
| v2.6.0 | Review fixes (visit saves scoped to the selected Person, photo file cleanup, passkey request limit, sign-in method safeguards, keyboard map editing, Docker image and backup script) and the new app icon | Built 2026-12-21; see `CHANGELOG.md`. |
| v2.6.1 | Code documentation (doc comments on every first-party module and function, no behavior change) | Built 2026-12-21; see `CHANGELOG.md`. |

## Versioning convention

- **Phase 0** is environment/tooling setup only — no user-facing behavior, so it doesn't get its own `0.x.0` tag.
- **Phases 1–7** each ship as `0.<phase>.0` when their acceptance criteria are met.
- **v1.0.0** is not a new phase — it's the point where Phase 7's output has been walked through end-to-end, every spec doc matches what was actually built, and nothing new is being added. No new features get designed under the `1.0.0` label; a `1.1.0`+ would start a new round of phase docs for post-v1 scope (countries/world map, auth, blended compare view, etc.).
- **Phases 8–11** (the World round) each ship as `1.<phase − 6>.0` (v1.2.0–v1.5.0), and **v2.0.0** is their stabilization pass, same rules as v1.0.0.
- Not every post-v1.0 addition needs a full Phase-N spec doc — a small, self-contained feature (like the v1.1.0 state counter) can skip straight to a Version/Name/Status row here if the user agrees. Larger scope (countries/world map, auth, blended compare) should still get a proper spec doc in `docs/` before it's built.

## Explicitly out of scope for v1.0.0

These came up during initial design and were deliberately deferred, not forgotten:
- Countries / world map support — **no longer deferred**: picked up as the post-v1.0 round above, starting with Phase 8
- Login / authentication / multi-household accounts — **no longer deferred**: picked up as Phase 12 (v2.3.0). Link/Join between Users comes in a later phase.
- Blended/overlap coloring in Compare view (v1 renders separate maps side by side)
- Native desktop packaging (Electron) — v1 is a responsive, installable PWA hosted on a server instead (Azure until v2.5.0, now Voyager)

## Status legend

`Not started` → `In progress` → `Built, pending verification` → `Complete (vX.X.0 shipped)`
