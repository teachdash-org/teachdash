# Spec Delta

## MODIFIED Requirements

### Requirement: R1 Only words of an item the caller may read are translated
Both endpoints SHALL accept `{selection, context}` only when, cleaned and compared by words, the context holds the selection contiguously and one translatable string of the item, as stored or as rendered, holds the context in order. A selection has at most 10 words and 100 UTF-16 units, a context 120 and 600. Students reach open lessons, not teacher-only items; teachers their own; else 404 `NOT_FOUND`. Checks: CSRF, session, role, ids, body, access, language rule, context against the item.

#### Scenario: translation/R1-S1 A student and a teacher get a translation of an item's words
- **GIVEN** student Anna (native `ru`) with an open lesson of teacher A's `en`/`en` course holding a titled theory item "I like green apples.", teacher A (native `ru`), and teacher B (native `en`) with a `ru`/`ru` course whose lesson is open to nobody and holds an untitled theory item "Я люблю зелёные яблоки."
- **WHEN** Anna posts `{selection: "green apples", context: "I like green apples."}` to the student endpoint, teacher A posts the same to the teacher endpoint of the item, and teacher B posts `{selection: "яблоки", context: "Я люблю зелёные яблоки."}` for the Russian item
- **THEN** each response is 200 with exactly `translation`, `sourceLanguage` and `targetLanguage` (`en` and `ru` for the first two, `ru` and `en` for the third) and `Cache-Control: no-store`

#### Scenario: translation/R1-S2 CSRF, session and role are checked before anything else
- **GIVEN** an item of teacher A (native `ru`) in a lesson of an `en`/`en` course open for a student with native `ru`, and a provider that answers
- **WHEN** both endpoints are called without a CSRF token (with and without a session), with a token and no session, and with a token by the wrong roles: a teacher and the admin on the student endpoint, a student and the admin on the teacher endpoint; then by the student on the student endpoint and teacher A on the teacher endpoint with a token and a valid body
- **THEN** the refused calls answer 403 `CSRF_INVALID`, 401 `UNAUTHENTICATED` and 403 `FORBIDDEN` and reach no provider, and the two allowed calls answer 200

#### Scenario: translation/R1-S3 A malformed id is 404 before the body, and a bad body is 400
- **GIVEN** a student and a teacher with a readable item
- **WHEN** each endpoint is called with each of its ids in turn replaced by `abc` and the body `{`; then with real ids and the body `{`, no body, `{}`, `{"selection": null, "context": null}` and blank values for both
- **THEN** the first answers are 404 `NOT_FOUND`; `{` and no body give 400 `MALFORMED_REQUEST`; the other bodies give 400 `VALIDATION_FAILED` with `errors` `[{field: "context", code: "REQUIRED"}, {field: "selection", code: "REQUIRED"}]`; and the provider got no request

#### Scenario: translation/R1-S4 Lengths of selection and context have borders
- **GIVEN** a readable theory item holding the words used below and, in its text, an unbroken run of 10000 letters
- **WHEN** a student sends, one case each and otherwise valid: a selection of 10 and of 11 words; of 100 and 101 UTF-16 code units; a context of 600 and 601 code units; of 120 and 121 words; a context of 10000 letters with no space; a selection and, in another request, a context of punctuation only; a selection of only a red heart emoji (U+2764 U+FE0F); and a selection of only the invisible characters U+034F U+180B U+180F U+E0100
- **THEN** the values at the border give 200, also with the long run in the item; each value over it, the 10000 letters included, gives 400 `VALIDATION_FAILED` with `TOO_LONG` on its field; and punctuation only, like the emoji and the invisible characters, gives `TOO_SHORT` on its field
- **AND** in every body check a missing, null or blank value is `REQUIRED`, a value over a word or length limit is `TOO_LONG`, a value with no word is `TOO_SHORT`, and the errors of both fields come together
- **AND** lengths count the value as sent, before cleaning, and the words of a value over its length limit are not counted

#### Scenario: translation/R1-S5 A word keeps inner apostrophes, hyphens and stress marks, and comparison ignores form and case
- **GIVEN** an item holding "Don't tell my mother-in-law: it’s 'our' café, and never mine." and an item holding "Молоко́ в стакане." and "exam\u00ADple" (a soft hyphen inside the word)
- **WHEN** the student sends the selections `don't`, `mother-in-law`, `it’s`, `our` and `CAFÉ` (typed with a combining accent) with the sentence as context, and `молоко́` with the Russian sentence; then `don`, `mother` and `молоко` (no stress mark) with the same contexts; then a 10-word selection that counts `mother-in-law` as one word; then `example` with the context "example"
- **THEN** the first group, the 10-word selection and `example` give 200, and `don`, `mother` and `молоко` give 400 `NOT_IN_ITEM` on `selection`
- **AND** in general a word is a run of letters, combining marks and decimal digits, with apostrophes and hyphens kept between letters; words are compared in NFC and without case
- **AND** selection, context and every item string are cleaned the same way before matching, in this order: NFC, then every format character (`\p{Cf}`) and variation selector (U+FE00 to U+FE0F, U+E0100 to U+E01EF, U+180B to U+180D, U+180F) and U+034F is removed and every other code point outside letters, marks, digits and other numbers (`\p{No}`, such as `½`), punctuation, separators, whitespace, math or currency signs, `°` and `№` becomes a space

#### Scenario: translation/R1-S6 The selection must be a contiguous run of the context words
- **GIVEN** a student with an open lesson
- **WHEN** they send the context "one two three" with the selections "one three", "two one" and "four", to a real item and to an unknown item id
- **THEN** every answer is 400 `VALIDATION_FAILED` with `errors` `[{field: "selection", code: "NOT_IN_ITEM"}]`, also for the unknown item, and the provider got no request

#### Scenario: translation/R1-S7 The rendered text of a block matches the stored Markdown
- **GIVEN** a theory item with the stored text "## Go\n\n**Run** [home](https://example.com/a-b) &amp; _rest_,\nthen sleep."
- **WHEN** the student sends the context "Go Run home & rest, then sleep." and then "run rest sleep", each with the selection "rest"
- **THEN** both give 200

#### Scenario: translation/R1-S8 A context that is not in one string of the item is refused
- **GIVEN** an open lesson holding: an item with two statements "The cat sits." and "The dog runs."; a theory item with the text "un*break*able [home](https://zqaddress.example) ![pic](https://zqimage.example/p.png) snake_case 2*3"; an audio item with a hidden script "Se*cre*t narration"; and a gap-fill item whose gap has the answer "**sch**ool"
- **WHEN** a student sends, one case each with a matching selection: a context over both statements; "sits cat The"; a context with a word the item lacks; "Secret narration"; "school"; "unbreakable zqaddress"; "unbreakable zqimage"; "snakecase"; and "23"; and the owning teacher also sends "Secret narration"
- **THEN** each answer is 400 `VALIDATION_FAILED` with `errors` `[{field: "context", code: "NOT_IN_ITEM"}]`, and the provider got no request

#### Scenario: translation/R1-S9 The student view and the item title are translatable, technical values and hidden text are not
- **GIVEN** a titled link item, a video item, a wordlist item with a word and its translation, an audio item with a hidden script and one with a shown script, an embed item, a reorder item, a gap-fill item whose text segments hold neither "gap" nor "text", and titles of the lesson and part that occur in no item
- **WHEN** the student, and then the teacher, asks for: the item title, the link note, the wordlist word and its translation, the shown script and words of a gap-fill text segment; then words that occur only in a `url`, `provider`, `videoId`, `embedId` or `translationLanguage` value, the reorder item's `mode` value, the gap-fill segment `type` value "gap", the hidden script, and the lesson and part titles
- **THEN** the first group gives 200 and each of the second 400 `NOT_IN_ITEM` on `context`
- **AND** in general the translatable strings are the item title, when there is one, and every string value at any depth of the item's student view, except the values of the keys `url`, `provider`, `embedId`, `videoId`, `mode`, `type` and `translationLanguage`; keys are never translatable

#### Scenario: translation/R1-S10 A student gets 404 for any item that is not open to them
- **GIVEN** students of teacher A and teacher B, and two courses of teacher A assigned to the student of A: one with two open lessons and a closed lesson, the other with an open lesson
- **WHEN** a student of A asks for an item of the closed lesson, an open item's id under the other open lesson of its course and under the other course with that course's open lesson, and unknown course, lesson and item ids; and a student of B asks for A's open item
- **THEN** each answer is 404 `NOT_FOUND` with no `errors` property, `Cache-Control` containing `no-store` and no title or text of the item, and the provider got no request

#### Scenario: translation/R1-S11 A teacher gets 404 for any item that is not theirs
- **GIVEN** teacher A with an item in a part of a lesson of a course, a second course, lesson and part of A's own, and teacher B who has a share link to A's lesson
- **WHEN** B asks for A's item with A's ids, and A asks with an unknown item id and in turn with the second part, the second lesson or the second course id of A's own, none of which contains the item
- **THEN** each answer is 404 `NOT_FOUND` with no `errors` property, and the provider got no request

#### Scenario: translation/R1-S12 Access is checked before the language rule, and that before the context
- **GIVEN** a course without a target language with an open and a closed lesson
- **WHEN** the student asks with a context that is not in the item, for an item of the closed lesson and for one of the open lesson
- **THEN** the first answer is 404 `NOT_FOUND` and the second 409 `TRANSLATION_NOT_APPLICABLE`

#### Scenario: translation/R1-S13 A teacher-only item is not found for the student and translates for the teacher
- **GIVEN** an open `en`/`en` lesson with a hidden theory item and an open `ru`/`ru` lesson with a hidden theory item
- **WHEN** a student asks for words of each, and the owning teacher asks for the same words on the teacher endpoint
- **THEN** the student gets 404 `NOT_FOUND` with no `errors` property and no provider call for the student; the teacher gets 200

#### Scenario: translation/R1-S14 A word split by emphasis or a code span is accepted as the reader sees it
- **GIVEN** an open `en`/`en` lesson with a theory item holding "**Anna**'s car is un*break*able: **dis*like*d**, over***flow***ing, re`set`s, 2*3*4." and an open `ru`/`ru` lesson with one holding "**Анна**'s дом, ё*ж*ик и **ё**лка."
- **WHEN** a student sends, each as selection and context: "Anna's", "unbreakable", "disliked", "overflowing", "resets", "234", "Анна's", "ёжик" and "ёлка"
- **THEN** each answer is 200 with a translation

#### Scenario: translation/R1-S15 A word written with an entity or a backslash escape is accepted as the reader sees it
- **GIVEN** an open theory item holding "caf&eacute;, it&#8217;s, it&apos;s, Anna\'s, mother\-in\-law, exam&shy;ple." and another holding "мол&#1086;ко и стул&#x44C;я"
- **WHEN** a student sends, each as selection and context: "café", "it’s", "it's", "Anna's", "mother-in-law", "example", "молоко" and "стулья"
- **THEN** each answer is 200 with a translation

#### Scenario: translation/R1-S16 A word split by a link is accepted as the page sends it
- **GIVEN** an open theory item holding "un[break](HTTP://x.example)able, [Anna](https://x.example)'s, re[mark](#top)able, under[stand](/a \"a title\")ing."
- **WHEN** a student sends, each as selection and context: "unbreak able", "Anna 's", "remarkable" and "understanding"
- **THEN** each answer is 200 with a translation
- **AND** in general a link is rendered as its label, with a space after it when its address starts with `http://` or `https://` (the page shows a hidden new-tab hint there); a web link gives this only when its label shows a letter or digit and its address has a host of dot-separated, not empty labels of ASCII letters, digits and `-`, the last one starting with a letter and none holding `xn--`, then an optional port of at most four digits, then the end of the address or `/`, `?` or `#`; any other web link, a Cyrillic domain included, leaves its block matched only as stored; an image is rendered as its alt text, without a space; the address and title of a link or an image are not part of the rendered form; the forms are `[label](address)` and `[label](address "title")`, with `!` before them for an image, the label without brackets, backtick, `$`, backslash or `<`, the address without white space, control characters, brackets or backslash (and without `&` when it is not a web address), the title in double quotes on the same line without `"` or backslash

#### Scenario: translation/R1-S17 A word split by an image is read with the alt text of the image
- **GIVEN** an open theory item holding "un![break](https://x.example/p.png)able"
- **WHEN** a student sends "unbreakable" as selection and context
- **THEN** the answer is 200 with a translation

#### Scenario: translation/R1-S18 Every field shown as Markdown is matched as rendered
- **GIVEN** an open lesson with a theory item, an audio item with a shown script, a free-text item, a photo-answer item and a voice-recording item with a prompt and a text; the theory text, the script, the three prompts and the voice text each hold a different word split by emphasis, such as "un*break*able"
- **WHEN** the student, and then the teacher, asks for each joined word on its item
- **THEN** each answer is 200 with a translation
- **AND** in general the rendered form exists only for the theory text, the audio script, the free-text and photo-answer prompts and the voice-recording prompt and text, and is matched only when no translatable string holds the context as stored

#### Scenario: translation/R1-S19 What the stored text matched before stays accepted
- **GIVEN** an open theory item holding "un*break*able snake_case $p*q*r$ 2*3"
- **WHEN** a student sends, each as selection and context: "un break able", "snake case", "p q r" and "2 3"
- **THEN** each answer is 200 with a translation

#### Scenario: translation/R1-S20 A field shown literally is not rendered
- **GIVEN** an open lesson with a theory item titled "ti*tle*s", a wordlist item with the word "wo*rd*s" and a gap-fill item with a text segment "se*gme*nt"
- **WHEN** a student sends, on the item that holds it, "titles", "words" and "segment", each as selection and context
- **THEN** each answer is 400 `VALIDATION_FAILED` with `errors` `[{field: "context", code: "NOT_IN_ITEM"}]`, and the provider got no request

#### Scenario: translation/R1-S21 What the page shows literally stays literal
- **GIVEN** an open theory item whose text holds, in blocks of their own: the code span "`co*de*x`"; a fenced code block with "fe*nc*ed"; after a blank line, a line indented by four spaces with "in*den*t"; the formula "$for*mu*la$"; a display formula between two `$$` lines with "dis*pla*y"; the autolink "<https://x.example/au*to*link>"; "es\*cap\*ed"; "en&#42;tit&#42;y"; and "na\&iuml;ve"
- **WHEN** a student sends, each as selection and context: "codex", "fenced", "indent", "formula", "display", "autolink", "escaped", "entity" and "naïve"
- **THEN** each answer is 400 `VALIDATION_FAILED` with `errors` `[{field: "context", code: "NOT_IN_ITEM"}]`, and the provider got no request
- **AND** in general a decoded entity and an escaped character are text, never markup

#### Scenario: translation/R1-S22 A word is not joined where the page does not join it, or where the form is not known
- **GIVEN** open theory items holding: the reference link "re[fer][r]ence" with its definition; "ko&zcaron;a", an entity name outside HTML 4 and `apos`; "ros&eacute wine", without the `;`; "*bl", a blank line and "ank*s"; "*li", a new line and "- st*ed"; "un_der_score"; and "lo*ne"
- **WHEN** a student sends, each as selection and context: "reference", "koža", "rosé", "anks", "sted", "underscore" and "lone"
- **THEN** each answer is 400 `VALIDATION_FAILED` with `errors` `[{field: "context", code: "NOT_IN_ITEM"}]`, and the provider got no request
- **AND** in general emphasis is paired only inside one block
- **AND** in general a block with a form whose text on the page is not surely known is matched only as stored: an entity name outside HTML 4 and `apos`, a code span with a space or line break at both ends, a `]` outside the link forms of R1-S16 when the string holds `]:`, U+2028, U+2029 or U+FEFF at its start or end, quote marks with different indents, or a list item text made only of the signs that R1-S28 lists

#### Scenario: translation/R1-S23 A context is matched within one form of a string
- **GIVEN** an open theory item holding "un*break*able [home](https://zqaddress.example)"
- **WHEN** a student sends "unbreakable" and then "zqaddress", each as selection and context, and then the selection "unbreakable" with the context "unbreakable zqaddress"
- **THEN** the first two answers are 200, and the third is 400 `VALIDATION_FAILED` with `errors` `[{field: "context", code: "NOT_IN_ITEM"}]` with no provider request for it

#### Scenario: translation/R1-S24 Rendering hostile Markdown does bounded work
- **GIVEN** texts of 10,000 and of 20,000 UTF-16 units, each filled with one repeated hostile pattern (unclosed or unpaired emphasis, code, formula, link, autolink, entity, escape, pipe, table and block marks) and ending in a paragraph "un*break*able"
- **WHEN** the rendered form of each is made
- **THEN** for every pattern it holds "unbreakable", making it reads at most 64 characters per unit of the 20,000, and at most 2.2 times as many as for the 10,000

#### Scenario: translation/R1-S25 A long hostile theory text is translated and refused like any other
- **GIVEN** open theory items of 20,000 UTF-16 units each, filled with a hostile pattern of R1-S24 and ending in a paragraph "un*break*able"
- **WHEN** a student sends, to each item, "unbreakable" and then "zqmissing", each as selection and context
- **THEN** each first answer is 200 with a translation, and each second is 400 `VALIDATION_FAILED` with `NOT_IN_ITEM` on `context` and no provider request

#### Scenario: translation/R1-S26 A split word is accepted in the common block shapes
- **GIVEN** open theory items holding, one each (`\n` is a line break): "We are *not\nbreak*ing it."; "# Un*break*able\n## over*head*\nre*ad*ing is fun."; "Look at this:\n- un*lock*ed\n- re*open*ed"; "1. over*look*ed\n2. under*stood*"; "> dis*miss*ed"; and the table "| Word |\n| --- |\n| mis*spell*ed |"
- **WHEN** a student sends, each as selection and context: "breaking", "Unbreakable", "overhead", "reading", "unlocked", "reopened", "overlooked", "understood", "dismissed" and "misspelled"
- **THEN** each answer is 200 with a translation
- **AND** in general the rendered form covers a paragraph, a list, a quote and a table, each made of the lines between two blank lines; heading lines at the start of such lines are blocks of their own, and the lines after them are judged on their own; a heading line that holds `|` and stands above a line made only of the signs that R1-S28 lists is matched only as stored, with all lines after it up to the blank line

#### Scenario: translation/R1-S27 A code span and a formula that hold a pipe stay literal
- **GIVEN** open theory items holding "`x|un*break*able`" and "$|x| a*b*c$"
- **WHEN** a student sends, each as selection and context: "unbreakable" and "abc"
- **THEN** each answer is 400 `VALIDATION_FAILED` with `errors` `[{field: "context", code: "NOT_IN_ITEM"}]`, and the provider got no request
- **AND** in general `|` separates only in a table

#### Scenario: translation/R1-S28 Emphasis is not paired where the page does not pair it
- **GIVEN** open theory items holding, one each (`\n` is a line break, `\r` a lone carriage return, `\u00a0` the character U+00A0): "# un*break\nable*"; "un*break\n===\nable*"; "*a\nb*c*d"; "*a\n|-\nb*c*d"; the table "| *pi | pe*d |\n| --- | --- |"; "*ho\n# us*es"; "> *qu\n> ===\n> art*z"; "*bl\r\rank*s"; "- x\n\n  *a|\n-|\nb*c*d|"; and "*a|\u00a0\n-|-\nb*c*d|e"
- **WHEN** a student sends, each as selection and context: "unbreak" for each of the first two, "bcd" for each of the next two, then "ped", "uses", "artz", "anks", and "bcd" for each of the last two
- **THEN** each answer is 400 `VALIDATION_FAILED` with `errors` `[{field: "context", code: "NOT_IN_ITEM"}]`, and the provider got no request
- **AND** in general lines are matched only as stored when a `#` line stands among them other than at their start, or when one of them, in a quote after its `>`, is made only of `=`, `-`, `*`, `_`, `+`, `|`, `:` and spaces and is not the second line of a table; the lines of a table have the same indent, and none starts or ends with white space other than spaces

#### Scenario: translation/R1-S29 A code block or a display formula is not reduced
- **GIVEN** open theory items holding, one each (`\n` is a line break, `\t` a tab): "# Words\n    un*break*able"; "Words\n\n    | a*b*c |\n    | --- |", the last two lines indented by four spaces; "$$\n# un*mend*ed\n$$"; and "Words\n\n\tun*mask*ed"
- **WHEN** a student sends, each as selection and context: "unbreakable", "abc", "unmended" and "unmasked"
- **THEN** each answer is 400 `VALIDATION_FAILED` with `errors` `[{field: "context", code: "NOT_IN_ITEM"}]`, and the provider got no request
- **AND** in general lines between two blank lines that hold `$$` or a tab are matched only as stored

#### Scenario: translation/R1-S30 A fence sign off column 0 leaves the rest of the string literal
- **GIVEN** open theory items holding, one each (`\n` is a line break): "- ```\n  code\n\n```\n\nun*break*able"; and "x ```un*break*able\n    ```"
- **WHEN** a student sends "unbreakable" as selection and context on each item
- **THEN** each answer is 400 `VALIDATION_FAILED` with `errors` `[{field: "context", code: "NOT_IN_ITEM"}]`, and the provider got no request
- **AND** in general three backticks or tildes in a row, anywhere but at column 0 of the first line after a blank line or the start of the string, make those lines and the rest of the string literal

#### Scenario: translation/R1-S31 A fence reaches as far as the page surely ends it
- **GIVEN** open theory items holding, one each (`\n` is a line break): "> ```\n> code\n\n```\n\nun*break*able"; "```\ncode\n```\nun*der*go\n\nre*ad*ing"; "```\ncode\n```\n```\n\nun*fold*ed"; and "```\n    ```\n\nun*tie*d"
- **WHEN** a student sends, each as selection and context: "unbreakable", "undergo", "reading", "unfolded" and "untied", each on its item
- **THEN** "reading" is answered 200 with a translation; each other answer is 400 `VALIDATION_FAILED` with `errors` `[{field: "context", code: "NOT_IN_ITEM"}]` with no provider request for it
- **AND** in general a fence at column 0 of the first line after a blank line or the start of the string is literal up to its closing line and, after it, up to the next blank line; the closing line is indented at most 3 spaces; without one, or with another fence sign right after it before a blank line, the rest of the string is literal

#### Scenario: translation/R1-S32 A block with a link form outside the list is not reduced
- **GIVEN** open theory items holding, one each: "un*break*able [home](<https://zqaddress.example>)"; "un[a`b](/x)c`d"; "![a\](zq) c*d*e"; "[<ab:](q)> c*d*e"; and "[a](\u007f)b" (`\u007f` is the character U+007F)
- **WHEN** a student sends, each as selection and context: "unbreakable", "bc", "cde", "cde" and "ab"
- **THEN** each answer is 400 `VALIDATION_FAILED` with `errors` `[{field: "context", code: "NOT_IN_ITEM"}]`, and the provider got no request
- **AND** in general a block that holds a `](` outside the link forms of R1-S16, a `][`, a `<` before anything but white space, or two or more `$` is matched only as stored, also when they stand after a backslash or in a code span; a link label or alt text with a backtick, `$`, a backslash or `<`, or an address with white space or a control character, makes such a `](`

#### Scenario: translation/R1-S33 A reference definition adds no words
- **GIVEN** open theory items holding, one each (`\n` is a line break): "See [this][r].\n\n[r]: https://x.example/zq*ad*dress \"un*break*able\""; "See this.\n\n[r\ns]: /zq*se*cond"; and "See this.\n\n> [q]: /zq*qu*oted"
- **WHEN** a student sends, each as selection and context: "zqaddress" and "unbreakable" on the first item, "zqsecond" on the second and "zqquoted" on the third
- **THEN** each answer is 400 `VALIDATION_FAILED` with `errors` `[{field: "context", code: "NOT_IN_ITEM"}]`, and the provider got no request
- **AND** in general lines between two blank lines that hold `]:` are matched only as stored

#### Scenario: translation/R1-S34 A link title is not part of the rendered form
- **GIVEN** an open theory item holding "un*break*able [home](/a \"zqtitle\")"
- **WHEN** a student sends the selection "unbreakable" with the context "unbreakable zqtitle"
- **THEN** the answer is 400 `VALIDATION_FAILED` with `errors` `[{field: "context", code: "NOT_IN_ITEM"}]`, and the provider got no request

#### Scenario: translation/R1-S35 An item without an optional Markdown field refuses a word it lacks
- **GIVEN** an open lesson with a voice-recording item that has a prompt and no text, and an audio item without a script
- **WHEN** a student sends "zqmissing" as selection and context on each item
- **THEN** each answer is 400 `VALIDATION_FAILED` with `errors` `[{field: "context", code: "NOT_IN_ITEM"}]`, and the provider got no request
