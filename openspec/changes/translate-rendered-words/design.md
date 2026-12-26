# Design

## Context

`TranslationService.requireInItem` cleans and splits each translatable string of the student
view and asks `containsInOrder` for the context words (the selection is already a contiguous run
of them). No Markdown or entity handling exists. The page renders some fields with markdown-it
(`frontend/src/ui/contentMarkdown.ts`: no raw HTML, no strikethrough, `$` and `$$` formulas),
and `translateText.ts` sends the text of one rendered block. See proposal.md for why.

## Goals / Non-Goals

**Goals:** accept the words the page shows in Markdown fields; refuse nothing accepted today;
do bounded work on any stored text.

**Non-Goals:** a full Markdown renderer; a change of the client, the prompt, the cache key or
the word rule. The stored form already accepts words of a link address or of a formula's source;
it is out of scope and unchanged.

## Decisions

### Two forms in `requireInItem`

1. As today: every translatable string, cleaned and split, against the context words.
2. Only when none matched: for the Markdown fields of the item's student view, chosen by item
   type and top-level key (`theory/text`, `audio/script`, `free-text/prompt`,
   `photo-answer/prompt`, `voice-recording/prompt` and `text`), render, then clean, split and
   match the same way.

Each form of each string is matched on its own; words of two forms or two strings are never put
together. The title is literal on the page and gets no second form. A new Markdown field must be
added to the list; a missed one only keeps today's refusal.

Alternatives: delete `*_` and backslashes between letters (accepts "snakecase" and "23", no
entities); replace the raw match by the rendered one (a reducer bug would refuse what passes
today); a Markdown library (a new dependency, on the stop list).

### The reducer

A new class `RenderedText` in `translation.domain`, `String of(CharSequence source)`. It changes
only what it surely understands; anything else is copied as it stands. A decoded entity or an
escaped character is output and is never read again, so it is never markup. Order:

1. **Blocks, line by line.** A new block starts at a blank line, at a line that starts with a
   block marker (heading, quote, list item, table row, thematic break, fence, `$$`) and at an
   unescaped `|`. Literal and copied whole: a fenced block (also after quote and list markers;
   unclosed, it runs to the end), a display formula (the client's rule for where it closes) and
   an indented code line (4 columns or more after a blank line, with no list open; the indented
   lines that follow too). No pairing of any kind crosses a block border.
2. **Inline, one left-to-right pass inside a block:**
   - `\` before ASCII punctuation gives the punctuation;
   - a code span loses its backticks, its content is literal;
   - a formula (`$…$`, `$$…$$`, the client's opening and closing rules) and an address in
     `<...>` are copied as they stand;
   - `&name;` (at most 32 characters) goes to `HtmlUtils.htmlUnescape`, one entity at a time,
     with `apos` added; a numeric entity follows CommonMark (up to 7 decimal or 6 hexadecimal
     digits, zero or an invalid code point gives U+FFFD, supplementary code points kept);
   - `[label](destination "title")` gives the label, plus one space when the destination starts
     with `http://` or `https://` (any case); an image `![alt](...)` gives its alt text with no
     space. `[` openers are kept on a stack; after a link, earlier `[` openers cannot make a
     link, as in CommonMark. Emphasis inside a label is paired within the label. Reference
     links stay literal;
   - `*` and `_` runs are recorded as delimiters with CommonMark's flanking rules.
3. **Pairing** by CommonMark's delimiter-stack algorithm (rule of 3, lowest opener per kind).
   Only paired delimiter characters are dropped.
4. The output is built once at the end, from the positions to drop and to replace.

The destination ends at white space or an unbalanced `)`; more than 32 nested `(` ends it, as
in markdown-it.

### Bounded work

No recursion on the input, no regular expression over the whole string, no length limit of its
own (every Markdown field is stored with at most 20,000 units, and an item has at most two).

| Search | Why it is linear |
| --- | --- |
| lines and block markers | each line is read a fixed number of times |
| code span closer | one scan records the last position of each backtick run length; after a scan that reached the end, an opener with no later run of its length is not searched for |
| formula closer | a search that found none is remembered and not repeated (as `mathRule` does) |
| link destination | stops at white space and at 32 nested `(`, so one character is in at most 33 such scans |
| link title | a search for a closing quote that found none is remembered per quote |
| autolink, entity | stops at white space or `<`; an entity is at most 32 characters |
| label `[` | a stack, no search back through the input |
| emphasis pairing | the lowest opener per kind; openers passed over are removed |
| output | built once; nothing is deleted from a growing buffer |

Proof without a clock (`translation/R1-S24`): the reducer reads its input only through `charAt`
and `length`, the pairing step included. The test passes a `CharSequence` that counts `charAt`
and adds the length of any `subSequence` or `toString`. The count does not see work on the
reducer's own lists; the table above and the review cover that.

### Access order

Unchanged: body, access, language rule, context against the item. A hidden part and a
teacher-only item give 404 in the item lookup, before any text is read; the existing proofs are
`parts/R8-S11` and `translation/R1-S13`. Both forms are made only from the item that the lookup
returned, so hidden solutions, gap answers and a hidden script are in neither.

### What stays refused

| Class | Scenario | Reason |
| --- | --- | --- |
| words over two strings, out of order, or not in the item | R1-S8 | one string, in order |
| hidden script, a gap's answer | R1-S8 | not in the student view |
| link or image address as a word of the rendered form | R1-S8 | the address is not shown |
| "snakecase" for `snake_case`, "23" for `2*3` | R1-S8 | the marks are shown |
| a literal field with `*` in a word | R1-S20 | the page shows the `*` |
| code span, fence, indented code, formula, autolink | R1-S21 | shown as written |
| escaped characters, a `*` from an entity, an escaped `&` | R1-S21 | text, not markup |
| reference link | R1-S22 | not supported |
| entity name outside HTML 4 and `apos`, entity without `;` | R1-S22 | not decoded |
| emphasis over a blank line, a block marker or `|` | R1-S22 | two blocks |
| intraword `_`, an unpaired `*` | R1-S22 | the marks are shown |
| words from two forms | R1-S23 | one form of one string |

The model, the cache key and the prompt get the request's selection and context only, never a
stored string or its rendered form, so a translation still holds only the selected words and no
new cache entry differs in kind from an old one (`translation/R2-S1`, unchanged).

Observability, teachers and languages: nothing is logged and no metric is added; access scoping
is unchanged; the scenarios cover `en` and `ru`. No migration.

## Decisions to check

- Engineer must look: `translation/R1-S8` changes its THEN. "café" and "unbreakable" from
  `caf&eacute; un*break*able` were refused and are accepted now, because that is the bug of
  issue #1153. S8 gets new refusals in their place.

## Risks / Trade-offs

- [The reducer differs from markdown-it] → it can only join or drop marks around letters of the
  student view of one Markdown field; no hidden text can enter. Anything unsure stays literal.
- [Cost on hostile text] → the table above, `R1-S24` and `R1-S25`.
- [A new Markdown field is not added to the list] → it is refused as today.
