# Design: e2e-flakes-proven

Paths are under `frontend/`. Causes and numbers: proposal.md, D7 and D8.

## A. `titleOffset` (`e2e/publicFrame.spec.ts`)

The race: `SetPasswordPage` gives the focus back to the button in a passive effect
(`restoreFocus`, `src/ui/useFieldErrors.ts`) after the alert is shown. WebKit then scrolls the
400 px high window, between the two `boundingBox` calls.

The fix: the heading locator runs one `evaluate`, with the banner passed in as an element handle;
both `getBoundingClientRect` calls happen there. Getting the handle reads no position. The helper
still asserts that title and band have a box (both of non-zero width and height), with the message
"the element has a box" (D12). The return value (title top minus band bottom) and the callers stay
as they are; no other assertion changes.

## C. `realLesson` (`e2e/parts.spec.ts`)

The race: each part loads its items by itself; an answer that lands during a click changes the
height of a "Loading..." row and moves the buttons below it.

The fix: after "Add part" is visible, the list of parts has as many buttons named exactly
`en.items.add` as there are `partTitles` (`toHaveCount`).

## Rejected

- Scroll to the top before the read: the late focus can still scroll between the two reads.
- `stableBox`: still two reads.
- Click again when no dialog opens: hides the cause.
- Wait only in R12-S3: the other callers have the same race (D9).

## Proof (temporary, never committed)

The old versions are run first. Then the same orders run against the edited helpers in the real
spec files, with temporary test code added there and removed afterwards, not against copies.

- A, 1280x400 and 360x400: React's scheduler messages are held from the alert. A temporary line
  in the helper releases them after its first round trip (old: the band box; new: the banner
  handle). Old: wrong offset. New: the login page's offset, also with the effects still held and
  after the release.
- C: the items answers are held in the page and let go 1 ms after the pointer reaches "Delete:
  Dialogues", then the test's unmodified click. The new helper waits for the items before the
  pointer moves, so the gate also opens 1500 ms after the answer arrived. The same script, with
  this fallback, runs on the old helper: lost click there, open dialog with the new one.

## Risks

- A forced order does not show that the CI failures had no other cause; a later failure of these
  tests is recorded on #817.
- R10-S5 waits for 20 item lists within the default expect timeout. The targeted runs check it;
  the timeout is not raised.
