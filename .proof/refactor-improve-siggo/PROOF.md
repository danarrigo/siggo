## ✅ Proof

**Verification level:** 3 High risk - a database schema migration, concurrency logic, the sync cron path, and shared core code (dashboard, parsers) all changed.

### Tasks

| Task | Result |
| --- | --- |
| 1. Page loads never collect sources | ✅ Done. A stored snapshot missing a source is served (filtered) instead of triggering a refresh. With no snapshot, the existing cached public path is used, with no database write. |
| 2. Bounded-concurrency workspace reconciliation | ✅ Done. Up to 8 workspaces at a time. One user's failure no longer stops the others or the snapshot write. Failures are counted and logged. |
| 3. Workspace `version` column + optimistic concurrency | ✅ Done. Migration generated only (not run anywhere). All workspace writes now bump the version, and unknown fields are still kept. |
| 4. Cached snapshot read + trimmed client payload | ✅ Done. The read is cached under the `catalog` tag that `/api/sync` already clears. The client no longer receives source `retryAt` or Codabench crawl state. |
| 5. Split the dashboard | ✅ Done. 1,083 → about 570 lines, plus 4 hooks and 7 subcomponents. All the existing e2e tests passed straight after the split. |
| 6. Split the parsers | ✅ Done. One module per source plus shared helpers. `parsers.ts` is now a re-export barrel. The function bodies were checked to be identical to the originals. |
| 7. Rename `SIGNAL_E2E` → `SIGGO_E2E` | ✅ Done. Renamed in source, tests, Playwright config and docs, and removed from the legacy list in architecture.md. CI had no reference to it. |
| 8. Filters in the URL | ✅ Done. Reload, shared links and back/forward all restore the filters. Defaults are left out, and updates don't reload the server page. |
| 9. At-a-glance facts on every card | ✅ Done. Format · cost · prize · time left · registration, in a fixed order, wrapping compactly on mobile. |
| 10. Type explainer + effort label | ✅ Done. Card: a tooltip and a screen-reader line on the type, plus an effort label. Detail dialog: a "What this is" section. The logic is a pure, unit-tested function. |
| 11. Help me choose picker | ✅ Done. A 3-question dialog that drives URL params, with Reset in the dialog and in a summary line. Nothing is saved to the server or sent to AI. |
| 12. Compare tray | ✅ Done. A sticky bottom bar with removable titles. Compare turns on at 2 or more items. It works by keyboard, and the page and toast are pushed up so nothing is covered. |

### Tests

- ✅ Page loads serve a snapshot that lacks a source, without collecting or writing anything. With no snapshot they fall back to the cached public path. With no database they skip the DB entirely.
- ✅ The snapshot cache is tagged `catalog`. The client catalog leaves out unused fields and the crawl state.
- ✅ The concurrency helper never runs more than its limit, keeps results in order, isolates failures, and handles empty or invalid input.
- ✅ Refreshing 30 users while one fails: at most 8 run at once, the other 29 are saved, the snapshot is published, and the failure is logged.
- ✅ A tracking failure no longer blocks publishing (this updates an existing test that asserted the old behavior).
- ✅ The version check compares the version, not the JSON document. Each write bumps it, it retries on concurrent change, and it gives up after 4 attempts. Assistant reservations and visit marks also bump it.
- ✅ URL params round-trip correctly. Defaults produce a plain URL, and unknown values are ignored.
- ✅ Effort labels at the 3-day and 6-week boundaries, date-only weekends, missing or invalid dates showing "Duration unknown", at-a-glance facts that never invent unknowns, and the picker and goal mapping.
- ✅ E2E: filters restore after a reload, back/forward work, a shared URL opens the right view, and there are no full page reloads.
- ✅ E2E: the Help me choose flow (filters and ordering, URL, reload, Reset, accessibility scan, no API calls).
- ✅ E2E: the compare tray (pinned to the bottom, remove, enable at 2, keyboard Tab/Enter, focus returns, footer not covered).
- ✅ All existing unit and e2e tests still pass. One existing e2e test was changed because a reload now intentionally keeps the Saved progress filter.
- **New tests:** 6 unit files (`catalog-loading`, `concurrency`, `workspace-refresh`, `workspace-version`, `filter-params`, `choose`) and 3 e2e files (`url-filters`, `help-me-choose`, `compare-tray`).
- **Totals:** unit 242 passed / 0 failed. E2E 94 passed / 0 failed / 4 skipped (the skips are existing desktop-only collector tests).

### UI changes

| Screen | Before | After |
| --- | --- | --- |
| Card list, desktop | ![](https://github.com/danarrigo/siggo/blob/74887be8cf07fc5f6e66cfa85e18259fff32ed37/.proof/refactor-improve-siggo/before-desktop-list.png?raw=true) | ![](https://github.com/danarrigo/siggo/blob/74887be8cf07fc5f6e66cfa85e18259fff32ed37/.proof/refactor-improve-siggo/after-desktop-list.png?raw=true) |
| Card list, mobile | ![](https://github.com/danarrigo/siggo/blob/74887be8cf07fc5f6e66cfa85e18259fff32ed37/.proof/refactor-improve-siggo/before-mobile-list.png?raw=true) | ![](https://github.com/danarrigo/siggo/blob/74887be8cf07fc5f6e66cfa85e18259fff32ed37/.proof/refactor-improve-siggo/after-mobile-list.png?raw=true) |
| Detail dialog, desktop | ![](https://github.com/danarrigo/siggo/blob/74887be8cf07fc5f6e66cfa85e18259fff32ed37/.proof/refactor-improve-siggo/before-desktop-detail.png?raw=true) | ![](https://github.com/danarrigo/siggo/blob/74887be8cf07fc5f6e66cfa85e18259fff32ed37/.proof/refactor-improve-siggo/after-desktop-detail.png?raw=true) · [What this is](https://github.com/danarrigo/siggo/blob/74887be8cf07fc5f6e66cfa85e18259fff32ed37/.proof/refactor-improve-siggo/after-desktop-detail-what.png?raw=true) |
| Detail dialog, mobile | ![](https://github.com/danarrigo/siggo/blob/74887be8cf07fc5f6e66cfa85e18259fff32ed37/.proof/refactor-improve-siggo/before-mobile-detail.png?raw=true) | ![](https://github.com/danarrigo/siggo/blob/74887be8cf07fc5f6e66cfa85e18259fff32ed37/.proof/refactor-improve-siggo/after-mobile-detail.png?raw=true) · [What this is](https://github.com/danarrigo/siggo/blob/74887be8cf07fc5f6e66cfa85e18259fff32ed37/.proof/refactor-improve-siggo/after-mobile-detail-what.png?raw=true) |
| Help me choose, desktop | None (new feature) | ![](https://github.com/danarrigo/siggo/blob/74887be8cf07fc5f6e66cfa85e18259fff32ed37/.proof/refactor-improve-siggo/after-desktop-help.png?raw=true) · [applied](https://github.com/danarrigo/siggo/blob/74887be8cf07fc5f6e66cfa85e18259fff32ed37/.proof/refactor-improve-siggo/after-desktop-help-applied.png?raw=true) |
| Help me choose, mobile | None (new feature) | ![](https://github.com/danarrigo/siggo/blob/74887be8cf07fc5f6e66cfa85e18259fff32ed37/.proof/refactor-improve-siggo/after-mobile-help.png?raw=true) · [applied](https://github.com/danarrigo/siggo/blob/74887be8cf07fc5f6e66cfa85e18259fff32ed37/.proof/refactor-improve-siggo/after-mobile-help-applied.png?raw=true) |
| Compare tray, desktop | ![](https://github.com/danarrigo/siggo/blob/74887be8cf07fc5f6e66cfa85e18259fff32ed37/.proof/refactor-improve-siggo/before-desktop-compare.png?raw=true) | ![](https://github.com/danarrigo/siggo/blob/74887be8cf07fc5f6e66cfa85e18259fff32ed37/.proof/refactor-improve-siggo/after-desktop-compare.png?raw=true) |
| Compare tray, mobile | ![](https://github.com/danarrigo/siggo/blob/74887be8cf07fc5f6e66cfa85e18259fff32ed37/.proof/refactor-improve-siggo/before-mobile-compare.png?raw=true) | ![](https://github.com/danarrigo/siggo/blob/74887be8cf07fc5f6e66cfa85e18259fff32ed37/.proof/refactor-improve-siggo/after-mobile-compare.png?raw=true) |

- **Card list:** each card gains a facts line and an effort label next to the type. The old separate format text and "Registration closed" badge are folded into the facts line. "Help me choose" sits in the filter toolbar.
- **Detail dialog:** a new "What this is" section explains the type and the effort, and says how the effort was estimated.
- **Help me choose:** a new dialog. Once applied, a "Picked for you" summary appears with "Reset choices".
- **Compare tray:** it moved from a bar near the top to a sticky bottom tray. On mobile the titles sit on one scrolling row.
- Recordings: none. The interactive flows are covered by the e2e tests above instead.

### Checks

| Check | Command | Result |
| --- | --- | --- |
| Format | `npm run format:check` | ✅ |
| Lint | `npm run lint` | ✅ |
| Typecheck | `npm run typecheck` | ✅ |
| Unit | `npm test` | ✅ 242 passed |
| Browser install | `npx playwright install --with-deps chromium` | ❌ The download was blocked by the sandbox network policy. The preinstalled Chromium was linked in locally instead (no repo change). |
| E2E | `npm run test:e2e` | ✅ 94 passed, 4 skipped |
| Build | `npm run build` | ✅ |

### Files changed

- `src/lib/server.ts`: cached snapshot read for page loads, no refresh on page requests, bounded and isolated reconciliation, and version-based writes.
- `src/lib/concurrency.ts`: new helper that runs tasks with a concurrency limit and settles each one.
- `src/db/schema.ts`, `drizzle/0001_talented_wild_child.sql`, `drizzle/meta/*`: the `version` column and its generated migration.
- `src/lib/model.ts`, `src/app/page.tsx`: `clientCatalog` trims what the browser receives. Also the env rename.
- `src/lib/sources/parsers.ts`, `src/lib/sources/parsers/*.ts`: the per-source parser split.
- `src/components/dashboard.tsx`, `src/components/directory/*`: the hooks and subcomponents, the URL-backed filters and the picker.
- `src/lib/filter-params.ts`: reads and writes the filter URL params.
- `src/lib/choose.ts`: type explainers, effort, at-a-glance facts and the picker/goal mapping.
- `src/components/competition-card.tsx`, `detail-dialog.tsx`, `comparison.tsx`, `comparison.css`, `src/app/globals.css`: card facts, "What this is", and the bottom tray.
- `playwright.config.ts`, `tests/unit/*`, `tests/e2e/*`, `docs/development.md`, `docs/architecture.md`: the env rename and the new and updated tests.

### Check it yourself

1. Check out `refactor/improve-siggo` and run `npm ci`, then `npm run fixtures`, then `SIGGO_E2E=1 npm run dev`. Open `/`. Every card should show a line like "Online · Cost unknown · $25,000 · 14 days left · Registration unknown".
2. Click "Hackathons" and type in search. The address bar should show `?q=…&type=hackathon`. Reload and the filters stay. Press Back and they step back.
3. Click "Help me choose", pick Few weeks, Online and Build a portfolio project, then click Show matches. Hackathons should come first, the URL should gain `effort=weeks&format=online&goal=portfolio`, and "Reset choices" should bring back the plain `/`.
4. Click Compare on two cards. A bar should appear at the bottom of the screen. Tab to "Compare (2)" and press Enter, and the comparison opens.
5. Open a card. The "What this is" section should explain the type and the effort.

### Not verified & risks

- **Migration not applied anywhere.** As instructed, it was only generated. Deploy order matters: run `db:migrate` before deploying this code, because the new code reads and writes `version` and will fail without the column. During a rolling deploy, an older instance's writes don't bump `version`, so a newer instance could briefly overwrite one of them.
- **Behavior change from requirement 2:** a refresh now publishes the new snapshot even if some users' saved-item tracking failed. Before, it aborted so it could retry safely. For a user whose tracking failed, a saved listing that disappears in that same refresh can lose its last-known details (its older saved snapshot and notes are kept). `docs/architecture.md` still describes the old behavior; I didn't edit it because docs were out of scope beyond item 7.
- **Cache size:** the snapshot is now cached with `unstable_cache`, like the existing public catalog. Very large catalogs may go over a hosting provider's data-cache item limit (Vercel's is about 2 MB). Crawl state is left out of the cached copy to keep it smaller. Not measured against production data.
- No real Postgres, OAuth, cron run or production deployment was used. The database paths are covered by unit tests with mocks and compiled SQL only.
- CI was not run (no PR). Screenshots and e2e use fictional fixture data.
- Playwright's browser install was blocked here (see Checks).
- The `impeccable` skill was not available, so the styling follows the existing CSS conventions by hand.

### Decisions & assumptions

- **Picker mapping:** time filters by effort label, and listings with unknown dates are hidden while a time is chosen (the dialog says so). Hybrid counts as both online and in person. The goal only reorders, never hides: prize puts listings with a published prize first, learning puts ML/Data and Research first, portfolio puts Hackathons first. Goal has no "any" option, so leaving it unanswered means no preference.
- **URL design:** filters live in React state, mirrored to the URL with shallow `pushState`, or `replaceState` while typing so each keystroke doesn't add a history entry. Back/forward is re-read from the URL. I chose this because URL-only state made the controlled inputs lag. A sort is only written to the URL when it differs from the view's default.
- **Effort:** measured from the opening date to the first of submission, challenge or event end. Unverified provider cutoffs are not used. Date-only values cover the whole calendar day. Weekend is up to 3 days, few weeks up to 42 days, longer is multi-month.
- **Time left:** date-only deadlines show "~N days left", because their timezone is unknown.
- **Compare tray:** it stays in the same place in the reading order (near the top) so keyboard focus behaves as before, even though it now sits at the bottom of the screen.
- **Client payload:** competitions are sent whole, because saved snapshots are validated against the full schema. Only unused source fields and crawl state are dropped.
- **Proof links** point to the commit that added the screenshots (`74887be`). PROOF.md itself is committed right after it, because a commit can't link to its own SHA.

### Links

- Branch: `refactor/improve-siggo`
- Screenshot commit: `74887be8cf07fc5f6e66cfa85e18259fff32ed37`
- PR: none, not opened
- CI: not run
