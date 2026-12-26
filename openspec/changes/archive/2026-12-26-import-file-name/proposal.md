## Clarifications

Asked and answered unattended: every decision below was taken by the main agent (M) or the orchestrator (O) on
the engineer's delegation. The "Decisions" of #1283, written by the engineer, stand.

### Checks against main (7667185d9), 2026-12-26

- R33 is free in `content-import` (highest on main: R22; others are reserved by open issues: #1220 R20-R21,
  #1231 R23, #1226 R24-R25, #1234 R31-R32).
- The issue says MODIFIED R3. On main R3 is the deletion of an import. The responses are in R1 (upload), R2 (list,
  single import) and R4 (exact properties of a PDF import). So MODIFIED: R1, R2 and R4.
- Open PRs #1299 and #1301-#1306 touched neither `content-import`, the import code nor a migration above V54.
  PR #1301 changes `application.properties` too (same file only). The next migration is V55.

### Research (one angle, `researcher-1`: how the file name arrives over HTTP)

- Cyrillic, emoji and right-to-left names arrive exactly.
- Tomcat's limit of a multipart part header is 512 bytes by default, so a long name is refused today with a wrong
  413 `FILE_TOO_LARGE`.
- Browsers send `"`, CR and LF in a name as `%22`, `%0D` and `%0A`.
- The web app sends the fixed name `upload` for every import.
- The existing test of `content-import/R1-S6` sends its Cyrillic name as question marks, so it proves nothing.

### Decisions

- D1 (O). A character is a Unicode code point, as PostgreSQL counts `varchar(200)`. A cut never splits a surrogate
  pair. It may split a sequence of several code points, such as an emoji joined with ZWJ: accepted.
- D2 (O). Order of cleaning: decode the browser escapes (D8); take the text after the last `/` or `\`; remove
  control characters (category Cc), U+2028, U+2029 and lone surrogates; NFC; trim Unicode white space at both ends;
  cut (D3); if nothing visible is left (empty, or only white space and format characters such as ZWSP or RLM), null.
- D3 (O). The extension is the last `.` that is not the first character, plus 1 to 10 letters or digits up to the
  end. In a name above 200 the base is cut so that base and extension are at most 200, and white space at the end of
  the cut base is dropped. Without such an extension: a plain cut, trimmed again. No ellipsis.
- D4 (O). Direction and format characters (RLM, LRM, bidi marks, ZWJ) inside a name are kept: right-to-left names
  and emoji need them. `Normalize.name` strips them and is not reused. Only the owner sees the name; #1287 escapes
  and isolates it.
- D5 (O). HTML is stored and returned as text; the backend neither escapes nor removes it.
- D6 (O). The name is in no log line, error body or storage key, and `ImportFile` does not print it in `toString`.
- D7 (issue). Existing imports: null, no backfill. The name goes away with the row on delete and on retention. Two
  files with one name are two imports with that name.
- D8 (M). Exactly `%22`, `%0D` and `%0A` are decoded, once, before the rest; no other percent sequence is. A name
  that really contains such a sequence is changed too: accepted.
- D9 (M). `server.tomcat.max-part-header-size=8KB` (default 512 B). It covers every multipart route, so long names
  of media and answer uploads pass too; nothing else changes for them. Above 8 KB the answer stays the 413 of today,
  with no row and no file; no file system gives such a name.
- D10 (M). A NUL in the header or an invalid `filename*` stays 400 `MALFORMED_REQUEST`: that is malformed HTTP, not
  a refused name (widened by D16). A part `file` without a file name is not a file for Spring: 400 `REQUIRED` as
  today, so the issue's "missing: null" is reached only by an empty name.
- D11 (M). MODIFIED: `content-import` R1, R2 and R4, not R3 as the issue says.
- D12 (M). The test of `content-import/R1-S6` is fixed to send real Cyrillic. Its THEN changes as #1283 demands:
  the name is in `fileName` and in the column `file_name`, and in no other column nor in the storage key. The key
  and id assertions stay.
- D13 (M). The web app sends the name `upload` for every import (`web-import` R1-S6). This stays out of this backend
  change and goes into #1227 (commented there). The backend does not treat `upload` in a special way. Until #1227 is
  merged, web uploads are stored as `upload`, and they stay so.
- D14 (O). The UTF-8 test upload is an own helper; the existing `TestClient.postMultipart` does not change for other
  tests.
- D15 (O). One pure static cleaning function, called where the upload builds the row. Nothing is built for #1226 or
  #1234.
- D16 (M). A malformed part header is 400 `MALFORMED_REQUEST` with no row and no file. This includes a name that
  Spring cannot decode: a NUL, a bad `filename*`, a plain name that looks like an RFC 2047 encoded word with an
  unknown charset. A valid encoded word is stored decoded. A small deviation from the issue's "an upload is never
  refused for its name".
- D17 (M). Null for a name of only white space and format characters (category Cf). A name of other characters that
  show nothing (U+3164, U+2800, a lone combining mark) is stored as it is.
- D18 (M). The name may arrive as `filename`, `filename*` (wins when both are there) or an encoded word; the
  cleaning is the same for all.
- D19 (M). F2: R33-S8 also gets the name U+200F, space, U+200F, expected null: the rule "only white space and format
  characters" already says it, no test showed it. Tests gate re-approved for it.

### Superseded earlier decisions (for "Engineer must look")

- #439, decisions of the engineer: "no file name stored" (archive `import-upload`, proposal item 4). #1283, written
  later by the engineer, asks to store it.
- `web-import` R1-S6, "no request carries the file's own name": in `ui-import-upload` it is a design choice of the
  agents (design.md, "The result is always a plain Blob") that follows the #439 decision; no engineer decision on it
  is recorded in that proposal or in #501. #1283 and #1287 both need the real name. Changed in #1227, not here.

### Also for "Engineer must look"

- Changed test: `content-import/R1-S6` (D12); its title becomes "The key holds no upload name or teacher id, and the
  name is only in fileName and file_name".
- Deviation from the issue (D16): a name that cannot be decoded refuses the upload with 400 `MALFORMED_REQUEST`.
- R33-S12 and R33-S13 keep behaviour of today, so their tests are green in pass 1; each is proven by a break.

## Why

A teacher could not find an uploaded file again (team test call, 2026-12-26): the list of imports shows date, type,
pages and status, but no name, because the backend does not store it (#1283).

## What Changes

- The upload stores the cleaned name of its file in the new column `import_files.file_name` (migration V55).
- The upload, list and single-import responses return it as `fileName`, string or null. Existing imports: null.
- A long name no longer refuses an upload: the limit of a multipart part header grows from 512 B to 8 KB, for every
  multipart route.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `content-import`: ADDED R33 (file name); MODIFIED R1, R2 and R4 (the exact properties of the responses, and
  R1-S6). The Purpose gains the name at the archive.

## Out of Scope

- The UI, and sending the real name from the web app (#1227), showing it (#1287).
- Renaming an import; backfill of existing imports.
- An import made of several photos (#1234, which keeps the name of the first one).

## Impact

- Backend only, one PR: the import upload, repository, record and two response DTOs, one migration, one property.
- API: one more property in three responses. The web app's parsers ignore it.
- No new dependency, variable or secret; no deployment step beyond Flyway.
