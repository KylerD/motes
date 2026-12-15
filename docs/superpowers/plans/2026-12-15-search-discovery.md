# Search discovery implementation plan

**Goal:** Give Motes three useful, crawlable entry points for reading, rainy work and winter study.

**Architecture:** Static HTML entries share the made page's design tokens and a small stylesheet. Vite builds each page independently of the player. Existing metadata helpers remain the source of the sitemap and production previews.

**Tech Stack:** TypeScript, Vite, static HTML/CSS, Vitest, Playwright and axe (existing dependencies only).

**Spec:** `docs/superpowers/specs/2026-12-15-search-discovery-design.md`

## Global constraints

- Audio stays opt-in; preserve preferences, clocks, privacy and existing disclosure wording.
- Existing artwork and typography; no new dependencies or unsupported benefit claims.
- Meaningful content and navigation work without JavaScript.
- No external messages or assumed indexing success.

## Review focus

- Production paths resolve to distinct pages, rather than Vite's SPA fallback.
- No-JavaScript visitors can read and follow the place links.
- Phone and short-screen navigation remains scrollable and keyboard accessible.
- Guide visits and place arrivals use existing privacy-aware measurement.
- Search metadata agrees with visible content, previews and sitemap paths.

## Task 1: Implement the entry pages

1. Extend `tests/pages.test.ts` for the three routes, metadata, crawlable navigation and matching place destinations; run and observe missing-page failures.
2. Add `listen/{reading,rainy-work,winter-study}/index.html`, shared `listen/listen.css` and `listen/listen.ts`. Update metadata, Vite entries and TypeScript coverage.
3. Add discovery links to `index.html` and `made/index.html`; improve place and home metadata, preserving player behavior.
4. Run unit tests and production build; update README, PRODUCT and DESIGN with the resulting behavior.

## Task 2: Verify discovery and handoff

1. Extend score coverage to all sitemap pages and static-page accessibility.
2. Check built pages without JavaScript, all local links, independent bundles, mobile/desktop accessibility and the app's place panel. Inspect rendered pages.
3. Run the relevant browser verification and existing score gates; record environmental limits accurately.
4. Check Google Search Console and Bing access separately. Request no new credentials or third-party access without need.
5. Obtain one fresh whole-change code review, resolve important findings, rerun affected checks and commit the reviewable branch.
