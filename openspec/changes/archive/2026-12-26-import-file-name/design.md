## Context

See proposal.md. `ImportService.upload` builds an `ImportFile` for an image and for a PDF; `ImportFileRepository`
inserts it (two statements with listed columns) and reads it with `*`. `ImportController` builds
`ImportSummaryResponse` (upload, list) and `ImportDetailResponse`. The job payload holds only the import id, and
drafts and crops copy nothing from the row, so the name goes nowhere else.

## Goals / Non-Goals

**Goals:** keep a cleaned file name per import and return it; no upload refused for a name a file system can give,
except one that Spring cannot decode (400 `MALFORMED_REQUEST`, D16).

**Non-Goals:** see "What is not done" below.

## Decisions

### One pure function

`ImportFileName.clean(String)` in `imports.domain`, static, returns the name or null. `ImportService.upload` calls
it once with `MultipartFile.getOriginalFilename()` and hands the result to both paths (D15).

The name has three input forms (D18): `filename`, `filename*` (wins when both are there) and an RFC 2047 encoded
word in `filename`. Spring decodes each before `getOriginalFilename()` returns, so the steps are the same for all. A
header it cannot decode (NUL, a bad `filename*`, an encoded word with an unknown charset) stays 400
`MALFORMED_REQUEST` (D16). The steps, in order:

1. null in, null out.
2. Replace `%22`, `%0D` and `%0A` by `"`, CR and LF in one pass over the input, so that a replacement is never read
   again. Upper case only, as browsers write them (D8).
3. Keep the text after the last `/` or `\`.
4. Remove every code point of category Cc, U+2028, U+2029 and every unpaired surrogate. A lone surrogate cannot
   arrive over HTTP (a bad UTF-8 sequence becomes U+FFFD); the step only keeps such a string out of the database.
5. NFC (`java.text.Normalizer`).
6. Trim Unicode white space at both ends, by code point, with `Character.isSpaceChar` (after step 4 no other white
   space is left). `String.strip` is not used: it keeps U+00A0.
7. If longer than 200 code points: the extension is the last `.` that is not the first character plus 1 to 10
   letters or digits (`Character.isLetterOrDigit`, by code point) up to the end. With one, cut the base to 200 minus
   the extension's length, drop white space at its end and append the extension. Without one, cut to 200 and trim
   again. Cuts use `offsetByCodePoints`.
8. If every code point left is white space or of category Cf (or none is left), return null. Other characters that
   show nothing (U+3164, U+2800, a lone combining mark) are kept (D17).

`Normalize.name` is not reused: it strips format characters at the ends, which right-to-left names and emoji need
(D4). Nothing escapes HTML (D5).

### Storage and responses

- Migration `V55__import_file_name.sql`: `alter table import_files add column file_name varchar(200);`, nullable, no
  backfill, with a comment on what it holds. `varchar(200)` counts code points, as step 7 does. The number is
  compared with `origin/main` again before the code gate and before the merge.
- `ImportFile` gets the component `fileName`; the row mapper reads it, `insert` and `insertProcessing` write it.
  The name is a column of the row, so delete and retention remove it with no new code (D7).
- `ImportFile` overrides `toString` and leaves `fileName` out (D6). No log call gets the name; the data source
  already hides row values in database errors (`logServerErrorDetail=false`).
- `ImportSummaryResponse` and `ImportDetailResponse` get `fileName`, always present, null included (no
  `@JsonInclude`).

### Header limit

`server.tomcat.max-part-header-size=8KB` in `application.properties`, with a comment. A 512 B header holds about
200 Cyrillic letters, fewer than many file systems allow. The limit is global: media and answer uploads accept long
names too and change in nothing else. Tomcat holds at most this much per part, and the number of parts is bounded.
Above 8 KB the answer stays the 413 `FILE_TOO_LARGE` of today (D9). Caddy limits only the body and needs no change.
Alternatives: 2 KB does not hold a name of 2000 letters; unlimited (-1) removes a bound.

### Test transport

- The header limit works only in a real server, so the tests use the real port of `ApiTest`.
- RestAssured sends non-ASCII names as question marks. An own `TestClient` helper sends the part in UTF-8 (D14).
- Names that RestAssured would escape or cannot send (backslash, quote, control characters, NUL, `filename*`, an
  encoded word, a part with no `filename`, an empty one) go in a hand-built `byte[]` body with an own boundary.
- The test profile limits a multipart request to 2500 bytes, which a long header alone passes. The long-name tests
  (R33-S11, S12) sit in their own class that raises `spring.servlet.multipart.max-file-size` and
  `max-request-size`, so that only the header limit is measured.
- The test profile holds 3 imports and 5000 bytes per teacher; the classes with many uploads raise both limits.

## Risks / Trade-offs

- [The web app sends `upload`, so web imports keep that name] -> #1227 sends the real name (D13).
- [`/` in text such as `<b>x</b>.png` cuts the name] -> the issue's rule; browsers give no `/` for a disk file.
- [A name that really holds `%22`, `%0D` or `%0A` changes] -> accepted (D8).
- [A cut may split a ZWJ emoji] -> accepted (D1).
- [A name above 8 KB gets a 413 that speaks of size] -> accepted (D9).
- [A disk file named like an encoded word with an unknown charset gets 400, a valid one is stored decoded] ->
  accepted (D16).
- [A name of other invisible characters is not null; #1287 may show it as empty] -> accepted (D17).

## What is not done, and why

- No backfill: the names of existing imports are nowhere.
- No special case for `upload`: it would hide a real file of that name and give no names (D13).
- No UI and no rename (#1227, #1287); nothing for #1226 or #1234 (D15).
- No change of `Normalize.name`, of the Caddy configuration or of the error for a part header above 8 KB.

## Migration Plan

Flyway applies V55 on start. The column is nullable, so the previous application version still inserts rows; a
rollback needs no schema change.
