# Design

## Context

`TranslationService.requireInItem` cleans and splits each translatable string of the student
view and asks `containsInOrder` for the context words (the selection is already a contiguous run
of them). No Markdown or entity handling exists. The page renders some fields with markdown-it
(`frontend/src/ui/contentMarkdown.ts`: no raw HTML, no strikethrough, `$` and `$$` formulas),
and `translateText.ts` sends the text of one rendered block. See proposal.md for why.

## Goals / Non-Goals

**Goals:** accept the words the page shows in the common block shapes of Markdown fields; refuse
nothing accepted today; do bounded work on any stored text.

**Non-Goals:** a full Markdown renderer; a change of the client, the prompt, the cache key or
the word rule. The stored form already accepts words of a link address or of a formula's source;
it is out of scope and unchanged.

**Limits** (a split word there is refused, as today): nested lists indented 4 or more or mixing
bullets and numbers, a list or heading inside a quote, setext headings, a table right under a
paragraph line, everything after a code block inside a list or a quote, blocks with a reference
link, with a link address holding brackets, or with `<tag>`-like text; blocks whose link label or
alt text holds a backtick or `$`, and groups with a line whose text starts with `[` and has no unescaped `]`.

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

`script` and the voice-recording `text` are optional: an absent or null Markdown field is
skipped, so a word such an item lacks is answered with 400 `NOT_IN_ITEM`, not 500
(`translation/R1-S35`).

Alternatives: delete `*_` and backslashes between letters (accepts "snakecase" and "23", no
entities); replace the raw match by the rendered one (a reducer bug would refuse what passes
today); a Markdown library (a new dependency, on the stop list).

### The reducer

A new class `RenderedText` in `translation.domain`, `String of(CharSequence source)`. It is no
block parser: it works on groups of lines and has a closed list of shapes. A group of any other
shape is copied unchanged, so the answer is today's. A decoded entity or an escaped character is
output and is never read again, so it is never markup.

Why a group is left unchanged and not split or joined in doubt: neither is safe. A wrong split of
the lines `*a` and `b*c*d` pairs the wrong asterisks and accepts "bcd", which the page does not
show; a wrong join pairs marks that the page shows. Only leaving the whole group unchanged is
safe.

**1. Groups.** Line breaks are those the page reads (`\r\n` and `\r` as `\n`). A group is a run
of lines between blank lines. A line of `#` to `######` plus a space, indented at most 3 spaces,
is a block of its own: it ends the group before it and starts a new one after it. A line's *text*
is what follows its indent, `>` and list markers. A *block marker* starts a heading, a quote, a
list item, a thematic break, a fence or `$$`; *plain* means starting with none.

**2. Shapes that are reduced:**

- *Paragraph*: the first line is indented at most 3 spaces and no line starts with a block
  marker. One block, over its line breaks.
- *List*: marker lines, optionally after a paragraph's plain lines in the same group. Each marker
  line starts a block, and the plain lines after it continue that block. All markers are bullets
  (`-`, `*`, `+`), indented at most 3 spaces; or all are numbers with one delimiter and one
  indent of at most 3 spaces, the first number being 1 when plain lines stand before it. The text
  after the marker follows 1 to 4 spaces, is not empty and is plain.
- *Quote*: every line starts with `>`, and the text after it is a paragraph as above; a line with
  only `>` separates two blocks.
- *Table*: the first line is the header, the second the delimiter row, every line is indented at
  most 3 spaces, no line starts with another block marker, no line holds `\|`, and every line has
  as many cells as the delimiter row. Each cell is a block. Only here does `|` separate;
  elsewhere it is an ordinary character.

**3. A group is copied unchanged** when it holds a tab in a line's indent, a line whose text
starts with `$$`, a line whose text starts like a reference definition (`[...]:`, the first
unescaped `]` followed by `:`), a line whose text starts with `[` and has no unescaped `]` (a
definition label over two lines, which the page hides), or a line made only of `=`, `-`, `*`,
`_`, `+`, `|`, `:` and spaces (a setext underline, a thematic break, a delimiter row that is not
the second line of a table). Both `[` rules read the line's text, so also inside a quote or a
list item.

**4. Fences.** A line that starts at column 0 with three or more backticks or tildes, with no
backtick in the rest of a backtick line and no `$$` line before it in its group, opens a fence.
It ends the group before it, and everything is copied up to its closing line. Any other line that
starts with three backticks or tildes after any mix of spaces, tabs, `>` and list markers makes
the rest of the string literal, to its end.

**5. Inline, one left-to-right pass inside a block:**

- `\` before ASCII punctuation gives the punctuation;
- a code span loses its backticks, its content is literal;
- a formula (`$…$`, `$$…$$`, the client's opening and closing rules) and an address autolink
  `<scheme:...>` are copied as they stand;
- `&name;` (at most 32 characters) goes to `HtmlUtils.htmlUnescape`, one entity at a time, with
  `apos` added; a numeric entity follows CommonMark (up to 7 decimal or 6 hexadecimal digits,
  zero or an invalid code point gives U+FFFD, supplementary code points kept);
- `*` and `_` runs are recorded as delimiters with CommonMark's flanking rules;
- links and images, a closed list: `[label](address)`, `[label](address "title")` and the same
  with `!` before it. The label (or alt text) holds no bracket, backtick or `$` (on the page a code
  span or formula wins over the link). The address is not empty and holds no white space, bracket of any kind (`(`, `)`, `<`, `>`) or backslash; an address that does not start
  with `http://` or `https://` (any case) holds no `&` either (an entity could spell the scheme).
  The title is in double quotes, on the same line, without `"` or backslash. A link gives its
  label, plus one space when the address starts with `http://` or `https://`; an image gives its
  alt text with no space. Label and alt text are reduced on their own. Address and title are
  dropped.

A block that holds any other `](` (a label with a backtick or `$` included), a `][`, or a `<` before a letter or a
digit that is no address autolink is copied WHOLE, because the page may hide part of it. Where the page adds no space after
a web link (a label with nothing visible, an address `new URL` refuses), the reducer still adds
it: this can only refuse.

**6. Pairing** inside each block by CommonMark's delimiter-stack algorithm (rule of 3, lowest
opener per kind). Only paired delimiter characters are dropped. The output is built once at the
end, from the positions to drop and to replace.

### Bounded work

No recursion on the input, no regular expression over the whole string, no length limit of its
own (every Markdown field is stored with at most 20,000 units, and an item has at most two).
There is no bracket stack and no retried link search: a link form that fails ends the work on its
block.

| Search | Why it is linear |
| --- | --- |
| lines, groups and shapes | each line is read a fixed number of times |
| code span closer | one scan records the last position of each backtick run length; after a scan that reached the end, an opener with no later run of its length is not searched for |
| formula closer | a search that found none is remembered and not repeated (as `mathRule` does) |
| link label, address, title | each stops at the first character it may not hold; a failure ends the block |
| autolink, entity | stops at white space, `<` or `>`; an entity is at most 32 characters |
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
| emphasis over a blank line or into a list item | R1-S22 | two blocks |
| intraword `_`, an unpaired `*` | R1-S22 | the marks are shown |
| words from two forms | R1-S23 | one form of one string |
| code span or formula holding `\|` | R1-S27 | `\|` separates only in a table |
| emphasis over a heading line, a setext underline, two table cells, a CRLF blank line | R1-S28 | two blocks |
| `*a` and `b*c*d` on two lines, for "bcd" | R1-S28 | one paragraph, paired as the page does |
| indented code after a heading, an indented table | R1-S29 | a code block |
| a fence inside a list item | R1-S30 | the rest is literal |
| a fence inside a quote | R1-S31 | the rest is literal |
| a block with an unlisted link form | R1-S32 | the whole block is copied |
| a reference definition's address and title | R1-S33 | not shown |
| a link label holding a backtick or `$` | R1-S32 | code or a formula wins over the link |
| a definition whose label spans two lines, also in a quote, a list item or with `\]` | R1-S33 | not shown |
| a definition inside a quote | R1-S33 | not shown |
| a link title as a word of the rendered form | R1-S34 | not shown |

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
