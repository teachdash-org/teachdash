# Say that an imported file will be deleted, not that it was

## Why

In English the list of imports and the import viewer say "Deleted on January 9, 2027" about a removal that is still to come (#1166). The text must speak about the future.

## Clarifications

Unattended run. The sources are `.agents/reports/ui-import-expires-text/clarify.md` and `frontend-researcher-1.md`. Every item below is decided by the main agent on the engineer's delegation.

- **D1** `imports.list.expires` in `frontend/src/i18n/en.json` becomes "Will be deleted on {{date}}" (the issue's own example; it matches the Russian text). Options not taken: "Deletes on" (short, odd for a file), "Expires on" (repeats the column header and does not say that the file goes away). Undo: one string. `ru.json` stays.
- **D2** The key is used in two places only: a cell of `ImportsPage.tsx` (rows of every status: processing, ready, failed) and the header line of `ImportPage.tsx`. One text for all statuses; the researcher confirms that a failed and a processing import are removed at that date too.
- **D3** Other texts: a search of `en.json` for "deleted" and "expire" found no other text with this fault. "Files are deleted after 14 days." is a rule in the present tense and stays; "File deleted." and "It may have been deleted or it expired." are about the past and are right; the column header "Expires" stays.
- **D4** Spec: MODIFIED `web-import` R2 and R3, copied whole from `main`; only the quoted text in R2-S1 and R3-S1 changes, to "Will be deleted on <date>". No new requirement or scenario, no new scenario ID. The Purpose does not change.
- **D5** Tests: `ImportsPage.test.tsx` [web-import/R2-S1] and `ImportPage.test.tsx` [web-import/R3-S1] build the expected text from `en.json`, so they pass with any text. Each gets an added assertion with the English text written out as a literal ("Will be deleted on " plus the date) and keeps every assertion it has. Shown to fail with the old string. This edits two existing tests and weakens nothing.
- **D6** Flow: the `frontend-researcher` runs ("A change touching `frontend/src` always gets at least one frontend-researcher at Clarify", workflow step 2). `UI design: none` is only for a change with no rendered UI change, and this text is rendered, so there is a short "UI design" section and a final shot set of the two places. No tests gate (frontend-only).
- **D7** No open PR changes `web-import` or the import pages (checked 2026-12-27 on #1324, #1326, #1333, #1336, #1347, #1349, #1350, #1351; #1324 and #1350 touch `en.json` in other sections). Checked again before the spec gate.

After `frontend-researcher-1`:

- **D8** The two-line expiry cell of the desktop list is accepted (Russian wraps there already; row height and columns stay).
- **D9** The passive form stays: the system deletes.
- **D10** The English literal in the R2-S1 test applies to the `en` run only.
- **D11** Shots: list and viewer, `en`, a long date, plus one "before" crop of a list row.
- **D12** Not filed: a file is removed up to about a day after the shown date (cleanup at 03:30 UTC); older than this change and the same in Russian.

## Research

One angle: does "Will be deleted on {{date}}" work in the two places where it is shown? `frontend-researcher-1`: it fits with no layout, component or token change and is true for all three statuses; the only visible effect is that the list's expiry cell takes two lines on desktop without growing the row. No other text of the import pages has the same fault. Widths were measured on hand-built markup, not in the running app.

## What Changes

- The English text of an import's expiry, in the list and in the viewer, becomes "Will be deleted on <date>".
- The two tests of these places also assert the English text as a literal.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-import`: the quoted text in R2-S1 and R3-S1. No requirement text and no scenario ID changes.

## Out of scope

- The Russian text, the column header "Expires" and the other texts of D3.
- Any layout, component or token change, the expiry column's width included.
- When the cleanup removes a file (D12).

## Impact

`frontend/src/i18n/en.json` (one string), `frontend/src/pages/ImportsPage.test.tsx`, `frontend/src/pages/ImportPage.test.tsx`. No backend, API, database, dependency or deployment change.
