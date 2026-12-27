# Proposal

Closes #1044.

## Clarifications

Questions of the change, with the answers. "Engineer must look" (EML) marks what the engineer should check.

1. **EML.** Decided by the main agent on the engineer's delegation: the original file's bytes are never sent for a WebP, so the issue's first option (send the original unchanged) is out. Reason: the client-side re-encode exists to strip EXIF and other metadata. Undo: return the file from `prepareImage` for this case, with a metadata strip for WebP as a separate work.
2. Decided by the main agent on the engineer's delegation: among the remaining options, the simplest that keeps the image within the limit and is easiest to undo. Reason: a small change with no lasting effect. Undo: a later change may pick another option.
3. Decided by the main agent on the engineer's delegation: no new dependency. Reason: stop list, design rule C16. Undo: a new dependency needs the engineer's decision.
- A1. **EML.** Decided by the main agent on the engineer's delegation: keep the PNG; only when the PNG fallback of a WebP is over 10485760 bytes (10 MiB) re-encode it as JPEG at quality 0.85. Exactly 10485760 bytes stays PNG. Reason: no upload that works today changes, and no original bytes and no metadata are sent; the blob of the second encode goes through the existing type check and Exif strip. Undo: remove the condition. Rejected: always JPEG (every Safari WebP loses its transparency), a choice by content (needs this option on top), the original bytes (decision 1).
- A2. **EML.** Decided by the main agent on the engineer's delegation: white is painted under flattened transparency, for JPEG output only. Reason: JPEG has no transparency, an unpainted canvas comes out black and would hide dark drawings, and pictures sit on a white reading area. Consequence: a transparent WebP over the limit loses its transparency in Safari; before this change that upload failed. Undo: with A1.
- A3. Decided by the main agent on the engineer's delegation: no notice and no UI change. Reason: there is nothing for the user to act on. Undo: add a notice in a later change.
- A4. Decided by the main agent on the engineer's delegation: the threshold is a fixed constant 10485760 in `prepareImage.ts`. Reason: it mirrors the server's image limit (design.md names where that is defined). Undo: pass the limit in from the caller.
- A5. Decided by the main agent on the engineer's delegation: file no follow-up for a PNG picked by the user that is over the limit. Reason: outside this issue, and refused with an error as before; it is an observation in "Decisions to check". Undo: file the issue later.
- A6. **EML.** Decided by the main agent on the engineer's delegation: an observation only, no code change here. WebKit's own PNG output carries an `eXIf` chunk that the Exif strip does not touch; its contents were not decoded. Reason: existing behaviour on `main` (canvas output, not the original file's bytes), outside this issue. The engineer decides whether it needs an issue. Undo: file it.
- A7. Decided by the main agent on the engineer's delegation: R4-S3 and R4-S9 are modified, R4 is copied from `main` as it is, and R4-S11 is new; no existing test assertion changes, and two test stubs get one method (A9). Reason: only these state the PNG fallback. Undo: drop the delta with the code.
- A8. Decided by the main agent on the engineer's delegation: "UI design: none" with a `no shot:` line; the real Safari live-check items go into the PR "Live check" block as not done by agents. Reason: no pixel changes. Undo: add a full UI design section.
- A9. **EML.** Decided by the main agent on the engineer's delegation: `fillRect` is added to the two canvas stubs in `frontend/src/api/imports.test.ts` and `frontend/src/pages/ImportsPage.test.tsx`, assertions unchanged; the production call is not guarded to suit the stubs. Reason: the white fill also runs for a JPEG on the import path, and the stubs know only `drawImage`; it is an edit of test helpers, not a weaker check. These are import tests (Anton's area): one stub method each. Undo: with A2.
- A10. Decided by the main agent on the engineer's delegation: the critic's findings F2-F4 are fixed in the spec as each says (an opaque area stays, two more checks of the rule, a comment at the constant). Reason: each closes a gap in the proof or in the pointer to the server limit. Undo: drop those lines.

## Research

One angle (`frontend-researcher`: does the Safari claim hold, and which option). Conclusion: WebKit returns PNG when asked for WebP (measured in Playwright WebKit on macOS, not in Safari itself), and a photographic PNG of 2048 px can exceed 10 MiB. A JPEG at 0.85 stayed at 5.8 MB at most in the measurements; that it never passes 10 MiB is inferred, not proven.

## Why

Safari cannot encode WebP, so `prepareImage` gets a PNG there. A photographic WebP can then be over the 10 MB image limit and is refused with `FILE_TOO_LARGE`, which the user cannot act on.

## What Changes

- Where the browser cannot encode WebP and the PNG of a WebP is over 10485760 bytes, `prepareImage` encodes it again as JPEG at quality 0.85, white where it was transparent.
- Every other input and result stays as today. A result still over the limit is refused as today (web-media/R3).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-media`: R4 (requirement text, R4-S3, R4-S9) and the new scenario R4-S11. No ADDED requirement.

## Impact

`frontend/src/media/prepareImage.ts` and its Vitest and e2e tests. It applies to every host of `prepareImage` (teacher and student upload, student photos). The white fill also runs for a JPEG on the import path, so the canvas stubs in `frontend/src/api/imports.test.ts` and `frontend/src/pages/ImportsPage.test.tsx` get `fillRect` (A9). No API, backend or dependency change.

## Out of scope

- A PNG picked by the user that is over the limit (A5).
- The `eXIf` chunk in WebKit's PNG (A6).
- A notice about the JPEG or the lost transparency (A3).
- The import path, which prepares JPEG and PNG only.
