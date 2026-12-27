# web-content-items Specification

## Purpose

Teacher-written content items in the web client: the shared content renderer that turns a
teacher's Markdown text with `$...$` formulas into safe HTML, and the reading layout of that
content, in English and Russian, on desktop and phones. It also covers hiding a saved item from
students in the lesson editor, showing the teacher which items are hidden, the lesson preview
as students see the lesson, without its hidden parts and items, and the
teacher's fields for the number of attempts and the hint of a saved item, with their preview.

## Requirements

### Requirement: R4 Markdown rendering

The shared content renderer SHALL turn a teacher's Markdown text into safe HTML: a fixed CommonMark and table subset, raw HTML as literal text, links only for `http` and `https` that open in a new tab and say so (others, and a link inside a kept link, shown as their label; one with no name dropped), images as alt text, headings from a level the caller gives, the content language on its root, text over a size cap as plain text, nothing for empty text, and no `tabindex` inside a link.

#### Scenario: web-content-items/R4-S1 The Markdown subset is rendered as elements
- **GIVEN** the renderer with the language `en`
- **WHEN** it renders text with a paragraph holding `**bold**`, `*italic*` and `` `code` ``, a bulleted list with a nested list, a numbered list, a block quote, a thematic break, a code block and a table with a header row and two body rows
- **THEN** the root holds `strong`, `em`, inline `code`, two lists with one nested, a `blockquote`, an `hr`, a `pre` with `code`, and a `table` with its `thead` and `tbody` rows and cells
- **AND** a line break inside a paragraph is a space, not a `br`

#### Scenario: web-content-items/R4-S2 Features outside the subset stay as text
- **GIVEN** the renderer
- **WHEN** it renders the text `~~old~~ and see https://example.com/page and "quoted" -- dash (c)`
- **THEN** the text shows exactly as written: no `del` or `s` element, no link for the bare address, and the quotes, dashes and `(c)` are not replaced by typographic characters

#### Scenario: web-content-items/R4-S3 A script tag in the text is shown as text and does not run
- **GIVEN** the renderer, and a `window.__injected` flag that is not set
- **WHEN** it renders the text `<script>window.__injected = true</script>` on its own line and inside a paragraph
- **THEN** the characters `<script>window.__injected = true</script>` are visible as text
- **AND** the root contains no `script` element, and `window.__injected` is still not set

#### Scenario: web-content-items/R4-S4 Raw HTML elements and event handlers are shown as text
- **GIVEN** the renderer
- **WHEN** it renders the text `<img src=x onerror="window.__injected = true">`, `<b>bold</b>`, `<a href="https://example.com" onclick="x()">x</a>`, `<iframe src="https://example.com"></iframe>` and `<style>body{display:none}</style>`
- **THEN** each of them is visible as literal text
- **AND** the root contains no `img`, `b`, `iframe`, `style` or `a` element created from that text, no element has an `onerror` or `onclick` attribute, and `window.__injected` is not set

#### Scenario: web-content-items/R4-S5 An http or https link opens in a new tab and says so
- **GIVEN** the renderer with the UI language `en`, and in a second run `ru`
- **WHEN** it renders `[the page](https://example.com/a?b=1)` and `[plain](http://example.com)`
- **THEN** each is one `a` element whose `href` is the given address, with `target="_blank"` and `rel="noopener noreferrer"`
- **AND** each link's accessible name is its label followed by "(opens in a new tab)" in `en` and "(откроется в новой вкладке)" in `ru`, the added words are not visible, and they sit in a span with `lang` set to the UI language, whatever the content language
- **AND** the link text is accent coloured and underlined at rest, and a visited link has the same colour

#### Scenario: web-content-items/R4-S6 A link with an unsafe scheme is dropped to its label
- **GIVEN** the renderer
- **WHEN** it renders links to `javascript:window.__injected=true`, `JaVaScRiPt:window.__injected=true`, `java&#115;cript:window.__injected=true`, `< javascript:window.__injected=true>` (a leading space inside angle brackets), `<java<TAB>script:window.__injected=true>` (a tab inside angle brackets), `vbscript:msgbox(1)`, `data:text/html,<b>x</b>`, `file:///etc/passwd`, `blob:https://example.com/x` and `//example.com/x`, each with a label, and a reference link `[r]` with the definition `[r]: javascript:window.__injected=true`
- **THEN** each label is shown as plain text with no `a` element and no `href`
- **AND** the address is not shown, the definition line shows nothing, and `window.__injected` is not set after the root is attached and its labels are activated
- **AND** the autolink `<javascript:window.__injected=true>` shows its address as plain text with no `a` element, and a destination with a tab and no angle brackets (`[x](java<TAB>script:window.__injected=true)`) is not a link and shows its source as literal text

#### Scenario: web-content-items/R4-S7 Relative and mail links are dropped to their label
- **GIVEN** the renderer
- **WHEN** it renders `[a](/teacher/courses)`, `[b](page.html)`, `[c](#top)` and `[d](mailto:someone@example.com)`
- **THEN** the labels "a", "b", "c" and "d" are shown as plain text with no `a` element and no address

#### Scenario: web-content-items/R4-S8 An image is shown as its alt text
- **GIVEN** the renderer
- **WHEN** it renders `![a cat on a mat](https://example.com/cat.png)`, `![](https://example.com/empty.png)`, `![x](data:image/png;base64,AAAA)`, `![a *b* [l](javascript:x) c](https://example.com/u.png)`, `![Tom &amp; Jerry](https://example.com/t.png)`, `![costs \$5](https://example.com/c.png)`, `![area $x^2$](i.png)`, `![$x$](i.png)`, `![$$a$$](i.png)` and the three lines `![see`, `$$a$$`, `](i.png)`
- **THEN** the root shows "a cat on a mat", "x", "a b l c", "Tom & Jerry" and "costs $5" as plain text (not `![x](...)` and not the address) and shows nothing for the empty alt text
- **AND** a formula in an image alt on one line is left out of the shown text: `![area $x^2$](i.png)` shows "area ", and `![$x$](i.png)` and `![$$a$$](i.png)` show nothing, with no formula drawn and no dollar sign
- **AND** a `$$` line inside an alt wins as a block, as R4-S16 and R5-S27 say for links and emphasis: the three lines give the text `![see`, a display formula group with the source `a` and the text `](i.png)`
- **AND** the root contains no `img`, `em` or `a` element and makes no request for any of the image addresses

#### Scenario: web-content-items/R4-S9 Heading levels follow the level given by the caller
- **GIVEN** the renderer with a heading level of 3
- **WHEN** it renders the text `# One`, `## Two` and `###### Six`, and in a second run the text `### Three` and `# Four`, and in a third run with a heading level of 5 the text `# One`, `## Two` and `### Three`
- **THEN** in the first run "One" is an `h3`, "Two" is an `h4` and "Six" is an `h5` (level 6 would be `h8`, capped at `h6`, and then limited to one level deeper than "Two")
- **AND** in the second run "Three" is an `h3`, because the first heading is at most the given level, and "Four" is an `h3`
- **AND** in the third run "One" is an `h5`, "Two" is an `h6` and "Three" is an `h6`
- **AND** no heading is more than one level deeper than the heading before it in the same text, none is deeper than `h6`, and no heading has an `id` attribute

#### Scenario: web-content-items/R4-S10 Empty text renders nothing
- **GIVEN** the renderer
- **WHEN** it renders the empty text, a text of spaces and line breaks, and a text that gives no output
- **THEN** the root has no child node and no placeholder text, and in a browser it has a height of zero

#### Scenario: web-content-items/R4-S11 The root carries the content language
- **GIVEN** the UI language `en` and the renderer given the content language `ru`, and in a second run the UI language `ru` and the content language `ru`
- **WHEN** the renderer shows any text
- **THEN** the root has `lang="ru"` in both runs, and the same text rendered with the content language `en` has `lang="en"`
- **AND** the content language is a required input: the renderer has no default and does not read it from the UI language

#### Scenario: web-content-items/R4-S12 Russian text is rendered the same way
- **GIVEN** the renderer with the content language `ru`
- **WHEN** it renders `## Времена глагола`, a paragraph with **жирный** и *курсив*, a list, a table with Cyrillic cells and a link `[справка](https://example.com)`
- **THEN** the root shows the elements of R4-S1 with the Cyrillic text intact
- **AND** the link carries the Russian hint "(откроется в новой вкладке)" in a span with `lang="ru"` when the UI language is `ru`, and the English hint in a span with `lang="en"` when the UI language is `en`

#### Scenario: web-content-items/R4-S13 Deeply nested text does not hang or crash
- **GIVEN** the renderer, whose Markdown parser allows 20 levels of nesting
- **WHEN** it renders the text `first`, a blank line, 500 nested block quote markers (`> > > ...`) followed by `tail text`, a blank line and `last`, and the same with 500 nested list levels in place of the quotes
- **THEN** it returns without throwing and within one second
- **AND** for the quotes the nesting stops at 20 nested block quotes (the innermost empty), the text that followed the markers is dropped, and "first" and "last" render as paragraphs
- **AND** for the lists the nesting stops within the bounds (at most 10 nested lists; a list level counts as two), "first" renders as a paragraph, and everything after the limit is dropped, "last" included

#### Scenario: web-content-items/R4-S14 Table alignment markers become classes, not styles
- **GIVEN** the renderer, under the Content Security Policy of the running stack in a browser
- **WHEN** it renders a table whose delimiter row is `|:--|--:|:-:|--|`
- **THEN** the Markdown HTML holds no `style` attribute, and the cells of the first, second and third column carry an alignment class (start, end and centre) and the fourth none
- **AND** in a browser the cells are aligned to the start, the end and the centre, and the browser reports no Content Security Policy violation and no console error

#### Scenario: web-content-items/R4-S15 Text over the size cap is shown as plain text
- **GIVEN** the renderer
- **WHEN** it renders a text of exactly 100000 characters that begins `**bold** $x$` and a text of 100001 characters that begins the same
- **THEN** the first is rendered as Markdown, with a `strong` element and a formula
- **AND** the second is shown as one `p` whose `textContent` equals the input, carrying the plain-text class (`white-space: pre-wrap`) and no `br`, with no `strong`, no formula and no link, and it returns without throwing and within one second
- **AND** in a browser the lines of that text are kept (computed `white-space` is `pre-wrap`)
- **AND** the Markdown step (the text to the HTML string, without drawing the formulas), run in Node, returns for a text of 100000 characters made of `[$1` repeated within 300 ms (the best of three runs after a warm-up), with no formula placeholder

#### Scenario: web-content-items/R4-S16 A link whose label holds a `$$` formula stays a link with an inline formula
- **GIVEN** the renderer with the UI language `en`
- **WHEN** it renders `Before.`, a blank line, `[$$\frac{a}{b}$$](https://example.com)`, a blank line and `After.`; the text `See [the proof $$a$$ here](https://example.com).`; the text `Read the gypsy jug [proof that $$\frac{a}{b}$$ holds](https://example.com) Ёлка Йод now.`; and the text `[the $a$ link](https://example.com)`; and in a second run the three lines `[see`, `$$a$$` and `here](https://example.com)` (a `$$` line inside a link label that spans lines)
- **THEN** each text of the first run holds exactly one `a` element, its `href` is `https://example.com`, and its label, its formula and the "(opens in a new tab)" hint of R4-S5 are inside it
- **AND** each formula is drawn inline as R5-S26 says (no KaTeX display element, and the inline wrapper carries no `tabindex` attribute inside a link, as R4-S19 says), and no text of the first run holds an element with `role="group"`, so the link is the only tab stop
- **AND** in a browser at 1280 px the link is inline: the paragraph of the third text is a single line, with "Read the gypsy jug proof that", the formula, "holds Ёлка Йод now." on it
- **AND** in a browser the formula inside each link carries a rule under it as wide as the formula's wrapper (not the link or the column), `--border-width` thick and in the link's text colour, and the link's text keeps its underline
- **AND** with the link focused by Tab it shows the global focus ring
- **AND** in the second run the `$$a$$` line is a display formula in its own group that interrupts the paragraph (R5-S14): the block wins, there is no `a` element, and the lines before and after it show as text with their link markers, `[see` and `here](https://example.com)`, the address included

#### Scenario: web-content-items/R4-S17 A link inside a kept link is shown as its label
- **GIVEN** the renderer
- **WHEN** it renders `[see <https://b.com> here](https://a.com)`
- **THEN** there is exactly one `a` element, its `href` is `https://a.com`, and no `a` element sits inside another
- **AND** the whole label "see https://b.com here" and the "(opens in a new tab)" hint are inside that one link (the inner address shows as plain text)

#### Scenario: web-content-items/R4-S18 A link with no name is dropped
- **GIVEN** the renderer with the UI language `en`
- **WHEN** it renders one paragraph that holds `Before`, the links `[](https://a.com)`, `[![](i.png)](https://a.com)` (an image with an empty alt), `[ ](https://a.com)`, `[&nbsp;](https://a.com)`, `[&#8203;](https://a.com)`, `[*![](i.png)*](https://a.com)` (an empty emphasis), `` [` `](https://a.com) `` (a code span of one space), `[![ ](i.png)](https://a.com)` (an alt of one space), a label that is only a line break (`[` ends one line, `](https://a.com)` starts the next) and `[![$x$](i.png)](https://d.com)` (a formula inside an image alt), and `after`; and in a second run `[![a cat](i.png)](https://b.com)`, `[$x$](https://c.com)` and `[a&#8203;](https://e.com)`
- **THEN** the first run holds no `a` element, no "(opens in a new tab)" hint, no `img` element and no element that Tab can reach, the address is not shown, and "Before" and "after" show
- **AND** what a dropped link's label held stays in place as plain content (its white space and invisible characters, an empty `em`, a `code` element of one space), and nothing is added in place of the link
- **AND** a link has a name only when its label, as rendered, shows a drawn formula or text: a character of literal text, escapes and entities, code span content, image alt or line breaks that matches neither `\s` nor `\p{Default_Ignorable_Code_Point}` (ECMAScript regular expression, `u` flag); a formula inside an image alt is not drawn (the alt text drops it), so it is no name
- **AND** in the second run each link stays one `a` element with its hint: an image alt with visible text, a drawn formula and visible text beside an invisible character are names

#### Scenario: web-content-items/R4-S19 No element inside a link has a tabindex
- **GIVEN** the renderer with the UI language `en`
- **WHEN** it renders `[$a$](https://example.com)`, `[$$\frac{a}{b}$$](https://example.com)`, `[the $a$ link](https://example.com)` and the plain text `A $a$ formula.`, and in a second run, in a column narrower than the formula, `[$$\frac{a_{1} + a_{2} + a_{3} + a_{4} + a_{5} + a_{6} + a_{7} + a_{8} + a_{9} + a_{10} + a_{11} + a_{12} + a_{13} + a_{14} + a_{15} + a_{16} + a_{17} + a_{18}}{b_1 + b_2}$$](https://example.com)` (a fraction has no break point, so it does not wrap)
- **THEN** no `a` element of the first run holds a descendant with a `tabindex` attribute, with `role="group"` or with an `aria-label`, whether the formula is wide or not
- **AND** the inline wrapper of the plain text keeps `tabindex="-1"` as R5-S26 says
- **AND** in the second run the link is reached by Tab with the global focus ring, and the formula is not clipped: the part beyond the column can be scrolled to (a browser may add its own tab stop after the link for it; the renderer adds none)

### Requirement: R5 Formulas

The shared content renderer SHALL render `$...$` inline and `$$...$$` display formulas with bundled KaTeX under fixed delimiter rules and a length cap, `trust` off, expansion and size limits, no console warnings and no HTML string. A `$$...$$` formula SHALL be a display block only in the allowed places, with one block gap, and inline elsewhere. A formula that cannot be rendered SHALL show its TeX source in an error node named in the UI language, and the rest of the text SHALL still render.

#### Scenario: web-content-items/R5-S1 An inline formula is rendered inside a sentence
- **GIVEN** the renderer
- **WHEN** it renders `The root is $x = \frac{-b}{2a}$ here.`
- **THEN** the paragraph holds the text "The root is ", one KaTeX formula element with the fraction drawn, and the text " here."
- **AND** the formula is inline, not a block (in a browser it sits on the same line as the text around it, and the paragraph stays one line where it fits), and the TeX source is not shown as text

#### Scenario: web-content-items/R5-S2 A display formula on its own line between paragraphs is a block with the reference gap
- **GIVEN** the renderer with the UI language `en`, in a browser at 1280 px
- **WHEN** it renders `gypsy jug`, a blank line, `$$\frac{a}{b}$$`, a blank line and `Ёлка Йод`, and the text `$$E = mc^2$$`
- **THEN** each formula is a KaTeX display element in its own scroll group (`role="group"`, `tabindex="0"`, named "Formula, scrolls sideways"), centred (its centre is within 2 px of the centre of the column), and in the first text the paragraphs "gypsy jug" and "Ёлка Йод" are separate blocks above and below the group
- **AND** the gap from the group's box to the box of each neighbouring paragraph equals `--space-block` within 1 px; this is the reference gap, one rule for every allowed place of a display formula (R5-S14, R5-S17 to R5-S25 and R5-S33): the gap from the group's box to a neighbouring box is the larger of `--space-block` and that neighbour's own margin on the side facing the group (its computed style), within 1 px, with no other gap and no exception per place
- **AND** a box is an element's border box; text with no element of its own (an item of a tight list) is measured by the box of its lines
- **AND** the formula's ink is inside the group's box and not clipped, and with the group focused its focus ring is whole and lies at least `--space-block` minus (`--focus-offset` plus `--border-width-strong`) from every neighbouring box
- **AND** no dollar sign is shown; a `$$` written anywhere else is drawn inline (R4-S16, R5-S26 to R5-S30)

#### Scenario: web-content-items/R5-S3 Dollar signs that are not formulas stay text
- **GIVEN** the renderer
- **WHEN** it renders `It costs $5 and $10 today.`, `Pay \$5 or \$10.`, `$ x $`, `$a\\$` (the closing dollar sign follows an escaped backslash), a code span `` `$x$` `` and a code block holding `$x$`
- **THEN** the first text shows exactly as written, the second shows "Pay $5 or $10." with no formula, and `$ x $` shows as written, and `$a\\$` shows `$a\$` (markdown-it turns the escaped backslash into one backslash) with no formula
- **AND** the code span and the code block show `$x$` as code and no KaTeX element is created for any of them

#### Scenario: web-content-items/R5-S4 An inline formula does not cross a line break
- **GIVEN** the renderer
- **WHEN** it renders the text of two lines `a $x +` and `y$ b` in one paragraph
- **THEN** the paragraph shows "a $x + y$ b" as text with no formula

#### Scenario: web-content-items/R5-S5 Formulas are drawn without HTML strings
- **GIVEN** the renderer, and a spy on `katex.renderToString`
- **WHEN** it renders text with an inline and a display formula
- **THEN** the formulas are drawn by `katex.render` into placeholder elements that the Markdown output carries with the TeX source as text, and `katex.renderToString` is not called
- **AND** the Markdown HTML string given to the page, with a table that has alignment markers, holds no KaTeX markup and no `style` attribute; this is a statement about that string only

#### Scenario: web-content-items/R5-S6 Untrusted commands create no link, image or attribute
- **GIVEN** the renderer, and a `window.__injected` flag that is not set
- **WHEN** it renders `$\href{javascript:window.__injected=true}{click}$`, `$\url{https://example.com}$`, `$\includegraphics{https://example.com/x.png}$`, `$\htmlClass{x}{a}$`, `$\htmlId{x}{a}$`, `$\htmlStyle{color:red}{a}$` and `$\htmlData{k=v}{a}$`
- **THEN** each formula shows the error node of R5-S9 with its TeX source as text, the argument is not dropped silently, and the root contains no `a` element, no `img` element, no `href`, no element with `class="x"`, none with `id="x"`, none with a `data-k` attribute and none whose `style` holds `color:red`
- **AND** `window.__injected` is not set after each formula is activated

#### Scenario: web-content-items/R5-S7 A self-recursive macro stops at the expansion limit
- **GIVEN** the renderer
- **WHEN** it renders `$\def\a{\a\a}\a$` and `$\def\a{\a}\a$`
- **THEN** each formula returns within one second with the error node of R5-S9 holding the TeX source, and the text after it renders normally
- **AND** the page does not hang, and no expansion beyond 100 is made

#### Scenario: web-content-items/R5-S8 A huge size is limited
- **GIVEN** the renderer
- **WHEN** it renders `$\rule{1000em}{1em}$` and `$\hspace{1000em}x$`
- **THEN** the drawn width of the rule and the drawn width of the space, each measured in a browser, is at most 10em of the formula's font size
- **AND** the formula does not widen the page

#### Scenario: web-content-items/R5-S9 A broken formula shows its source in an error node
- **GIVEN** the renderer with the UI language `en`, and in a second run `ru`
- **WHEN** it renders `Before $\frac{1}{$ and $\fraq{1}{2}$ after.`
- **THEN** each broken formula is an error node holding the TeX source as text (`\frac{1}{` and `\fraq{1}{2}`), with a visually hidden prefix "Formula error:" in `en` and "Ошибка в формуле:" in `ru`
- **AND** the error node has no `title` attribute, is shown with a wavy underline and the danger text colour, and the text "Before", "and" and "after." around it renders normally
- **AND** the renderer throws nothing, whatever error the formula raises, the error node is built with text nodes and not with HTML, and a source such as `$<img src=x onerror=1>$` is a formula that shows as text with no `img` element

#### Scenario: web-content-items/R5-S10 KaTeX logs no console warnings
- **GIVEN** the renderer and a spy on `console.warn` and `console.error`
- **WHEN** it renders `$\text{скорость}$`, `$é$`, `$\htmlClass{x}{a}$` and `$x_a_b$`
- **THEN** no call is made to `console.warn` and none to `console.error`, and the refused `\htmlClass` formula shows its error node without a console message

#### Scenario: web-content-items/R5-S11 Cyrillic text inside a formula is rendered
- **GIVEN** the renderer with the content language `ru`
- **WHEN** it renders `$v = \frac{\text{путь}}{\text{время}}$`
- **THEN** the formula shows the words "путь" and "время" as text inside the fraction, and no error node
- **AND** the words inside `\text{}` use the body font of the page, not a serif fallback

#### Scenario: web-content-items/R5-S12 KaTeX comes from the application's own files
- **GIVEN** the application build output and a page that shows a formula
- **WHEN** the build is inspected and the page loads
- **THEN** the build holds the KaTeX code, style sheet and fonts, and every request the page makes for them goes to the application's own domain
- **AND** no request goes to another host

#### Scenario: web-content-items/R5-S13 An error that is not a parse error is caught per formula
- **GIVEN** the renderer, with `katex.render` made to throw a `RangeError` ("Maximum call stack size exceeded") for the formula `$x^{x^{x}}$` only
- **WHEN** it renders `Before $x^{x^{x}}$ and $y$ after`
- **THEN** the first formula is the error node of R5-S9 holding its TeX source, the formula `$y$` is drawn, and "Before", "and" and "after" render normally
- **AND** the renderer throws nothing, and a formula of 990 nested brace pairs (a source under the cap of R5-S15) renders without throwing and within one second, as a drawn formula or as the error node

#### Scenario: web-content-items/R5-S14 A display formula may span lines, interrupt a paragraph and hold lines that look like block syntax
- **GIVEN** the renderer, in a browser at 1280 px for the gaps
- **WHEN** it renders the five lines `before`, `$$`, `E = mc^2`, `$$` and `after` with no blank line between them; in a second run the six lines `$$`, `- a`, `+ b`, `> c`, `x`, `$$`; in a third run the four lines `$$`, `# d`, `x`, `$$`; in a fourth run the lines `$$`, a blank line, `E = mc^2`, a blank line and `$$`; in a fifth run the six lines `before`, `$$\begin{aligned}`, `a &= b \\`, `- c &= d`, `\end{aligned}$$` and `after` with no blank line between them; and in a sixth run the three lines `$$a +`, `+ b`, `$$`, and as another text the three lines `$$`, `> a +`, `b$$`; and in a seventh run the three lines `$$`, `a` and `b $$c$$`
- **THEN** the first run gives the paragraph "before", one display formula drawn from `E = mc^2` in its own group, and the paragraph "after", with the reference gap of R5-S2 between the group and each paragraph, and no dollar sign is shown
- **AND** the second run gives one display formula in its own group whose TeX source is the four lines `- a`, `+ b`, `> c` and `x`, and the root holds no list and no block quote
- **AND** the third run gives one display formula group whose TeX source is `# d` and `x` (KaTeX refuses a bare `#`, so the group holds the error node of R5-S9 with that source), and the root holds no heading
- **AND** in the fourth run no formula is drawn and the dollar signs show as text, and an inline `$...$` formula still does not cross a line break (R5-S4)
- **AND** the fifth run gives the paragraph "before", one display formula in its own group whose TeX source is the four lines `\begin{aligned}`, `a &= b \\`, `- c &= d` and `\end{aligned}`, and the paragraph "after", with the reference gap of R5-S2 between the group and each paragraph; the root holds no list and no dollar sign is shown (a `$$` line may hold source: the opening `$$` starts its line and the closing `$$` ends its line. A `$$` counts as a delimiter only with an even number of backslashes, none included, right before it. A later line that starts with `$$` closes the block only when it holds nothing but `$$` and trailing spaces or tabs, and any other such line stops the search with no block (R5-S31); a later line that does not start with `$$` closes the block when it ends with a counting `$$`, and is formula text otherwise)
- **AND** each text of the sixth run gives one display formula in its own group, whose TeX source is the lines `a +` and `+ b`, and the lines `> a +` and `b`, and the root holds no list and no block quote
- **AND** the seventh run gives one display formula group whose TeX source is `a` and `b $$c` (the last line does not start with `$$`, so it closes the block; KaTeX refuses the `$$` inside, so the group holds the error node of R5-S9)

#### Scenario: web-content-items/R5-S15 A formula over the length cap stays text
- **GIVEN** the renderer
- **WHEN** it renders an inline formula `$...$` whose TeX source is exactly 2000 characters and one of 2001 characters, each in a sentence; a display formula `$$...$$` of each length on a line of its own between blank lines; a `$$...$$` formula of each length in a sentence; and, padded with white space, `$$ <source> $$` on a line of its own, `a $$ <source> $$ b`, the three lines `$$`, `<source>`, `$$`, and `a $$`, `<source>`, `$$ b` on three lines, each with a source of 2000 and of 2001 characters
- **THEN** the length is that of the TeX source with the white space around it removed, the same on a line of its own and in a sentence
- **AND** the formulas of 2000 characters are drawn: those on lines of their own as display formulas in their groups, those in sentences inline
- **AND** the 2001-character sources show as text with their dollar signs, with no formula and no group
- **AND** the text around them renders normally, and each text returns without throwing and within one second
- **AND** the Markdown step (the text to the HTML string, without drawing the formulas), run in Node, returns for a text of 100000 characters made of `$1` repeated within 300 ms (the best of three runs after a warm-up), with no formula placeholder

#### Scenario: web-content-items/R5-S16 A macro defined in one formula does not reach another
- **GIVEN** the renderer
- **WHEN** it renders `$\gdef\q{1}$` and then `$\q$` in the same text, and `$\q$` alone in a second render
- **THEN** the first formula is drawn, and each `$\q$` shows the error node of R5-S9 with its TeX source (the control sequence is undefined)

#### Scenario: web-content-items/R5-S17 A display formula at the start or the end of the content
- **GIVEN** the renderer, in a browser at 1280 px
- **WHEN** it renders the text `$$\frac{a}{b}$$` alone; `$$\frac{a}{b}$$`, a blank line and `gypsy jug`; `gypsy jug`, a blank line and `$$\frac{a}{b}$$`; and, each as the whole text, `- $$\frac{a}{b}$$` and `> $$\frac{a}{b}$$`
- **THEN** each formula is a display formula in its own group, and the gap between a group and a neighbouring paragraph is the reference gap of R5-S2
- **AND** a group that is the first top-level block starts at the root's top edge, and one that is the last top-level block ends at the root's bottom edge
- **AND** for the list and the block quote no margin escapes the root: the root's box starts and ends at the host's content edges, and the space around the group stays inside the root

#### Scenario: web-content-items/R5-S18 A display formula next to a heading
- **GIVEN** the renderer, in a browser at 1280 px
- **WHEN** it renders `## Ёлка Йод`, a blank line, `$$\frac{a}{b}$$`, a blank line, `## Gypsy jug`, a blank line and `gypsy jug`
- **THEN** the formula is a display formula in its own group between the two headings
- **AND** the gap from the box of "Ёлка Йод" to the group and the gap from the group to the box of "Gypsy jug" are each the reference gap of R5-S2 within 1 px: `--space-block` above the group (the heading's own bottom margin, `--space-group`, is smaller) and `--space-section` below it (the heading's own top margin is larger)

#### Scenario: web-content-items/R5-S19 A display formula next to a code block, a table or a thematic break
- **GIVEN** the renderer, in a browser at 1280 px
- **WHEN** it renders, separated by blank lines, `gypsy jug`, `$$\frac{a}{b}$$`, a fenced code block holding `gypsy jug`, `$$\frac{a}{b}$$`, the table `| Ёлка | Йод |`, `|---|---|`, `| a | b |`, `$$\frac{a}{b}$$`, the thematic break `---` and `$$\frac{a}{b}$$`; and in a second run the tight list whose first item is `- $$\frac{a}{b}$$` followed, indented by two spaces, by a fenced code block (a line of three backticks, `gypsy jug`, a line of three backticks), and whose second item is `- Ёлка Йод`
- **THEN** the gap between a group and a code region or a table region, in either order, is the reference gap of R5-S2 within 1 px, box to box, and so is the gap between a group and the thematic break, which there is the rule's own margin `--space-section` (larger than `--space-block`)
- **AND** in the second run the code region starts the reference gap below the group's box, so the two do not overlap, and the focused group's ring touches no part of the code region

#### Scenario: web-content-items/R5-S20 Two display formulas in a row
- **GIVEN** the renderer, in a browser at 1280 px
- **WHEN** it renders `gypsy jug`, a blank line, `$$a$$` and `$$b$$` on two lines with no blank line between them, a blank line, `$$c$$`, a blank line and `Ёлка Йод`
- **THEN** there are three display formulas, each in its own group, in the order of the text
- **AND** the gap between two consecutive groups is the reference gap of R5-S2 within 1 px, with or without a blank line between them, and a focused group's ring lies at least `--space-block` minus (`--focus-offset` plus `--border-width-strong`) from the other group's box

#### Scenario: web-content-items/R5-S21 A display formula as a block of a list item
- **GIVEN** the renderer with the content language `ru`, in a browser at 1280 px
- **WHEN** it renders the tight list `1. gypsy jug`, `2. $$\frac{a}{b}$$`, `3. Ёлка Йод`; the loose list `- gypsy jug`, a blank line, `- $$\frac{a}{b}$$`, a blank line, `- Ёлка Йод`; the tight list `- $$\frac{a}{b}$$`, `  gypsy jug`, `- Ёлка Йод` (the formula first in its item, then text); the tight list `- gypsy jug`, `  $$\frac{a}{b}$$`, `  Ёлка Йод` (the formula between the item's text lines); and the tight list `- gypsy jug`, `  $$\frac{a}{b}$$`, `- Ёлка Йод` (the formula last in its item)
- **THEN** each formula is a display formula in its own group inside its `li`, and the `li` keeps its marker (`display: list-item`)
- **AND** the gap from the group's box to each neighbouring box (the previous item, the item's own text and the next item, whichever are there) is the reference gap of R5-S2 within 1 px, in the tight and the loose list alike, while two neighbouring items with no formula between them stay `--space-adjacent` apart
- **AND** with the group focused its ring lies at least `--space-block` minus (`--focus-offset` plus `--border-width-strong`) from those boxes, so it touches no descender of "gypsy jug" and no mark over Ё or Й

#### Scenario: web-content-items/R5-S22 A display formula followed by a nested list in the same item
- **GIVEN** the renderer, in a browser at 1280 px
- **WHEN** it renders `- gypsy jug`, `- $$\frac{a}{b}$$`, `  - Ёлка Йод`, `- three`; the text `- $$a$$`, `  - gypsy jug`; the text `- $$a$$`, a blank line, `  - Ёлка`; and the text `- $$a$$`, `  1. gypsy jug`
- **THEN** each formula is a display formula in its own group, and the nested list is in the same `li` below it
- **AND** the gap from the group's box to the nested list's first item is the reference gap of R5-S2 within 1 px (the nested list's own top gap does not add to it), and in the first text the gap from "gypsy jug" above to the group is the reference gap too
- **AND** with the group focused its ring touches no glyph of the nested item (it lies at least `--space-block` minus (`--focus-offset` plus `--border-width-strong`) from that item's box)

#### Scenario: web-content-items/R5-S23 A display formula as the first block of a nested item
- **GIVEN** the renderer, in a browser at 1280 px
- **WHEN** it renders `- gypsy jug`, a blank line, `  - $$a$$`, `- Ёлка Йод` (a loose parent item), and `- gypsy jug`, `  - $$a$$`, `- Ёлка Йод` (a tight parent item)
- **THEN** each formula is a display formula in its own group, first in the nested item
- **AND** under both parents the gap from the box of the parent's text "gypsy jug" to the group is the reference gap of R5-S2 within 1 px, never the parent's paragraph gap plus the nested list's gap, and the gap from the group to the item "Ёлка Йод" is the reference gap too

#### Scenario: web-content-items/R5-S24 A display formula that ends a list, followed by a paragraph
- **GIVEN** the renderer, in a browser at 1280 px
- **WHEN** it renders `- gypsy jug`, `- $$\frac{a}{b}$$`, a blank line and `Ёлка Йод`
- **THEN** the formula is a display formula in its own group in the last item, and "Ёлка Йод" is a paragraph after the list
- **AND** the gap from the group's box to the paragraph's box is the reference gap of R5-S2 within 1 px (the list's own bottom gap does not add to it)

#### Scenario: web-content-items/R5-S25 A display formula in a block quote
- **GIVEN** the renderer, in a browser at 1280 px
- **WHEN** it renders `gypsy jug`, a blank line, `> $$\frac{a}{b}$$`, `> Ёлка Йод` (the formula first in the quote), and `> gypsy jug`, `> $$\frac{a}{b}$$`, `> Ёлка Йод` (the formula between two paragraphs of the quote)
- **THEN** each formula is a display formula in its own group inside the `blockquote`
- **AND** the gap from the group's box to each neighbouring paragraph, inside or outside the quote, is the reference gap of R5-S2 within 1 px, and the quote's start-side rule runs alongside the group

#### Scenario: web-content-items/R5-S26 A `$$` formula inside paragraph text is drawn inline
- **GIVEN** the renderer
- **WHEN** it renders `Before $$a^2 + b^2 = c^2$$ after`, `gypsy $$\frac{a}{b}$$ jug`, and the two lines `a $$x +` and `y$$ b` in one paragraph
- **THEN** each text is one paragraph that holds its text before and after and one formula drawn as an inline formula exactly as a `$...$` formula is (R5-S1): KaTeX in text style with no display element, in the inline wrapper, which while the formula fits its line has `tabindex="-1"`, no `role` and no tab stop (a formula wider than its line is R6-S8)
- **AND** no dollar sign is shown, and in a browser at 1280 px each formula sits on the same line as the text around it and the paragraph is a single line

#### Scenario: web-content-items/R5-S27 A `$$` formula inside emphasis is drawn inline
- **GIVEN** the renderer
- **WHEN** it renders `**gypsy $$\frac{a}{b}$$ jug**`, `*$$\frac{a}{b}$$*` and `x **$$a$$** y`; and in a second run the three lines `**gypsy`, `$$a$$` and `jug**` (a `$$` line inside emphasis that spans lines)
- **THEN** each formula of the first run is drawn inline as R5-S26 says, inside its `strong` or `em` element, with no element with `role="group"` (these formulas fit their line; a wider one is R6-S8)
- **AND** in the second run the `$$a$$` line is a display formula in its own group that interrupts the paragraph (R5-S14): the block wins, there is no `strong` element, and the lines before and after it show as text with their asterisks, `**gypsy` and `jug**`

#### Scenario: web-content-items/R5-S28 A `$$` formula inside a heading is drawn inline
- **GIVEN** the renderer
- **WHEN** it renders `## Area $$\frac{a}{b}$$ of Ёлка` and `## $$a$$`
- **THEN** each text is one heading that holds its formula drawn inline as R5-S26 says, with no element with `role="group"` (the formula fits its line; a wider one is R6-S8)

#### Scenario: web-content-items/R5-S29 A `$$` formula inside a table cell is drawn inline
- **GIVEN** the renderer
- **WHEN** it renders the table `| Ёлка | $$\frac{a}{b}$$ |`, `|---|---|`, `| gypsy | jug |`
- **THEN** the second header cell holds the formula drawn inline as R5-S26 says, and, while the formula fits its line, the table's scroll region is the only element with `role="group"` (a wider one is R6-S8)

#### Scenario: web-content-items/R5-S30 A line that starts with `$$` and has text after the closing `$$` is a paragraph
- **GIVEN** the renderer
- **WHEN** it renders `$$\frac{a}{b}$$ gypsy jug` and `$$a$$ $$b$$`; the three lines `$$\begin{aligned}`, `a &= b`, `\end{aligned}$$ (1)`; and the three lines `$$`, `a`, `$$ (1)`
- **THEN** each text is one paragraph whose formulas are drawn inline as R5-S26 says, with the text after the first formula kept (" gypsy jug" in the first text, " (1)" in the third and the fourth), and, while the formulas fit their line, no element with `role="group"` (a wider one is R6-S8): the closing `$$` of a block must end its line

#### Scenario: web-content-items/R5-S31 A `$$` that does not make a formula stays text
- **GIVEN** the renderer
- **WHEN** it renders `$$\frac{a}{b}`, `gypsy jug`, a blank line, `Ёлка Йод`, a blank line and `$$c$$` (an unclosed `$$`, then a formula); the text `$$ $$`; the two lines `$$` and `$$`; the line `    $$a$$` (indented four spaces); and the lines `$$\begin{aligned}`, `a &= b`, a blank line and `\end{aligned}$$` (source on both `$$` lines, a blank line inside); and, each as a whole text, the lines `$$`, `a`, `$$b$$`; the lines `$$a`, `b`, `$$c$$`; the lines `$$`, `a`, `$$$`; the lines `$$`, `a`, `$$$$`; the lines `$$`, `a`, `$$ $$`; and the lines `- $$x`, `- y$$`, `- z`
- **THEN** in the first text one paragraph shows `$$\frac{a}{b}` and `gypsy jug` as text, the dollar signs included, "Ёлка Йод" is a paragraph of its own, and `$$c$$` is a display formula in its own group: the unclosed `$$` takes no following text
- **AND** in the text with the blank line inside, the blank line ends the search: two paragraphs show `$$\begin{aligned}` with `a &= b`, and `\end{aligned}$$`, as text with their dollar signs, with no formula and no element with `role="group"`
- **AND** `$$ $$` and the two `$$` lines show their dollar signs as text, with no formula and no element with `role="group"` (no empty tab stop)
- **AND** the indented line is a code block that shows `$$a$$` as code, with no formula
- **AND** the lines `$$`, `a`, `$$b$$` show `$$` and `a` as text in a paragraph, followed by one display formula group with the source `b`; the lines `$$a`, `b`, `$$c$$` show `$$a` and `b` as text, followed by one display formula group with the source `c`
- **AND** a later line that starts with `$$` and holds more than `$$` opens no block from the first line: the texts ending in `$$$`, `$$$$` and `$$ $$` are each one paragraph with `a` drawn as an inline formula and then `$`, `$$` and `$$` as text, with no element with `role="group"`
- **AND** `- $$x`, `- y$$`, `- z` is a list of three items that show `$$x`, `y$$` and `z` as text, with no formula

#### Scenario: web-content-items/R5-S32 Parsing `$$` stays linear in the length of the text
- **GIVEN** the renderer's Markdown step (the text to the HTML string, without drawing the formulas), run in Node
- **WHEN** it parses a text of 100000 characters made of `$$a$$ ` repeated on one line, and a text of 100000 characters made of lines `$$x`
- **THEN** each parse returns within 100 ms
- **AND** in the first text every `$$a$$` is an inline formula placeholder and none is a display formula group, as R5-S30 says

#### Scenario: web-content-items/R5-S33 A display formula after a nested list in the same item
- **GIVEN** the renderer, in a browser at 1280 px
- **WHEN** it renders the tight list `- gypsy jug`, `  - Ёлка Йод`, `  $$\frac{a}{b}$$`, `- three` (the formula indented to the first item's content, after its nested list)
- **THEN** the formula is a display formula in its own group in the first `li`, after the nested list and not inside the nested item, and "three" is the second item
- **AND** the gap from the box of the nested item "Ёлка Йод" to the group's box is the reference gap of R5-S2 within 1 px (the nested list's own zero bottom margin does not lower it), and the gap from the group to the item "three" is the reference gap too
- **AND** with the group focused its ring lies at least `--space-block` minus (`--focus-offset` plus `--border-width-strong`) from those boxes, so it touches no descender and no mark over Ё or Й

#### Scenario: web-content-items/R5-S34 A backslash before `$$`
- **GIVEN** the renderer
- **WHEN** it renders, each as a whole text, the one-line texts `$$x = 5\$$$`, `$$\$$$`, `$$a\\$$` and `$$a\$$`; the sentences `x $$x = 5\$$$ y`, `x $$a\\$$ y` and `x $$a\$$ y`; `$a\$$` and `$x = 5\$$`; the two lines `$$`, `a\$$`; the lines `$$`, `a\\$$`; the lines `$$`, `a\$$$`; the lines `$$`, `x = \$$`, `$$`; the lines `$$`, `a`, `$$b\$$`; and the lines `$$a\$$`, `b$$`
- **THEN** a `$$` with an odd number of backslashes before it closes nothing: `$$x = 5\$$$`, `$$\$$$` and `$$a\\$$` are each one display formula group with the sources `x = 5\$`, `\$` and `a\\`, while `$$a\$$` is a paragraph that shows `$$a$$` as text with no formula
- **AND** in the sentences, `x $$x = 5\$$$ y` and `x $$a\\$$ y` hold one inline formula with the sources `x = 5\$` and `a\\`, `x $$a\$$ y` shows `x $$a$$ y` as text, and `$a\$$` and `$x = 5\$$` are inline formulas with the sources `a\$` and `x = 5\$`
- **AND** the lines `$$`, `a\$$` make no formula and show their dollar signs as text; the lines `$$`, `a\\$$` give a display group with the source `a\\`, and `$$`, `a\$$$` one with the source `a\$`
- **AND** `$$`, `x = \$$`, `$$` is one display group with the source `x = \$$` (it holds the error node of R5-S9) and no paragraph after it; `$$a\$$`, `b$$` is one display group with the source `a\$$`, `b` on two lines (also the error node); `$$`, `a`, `$$b\$$` is one paragraph with `a` drawn inline followed by the text `b$$`, with no group

#### Scenario: web-content-items/R5-S35 A display-only source drawn inline shows the error node
- **GIVEN** the renderer with the UI language `en`
- **WHEN** it renders the sources `\tag{1}x`, `\begin{align}a\end{align}`, `\begin{gather}a\end{gather}` and `\begin{equation}a\end{equation}`, each once inside a sentence as `a $$<source>$$ b` and once as `$$<source>$$` on a line of its own
- **THEN** in the sentence each formula is the error node of R5-S9 holding its TeX source, inline, with "a" and "b" shown around it and no element with `role="group"`
- **AND** on a line of its own each is drawn as a display formula in its group, with no error node

#### Scenario: web-content-items/R5-S36 An outdented `$$` line after a list item
- **GIVEN** the renderer
- **WHEN** it renders, with no blank line, `10.  Solve:` followed by `    $$x^2 = 4$$` (indented four spaces); the same with `100. Solve:`; `-    c` followed by `    $$x^2 = 4$$`; the block quote `> 10.  Solve:`, `>     $$x^2 = 4$$`; the five lines `- a`, `   - b`, ` $$`, `x`, `$$` (the opening line indented one space); the three lines `- a`, `   - b`, ` $$x$$`; the four lines `- a`, ` $$`, `x`, `$$`; and the five lines `- a`, `   - b`, `  $$`, `x`, `$$` (the opening line indented two spaces)
- **THEN** in the first four texts the list item holds its own text and then the formula `x^2 = 4` drawn inline, the list inside the `blockquote` in the fourth, with no `pre` or `code` element, no dollar sign and no element with `role="group"`
- **AND** in each of the fifth, sixth and seventh texts the list is followed by one display formula group, outside the list, with the source `x`: the multi-line form gives the same result as the one-line form
- **AND** in the last text `x` is drawn inline inside the nested item "b" and is not moved out of it (there the one-line `  $$x$$` is a display formula group in item "a", so the two forms agree for the line indented one space only)

### Requirement: R6 Reading layout and overflow

The shared content renderer SHALL lay out its text for reading from the design tokens, with code in a monospace system font. Every table, code block and display formula SHALL sit in a keyboard-reachable scroll region named in the UI language, with a cue on a side that has more content. At 360 px wide the page SHALL not scroll sideways, whatever is wide; the wide part scrolls in its region, table cells keep their words, and KaTeX fonts load only from the application's own domain.

#### Scenario: web-content-items/R6-S1 Prose uses the reading typography
- **GIVEN** the renderer shown in a page of 1280 px, with a heading `# Title`, a paragraph, a list, a block quote and a link
- **WHEN** the page is measured
- **THEN** paragraph text has the reading text size and reading line height of the design tokens, and the root is at most the reading width wide
- **AND** text is left aligned, not justified, a heading of level 1 or 2 has the large text size and weight 600, a heading of level 3 to 6 has the reading size and weight 600, and the link is underlined
- **AND** the block quote has a rule on its start side in the tree guide colour and no accent bar

#### Scenario: web-content-items/R6-S2 Code uses the body font
- **GIVEN** the renderer in a page of 1280 px with the UI language `en`
- **WHEN** it renders inline code and a code block, inline code inside a paragraph, a heading, a table cell and a link label, and one paragraph with inline code and one of the same text without it
- **THEN** inline code and the code block use the code font, a stack of system monospace fonts of which nothing is loaded from the network, at 0.9 of the size of the text around them, so that code in a heading, a cell and a link is 0.9 of that parent and never below the small text size
- **AND** the text of the code block is the size of the block (the 0.9 is not applied twice), and a paragraph with inline code is as high as one without
- **AND** both keep the sunken surface fill on a surface host (R6-S10 says the rest), a divider edge and the page radius
- **AND** the code block keeps its line breaks and spaces and does not wrap

#### Scenario: web-content-items/R6-S3 Tables, code blocks and display formulas are keyboard-reachable scroll regions
- **GIVEN** the renderer with the UI language `en`, and in a second run `ru`
- **WHEN** it renders a table, a code block and a display formula, and a user presses Tab through the content
- **THEN** each of the three sits in an element with `role="group"`, `tabindex="0"`, `overflow-x: auto` and an accessible name: "Table, scrolls sideways", "Code, scrolls sideways" and "Formula, scrolls sideways" in `en`, and "Таблица, прокручивается по горизонтали", "Код, прокручивается по горизонтали" and "Формула, прокручивается по горизонтали" in `ru`
- **AND** Tab reaches each region once, in the order of the text, and shows the focus ring on the region; the arrow keys scroll it
- **AND** an inline formula that fits its line has no tab stop; one wider than its line is R6-S8

#### Scenario: web-content-items/R6-S4 A wide table, code line and formula do not scroll the page at 360 px
- **GIVEN** a phone-sized screen of 360 px and the renderer showing a table of five columns with long Cyrillic cells (the last cell of the far, fifth column holds a link `[x](https://e.com)` and an inline formula `$y$`), a code line of 200 characters, a display formula wider than the screen and an unbreakable inline formula wider than the screen
- **WHEN** the page is shown
- **THEN** the page has no horizontal scrolling and no element outside a scroll region is wider than the screen
- **AND** the table, the code block, the display formula and the inline formula each scroll sideways inside their own region and show their whole content when scrolled
- **AND** the page is laid out at the phone's own width, not zoomed out

#### Scenario: web-content-items/R6-S5 Table cells keep their words whole
- **GIVEN** a phone-sized screen of 360 px and a table of five columns whose cells hold the words "Infinitive", "Прошедшее", "Причастие" and "Деепричастие"
- **WHEN** the table is shown
- **THEN** no cell breaks a word into parts, the table scrolls inside its region instead, and each cell is at least 8 characters wide
- **AND** the cells use `--text-base`, header cells have weight 600, and rows are separated by divider lines with no vertical lines

#### Scenario: web-content-items/R6-S6 KaTeX fonts come from the application's own domain only
- **GIVEN** the production build of the content renderer and a page that shows an inline and a display formula
- **WHEN** the page loads under the Content Security Policy of the running stack, in each browser project
- **THEN** every font the page requests is requested from the page's own origin, none is a `data:` address, and the browser reports no font violation
- **AND** the built style sheet holds no `data:` address for a KaTeX font, including the smallest font file

#### Scenario: web-content-items/R6-S7 A scroll region with more content shows a cue on that side
- **GIVEN** a page of 1280 px, and in a second run 360 px, with a table, a code block and a display formula each wider than its region, and one of each that fits
- **WHEN** a region is at rest, scrolled to the middle and scrolled to the end
- **THEN** at rest a region shows a cue on its end side only, in the middle on both sides, and at the end on its start side only; a region that fits shows none
- **AND** the cue is a fade from the tree guide colour to transparent, inside the region, behind its content, with no shadow and no transition, and it hides no text
- **AND** the focus ring of a focused region is the global ring, outside the region and unchanged, and the cue does not touch it
- **AND** the same holds at 360 px, where a table of five columns shows the cue on its cut edge

#### Scenario: web-content-items/R6-S8 An inline formula wider than its line is a keyboard-reachable scroll region
- **GIVEN** the renderer with the UI language `en`, and in a second run `ru`, and an inline formula wider than the column outside a link, one that fits, and one wider inside a link
- **WHEN** the content is shown and a user presses Tab
- **THEN** the wide formula outside a link has `role="group"`, `tabindex="0"` and the accessible name "Formula, scrolls sideways" (ru: "Формула, прокручивается по горизонтали"), is reached once by Tab, shows the global focus ring, and the arrow keys scroll it
- **AND** the formula that fits keeps `tabindex="-1"` and is no tab stop, and the wide one inside a link has none of these attributes (R4-S19)
- **AND** when the window is widened until the formula fits, the wide one goes back to `tabindex="-1"` without `role` and `aria-label`, but not while it has focus: a focused one keeps its attributes and its focus until it loses focus, and the restore happens then
- **AND** the wide formula shows the cue of R6-S7 on its cut edge

#### Scenario: web-content-items/R6-S9 Table cells size to their content and wrap at a cap
- **GIVEN** a page of 360 px, and the renderer showing a table of five columns with short cells, a table of two columns that fits the region, and a table of two columns with one cell of about 190 characters of prose, and a table with one cell that holds a single 60-character URL
- **WHEN** the tables are shown
- **THEN** the table of five columns keeps every cell on one line and scrolls in its region, showing the cue of R6-S7, and each row is one line high
- **AND** the table that fits fills its region
- **AND** the long cell wraps between words at no more than 30 characters of its font and is not truncated, so the table is not several times the width of the region
- **AND** one word longer than the 30-character cap (for example a URL of 60 characters) stays whole and widens its cell past the cap, and the table scrolls in its region (R6-S5)
- **AND** the words of every cell stay whole (R6-S5)

#### Scenario: web-content-items/R6-S10 Inline code differs from its host
- **GIVEN** the renderer shown in the builder preview host, a sunken box, and in a second run in the student reading area, a white surface
- **WHEN** it renders a paragraph with inline code and a code block
- **THEN** on the sunken host the inline code has the surface fill, so it differs from the host fill, and on the surface host it has the sunken fill, in both cases with the divider edge
- **AND** the code block on the sunken host keeps its fill as before
- **AND** the real preview box of the item editor in the builder (`EditorPane.tsx`) carries the sunken host marker `data-surface="sunken"`, so the rule applies there and not only in the fixture

#### Scenario: web-content-items/R6-S11 The focus ring of an ordered list item is clear of its marker
- **GIVEN** a page of 1280 px, and in a second run 360 px, with a numbered list whose items open with a display formula, a code block, a table and a link, and a list that runs to the item `10.`
- **WHEN** the first element of each of these items is focused
- **THEN** its focus ring is at least 2 px from the marker, at `1.` and at `10.`, and the marker does not move
- **AND** the text of an ordered item starts one adjacent space later than before, and a bulleted list is unchanged
- **AND** nested lists keep their block gap, and at 360 px the item text still fits without sideways scrolling of the page

#### Scenario: web-content-items/R6-S12 A text edit leaves no stale cue or attribute
- **GIVEN** the renderer, as the builder preview uses it (the text changes on every edit and the content is drawn again), showing a table, a code block, a display formula and an inline formula outside a link
- **WHEN** the text is edited so that a region that overflowed now fits, a region that fitted now overflows, and an over-wide inline formula is edited short and a short one is edited wide
- **THEN** each region shows the cue of R6-S7 for its new content only: none when it fits, the end side at rest when it overflows, and no cue of the old content is left
- **AND** the inline formula that is now short has `tabindex="-1"` and no `role` and no `aria-label`, and the one that is now wide has `tabindex="0"`, `role="group"` and the name of R6-S8

### Requirement: R1 Items in a part, selection and the editor pane

The lesson page SHALL show each part's items as rows under its head, the item count beside the part's name, keep the selection in the address as `?item=<id>` (`new` for an open draft, R15), and from 64rem show an editor pane: the item's head, a registered type's editor (R7, R8). A row is one button, no button inside, showing the type's short name and outline text (R7), never truncated; a draft is one more row, last in its part. Select mode (web-homework R1) sets checkboxes and focus.

#### Scenario: web-content-items/R1-S1 Each part lists its items as rows
- **GIVEN** the lesson "Greetings" with the parts "Vocabulary" (items "Hello, my name is Anna." and "Goodbye!", both theory) and "Dialogues" (no items), and the course language `en`
- **WHEN** the teacher opens the lesson page at 80rem and wider
- **THEN** under the head of "Vocabulary" a list named "Items in “Vocabulary”" holds two rows in the order returned, each a `button` with the type icon, the short type name "Theory" and the item text, and the accessible name "Theory, " followed by the text
- **AND** no row contains a button, and each row is one tab stop
- **AND** one items request per part is sent

#### Scenario: web-content-items/R1-S2 The part head shows the item count beside the name
- **GIVEN** the parts "Vocabulary" with 12 items, "Dialogues" with 1 item and "Quiz" with none, and in a second run the UI language `ru`
- **WHEN** the teacher opens the lesson page
- **THEN** each head shows its count as muted plain text beside the name, in a sibling of the `h2`, so the heading's text is still the part title: "12 items", "1 item" and "0 items" (the space between the number and the word is U+00A0 in both languages, as in the existing count strings)
- **AND** in Russian the counts read «12 элементов», «1 элемент» and «0 элементов», and 2 reads «2 элемента»
- **AND** the count is not a live region and the head shows no badge

#### Scenario: web-content-items/R1-S3 A row shows the first non-blank line and wraps it
- **GIVEN** a part with an item whose text is "\n\nЙогурт и ёмкость: Съешьте ещё этих мягких французских булок\nSecond line" and an item whose text is one 200-letter Cyrillic word, at 360 CSS px and at 80rem and wider
- **WHEN** the teacher opens the lesson page
- **THEN** the first row shows only "Йогурт и ёмкость: Съешьте ещё этих мягких французских булок", shown as written (no Markdown) and wrapped over as many lines as it needs, never clamped or ended with an ellipsis, and the icon and the type name sit on its first line
- **AND** the second row shows the whole 200-letter word wrapped, and the page has no horizontal scroll at 360 CSS px

#### Scenario: web-content-items/R1-S4 An item of another type is shown as "Other"
- **GIVEN** a part whose items include one of the type `unregistered-type` (a code with no registry entry), and in a second run the UI language `ru`
- **WHEN** the teacher opens the lesson page
- **THEN** the row has an empty icon slot and the short type name "Other" («Другое»), and no text line when its payload holds no `text`
- **AND** choosing it opens the editor with the heading "Other item" («Другой элемент») and no body: no sunken box is drawn, since an empty box could pass for an input, and the pane shows the head alone

#### Scenario: web-content-items/R1-S5 A part whose items are loading shows "Loading…"
- **GIVEN** the items request of "Vocabulary" is held and the one of "Dialogues" answers
- **WHEN** the teacher opens the lesson page
- **THEN** the body of "Vocabulary" shows the muted text "Loading…" with `aria-busy="true"` and no rows, no count and no "Add item" button, and its head shows its actions
- **AND** "Dialogues" shows its rows and its count at once, and the page is not disabled as a whole

#### Scenario: web-content-items/R1-S6 A part whose items could not be loaded can retry
- **GIVEN** the items request of "Vocabulary" fails with a server error and the one of "Dialogues" answers
- **WHEN** the teacher opens the lesson page, and then presses "Try again" after the backend recovers
- **THEN** the body of "Vocabulary" shows an alert "The items could not be loaded." (Russian «Не удалось загрузить элементы.») with a secondary "Try again" button, no rows, no count and no "Add item", and its head shows its actions
- **AND** "Dialogues" is unaffected
- **AND** after "Try again" the rows, the count and "Add item" of "Vocabulary" are shown, and when focus was on "Try again" and was not moved to another control while the request ran, it moves to that part's "Add item"
- **AND** in a further run the teacher moves focus from "Try again" to a row of "Dialogues" while the retried request is held: after it answers, focus stays on that row

#### Scenario: web-content-items/R1-S7 An empty part shows its text and "Add item"
- **GIVEN** the items request of "Dialogues" answers an empty list
- **WHEN** the teacher opens the lesson page
- **THEN** the part shows the text "No items yet. Use the button below to add the first one." (Russian «Элементов пока нет. Добавьте первый элемент кнопкой ниже.») and then the quiet button "Add item", with no list
- **AND** its count reads "0 items" and its head shows its actions

#### Scenario: web-content-items/R1-S8 A row in its default state
- **GIVEN** a part with three items and no item selected
- **WHEN** the teacher opens the lesson page at 80rem and wider
- **THEN** each row has the surface fill, a divider edge and no `aria-current`, the rows are the same distance apart, and the type names line up in one column

#### Scenario: web-content-items/R1-S9 A row under the pointer turns sunken
- **GIVEN** a device that can hover and a row that is not selected
- **WHEN** the pointer is over the row
- **THEN** its fill is the sunken surface, and the selected row's fill does not change on hover (R1-S11)

#### Scenario: web-content-items/R1-S10 A row being pressed shows the pressed fill
- **GIVEN** a row that is not selected
- **WHEN** the mouse button is held down on it
- **THEN** its fill is the neutral background colour, and after the button is released off the row (a release on the row chooses it, R1-S15) the row shows the hover fill again when hovered

#### Scenario: web-content-items/R1-S11 The selected row at 64rem and wider
- **GIVEN** the lesson page at 64rem and wider with a row selected
- **WHEN** the page is shown
- **THEN** that row alone has `aria-current="true"`, the accent-subtle fill, a 3px accent bar over its left edge and an accent type icon
- **AND** no other row has any of these

#### Scenario: web-content-items/R1-S12 A focused row shows the focus ring
- **GIVEN** a row that is not selected
- **WHEN** it receives keyboard focus
- **THEN** it shows the outer focus ring (`:focus-visible`), clear of the row's edge
- **AND** the ring reaches out 4px and the rows are `--space-inline` (8px) apart, so the ring clears the neighbouring row by 4px and touches nothing

#### Scenario: web-content-items/R1-S13 A focused selected row keeps its ring clear of the bar
- **GIVEN** the selected row at 64rem and wider
- **WHEN** it receives keyboard focus
- **THEN** the outer ring is shown beside the 3px bar without covering it, and the fill is unchanged

#### Scenario: web-content-items/R1-S14 Phones have no selected row
- **GIVEN** the lesson page at 360 CSS px, an item chosen and then the back button pressed (R1-S25)
- **WHEN** the outline is shown again
- **THEN** no row has `aria-current`, the accent-subtle fill, the bar or an accent icon, and no row has a hover fill

#### Scenario: web-content-items/R1-S15 Choosing a row at 64rem and wider selects it and keeps focus
- **GIVEN** the lesson page at 80rem and wider with no item selected, and the address `/teacher/courses/c1/lessons/l1`
- **WHEN** the teacher activates a row with a click, and in a second run with Enter, and in a third run with Space
- **THEN** in every run the address gets `?item=` and the item's id by replacing the history entry (the history length does not grow), the row is selected (R1-S11) and the editor pane shows the item (R1-S19)
- **AND** focus is on the row: the page focuses it after the activation (programmatic, so a click shows no ring and is not a keyboard focus source for web-content-structure/R9-S23), because Safari and Firefox on macOS do not focus a clicked button

#### Scenario: web-content-items/R1-S16 A deep link selects the item after the items load
- **GIVEN** the address `/teacher/courses/c1/lessons/l1?item=i2`, where `i2` is an item of "Dialogues", and the items request of "Dialogues" is held
- **WHEN** the teacher opens the page at 80rem and wider, and then the request answers
- **THEN** while held (the id is found in no loaded part and a part is loading), the editor pane shows the muted text "Loading…" and no head
- **AND** once answered, the row is selected and the editor pane shows its head and body

#### Scenario: web-content-items/R1-S17 An unknown item id is dropped
- **GIVEN** the address `/teacher/courses/c1/lessons/l1?item=nope`, in a second run an id that belongs to another lesson, and every items request has answered
- **WHEN** the page is shown at 80rem and wider
- **THEN** the search string is removed by replacing the history entry, no row is selected and the editor pane shows the prompt of R1-S18, with no message
- **AND** while the items of any part are still loading or have failed, the id is kept in the address, since it may belong to that part

#### Scenario: web-content-items/R1-S18 With no selection the editor pane shows a prompt
- **GIVEN** the lesson page at 64rem and wider with no item selected
- **WHEN** the page is shown
- **THEN** the editor pane shows the muted text "Select an item to open it here." (Russian «Выберите элемент в списке, чтобы открыть его здесь.») at the top of the pane, not centred, and no head
- **AND** the pane has the surface fill and a divider on its left edge

#### Scenario: web-content-items/R1-S19 A selected item shows its head and its text read-only
- **GIVEN** the second of three theory items of "Vocabulary", untitled, with the text "Hello, my name is Anna.", selected at 80rem and wider, in a course whose language is `en`
- **WHEN** the editor pane is shown
- **THEN** the head shows the muted type icon, the heading (`h2`, `tabindex="-1"`) "Theory", and the muted line "Item 2 of 3 in “Vocabulary”" (Russian «Элемент 2 из 3 в части «Лексика»»)
- **AND** below the head, in this order, the pane shows the empty field "Title (optional)", the Theory editor (web-content-items/R7) whose textarea "Text" holds "Hello, my name is Anna.", the footer of web-content-items/R8 with "Save", "Discard" and the note "Saved", and the heading "How students see it" (`h3`) over a read-only sunken box that shows the text through the shared content renderer with `lang="en"` and headings placed from level 4
- **AND** the head, the form and the box are laid out as R3-S27 and R3-S31 say for the editor's width
- **AND** the pane is named "Item" and its Up, Down and Delete buttons are specified in web-content-items/R3

#### Scenario: web-content-items/R1-S20 An item with no title is headed by its type name
- **GIVEN** an item whose `title` is null, of the type `theory`, and in a second run of an unknown type, UI language `en`, and in a third run `ru`
- **WHEN** it is selected
- **THEN** the heading reads "Theory" in the first run, "Other item" in the second and «Теория» in the third, and the same string is the name used in the button names and the delete dialog

#### Scenario: web-content-items/R1-S21 A long title wraps and is never truncated
- **GIVEN** an item with a 200-letter Cyrillic title and in a second run a 40-letter word with no spaces, at 80rem and wider
- **WHEN** the item is selected
- **THEN** the heading wraps over as many lines as it needs, the position line follows below it, and neither is truncated or ended with an ellipsis
- **AND** the editor head has no horizontal scroll, and the placement of the buttons is R3-S1 or R3-S2 by the width

#### Scenario: web-content-items/R1-S22 The item text is shown in the course language and as safe content
- **GIVEN** the UI language `en` and a theory item whose text holds `**bold**` and a formula, in a course with the instruction language `ru` and the target language `en`; in a second run a course with the instruction language `ru` and no target language; in a third run the UI language `ru` and the course request failed
- **WHEN** the item is selected
- **THEN** in the first run the Title field, the textarea and the root of the "How students see it" box carry `lang="en"` (the target language), and the type's `Editor` and `View` receive `en` as `lang`
- **AND** in the second run they carry `lang="ru"` and receive `ru` (the instruction language), and in the third run they carry the UI language `ru`
- **AND** the box renders the text as in web-content-items/R4 and R5 and holds nothing that can be typed into, and the labels, the footer and the other UI text carry the UI language

#### Scenario: web-content-items/R1-S23 The lesson page has three panes from 64rem
- **GIVEN** the lesson page at 1280 CSS px, then at 1024 CSS px
- **WHEN** the page is shown with an item selected
- **THEN** at 1280 the tree, the outline and the editor pane sit side by side, the editor pane has the rest of the width and stays in view while the outline scrolls (sticky, the height of the viewport, scrolling its own content)
- **AND** at 1024 the tree is the drawer of web-content-structure/R9-S11, and the outline and the editor pane sit side by side, with no horizontal scroll

#### Scenario: web-content-items/R1-S24 On phones a row opens the editor view
- **GIVEN** the lesson page at 360 CSS px with the outline shown
- **WHEN** the teacher taps a row
- **THEN** the address gets `?item=` and the item's id by adding a history entry, the outline is replaced by the editor view, the title bar keeps the lesson `h1` and the course parent line, and its back button is named "Back: " followed by the lesson title
- **AND** the editor view shows the head and the text (R3-S3 gives the head's placement) and focus is on the item's heading
- **AND** the editor pane and the outline are never shown together below 64rem

#### Scenario: web-content-items/R1-S25 On phones back returns to the outline and the open row
- **GIVEN** the editor view of an item opened from the outline by a tap at 360 CSS px, the tap having pushed an entry that carries the page's marker in its state
- **WHEN** the teacher presses the title bar's back button, and in a second run the browser's Back
- **THEN** in both runs the outline is shown, the `?item` search string is gone, and focus is on the row of the item that was open
- **AND** the back button goes back one history entry because the current entry carries the marker (the history length does not grow), so the browser's Forward would reopen the item

#### Scenario: web-content-items/R1-S26 A deep link on phones opens the editor view and back reaches the outline
- **GIVEN** the address `/teacher/courses/c1/lessons/l1?item=i2` opened directly at 360 CSS px, in a second run with an item that has been deleted in another tab
- **WHEN** the items have loaded, and the teacher presses the title bar's back button
- **THEN** the editor view of the item is shown, and the back button shows the outline with `?item` removed by replacing the history entry (the entry carries no marker: a deep link has no previous entry of the page to go back to), and focus is on the row of the item that was open
- **AND** in the second run, once every part has answered, the id is unknown, so the outline is shown (R1-S17) with no message; before that the editor view shows "Loading…" (R1-S31)

#### Scenario: web-content-items/R1-S27 Items load in Russian, fit a phone and are reachable by keyboard
- **GIVEN** the UI language `ru`, a part with eight items including a 200-letter Cyrillic text and a 40-letter word, at 360 CSS px, and in a second run at 80rem and wider
- **WHEN** the teacher opens the lesson page and tabs from the top of the outline
- **THEN** the list is named «Элементы части «Лексика»», each row reads «Теория, » and its text, the short name «Теория» fits its column without clipping, and the page has no horizontal scroll at 360 CSS px
- **AND** the tab order at 80rem and wider, with the item `i2` selected as in this run, has as the first stop of the part list (after the outline head's "Rename", then its "Preview", then its "Select", then its "Import from a file" (web-import R1), then its "Start live lesson" (web-live-lesson R1)) the skip link "Go to the item editor", then each part's revealed actions, then its rows in order with a second such link right after the selected row (R14), then its "Add item", then the next part, and after "Add part" the editor pane's controls; with no item selected the order is the same without the two links

#### Scenario: web-content-items/R1-S28 The session ends during an items request
- **GIVEN** a logged-in teacher
- **WHEN** an items request of a part is answered with 401, and in a second run the list request after an action is
- **THEN** in every run the session-ended flow of web-auth R6 runs and the login page is shown

#### Scenario: web-content-items/R1-S29 A found item is shown while another part is still loading
- **GIVEN** the address `/teacher/courses/c1/lessons/l1?item=i2`, where `i2` is an item of "Vocabulary", the items request of "Vocabulary" answered and the one of "Dialogues" held, at 80rem and wider
- **WHEN** the page is shown
- **THEN** the row of `i2` is selected and the editor pane shows its head and body, not "Loading…"
- **AND** "Dialogues" shows its own "Loading…" and the id stays in the address

#### Scenario: web-content-items/R1-S30 An id that cannot be resolved while a part failed is kept
- **GIVEN** the address `/teacher/courses/c1/lessons/l1?item=i9`, where `i9` is in no loaded part, every items request answered and the one of "Dialogues" failed, at 80rem and wider, and in a second run at 360 CSS px
- **WHEN** the page is shown
- **THEN** at 80rem and wider the editor pane shows the prompt of R1-S18 and the id stays in the address, with no row selected
- **AND** at 360 CSS px the editor view is shown with the title bar's back button named "Back: " followed by the lesson title and the same prompt text as its body, and the back button leads to the outline (replacing the entry, as in R1-S26)
- **AND** after "Try again" of "Dialogues" brings its items, an `i9` found there is selected, and one not found is dropped (R1-S17)

#### Scenario: web-content-items/R1-S31 The phone editor view shows "Loading…" while the id is unresolved and a part loads
- **GIVEN** the address `/teacher/courses/c1/lessons/l1?item=i2` opened at 360 CSS px with the items request of the part holding `i2` held
- **WHEN** the page is shown
- **THEN** the editor view shows the title bar with the back button named "Back: " followed by the lesson title and the muted text "Loading…" as its body, no head
- **AND** once the request answers, the head and the body of the item are shown, and the back button works while loading

#### Scenario: web-content-items/R1-S32 A part created after the page loaded shows no items and "Add item"
- **GIVEN** the lesson page with a loaded part and the teacher adds a part "Quiz" (web-content-structure/R10), the exact-URL mock answering 500 for any items request of the new part
- **WHEN** the new part appears
- **THEN** it shows the empty text of R1-S7, the count "0 items", its actions (web-content-structure/R9-S18) and "Add item", and no items request is sent for it

#### Scenario: web-content-items/R1-S33 A renamed or moved part keeps its items and its selected item
- **GIVEN** the item B of "Vocabulary" selected at 80rem and wider
- **WHEN** the teacher renames "Vocabulary" to "Words" (web-content-structure/R11), and in a second run moves it down
- **THEN** its rows, count and the selection are unchanged, the position line reads "Item 2 of 3 in “Words”" after the rename, and no items request is sent for the part
- **AND** `?item` is unchanged

#### Scenario: web-content-items/R1-S34 Deleting the part that holds the selected item clears the selection
- **GIVEN** the item B of "Vocabulary" selected at 80rem and wider, and the part delete dialog of "Vocabulary" (web-content-structure/R12) confirmed with 204
- **WHEN** the part leaves the list
- **THEN** `?item` is removed by replacing the history entry, no row is selected and the editor pane shows the prompt of R1-S18
- **AND** the delete dialog's text "The part and everything in it are deleted. This cannot be undone." stays true, the items of the part being deleted with it

#### Scenario: web-content-items/R1-S35 A selected row pressed keeps its fill, a hovered focused row shows the ring
- **GIVEN** the selected row at 80rem and wider on a device that can hover, and a second row that is not selected
- **WHEN** the mouse button is held down on the selected row, and in a second run the second row is focused by keyboard with the pointer over it
- **THEN** in the first run the selected row keeps the accent-subtle fill and the bar (as under hover, R1-S11)
- **AND** in the second run the row shows the outer focus ring on the sunken hover fill

#### Scenario: web-content-items/R1-S36 Back after the window was narrowed decides by the entry's marker
- **GIVEN** the lesson page at 1024 CSS px with an item chosen by a row (the entry replaced, no marker, R1-S15), and in a second run an item chosen by a tap at 360 (the entry pushed, with the marker), then the window widened to 1100 and narrowed again
- **WHEN** the window is narrowed below 64rem (1024 to 768 in the first run) so that the editor view is shown, and the teacher presses the title bar's back button
- **THEN** in the first run the entry has no marker, so the back button replaces it with the outline address (the history length does not grow), the outline is shown, `?item` is gone, focus is on the row that was open, and the page does not leave the lesson page for the course page
- **AND** in the second run the entry still carries the marker, so the back button goes back one entry to the outline, as in R1-S25
- **AND** an entry replaced by a later choice of a row at 64rem and wider carries no marker

#### Scenario: web-content-items/R1-S37 On phones a tapped row focuses the item heading after a picker or a move alert
- **GIVEN** the lesson page at 360 CSS px with the outline shown and a part with items whose "Add item" was pressed, so its inline panel is open (R2-S7); in a second run a failed move (R3-S11) whose alert was shown in the editor view, and the back button then pressed to the outline
- **WHEN** the teacher taps a row of that part
- **THEN** in both runs the editor view of the tapped item is shown as in R1-S24 and focus is on the item's heading, not on `<body>`

#### Scenario: web-content-items/R1-S38 An items request answered 404 reloads the parts list
- **GIVEN** the parts "Vocabulary", "Words" and "Dialogues" at 80rem and wider, and "Words" deleted in another tab after the parts list answered, so the first items request of "Words" answers 404 `NOT_FOUND`; in a second run the items of "Words" failed with 500, so its alert "The items could not be loaded." with "Try again" is shown (R1-S6), and "Words" then deleted in another tab; in a third run the same with the alert of R3-S12 left by a failed list request after a move; in a fourth run the second run with the whole lesson deleted in another tab, so the parts request answers 404 as well
- **WHEN** the teacher opens the lesson page, and in the second to fourth runs presses "Try again" of "Words", which answers 404 `NOT_FOUND`
- **THEN** in the first three runs the parts list is requested again and no longer holds "Words", so "Words" leaves the outline with its alert, and the message "This part no longer exists. The list has been updated." is shown above the list as an alert, as in R3-S28
- **AND** in the second and third runs focus, which was on "Try again", is on the head of "Dialogues", the next part (else the previous part's head, else "Add part")
- **AND** in the fourth run the page shows the lesson not-found state of web-content-structure/R9-S6 with focus on its `h1`
- **AND** in no run is a "Try again" left that can never succeed
- **AND** in a further run of the first, the items request of "Words" is held while the parts are shown and focus is on a button of the head of "Words" (web-content-structure/R9-S19): after the 404, focus is on the head of "Dialogues", the next part (else the previous part's head, else "Add part"), never on `<body>`; focus on a control that stays on the page stays where it is
- **AND** in one more such run the parts request after the 404 is held too, and focus is moved onto the head of "Words" only while it is held: when it answers, focus is on the head of "Dialogues" likewise, never on `<body>`
- **AND** in one more such run the items request of "Words" is held, the lesson tree is shown and focus is on the link of the part "Words" in it: after the 404 the link leaves with the part and focus is on the head of "Dialogues" (else the previous part's head, else "Add part"), never on `<body>`
- **AND** in one more such run, between 64rem and 80rem with the drawer open and focus on the link of "Words" in it, the drawer stays open and focus is on the link of the current lesson in the drawer, since the part heads behind a modal drawer cannot take focus
- **AND** in one more such run "Words" and "Dialogues" are both deleted before their first items requests answer, with focus on the tree link of "Words": once both have left, focus is on the head of "Vocabulary", the nearest part still there
- **AND** in one more such run nothing has focus when the 404 arrives (focus is on `<body>`): the page focuses no head and does not scroll to one

#### Scenario: web-content-items/R1-S39 A part found gone by a create or an items request drops the selection of its item
- **GIVEN** at 80rem and wider the items of "Dialogues" failed (so an id found in no part would be kept, R1-S30), "Words" deleted in another tab, and the item X of "Words" selected with `?item` naming X; in a second run the items A and X of "Words" with A selected, the move of A held, and X then chosen by a row press (R3-S29)
- **WHEN** the teacher picks "Theory" in the picker of "Words", so the create answers 404 and the parts list no longer holds "Words" (R2-S27), and in the second run the move of A answers 404 and the items request of "Words" after it answers 404 too (R3-S28)
- **THEN** in both runs `?item` is removed by replacing the history entry, no row is selected and the editor pane shows the prompt of R1-S18, as when a part action finds the part gone (R1-S34)
- **AND** the id is dropped although "Dialogues" failed, since X belonged to the part that left
- **AND** when X has unsaved changes (web-content-items/R8; typed after the row press, or during the create), "Words" leaves the outline as above, but the editor pane shows the state of web-content-items/R8-S19 with the typed title and text kept, `?item` still naming X and focus on "Close item", and "Close item" then drops the selection and the id as above and moves focus to the head of the part after "Words", as in web-content-items/R3-S28 (else the previous part's head, else "Add part"), never to `<body>`

#### Scenario: web-content-items/R1-S40 An open draft is one more row, last in its part, and is not counted
- **GIVEN** the part "Vocabulary" with two theory items and a draft open in it (R15-S1) at 80rem and wider, and the course language `en`
- **WHEN** the lesson page is shown
- **THEN** the list "Items in “Vocabulary”" holds three rows, the two saved rows in the order returned and the draft's row last, and no other draft row exists on the page
- **AND** the draft's row is a `button` with no button inside, showing the type icon, the entry's short name "Stub" as any row does, and the muted text "Not saved yet" in place of an outline text, wrapped and never truncated, with the accessible name "Stub, Not saved yet"
- **AND** the draft's row alone has `aria-current="true"` and the selected look of R1-S11 (the accent-subtle fill, the 3px bar, the accent icon), and no saved row is selected
- **AND** the part's count reads "2 items": it counts saved items only, and the head's count is not a live region

#### Scenario: web-content-items/R1-S41 `?item=new` with no draft is an unknown id
- **GIVEN** the address `/teacher/courses/c1/lessons/l1?item=new` opened directly at 80rem and wider, in a second run after a reload with a draft open, in a third run reached by the browser's Forward, and in a fourth run opened at 360 CSS px; every items request has answered
- **WHEN** the page is shown
- **THEN** the id is dropped as R1-S17 says: the search string is removed by replacing the history entry, no row is selected and the pane shows the prompt of R1-S18 (at 360 CSS px the outline is shown), with no message and no question
- **AND** the word `new` is no item id, since item ids are UUIDs, so it never selects an item

#### Scenario: web-content-items/R1-S42 A part found gone by its rename keeps the unsaved changes of its item
- **GIVEN** the parts "Vocabulary", "Words" and "Dialogues" at 80rem and wider, an item X of "Words" open with its title and text typed and unsaved, and "Words" deleted in another tab; in a second run X has no unsaved changes
- **WHEN** the teacher presses "Rename" of "Words" and submits the dialog, so the rename answers 404 `NOT_FOUND`
- **THEN** in both runs the dialog closes, "Words" leaves the outline and "This part no longer exists. The list has been updated." is shown above the list as an alert
- **AND** in the first run the editor pane shows the state of web-content-items/R8-S19 with the typed title and text kept, `?item` still names X and focus is on "Close item"; "Close item" sends no request, shows no second alert, clears the selection and `?item` and moves focus to the head of "Dialogues" (else the previous part's head, else "Add part"), never to `<body>`
- **AND** in the second run `?item` is removed by replacing the history entry, the editor pane shows the prompt of R1-S18 and focus is on the head of "Dialogues", as in web-content-structure/R11-S5

#### Scenario: web-content-items/R1-S43 "Close item" after a list answer removed the row or the part focuses the nearest one left
- **GIVEN** at 80rem and wider the parts "Vocabulary", "Words" and "Dialogues" with every items request answered, the items A, B, C and D of "Words", B open with its title typed and unsaved, the alert "The items could not be loaded." with "Try again" above the rows of "Words" after a failed list request (R3-S12), and B deleted in another tab
- **WHEN** the teacher presses "Try again", the answer no longer holds B, so the editor shows the state of R8-S19, and the teacher then presses "Close item"
- **THEN** no request is sent by "Close item", the selection and `?item` are cleared, and focus is on the row of C, the next row of the order last shown that is still listed, never on `<body>`
- **AND** when the answer holds only A and D, focus is on the row of D; when it holds only A, on the row of A, the nearest previous row still listed; when it holds no item, on "Add item" of "Words"
- **AND** in a further run the window is narrowed to 360 CSS px before "Close item" is pressed: the outline is then shown with focus on the same target
- **AND** in a further run the state of R8-S19 came from a Save answered 404, with the row of B kept, and the answer of "Try again" then no longer holds B: "Close item" acts as R8-S20 says, except that focus goes to the row of C by the rule above, not to the first row
- **AND** in further runs a parts list answer (the "Try again" of the alert of web-content-structure/R12-S8) no longer holds "Words": "Close item" moves focus to the head of "Dialogues", the next part still listed; when "Dialogues" is gone too, to the head of "Vocabulary"; when no part is left, to "Add part"; never to `<body>`
- **AND** in a further run the parts answer removes "Words" after the state of R8-S19 came from a Save answered 404: after "Close item" focus is likewise on the head of "Dialogues" (else the previous part's head, else "Add part"), the selection and `?item` are cleared, no request is sent and no alert "This part no longer exists" is shown

#### Scenario: web-content-items/R1-S44 A create in the part takes the alert "This item no longer exists" away
- **GIVEN** at 80rem and wider the alert "This item no longer exists. The list has been updated." above the rows of "Vocabulary" (R3-S13)
- **WHEN** the teacher picks "Theory" in the picker of "Vocabulary" and the create answers 201
- **THEN** the alert is gone, the new item is the last row, selected and focused as in R2-S14, and "Item added." is announced, with nothing announced for the alert that left
- **AND** the first Save of a draft of "Vocabulary" answered 201 (R15, R16) takes the alert away likewise
- **AND** when the create answers 500, the alert stays above the rows and the picker shows its banner (R2-S16)
- **AND** a create in "Dialogues" leaves the alert of "Vocabulary" where it is

#### Scenario: web-content-items/R1-S45 The next items list answer of the part takes the alert "This item no longer exists" away
- **GIVEN** at 80rem and wider the items A, B and C of "Vocabulary", the move of B answered 404, the list request that followed answered without B, and the alert "This item no longer exists. The list has been updated." still shown above the rows after that answer
- **WHEN** the teacher selects C, presses "Up", and the move and the items request of "Vocabulary" after it answer 200
- **THEN** the alert is gone, with no other message and no announcement for it
- **AND** when that items request fails with 500, the alert is replaced by "The items could not be loaded." with "Try again" (R3-S12)
- **AND** an items list answer of another part leaves the alert of "Vocabulary" where it is

#### Scenario: web-content-items/R1-S46 The editor keeps focus and the caret when the window crosses 64rem
- **GIVEN** the lesson page at 1100 CSS px with a theory item, its text holding no media, open and focus in its field "Title (optional)", the caret in the middle of the typed text; in a second run the same started at 1000 CSS px
- **WHEN** the window is narrowed to 1000 CSS px, and in the second run widened to 1100 CSS px
- **THEN** in both runs focus is on the field "Title (optional)" of the editor, which holds the same typed text with the caret at the same place, never on `<body>`
- **AND** in these two runs no request is sent and no dialog opens
- **AND** in further runs, in both directions, focus stays on the same control: the textarea "Text" with the same text range selected; the "Left" field of the second pair of a matching item, not of the first; the head's "Up" and "Delete"; the editor's heading; and "Close item" in the state of R8-S19

#### Scenario: web-content-items/R1-S47 A control that the switch removes hands focus to the Title field
- **GIVEN** an audio item open at 1100 CSS px with "Replace" pressed and focus on "Keep the current audio"
- **WHEN** the window is narrowed to 1000 CSS px, so the editor is shown again without that button
- **THEN** focus is on the field "Title (optional)", never on `<body>`
- **AND** in a second run a numeric item with two questions has the dialog "Remove question 2?" open with focus on "Keep question": after the switch the dialog is gone, both questions are still there, and focus is on the field "Title (optional)"

#### Scenario: web-content-items/R1-S48 Focus outside the editor stays where it is across 64rem
- **GIVEN** an item open at 1100 CSS px and focus on the link "Skip to main content", which the page has at both widths; in a second run the same started at 1000 CSS px
- **WHEN** the window is narrowed to 1000 CSS px, and in the second run widened to 1100 CSS px
- **THEN** focus stays on that link: the page moves no focus to a control of the editor

#### Scenario: web-content-items/R1-S49 A dialog open across 64rem keeps its focus
- **GIVEN** an item with unsaved changes at 1100 CSS px and the "Discard changes?" dialog open with focus in it
- **WHEN** the window is narrowed to 1000 CSS px
- **THEN** the dialog stays open with focus in it, and closing it places focus as R8-S11 says

### Requirement: R2 Add an item with the type picker

Each part SHALL offer the quiet button "Add item", opening the type picker: a popover right of it from 64rem, an inline panel under it below. A pick of a type with a starting payload creates it at once, appends it last, selects it and focuses its Title field (unless unsaved, R2-S26); a type with none opens a draft (R15). A failed create shows a banner in the picker; a 404 reloads the parts list; while a create runs the panel is locked and other requests ignored.

#### Scenario: web-content-items/R2-S1 "Add item" is shown once a part's items have loaded
- **GIVEN** the parts "Vocabulary" (loaded), "Dialogues" (items held) and "Quiz" (items failed)
- **WHEN** the teacher opens the lesson page
- **THEN** "Vocabulary" shows the quiet button "Add item" with the `plus` icon after its last row, with `aria-expanded="false"` and `aria-controls` naming the picker panel, and the panel is not rendered
- **AND** "Dialogues" and "Quiz" show no "Add item" until their items have loaded

#### Scenario: web-content-items/R2-S2 The popover opens right of the button
- **GIVEN** the lesson page of a course with no target language (web-item-wordlist R1-S2) at 80rem and wider, "Add item" of a part high enough in the viewport that the panel fits below its top edge
- **WHEN** the teacher presses "Add item"
- **THEN** the button has `aria-expanded="true"`, and a panel named "Item type" opens with its left edge one `--space-adjacent` right of the button and its top edge level with the button's top edge, over the editor pane, with the overlay shadow
- **AND** it holds five groups in this order: the muted group label "Material" (Russian «Материал») over a list with the entries "Theory" (600), "Image" (600), "Audio" (600), "Video" (600), "Link" (600), "Embed" (600) and "Term list" (600) in that order, the group label "Gaps" («Пропуски») over a list with the entries "Gap fill" (600), "List choice" (600) and "Gap fill with a word box" (600) in that order, the group label "Questions" («Вопросы») over a list with the entries "Multiple choice" (600), "True or false" (600), "Number answer" (600) and "Written answer" (600) in that order, the group label "Order and match" («Порядок и соответствие») over a list with the entries "Matching" (600), "Ordering" (600), "Sorting into columns" (600) and "Picture labels" (600) in that order, and the group label "Recorded answers" («Ответ записью») over a list with the entries "Voice recording" (600) and "Photo answer" (600) in that order, each with its muted line, "Explanation or text to read.", "A picture with a caption.", "A recording to listen to, with an optional script.", "A YouTube video.", "A link to a page on another site.", "A Wordwall game or a LearningApps app inside the lesson.", "Terms with definitions the student can add to the dictionary.", "The student types the missing words.", "The student picks the word for each gap from a list.", "The student fills the gaps from a box of words.", "Questions with one or more right options.", "Statements the student marks true or false.", "A question with a number as the answer.", "The student writes an answer, the teacher reads it.", "The student matches left and right items.", "The student puts words, sentences or letters in order.", "The student sorts words into columns.", "The student gives each picture its label.", "The student records the answer by voice." and "The student sends photos of written work." (Russian «Теория», «Объяснение или текст для чтения.», «Изображение», «Картинка с подписью.», «Аудио», «Запись для прослушивания, при желании с текстом.», «Видео», «Видео с YouTube.», «Ссылка», «Ссылка на страницу другого сайта.», «Вставка», «Игра Wordwall или приложение LearningApps внутри урока.», «Список терминов», «Термины с определениями, которые ученик может добавить в словарь.», «Пропуски», «Ученик вписывает пропущенные слова.», «Выбор из списка», «Ученик выбирает слово для каждого пропуска из списка.», «Пропуски со списком слов», «Ученик заполняет пропуски словами из набора.», «Тест с вариантами», «Вопросы с одним или несколькими верными вариантами.», «Верно или неверно», «Утверждения, которые ученик отмечает верными или неверными.», «Числовой ответ», «Вопрос, ответ на который число.», «Письменный ответ», «Ученик пишет ответ, учитель читает его.», «Соответствие» with «Ученик соотносит элементы левой и правой колонок.», «Расстановка по порядку» with «Ученик расставляет слова, предложения или буквы по порядку.», «Сортировка по столбцам» with «Ученик раскладывает слова по столбцам.», «Подписи к картинкам» with «Ученик подписывает каждую картинку.», «Запись голоса» with «Ученик записывает ответ голосом.» and «Ответ фотографией» with «Ученик присылает фотографии письменной работы.»), each entry a native button with its type icon, and no label for a group with no registered type (R2-S30)
- **AND** focus is on that first entry, shown with the inset focus ring

#### Scenario: web-content-items/R2-S3 The popover flips up when there is no room below
- **GIVEN** the lesson page at 80rem and wider scrolled so that "Add item" is within one panel height of the bottom edge of the viewport
- **WHEN** the teacher presses "Add item"
- **THEN** the panel's bottom edge is level with the button's bottom edge, its left edge is as in R2-S2, and the panel is inside the viewport with the viewport inset `--space-inline` kept

#### Scenario: web-content-items/R2-S4 A panel taller than the viewport scrolls inside
- **GIVEN** the placement function for the popover, given a panel height greater than the viewport height minus twice the viewport inset (the real panel with all its entries and five group labels is taller than one with three entries, so a browser reaches this only with a viewport shorter than the panel plus twice the inset)
- **WHEN** it places the panel
- **THEN** the panel's height is limited to the viewport height minus twice the viewport inset with an inner scroll (`overflow-y: auto`, `overscroll-behavior: contain`), and its top edge is held inside the viewport (proven by a unit test of `placePicker`, as R2-S5; a browser reaches it only with a viewport shorter than the panel, for information the panel with eleven entries measured 765.9 CSS px in `en` and 802.2 in `ru` at 320 CSS px wide, both more than the 704 usable at 1280 x 720, and the twelfth and later entries make it taller)

#### Scenario: web-content-items/R2-S5 A panel that would pass the right edge is clamped
- **GIVEN** the placement function for the popover, given an anchor rectangle, the panel size and a viewport width in which the panel placed right of the anchor would end past the viewport's right edge minus the inset
- **WHEN** it places the panel
- **THEN** the panel's right edge is the viewport's right edge minus the viewport inset `--space-inline`, and its top edge follows R2-S2 or R2-S3 (proven by a unit test of the function: the state is not reachable by resizing a browser from 64rem)

#### Scenario: web-content-items/R2-S6 The popover closes when "Add item" scrolls out of the scroll area
- **GIVEN** the popover open at 80rem and wider and no create running
- **WHEN** the outline is scrolled until "Add item" is outside the visible area
- **THEN** the panel closes, `aria-expanded` is `false`, and focus stays on "Add item" without scrolling it back into view
- **AND** while a create runs the panel does not close (R2-S23)

#### Scenario: web-content-items/R2-S7 On phones the picker is an inline panel
- **GIVEN** the lesson page at 360 CSS px
- **WHEN** the teacher presses "Add item"
- **THEN** the panel is in the page flow directly after the button, one `--space-inline` below it, left-aligned, at most the picker width and the full width of the part on a narrower screen, with no shadow and no flip
- **AND** the content below moves down; focus is on the first entry, and the part, the last element of the outline and the panel clear the fixed tab bar when scrolled to

#### Scenario: web-content-items/R2-S8 Escape closes the picker and returns focus to "Add item"
- **GIVEN** the picker open with focus on its first entry, at 80rem and wider and in a second run at 360 CSS px
- **WHEN** the teacher presses Escape
- **THEN** the panel closes, `aria-expanded` is `false`, and focus is on "Add item", in both runs

#### Scenario: web-content-items/R2-S9 Tab out of the picker closes it
- **GIVEN** the picker open with focus on its last entry (the last button of the panel) in the first run, and on its first entry, "Theory", in the second
- **WHEN** the teacher presses Tab in the first run, and Shift+Tab in the second
- **THEN** the panel closes and focus continues from where the key leads (the next control after the panel, and "Add item" for Shift+Tab), never to `<body>`

#### Scenario: web-content-items/R2-S10 A click outside the picker closes it
- **GIVEN** the picker open
- **WHEN** the teacher presses the pointer on a row outside the panel, and in a second run on blank page space
- **THEN** the panel closes, no request is sent for the entry, and the press is not consumed: the same click selects the row (web-content-items/R1-S15) in the first run
- **AND** focus is where the press put it (on the row, which the page focuses; the page for blank space), and Safari and Firefox on macOS focus no clicked button themselves

#### Scenario: web-content-items/R2-S11 Pressing "Add item" again closes the picker
- **GIVEN** the picker open
- **WHEN** the teacher presses "Add item"
- **THEN** the panel closes, `aria-expanded` is `false` and focus stays on "Add item"

#### Scenario: web-content-items/R2-S12 Only one picker is open at a time
- **GIVEN** the picker of "Vocabulary" open and idle and a second part "Dialogues" with its "Add item"
- **WHEN** the teacher presses "Add item" of "Dialogues"
- **THEN** the first panel closes, only the second is open, and focus is on the second panel's first entry
- **AND** while a create runs the press on another part's "Add item" is ignored (R2-S26)

#### Scenario: web-content-items/R2-S13 Picking Theory sends the placeholder and shows the busy state
- **GIVEN** the picker open in an English UI, the create request held, and in a second run the UI language `ru`
- **WHEN** the teacher activates the entry "Theory"
- **THEN** one `POST` is sent with the body `{"type":"theory","payload":{"text":"Theory text goes here."}}` and no `title` (Russian «Здесь будет текст теории.»)
- **AND** while held the pressed entry reads "Adding…" (Russian «Добавление…») with `aria-busy="true"` and its width kept, every entry is natively disabled, and the panel stays open

#### Scenario: web-content-items/R2-S14 A created item is appended, selected and focused
- **GIVEN** the part "Vocabulary" with two items and the create answering 201 with the new item, at 80rem and wider
- **WHEN** the teacher picks "Theory"
- **THEN** the panel closes, a third row is appended last, the part's count reads "3 items", and the new row is selected with `?item=` set by replacing the history entry
- **AND** the editor pane shows the head "Item 3 of 3 in “Vocabulary”", the empty field "Title (optional)", the placeholder text in the textarea and the footer note "Saved", and focus is on the Title field
- **AND** a hidden status "Item added." (Russian «Элемент добавлен.») is announced, with no visible success banner, and the part is the part of the last action (web-content-structure/R9-S24)
- **AND** a type with a starting payload always focuses the Title field: the entry field `draftFocus` is read only for a draft (R15-S9), and no such type sets it

#### Scenario: web-content-items/R2-S15 On phones a created item opens the editor view
- **GIVEN** the picker open at 360 CSS px and the create answering 201
- **WHEN** the teacher picks "Theory"
- **THEN** `?item=` is set by adding a history entry, the editor view replaces the outline, and focus is on the item's Title field in the editor view
- **AND** the browser's Back returns to the outline with focus on the new item's row

#### Scenario: web-content-items/R2-S16 A failed create keeps the picker open with a banner
- **GIVEN** the picker open and the create answering 500, and in a second run a network error (a create answered 404 is R2-S27)
- **WHEN** the teacher activates "Theory"
- **THEN** in every run the panel stays open, a danger banner with `role="alert"` and the text "Something went wrong. Please try again." is shown under the entries, the entries are enabled again, and focus is on the pressed entry
- **AND** no row is added and the count is unchanged

#### Scenario: web-content-items/R2-S17 The item limit is shown as a banner, against the real backend
- **GIVEN** a part that already holds 50 items, created through the backend
- **WHEN** the teacher picks "Theory"
- **THEN** the backend answers 409 `ITEM_LIMIT_REACHED` and the banner in the picker reads "You have reached the item limit for this part." (Russian «Достигнут предел числа элементов в этой части.»), the panel stays open and focus is on the pressed entry
- **AND** in the same state a second press of the entry sends a request again, and the part still shows 50 items

#### Scenario: web-content-items/R2-S18 The session ends during a create
- **GIVEN** a logged-in teacher and the picker open
- **WHEN** the create request is answered with 401
- **THEN** the session-ended flow of web-auth R6 runs and the login page is shown

#### Scenario: web-content-items/R2-S19 The picker in Russian and on a phone fits
- **GIVEN** a course with no target language, the UI language `ru` at 360 CSS px, and in a second run at 80rem and wider
- **WHEN** the teacher opens the picker
- **THEN** "Add item" reads «Добавить элемент», the panel is named «Тип элемента», and the group labels read «Материал», «Пропуски», «Вопросы», «Порядок и соответствие» and «Ответ записью» and the entries show «Теория» with «Объяснение или текст для чтения.», «Изображение» with «Картинка с подписью.», «Аудио» with «Запись для прослушивания, при желании с текстом.», «Видео» with «Видео с YouTube.», «Ссылка» with «Ссылка на страницу другого сайта.», «Вставка» with «Игра Wordwall или приложение LearningApps внутри урока.», «Список терминов» with «Термины с определениями, которые ученик может добавить в словарь.», «Пропуски» with «Ученик вписывает пропущенные слова.», «Выбор из списка» with «Ученик выбирает слово для каждого пропуска из списка.», «Пропуски со списком слов» with «Ученик заполняет пропуски словами из набора.», «Тест с вариантами» with «Вопросы с одним или несколькими верными вариантами.», «Верно или неверно» with «Утверждения, которые ученик отмечает верными или неверными.», «Числовой ответ» with «Вопрос, ответ на который число.», «Письменный ответ» with «Ученик пишет ответ, учитель читает его.» and «Соответствие» with «Ученик соотносит элементы левой и правой колонок.», «Расстановка по порядку» with «Ученик расставляет слова, предложения или буквы по порядку.», «Сортировка по столбцам» with «Ученик раскладывает слова по столбцам.», «Подписи к картинкам» with «Ученик подписывает каждую картинку.», «Запись голоса» with «Ученик записывает ответ голосом.» and «Ответ фотографией» with «Ученик присылает фотографии письменной работы.» without clipping or horizontal scroll
- **AND** the banner of R2-S16 and R2-S17 wraps inside the panel

#### Scenario: web-content-items/R2-S20 Keyboard order around the picker
- **GIVEN** the lesson page of a course with no target language at 80rem and wider with focus on the last row of a part
- **WHEN** the teacher presses Tab, then Enter, then Tab, and so on
- **THEN** focus goes to "Add item", Enter opens the picker with focus on its first entry, "Theory" (the panel follows the button in the DOM), the next Tab moves to "Image", the next to "Audio", the one after it to "Video", the next to "Link", the next to "Embed", the next to "Term list", the one after that to "Gap fill", then to "List choice", the next to "Gap fill with a word box", the one after that to "Multiple choice", the next to "True or false", the next to "Number answer", the one after that to "Written answer", the next to "Matching", the one after that to "Ordering", the one after that to "Sorting into columns", the next to "Picture labels", the one after that to "Voice recording" and the next to "Photo answer" with the panel still open, and the Tab after that, from the last entry, closes the panel and moves on to the next control after the panel: the next part's first row when its head is hidden (web-content-structure/R9-S33), its "Delete" when the head is revealed, and "Add part" after the last part
- **AND** no key handler other than Escape exists on the entries: Enter and Space activate the native button

#### Scenario: web-content-items/R2-S21 A panel that fits neither below nor above is clamped to the top inset
- **GIVEN** the placement function for the popover, given an anchor in the middle of a 200 CSS px high viewport and a panel 150 CSS px high
- **WHEN** it places the panel
- **THEN** the panel is flipped up and its top edge is then held at the viewport inset `--space-inline`, so it is inside the viewport (proven by a unit test of `placePicker` with the sizes given; the real panel with all its entries and five group labels reaches this state only on a viewport of a few hundred CSS px or less)

#### Scenario: web-content-items/R2-S22 The popover follows its button while the page scrolls
- **GIVEN** the popover open at 80rem and wider with "Add item" still in view
- **WHEN** the page scrolls by 40 CSS px, and in a second run the window is resized
- **THEN** the panel stays beside the button as in R2-S2 or R2-S3 (placed again), and it closes only when the button leaves the visible area (R2-S6)

#### Scenario: web-content-items/R2-S23 While a create runs the panel is locked
- **GIVEN** the picker open and the create request held (R2-S13)
- **WHEN** the teacher presses Escape, then presses the pointer on blank page space, then presses "Add item", then presses Tab, and in further runs scrolls the outline until "Add item" is outside the visible area, and resizes the window across 64rem
- **THEN** in every run the panel stays open with `aria-expanded="true"` and no second request is sent; after the crossing it is shown in the placement of the new width (popover or inline panel) and still busy
- **AND** the panel closes only when the create succeeds (R2-S14); a press outside on a row or a button acts only as R2-S26 allows
- **AND** when it fails the panel is still there with the banner of R2-S16 and focus on the pressed entry, not on `<body>` (the focus brings a panel whose button had scrolled out back into view)

#### Scenario: web-content-items/R2-S24 A reopened panel after a failure is clean
- **GIVEN** a failed create (R2-S16) and the panel then closed with Escape
- **WHEN** the teacher presses "Add item" again
- **THEN** the panel opens with no banner and with every entry idle and enabled, and focus on the first entry

#### Scenario: web-content-items/R2-S25 Crossing 64rem with the panel open closes it
- **GIVEN** the popover open and idle at 1100 CSS px, and in a second run the inline panel open and idle at 1000
- **WHEN** the window is resized across 64rem
- **THEN** the panel closes in both runs, `aria-expanded` is `false` and focus is on "Add item"
- **AND** while a create runs it does not close (R2-S23)

#### Scenario: web-content-items/R2-S26 While a create runs, every other request is ignored
- **GIVEN** the parts "Vocabulary" (items A and B, B selected) and "Dialogues", the picker of "Vocabulary" busy with the create held, at 80rem and wider
- **WHEN** the teacher presses "Down", "Up" and "Delete" in the editor head, "Add item" of "Dialogues", "Rename", "Up", "Down" and "Delete" of a part head and "Add part", and then presses a row of "Dialogues"
- **THEN** no request besides the held create is sent and no dialog or second picker opens; the buttons are not disabled, so focus is not lost
- **AND** the row press only selects its item (a selection is not a request)
- **AND** when the create answers 201 the new item is placed last and selected, so the new item wins over the row chosen meanwhile, and no item appears twice; but when the item open in the editor has unsaved changes at the 201 (web-content-items/R8), the new item is placed last and announced as added and is not selected, and the item with unsaved changes stays open with its draft and focus where it was; when it fails the chosen row stays selected and the banner of R2-S16 shows
- **AND** on phones (below 64rem) a row press is ignored while a create runs, so the view stays on the outline and a failure shows its banner and focus there
- **AND** the guard is the one of R3-S10 and R3-S26: it covers every item request of any part and excludes part actions

#### Scenario: web-content-items/R2-S27 A create answered 404 reloads the parts list
- **GIVEN** the parts "Vocabulary", "Words" and "Dialogues" at 80rem and wider, the picker of "Words" open and idle, and "Words" deleted in another tab, so the create answers 404 `NOT_FOUND`; in a second run the whole lesson deleted in another tab, so the parts request after the create answers 404 too
- **WHEN** the teacher picks "Theory"
- **THEN** the parts list is requested again and no longer holds "Words", so "Words" leaves the outline with its rows and its picker, the message "This part no longer exists. The list has been updated." is shown above the list as an alert, and focus is on the head of "Dialogues", the next part (else the previous part's head, else "Add part"), as in web-content-structure/R11-S11
- **AND** in the second run the page shows the lesson not-found state of web-content-structure/R9-S6 with focus on its `h1`
- **AND** in neither run is a banner or a "Try again" left that can never succeed

#### Scenario: web-content-items/R2-S28 A create under the stale-list alert keeps the alert
- **GIVEN** the part "Vocabulary" with the items A, B, C at 80rem and wider, and B moved down with the move answered 200 and the list request after it failing, so the rows still read A, B, C under the alert "The items could not be loaded." with "Try again" (R3-S12) while the backend holds A, C, B
- **WHEN** the teacher picks "Theory" in the picker of "Vocabulary" and the create answers 201 with the item D
- **THEN** the alert and its "Try again" stay above the rows, and the row of D is added last under them, so the rows read A, B, C, D, the count reads "4 items", and D is selected and focused as in R2-S14
- **AND** pressing "Try again" requests the list again and shows the backend's order A, C, B, D, as in R3-S12

#### Scenario: web-content-items/R2-S29 The pick branches on the entry's `initialPayload`
- **GIVEN** the test registry of web-content-items/R15-S1, with "Stub ready" returning a payload and "Stub draft" returning `null`, the picker open at 80rem and wider, and the create held
- **WHEN** the teacher activates "Stub ready", and in a second run "Stub draft"
- **THEN** in the first run one `POST` is sent with the entry's `code` and `initialPayload(lang)` and no `title`, and the busy state of R2-S13 is shown
- **AND** in the second run no request is sent, the entry shows no busy state, and the draft opens as R15-S1 says
- **AND** the page never sends a `null` payload

#### Scenario: web-content-items/R2-S30 The picker lists only the registered types, under their group labels in catalogue order
- **GIVEN** a test registry with the entries of the types `voice-recording`, `gap-fill`, `theory` and `test`, given in that order (a component test), the picker open at 80rem and wider, and in a second run the UI language `ru`
- **WHEN** the teacher opens the picker
- **THEN** four groups are shown in the catalogue's order, each a label over its own list: "Material" with "Theory", "Gaps" with "Gap fill", "Questions" with "Multiple choice", "Recorded answers" with "Voice recording" («Материал», «Пропуски», «Вопросы», «Ответ записью»); within a group the entries are in the catalogue's order
- **AND** no label "Order and match" («Порядок и соответствие») and no button for a type with no registered entry is shown: nothing is shown disabled
- **AND** the panel stays the one list named "Item type" with one item per group, each group's nested list is named by its label (`aria-labelledby`), a label is no button and takes no focus, and focus is on the first entry, "Theory"

#### Scenario: web-content-items/R2-S31 The group labels stay while a create runs and after a failure
- **GIVEN** the picker of R2-S30 with the create held, and in a second run the create answered 500
- **WHEN** the teacher activates "Theory", and in the second run the answer arrives
- **THEN** in both runs the four group labels and their lists stay in place, the pressed entry reads "Adding…" while held (R2-S13) and every entry is natively disabled, and a label is not a button and carries no `disabled` and no `aria-busy`
- **AND** after the failure the banner of R2-S16 is under the last group, and the labels and entries are as in R2-S30

#### Scenario: web-content-items/R2-S32 Picking Voice recording creates the item at once with its starting payload
- **GIVEN** the picker open in an English UI at 80rem and wider, the create request held, and in a second run the UI language `ru` (a component test with the application's registry)
- **WHEN** the teacher activates the entry "Voice recording" («Запись голоса»)
- **THEN** one `POST` is sent with the body `{"type":"voice-recording","payload":{"prompt":"Describe what students should record.","timeLimitSeconds":60}}` and no `title` (Russian prompt «Опишите, что ученикам нужно записать.»), the starting prompt being in the UI language whatever the content language is, and the busy state of R2-S13 is shown
- **AND** after the 201 the item is appended last, selected, with the Title field focused as R2-S14 says, and no draft opens (R15 is not used): the entry has `initialPayload`, no `draftPayload` and no `draftFocus`
- **AND** the types with a starting payload are Theory, Written answer, Voice recording and Photo answer, and the rest of the picker is as R2-S2 says

#### Scenario: web-content-items/R2-S33 Picking Photo answer creates the item at once with its starting payload
- **GIVEN** the picker open in an English UI at 80rem and wider, the create request held, and in a second run the UI language `ru` (a component test with the application's registry)
- **WHEN** the teacher activates the entry "Photo answer" («Ответ фотографией»)
- **THEN** one `POST` is sent with the body `{"type":"photo-answer","payload":{"prompt":"Describe what students should photograph.","maxPhotos":1}}` and no `title` (Russian prompt «Опишите, что ученикам нужно сфотографировать.»), the starting prompt being in the UI language whatever the content language is, and the busy state of R2-S13 is shown
- **AND** after the 201 the item is appended last, selected, with the Title field focused as R2-S14 says, and no draft opens (R15 is not used): the entry has `initialPayload`, no `draftPayload` and no `draftFocus`
- **AND** the entry "Photo answer" stands after "Voice recording" in the group "Recorded answers" and is the last button of the picker

### Requirement: R3 Move and delete an item from the editor head

The editor head SHALL hold the word buttons "Up", "Down", "Delete" and "Move". "Up" and "Down" move the selected item by one position and are disabled at the ends; "Delete" opens a confirmation dialog with the safe choice first and the affected-student line of web-content-structure R13-R15, and removes the item once confirmed; "Move" opens the move dialog of web-content-structure R17 and is never disabled. Each placement of the head and the focus after each action is a scenario.

#### Scenario: web-content-items/R3-S1 The actions sit at the right of the title when they fit
- **GIVEN** the editor column (the pane's inner width up to `--reading-width`) at 80rem and wider with enough width for the title block's minimum plus the buttons, an item "Theory" selected, UI language `en`
- **WHEN** the editor head is shown
- **THEN** the buttons "Up", "Down", "Delete" and "Move" sit in one group at the right on the baseline of the title's first line, `--space-adjacent` apart, and the identity block (icon, title, position line) fills the rest of the line to their left
- **AND** the tab order is "Up", "Down", "Delete", "Move" and their accessible names are "Up: ", "Down: ", "Delete: " and "Move: " followed by the item's title (or type name)

#### Scenario: web-content-items/R3-S2 The actions drop under the title when the head is too narrow
- **GIVEN** the editor column whose inner width is less than the title block's minimum width (20rem, `calc(var(--reading-width) / 2)`, no token) plus the group of the four buttons plus the gap between them: the UI language `ru`, where «Вверх», «Вниз», «Удалить» and «Переместить» are wide, at 1024 CSS px, at 1280 with the tree and at 1280 with the tree hidden, and the UI language `en` at 1280 with the tree
- **WHEN** the editor head is shown
- **THEN** the group of buttons wraps below the identity block, with the same gaps, shifted toward the start so that the label of "Up" («Вверх») starts on the left edge of the type icon, and the identity block keeps at least the minimum width
- **AND** the tab order and the accessible names are those of R3-S1, and the same item in `en` at 1280 CSS px with the tree hidden shows R3-S1, with the type icon on the left edge of the column

#### Scenario: web-content-items/R3-S3 On phones "Delete" is on the title line and "Up" and "Down" below
- **GIVEN** the editor view at 360 CSS px with an item "Theory" selected in a part with a short name
- **WHEN** the head is shown
- **THEN** the first line holds the muted type icon and the heading "Theory" with "Delete" at the right of that line, the position line "Item 2 of 3 in “Vocabulary”" follows under the title, and "Up", "Down" and "Move" are on the line below, `--space-adjacent` apart and `--space-adjacent` below the line above; between the position line and these buttons stands the line of the badge of R23, empty for a saved item that is not hidden
- **AND** the line of "Up", "Down" and "Move" starts `--space-inline` before the column's left edge, so the label of "Up" is nearer that edge
- **AND** the tab order is "Delete", "Up", "Down", "Move", the visual order

#### Scenario: web-content-items/R3-S4 A long part name or Russian wraps on phones
- **GIVEN** the editor view at 360 CSS px with a part named with 60 letters and a 200-letter item title, and in a second run the UI language `ru`
- **WHEN** the head is shown
- **THEN** the title and the position line wrap and are never truncated, "Delete" («Удалить») stays at the right of the title's first line, and "Up", "Down" and "Move" («Вверх», «Вниз», «Переместить») share the line below or wrap to a second line, never overlapping or touching "Delete"
- **AND** the page has no horizontal scroll, and no minimum title width applies on phones (it would overflow the 312 CSS px of inner width at 360)

#### Scenario: web-content-items/R3-S5 "Up" is disabled on the first item and "Down" on the last
- **GIVEN** a part with three items, and a part with one item
- **WHEN** the first item, the last item and the only item are selected in turn
- **THEN** for the first item "Up" is natively disabled with the muted disabled opacity and "Down" is enabled; for the last item "Down" is disabled and "Up" enabled; for the only item both are disabled, and a disabled button is skipped by Tab

#### Scenario: web-content-items/R3-S6 "Down" moves an item by one position
- **GIVEN** the part "Vocabulary" with the items A, B, C and B selected at 80rem and wider
- **WHEN** the teacher presses "Down"
- **THEN** one `PATCH .../items/{id}/position` with `{"position": 3}` is sent, the position taken from B's index in the shown list plus one, and the list is requested again
- **AND** the rows read A, C, B, B is still selected, the head reads "Item 3 of 3 in “Vocabulary”", the hidden status "Item moved to position 3 of 3." is announced, and the part is the part of the last action
- **AND** focus stays on "Down" until it becomes disabled (R3-S8)

#### Scenario: web-content-items/R3-S7 "Up" moves an item by one position
- **GIVEN** the items A, B, C with B selected
- **WHEN** the teacher presses "Up"
- **THEN** one request with `{"position": 1}` is sent, the rows read B, A, C, the head reads "Item 1 of 3 in “Vocabulary”", and "Up" has become disabled, so focus moves to "Down" (R3-S8)

#### Scenario: web-content-items/R3-S8 After a move to the first position focus goes to "Down"
- **GIVEN** the items A, B, C with B selected and focus on "Up"
- **WHEN** the teacher presses "Up" and the list answers
- **THEN** focus is on "Down", not on `<body>` and not on the disabled "Up"

#### Scenario: web-content-items/R3-S9 After a move to the last position focus goes to "Up"
- **GIVEN** the items A, B, C with B selected and focus on "Down"
- **WHEN** the teacher presses "Down" and the list answers
- **THEN** focus is on "Up", not on `<body>` and not on the disabled "Down"

#### Scenario: web-content-items/R3-S10 Repeated presses while a move runs are ignored
- **GIVEN** the move request held
- **WHEN** the teacher presses "Down" twice and then "Delete", "Move" and the "Add item" of any part while the request is held
- **THEN** exactly one request is sent, the buttons are not disabled (focus is not lost), "Delete" and "Move" open no dialog and "Add item" opens no picker until the list answers

#### Scenario: web-content-items/R3-S11 A failed move shows an alert under the head and reloads the list
- **GIVEN** the move request answered with 500
- **WHEN** the teacher presses "Down"
- **THEN** a danger alert "Something went wrong. Please try again." is shown directly under the editor head, one `--space-inline` below it, the list is requested again, and the rows keep their order of the answer
- **AND** focus stays on "Down"

#### Scenario: web-content-items/R3-S12 A failed reload after a move keeps the rows and offers "Try again"
- **GIVEN** the move answered 200 and the list request after it fails
- **WHEN** the teacher presses "Down"
- **THEN** the old rows stay in their order, and an alert "The items could not be loaded." with a secondary "Try again" button is shown above the rows of that part, and focus stays on the pressed button; the alert is one `--space-inline` above the first row
- **AND** pressing "Try again" requests the list again and, once it answers, removes the alert, and focus, when it was on "Try again" and was not moved to another control while the request ran, moves to that part's "Add item"

#### Scenario: web-content-items/R3-S13 An item that no longer exists when it is moved
- **GIVEN** the move answered 404 `NOT_FOUND` and the list after it no longer holds the item
- **WHEN** the teacher presses "Down"
- **THEN** an alert "This item no longer exists. The list has been updated." is shown above the rows of that part, one `--space-inline` above the first row, the row is removed, the selection and `?item` are cleared, and the editor pane shows the prompt of web-content-items/R1-S18
- **AND** focus goes to the next row in that part, else the previous row, else that part's "Add item"
- **AND** when the item has unsaved changes (web-content-items/R8), the alert is shown and the row removed as above, but the editor pane shows the state of web-content-items/R8-S19 in place of the prompt, with the typed title and text kept, `?item` still naming the item and focus on "Close item"; "Close item" then clears the selection and `?item` and moves focus by the rule above

#### Scenario: web-content-items/R3-S14 "Delete" opens a plain confirmation dialog with the safe choice first
- **GIVEN** the item "Theory" selected, in a second run the UI language `ru` and in a third run 360 CSS px
- **WHEN** the teacher presses "Delete"
- **THEN** a modal dialog "Delete “Theory”?" (Russian «Удалить «Теория»?») opens with the position line first, as its own paragraph ("Item 1 of 2 in “Greetings”", Russian «Элемент 1 из 2 в части «Greetings»»), then the text "The item is deleted. This cannot be undone.", and the buttons "Keep item" first and the danger "Delete item" second, as in the lesson and part delete dialogs (Russian «Оставить элемент» and «Удалить элемент»), stacked on phones
- **AND** focus is on "Keep item", and no `DELETE` is sent

#### Scenario: web-content-items/R3-S15 "Keep item" closes the dialog without a request
- **GIVEN** the delete dialog open
- **WHEN** the teacher activates "Keep item"
- **THEN** the dialog closes, no `DELETE` is sent, and focus is on the head's "Delete" (on phones too)

#### Scenario: web-content-items/R3-S16 Escape closes the dialog without a request
- **GIVEN** the delete dialog open and idle
- **WHEN** the teacher presses Escape
- **THEN** the dialog closes, no `DELETE` is sent, and focus is on the head's "Delete"

#### Scenario: web-content-items/R3-S17 A deleted item is removed and focus goes to the next row
- **GIVEN** the part "Vocabulary" with the items A, B, C, B selected, and the delete answering 204, at 80rem and wider
- **WHEN** the teacher confirms "Delete item"
- **THEN** one `DELETE` is sent, the dialog closes, the row of B is removed at once, the rows read A, C with "Item 2 of 2" for C, the count reads "2 items", the selection and `?item` are cleared, and the editor pane shows its prompt
- **AND** the hidden status "Item deleted." (Russian «Элемент удалён.») is announced and the list is requested again
- **AND** focus is on the row of C, the next row in the part

#### Scenario: web-content-items/R3-S18 Deleting the last item moves focus to the previous row
- **GIVEN** the items A, B, C with C selected
- **WHEN** the teacher confirms the delete
- **THEN** focus is on the row of B

#### Scenario: web-content-items/R3-S19 Deleting the only item moves focus to "Add item"
- **GIVEN** a part with one item selected
- **WHEN** the teacher confirms the delete
- **THEN** the part shows the empty text of web-content-items/R1-S7 and its count reads "0 items", and focus is on that part's "Add item"

#### Scenario: web-content-items/R3-S20 The delete dialog is locked while the request runs and failures stay in it
- **GIVEN** the delete request held, in a second run answered with 500
- **WHEN** the teacher confirms "Delete item"
- **THEN** while held the confirm button reads "Deleting…" (Russian «Удаление…») with its width kept and `aria-busy="true"`, "Keep item" and the close button are disabled and Escape does not close the dialog
- **AND** on the 500 the dialog stays open with a danger banner holding the translated text of the answer's code, as the lesson and part delete dialogs do (for `INTERNAL_ERROR` "Something went wrong on our side. Please try again later.", Russian «Что-то пошло не так на нашей стороне. Попробуйте позже.»), the buttons are enabled again, focus is on the confirm button "Delete item" (it was disabled and busy, so the page sets the focus), nothing is removed, and "Keep item" and Escape close it as in R3-S15 and R3-S16

#### Scenario: web-content-items/R3-S21 An item that is already gone when it is deleted
- **GIVEN** the delete answered 404 `NOT_FOUND`
- **WHEN** the teacher confirms "Delete item"
- **THEN** the dialog closes, the alert of web-content-items/R3-S13 is shown, the row is removed, the selection is cleared, and focus follows the rule of R3-S17 to R3-S19

#### Scenario: web-content-items/R3-S22 A failed reload after a delete keeps the remaining rows
- **GIVEN** the delete answered 204 and the list request after it fails
- **WHEN** the teacher confirms "Delete item"
- **THEN** the rows without the deleted item stay, an alert "The items could not be loaded." with "Try again" is shown above them, and focus is on the row that the rule of R3-S17 to R3-S19 names; pressing "Try again" moves focus to that part's "Add item" once the alert is gone, unless the teacher moved focus to another control while the request ran

#### Scenario: web-content-items/R3-S23 On phones a delete returns to the outline
- **GIVEN** the editor view at 360 CSS px of the second of three items, the delete answering 204, and in a second run the item gone (404) when it is moved
- **WHEN** the teacher confirms the delete, and in the second run presses "Down"
- **THEN** in both runs the outline is shown with `?item` removed, the row is removed, and focus is on the next row, else the previous row, else that part's "Add item"
- **AND** the editor's history entry is replaced by the outline address (the history length does not grow), so the browser's Back never reopens the deleted item
- **AND** the title bar shows the course parent line again and its back button leads to the course (web-content-structure/R9-S13)
- **AND** when in the second run the item has unsaved changes (web-content-items/R8), the row is removed as above, but the editor view stays open in the state of web-content-items/R8-S19 with the typed title and text kept, `?item` still naming the item and focus on "Close item"; "Close item" then returns to the outline exactly as the second run says above

#### Scenario: web-content-items/R3-S24 Move and delete in Russian
- **GIVEN** the UI language `ru`
- **WHEN** the teacher opens an item and its delete dialog
- **THEN** the head reads «Вверх», «Вниз», «Удалить» and «Переместить», the names «Вверх: », «Вниз: », «Удалить: » and «Переместить: » and the item's title, the position line «Элемент 2 из 3 в части «Лексика»» and the statuses «Элемент перемещён на позицию 3 из 3.» and «Элемент удалён.»
- **AND** no text in the head, the dialog or the alerts is English

#### Scenario: web-content-items/R3-S25 The session ends during a move or a delete
- **GIVEN** a logged-in teacher
- **WHEN** a move, a delete or the list request after one is answered with 401, one per run
- **THEN** in every run the session-ended flow of web-auth R6 runs and the login page is shown

#### Scenario: web-content-items/R3-S26 Item requests and part requests exclude each other
- **GIVEN** at 80rem and wider an item selected, and in one run a part move held (or the list request after it), in a second run an item move held (or the list request after a move or a delete)
- **WHEN** in the first run the teacher presses "Up", "Down", "Delete" and "Move" in the editor head and "Add item" of any part, and in the second run presses "Rename", "Up", "Down" and "Delete" of a part head and "Add part"
- **THEN** in both runs only the held request is sent, no dialog or picker opens, and the buttons are not disabled
- **AND** once the answer and the list request after it have returned, the presses act again
- **AND** the same holds while a delete of an item or a create runs, and a press on a row still selects (R2-S26)

#### Scenario: web-content-items/R3-S27 At wide panes the head and the text share one column
- **GIVEN** an item of a registered type selected at 1440 CSS px with the tree (the editor's inner width about 711 CSS px, below 50rem), and in a second run at 1280 CSS px with the tree, UI language `en`
- **WHEN** the editor pane is shown
- **THEN** the head, the Title field, the editor, the footer and the "How students see it" section sit in that order in one column at most `--reading-width` (40rem) wide, start-aligned in the pane
- **AND** the surface to the right of the column is empty at 1440, and EH1 or EH2 is decided by the column's width, not the pane's
- **AND** at 1440 the actions are on the title line (R3-S1) and the right edge of the "Move" button is level with the right edge of the column
- **AND** at 1280 with the tree the column fills the pane and the actions are under the identity block (R3-S2)

#### Scenario: web-content-items/R3-S28 A part that is gone when its item is moved or deleted leaves the outline
- **GIVEN** the parts "Vocabulary", "Words" and "Dialogues" at 80rem and wider with an item of "Words" selected, and "Words" deleted in another tab, so the move answers 404 `NOT_FOUND` and the items request of "Words" after it answers 404 too; in a second run the same with the delete answering 404; in a third run the whole lesson deleted in another tab, so the parts request answers 404 as well
- **WHEN** the teacher presses "Up", and in the second run confirms "Delete item"
- **THEN** the row is removed and the items of "Words" are requested again (R3-S13, R3-S21); on their 404 the parts list is requested again and no longer holds "Words", so "Words" leaves the outline with its rows and alerts, the message "This part no longer exists. The list has been updated." is shown above the list as an alert, and focus is on the head of "Dialogues", the next part (else the previous part's head, else "Add part"), as in web-content-structure/R11-S11
- **AND** no alert "The items could not be loaded." with a "Try again" that can never succeed is left
- **AND** in the third run the page shows the lesson not-found state of web-content-structure/R9-S6 with focus on its `h1`
- **AND** when the item has unsaved changes (web-content-items/R8), in the first run "Words" leaves the outline and the message is shown as above, but the editor pane shows the state of web-content-items/R8-S19 with the typed title and text kept, `?item` still naming the item and focus on "Close item", and "Close item" then clears the selection and `?item` and moves focus to the head of "Dialogues" by the rule above; in the third run the not-found state replaces the page and the typed text with it

#### Scenario: web-content-items/R3-S29 A move answered 404 after another item was selected keeps that selection
- **GIVEN** the part "Vocabulary" with the items A and B at 80rem and wider, A selected and already deleted in another tab, and the move request held
- **WHEN** the teacher presses "Down", then clicks the row of B (a row press still selects, R3-S26), and then the move answers 404 `NOT_FOUND`
- **THEN** the row of A is removed, the alert "This item no longer exists. The list has been updated." of R3-S13 is shown above the rows of "Vocabulary" and the list is requested again as in R3-S13, but B stays selected with `?item` naming B, the editor pane shows B, and focus stays on the row of B
- **AND** the selection is cleared and focus moves to the neighbour of the gone row (R3-S13) only when the gone item is still the selected one when the answer arrives

#### Scenario: web-content-items/R3-S30 On phones a move answered 404 after going back to the outline focuses the neighbour row
- **GIVEN** the editor view at 360 CSS px of B, the second of the items A, B, C of "Vocabulary", opened by a tap from the outline (R1-S24), B deleted in another tab, and the move request held
- **WHEN** the teacher presses "Up", then the browser's Back, and in a second run the title bar's back button, so the outline is shown with focus on the row of B (R1-S25), and then the move answers 404 `NOT_FOUND`
- **THEN** in both runs the row of B is removed, the alert of R3-S13 is shown above the rows of "Vocabulary", and focus is on the row of C, the next row (else the previous row, else that part's "Add item", the rule of R3-S23), never on `<body>`

#### Scenario: web-content-items/R3-S31 From an editor width of 50rem the form and the preview sit side by side
- **GIVEN** an item of a registered type with a text taller than the pane, selected at 1920 CSS px with the tree hidden (the editor's inner width 50rem or more), and in a second run an item of a type with no registry entry
- **WHEN** the editor pane is shown and the teacher scrolls the pane to the end of the text
- **THEN** the head spans the editor's inner width, and below it the form column (the Title field, the editor and the footer) sits on the left and the "How students see it" section on the right, each at least `--editor-column-min` wide with `--space-section` between them, with no `--reading-width` cap on the two columns
- **AND** the section stays in view at the top of the pane while the pane scrolls, and the footer stays within the form column and never covers the section
- **AND** EH1 or EH2 is decided by the head's width, and in the second run the pane shows the head alone (R1-S4)

#### Scenario: web-content-items/R3-S32 "Move" is on every saved item's head and on no draft
- **GIVEN** a part with three items, a part with one item, an item of a type with no registry entry and an open draft (R15-S1), and an item whose list is still loading
- **WHEN** the first item, the last item, the only item, the "Other" item, the draft and the loading item are selected in turn
- **THEN** every saved item's head, the "Other" one included, shows an enabled "Move"
- **AND** the draft's head shows no "Move", as it shows no "Up", "Down" or "Delete", and while the pane shows "Loading…" it has no head and no "Move"

#### Scenario: web-content-items/R3-S33 "Move" is ignored while another request of the page runs
- **GIVEN** an item selected, and, one per run, a held Save of it, a held create of an item, a delete of the item answered with the items request after it held and another row then pressed, and a held part move
- **WHEN** the teacher presses "Move"
- **THEN** no dialog opens, no "Discard changes?" is asked and no course, lesson or part list is requested for the dialog, the button is not disabled and keeps focus
- **AND** once the request and the list request after it have answered, "Move" acts again

#### Scenario: web-content-items/R3-S34 "Move" is ignored on an item that is gone
- **GIVEN** an item with unsaved changes in the state of R8-S19: in a first run entered by one of the page's own gone paths, which has already removed its row (R3-S13), and in a second run entered by a Save answered 404, so its row is still listed
- **WHEN** the teacher presses "Move"
- **THEN** in both runs nothing happens: no dialog, no "Discard changes?" and no request, and the typed title and text stay
- **AND** the button is not disabled and keeps focus

### Requirement: R7 Item type registry, editor contract and the Theory editor

The client SHALL keep a registry of item types, each with `code`, names, icon, `initialPayload(lang)` (or `null` and `draftPayload(lang)`, sent only by the first Save), `draftFocus` (optional, R15), `outlineText`, `Editor`, `project`, `View` (with an optional `marksInView`), an optional `answerBody` and, for answerable types, `AnswerResult`. An `Editor` may register a check that stops Save with payload errors. A payload error shown by fewer controls than keys also shows the footer banner.

#### Scenario: web-content-items/R7-S1 The picker lists the registered types
- **GIVEN** the picker rendered with a test registry of two entries, "Stub A" and "Stub B" in that order, whose codes are in no catalogue group, each with an icon, a full name and a description (a component test), and in a second run the application's registry as the lesson page of a course with no target language gives it to the picker (web-item-wordlist R1-S2 covers one with a target language)
- **WHEN** the teacher opens the picker, and in the first run picks "Stub B"
- **THEN** the first run shows two entries in the registry's order under no group label (R7-S17), each with its icon, its full name and its description, and the pick sends one `POST` whose `type` is the entry's `code` and whose `payload` is the entry's `initialPayload(lang)` called with the content language (R1-S22)
- **AND** in the second run the picker holds the group "Material" with the entries "Theory", "Image", "Audio", "Video", "Link", "Embed" and "Term list" (web-item-wordlist R4), the group "Gaps" with the entries "Gap fill", "List choice" and "Gap fill with a word box", the group "Questions" with the entries "Multiple choice", "True or false", "Number answer" and "Written answer", the group "Order and match" with the entries "Matching", "Ordering", "Sorting into columns" and "Picture labels" and the group "Recorded answers" with the entries "Voice recording" and "Photo answer", as web-content-items/R2-S2 says, the picker taking its order from the catalogue
- **AND** in the second run the registry holds exactly the entries Theory, gap fill, List choice, Matching, Multiple choice, Number answer, Written answer, True or false, Ordering, Sorting into columns, Gap fill with a word box, Video, Link, Embed, Picture labels, Image, Audio, Voice recording, Photo answer and Term list (codes `theory`, `gap-fill`, `dropdown`, `matching`, `test`, `numeric`, `free-text`, `true-false`, `reorder`, `sort`, `gap-fill-word-box`, `video`, `link`, `embed`, `label-pictures`, `image`, `audio`, `voice-recording`, `photo-answer`, `wordlist`, in that order), and no other

#### Scenario: web-content-items/R7-S2 A row takes its icon, short name and outline text from the entry
- **GIVEN** a part holding an item of the type `stub`, with a test registry entry `stub` whose icon is the Theory type icon, whose short name is "Stub" and whose `outlineText` returns "3 gaps" for the item's payload (a component test), and a theory item whose text is "\n\nFirst line\nSecond line"
- **WHEN** the rows are shown and the untitled `stub` item is chosen
- **THEN** the `stub` row shows the entry's icon, the short name "Stub" and the text "3 gaps", and its accessible name is "Stub, 3 gaps"
- **AND** the theory row shows the Theory icon, "Theory" and "First line" (R1-S3)
- **AND** the editor heading of the `stub` item is the entry's full name, as R1-S20 says for a type name

#### Scenario: web-content-items/R7-S3 A type with no entry keeps the "Other" fallback and is not editable
- **GIVEN** an item of the type `unregistered-type`, which has no registry entry, with the payload `{"text": "Fill in"}`, and in a second run a payload with no `text`
- **WHEN** its row is shown and chosen
- **THEN** the row has an empty icon slot and the short name "Other" («Другое»), with the text line "Fill in" in the first run and none in the second, as R1-S4 says
- **AND** the editor pane shows the head alone with the heading "Other item": no Title field, no editor, no footer, no "How students see it" section and no box, and nothing in the pane sends a `PATCH`
- **AND** choosing another item or leaving the page from it never asks "Discard changes?"

#### Scenario: web-content-items/R7-S4 The pane renders the entry's Editor with the contract props
- **GIVEN** a test registry entry `stub` whose `Editor` records its props and offers a button "Change" that calls `onChange({"value": 2})`, and a selected untitled `stub` item with the payload `{"value": 1}` and the version 4, in a course whose target language is `en` (a component test)
- **WHEN** the pane is shown, the teacher presses "Change", and then presses "Save"
- **THEN** the `Editor` first receives `payload` `{"value": 1}`, `errors` `{}`, `lang` `"en"`, an `onBusy` function and a `registerCheck` function, and after "Change" it receives `payload` `{"value": 2}`
- **AND** after "Change" the footer note reads "Unsaved changes" and the "How students see it" box shows the entry's `View` over `project({"value": 2})` once the preview delay has passed
- **AND** "Save" sends one `PATCH` with the body `{"version": 4, "title": null, "payload": {"value": 2}}`

#### Scenario: web-content-items/R7-S5 `onBusy` holds Save until the editor is ready
- **GIVEN** the `stub` entry of R7-S4 whose `Editor` also offers the buttons "Start upload", which calls `onBusy(true)`, and "End upload", which calls `onBusy(false)`, and the item with unsaved changes (a component test)
- **WHEN** the teacher presses "Start upload", then "Save", then "End upload", then "Save"
- **THEN** after "Start upload" "Save" is natively disabled with the disabled opacity, the note reads "Wait for the upload to finish" («Дождитесь окончания загрузки»), and the press of "Save" sends nothing
- **AND** after "End upload" "Save" is enabled, the note reads "Unsaved changes", and the second press sends one `PATCH`
- **AND** while the editor is busy its fields stay editable and "Discard" stays enabled, since there are unsaved changes
- **AND** in a second run, after "Start upload" the teacher chooses another item and confirms "Discard changes" (R8-S22), and the stub then calls the `onBusy(true)` and the `onChange({"value": 3})` it kept from before: the busy state ends when the item changes or the `Editor` unmounts, so the other item's "Save" is enabled, its note reads "Saved", and the late calls change nothing; choosing the `stub` item again shows its saved payload `{"value": 1}` with "Save" enabled

#### Scenario: web-content-items/R7-S6 The Editor receives the errors at its payload paths and shows them
- **GIVEN** the `stub` entry, whose `Editor` marks a control invalid for each key it receives, and the `PATCH` answered 400 `VALIDATION_FAILED` with `errors` `[{"field": "payload.items.0.text", "code": "REQUIRED"}, {"field": "payload.items.1.text", "code": "TOO_LONG"}]` (a component test)
- **WHEN** the teacher presses "Save"
- **THEN** the `Editor` receives `errors` `{"payload.items.0.text": ["REQUIRED"], "payload.items.1.text": ["TOO_LONG"]}`, the key being the backend field path as sent (in this stub `payload.items.0.text`; a real path reads `payload.segments[1].answers[0]`), and focus is on the first control in document order that the `Editor` marks invalid (`aria-invalid="true"`)
- **AND** no banner is shown in the footer and the Title field is not marked invalid
- **AND** when the next Save starts the `Editor` receives `errors` `{}` again

#### Scenario: web-content-items/R7-S7 The preview gives the View the projected content and no answer props
- **GIVEN** the `stub` entry whose `project` returns `{"shown": 1}` for the payload `{"value": 1}`, and whose `View` records its props, shows the projected value and offers a button "Pick" that changes the `View`'s own state (a component test)
- **WHEN** the "How students see it" box is shown and the teacher presses "Pick"
- **THEN** the `View` receives `content` `{"shown": 1}` and the content language as `lang`, and no `onAnswer`, `answer`, `disabled` or `errors` prop
- **AND** the press changes only the `View`'s own state: no request is sent, no result or mark is shown, and the draft and the footer note do not change

#### Scenario: web-content-items/R7-S8 The entry type accepts every part of the contract
- **GIVEN** the registry entry type, checked by a type test (`expectTypeOf` and `@ts-expect-error` in Vitest)
- **WHEN** test entries are type-checked
- **THEN** an entry whose `initialPayload` returns a payload, an entry whose `initialPayload` may return `null` and that has a `draftPayload`, with or without `draftFocus: 'editor'`, an entry with an `answerBody` and an `AnswerResult`, and the Theory entry are accepted
- **AND** an entry whose `initialPayload` may return `null` and that has no `draftPayload` is rejected
- **AND** the `View` props take `content` and `lang` and the optional `answer`, `onAnswer`, `disabled` and `errors` (the error codes of each unit, by the unit's index: `Readonly<Record<number, readonly string[]>>`); the `Editor` props are `payload`, `onChange`, `errors`, `lang`, `onBusy` and `registerCheck`; the `AnswerResult` props are `content`, `answer`, `marks`, `acceptedAnswers` and `lang`
- **AND** an entry may set `marksInView: true`, and only then may its `View` also read the optional `checked` (`{answer, marks, acceptedAnswers}`: the answer the shown result was checked for, web-student-content R5); an entry whose `View` reads `checked` without `marksInView` is rejected

#### Scenario: web-content-items/R7-S9 The Theory entry
- **GIVEN** the application's registry, the UI language `en` and in a second run `ru` (unit tests of the entry)
- **WHEN** the Theory entry is read and its functions are called
- **THEN** its `code` is `theory`, its names are the keys `items.types.theory.short`, `items.types.theory.full` and `items.types.theory.description` ("Theory", "Theory", "Explanation or text to read."; «Теория», «Теория», «Объяснение или текст для чтения.»), taken from the catalogue (web-content-items/R12-S6), and its icon is the Theory type icon
- **AND** `initialPayload("ru")` and `initialPayload("en")` both return `{"text": "Theory text goes here."}` in the first run and `{"text": "Здесь будет текст теории."}` in the second: the starting text is in the UI language whatever `lang` is (R2-S13)
- **AND** `outlineText({"text": "\n\nFirst line\nSecond line"})` returns "First line", and `project({"text": "a"})` returns `{"text": "a"}`, the student content of a theory item being its payload unchanged
- **AND** it has no `draftPayload`, no `answerBody` and no `AnswerResult`

#### Scenario: web-content-items/R7-S10 The Theory editor is a plain textarea of the Markdown text
- **GIVEN** a selected theory item with the text "Hello" at 80rem and wider, and in a second run at 360 CSS px, UI language `en`, and in a third run `ru`
- **WHEN** the editor is shown and the teacher types " world" at the end of the text, presses Enter, and pastes a text of 300 characters
- **THEN** the editor is a native `textarea` labelled "Text" («Текст») that held "Hello", with 12 visible rows, resizable vertically only, in the body font and size, with no `maxlength`
- **AND** the typed and pasted characters and the line break are in the textarea and in the draft, nothing is cut, and the note reads "Unsaved changes"
- **AND** the page adds no key handler to the textarea: Tab moves focus on to the next control

#### Scenario: web-content-items/R7-S11 Errors at the theory text are shown at the textarea per code
- **GIVEN** the `PATCH` of a theory item answered 400 `VALIDATION_FAILED` with `errors` `[{"field": "payload.text", "code": "REQUIRED"}]` after the teacher emptied the textarea; in a second run `TOO_LONG` after a text of 20001 characters; in a third run `INVALID_TYPE`; in a fourth and a fifth run the first two again with the UI language `ru`
- **WHEN** the teacher presses "Save"
- **THEN** the textarea is marked invalid as web-client R30 says (`aria-invalid="true"`, the danger border that moves no text, described by the message under it with the alert icon and no `role="alert"`), the message reading "Enter the text." in the first run, "The text is too long: at most 20,000 characters." in the second, "This value is not valid. Check it." in the third, «Введите текст.» in the fourth and «Текст слишком длинный: не больше 20 000 символов.» in the fifth (both spaces of the Russian number and unit are U+00A0)
- **AND** focus is on the textarea, the typed text stays, no banner is shown and the note reads "Unsaved changes"
- **AND** the client sent the empty text and the 20001-character text as typed: it checks neither blankness nor length itself, so a text of only U+00A0 characters, which the backend accepts, is saved

#### Scenario: web-content-items/R7-S12 The Title field
- **GIVEN** a selected theory item titled "Greetings", in a second run an untitled one, UI language `en`, and in a third run `ru`
- **WHEN** the editor is shown and the teacher types "!" at the end of the title
- **THEN** above the type's editor a single-line text field labelled "Title (optional)" («Название (необязательно)») held "Greetings" in the first run and was empty in the second, with no `maxlength` and no placeholder standing in for the label
- **AND** after the typing the note reads "Unsaved changes", and the head's heading keeps the saved title (or the type's full name) until a Save succeeds (R8-S5)
- **AND** Enter in the Title field submits the editor form: it saves as a press of "Save" does (one `PATCH`, R8-S3), and while "Save" is disabled (a Save in flight, R8-S3, or an `Editor` busy, R7-S5) it sends nothing

#### Scenario: web-content-items/R7-S13 A payload error the Editor does not show falls back to the footer banner
- **GIVEN** the `stub` entry of R7-S6, whose `Editor` renders a control only for `payload.items.0.text`, with unsaved changes and the focus on "Save", and the `PATCH` answered 400 `VALIDATION_FAILED` with `errors` `[{"field": "payload.items.5.text", "code": "REQUIRED"}]` (a component test)
- **WHEN** the teacher presses "Save"
- **THEN** the `Editor` receives `errors` `{"payload.items.5.text": ["REQUIRED"]}`, and since after that render no control inside the `Editor`'s own region (the Title field and the footer are outside it) is marked invalid (`aria-invalid="true"`), the footer banner of R8-S14 reads "Some of the entered values are not valid." with `role="alert"`
- **AND** focus is on "Save", not on `<body>`, the typed payload stays and the note reads "Unsaved changes"

#### Scenario: web-content-items/R7-S14 A payload error shown by some controls and not by others adds the footer banner
- **GIVEN** the `stub` entry of R7-S6, whose `Editor` renders controls for `payload.items.0.text` and `payload.items.1.text` only, a selected `stub` item with unsaved changes and focus on "Save", and the `PATCH` answered 400 `VALIDATION_FAILED` with `errors` `[{"field": "payload.items.0.text", "code": "REQUIRED"}, {"field": "payload.items.5.text", "code": "REQUIRED"}]`; in a second run the same errors for the first Save of a draft; in a third run the errors `[{"field": "payload.items.0.text", "code": "REQUIRED"}, {"field": "payload.items.1.text", "code": "TOO_LONG"}]`; in a fourth run a draft's first Save answered 400 with `[{"field": "title", "code": "TOO_LONG"}, {"field": "payload.items.5.text", "code": "REQUIRED"}]` (a component test)
- **WHEN** the teacher presses "Save"
- **THEN** in the first and second runs the `Editor` receives both keys, one control inside the `Editor`'s own region is marked invalid (`aria-invalid="true"`) with its message, and the footer banner of R8-S14 "Some of the entered values are not valid." with `role="alert"` is added to that mark, since fewer controls of that region are marked than payload keys were given (the Title field is not counted and its error is not a payload key)
- **AND** focus is on the first marked control, not on the banner, the typed values stay and the note is unchanged
- **AND** in the third run both controls are marked and no banner is shown, as R7-S6 says: the banner is added only in the mixed case, and the marks of the normal case are the ones web-client/R17 describes for the forms it names, which this scenario does not change
- **AND** in the fourth run the Title field is marked and shows its message, the `Editor` marks no control for `payload.items.5.text`, so the count over the `Editor`'s region (0 marked against 1 key) gives the banner: a marked Title field does not hide the unshown payload error
- **AND** the rule is that of the page: it holds for a saved item's `PATCH`, for the first Save of a draft (R16) and for any `Editor`, and the count compares the controls of the `Editor`'s region with the payload keys; one control that shows two keys also gives the banner, true but redundant, while an `Editor` that marks two elements for one key (a control and its container) reaches or passes the key count and hides a missing one, a known limit that decision D14 of the change `ui-item-draft-create` (#578) accepts

#### Scenario: web-content-items/R7-S15 A check the Editor registers stops the Save before any request
- **GIVEN** a test registry entry `stub` whose `Editor` calls `registerCheck` once with a function that returns `{"payload.value": ["BAD"]}` while the value is "x" and `{}` otherwise, and marks a control invalid for each key it receives; a saved `stub` item with the value "x" typed, and in a second run the first Save of a `stub` draft with the value "x", in a third run Enter pressed in the Title field of the saved item, and in a fourth run a saved `stub` item after a 409 conflict (R8-S15) whose value is then changed to "x" and "Save again" pressed (a component test)
- **WHEN** the teacher presses "Save" (in the fourth run "Save again", R8-S16)
- **THEN** the check runs before `onSave`, no `PATCH` and no `POST` is sent, and the `Editor` receives `errors` `{"payload.value": ["BAD"]}` through the same prop as a backend 400: focus is on the first control the `Editor` marks invalid, no banner is shown when the marked controls are as many as the keys (R7-S14 otherwise), the typed values stay, and the note is unchanged ("Unsaved changes", for a draft "Not saved yet")
- **AND** "Save" is enabled with its idle label and never shows "Saving…", and the in-flight guard is not taken, so another request of the page is not ignored
- **AND** when the next Save starts the `Editor` receives `errors` `{}` first and the check runs again; once it returns `{}` or `null` the request is sent once, as R8-S3 and R16-S1 say
- **AND** the guard of R8-S7 is tested first: while another item request is held a press of "Save" or "Save again" is ignored and the check does not run, so no message appears
- **AND** in the fourth run the conflict banner of R8-S15 stays with "Save again" and "Load saved version", because no Save started (R8-S14)

#### Scenario: web-content-items/R7-S16 A registered check belongs to its Editor
- **GIVEN** the `stub` entry of R7-S15 with an item whose check returns an error, and a second selected item of the type `theory` (a component test)
- **WHEN** the teacher chooses the theory item (and confirms "Discard changes" if asked), and presses "Save" of the theory item
- **THEN** the check of the `stub` Editor is not called, since it was removed when that `Editor` unmounted, and the theory item's `PATCH` is sent once
- **AND** an `Editor` that registers no check, as Theory's, saves as before, and `registerCheck(null)` removes a check

#### Scenario: web-content-items/R7-S17 An entry whose code is in no catalogue group is listed after the groups, under no label
- **GIVEN** a test registry with the entries of the types `theory` and `gap-fill` and one stub entry whose code is in the catalogue of no group (a component test)
- **WHEN** the teacher opens the picker
- **THEN** the groups "Material" and "Gaps" are shown as in R2-S30, and the stub entry follows them as one more item of the outer list, in a nested list under no label
- **AND** the application's registry holds no such entry: it is a way of testing only (R12-S9)

#### Scenario: web-content-items/R7-S18 An entry may ask for the Editor's first control to take the focus of its draft
- **GIVEN** the application's registry (a unit test) and the test registry of web-content-items/R15-S9
- **WHEN** the entries are read for `draftFocus`
- **THEN** the only entry of the application's registry with `draftFocus` is `image`, whose value is `'editor'`, and every other entry has none
- **AND** the field is read only when the entry's type is picked as a draft (R15-S9): picking a type with a starting payload never reads it (R2-S14), and an entry with no `draftFocus` has the draft behaviour of R15-S1 unchanged

#### Scenario: web-content-items/R7-S19 The Voice recording Editor receives the errors at its three payload paths
- **GIVEN** the application's registry with the `voice-recording` entry, a selected item of that type with unsaved changes, and the `PATCH` answered 400 `VALIDATION_FAILED` with `errors` `[{"field": "payload.timeLimitSeconds", "code": "INVALID_FORMAT"}, {"field": "payload.prompt", "code": "TOO_LONG"}]`; in a second run `payload.text` `TOO_LONG` and `payload.extra` `UNKNOWN_FIELD` (a component test)
- **WHEN** the teacher presses "Save"
- **THEN** the `Editor` receives `errors` `{"payload.timeLimitSeconds": ["INVALID_FORMAT"], "payload.prompt": ["TOO_LONG"]}`, marks the Task field and the Time limit input (`aria-invalid="true"`) with their messages, focus is on the first marked control in document order, the Task field, and no footer banner is shown, as R7-S6 and R7-S14 say
- **AND** in the second run the text area "Text to read aloud" is marked and the path `payload.extra`, which no control shows, adds the footer banner of R8-S14, with focus on the marked text area

#### Scenario: web-content-items/R7-S20 The Photo answer Editor receives the errors at its two payload paths
- **GIVEN** the application's registry with the `photo-answer` entry, a selected item of that type with unsaved changes, and the `PATCH` answered 400 `VALIDATION_FAILED` with `errors` `[{"field": "payload.maxPhotos", "code": "INVALID_FORMAT"}, {"field": "payload.prompt", "code": "TOO_LONG"}]`; in a second run `payload.prompt` `REQUIRED` and `payload.extra` `UNKNOWN_FIELD` (a component test)
- **WHEN** the teacher presses "Save"
- **THEN** the `Editor` receives `errors` `{"payload.maxPhotos": ["INVALID_FORMAT"], "payload.prompt": ["TOO_LONG"]}`, marks the Task field and the "Number of photos" select (`aria-invalid="true"`) with their messages, focus is on the first marked control in document order, the Task field, and no footer banner is shown, as R7-S6 and R7-S14 say
- **AND** in the second run the Task field is marked "Enter the task." and the path `payload.extra`, which no control shows, adds the footer banner of R8-S14, with focus on the marked Task field

### Requirement: R8 Saving an item, leaving with unsaved changes and the student preview

A registered type's editor SHALL save title and content only on Save (hint, attempts: R25): a footer with Save, Discard and a note; a saved item's Save sends one `PATCH`; a draft's footer is R15, R16. A failure keeps what was typed unless the session ended or the lesson is gone. Leaving unsaved changes in ways the page controls SHALL first ask "Discard changes?" unless the action confirms itself or the item is gone. "How students see it" SHALL show the type's `View` over `project(draft)`.

#### Scenario: web-content-items/R8-S1 The footer of an editor with no unsaved changes
- **GIVEN** a selected theory item with no hint and no unsaved changes at 80rem and wider, UI language `en`, and in a second run `ru`
- **WHEN** the editor is shown
- **THEN** after the type's editor a footer holds the primary button "Save" («Сохранить»), the secondary button "Discard" («Сбросить»), natively disabled, and the muted note "Saved" («Сохранено») with the `check` icon
- **AND** the note is not a live region and has no `role`
- **AND** the tab order in the pane after the head's buttons is the checkbox "Hidden from students" («Скрыт от учеников», web-content-items/R23), the Title field, the textarea, "Save" (the disabled "Discard" is skipped), the field "Hint for students (optional)" («Подсказка для учеников (необязательно)»), the button "Save hint" («Сохранить подсказку»), then the links and scroll regions inside the "How students see it" box (for an item checked automatically the select "Number of attempts" comes before the hint field, web-content-items/R25)
- **AND** this is the footer of a saved item: the footer of a draft keeps "Discard" enabled and the note "Not saved yet" (web-content-items/R15-S2, R17-S1)

#### Scenario: web-content-items/R8-S2 Typing makes the changes unsaved and the head keeps the saved state
- **GIVEN** a theory item saved with the title "Greetings" and the text "Hello", with no unsaved changes
- **WHEN** the teacher types "!" at the end of the text, in a second run changes the title to "Hi", and in a third run types "!" and deletes it again
- **THEN** in the first two runs the note reads "Unsaved changes" («Есть несохранённые изменения») with no icon, and "Discard" is enabled
- **AND** in the third run the note reads "Saved" again and "Discard" is disabled, since the title and the text equal the saved ones (an empty Title field equals a saved title that is null)
- **AND** in every run the head's heading reads "Greetings" and the item's row shows "Hello": the head and the row show the saved state, not the typed one

#### Scenario: web-content-items/R8-S3 Save sends one PATCH and shows its busy state
- **GIVEN** a theory item with the version 3, its title "Greetings" changed to "Hi" and its text "Hello" changed to "Hello!", and the `PATCH` held; in a second run the Title field emptied; in a third run the UI language `ru`, a course whose target language is `ru`, the title changed to «Немного теории» and the text to «Падежи: **ёж** и $x^2$»
- **WHEN** the teacher presses "Save", and presses it again while the request is held
- **THEN** when the `Editor`'s check finds nothing (R7-S15), exactly one `PATCH /api/teacher/courses/{courseId}/lessons/{lessonId}/parts/{partId}/items/{itemId}` is sent, with the body `{"version": 3, "title": "Hi", "payload": {"text": "Hello!"}}`, in the second run `"title": null`, and in the third run exactly `{"version": 3, "title": "Немного теории", "payload": {"text": "Падежи: **ёж** и $x^2$"}}`, every letter as typed (ё kept, nothing escaped or transliterated)
- **AND** while it is held "Save" reads "Saving…" («Сохранение…») with `aria-busy="true"`, is natively disabled and keeps its width, the note keeps its text "Unsaved changes" («Есть несохранённые изменения») with no second "Saving…", "Discard" is natively disabled, and no status is announced
- **AND** the Title field and the textarea stay editable while it is held

#### Scenario: web-content-items/R8-S4 Save with no unsaved changes still sends
- **GIVEN** a theory item with the version 3, no title, the text "Hello" and no unsaved changes
- **WHEN** the teacher presses "Save" and the `PATCH` answers 200 with the version 4
- **THEN** one `PATCH` with `{"version": 3, "title": null, "payload": {"text": "Hello"}}` was sent, the note reads "Saved", and the next Save sends `"version": 4`

#### Scenario: web-content-items/R8-S5 A successful Save
- **GIVEN** the Save of R8-S3 pressed with focus on "Save" and answered 200 with the item whose title is "Hi", text "Hello!" and version 4; in a second run the title typed as "  Hi  " and answered as "Hi"; in a third run the teacher moves focus to the textarea while the request is held; in a fourth run the third run of R8-S3 (UI language `ru`, course language `ru`) answered 200 with the title «Немного теории», the text «Падежи: **ёж** и $x^2$» and the version 4
- **WHEN** the answer arrives
- **THEN** the note reads "Saved" with the `check` icon, "Discard" is disabled, and "Save" reads "Save" and is enabled, with focus on it in the first two runs and in the fourth, and in the textarea in the third
- **AND** the hidden status "Changes saved." («Изменения сохранены.») is announced through the page's status region, with no visible success banner
- **AND** the head's heading reads "Hi", the item's row shows "Hello!", the next Save sends `"version": 4`, and in the second run the Title field shows "Hi" as answered
- **AND** in the fourth run the heading reads «Немного теории», the Title field and the textarea hold «Немного теории» and «Падежи: **ёж** и $x^2$» exactly, the row shows «Падежи: **ёж** и $x^2$» as written (no Markdown, R1-S3), and after the preview delay the box (`lang="ru"`) shows «Падежи: ёж и» with «ёж» in bold followed by the drawn formula

#### Scenario: web-content-items/R8-S6 Typing while a Save runs keeps the new text unsaved
- **GIVEN** a theory item with the version 3 whose text "Hello" was changed to "Hello!", the `PATCH` held, and the teacher typing "?" at the end of the text while it is held
- **WHEN** the `PATCH` answers 200 with the version 4 and the text "Hello!"
- **THEN** the textarea holds "Hello!?", the note reads "Unsaved changes", and the head and the row show the saved "Hello!"
- **AND** "Discard" was natively disabled while the `PATCH` was held, the typing included, and is enabled once the answer arrives
- **AND** the next Save sends `{"version": 4, "title": null, "payload": {"text": "Hello!?"}}`

#### Scenario: web-content-items/R8-S7 Save and the other item requests exclude each other
- **GIVEN** B of the items A, B and C of "Vocabulary" selected at 80rem and wider with unsaved changes; in a first run the `PATCH` of B held; in a second run a move of B held
- **WHEN** in the first run the teacher presses "Up", "Down" and "Delete" in the editor head and "Add item" of any part, and in the second run presses "Save"
- **THEN** in the first run no request besides the held `PATCH` is sent and no dialog or picker opens; in the second run no `PATCH` is sent and the draft stays
- **AND** the head's buttons are not disabled by the guard, so focus is not lost, as R3-S26 says

#### Scenario: web-content-items/R8-S8 Moves and list reloads keep the draft
- **GIVEN** B of the items A, B and C of "Vocabulary" with the version 3, the title "Greetings" and the unsaved text "Hello!"; in a second run the list request after a move failed, so the alert of R3-S12 with "Try again" is shown; in a third run B then saved in another tab with the title "Welcome" and the text "Hello there", so it holds the version 4; in a fourth run B with no unsaved changes, focus in the textarea, and B saved in another tab as in the third run
- **WHEN** the teacher presses "Down" and the move and the list request after it answer, B keeping its version; in the second run presses "Try again" and the list answers
- **THEN** in the first three runs the textarea still holds "Hello!", the note reads "Unsaved changes", no "Discard changes?" dialog opened, and after the move the head reads "Item 3 of 3 in “Vocabulary”"
- **AND** in the first two runs the next Save sends `"version": 3` and succeeds
- **AND** in the third run the head's heading reads "Welcome" and B's row shows "Hello there", the saved state (R8-S2), while the editor keeps "Hello!"; the next Save still sends `"version": 3`, the version the typed text was based on, so the other tab's change is not replaced unseen: it answers 409 and the conflict of R8-S15 follows
- **AND** in the fourth run the editor follows the listed item: the Title field holds "Welcome", the textarea "Hello there", the note reads "Saved", focus stays in the textarea, and the next Save sends `"version": 4`

#### Scenario: web-content-items/R8-S9 Delete with unsaved changes opens only its own dialog
- **GIVEN** B of the items A, B and C with unsaved changes
- **WHEN** the teacher presses "Delete", activates "Keep item", presses "Delete" again and confirms "Delete item"
- **THEN** each press of "Delete" opens the delete dialog of R3-S14 and no "Discard changes?" dialog, and "Keep item" closes it with the draft kept
- **AND** the confirmed delete removes the item as R3-S17 says, the unsaved changes going with it with no further question

#### Scenario: web-content-items/R8-S10 Discard asks before it drops the changes
- **GIVEN** a theory item saved with the title "Greetings" and the text "Hello", its title changed to "Hi" and its text to "Hello!", UI language `en`, in a second run `ru`, and in a third run at 360 CSS px
- **WHEN** the teacher presses "Discard"
- **THEN** a modal dialog "Discard changes?" («Сбросить изменения?») opens with the text "The unsaved changes to this item will be lost." («Несохранённые изменения этого элемента будут потеряны.») and the buttons "Keep editing" («Продолжить редактирование») first and the danger "Discard changes" («Сбросить изменения») second, stacked on phones
- **AND** focus is on "Keep editing" and no request is sent

#### Scenario: web-content-items/R8-S11 "Keep editing" and Escape keep the changes
- **GIVEN** the dialog of R8-S10 opened by "Discard"
- **WHEN** the teacher activates "Keep editing", and in a second run presses Escape
- **THEN** the dialog closes, the Title field holds "Hi" and the textarea "Hello!", the note reads "Unsaved changes", and focus is on "Discard"
- **AND** in a third run the window crosses 64rem while the dialog is open (1100 to 1000 CSS px), so the control that opened it has left the page: "Keep editing" and Escape put focus on the Title field, else on the editor's heading, never on `<body>`; the same fallback holds for every opener of the dialog (R8-S17, R8-S22 to R8-S26, R8-S37)

#### Scenario: web-content-items/R8-S12 "Discard changes" returns to the saved version
- **GIVEN** the dialog of R8-S10 opened by "Discard"
- **WHEN** the teacher activates "Discard changes"
- **THEN** the dialog closes, the Title field holds "Greetings" and the textarea "Hello", the preview shows "Hello", the note reads "Saved", "Discard" is disabled, and focus is on the Title field
- **AND** no request is sent and the next Save sends the same version as before

#### Scenario: web-content-items/R8-S13 Errors at the title are shown at the Title field per code
- **GIVEN** the `PATCH` answered 400 `VALIDATION_FAILED` with `errors` `[{"field": "title", "code": "TOO_LONG"}]` after a title of 201 characters; in a second run `INVALID_FORMAT` after the title "!!!"; in a third run `INVALID_TYPE`; in a fourth and a fifth run the first two again with the UI language `ru`
- **WHEN** the teacher presses "Save"
- **THEN** the Title field is marked invalid as web-client R30 says, the message reading "The title is too long: at most 200 characters." in the first run, "Use at least one letter or digit in the title." in the second, "This value is not valid. Check it." in the third, «Название слишком длинное: не больше 200 символов.» in the fourth (the space between the number and the word is U+00A0) and «Добавьте в название хотя бы одну букву или цифру.» in the fifth
- **AND** focus is on the Title field, the typed title and text stay, no banner is shown, and the textarea is not marked invalid
- **AND** the client sent the 201-character title as typed: it checks no title length itself

#### Scenario: web-content-items/R8-S14 A failure that names no shown field is a banner in the footer
- **GIVEN** a theory item with unsaved changes and the `PATCH` answered 500; in a second run a network error; in a third run 400 `VALIDATION_FAILED` with `errors` `[{"field": "payload", "code": "INVALID_FORMAT"}]`; in a fourth run `[{"field": "version", "code": "REQUIRED"}]`; in a fifth run 400 `MALFORMED_REQUEST` with no `errors`
- **WHEN** the teacher presses "Save"
- **THEN** a danger banner with `role="alert"` is shown at the top of the footer region, above the note and the buttons (below 64rem in the page flow directly above the sticky footer and scrolled into view, R8-S32), reading "Something went wrong. Please try again." in the first two runs, "Some of the entered values are not valid." in the third and the fourth, and "The request could not be understood." in the fifth
- **AND** the typed title and text stay, no field is marked invalid, the note reads "Unsaved changes", and "Save" is enabled with its idle label and focus on it
- **AND** the next press of "Save" removes the banner as the request starts and sends the request again

#### Scenario: web-content-items/R8-S15 A version conflict keeps the typed text and says what happened
- **GIVEN** the item B of "Vocabulary" opened at the version 3, its title "Greetings" changed to "Hi" and its text "Hello" changed to "Hello!", and B then saved in another tab with the title "Welcome" and the text "Hello there", so it holds the version 4
- **WHEN** the teacher presses "Save", the `PATCH` answers 409 `VERSION_CONFLICT`, and the list request of "Vocabulary" sent after it answers
- **THEN** one `GET .../parts/{partId}/items` is sent after the 409, and a danger banner with `role="alert"`, placed as R8-S14 says, reads "This item was changed after you opened it, for example in another tab or on another device. Save again to replace that change with your text, or load the saved version." («Этот элемент изменили после того, как вы его открыли, например в другой вкладке или на другом устройстве. Сохраните ещё раз, чтобы заменить те изменения вашим текстом, или загрузите сохранённую версию.»), followed by the secondary buttons "Save again" («Сохранить ещё раз») and "Load saved version" («Загрузить сохранённую версию»)
- **AND** the Title field still holds "Hi" and the textarea "Hello!", the note reads "Unsaved changes", and focus is on "Save"
- **AND** once the list has answered, the head's heading reads "Welcome" and B's row shows "Hello there", the saved state, while the editor keeps the typed title and text
- **AND** while the list request runs, "Save", "Save again" and "Load saved version" send nothing (the item request guard of R3-S26)

#### Scenario: web-content-items/R8-S16 "Save again" replaces the other change
- **GIVEN** the conflict of R8-S15 after the list answered with B at the version 4
- **WHEN** the teacher presses "Save again", and in a second run the footer's "Save"
- **THEN** in both runs the `Editor`'s check runs first (R7-S15; when it finds errors no `PATCH` is sent) and, when it finds nothing, one `PATCH` is sent with `{"version": 4, "title": "Hi", "payload": {"text": "Hello!"}}`, and on its 200 with the version 5 the banner is gone, the note reads "Saved", the head reads "Hi", the row shows "Hello!", "Changes saved." is announced and focus is on "Save"
- **AND** the change made in the other tab is replaced: a later list request holds B with the title "Hi", the text "Hello!" and the version 5
- **AND** when that `PATCH` answers 409 again (a third change meanwhile), the banner of R8-S15 is shown again and the list is requested again
- **AND** while that `PATCH` runs the banner is gone (it clears as a Save starts, R8-S14), the footer's "Save" reads "Saving…" with `aria-busy="true"`, and after any answer focus is on "Save" (after a 404 on "Close item", R8-S19), never on `<body>`, although the pressed "Save again" has left the page

#### Scenario: web-content-items/R8-S17 "Load saved version" asks first and then shows the stored version
- **GIVEN** the conflict of R8-S15 after the list answered with B at the version 4
- **WHEN** the teacher presses "Load saved version", activates "Keep editing", presses "Load saved version" again and activates "Discard changes"
- **THEN** the first press opens the "Discard changes?" dialog of R8-S10 and sends nothing, and "Keep editing" closes it with the banner and the typed title and text kept and focus on "Load saved version"
- **AND** "Discard changes" shows the stored title "Welcome" and text "Hello there" in the editor and the preview, the banner is gone, the note reads "Saved", focus is on the Title field, and the next Save sends `"version": 4`

#### Scenario: web-content-items/R8-S18 The list request after a conflict fails or no longer holds the item
- **GIVEN** the conflict of R8-S15 with the list request after the 409 answered 500; in a second run the list answering without B, B having been deleted in another tab
- **WHEN** the answer arrives, and in the first run the teacher then presses "Try again" and the list answers with B at the version 4
- **THEN** in the first run the banner keeps its text, adds "The saved version could not be loaded." («Не удалось загрузить сохранённую версию.») and shows the secondary button "Try again" («Повторить попытку») in place of "Save again" and "Load saved version", and the typed title and text stay
- **AND** after "Try again" answers, the banner is that of R8-S15 with "Save again" and "Load saved version", and focus, which was on "Try again", is on "Save again"
- **AND** in the second run the editor shows the state of R8-S19: the item no longer exists

#### Scenario: web-content-items/R8-S19 Saving an item that was deleted in another tab
- **GIVEN** the item B of "Vocabulary" with unsaved changes at 80rem and wider, B deleted in another tab, so the `PATCH` answers 404 `NOT_FOUND`
- **WHEN** the teacher presses "Save"
- **THEN** a danger banner with `role="alert"`, placed as R8-S14 says, reads "This item no longer exists, so the changes cannot be saved. Copy the text if you need it." («Этого элемента больше нет, поэтому изменения нельзя сохранить. Скопируйте текст, если он вам нужен.»), followed by the secondary button "Close item" («Закрыть элемент»), and "Save" and "Discard" are no longer shown
- **AND** the Title field and the textarea keep the typed title and text, which can be selected and copied, the row of B stays until the item is closed, and focus is on "Close item"
- **AND** the Title field and the textarea stay editable (the `Editor` contract has no read-only state), the note reads "Unsaved changes", and choosing another item, a guarded link or the phone back control from this state asks "Discard changes?" as R8-S22 to R8-S26 say, while "Close item" does not (R8-S20)
- **AND** while this state is shown, Enter in the Title field sends nothing: no `PATCH` is sent, the banner stays and focus stays in the Title field

#### Scenario: web-content-items/R8-S20 "Close item" leaves through the gone path
- **GIVEN** the banner of R8-S19 at 80rem and wider; in a second run at 360 CSS px in the editor view; in a third run with "Vocabulary" itself deleted in another tab
- **WHEN** the teacher presses "Close item"
- **THEN** no "Discard changes?" dialog opens, and the item leaves as web-content-items/R3-S13 says: the alert "This item no longer exists. The list has been updated." above the rows, the row removed, the selection and `?item` cleared, the list requested again, and focus on the next row, else the previous row, else that part's "Add item"
- **AND** in the second run the outline is shown as R3-S23 says, and in the third run the part leaves the outline as R3-S28 says
- **AND** when the state of R8-S19 was entered by one of the page's own gone paths with unsaved changes (the clauses of web-content-items/R1-S39, R3-S13, R3-S23 and R3-S28), where the alert, the row or part removal and the list request have already happened, "Close item" shows no second alert, removes nothing and sends no request: it only clears the selection and `?item` and places focus as that scenario says

#### Scenario: web-content-items/R8-S21 The session ends during a Save
- **GIVEN** a logged-in teacher with unsaved changes in an item
- **WHEN** the `PATCH`, and in a second run the list request after a 409, is answered with 401
- **THEN** in both runs the session-ended flow of web-auth R6 runs and the login page is shown

#### Scenario: web-content-items/R8-S22 Choosing another item with unsaved changes asks first
- **GIVEN** at 80rem and wider the rows A, B and C of "Vocabulary" and B open with unsaved changes; in a second run B open with none
- **WHEN** the teacher presses the row of C, activates "Keep editing", presses the row of C again and activates "Discard changes"; in a further run presses the row of B itself
- **THEN** the first press opens the "Discard changes?" dialog of R8-S10 with `?item` still naming B, and "Keep editing" closes it with B open, its draft kept and focus on the row of C
- **AND** after "Discard changes" C is selected as R1-S15 says, with `?item` naming C and focus on the row of C, and choosing B again shows its saved title and text
- **AND** in the second run the press selects C at once with no dialog, and a press on the row of the open item B opens no dialog and keeps the draft

#### Scenario: web-content-items/R8-S23 "Add item" with unsaved changes asks before the picker opens
- **GIVEN** at 80rem and wider B of "Vocabulary" open with unsaved changes and no picker open; in a second run the create answering 500; in a third run the "Add item" of the part "Dialogues" pressed
- **WHEN** the teacher presses "Add item", activates "Keep editing", presses the same "Add item" again, activates "Discard changes" and then picks "Theory"
- **THEN** the first press opens the "Discard changes?" dialog of R8-S10 and no picker: "Add item" keeps `aria-expanded="false"` and nothing is sent, so no dialog ever sits over an open picker; "Keep editing" closes the dialog with B's draft kept and focus on that "Add item"
- **AND** "Discard changes" drops B's unsaved changes (B shows its saved title and text, the note reads "Saved") and the picker opens as R2-S2 says with focus on its entry, and its close rules are those of R2-S8 to R2-S11; picking "Theory" sends the `POST` of R2-S13, and on its 201 the new item is appended, selected and its Title field focused as R2-S14 says
- **AND** in the second run the banner of R2-S16 is shown in the panel with focus on "Theory", and B stays selected with its saved title and text
- **AND** a press of "Add item" while B has no unsaved changes opens the picker at once, as R2 says

#### Scenario: web-content-items/R8-S24 A tree link to another lesson asks first
- **GIVEN** B open with unsaved changes at 80rem and wider with the tree shown, and in a second run at 1024 CSS px with the tree in its drawer
- **WHEN** the teacher activates the tree link of another lesson, and in a third run the link of a part of another lesson; then "Keep editing"; then the same link again and "Discard changes"
- **THEN** each activation opens the "Discard changes?" dialog and the address does not change, and "Keep editing" closes it with B's draft kept and focus on the pressed link
- **AND** after "Discard changes" the other lesson opens as web-content-structure says today (its address and its focus), and the unsaved changes are gone
- **AND** the tree link of a part of the same lesson only brings that part's head into view, as today: no dialog, and B stays open with its draft
- **AND** a Cmd-click, Ctrl-click or middle click on the link of another lesson opens it in a new browser tab as today: no dialog opens, the link's default action is not prevented, and B stays open with its draft

#### Scenario: web-content-items/R8-S25 Rail links and the profile menu's "Profile" ask first
- **GIVEN** B open with unsaved changes at 80rem and wider, and in a second run at 360 CSS px with the tab bar
- **WHEN** the teacher activates a rail link to another page (the courses link), and in a third run the item "Profile" of the profile menu; then "Keep editing"; then the same link again and "Discard changes"
- **THEN** each activation opens the "Discard changes?" dialog and the address does not change, and "Keep editing" closes it with the draft kept and focus on the pressed rail link, or on the profile menu button when the menu item was chosen (the menu has closed)
- **AND** after "Discard changes" the link's page opens with focus where that page puts it today
- **AND** a language choice in the profile menu changes the UI language with no dialog and keeps the draft
- **AND** a Cmd-click, Ctrl-click or middle click on a rail link or on "Profile" opens the page in a new browser tab as today: no dialog opens, the link's default action is not prevented, and the draft stays
- **AND** when the window crosses 64rem while the dialog is open, so the rail and the tab bar swap and the pressed link has left the page, "Keep editing" and Escape put focus on the Title field, else the editor's heading (R8-S11)
- **AND** "Log out" in the profile menu asks as R8-S37 says

#### Scenario: web-content-items/R8-S26 The phone back control asks first
- **GIVEN** at 360 CSS px the editor view of B, opened by a tap from the outline, with unsaved changes
- **WHEN** the teacher presses the title bar's back button, activates "Keep editing", presses the back button again and activates "Discard changes"
- **THEN** the first press opens the "Discard changes?" dialog and the editor view stays, and "Keep editing" closes it with the draft kept and focus on the back button
- **AND** after "Discard changes" the outline is shown as R1-S25 says, with focus on the row of B

#### Scenario: web-content-items/R8-S27 Closing or reloading the tab with unsaved changes
- **GIVEN** B open with unsaved changes after the teacher typed in it; in a second run B with none; in a third run B after a successful Save
- **WHEN** the browser tab is closed or reloaded
- **THEN** in the first run the page cancels the `beforeunload` event, so the browser shows its own leave prompt and the page shows no dialog of its own
- **AND** in the second and third runs nothing is asked and the tab closes or reloads at once

#### Scenario: web-content-items/R8-S28 Browser Back and Forward are not asked
- **GIVEN** at 80rem and wider B open with unsaved changes, chosen by a row press after the teacher came from the course page (the entry was replaced); in a second run at 360 CSS px the editor view of B opened by a tap, with unsaved changes
- **WHEN** the teacher uses the browser's Back (on phones the same as the system back), and in the second run then the browser's Forward
- **THEN** no "Discard changes?" dialog opens and the unsaved title and text are lost without a question: in the first run the browser leaves the lesson page for the course page; in the second run the outline is shown as R1-S25 says, and Forward reopens B with its saved title and text and the note "Saved"
- **AND** no item is ever shown with the unsaved title or text of another item (follow-up issue #666 adds a question for these ways)

#### Scenario: web-content-items/R8-S29 The "How students see it" box
- **GIVEN** a selected theory item whose text holds a heading, a list and `$x^2$`, at 80rem and wider
- **WHEN** the editor is shown
- **THEN** the heading "How students see it" («Как это увидят ученики», an `h3`) is followed by a box with the sunken surface that shows the text through the Theory `View` (the shared content renderer of R4 and R5) in the reading size, with its headings from level 4 and the formula drawn
- **AND** the box is not a live region, holds no field, and sends no request

#### Scenario: web-content-items/R8-S30 The preview follows the typing after a short pause
- **GIVEN** the item of R8-S29 with the text "Hello" and focus in the textarea
- **WHEN** the teacher types " **bold**" with one key every 50 ms and then stops; in a second run types ` $\frac{1$`; in a third run empties the textarea
- **THEN** the box still shows "Hello" while the keys come, and about 300 ms after the last key it shows "Hello bold" with "bold" in bold, while focus stays in the textarea
- **AND** in the second run, after the pause, the unfinished formula is shown as web-content-items/R5-S9 shows a formula that cannot be drawn, and the page, the textarea and the footer keep working
- **AND** in the third run the box shows the muted line "The text appears here as students will see it." («Здесь появится текст так, как его увидят ученики.»)

#### Scenario: web-content-items/R8-S31 Long input stays inside the editor and the preview
- **GIVEN** a theory text of 20000 characters holding a 300-letter word with no break and a code line of 400 characters, and a title of 200 letters with no space, at 360 CSS px and at 1280 CSS px
- **WHEN** the text and the title are pasted and the preview has updated
- **THEN** at both widths the page has no horizontal scroll: the Title field scrolls its own line, the textarea wraps the long word and scrolls its own content, and the preview box wraps the word and scrolls the code line inside itself as web-content-items/R6 says
- **AND** the footer stays in view (R8-S32) and "Save" can be reached and pressed

#### Scenario: web-content-items/R8-S32 The footer stays in view
- **GIVEN** a selected theory item whose textarea is taller than the visible part of the editor, at 1280x800, and in a second run at 360x800 with the tab bar
- **WHEN** the teacher scrolls the editor (the page on phones) through the form, and moves focus into the Title field and the textarea
- **THEN** at 1280 the footer stays at the bottom of the pane's visible area with a divider on its top edge, as wide as the form column, while the form passes under it, takes its place in the flow at the form's end, and never covers the "How students see it" box
- **AND** from 64rem the divider above the form of attempts and hint (web-content-items/R25) has the same ends as the footer's, while the footer's surface still reaches past each end by the focus ring
- **AND** at 360 the footer stays directly above the tab bar, with its note on its own line above "Save" and "Discard", which share the width, and its divider runs across the whole footer
- **AND** a focused field is never entirely hidden behind the footer or the tab bar
- **AND** in a third run at 360x640 with the UI language `ru` the Save answers 409 (R8-S15), and in a fourth run 404 (R8-S19): the banner is not inside the sticky footer but in the page flow directly above it, after the type's editor, and it is scrolled into view when it appears; the sticky footer keeps its two lines (the note and the buttons), so it never grows with the banner, and the textarea can be scrolled to, focused and copied from
- **AND** from 64rem every footer banner sits at the top of the footer region, above the note and the buttons (R8-S14)

#### Scenario: web-content-items/R8-S33 On phones the type's name stands above the preview
- **GIVEN** at 360 CSS px the editor view of a theory item, UI language `en`, and in a second run `ru`
- **WHEN** the editor view is shown
- **THEN** below the head it shows, in one column, the Title field, the textarea, the footer, the hint form of web-content-items/R25 (heading, field, "Save hint"), the muted small line "Theory" («Теория», the entry's full name), then the heading "How students see it" («Как это увидят ученики») and the box
- **AND** from 64rem there is no type-name line
- **AND** in the second run every text of the editor, the footer, the dialog and the banners is Russian and the page has no horizontal scroll

#### Scenario: web-content-items/R8-S34 The new strings exist in both languages and the limit message stays
- **GIVEN** `en.json` and `ru.json`, read by a bundle test
- **WHEN** the keys of the editor, the footer, the dialog, the banners and the field messages of design.md "Copy" are read
- **THEN** each exists in both bundles with a non-empty text, the busy label "Saving…" («Сохранение…») ends with the single character "…" and differs between the languages, and every Russian number and unit is joined by U+00A0
- **AND** `errors.ITEM_LIMIT_REACHED` keeps its text "You have reached the item limit for this part." («Достигнут предел числа элементов в этой части.») and its banner in the picker (R2-S17); no other message for it is added

#### Scenario: web-content-items/R8-S35 Leaving while a Save runs asks, and a late answer only updates the row
- **GIVEN** at 80rem and wider the items A, B and C of "Vocabulary", B open with the version 3 and its text "Hello" changed to "Hello!", "Save" pressed and the `PATCH` held; in a second run at 360 CSS px the editor view of B, opened by a tap, with the same Save held
- **WHEN** the teacher presses the row of C (in the second run the title bar's back button) and activates "Discard changes", and the `PATCH` then answers 200 with the version 4 and the text "Hello!"; in further runs it answers 409 `VERSION_CONFLICT`, 500, 400 `VALIDATION_FAILED` at `payload.text`, or 404 `NOT_FOUND`
- **THEN** the press opens the "Discard changes?" dialog of R8-S10, since the changes count as unsaved until the Save answers 200, and "Discard changes" leaves as R8-S22 (C selected, focus on the row of C) or R8-S26 (the outline, focus on the row of B) says
- **AND** on the 200 only B's row changes: it shows "Hello!", and choosing B again shows the title and text of the answer with the note "Saved" and a next Save sending `"version": 4`; nothing is announced, no banner is shown and focus stays where the leave put it
- **AND** in the further runs with 409, 500 and 400 the answer is dropped: no banner, no field error, no list request and no focus change, and the open item or the outline is unchanged; a 401 still runs the session-ended flow of web-auth R6 (R8-S21)
- **AND** in the further run with 404, B not having been opened again, B's row leaves "Vocabulary" and the count reads "2 items", with no banner, no alert above the rows, nothing announced (in select mode the count aside, R8-S38) and no list request; the selection, `?item` and the open item are unchanged, and focus stays where it is unless it is on B's row (R8-S38), as it is in the second run
- **AND** the same holds for the list request after a 409 when the teacher leaves while it runs: its answer only updates the rows
- **AND** "Keep editing" in place of "Discard changes" keeps B open, and the answer then acts on B as R8-S5 and R8-S14 to R8-S19 say
- **AND** in a further run the `PATCH` answers (200, 409, 500 or 404, one per run) while the "Discard changes?" dialog opened by the press is still open: the answer acts on B as R8-S5 and R8-S14 to R8-S19 say (its row, its version, its note, its banner) but moves no focus while the dialog is open, and neither does the answer of the list request that follows a 409 (R8-S15, R8-S18), so focus stays in the dialog; the dialog stays open, and "Keep editing" and "Discard changes" then act as R8-S11 and R8-S22 (R8-S26 in the second run) say

#### Scenario: web-content-items/R8-S36 Deleting the part that holds the open item takes its unsaved changes with it
- **GIVEN** at 80rem and wider B of "Vocabulary" open with unsaved changes
- **WHEN** the teacher deletes "Vocabulary" through its delete dialog (web-content-structure/R12) and the delete answers 204
- **THEN** no "Discard changes?" dialog opens, before or after the part's own dialog, whose text "The part and everything in it are deleted. This cannot be undone." already covers the item
- **AND** the selection is cleared as web-content-items/R1-S34 says, and the unsaved changes go with the part with no further question

#### Scenario: web-content-items/R8-S37 Log out with unsaved changes asks first
- **GIVEN** B open with unsaved changes at 80rem and wider, and in a second run at 360 CSS px with the tab bar; in a third run the logout request failing with 500 (web-auth/R4-S3)
- **WHEN** the teacher chooses "Log out" in the profile menu, activates "Keep editing", chooses "Log out" again and activates "Discard changes"
- **THEN** the first choice opens the "Discard changes?" dialog of R8-S10 and sends no logout request, and "Keep editing" closes it with the draft kept and focus on the profile menu button (the menu has closed)
- **AND** after "Discard changes" the logout of web-auth/R4 runs: one logout request is sent and the login page is shown as web-auth/R4-S1 says
- **AND** in the third run the page stays with the translated error of web-auth/R4-S3 and focus on the profile menu button, and the editor still holds the typed title and text with the note "Unsaved changes": the draft is dropped only when the page actually leaves, so the next guarded way out asks again

#### Scenario: web-content-items/R8-S38 A late 404 that removes the focused row moves focus to a neighbouring row
- **GIVEN** at 360 CSS px the items A, B and C of "Vocabulary", the Save of B held, B deleted in another tab, and the outline shown after the back button and "Discard changes", with focus on the row of B
- **WHEN** the `PATCH` answers 404 `NOT_FOUND`
- **THEN** the row of B leaves, the count reads "2 items", and focus is on the row of C, the next row, never on `<body>`, with no banner, no announcement and no list request
- **AND** when B is the last row, focus is on the row of A, the previous one; when B is the only item, the part shows the empty text of R1-S7 with "0 items" and focus is on its "Add item"
- **AND** in a further run at 80rem and wider the teacher chose C, discarding B's changes, and then moved focus back to the row of B: the 404 removes the row and moves focus to the row of C likewise, with C still selected
- **AND** in further runs at 80rem and wider the items are A, B, C and D, gap-fill except the theory item C, and the teacher pressed "Select" while the Save was held, discarding B's changes, ticked B and left focus on its checkbox: the 404 removes the row and moves focus to the checkbox of D, the next enabled one of the part, past the disabled one of C; when no later checkbox of the part is enabled, to that of A, the previous enabled one; when the part has no other enabled checkbox, to "Cancel selection"; never to `<body>`
- **AND** in these runs the count goes from "Selected: 1" to "Selected: 0", which the live region may say; nothing else is announced

#### Scenario: web-content-items/R8-S39 A late 404 changes nothing when the same item is open again
- **GIVEN** at 80rem and wider the Save of B held and B deleted in another tab, the teacher having chosen C, discarding B's changes, and then B again, so B is open with its saved title and text
- **WHEN** the `PATCH` of the left Save answers 404 `NOT_FOUND`
- **THEN** nothing changes: the row of B stays, B stays selected with `?item` naming it, no banner is shown, nothing is announced and focus does not move
- **AND** the next Save of B answers 404 and shows the state of R8-S19

#### Scenario: web-content-items/R8-S40 Text typed after the 200 and before the screen updates is kept
- **GIVEN** a theory item with the version 3 whose text "Hello" was changed to "Hello!", the `PATCH` held, and nothing typed while it is held
- **WHEN** the `PATCH` answers 200 with the version 4 and the text "Hello!", and before the screen has updated for that answer the teacher types "?" at the end of the text, and in a second run "Hi" in the empty Title field
- **THEN** the textarea holds "Hello!?" (in the second run "Hello!", with the Title field holding "Hi"), the note reads "Unsaved changes", the head reads "Theory" and the row shows the saved "Hello!"
- **AND** the next press of "Save" sends one `PATCH` with `{"version": 4, "title": null, "payload": {"text": "Hello!?"}}` (in the second run `{"version": 4, "title": "Hi", "payload": {"text": "Hello!"}}`), so it meets no 409 `VERSION_CONFLICT` for the teacher's own Save

#### Scenario: web-content-items/R8-S41 From 64rem a field focused by keyboard is not covered by the footer
- **GIVEN** at 1280x800 an item of a registered type with an empty multi-line field in the form column that fits in the area of the pane above the sticky footer, a footer of one row with no banner, the pane scrolled so that the field is partly under the footer
- **WHEN** the teacher moves focus into the field by keyboard
- **THEN** the pane scrolls to the nearest edge, so that the whole field is visible, not covered by the footer; a field of the item form ends at or above the footer's top edge
- **AND** with the same footer, every field of the form column that fits in that area is likewise wholly visible, not covered by the footer
- **AND** a pointer press on the field itself makes no such scroll, and neither does focus on a field in "How students see it", such as a gap input of a gap-fill item

### Requirement: R14 Skip links from the item rows to the editor head

From 64rem, while an item or a draft is selected and the editor pane shows its head (also when the item is gone), the lesson page SHALL offer two skip links "Go to the item editor", each visible only while focused: one before the part list, one right after the selected row. Activating a link moves focus to the editor head's title and changes nothing else. With no selection (as in select mode, web-homework R1), while the editor loads, when the item is not found and below 64rem there is none.

#### Scenario: web-content-items/R14-S1 The first link is the first stop of the part list and shows only while focused
- **GIVEN** the lesson page at 80rem and wider with the parts "Vocabulary" (three items, the second selected) and "Dialogues" (one item), the course language `en`
- **WHEN** the teacher tabs forward from the lesson title into the outline, and in a second run reads the page without focusing the link
- **THEN** the outline head's "Rename" comes first, then its "Preview", then its "Select", then its "Import from a file" (web-import R1), then its "Start live lesson" (web-live-lesson R1), and the first stop of the part list is a link named "Go to the item editor" that comes before the first part's head and its revealed actions, and it is the only skip link before the part list
- **AND** while the link is not focused it takes no space and shows nothing (the outline's layout and the position of every other element are the same with and without the link), and while it is focused it is shown with a focus ring over the top of the first part's head (its bounding box lies within the part list's top edge and the first head's box, and no other element's box changes), and no other element moves
- **AND** this scenario and R14-S3 carry the with-selection case of the tab-order clause of R1-S27

#### Scenario: web-content-items/R14-S2 Enter on the first link focuses the editor head's title and changes nothing else
- **GIVEN** the lesson page at 80rem and wider with an item selected (`?item=<id>`), unsaved text in the editor's field, and the focus on the first skip link
- **WHEN** the teacher presses Enter, and in a second run clicks the focused link
- **THEN** in the Enter run focus is on the editor head's title heading, which shows the focus ring, and in the click run focus is on the same heading (no ring is claimed, since programmatic focus after a click does not match `:focus-visible`), and in both runs the link is hidden again
- **AND** the address and the history length are unchanged (no `#` is added), the selected item and the unsaved text are unchanged, no "Discard changes?" dialog opens and no request is sent

#### Scenario: web-content-items/R14-S3 A second link follows the selected row and Tab from the row reaches it in one press
- **GIVEN** the lesson page at 80rem and wider with no item selected, and a part "Vocabulary" with three items
- **WHEN** the teacher activates the second row (R1-S15) and presses Tab, and in a second run presses Enter on the link
- **THEN** after the press on the row the focus is still on the row, and the first Tab moves focus to a link named "Go to the item editor" inside that row's list item, after the row's button, shown while it is focused over the start of what follows the row (its top is at or below the row button's bottom, it lies within the list item's inline extent, and its top is above the bottom edge of what follows the row, the next row or "Add item"), with no other element moving
- **AND** Enter on that link focuses the editor head's title, which shows the focus ring, with the selection, the address and the unsaved text unchanged and no dialog, and a Tab from the title goes to "Up"
- **AND** the other rows have no such link, so the list item of an unselected row holds only its button

#### Scenario: web-content-items/R14-S4 In a part with 50 items the editor controls are a few presses away
- **GIVEN** the lesson page at 80rem and wider with a part of 50 items, the item of row 30 selected through `?item=<id>` in one run and by pressing its row in a second run, and the part's rows 31 to 50 below it
- **WHEN** in the first run the teacher tabs from the top of the page, and in the second run presses Tab from the focused row 30
- **THEN** in the first run the first skip link is reached before any row, and after Enter on it "Up", "Down" and "Delete" are reached with one, two and three presses of Tab
- **AND** in the second run the second link is reached with one press of Tab (not 20), and after Enter on it "Up", "Down" and "Delete" are reached with one, two and three presses of Tab

#### Scenario: web-content-items/R14-S5 Choosing another row moves the second link
- **GIVEN** the lesson page at 80rem and wider with the second row of "Vocabulary" selected, so that a second link follows it, and the part "Dialogues" with two items
- **WHEN** the teacher selects the first row of "Dialogues", and in a second run the item is deleted elsewhere, the gone state shows and the teacher presses "Close item"
- **THEN** after the selection the second link follows the first row of "Dialogues" and the list item of the second row of "Vocabulary" holds only its button, and there is exactly one second link on the page and one first link
- **AND** after the item is closed no skip link is on the page

#### Scenario: web-content-items/R14-S6 No skip link without an editor head to go to
- **GIVEN** the lesson page at 80rem and wider in each of these runs: no item selected (the prompt is shown), an item selected while its request is still loading, `?item=` with an id no part holds once every part has answered, and a selected item shown at 1023 px wide and at 360 px wide
- **WHEN** the page is shown and the teacher tabs through the outline
- **THEN** in every run the page holds no link named "Go to the item editor" and the tab order is the one of R1-S27 without it
- **AND** in the run where the window is widened from 1000 px to 1100 px with the item selected both links appear, and when narrowed again both disappear

#### Scenario: web-content-items/R14-S7 The links stay while the selected item is gone
- **GIVEN** the lesson page at 80rem and wider with an item selected that another tab then deleted, so that the editor shows its "no longer exists" state and its head
- **WHEN** the teacher presses Tab from the top of the outline, and presses Enter on the first link
- **THEN** the first link is the first stop of the part list and focus goes to the head's title, and the head's own buttons and the banner are unchanged
- **AND** when the selected row is still listed the second link follows it, and when the row is no longer listed there is no second link

#### Scenario: web-content-items/R14-S8 The links read and fit in Russian
- **GIVEN** the UI language `ru`, the lesson page at 80rem and wider with an item selected, and a part whose name is a 40-letter word
- **WHEN** the teacher tabs to each of the two links
- **THEN** each link reads «Перейти к редактору элемента», wraps when the outline column is narrower than the text and is never clipped or truncated, and the page has no horizontal scroll
- **AND** Enter on either focuses the editor head's title

#### Scenario: web-content-items/R14-S9 The links serve a draft
- **GIVEN** the lesson page at 80rem and wider with the parts "Vocabulary" (three items) and "Dialogues" (one item) and a draft open in "Vocabulary" (R15-S1), in a second run at 360 CSS px
- **WHEN** the teacher tabs forward from the outline head's "Rename", then "Preview", then "Select", then "Import from a file" (web-import R1), then "Start live lesson" (web-live-lesson R1)
- **THEN** the first link "Go to the item editor" is the first stop of the part list, and a second link follows the draft's row, which is the last row of "Vocabulary", inside that row's list item after its button, shown only while focused
- **AND** Enter on either link focuses the editor head's heading "Stub draft" (the type's full name), with the draft, its typed values, the address (`?item=new`) and the history unchanged, no "Discard changes?" dialog and no request
- **AND** in the second run the page holds no link, as R14-S6 says

### Requirement: R15 A pick of a type with no starting payload opens a local draft

A pick in the type picker of a type whose `initialPayload(lang)` returns `null` SHALL send no request and open a local draft: one row, last in its part and selected, with `?item=new` in the address, and in the editor pane the type's `Editor` over `draftPayload(lang)`, the Title field and a footer. At most one draft exists. The Title field starts focused unless the entry sets `draftFocus`. A part of 50 items shows the picker's limit banner at once and opens no draft.

#### Scenario: web-content-items/R15-S1 A pick opens the draft, sends no request and focuses the Title field
- **GIVEN** a test registry (a component test) with the entries "Stub ready" (`initialPayload` returns a payload) and "Stub draft" (short name "Stub", full name "Stub draft", `initialPayload` returns `null`, `draftPayload` returns `{"value": ""}`, an `Editor` with one text input "Value"), the part "Vocabulary" with two theory items, the picker open at 80rem and wider, and the course language `en`
- **WHEN** the teacher activates the entry "Stub draft"
- **THEN** no request of any kind is sent and the entry shows no busy state, the panel closes, and a third row is placed last in "Vocabulary" as web-content-items/R1-S40 says, selected, with `?item=new` set by replacing the history entry (the history length does not grow)
- **AND** the editor pane shows the draft as R15-S2 says, the `Editor` having received `draftPayload("en")` as its payload (the content language, R1-S22), and focus is on the Title field, since "Stub draft" has no `draftFocus` (R15-S9 for an entry that has one)
- **AND** the part's count still reads "2 items", and no status is announced

#### Scenario: web-content-items/R15-S2 The pane of a draft shows its head, its fields and its footer
- **GIVEN** the draft of R15-S1 open and untouched at 80rem and wider, UI language `en`
- **WHEN** the editor pane is shown
- **THEN** the head shows the muted type icon, the heading (`h2`, `tabindex="-1"`) "Stub draft", the type's full name, which stays as it is while the teacher types a title, and the muted line "New item in “Vocabulary”", and it shows no "Up", "Down" or "Delete"
- **AND** below the head, in this order, the pane shows the empty field "Title (optional)", the type's `Editor`, and a footer with the primary "Save", the secondary "Discard", enabled, and the muted note "Not saved yet" with no icon, so it shows neither "Saved" nor "Unsaved changes", whatever is typed
- **AND** the heading "How students see it" (`h3`) is followed by the muted line "Appears here after you save the item." and no box, since an empty box could pass for an input (R1-S4); the head, the form and this area are laid out as R3-S27 and R3-S31 say for the editor's width
- **AND** the pane is named "Item" and the tab order after the head is the Title field, the `Editor`'s controls, "Save" and "Discard"

#### Scenario: web-content-items/R15-S3 On phones a draft opens the editor view
- **GIVEN** the picker open at 360 CSS px with the test registry of R15-S1
- **WHEN** the teacher activates "Stub draft"
- **THEN** no request is sent, `?item=new` is set by adding a history entry that carries the page's marker in its state (as R1-S24 says for a row), and the editor view of the draft replaces the outline with the title bar's back button named "Back: " followed by the lesson title
- **AND** focus is on the Title field in the editor view (for an entry without `draftFocus`, R15-S9), the pane shows the draft as R15-S2 says with the type's name on the muted line above the "How students see it" heading as R8-S33 says, and no draft row is shown, since the outline is not shown
- **AND** the page has no horizontal scroll

#### Scenario: web-content-items/R15-S4 A pick in a part of 50 items shows the limit banner and opens no draft
- **GIVEN** the part "Vocabulary" with 50 loaded items, the picker open at 80rem and wider, and an item of another part open and untouched
- **WHEN** the teacher activates "Stub draft"
- **THEN** no request is sent, the panel stays open and shows the danger banner with `role="alert"` and the text "You have reached the item limit for this part." (the `errors.ITEM_LIMIT_REACHED` of R2-S17), the entries stay enabled, and focus is on the pressed entry
- **AND** no draft row is added, `?item` and the open item are unchanged, and in a second run a pick of "Stub ready" in the same part still sends its `POST` (R2-S17: the backend answers 409)
- **AND** the count of 50 is the page's loaded count: when another tab has filled a part that shows 49 items, the pick opens the draft and the first Save answers 409 (R16-S6)

#### Scenario: web-content-items/R15-S5 A second draft replaces the first and at most one draft exists
- **GIVEN** a draft of "Stub draft" open in "Vocabulary" at 80rem and wider and untouched, and a second part "Dialogues"; in a second run the draft with its Title field typed in
- **WHEN** the teacher presses "Add item" of "Dialogues" and picks "Stub draft", and in a further run picks "Stub ready"
- **THEN** in the first run the picker opens at once with no dialog, and the pick drops the untouched draft silently and opens a new one, last in "Dialogues", so the page holds one draft row, with `?item=new` unchanged, an empty Title field and focus on it (the entry "Stub draft" has no `draftFocus`)
- **AND** in the further run the pick of "Stub ready" drops the untouched draft silently and creates that item as R2-S14 says
- **AND** in the second run the press of "Add item" asks "Discard changes?" first as R17-S4 says, and the picker does not open before the answer

#### Scenario: web-content-items/R15-S6 An open draft keeps its part's head actions shown
- **GIVEN** three parts with items, the heads hidden, no item selected, at 80rem and wider
- **WHEN** the teacher opens a draft in the second part
- **THEN** the head of the second part shows both lines as for a selected item and the part of the last action (web-content-structure/R9-S24), and the other heads stay hidden
- **AND** the draft's part is the part that holds the draft row
- **AND** the lesson tree marks no part: a draft is no resolved item (`?item=new` resolves to no item), so web-content-structure/R19 and its "no part is marked while no item is resolved" apply as written, and R19 is not modified

#### Scenario: web-content-items/R15-S7 A draft in Russian fits a phone and a wide pane
- **GIVEN** the UI language `ru` and the course language `ru`, a part named with a 40-letter word, and the draft of R15-S1, at 360 CSS px and in a second run at 80rem and wider
- **WHEN** the draft is open
- **THEN** the draft row, where one is shown, reads the short name and «Ещё не сохранено», the head line reads «Новый элемент в части «» followed by the part name and «»», the footer note «Ещё не сохранено», the muted line «Появится здесь после сохранения элемента.» and the heading «Как это увидят ученики», each wrapping and never clipped or truncated
- **AND** the page has no horizontal scroll at 360 CSS px, and the row's accessible name is the short name, a comma and «Ещё не сохранено»

#### Scenario: web-content-items/R15-S8 The draft strings exist in both languages
- **GIVEN** `en.json` and `ru.json`, read by a bundle test
- **WHEN** the keys `items.draft.notSaved`, `items.draft.preview` and `items.editor.positionDraft` are read
- **THEN** each exists in both bundles with a non-empty text, the English texts being "Not saved yet", "Appears here after you save the item." and "New item in “{{part}}”", and the Russian texts «Ещё не сохранено», «Появится здесь после сохранения элемента.» and «Новый элемент в части «{{part}}»», with ё written as ё
- **AND** `items.created`, `items.editor.saved` and `errors.ITEM_LIMIT_REACHED` keep their texts, and no other message for the draft is added

#### Scenario: web-content-items/R15-S9 A draft of an entry with `draftFocus` focuses the first control of its Editor
- **GIVEN** the test registry of R15-S1 with one more entry "Stub focus" (`initialPayload` returns `null`, `draftPayload` returns `{"value": ""}`, `draftFocus` `'editor'`, an `Editor` with a wrapper element with `tabindex="-1"` first, then the text input "Value" and a button "Other" after it), and in a further run an entry "Stub bare" with `draftFocus` `'editor'` whose `Editor` holds no tabbable control (only an element with `tabindex="-1"`); the picker open at 80rem and wider, and in a second run at 360 CSS px
- **WHEN** the teacher activates "Stub focus", and in further runs "Stub bare" and "Stub draft"
- **THEN** in both widths no request is sent, the draft opens as R15-S1 and R15-S3 say (row, `?item=new`, head, footer, "Not saved yet"), and focus is on the input "Value", the first tabbable control inside the `Editor`'s region (natively focusable, `tabindex` not `-1`, not disabled, visible), and not on the `tabindex="-1"` wrapper before it, with the Title field still shown above it and not focused
- **AND** the tab order after the head is still the Title field, the `Editor`'s controls, "Save" and "Discard" (R15-S2): only the starting focus differs
- **AND** for "Stub bare" focus is on the Title field, and for "Stub draft" (no `draftFocus`) it is on the Title field as R15-S1 says
- **AND** a second draft opened over an untouched one (R15-S5) takes its focus from its own entry: "Stub focus" over "Stub draft" focuses "Value", "Stub draft" over "Stub focus" focuses the Title field

### Requirement: R16 The first Save of a draft creates the item

The first Save of a draft SHALL send one `POST` with the type, the payload and the title (the title only when it is not null) under the one in-flight guard. On 201 the item is appended last, the draft is cleared, `?item` is replaced by the new id and focus goes to the editor heading. A 400 is placed at the fields as for a `PATCH`; a 409 `ITEM_LIMIT_REACHED`, a 5xx and a network failure show a footer banner and keep the draft; a 404 where the part has left takes it to the gone state.

#### Scenario: web-content-items/R16-S1 Save sends one POST and shows its busy state
- **GIVEN** the draft of R15-S1 open in "Vocabulary" at 80rem and wider, the Title field typed as "Intro" and the `Editor`'s input "Value" typed as "x", the `POST` held, and in a second run the Title field left empty
- **WHEN** the teacher presses "Save", and presses it again while the request is held
- **THEN** when the `Editor`'s check finds nothing (R7-S15), exactly one `POST /api/teacher/courses/{courseId}/lessons/{lessonId}/parts/{partId}/items` is sent, with the body `{"type": "stub-draft", "payload": {"value": "x"}, "title": "Intro"}`, and in the second run the body `{"type": "stub-draft", "payload": {"value": "x"}}` with no `title` key (a Theory create keeps its body of R2-S13)
- **AND** while it is held "Save" reads "Saving…" with `aria-busy="true"`, is natively disabled and keeps its width, "Discard" is natively disabled, the note keeps "Not saved yet", the fields stay editable, and the draft row and `?item=new` are unchanged
- **AND** an untouched draft is saved the same way: the press sends its `draftPayload` as it is

#### Scenario: web-content-items/R16-S2 A 201 appends the item, selects it and focuses the heading
- **GIVEN** the Save of R16-S1 answered 201 with the item (the title "Intro", the version 1) in "Vocabulary" with two items, at 80rem and wider, UI language `en`
- **WHEN** the answer arrives
- **THEN** the draft row has become the saved row of the item, so "Vocabulary" shows three rows, the third selected with the entry's short name and its outline text, and no row reads "Not saved yet"; the count reads "3 items"
- **AND** `?item` is replaced by the new id (the history length does not grow), the pane shows the head "Item 3 of 3 in “Vocabulary”" with "Up", "Down" and "Delete", the heading "Intro", the footer note "Saved" with the `check` icon, "Discard" disabled, and the "How students see it" box with the `View` in place of the muted line, and focus is on the editor heading (R14's target), not on `<body>`, when it was on "Save" or the body at the answer (a field keeps it, R16-S12)
- **AND** the hidden status "Item added." («Элемент добавлен.») is announced, with no visible success banner, and the next Save is a `PATCH` with `"version": 1`

#### Scenario: web-content-items/R16-S3 On phones the 201 keeps the history entry of the draft
- **GIVEN** the draft of R15-S3 opened at 360 CSS px by a pick that pushed an entry with the marker, and the Save answering 201
- **WHEN** the answer arrives, and then the teacher presses the title bar's back button
- **THEN** `?item=new` was replaced by the new id with the marker kept, the editor view shows the saved item, and focus is on its heading
- **AND** the back button goes back one history entry to the outline (the history length does not grow), where the new row is shown and focus is on it, as R1-S25 says

#### Scenario: web-content-items/R16-S4 The 201 selects the new item once and drops no id
- **GIVEN** the Save of R16-S1 held at 80rem and wider, and in a second run the teacher having pressed the item row of another part before the answer
- **WHEN** the 201 arrives
- **THEN** the page makes exactly one history replace, from `?item=new` to the new id, and no other replace: the unknown-id rule of R1-S17 does not remove `?item` in between, so the new item is selected and the editor pane shows it, not the prompt
- **AND** in the second run the press of the other row had asked "Discard changes?" first (R16-S11), so the case is that answer: with "Keep editing" the 201 acts as above

#### Scenario: web-content-items/R16-S5 A 400 is placed at the fields as for a PATCH
- **GIVEN** the draft of R15-S1 with the Title field typed, the `POST` answered 400 `VALIDATION_FAILED` with `errors` `[{"field": "payload.value", "code": "REQUIRED"}, {"field": "title", "code": "TOO_LONG"}]`, and in a second run the same with the UI language `ru`
- **WHEN** the teacher presses "Save"
- **THEN** the Title field shows the message of R8-S13 for `TOO_LONG`, the `Editor` receives `errors` `{"payload.value": ["REQUIRED"]}` and shows its own message, as R7-S6 says, and focus is on the first marked control in document order, the Title field
- **AND** no footer banner is shown, the typed title and the payload stay, the row and the note still read "Not saved yet", "Save" is enabled with its idle label, and the draft stays open
- **AND** the next press of "Save" starts with `errors` `{}` again; a payload error that the `Editor` shows only in part follows R7-S14, and one it shows at no control follows R7-S13, both with the banner of R8-S14

#### Scenario: web-content-items/R16-S6 A 409 limit answer shows the limit message in the footer
- **GIVEN** the part "Vocabulary" shown with 49 items while another tab has filled it to 50, the draft of R15-S1 with a filled payload, and the `POST` answered 409 `ITEM_LIMIT_REACHED`; in a second run the UI language `ru`
- **WHEN** the teacher presses "Save"
- **THEN** a danger banner with `role="alert"`, placed as R8-S14 says, reads "You have reached the item limit for this part." («Достигнут предел числа элементов в этой части.»), the typed title and payload stay, the row and the note read "Not saved yet", "Save" is enabled with focus on it, and no row is added
- **AND** the banner is the `errors.ITEM_LIMIT_REACHED` text, not the generic one, and a 400 for the same request would have been answered first (the backend checks the input before the limit)

#### Scenario: web-content-items/R16-S7 A server error or a network failure keeps the draft
- **GIVEN** the draft with a filled payload and the `POST` answered 500, and in a second run a network error
- **WHEN** the teacher presses "Save"
- **THEN** in both runs a danger banner with `role="alert"` reads "Something went wrong. Please try again." above the note and the buttons (below 64rem in the page flow above the sticky footer, R8-S32), the typed title and payload stay, no row is added, and "Save" is enabled with its idle label and focus on it
- **AND** the next press of "Save" removes the banner as the request starts and sends the request again

#### Scenario: web-content-items/R16-S8 A 404 takes the draft to the gone state
- **GIVEN** the parts "Vocabulary", "Words" and "Dialogues" at 80rem and wider, a draft open in "Words" with its title and payload typed, "Words" deleted in another tab so the `POST` answers 404 `NOT_FOUND`; in a second run the whole lesson deleted in another tab, so the parts request after the 404 answers 404 too
- **WHEN** the teacher presses "Save"
- **THEN** the parts list is requested again and no longer holds "Words", so "Words" leaves the outline with its draft row, the message "This part no longer exists. The list has been updated." is shown above the list as an alert, and the editor pane shows the state of R8-S19 with the typed title and payload kept, `?item=new` kept, the banner of R8-S19 and the button "Close item" with focus on it
- **AND** "Close item" drops the draft, the selection and `?item`, shows no second alert and sends no request, and moves focus to the head of the part after "Words" (else the previous part's head, else "Add part"), as R1-S39 and R3-S28 say, never to `<body>`
- **AND** in the second run the page shows the lesson not-found state of web-content-structure/R9-S6 with focus on its `h1`, and in neither run is a "Save" left that can never succeed
- **AND** the banner of R8-S19 is reused as it is, "This item no longer exists, so the changes cannot be saved. Copy the text if you need it.", though a draft never existed as an item: no new string is added, and the bundle test of R15-S8 counts none

#### Scenario: web-content-items/R16-S9 The session ends during the first Save
- **GIVEN** a logged-in teacher with an edited draft
- **WHEN** the `POST` is answered with 401
- **THEN** the session-ended flow of web-auth R6 runs and the login page is shown

#### Scenario: web-content-items/R16-S10 The first Save and the other requests exclude each other
- **GIVEN** the draft open at 80rem and wider and the `POST` held; in a second run a move or a create of another item held and the draft open
- **WHEN** in the first run the teacher presses "Add item" of any part, a row of another part, "Up" or "Delete" of a part head, and in the second run presses "Save"
- **THEN** in the first run no request besides the held `POST` is sent and no dialog or picker opens, and in the second run no `POST` is sent and the draft stays; the buttons are not disabled by the guard, so focus is not lost
- **AND** the guard is the one of R2-S26 and R3-S26: it covers every item request of any part and excludes part actions

#### Scenario: web-content-items/R16-S11 Leaving while the first Save runs asks, and a late answer only appends the row
- **GIVEN** the draft open at 80rem and wider with "Save" pressed and the `POST` held; in a second run at 360 CSS px with the same Save held
- **WHEN** the teacher presses the row of another item (in the second run the title bar's back button) and activates "Discard changes", and the `POST` then answers 201
- **THEN** the press opens the "Discard changes?" dialog of R8-S10, since the draft counts as unsaved until its Save answers 201, and "Discard changes" leaves as R17-S3 (the other item selected) or R17-S7 (the outline) says
- **AND** the draft does not return and the pane is not reopened: the 201 only appends the item last in its part and the part's count grows, "Item added." is announced, `?item` and focus stay where the leave put them, and no row is selected by the answer
- **AND** the draft's row shown before the answer leaves with the draft, and the appended row is the saved one
- **AND** a 400, 409, 404 or 500 after the leave is dropped: no banner, no field error, no list request and no focus change; a 401 still runs the session-ended flow
- **AND** "Keep editing" in place of "Discard changes" keeps the draft open, and the answer then acts as R16-S2 and R16-S5 to R16-S8 say; while the dialog is open the answer moves no focus

#### Scenario: web-content-items/R16-S12 Text typed while the first Save runs is kept as unsaved changes
- **GIVEN** the draft of R16-S1 at 80rem and wider with the `POST` held and the teacher typing "!" at the end of the Editor's input "Value" (typed "x") while it is held, with focus in that input; in a second run the teacher typing in the Title field; in a third run focus left on "Save" and nothing typed
- **WHEN** the `POST` answers 201 with the item (the title "Intro", the version 1, the payload `{"value": "x"}`)
- **THEN** the row and the head show the saved item, the input holds "x!" (in the second run the Title field holds the typed title), the note reads "Unsaved changes", and the next Save is a `PATCH` with `"version": 1` and the typed values, as R8-S6 says for a saved item
- **AND** focus stays in the field the teacher was typing in, as R8-S5 says, and moves to the editor heading only when it was on "Save" or the body (the third run)
- **AND** `?item` is replaced by the new id once, as R16-S4 says

#### Scenario: web-content-items/R16-S13 A 404 where the part still exists shows the generic banner
- **GIVEN** the draft of R15-S1 open in "Words" with a filled payload, the `POST` answered 404 `NOT_FOUND`, and the parts list requested again still holding "Words"
- **WHEN** the teacher presses "Save"
- **THEN** a danger banner with `role="alert"` reads "Something went wrong. Please try again." above the note and the buttons, the typed title and payload stay, the draft and `?item=new` stay, no row is added, and "Save" is enabled with its idle label and focus on it, as R16-S7 says
- **AND** no gone state is shown and "Close item" does not appear, and the next press of "Save" removes the banner and sends the request again

#### Scenario: web-content-items/R16-S14 Text typed after the 201 and before the screen updates is kept
- **GIVEN** the draft of R16-S1 at 80rem and wider with the `POST` held, and the teacher typing "!" at the end of the Editor's input "Value" (typed "x") while it is held
- **WHEN** the `POST` answers 201 with the item (the title "Intro", the version 1, the payload `{"value": "x"}`), and before the screen has updated for that answer the teacher types "?" at the end of "Value", and in a second run "s" at the end of the Title field
- **THEN** the input holds "x!?" (in the second run "x!", with the Title field holding "Intros"), the note reads "Unsaved changes", and the row and the head show the saved item
- **AND** the next press of "Save" sends one `PATCH` with `{"version": 1, "title": "Intro", "payload": {"value": "x!?"}}` (in the second run `{"version": 1, "title": "Intros", "payload": {"value": "x!"}}`)

### Requirement: R17 Discarding a draft and leaving it

Discard on a draft SHALL drop it at once when it is untouched and after "Discard changes?" when it is edited, and return the pane to its prompt. An edited draft asks the same question before the teacher chooses another row, presses "Add item", follows a guarded link, logs out or uses the phone back button, and the browser asks before the tab closes. A draft lives only in the page: a reload or a lost selection drops it, and browser Back and Forward are not asked.

#### Scenario: web-content-items/R17-S1 Discard drops an untouched draft at once
- **GIVEN** the draft of R15-S1 open and untouched at 80rem and wider, and in a second run at 360 CSS px in the editor view
- **WHEN** the teacher presses "Discard"
- **THEN** no dialog opens and no request is sent, the draft and its row are gone, `?item` is removed by replacing the history entry (in the second run by going back to the outline, R17-S7), and the pane shows the prompt of R1-S18
- **AND** focus is on the "Add item" of the draft's part, a named target since the pressed control left the page, as R3-S19 does for the last item (in the second run the outline is shown with focus on that "Add item")
- **AND** the head of the draft's part stays shown as the part of the last action, as after a delete (web-content-structure/R9-S25), and the tree marks no part
- **AND** "Discard" was enabled all along: an untouched draft has no unsaved changes, and its note read "Not saved yet"

#### Scenario: web-content-items/R17-S2 Discard of an edited draft asks first
- **GIVEN** the draft with its Title field typed as "Intro" (in a second run only the `Editor`'s input typed, in a third run the title typed and then emptied again), UI language `en`, and in a fourth run `ru`
- **WHEN** the teacher presses "Discard", activates "Keep editing", presses "Discard" again and activates "Discard changes"
- **THEN** the first press opens the "Discard changes?" dialog of R8-S10 with no request sent, and "Keep editing" (and Escape) close it with the typed title and payload kept, the note reading "Not saved yet", and focus on "Discard", as R8-S11 says
- **AND** "Discard changes" removes the draft and its row as R17-S1 says, with focus on the part's "Add item"
- **AND** in the third run the draft counts as untouched, since its title and payload equal the starting ones (an empty Title field equals no title): "Discard" drops it at once

#### Scenario: web-content-items/R17-S3 Choosing another row asks first when the draft is edited
- **GIVEN** at 80rem and wider the rows A and B of "Vocabulary" and an edited draft open in it; in a second run an untouched draft
- **WHEN** the teacher presses the row of B, activates "Keep editing", presses the row of B again and activates "Discard changes"; in a further run presses the draft's own row
- **THEN** the first press opens the "Discard changes?" dialog with `?item` still `new`, and "Keep editing" closes it with the draft kept and focus on the row of B
- **AND** after "Discard changes" B is selected as R1-S15 says with focus on its row, and the draft and its row are gone
- **AND** in the second run the press selects B at once with no dialog and the untouched draft is dropped, and a press on the draft's own row opens no dialog and keeps the draft

#### Scenario: web-content-items/R17-S4 "Add item" asks first when the draft is edited, as for a saved item
- **GIVEN** at 80rem and wider an edited draft open in "Vocabulary" and no picker open; in a second run an untouched draft
- **WHEN** the teacher presses "Add item", activates "Keep editing", presses it again, activates "Discard changes" and then picks "Stub draft"
- **THEN** the first press opens the "Discard changes?" dialog and no picker, `aria-expanded` stays `false` and nothing is sent, so no dialog sits over an open picker (R8-S23): the question is asked at "Add item", not at the pick, and "Keep editing" closes it with the draft kept and focus on that "Add item"
- **AND** "Discard changes" drops the draft and its row, removes `?item` by replacing the entry and opens the picker as R2-S2 says, and the pick opens a new draft as R15-S1 says
- **AND** in the second run the picker opens at once with the untouched draft still open, Escape closes the picker with the draft kept, and the pick of a type drops the draft silently (R15-S5)

#### Scenario: web-content-items/R17-S5 Links, the profile menu and "Log out" ask first when the draft is edited
- **GIVEN** an edited draft open at 80rem and wider with the tree shown, and in a further run at 360 CSS px with the tab bar; in another run an untouched draft
- **WHEN** the teacher activates the tree link of another lesson, a rail link, "Profile" in the profile menu or "Log out", then "Keep editing", then the same again and "Discard changes"
- **THEN** each activation opens the "Discard changes?" dialog of R8-S10 with the address unchanged and no logout request, "Keep editing" closes it with the draft kept and focus where R8-S24, R8-S25 and R8-S37 put it, and "Discard changes" lets the link, the page or the logout go on as those scenarios say
- **AND** a Cmd-click, Ctrl-click or middle click on a link, a language choice in the profile menu and a tree link of a part of the same lesson open no dialog and keep the draft
- **AND** with an untouched draft none of these asks

#### Scenario: web-content-items/R17-S6 Closing or reloading the tab asks when the draft is edited, and a reload loses the draft
- **GIVEN** an edited draft open at 80rem and wider after the teacher typed in it; in a second run an untouched draft; in a third run a draft whose Save answered 201
- **WHEN** the browser tab is closed or reloaded, and in the first run the teacher confirms the reload
- **THEN** in the first run the page cancels the `beforeunload` event, so the browser shows its own leave prompt and the page shows no dialog of its own, and in the second and third runs nothing is asked
- **AND** after the confirmed reload the address is `?item=new` with no draft, so the id is unknown and is dropped as R1-S41 says: the outline is shown with no row selected, no message and no question, and the typed values are lost

#### Scenario: web-content-items/R17-S7 The phone back button asks when the draft is edited and drops the draft
- **GIVEN** at 360 CSS px the editor view of a draft opened by a pick (R15-S3), edited; in a second run untouched
- **WHEN** the teacher presses the title bar's back button, activates "Keep editing", presses it again and activates "Discard changes"
- **THEN** the first press opens the "Discard changes?" dialog and the editor view stays, "Keep editing" closes it with the draft kept and focus on the back button, and "Discard changes" shows the outline, as R8-S26 says
- **AND** the outline shows no draft row (a draft is open only while `?item=new` and the page holds it), `?item` is gone, and focus is on the "Add item" of the draft's part, there being no row of an opened item
- **AND** in the second run the back button goes back one entry at once with no dialog, and the outline is shown as above

#### Scenario: web-content-items/R17-S8 Browser Back and Forward are not asked
- **GIVEN** at 80rem and wider an edited draft opened by a pick (the entry was replaced), after the teacher came from the course page; in a second run at 360 CSS px the editor view of an edited draft
- **WHEN** the teacher uses the browser's Back (on phones the same as the system back), and in the second run then the browser's Forward
- **THEN** no "Discard changes?" dialog opens and the typed values are lost without a question: in the first run the browser leaves the lesson page for the course page; in the second run the outline is shown as R1-S25 says and the draft is gone
- **AND** Forward gives `?item=new` with no draft, which is an unknown id and is dropped as R1-S41 says, so the outline is shown, and no item is ever shown with the typed values of a draft (follow-up issue #666 adds a question for these ways, as R8-S28 says)

#### Scenario: web-content-items/R17-S9 Deleting the draft's part takes the draft with it
- **GIVEN** at 80rem and wider an edited draft open in "Vocabulary"
- **WHEN** the teacher deletes "Vocabulary" through its delete dialog (web-content-structure/R12) and the delete answers 204
- **THEN** no "Discard changes?" dialog opens, as R8-S36 says for an open item, the draft and its row leave with the part, `?item` is removed by replacing the history entry, and the pane shows the prompt of R1-S18, as R1-S34 says

#### Scenario: web-content-items/R17-S10 A draft whose part is found gone shows the gone state
- **GIVEN** at 80rem and wider an edited draft open in "Words" of "Vocabulary", "Words" and "Dialogues", and in a second run the items reload of "Words" answered 404
- **WHEN** a rename or a move of "Words" is answered 404 `NOT_FOUND` in the first run, and the reload answers 404 in the second
- **THEN** "Words" leaves the outline with its draft row and the part-gone alert of that path (R1-S39, R3-S28, web-content-structure/R11-S11) is shown, and the editor pane shows the state of R8-S19 with the typed title and payload kept, `?item=new` kept and focus on "Close item", as R16-S8 and R1-S39 say for a selected item
- **AND** "Close item" drops the draft and `?item`, shows no second alert and sends no request, and moves focus to the head of the part after "Words" (else the previous part's head, else "Add part")
- **AND** only the teacher's own delete of the part through its dialog (R17-S9, 204) drops an edited draft with no question, since that dialog already warns (R8-S36); a part found gone by another path keeps the typed text in the gone state

### Requirement: R9 Gap markup, the gap-fill type and its editor

The client SHALL register the item type `gap-fill`, whose `Editor` is one text area of gap markup. The module `parseGapMarkup(text, form)` and `toMarkup(segments, form)` turns markup into segments and back for the forms gap fill, dropdown and word box. The Editor emits the parsed segments on each change, never on mount, and checks no limit itself.

#### Scenario: web-content-items/R9-S1 The parser module reads and writes the three forms
- **GIVEN** the module `parseGapMarkup(text, form)` and `toMarkup(segments, form)` exported from one file, with the forms `gap-fill`, `dropdown` and `word-box`, and a table of inputs (a Vitest table test, one case per row below)
- **WHEN** each input is parsed with its form, and each result without an error is written back with `toMarkup` of the same form
- **THEN** in the gap-fill form `I have a [kitty/cat].` gives the segments text "I have a ", gap with answers "kitty" and "cat", text "."; `[kitty / cat]` gives the same two answers (the edges of each answer are trimmed); `[a\/b/c]` gives the answers "a/b" and "c"; `\[x\]` outside a gap gives the one text "[x]"; `\\` gives one backslash; `C:\temp` stays `C:\temp` (a backslash before a character that is not `\ [ ] / *` is a literal backslash); `[котёнок/кот]` gives two answers and `[ёж/еж]` two distinct answers (ё and е are never merged); a newline in the text is kept as typed; a newline inside a gap stays part of its alternative (`[a\nb]` gives one gap with the one answer "a\nb", the edges of each answer trimmed, and no error: the backend decides what it accepts); `\/` and `\*` outside a gap give a literal `/` and `*` (`a\/b` gives the text "a/b", `a\*` gives "a*"); a gap that is first, last or alone gives no empty text segment (`[a] x` gives the gap and the text " x", `x [a]` the text "x " and the gap, `[a]` the one gap)
- **AND** the parser never emits an empty text segment: `[a][b]` gives two gaps and nothing between them, `[a] [b]` gives a text of one space between them, and the empty string gives no segment; `[]` gives one gap with the answers `[""]`, `[a//b]` gives `["a","","b"]` and `[a/a]` gives `["a","a"]` (the client does not reject them, R10-S8); `toMarkup` of each result writes `\\` for a backslash, `\[` and `\]` for brackets in the text, and also `\/` and `\*` inside an answer, and `parse(toMarkup(x))` equals `x`
- **AND** in the dropdown form `The cat [is*/was/are] here` gives a gap `{"type": "gap", "options": ["is", "was", "are"], "correct": 0}`, `\*` is a literal star, `[a/b]` gives the error `NO_CORRECT` and `[a/b*/c*]` the error `TWO_CORRECT`, each with the gap number 1; in the word-box form `[answer]` gives a gap `{"type": "gap", "answer": "answer"}`, `[a/b*]` gives the answer "a/b*" (a slash and a star are plain characters there) and its `toMarkup` escapes only `\`, `[` and `]`
- **AND** a syntax error is `{code, gap, index}` with `index` the character offset and the segments the best effort: `a [b` gives `UNCLOSED`, gap 1, index 2, and the text "a [b" (the `[` and the rest stay text); `[a] [b` gives `UNCLOSED` with gap 2; `a ] b` gives `STRAY`, gap `null`, index 2; `[a [b]` gives `NESTED`, gap 1, index 3 (the second `[` stays text of the answer); the gap number is the 1-based order among the gaps in the output

#### Scenario: web-content-items/R9-S2 Parsing what `toMarkup` wrote gives the same segments, in English, Russian and with emoji
- **GIVEN** a seeded generator (a Vitest loop with a fixed seed, no new library) of payloads `{segments}` made of text segments and gaps with 1 to 5 answers, whose characters come from English and Cyrillic letters (with ё and е), digits, spaces inside the text, newlines, emoji and the characters `[ ] / \ *`, with no empty text, no two adjacent texts and no answer that is empty or has an edge space or edge newline (a newline between two non-space characters of an answer is allowed), and with gaps first, last and alone
- **WHEN** each payload goes through `toMarkup(segments, "gap-fill")` and then `parseGapMarkup(markup, "gap-fill")`
- **THEN** the parsed segments equal the generated ones for every payload of the run, and a failing seed is shown in the test's message
- **AND** `toMarkup` of a payload that is not `{segments: array}` returns the empty string and does not throw, and `toMarkup` of `{segments: array}` holding a `null` or a segment of an unknown type does not throw either; `parseGapMarkup` never throws for any text

#### Scenario: web-content-items/R9-S3 The gap-fill entry
- **GIVEN** the application's registry, the UI language `en` and in a second run `ru` (unit tests of the entry)
- **WHEN** the entry of the code `gap-fill` is read and its functions are called
- **THEN** its names are the keys `items.types.gapFill.short`, `items.types.gapFill.full` and `items.types.gapFill.description` ("Gaps", "Gap fill", "The student types the missing words."; «Пропуски», «Пропуски», «Ученик вписывает пропущенные слова.»), and its icon is `tType`
- **AND** `initialPayload("en")` and `initialPayload("ru")` return `null`, and `draftPayload("en")` and `draftPayload("ru")` return `{"segments": []}`
- **AND** `project` of `{"segments": [{"type": "text", "text": "I "}, {"type": "gap", "answers": ["go", "walk"]}]}` returns `{"segments": [{"type": "text", "text": "I "}, {"type": "gap"}]}`, whose JSON holds neither the string "go" or "walk" nor the key `answers` (the mirror of item-gap-fill/R1-S8 and R1-S9), and `project` of a payload that is not `{segments: array}`, or whose segments hold a `null` or a segment of an unknown type, does not throw
- **AND** the entry has no `answerBody` (the default `{answer: value}` fits) and has an `AnswerResult` (web-student-content R5)

#### Scenario: web-content-items/R9-S4 The editor is a labelled text area of markup with a hint
- **GIVEN** a selected gap-fill item whose payload is the segments text "I have a ", gap "kitty" and "cat", text ".", at 80rem and wider, in a second run at 360 CSS px, and in a third run a Russian course with the UI language `ru` and the payload text «У меня есть », gap «котёнок» and «кот», text «.»
- **WHEN** the editor is shown
- **THEN** below the Title field there is a native `textarea` labelled "Text with gaps" («Текст с пропусками»), 12 visible rows, vertically resizable, in the body font and size, with no `maxlength`, holding `I have a [kitty/cat].` (in the third run «У меня есть [котёнок/кот].») and carrying the content language as `lang`
- **AND** directly under it the muted `--text-small` hint reads "Write each gap in square brackets and separate its accepted answers with a slash, for example: I have a [kitty/cat]. To use [ ] / or \ as plain text, put a backslash before it." (Russian «Пропуск пишите в квадратных скобках, допустимые ответы разделяйте косой чертой, например: У меня есть [котёнок/кот]. Чтобы использовать [ ] / или \ как обычный текст, поставьте перед ним обратную косую черту.»), the textarea is described by it (`aria-describedby`), and the hint wraps without clipping or a horizontal scroll at 360 CSS px
- **AND** the page adds no key handler to the textarea: Tab moves focus on to the next control, and the layout, the footer and the preview area are those of the Theory editor (R7-S10, R8-S1)

#### Scenario: web-content-items/R9-S5 Typing emits the parsed segments, mounting emits nothing
- **GIVEN** the editor of R9-S4 shown over a saved item with no unsaved changes (a component test)
- **WHEN** it mounts, then the teacher types " Go" at the end of the text and deletes it again
- **THEN** the mount calls no `onChange` and the note reads "Saved" with "Discard" disabled
- **AND** each typed character calls `onChange` once with `{"segments": ...}` equal to `parseGapMarkup` of the whole text, so after " Go" the note reads "Unsaved changes", and after the deletion the payload equals the saved one, the note reads "Saved" and "Discard" is disabled again (a comparison of payloads, as R8-S2 says)
- **AND** a change that alters only the space around a slash, as `[kitty/cat]` to `[kitty / cat]`, changes no payload and so keeps the note "Saved"

#### Scenario: web-content-items/R9-S6 The text area keeps what the teacher typed and is rewritten only when the payload no longer matches
- **GIVEN** the editor of R9-S4 with the typed text `I have a [kitty / cat].` (so the payload holds "kitty" and "cat"), and the caret in the middle of the text
- **WHEN** the teacher types a character, then a Save succeeds with the answer's payload equal to what was sent, then in a second run presses "Discard" and confirms "Discard changes", and in a third run the draft is reset by "Load saved version" (R8-S17)
- **THEN** while typing and after the Save the text and the caret stay as typed, spaces around the slash included
- **AND** after "Discard changes" or "Load saved version" the payload no longer equals what the typed text parses to, so the text area shows `toMarkup` of the saved payload, `I have a [kitty/cat].`

#### Scenario: web-content-items/R9-S7 A pick of "Gap fill" opens the draft and the first Save creates the item, against the real backend
- **GIVEN** the real backend, a teacher with a course whose target language is `en`, a lesson with a part holding no item, and the picker open, at 1280 CSS px (`desktop-chromium`) and in a second and a third run at 360 CSS px (`phone-chrome` and `phone-safari`)
- **WHEN** the teacher activates the entry "Gap fill", types `I have a [kitty/cat].` into the text area, and presses "Save" once
- **THEN** after the pick no request of any kind has been sent, the editor shows the empty text area, and the muted preview line "Appears here after you save the item." stands in place of the box (R15-S1, R15-S2)
- **AND** at 1280 CSS px the part holds one row "Gaps, Not saved yet" with `?item=new`; at 360 CSS px no draft row is shown, since the outline is not shown (R15-S3), and `?item=new` is in the address
- **AND** after "Save" exactly one `POST` is sent with the body `{"type": "gap-fill", "payload": {"segments": [{"type": "text", "text": "I have a "}, {"type": "gap", "answers": ["kitty", "cat"]}, {"type": "text", "text": "."}]}}` and no `title` key (R16-S1)
- **AND** the answer 201 gives the new id in the address, the note "Saved", the preview box with the text and one input "Gap 1", and focus on the editor heading (R16-S2)
- **AND** at 1280 CSS px the part holds exactly one row "Gaps, I have a ___." with the new id; at 360 CSS px the editor view stays (R16-S3), and after the title bar's back button the outline shows the part with exactly that one row "Gaps, I have a ___." with the new id

#### Scenario: web-content-items/R9-S8 Discarding an edited gap-fill draft sends nothing, against the real backend
- **GIVEN** the draft of R9-S7 open and edited with the text `I have a [kitty`, at 1280 CSS px and in two runs at 360 CSS px
- **WHEN** the teacher presses "Discard", and then "Discard changes"
- **THEN** "Discard changes?" is asked first (R17-S1), and after "Discard changes" focus is on the part's "Add item" and the part holds no item: at 1280 CSS px the draft row is gone, at 360 CSS px the outline is shown (R17-S7) with no draft row
- **AND** no `POST` and no other request of the item was sent during the run

#### Scenario: web-content-items/R9-S9 An answer stored with edge spaces opens untouched and is trimmed by the first edit
- **GIVEN** a saved gap-fill item whose payload is the segments text "I ", gap with the answers " go " and "GO" (a stored answer keeps its spaces, item-gap-fill/R1-S3), a component test over a stubbed save, and in a second run the segments `[null, {"type": "gap", "answers": ["a"]}, {"type": "other"}]`
- **WHEN** the editor is shown, then in the first run "Save" is pressed with no edit, and in another run the teacher types "x" and deletes it, and then presses "Discard" and "Discard changes"
- **THEN** the text area holds `toMarkup` of the payload, `I [ go /GO]`, the mount calls no `onChange`, the note reads "Saved" and "Discard" is disabled; "Save" with no edit sends the payload exactly as stored, `" go "` included
- **AND** after the typing and the deletion `onChange` was called with the parsed segments, whose answers "go" and "GO" differ from the stored ones, so the note reads "Unsaved changes" and stays so until Save or Discard (the comparison is of payloads, R8-S2); after "Discard changes" the payload is the stored one again and the text area shows `I [ go /GO]`
- **AND** in the second run the editor shows the text area for the payload without throwing (`toMarkup` skips a segment that is `null` or of an unknown type), and `project` and `outlineText` of it do not throw (R9-S3, R11-S6)

### Requirement: R10 Markup errors, syntax checked before Save and backend errors shown at the text area

A markup syntax error (an unclosed `[`, a stray `]`, a `[` inside a gap) SHALL stop the Save through the `Editor`'s check (R7-S15) before any request; every other error SHALL come from the backend 400. Each error is a message under the text area that names the gap by number and quotes its markup. The text area is marked invalid and takes focus by the first-invalid rule, with no `role="alert"`, and the messages are cleared when the next Save starts.

#### Scenario: web-content-items/R10-S1 A syntax error stops the Save and shows its message at the text area
- **GIVEN** a gap-fill item with unsaved changes whose text is `I have a [kitty/cat. Go now.`, UI language `en`, and in a second run the first Save of a draft with the text `A] b`, in a third run the text `[a [b]`, and in a fourth and a fifth run the first two with the UI language `ru` (a component test)
- **WHEN** the teacher presses "Save"
- **THEN** no request is sent (no `PATCH` for the item, no `POST` for the draft), and the text area is marked `aria-invalid="true"` and takes focus
- **AND** under the hint a list of one message per error is shown, each with the alert icon: in the first run "Gap 1 “[kitty/cat. Go now.” is not closed. Add ] after it." (Russian «Пропуск 1 «[kitty/cat. Go now.» не закрыт. Добавьте ] после него.» in the fourth run), in the second "A ] after “A” has no [ before it. Write \] to use it as text." (Russian «После «A» стоит ] без парной [. Напишите \], чтобы использовать её как текст.»), and in the third "Gap 1 “[a [b]” has a second [. Write \[ to use it as text." (Russian «В пропуске 1 «[a [b]» есть вторая [. Напишите \[, чтобы использовать её как текст.»)
- **AND** no banner is shown, the typed text stays, "Save" is enabled with its idle label, the note keeps its text ("Unsaved changes", for a draft "Not saved yet") and a draft stays open

#### Scenario: web-content-items/R10-S2 Several syntax errors are listed in text order
- **GIVEN** the text `[a] x] y [b` of an item with unsaved changes (a component test); the list is built from the text the Editor holds when "Save" is pressed
- **WHEN** the teacher presses "Save"
- **THEN** the list holds two messages in the order of the errors' offsets: "A ] after “[a] x” has no [ before it. Write \] to use it as text." and then "Gap 2 “[b” is not closed. Add ] after it." (the unclosed `[` is named by the number the gap would have, after the one gap `[a]` that was read)
- **AND** the list is one `ul` of rows, each row wraps and is never truncated, and the textarea is described by the hint and the list together
- **AND** the quoted snippet of an error is, for an unclosed or a nested `[`, the markup from the `[` that opens the gap to the end of its line, and for a stray `]` the text before it on its line, trimmed of edge spaces (when that is empty, the message of R10-S11 is shown instead and quotes nothing); it is shown inside the quotes of the UI language as a plain string and not marked up

#### Scenario: web-content-items/R10-S3 The first Save of an untouched draft shows the "add a gap" message, against the real backend
- **GIVEN** the real backend, the draft of R9-S7 open and untouched in a part with no item, the UI language `en`, at 1280 CSS px and in a run at 360 CSS px, and in a third run a Russian course and the UI language `ru`
- **WHEN** the teacher presses "Save"
- **THEN** one `POST` is sent with the body `{"type": "gap-fill", "payload": {"segments": []}}`, the answer is 400 `VALIDATION_FAILED` with `errors` `[{"field": "payload.segments", "code": "REQUIRED"}]`, and the text area shows "Add at least one gap, for example [kitty/cat]." (Russian «Добавьте хотя бы один пропуск, например [котёнок/кот].») with the danger border, the alert icon and no `role="alert"`
- **AND** focus is on the text area, no footer banner is shown, the note still reads "Not saved yet", "Save" is enabled with its idle label, and no row with an id has been added (at 1280 CSS px the part holds no row with an id; at 360 CSS px the editor view stays with `?item=new` in the address)
- **AND** this is the look of a field error on a real draft type (the open point of the stub-based tests of R16-S5)

#### Scenario: web-content-items/R10-S4 A backend 400 is mapped to a gap number and a message
- **GIVEN** the text `I [go/] to [school/school] with [a/b/c/d/e/f], then [` + 101 letters "a" + `] and [x].` of an item with unsaved changes, so the gaps are numbered 1 to 5 in text order, the payload holds them as the segments 1, 3, 5, 7 and 9 and the texts as the segments at the even indexes up to 10 (a component test with the `PATCH` answered by each of the errors in turn, UI language `en`, and each again in `ru`)
- **WHEN** the teacher presses "Save" and the `PATCH` is answered 400 `VALIDATION_FAILED` with one error of those named below, one run for each
- **THEN** `payload.segments[1].answers[1]` `REQUIRED` shows "Gap 1 “[go/]” has an empty answer. Write the answer or remove the extra slash."; `payload.segments[3].answers[1]` `INVALID_FORMAT` shows "Gap 2 “[school/school]” lists an answer twice. List each answer once."; `payload.segments[5].answers` `TOO_LONG` shows "Gap 3 “[a/b/c/d/e/f]” has more than 5 answers."; `payload.segments[7].answers[0]` `TOO_LONG` shows "An answer in gap 4 “M” is longer than 100 characters.", where M is the gap's whole markup (`[`, the 101 letters and `]`)
- **AND** `payload.segments` `REQUIRED` shows "Add at least one gap, for example [kitty/cat]."; `payload.segments` `TOO_LONG` shows "Use at most 25 gaps."; `payload.segments[0].text` `TOO_LONG` shows "The text before gap 1 is longer than 500 characters. Add a gap or shorten it."; `payload.segments[10].text` `TOO_LONG` (the last text of the payload) shows "The text after the last gap is longer than 500 characters. Add a gap or shorten it."
- **AND** when the snapshot holds no gap and the `PATCH` is answered 400 with `payload.segments[0].text` `TOO_LONG` (a text of 501 letters and no `[ ]`), the message is "The text is longer than 500 characters. Add a gap or shorten it." and names no gap (the one segment is not "the text after the last gap")
- **AND** in `ru` the messages are those of the key list `items.gapFill.errors.*` of design.md "Copy", with the number and the unit of a limit separated by U+00A0 and the quotes «»
- **AND** the limit numbers in the messages (25, 500, 100, 5) come from one constants module of the client that mirrors item-gap-fill/R2 and is used only for the text of a message, formatted by `Intl.NumberFormat` (R10-S8)
- **AND** in every run the gap number is the 1-based count of gaps up to the segment of the path in the payload the Editor snapshotted when the check ran at the Save press (the payload the request carries), and the markup quoted is the gap's normalized markup, `toMarkup` of that snapshot's segment (so a gap typed as `[kitty / cat]` is quoted as `[kitty/cat]`), even if the teacher typed during the held request; the list is built once and not again (R10-S10), the text area is marked and focused, and the typed text stays

#### Scenario: web-content-items/R10-S5 An error the Editor cannot place falls back to a generic message or the banner
- **GIVEN** an item with unsaved changes and the text `I [go].`, and the `PATCH` answered 400 `VALIDATION_FAILED` with `[{"field": "payload.segments[1].answers[0]", "code": "INVALID_TYPE"}]` in the first run, with `[{"field": "payload.segments[0].type", "code": "INVALID_FORMAT"}]` in the second run, and with `[{"field": "payload.segments[0].text", "code": "UNKNOWN_FIELD"}]` in the third run, and with `[{"field": "payload.segments[9].answers[0]", "code": "REQUIRED"}]` in the fourth run, a segment index the sent payload does not have (a component test)
- **WHEN** the teacher presses "Save"
- **THEN** in the first run the message for the code falls back to `fieldErrors.<code>` as the Theory editor does ("This value is not valid. Check it."), under the text area, which is marked and focused
- **AND** in the second, third and fourth runs the Editor shows no message for the key, the text area is not marked, and the footer banner "Some of the entered values are not valid." is shown with focus on "Save", as R7-S13 says

#### Scenario: web-content-items/R10-S6 Two or more payload keys add the footer banner, one does not
- **GIVEN** an item whose text is `[a/a] [b//c] [d/e/f/g/h/i]` with unsaved changes, and in a second run the text `[a/a]`
- **WHEN** the teacher presses "Save" and the `PATCH` is answered 400 with the errors `payload.segments[0].answers[1]` `INVALID_FORMAT`, `payload.segments[2].answers[1]` `REQUIRED` and `payload.segments[4].answers` `TOO_LONG` in the first run, and with `payload.segments[0].answers[1]` `INVALID_FORMAT` alone in the second
- **THEN** in the first run the text area is marked with three messages (one per error, in text order) and the footer banner "Some of the entered values are not valid." is added, since one control is marked for three payload keys (R7-S14), and focus is on the text area, not on the banner
- **AND** in the second run the text area is marked with its one message and no banner is shown

#### Scenario: web-content-items/R10-S7 The text area is marked only while a message is shown, and the messages live until the next Save
- **GIVEN** the item of R10-S1 after a failed Save, with the list shown
- **WHEN** the teacher types in the text area, and then presses "Save" again
- **THEN** while the teacher types the messages and the marks stay as they were (the list is built once when the errors arrive, R10-S10, and is not a live check), and the text area has `aria-describedby` naming the hint and the list, and the list has no `role="alert"` and is not a live region
- **AND** when the next Save starts the Editor receives `errors` `{}`, so the list and the mark are gone before the check runs, and they come back only if the check or the backend finds an error again
- **AND** a text area with no message shown (no error, or an error the Editor does not show) has no `aria-invalid`

#### Scenario: web-content-items/R10-S8 The client checks nothing but the syntax
- **GIVEN** an item with unsaved changes and the text `[] [a//b] [a/a] [1/2/3/4/5/6] [` + 101 letters "a" + `] ` followed by 501 letters and 22 more gaps `[x]`, so the payload has 27 gaps (a component test with the `PATCH` held)
- **WHEN** the teacher presses "Save"
- **THEN** the request is sent with the payload exactly as parsed (an empty answer, a repeated answer, six answers, an answer of 101 characters, a text of 501 characters and 27 gaps all included; `[x]` repeated gives separate gaps), and no client message is shown for any of them
- **AND** the client checks no limit: the constants of the messages (R10-S4) serve only the text of a message and no comparison with them exists in the client, so every such error is shown only after the backend's 400 (R10-S4)

#### Scenario: web-content-items/R10-S9 Twenty-five messages keep the footer reachable
- **GIVEN** a text of 25 empty gaps `[] [] ...` of an item with unsaved changes, and the `PATCH` answered 400 with the 25 errors `payload.segments[0].answers[0]` to `payload.segments[48].answers[0]` `REQUIRED`, at 1280 CSS px and at 360 CSS px
- **WHEN** the teacher presses "Save"
- **THEN** the list shows 25 messages "Gap 1 “[]” has no answer. ..." to "Gap 25 “[]” has no answer. ...", the footer banner is added (25 keys), and focus is on the text area
- **AND** the page has no horizontal scroll at 360 CSS px, and "Save" and the banner stay reachable: the sticky footer keeps its place and the focused text area is not hidden under it or under the tab bar

#### Scenario: web-content-items/R10-S10 The message list is built once when the errors arrive and is not recomputed
- **GIVEN** the text `I [go/] to [a/a].` of an item with unsaved changes, the `PATCH` answered 400 with `payload.segments[1].answers[1]` `REQUIRED` and `payload.segments[3].answers[1]` `INVALID_FORMAT`, UI language `en` (a component test); and a second run where the `PATCH` for that text is held, the teacher deletes the gap `[go/]` and types more text while it is held, and it is then answered 400 with `payload.segments[3].answers[1]` `INVALID_FORMAT` (a path of the payload sent, which in the edited text names no gap or another one)
- **WHEN** the errors arrive, then the teacher inserts the gap `[x] ` at the start of the text, and then deletes the gap `[go/]`
- **THEN** in the first run on arrival the list holds "Gap 1 “[go/]” has an empty answer. Write the answer or remove the extra slash." and "Gap 2 “[a/a]” lists an answer twice. List each answer once."
- **AND** in the first run after each edit the list still holds exactly those two messages, with the numbers and the quoted markup of the moment the errors arrived (no number shifts, no message is dropped when the markup it quotes no longer exists or its fault is fixed), and the text area keeps its mark
- **AND** in the second run the message is "Gap 2 “[a/a]” lists an answer twice. List each answer once.", the gap as it was at the Save press with its markup quoted from the snapshot (not a number or a snippet of the edited text), the text area is marked and focused, and no banner is shown; a path whose segment index the sent payload does not have gives no message, as an unknown key (R10-S5), and then the banner is shown

#### Scenario: web-content-items/R10-S11 A `]` at the start of a line gets a message with no quote
- **GIVEN** a gap-fill item with unsaved changes and one run for each of the texts `] b`, `a` + line break + `] b`, `a` + line break + two spaces + `] b` and, as the control, `a] b`, UI language `en`, and each again in `ru` (a component test)
- **WHEN** the teacher presses "Save"
- **THEN** no request is sent, the text area is marked `aria-invalid="true"` and takes focus, and in each of the first three runs the list holds the one message "A ] at the start of a line has no [ before it. Write \] to use it as text." (Russian «В начале строки стоит ] без парной [. Напишите \], чтобы использовать её как текст.», with U+00A0 after «В»), which holds no quoted text
- **AND** in the control run the message is still "A ] after “a” has no [ before it. Write \] to use it as text."

#### Scenario: web-content-items/R10-S12 A gap with no answer has its own message, without the slash advice
- **GIVEN** a gap-fill item with unsaved changes, UI language `en`, and again in `ru` (a component test): a first run with the text `I [] and [ ] go.` and the `PATCH` answered 400 `VALIDATION_FAILED` with `REQUIRED` at `payload.segments[1].answers[0]` and `payload.segments[3].answers[0]`, and a second run with the text `I [go/] and [/] go.` and `REQUIRED` at `payload.segments[1].answers[1]` and `payload.segments[3].answers[0]`
- **WHEN** the teacher presses "Save"
- **THEN** in the first run the list holds "Gap 1 “[]” has no answer. Write the answer inside the brackets." and "Gap 2 “[]” has no answer. Write the answer inside the brackets." (Russian «В пропуске 1 «[]» нет ответа. Напишите ответ внутри скобок.», with U+00A0 after «В»; `[ ]` is quoted in its normalized markup `[]`)
- **AND** in the second run both messages are those of a gap with a slash: "Gap 1 “[go/]” has an empty answer. Write the answer or remove the extra slash." and "Gap 2 “[/]” has an empty answer. Write the answer or remove the extra slash."
- **AND** in both runs the text area is marked and focused and the typed text stays

### Requirement: R11 The student preview of a gap-fill item and its outline row

The `gap-fill` `View` SHALL show the projected text with an input "Gap n" per gap: without `onAnswer` (preview) over its own state, with no request or result, else controlled (web-student-content R4). Every input SHALL sit on the text's baseline with side and block margins (no start margin at a line start) and, where `field-sizing` is supported, grow with its typed text only. `outlineText` SHALL give the first non-blank line, gaps as `___`; the row shows it wrapped, never clamped.

#### Scenario: web-content-items/R11-S1 The preview shows the text with one input per gap
- **GIVEN** a selected gap-fill item whose payload is the segments text "I have a ", gap "kitty" and "cat", text " and a ", gap "dog", text ".", at 80rem and wider, and in a second run a Russian course and the UI language `ru` with the payload text «У меня есть », gap «котёнок», text «.» (a component test, and the preview delay passed)
- **WHEN** the "How students see it" box is shown and the teacher types "puppy" into the first input and "x" into the second
- **THEN** the box shows the text in the reading size as plain text with its spaces and line breaks kept (`white-space: pre-wrap`, wrapping anywhere), and two native text inputs, "Gap 1" and "Gap 2" (Russian «Пропуск 1»), each `--answer-width` wide while the typed text fits (R11-S8), `--control-height` high, with autocomplete, autocapitalize and autocorrect off and `spellcheck` false, and no accepted answer appears anywhere in the box
- **AND** the typed values stay in the inputs until the item is left, discarded or reloaded (R11-S3), no request is sent, no result or mark is shown, there is no check button, the note and the draft do not change, and Enter in an input does nothing
- **AND** the `View` receives `content` `{"segments": [...]}` without answers and the content language as `lang`, and no `answer`, `onAnswer`, `disabled` or `errors` prop (R7-S7)

#### Scenario: web-content-items/R11-S2 The preview of an empty or gap-less text
- **GIVEN** a selected gap-fill item whose payload is `{"segments": []}` (saved earlier, or after the teacher cleared the text), and in a second run the text "Only text" with no gap
- **WHEN** the preview is shown
- **THEN** the first run shows the muted line "The text appears here as students will see it." («Здесь появится текст так, как его увидят ученики.», the line of an empty Theory text, R8-S30) in the box, and the second run shows the text with no input
- **AND** the preview of a draft shows the muted line of R15-S2 and no box, whatever is typed

#### Scenario: web-content-items/R11-S3 The preview follows the typed text and keeps the typed answers by gap
- **GIVEN** the item of R11-S1 with "puppy" typed into the first preview input
- **WHEN** the teacher adds a gap at the end of the markup and, in a second run, adds a gap before the first one
- **THEN** after the preview delay the preview shows three inputs "Gap 1", "Gap 2" and "Gap 3"; in the first run "puppy" stays in "Gap 1"
- **AND** in the second run the typed value stays with its input's index, so it shows in the new "Gap 1" (the preview keeps no identity of a gap: the state is by gap index)
- **AND** in further runs the typed values are cleared by a confirmed "Discard changes", by "Load saved version" (R8-S17) and by opening another item, including another gap-fill item, whose inputs are empty: the preview is keyed by the item id and its resets, as the preview of a Theory item is

#### Scenario: web-content-items/R11-S4 The preview fits a phone with 25 gaps and a long word
- **GIVEN** a gap-fill item of 25 gaps and a text segment of 500 letters with no space, at 360 CSS px, and in a second run at 1100 CSS px
- **WHEN** the preview is shown and the teacher focuses the last input
- **THEN** the inputs wrap with the text, the long word wraps (`overflow-wrap: anywhere`), the page has no horizontal scroll, and a line with an input is as high as `--control-height` plus twice `--space-adjacent`: the tops of inputs on two consecutive lines are that far apart within 1 CSS px, so their boxes are at least twice `--space-adjacent` apart, less 1 CSS px
- **AND** the focused input is not hidden by the sticky footer or the tab bar (WCAG 2.4.11)

#### Scenario: web-content-items/R11-S5 Keyboard order in the preview
- **GIVEN** the item of R11-S1 in the editor at 80rem and wider, and in a second run at 360 CSS px
- **WHEN** the teacher tabs from the Title field
- **THEN** the order is the Title field, the text area, the checkbox "Ignore punctuation" (web-content-items/R30), "Save", "Discard" when enabled, the select "Number of attempts", the textarea "Hint for students (optional)", the button "Save hint and attempts" (R25), then the inputs "Gap 1" and "Gap 2" of the preview in the order of the text
- **AND** Escape and Enter in a preview input do nothing: no dialog, no request, no submit of the editor form, since the preview is outside it

#### Scenario: web-content-items/R11-S6 `outlineText` writes each gap as ___ and gives the first non-blank line
- **GIVEN** the `gap-fill` entry (a unit test), and the payloads: text "\n\nI have a ", gap "kitty", text " to school.\nSecond line"; gap "a", gap "b"; text "Hello"; `{"segments": []}`; `null`; `{"segments": "x"}`; a payload `{"segments": [null, {"type": "text", "text": "Hi"}]}`; and a Russian payload text «Я иду в », gap «школу», text «.»
- **WHEN** `outlineText` is called with each
- **THEN** the results are "I have a ___ to school.", "______", "Hello", "", "", "", "Hi" (a null segment is skipped), and «Я иду в ___.»
- **AND** the result is never clamped or ended with an ellipsis, and the function never throws, since the rows call it for every item, a corrupt one too

#### Scenario: web-content-items/R11-S7 The row shows the icon, the short name and the text, wrapped
- **GIVEN** a part with a theory item "Hello, my name is Anna." and a gap-fill item "I have a ___ to school every single day of the week, even on holidays.", at 80rem and wider and at 360 CSS px, UI language `en`, and in a second run `ru` with the gap-fill item «Я иду в ___ каждый день недели, даже в праздники.»
- **WHEN** the teacher opens the lesson page, and chooses the gap-fill row
- **THEN** the row has the muted icon `tType` and the short name "Gaps" (Russian «Пропуски») in the type column, which fits `--type-label-width` (3rem; 5.5rem in Russian) without breaking the word, and the text wrapped on as many lines as it needs, never clamped, as R1-S3 says
- **AND** the accessible name of the row is "Gaps, I have a ___ to school every single day of the week, even on holidays." and the selected row is marked as the other rows are (the accent bar and fill from 64rem)
- **AND** the page has no horizontal scroll at 360 CSS px, and the editor heading of the item is "Gap fill" («Пропуски»)

#### Scenario: web-content-items/R11-S8 An input grows with the typed text and shrinks back
- **GIVEN** the preview of a gap-fill item with the text "She ", gap "has never seen", text " it.", at 1280 CSS px and at 360 CSS px, and in a second run a Russian course with a Russian text (a browser test)
- **WHEN** the input is read empty, then "has never seen" is typed (Russian «никогда не видела»), then "it is still little in the city" (Russian «если бы я знал это тогда»), and then the input is cleared
- **THEN** the empty input is `--answer-width` wide within 0.5 CSS px, and after each typed text the whole text is visible in the input (its width, measured by a probe in the input's font, is at most the input's width less its padding and border (plus 1 CSS px), and the input's `scrollLeft` is at most 2 CSS px) and it is never narrower than `--answer-width`
- **AND** with the last text it is wider than `--answer-width`, its height stays `--control-height` within 0.5 CSS px, the cleared input is `--answer-width` wide again, and the page has no horizontal scroll

#### Scenario: web-content-items/R11-S9 An input grows no wider than its line
- **GIVEN** the preview of a gap-fill item with one gap at the start of the text and one gap after words, at 360 CSS px, and a second run with Cyrillic typed text (a browser test)
- **WHEN** 200 letters "W" (Russian «Ш») are typed into each input
- **THEN** the input after words is as wide as the paragraph less `--space-inline` on each side, and the input at the start of the text as wide as the paragraph less one `--space-inline`, both within 1 CSS px
- **AND** the typed text scrolls inside the input (its width, measured by a probe in the input's font, is larger than the input's width less its padding and border, and the input is no wider than the maximum above) and the page has no horizontal scroll

#### Scenario: web-content-items/R11-S10 The width never tells the right answer
- **GIVEN** the preview of a gap-fill item of two gaps whose answers are "a" and a word of 60 letters (a browser test)
- **WHEN** both inputs are measured empty, and then after the same 20 letters are typed into each
- **THEN** the two widths are equal within 0.5 CSS px both times, and the empty ones are `--answer-width`

#### Scenario: web-content-items/R11-S11 The typed text stands on the baseline of the words around it
- **GIVEN** the preview of the text "The cat " + gap + " here." at 1280 CSS px and at 360 CSS px, and in a second run a Russian course with «Кот » + gap + « тут.», with the input empty and with "is" typed (a browser test)
- **WHEN** the baseline of the words on the input's line is read with a zero-size inline box, and the baseline of the input's text is computed from the input's box and the ascent and descent of its font
- **THEN** the two differ by at most 1 CSS px in every run

#### Scenario: web-content-items/R11-S12 Side margins keep the focus ring off the words, and a gap at a line start has no start margin
- **GIVEN** the preview of a text with gap A at the start of the text, then " then ", gap B, ". Next" + line break, gap C, gap D directly after C, " end ", and gap E, at 1280 CSS px and at 360 CSS px (a browser test)
- **WHEN** the inputs are measured, E is measured again after 200 letters are typed into it, and A is focused with the keyboard
- **THEN** the left edges of A and C equal the left edge of the paragraph within 0.5 CSS px, and B has a margin of `--space-inline` on both sides, so the "." after B starts at least `--space-inline` after B's right edge (less 0.5 CSS px) and the focus ring of B does not reach it
- **AND** D, directly after a gap, keeps its margin: its left edge is twice `--space-inline` after C's right edge within 1 CSS px when both stand on one line
- **AND** E, which now wraps onto a new visual line by itself, keeps its margin: its left edge is `--space-inline` from the paragraph's left edge within 1 CSS px
- **AND** no ancestor of the focused A that clips (computed `overflow-x` or `overflow-y` other than `visible`) has its left edge within 4 CSS px of A's left edge, and the page has no horizontal scroll

#### Scenario: web-content-items/R11-S13 A browser without `field-sizing` keeps the fixed width
- **GIVEN** the stylesheet of the inline answer input (a unit test that reads it)
- **WHEN** its rules are read
- **THEN** the base rule gives the input the width `--answer-width`, and `field-sizing: content` and the automatic width appear only inside `@supports (field-sizing: content)`, so a browser without `field-sizing` keeps the fixed width and a long answer scrolls inside it

#### Scenario: web-content-items/R11-S14 A stored, a disabled and a marked input keep the grown width
- **GIVEN** a student lesson page over a stubbed lesson with a gap-fill item whose stored answer is "has never seen the sea", at 1280 CSS px, with the `PUT` of a new send held and then answered 400 at `answer[0]` (a browser test)
- **WHEN** the page is shown, "Send" is pressed, and the 400 arrives
- **THEN** on arrival the stored text is whole inside the input without typing (its width, measured by a probe in the input's font, is at most the input's width less its padding and border (plus 1 CSS px), and the input's `scrollLeft` is at most 2 CSS px) and the input is wider than `--answer-width`
- **AND** while the request is held the disabled input has the same width, and the input marked by the 400 has the same width and left edge within 0.5 CSS px

### Requirement: R12 The catalogue of item types, their names and icons

The client SHALL keep one catalogue of the 20 item types in the picker's order, each with its group, full name, short name, a one-sentence description ending in a full stop and a type icon, in `en` and `ru`; a type's registry entry takes them from it, except the term entry of web-item-wordlist R4, which has its own names and description. The picker groups registered types under the catalogue's group labels. Each of the 14 new type icons SHALL have a row in the design-code icon table.

#### Scenario: web-content-items/R12-S1 The catalogue lists the 19 codes in order with their groups
- **GIVEN** the catalogue (a unit test)
- **WHEN** its codes are read in order
- **THEN** they are `theory`, `image`, `audio`, `video`, `link`, `embed`, `wordlist` (group Material), `gap-fill`, `dropdown`, `gap-fill-word-box` (Gaps), `test`, `true-false`, `numeric`, `free-text` (Questions), `matching`, `reorder`, `sort`, `label-pictures` (Order and match), `voice-recording`, `photo-answer` (Recorded answers)
- **AND** the five groups are in that order, each with a label key in `en` and `ru`, and no code appears twice

#### Scenario: web-content-items/R12-S2 Every code has all its parts in both languages and the keys exist
- **GIVEN** the catalogue, `en.json` and `ru.json` (a unit test)
- **WHEN** each of the 20 codes is read in each language
- **THEN** it has a full name, a short name and a description, each a key present in `en.json` and in `ru.json` with a non-empty text, a group whose label key is present in both, and an icon that exists in the icon set
- **AND** every description ends in a full stop, and the 20 icons are 20 different icons
- **AND** the keys of a type other than Theory and Gap fill read `items.types.<code in camelCase>.short`, `.full` and `.description`, and the group keys `items.groups.material`, `.gaps`, `.questions`, `.orderMatch` and `.recorded`

#### Scenario: web-content-items/R12-S3 The names are those of the table, nouns, with two shortened short names
- **GIVEN** the UI language `en`, and in a second run `ru`
- **WHEN** the full and short names of the catalogue are read
- **THEN** in `en` they are (full / short) `theory` "Theory" / "Theory"; `image` "Image" / "Image"; `audio` "Audio" / "Audio"; `video` "Video" / "Video"; `link` "Link" / "Link"; `embed` "Embed" / "Embed"; `wordlist` "Word list" / "Vocab"; `gap-fill` "Gap fill" / "Gaps"; `dropdown` "List choice" / "List"; `gap-fill-word-box` "Gap fill with a word box" / "Words"; `test` "Multiple choice" / "Test"; `true-false` "True or false" / "T / F"; `numeric` "Number answer" / "Value"; `free-text` "Written answer" / "Text"; `matching` "Matching" / "Match"; `reorder` "Ordering" / "Order"; `sort` "Sorting into columns" / "Sort"; `label-pictures` "Picture labels" / "Labels"; `voice-recording` "Voice recording" / "Voice"; `photo-answer` "Photo answer" / "Photo"
- **AND** in `ru` they are (full / short) `theory` «Теория» / «Теория»; `image` «Изображение» / «Картинка»; `audio` «Аудио» / «Аудио»; `video` «Видео» / «Видео»; `link` «Ссылка» / «Ссылка»; `embed` «Вставка» / «Вставка»; `wordlist` «Список слов» / «Лексика»; `gap-fill` «Пропуски» / «Пропуски»; `dropdown` «Выбор из списка» / «Выбор»; `gap-fill-word-box` «Пропуски со списком слов» / «Слова»; `test` «Тест с вариантами» / «Тест»; `true-false` «Верно или неверно» / «Верно?»; `numeric` «Числовой ответ» / «Число»; `free-text` «Письменный ответ» / «Текст»; `matching` «Соответствие» / «Пары»; `reorder` «Расстановка по порядку» / «Порядок»; `sort` «Сортировка по столбцам» / «Группы»; `label-pictures` «Подписи к картинкам» / «Подписи»; `voice-recording` «Запись голоса» / «Голос»; `photo-answer` «Ответ фотографией» / «Фото»
- **AND** the short names "Value" (full name "Number answer") and «Картинка» (full name «Изображение») stand in place of "Number" and «Изображение», which did not fit the type column with a margin (R13-S1); a full name is never shortened

#### Scenario: web-content-items/R12-S4 The descriptions are one sentence each, with a final full stop
- **GIVEN** the UI language `en`, and in a second run `ru`
- **WHEN** the descriptions of the catalogue are read
- **THEN** in `en` they are `theory` "Explanation or text to read."; `image` "A picture with a caption."; `audio` "A recording to listen to, with an optional script."; `video` "A YouTube video."; `link` "A link to a page on another site."; `embed` "A Wordwall game or a LearningApps app inside the lesson."; `wordlist` "Words with translations the student can add to the dictionary."; `gap-fill` "The student types the missing words."; `dropdown` "The student picks the word for each gap from a list."; `gap-fill-word-box` "The student fills the gaps from a box of words."; `test` "Questions with one or more right options."; `true-false` "Statements the student marks true or false."; `numeric` "A question with a number as the answer."; `free-text` "The student writes an answer, the teacher reads it."; `matching` "The student matches left and right items."; `reorder` "The student puts words, sentences or letters in order."; `sort` "The student sorts words into columns."; `label-pictures` "The student gives each picture its label."; `voice-recording` "The student records the answer by voice."; `photo-answer` "The student sends photos of written work."
- **AND** in `ru` they are `theory` «Объяснение или текст для чтения.»; `image` «Картинка с подписью.»; `audio` «Запись для прослушивания, при желании с текстом.»; `video` «Видео с YouTube.»; `link` «Ссылка на страницу другого сайта.»; `embed` «Игра Wordwall или приложение LearningApps внутри урока.»; `wordlist` «Слова с переводом, которые ученик может добавить в словарь.»; `gap-fill` «Ученик вписывает пропущенные слова.»; `dropdown` «Ученик выбирает слово для каждого пропуска из списка.»; `gap-fill-word-box` «Ученик заполняет пропуски словами из набора.»; `test` «Вопросы с одним или несколькими верными вариантами.»; `true-false` «Утверждения, которые ученик отмечает верными или неверными.»; `numeric` «Вопрос, ответ на который число.»; `free-text` «Ученик пишет ответ, учитель читает его.»; `matching` «Ученик соотносит элементы левой и правой колонок.»; `reorder` «Ученик расставляет слова, предложения или буквы по порядку.»; `sort` «Ученик раскладывает слова по столбцам.»; `label-pictures` «Ученик подписывает каждую картинку.»; `voice-recording` «Ученик записывает ответ голосом.»; `photo-answer` «Ученик присылает фотографии письменной работы.»

#### Scenario: web-content-items/R12-S5 The 14 new type icons exist, match the icon table and are decorative
- **GIVEN** the shared icon set (web-client/R21) and the icon table that `icons.test.tsx` holds as its hand-made copy of the design-code icon table, with a row for each of t-video, t-link, t-embed, t-word-box, t-test, t-true-false, t-numeric, t-free-text, t-matching, t-reorder, t-sort, t-label-pictures, t-voice-recording, t-photo-answer besides the five type icons it already has (task 1.4 keeps the copy equal to `design-code.md`; the code-gate reviewer checks it by a grep of the 19 `t-*` names in both)
- **WHEN** a test of its own (a unit test) renders the 20 icons of the catalogue: the 14 new, the 5 existing and `book`, which `wordlist` reuses
- **THEN** the `t-*` rows of the table are exactly the icon names of the catalogue without `book`, `book` is checked on its own row, and the set holds one component for each row of the table and none beyond it, each of the 14 with the shared attributes (`viewBox` `0 0 20 20`, `fill="none"`, `stroke="currentColor"`, `stroke-width` 1.75, round caps and joins) and the shapes of its row, and no new icon package is used
- **AND** each icon is `aria-hidden="true"` with `focusable="false"` and has no title or accessible name
- **AND** each icon has the name its table row gives (`t-video`, `t-link`, `t-embed`, `t-word-box` for `gap-fill-word-box`, `t-test`, `t-true-false`, `t-numeric`, `t-free-text`, `t-matching`, `t-reorder`, `t-sort`, `t-label-pictures`, `t-voice-recording`, `t-photo-answer`; `dropdown` and `gap-fill` keep the existing `t-pick` and `t-type`) and no two codes of the catalogue share one (design-code "Icons": `t-*` are item types)

#### Scenario: web-content-items/R12-S6 The registry entries take their parts from the catalogue
- **GIVEN** the application's registry (a unit test), the UI language `en` and in a second run `ru`
- **WHEN** the entries of `theory`, `gap-fill`, `dropdown`, `matching`, `test`, `numeric`, `free-text`, `true-false`, `reorder`, `sort`, `gap-fill-word-box`, `video`, `link`, `embed`, `label-pictures`, `image`, `audio`, `voice-recording`, `photo-answer` and `wordlist` are read
- **THEN** each entry's name keys, description key and icon are the catalogue's for its code, so the full name, short name and description are the texts of R12-S3 and R12-S4 ("Theory", "Theory", "Explanation or text to read."; "Gap fill", "Gaps", "The student types the missing words."; "List choice", "List", "The student picks the word for each gap from a list."; "Matching", "Match", "The student matches left and right items."; "Multiple choice", "Test", "Questions with one or more right options."; "Number answer", "Value", "A question with a number as the answer."; "Written answer", "Text", "The student writes an answer, the teacher reads it."; "True or false", "T / F", "Statements the student marks true or false."; "Ordering", "Order", "The student puts words, sentences or letters in order."; "Sorting into columns", "Sort", "The student sorts words into columns."; "Gap fill with a word box", "Words", "The student fills the gaps from a box of words."; "Video", "Video", "A YouTube video."; "Link", "Link", "A link to a page on another site."; "Embed", "Embed", "A Wordwall game or a LearningApps app inside the lesson."; "Picture labels", "Labels", "The student gives each picture its label."; "Image", "Image", "A picture with a caption."; «Изображение», «Картинка», «Картинка с подписью.» in `ru`; "Audio", "Audio", "A recording to listen to, with an optional script."; «Аудио», «Аудио», «Запись для прослушивания, при желании с текстом.» in `ru`; "Voice recording", "Voice", "The student records the answer by voice."; «Запись голоса», «Голос», «Ученик записывает ответ голосом.» in `ru`; "Photo answer", "Photo", "The student sends photos of written work."; «Ответ фотографией», «Фото», «Ученик присылает фотографии письменной работы.» in `ru`; "Word list", "Vocab", "Words with translations the student can add to the dictionary."; «Список слов», «Лексика», «Слова с переводом, которые ученик может добавить в словарь.» in `ru`)
- **AND** the keys of Theory and Gap fill stay `items.types.theory.*` and `items.types.gapFill.*`, those of the list choice are `items.types.dropdown.*`, those of the matching are `items.types.matching.*` and those of the multiple choice are `items.types.test.*` and those of the number answer are `items.types.numeric.*` and those of the written answer are `items.types.freeText.*` and those of the true or false are `items.types.trueFalse.*` those of the ordering are `items.types.reorder.*` and those of the sorting are `items.types.sort.*` and those of the word box are `items.types.gapFillWordBox.*` and those of the video are `items.types.video.*` and those of the link are `items.types.link.*` and those of the embed are `items.types.embed.*` and those of the picture labels are `items.types.labelPictures.*` and those of the image are `items.types.image.*` and those of the audio are `items.types.audio.*` and those of the voice recording are `items.types.voiceRecording.*` and those of the photo answer are `items.types.photoAnswer.*` and those of the word list are `items.types.wordlist.*`

#### Scenario: web-content-items/R12-S7 The picker shows the group names in both languages
- **GIVEN** the picker with an entry for a type of each of the five groups (a component test), in an English UI and in a second run in Russian
- **WHEN** the teacher opens the picker
- **THEN** the five group labels read "Material", "Gaps", "Questions", "Order and match", "Recorded answers" (Russian «Материал», «Пропуски», «Вопросы», «Порядок и соответствие», «Ответ записью») in the catalogue's order, each naming its list
- **AND** every entry shows its type's icon, its full name (600) and its description

#### Scenario: web-content-items/R12-S8 An item of a catalogue type with no registry entry still reads "Other"
- **GIVEN** a test registry with no entry for `photo-answer` (the application's registry has an entry for every catalogue type, so a test registry stands in, as R12-S9 uses one), and an item of the type `photo-answer`, which the catalogue names but that registry has no entry for, with the payload `{"text": "Pairs"}` (a component test)
- **WHEN** its row is shown and chosen
- **THEN** the row reads as R7-S3 says: an empty icon slot, the short name "Other" («Другое») and the text "Pairs", and the pane shows the head "Other item" alone
- **AND** the catalogue's name «Ответ фотографией» or "Photo answer" is shown nowhere for it

#### Scenario: web-content-items/R12-S9 A later type issue only adds its registry entry
- **GIVEN** a test registry of the entries of `theory` and `gap-fill` and, in a second run, one more entry for `video` made from the catalogue's parts for that code (a component test)
- **WHEN** the teacher opens the picker
- **THEN** the first run shows "Material" with "Theory" and "Gaps" with "Gap fill"
- **AND** the second run shows "Video" in "Material" after "Theory", with its catalogue description, its icon and no other change: no group, label, string or order was edited for it
- **AND** the application's registry holds the entries of `theory`, `gap-fill`, `dropdown`, `matching`, `test`, `numeric`, `free-text`, `true-false`, `reorder`, `sort`, `gap-fill-word-box`, `video`, `link`, `embed`, `label-pictures`, `image`, `audio`, `voice-recording`, `photo-answer` and `wordlist` only, in that order, so no test entry reaches the production picker

### Requirement: R13 Short names, full names and group labels fit at 360 px and wider in both languages

Every type's short name SHALL fit on one line in the type column of an outline row, every full name with its description SHALL fit in a picker entry and every full name SHALL wrap in the editor head, in `en` and `ru`, at 360 CSS px and wider, with no overflow, no truncation and no word broken inside. The column widths (`--type-label-width`) and every other token are unchanged.

#### Scenario: web-content-items/R13-S1 Every short name fits the type column with a margin
- **GIVEN** the lesson page's outline row rendered for each of the 20 types by a test-only setup that registers all of them outside the production registry, in `en` and in `ru`, at 360 CSS px and at 1280 CSS px (a browser test)
- **WHEN** the row's type label is measured
- **THEN** every short name sits on one line (one line box high), its text width is at least 2 CSS px less than the column's width in that language, its text is not wider than its box and it has no word broken inside
- **AND** a name that fails this (the old "Number" in `en`, the old «Изображение» in `ru`) is shortened in the catalogue as R12-S3 says, never by a change of `--type-label-width`
- **AND** the margin is measured with the fonts of each Playwright project on its own machine, CI included: widths measured on macOS (for example "Theory" 42.6 of 48 px) are only a first measure, and a name that passes there but fails in CI is shortened as R12-S3 says

#### Scenario: web-content-items/R13-S2 Every full name with its description fits a picker entry
- **GIVEN** the picker rendered with an entry for each of the 20 types by the same test-only setup, in a course with a target language, in `en` and in `ru`, at 360 CSS px (the inline panel) and at 1280 CSS px (the popover)
- **WHEN** the entries are measured
- **THEN** no entry's text, icon or button overflows the panel, the panel has no horizontal scroll and the page has none, the full name and the description wrap only between words, and no word is split across two lines
- **AND** every entry keeps a height of at least `--control-height`

#### Scenario: web-content-items/R13-S3 The five group labels fit the panel
- **GIVEN** the picker of R13-S2 with its five group labels, in `en` and in `ru`, at 360 CSS px and at 1280 CSS px
- **WHEN** the labels are measured
- **THEN** each label is inside the panel without clipping or horizontal scroll, and «Порядок и соответствие» wraps between words when it must, never inside a word
- **AND** a label is no wider than its list, and its computed style is `--text-small`, `--weight-strong` and `--color-text-muted` (the values of the tokens)
- **AND** the distance between the boxes of two neighbouring groups equals `--space-block` and is larger than the distance between two entries of one group

#### Scenario: web-content-items/R13-S4 The test-only setup does not reach production
- **GIVEN** the production registry, the sources under `frontend/src` and the built application (`frontend/dist` after `npm run build`)
- **WHEN** the registry's codes are listed, the imports of `frontend/src` are read and `dist` is searched for the marker string of the fixture registry
- **THEN** the codes are `theory`, `gap-fill`, `dropdown`, `matching`, `test`, `numeric`, `free-text`, `true-false`, `reorder`, `sort`, `gap-fill-word-box`, `video`, `link`, `embed`, `label-pictures`, `image`, `audio`, `voice-recording`, `photo-answer` and `wordlist` only, and no file under `frontend/src` imports from `frontend/e2e/` (a unit test)
- **AND** the search of `dist` finds no marker (a grep step run after the build), so the fixture registry, which lives under `frontend/e2e/` and registers every catalogue type with a stub, is not part of the application bundle

#### Scenario: web-content-items/R13-S5 Every full name wraps in the editor head
- **GIVEN** the editor head of a title-less item of each of the 20 types, mounted through the same test-only setup (a stub editor), in `en` and in `ru`, at 360 CSS px and at 1280 CSS px (a browser test)
- **WHEN** the head's heading, which shows the full name (R1-S20), is measured
- **THEN** the full name is shown whole (no ellipsis, no clipping, its text no wider than its box), wraps only between words, and the head and the page have no horizontal scroll
- **AND** the type icon beside it keeps its size and does not overlap the text

### Requirement: R21 The Preview link in the outline head and the way back

The outline head of the lesson page SHALL show a link "Preview" (Russian «Посмотреть») right of "Rename", wherever "Rename" is shown (web-content-structure R20-S12 to R20-S14), to `.../lessons/{lessonId}/preview`, a teachers-only page. A plain click with unsaved changes SHALL ask "Discard changes?" first (R8). The preview SHALL have a link "Back: " and the lesson title to the lesson page; each move SHALL focus the `h1` it opens. Select mode (web-homework R1) hides "Preview".

#### Scenario: web-content-items/R21-S1 The link sits right of "Rename" in the quiet button look
- **GIVEN** the lesson "Greetings" (id `l1`) of the course `c1` loaded, UI language `en`, at 80rem and wider, and in a second run at 1024 CSS px
- **WHEN** the lesson page is shown
- **THEN** in both runs the outline head's row under the `h1` holds, in this order and left-aligned, the button "Rename" and a link with the `eye` icon and the word "Preview", named "Preview: Greetings", `--space-button-gap` apart on the same row, followed by the quiet button "Select" (web-homework R1)
- **AND** the link is an `a` element with the address `/teacher/courses/c1/lessons/l1/preview` and no `button` stands in for it, and the page holds exactly one such link
- **AND** it has the look of the quiet button: transparent, text colour, weight 600, `--control-height` high, the hover fill `--color-surface-sunken` only where the device can hover, and the global focus ring whole and not clipped by the head

#### Scenario: web-content-items/R21-S2 The link appears and disappears exactly where "Rename" does
- **GIVEN** the course, lessons and parts requests held, in a second run the parts request failing with a server error, in a third run the lessons request failing, in a fourth run the lesson not found (web-content-structure/R9-S6), and in a fifth and sixth run the loaded page at 360 CSS px, in the outline view and in the editor view (`?item` naming an item)
- **WHEN** the teacher opens the lesson page
- **THEN** while the requests are held and in the second and third runs there is no "Preview" link, and the row's space stays kept as web-content-structure/R20-S14 says; once "Try again" has loaded the page, "Rename", "Preview", "Select", "Import from a file" (web-import R1) and "Start live lesson" (web-live-lesson R1) fill the kept row with nothing under the `h1` moving
- **AND** in the fourth run there is no "Preview" link and no kept row
- **AND** at 360 CSS px the first row under the title bar of the outline view holds "Rename", "Preview", "Select", "Import from a file" and "Start live lesson" with every label shown (never icon-only), and the editor view has no "Preview" link

#### Scenario: web-content-items/R21-S3 The tab order is "Rename", then "Preview", then the skip link
- **GIVEN** the lesson page at 80rem and wider with an item selected, no unsaved changes, UI language `en`
- **WHEN** the teacher tabs forward from the lesson tree into the outline head, and in a second run presses Shift+Tab from the skip link "Go to the item editor"
- **THEN** the order is the tree, "Rename", "Preview", "Select", "Import from a file" (web-import R1), "Start live lesson" (web-live-lesson R1), then the skip link of R1-S27 and the part list; Shift+Tab from "Preview" goes to "Rename"
- **AND** Enter on the focused "Preview" opens the preview page without a page reload, and "Preview" is one tab stop

#### Scenario: web-content-items/R21-S4 A click opens the preview and moves focus to its heading
- **GIVEN** the lesson page of "Greetings" in the course "English B1" with no unsaved changes, in a second run the preview address opened directly and then reloaded, and in a third run the preview address opened with a router state whose `title` is an empty string and in a fourth run one whose `title` is not a string
- **WHEN** the teacher presses "Preview", and in the second run the page loads
- **THEN** in the first run the address is `/teacher/courses/c1/lessons/l1/preview`, no page reload happens, the link passed the router state `{title: "Greetings", courseTitle: "English B1"}` so the `h1` reads "Greetings" at once, and focus is on the `h1`
- **AND** in the second run the `h1` reads "Lesson" (Russian «Урок») until the lesson list has answered and then reads "Greetings", and the load moves no focus
- **AND** in the third and fourth runs the router state title is ignored: the `h1` reads "Lesson" until the lesson list has answered and then "Greetings"

#### Scenario: web-content-items/R21-S5 A plain click with unsaved changes asks "Discard changes?" first
- **GIVEN** an item B open with unsaved changes at 80rem and wider, in a second run an open draft (R15), in a third run a Save of B in flight (R8-S10)
- **WHEN** the teacher presses "Preview" with a plain click or Enter, then presses "Keep editing", then presses "Preview" again and "Discard changes"
- **THEN** each press opens the "Discard changes?" dialog of R8-S10 with its existing copy and the address does not change, and "Keep editing" closes it with the draft or typed values kept and focus on "Preview"
- **AND** after "Discard changes" the preview page opens as R21-S4 says and the unsaved changes are gone, so the lesson page opened again shows the saved item
- **AND** with no unsaved changes no dialog opens and the preview opens at once
- **AND** below 64rem "Preview" is only in the outline view, which has no unsaved changes (the title bar's back button asks first and discards, R8-S26, and the browser's Back loses the unsaved change with no question, R8-S28), so the link opens the preview at once there

#### Scenario: web-content-items/R21-S6 A modified click opens the saved version in a new tab with no dialog
- **GIVEN** an item B open with unsaved changes at 80rem and wider
- **WHEN** the teacher clicks "Preview" with Cmd, with Ctrl, with Shift or with Alt held, and in a further run with the middle button
- **THEN** in every run no dialog opens, the link's default action is not prevented, the browser opens the address in its own way (a new tab or window), and the first tab keeps B with its unsaved changes
- **AND** the preview opened this way shows the saved version of B, not the typed one (R22-S1)

#### Scenario: web-content-items/R21-S7 Only a teacher reaches the preview, and a session end is handled
- **GIVEN** a logged-in student, a logged-in admin and a signed-out visitor, one at a time, a teacher whose "Try again" on the preview page gets 401, and a teacher whose session has ended before the first load, so the first request of the page answers 401
- **WHEN** each opens `/teacher/courses/c1/lessons/l1/preview`, and the first teacher presses "Try again"
- **THEN** the student and the admin go where the guard sends their role, the visitor goes to the login page, and no lesson, parts or items request is sent
- **AND** in both teacher runs the 401 shows the login page with the translated "your session has ended" message (web-auth R6), and no lesson content or lesson title stays on the page

#### Scenario: web-content-items/R21-S8 A wide screen shows the back link above the heading
- **GIVEN** the preview page of "Greetings" in the course "English B1" at 1024 CSS px and wider, UI language `en`, and the lesson page open before it with `?item=i2`
- **WHEN** the preview page has loaded
- **THEN** a link "Back: Greetings" to `/teacher/courses/c1/lessons/l1` stands above the `h1` at `--text-base`, with no `?item` in its address, and no title-bar back button is shown
- **AND** pressing it opens the lesson page at the address without `?item`, with focus on the lesson page's `h1`, and the selection of `i2` and any discarded draft are not restored
- **AND** the browser's Back button from the preview returns to the address that was open before it, `?item=i2` included

#### Scenario: web-content-items/R21-S9 A phone shows the title bar back button
- **GIVEN** the preview page of "Greetings" in the course "English B1" at 360 CSS px with the tab bar, UI language `en`, and in a second run at 1023 CSS px
- **WHEN** the preview page has loaded
- **THEN** the title bar holds a back button named "Back: Greetings" to `/teacher/courses/c1/lessons/l1`, the muted parent line "English B1" and the `h1` "Greetings", and the wide back link is not shown, so never both
- **AND** pressing the back button opens the lesson page's outline view with focus on the `h1`
- **AND** while the lesson list and the course are not yet answered and no router state came (the page opened directly), the back button is named "Back: Lesson" («Назад: Урок») and the parent line reads "Course" («Курс»), the lesson page's own rule (the loaded value first, the router state only while the request is unanswered, else the generic name); once the requests answer they read the lesson title and the loaded course title, and when the course request failed with a server error the parent line stays "Course"

#### Scenario: web-content-items/R21-S10 The link and the way back read in Russian and the head row fits a phone
- **GIVEN** the UI language `ru`, the lesson "Приветствия" with a 200-letter title without spaces in a second run, at 80rem and wider, at 360 CSS px and at 320 CSS px, and in a run at 360 CSS px in `en`
- **WHEN** the lesson page and the preview page are shown
- **THEN** the head row reads «Переименовать», «Посмотреть», «Выбрать», «Импорт из файла» (web-import R1) and «Начать онлайн-урок» (web-live-lesson R1), the link is named «Посмотреть: Приветствия», and the back link and the phone back button read «Назад: Приветствия»
- **AND** at 360 and 320 CSS px in both languages all labels are shown and the row wraps rather than clipping or truncating a label, the page has no horizontal scroll, and no control overlaps another

#### Scenario: web-content-items/R21-S11 The loaded lesson title replaces an old title from the router state
- **GIVEN** the preview page opened by "Preview" while the lesson was named "Old", the lesson renamed to "New" in another tab, and the preview tab then reloaded, so the router state still holds "Old", with the course, lessons and parts requests held; in a second run at 360 CSS px
- **WHEN** the three requests answer
- **THEN** the `h1` reads "Old" while they are held and "New" once they have answered, and the back link (in the second run the title bar's back button) is then named "Back: New", with the loaded course title as the parent line
- **AND** the change of the heading is not announced and moves no focus
- **AND** when the course or the parts request fails with 500 and the lessons request answers, the `h1` reads "New" likewise
- **AND** when the lessons request fails with 500, the `h1` keeps "Old"

### Requirement: R22 The preview page shows the lesson through the registry views with local state only

The preview page SHALL show the lesson as students see it (web-student-content R3): parts not hidden are `h2` sections, their items not hidden from students have title and registry `View` over the saved `project(payload)`, in the course language, without `onAnswer`: local state only, no Send, result or answer request. A notice SHALL say nothing is saved or sent, and a line that hidden parts are left out. It SHALL show loading, error, not-found, empty and unsupported states, and fit a phone.

#### Scenario: web-content-items/R22-S1 The saved lesson is shown in order through the registry views
- **GIVEN** the lesson "Present Simple" of the course "English B1" with the part "Warm-up" holding a theory item titled "Hello" (text "Say **hello**.") and the part "Practice" holding an untitled gap-fill item (text "I have a ", gap with the accepted answer "cat", text "."), the editor of the lesson page open on the theory item with an unsaved change, and in a second run the UI language `ru` with the Cyrillic lesson "Простое настоящее" and a gap-fill item whose accepted answer is «кот»
- **WHEN** the teacher opens the preview page from the "Preview" link
- **THEN** the `h1` is "Present Simple", the sections "Warm-up" and "Practice" are `h2` headings in the order the parts request returned, and each item stays in its part in the order the items request returned
- **AND** the theory item shows an `h3` "Hello" and its Markdown rendered by its `View`, the unsaved change is not shown (the saved text is), the gap-fill item shows no heading and its text with one input "Gap 1" («Пропуск 1» in the second run), and no accepted answer appears in the page's text, in an input value or in an attribute of its DOM
- **AND** the requests sent are the course, the lesson list, the parts list and one items request per part, each once, no request to `/api/student/` and no answers request

#### Scenario: web-content-items/R22-S2 The page is the reading column with the back link, the notice and no side panel
- **GIVEN** the preview page loaded at 1280 and at 1920 CSS px, UI language `en`, with a gap-fill item and a theory item
- **WHEN** it is shown
- **THEN** the page area beside the rail is white (`--color-surface`), the text column is `--reading-width` (40rem) wide and centred in it at `--text-reading` on `--line-height-reading`, and no lesson tree, side panel or progress bar is shown
- **AND** the order in the column is the back link, the `h1`, the notice, the parts; the part headings are `--text-large` at weight 600 and the item titles `--text-reading` at weight 600, as web-student-content/R3-S11 says
- **AND** the page has one `main`, one `h1`, `h2` for parts and `h3` for titled items, and the rail item "Courses" has `aria-current="page"`

#### Scenario: web-content-items/R22-S3 One neutral notice says what the preview is
- **GIVEN** the preview page, UI language `en`, and in a second run `ru`
- **WHEN** it is shown loading, loaded, with no part, and with the load error of R22-S8
- **THEN** one notice with the `info` icon and `role="status"` stands under the `h1` and reads "Preview: this is how students see the lesson. What you enter here is not saved or sent." («Предпросмотр: так урок видят ученики. Всё, что вы вводите здесь, не сохраняется и не отправляется.» in Russian), in the neutral banner look with no shadow
- **AND** the notice holds exactly that text and no other sentence, and the not-found state of R22-S9 shows no notice

#### Scenario: web-content-items/R22-S4 A typed answer stays local and nothing is sent
- **GIVEN** the preview page with a gap-fill item of two gaps, a log of every request the page makes (`fetch`, XHR and `sendBeacon`, from the first paint to the end of the run, the `/api/student/` and answers paths included), and the lesson also holding a theory item
- **WHEN** the teacher types "cat" into "Gap 1", presses Enter in the field, and types a second value into "Gap 2"
- **THEN** both inputs hold what was typed, and `main` holds no `form`, no button "Send" or "Sending…", no result line or mark, no right-answer text and no live region other than the notice, whose text is unchanged
- **AND** the request log holds no entry after the page has loaded
- **AND** after a reload the inputs are empty again

#### Scenario: web-content-items/R22-S5 Empty lesson, empty part and an untitled item
- **GIVEN** a lesson with no part, in a second run a lesson with a part holding no item, and in a third run a part holding an item whose title is empty
- **WHEN** the preview page is shown
- **THEN** the lesson with no part shows under the notice the muted `--text-base` line "This lesson has no content yet." (Russian «В этом уроке пока нет материалов.») and no list or button
- **AND** the empty part shows its `h2` and under it the muted line "Nothing in this part yet." (Russian «В этой части пока ничего нет.»), and the untitled item shows no heading element

#### Scenario: web-content-items/R22-S6 An item of an unregistered type is a muted line
- **GIVEN** a lesson holding an item of a type with no registry entry, titled "Odd", followed by a theory item, and in a second run the registered type `theory`
- **WHEN** the preview page is shown
- **THEN** the unregistered item shows its `h3` "Odd" and under it the muted `--text-base` line "This item cannot be shown yet." (Russian «Этот элемент пока нельзя показать.») in the UI language, with no control
- **AND** the theory item after it is shown as usual

#### Scenario: web-content-items/R22-S7 A `project` or a `View` that throws does not take the page down
- **GIVEN** a registry with an entry whose `project` throws, one whose `View` throws, and the working theory entry, a lesson holding one item of each, and a gap-fill item whose payload is `null`
- **WHEN** the preview page is shown
- **THEN** each item that throws shows its title and the line "This item cannot be shown yet." and the other items are shown as usual, with the `h1`, the notice and the back link still there
- **AND** `project` runs inside the item's boundary, so the throw of one item does not reach another, and nothing of the item's content is written to the console or a log (constitution section 5)

#### Scenario: web-content-items/R22-S8 Loading and a failed load with "Try again"
- **GIVEN** the course, lesson list and parts requests held, in a second run the parts request failing with a server error, in a third run the lesson list answering 200 with a body that is not a list, and in a fourth run only the course request failing with a server error while the lesson list and the parts answer
- **WHEN** the teacher opens the preview page
- **THEN** while held the `h1` (the router-state title, else "Lesson") and the notice are shown with the plain loading text "Loading…" under them, and no part, no item, no empty text and no error text
- **AND** in the second and third runs an alert "The parts could not be loaded." and a separate secondary "Try again" button are shown under the notice, with no part
- **AND** while the retry is pending the button keeps its label, is `aria-disabled="true"`, a press sends no second request and focus stays on it; a successful retry shows the lesson and a failed retry keeps the alert; when the teacher has not moved focus meanwhile, a success moves it to the `h1` and a failure keeps it on "Try again"
- **AND** in the fourth run the page shows the lesson as in R22-S1 with no alert (a course failure other than 404 is tolerated, as on the lesson page), the phone parent line reads "Course" («Курс»), the `View` of each item receives no content language (an empty `lang`), the item's text and inputs carry no `lang` attribute, not even an empty one, so they inherit the document's UI language, and the code names no language (constitution section 9)

#### Scenario: web-content-items/R22-S9 A missing lesson shows the teacher's not-found state
- **GIVEN** a lesson list that does not hold the lesson `l1`, in a second run the parts request answering 404, in a third run the course request answering 404, in a fourth run a retry that answers 404, and in a fifth run, on the real backend with two teachers, teacher B opening the address of teacher A's course and lesson, and in a sixth run B opening A's lesson id under B's own course id
- **WHEN** the teacher opens the preview page
- **THEN** in every run the `h1` reads "Lesson" (Russian «Урок»), also when the title came in the router state, and in the fifth and sixth runs no title, part or item of A's lesson appears anywhere in the page, a danger status message "This lesson could not be found. Go back to the course and pick another lesson." with `role="alert"` and a link "Go to the course" to `/teacher/courses/c1` are shown, with no notice, no part and no item
- **AND** the back link above the `h1` stays at 1024 CSS px and wider, and in the fourth run, when the teacher has not moved focus meanwhile, focus is on the `h1`

#### Scenario: web-content-items/R22-S10 One part's items fail or load slowly while the others show
- **GIVEN** a lesson with three parts, the items request of the second held, in a second run answering 500, in a third run the items request of the third answering 404 while the parts list read again no longer holds that part, in a fourth run the same 404 while the parts list read again answers 404, in a fifth run the "Try again" of the second part ending with that part gone from the parts list read again, and in a sixth run the "Try again" of the second part answering 404 while the parts list read again still holds it
- **WHEN** the teacher opens the preview page
- **THEN** the first part shows its items, the second shows its `h2` and "Loading…" under it until its request answers, and the page shows no whole-page error
- **AND** in the second run the second part shows an alert "The items could not be loaded." with its own "Try again", the other parts stay as they are, while its retry is pending the button keeps its label, is `aria-disabled="true"`, a press sends no second request and focus stays on it, and a successful "Try again" shows the items of that part and, when the teacher has not moved focus meanwhile, moves focus to that part's `h2` (`tabindex="-1"`), never to `<body>`
- **AND** in the third run an items request answered 404 makes the page read the parts list again (as the lesson page does, R1-S38): the part is dropped, the other parts stay as they are and the page shows no error
- **AND** in the fourth run the parts list read again answers 404, so the lesson is gone and the page shows the not-found state of R22-S9
- **AND** in the fifth run the pressed "Try again" and its part are gone, so, when the teacher has not moved focus meanwhile, focus goes to the page `h1` (a named target, never `<body>`)
- **AND** in the sixth run the part stays failed with its alert and its "Try again", which keeps focus when the teacher has not moved it meanwhile; no focus move happens

#### Scenario: web-content-items/R22-S11 The content language is the course's target language, else its instruction language
- **GIVEN** the course request returns `instructionLanguage` `ru` and `targetLanguage` `en`, in a second run `targetLanguage` `null`, and the UI language is `en`
- **WHEN** the preview page is shown with a gap-fill item and a theory item
- **THEN** in the first run the `View` of each item receives the `lang` `en` and the item's text and inputs carry `lang="en"`, while the notice, the headings and the controls carry the UI language, and in the second run the `lang` is `ru`
- **AND** the code names no language: the two codes come from the course response (constitution section 9)
- **AND** when the course request failed with a server error there is no course language: the `View` receives no content language (an empty `lang`) and the item's text and inputs carry no `lang` attribute, not even an empty one (R22-S8)

#### Scenario: web-content-items/R22-S12 The preview fits a phone screen in both languages
- **GIVEN** a lesson with a 200-character title without spaces, a part title of 100 characters, a gap-fill item of 25 gaps and a text segment of 500 letters with no space, a theory item with a formula, a wide table and a long word, in `en` and in `ru`
- **WHEN** the preview page is shown 360 and 320 CSS px wide with the tab bar below
- **THEN** the titles, the notice and the long word wrap and are not clipped, the inputs wrap with the text, and the page has no horizontal scroll
- **AND** the title bar shows the back button and the parent line, and a focused gap input is not hidden by the tab bar (WCAG 2.4.11)

#### Scenario: web-content-items/R22-S13 A retry on the preview leaves focus where the teacher moved it
- **GIVEN** the preview page whose load failed (first two runs) or whose one part's items failed (last two), with the retried requests held: the page load answering with the lesson in one run and 404 in a second; one part's items answering 200 in a third, and in a fourth 404 while the parts list read again no longer holds that part
- **WHEN** the teacher presses "Try again" (of the page in the first two runs, of the part in the others), moves focus to the back link above the `h1` while the request runs, and the answer then arrives
- **THEN** focus stays on the back link
- **AND** the first run shows the lesson, the second the not-found state of R22-S9, the third that part's items, and the fourth the other parts without that part

#### Scenario: web-content-items/R22-S14 Items hidden from students are left out of the preview
- **GIVEN** the lesson with the part "Warm-up" holding a theory item titled "Hello" and a hidden theory item titled "Teacher note" (text "Do not read aloud."), followed by the part "Notes" whose only item is hidden, titled "Answers" (text "Key: cat."), and then the part "Practice" with an item that is not hidden
- **WHEN** the teacher opens the preview page, and in a second run presses "Try again" of a part whose items failed and whose retry answers with one item hidden and one not
- **THEN** neither the hidden titles nor their texts are anywhere in the page's DOM, in text or in an attribute, and in the second run the retried part shows only the item that is not hidden
- **AND** the part "Notes" keeps its `h2` and shows "Nothing in this part yet.", the other parts and items keep their order, and the requests are those of R22-S1
- **AND** the lesson page of the same lesson still lists the hidden items, with their badge (R23)

#### Scenario: web-content-items/R22-S15 Hidden parts are left out with one line
- **GIVEN** a lesson with a visible part "Warm-up", a hidden part "Page 1" with items (one request of its items failing in a second run) and a visible empty part "Notes", in `en` and in `ru`
- **WHEN** the preview page is shown
- **THEN** one muted line "Hidden parts are not shown here." («Скрытые части здесь не показаны.») stands under the notice, with no live region role
- **AND** neither the title, the items nor an alert of "Page 1" is in the page's DOM, "Warm-up" and "Notes" keep their order, "Notes" shows "Nothing in this part yet.", and the requests are those of R22-S1

#### Scenario: web-content-items/R22-S16 All parts hidden, and none
- **GIVEN** a lesson whose parts are all hidden, and in a second run a lesson with no hidden part
- **WHEN** the preview page is shown
- **THEN** the first shows the line "Hidden parts are not shown here." and then "This lesson has no content yet."
- **AND** the second has no such line, also while loading and with the load error

#### Scenario: web-content-items/R22-S17 A part shown elsewhere appears after a reload
- **GIVEN** the preview page loaded with a hidden part, which another tab then shows
- **WHEN** the page stays open, and is then reloaded
- **THEN** before the reload the part is still left out
- **AND** after it the part and its items are shown and the line is gone

### Requirement: R23 A teacher hides an item from students and sees which items are hidden
The head of a saved item SHALL end with the checkbox "Hidden from students", ticked for a hidden item. A change SHALL send at once `PUT` or `DELETE` `.../items/{itemId}/teacher-only` under the page's one item guard, and the page SHALL show what the server confirmed. A hidden item SHALL carry a badge with text in its row and head, and SHALL NOT be tickable in select mode.

#### Scenario: web-content-items/R23-S1 A saved item of any type has the checkbox as the last row of its head
- **GIVEN** the lesson page at 80rem and wider, UI language `en`, with a part holding the theory item A and an item X of a type with no registry entry, neither hidden
- **WHEN** A is selected, and in a second run X
- **THEN** in both runs the last row of the editor head is an unticked checkbox named "Hidden from students", after the buttons "Up", "Down", "Delete" and "Move" and before the form of A (X has none)
- **AND** the head and the row have no badge, the "How students see it" section of A has no line about hiding, and nothing but the page's loading requests is sent
- **AND** with no item selected, and while the selected item is still loading, there is no checkbox

#### Scenario: web-content-items/R23-S2 A draft has no checkbox until its first Save
- **GIVEN** an open draft of a type with no starting payload (R15-S1), filled so that it can be saved
- **WHEN** the draft is shown, and the teacher then presses "Save" and the create answers 201
- **THEN** while the item is a draft, also while its Save is held, its head has no checkbox and no badge and its row no badge
- **AND** after the answer the head has the checkbox, unticked, with no badge

#### Scenario: web-content-items/R23-S3 An item that is gone has no checkbox and no badge in its head
- **GIVEN** the hidden item B selected with unsaved changes at 80rem and wider, B deleted in another tab, and in a second run B not hidden
- **WHEN** the teacher presses "Save", the `PATCH` answers 404 `NOT_FOUND` and the editor shows the state of R8-S19
- **THEN** in both runs the head has no checkbox and no badge, and nothing in the pane can send a `teacher-only` request

#### Scenario: web-content-items/R23-S4 Ticking the checkbox hides the item
- **GIVEN** the part "Vocabulary" with the theory items "Hello, Anna" and "Goodbye", neither hidden, the first selected at 80rem and wider, UI language `en`
- **WHEN** the teacher ticks "Hidden from students" and the `PUT` answers 200 with `teacherOnly` true
- **THEN** exactly one request was sent: a `PUT` to the item's `teacher-only` path with no body
- **AND** the box is ticked, the editor head shows under its position line a badge with the text "Hidden from students", and the row shows the same badge on its own line under the type and the text
- **AND** the row's accessible name is "Theory, Hello, Anna, Hidden from students", and the row "Goodbye" is unchanged
- **AND** the "How students see it" section keeps its box and adds the line "Students do not see this item while it is hidden."
- **AND** the page's hidden status says "The item is hidden from students.", the page moves no focus (a box pressed by keyboard keeps it), and the part's count still reads "2 items"
- **AND** when "Goodbye" is then chosen and hidden too, the status is empty as soon as the box is pressed and says the sentence again after the answer

#### Scenario: web-content-items/R23-S5 Unticking the checkbox shows the item again
- **GIVEN** the hidden theory item "Hello, Anna" selected, so its box is ticked
- **WHEN** the teacher unticks it and the `DELETE` answers 200 with `teacherOnly` false
- **THEN** exactly one request was sent: a `DELETE` to the item's `teacher-only` path with no body
- **AND** the box is unticked, the badges of the head and the row and the line under "How students see it" are gone, and the row's accessible name is "Theory, Hello, Anna"
- **AND** the page's hidden status says "The item is no longer hidden." and the page moves no focus (a box pressed by keyboard keeps it)

#### Scenario: web-content-items/R23-S6 An item that is already hidden is marked when the page loads
- **GIVEN** a part whose items answer holds the hidden theory item "Hello, Anna", the theory item "Goodbye" that is not hidden, and a hidden item of a type with no registry entry and no `text`
- **WHEN** the teacher opens the lesson page with `?item` naming the first
- **THEN** the rows of the two hidden items show the badge and have the accessible names "Theory, Hello, Anna, Hidden from students" and "Other, Hidden from students", and the row "Goodbye" has no badge
- **AND** the box of the selected item is ticked, its head shows the badge and "How students see it" the line of R23-S4, with no `PUT` or `DELETE` sent

#### Scenario: web-content-items/R23-S7 While the call runs the box shows the request and the marker the confirmed state
- **GIVEN** a selected item that is not hidden, with its `PUT` held, and in a second run a hidden item with its `DELETE` held
- **WHEN** the teacher presses the checkbox
- **THEN** the box shows the requested state (ticked in the first run, unticked in the second), "Saving…" stands beside it, and the box is not disabled; when it was pressed by keyboard it keeps focus
- **AND** the checkbox's accessible name stays "Hidden from students", "Saving…" not being part of it
- **AND** the badges of the head and the row and the line under "How students see it" still show the state before the press
- **AND** when the answer arrives "Saving…" goes and they show the state of the answer

#### Scenario: web-content-items/R23-S8 A second press while the call runs sends nothing
- **GIVEN** a selected item that is not hidden and its `PUT` held, and in a second run a hidden item and its `DELETE` held
- **WHEN** the teacher presses the checkbox twice in quick succession and then once more
- **THEN** exactly one request has been sent, and the box still shows the state the first press asked for
- **AND** after the answer the box, the badges and the row show the answered state and no further request follows

#### Scenario: web-content-items/R23-S9 Other item and part requests are ignored while the call runs
- **GIVEN** a selected item with a typed change in "Title" and its `PUT` held
- **WHEN** the teacher presses "Save", presses Enter in "Title", presses "Up", "Down", "Delete" and "Move" of the editor head, "Add item", "Add part", "Up", "Rename" and "Delete" of a part head, and "Select"
- **THEN** no further request is sent, no dialog and no picker opens and select mode is not entered
- **AND** the typed title stays with the note "Unsaved changes", and "Save" does not show its busy state
- **AND** after the answer "Save" sends its `PATCH`

#### Scenario: web-content-items/R23-S10 A press while another request runs sends nothing
- **GIVEN** the lesson page at 80rem and wider with an item selected, and, one per run, a held request: its Save, its move "Down", the items request after the delete of another item (the teacher having then chosen this one), the items request after "Move" took it to another part, a create picked in "Add item", a part move, and the "Try again" of another part's items
- **WHEN** the teacher presses the checkbox of the selected item
- **THEN** no `PUT` or `DELETE` of `teacher-only` is sent, the box keeps its state and no "Saving…" is shown beside it
- **AND** after the held request has answered, a press sends one request

#### Scenario: web-content-items/R23-S11 Success keeps unsaved title and text and does not send them
- **GIVEN** a theory item at version 1 with a title and a text typed and not saved; in a second run the footer banner of a failed Save shown; in a third the conflict banner of R8-S15 shown
- **WHEN** the teacher ticks the checkbox and the `PUT` answers 200
- **THEN** the `PUT` had no body, the typed title and text stay, the note reads "Unsaved changes", the head and the row show the saved title and text with the badge, and the banner of the second and third runs stays
- **AND** in the first run "Save" then sends a `PATCH` with `version` 1 and the typed title and text, and no `teacherOnly`; it answers 200, "Changes saved." is announced and the item keeps its badge

#### Scenario: web-content-items/R23-S12 A failure keeps unsaved title and text
- **GIVEN** a theory item with a title and a text typed and not saved, not hidden
- **WHEN** the teacher ticks the checkbox, the `PUT` answers 500 and the list requested after it holds the item unchanged
- **THEN** the typed title and text stay with the note "Unsaved changes", and nothing of them was sent
- **AND** the next "Save" sends the `PATCH` with the version the draft was based on and answers 200

#### Scenario: web-content-items/R23-S13 An item in a homework cannot be hidden
- **GIVEN** a selected item that is in a homework not yet completed, so the `PUT` answers 409 `ITEM_IN_HOMEWORK`, UI language `en`
- **WHEN** the teacher ticks the checkbox
- **THEN** an alert "This item is in a homework that is not completed, so it cannot be hidden. You can hide it once the homework is completed." is shown directly under the checkbox, and the checkbox is described by it (`aria-describedby`)
- **AND** the box is unticked, the page moves no focus (a box pressed by keyboard keeps it), no badge is shown, nothing is announced and no items list is requested
- **AND** in one further run a second press removes the alert as it sends its `PUT`; in another, choosing another item and then this one again shows no alert

#### Scenario: web-content-items/R23-S14 The head shows one alert, of the latest press
- **GIVEN** the item of R23-S13 with its alert shown, between two other items; in a second run the alert of a failed move (R3-S11) shown
- **WHEN** the teacher presses "Down" in the first run, and the checkbox in the second
- **THEN** in each run the earlier alert is gone as soon as the press is made, also before the new request answers

#### Scenario: web-content-items/R23-S15 A server error or a lost connection, and the item is unchanged
- **GIVEN** a selected item that is not hidden whose `PUT` answers 500, in a second run whose `PUT` fails with no answer, and in a third a hidden item whose `DELETE` answers 500, and the items list of the part, held, then holding the item as before
- **WHEN** the teacher presses the checkbox
- **THEN** after the failure the part's items are requested once, and "Saving…" stays while that request is held
- **AND** after it answers, the box shows the listed state, an alert "Something went wrong. Please try again." is shown directly under the checkbox, the badges are as before the press, nothing is announced and the page moves no focus (a box pressed by keyboard keeps it)

#### Scenario: web-content-items/R23-S16 A failed answer whose change did happen counts as a success
- **GIVEN** a selected item that is not hidden whose `PUT` fails with no answer, and in a second run a hidden item whose `DELETE` answers 500, and the items list then holding the item in the requested state
- **WHEN** the teacher presses the checkbox and the list answers
- **THEN** the box, the badges and the row show the requested state, the page's hidden status says "The item is hidden from students." (in the second run "The item is no longer hidden."), and no alert is shown

#### Scenario: web-content-items/R23-S17 The list after a failure fails too
- **GIVEN** a selected item that is not hidden, its `PUT` answering 500 and the items list after it answering 500, and in a second run the same for a hidden item and its `DELETE`
- **WHEN** the teacher presses the checkbox
- **THEN** the box returns to the last confirmed state, the badges are as before, and the alert "Something went wrong. Please try again." is shown under the checkbox
- **AND** the part's rows stay, with the alert "The items could not be loaded." and "Try again" above them (R3-S12)

#### Scenario: web-content-items/R23-S18 The list after a failure no longer holds the item
- **GIVEN** the items A, B and C, B selected and deleted in another tab, its `PUT` answering 500: in the first run with unsaved changes and in the second with none the items list no longer holds it, and in a third run, with no unsaved changes, the items list answers 404 and the parts list no longer holds the part
- **WHEN** the teacher ticks the checkbox and the answers arrive
- **THEN** in the first two runs exactly one items request of the part was sent, the row of B is removed with the alert "This item no longer exists. The list has been updated." above the rows, and no alert of the checkbox is shown
- **AND** in the first run the editor shows the state of R8-S19 with the typed text kept, no checkbox and focus on "Close item"
- **AND** in the second run `?item` is removed, the editor pane shows the prompt of R1-S18 and focus is on the row of C, the next row (else the previous row, else "Add item")
- **AND** in the third run the part leaves with "This part no longer exists. The list has been updated." and focus on the next part's head, as R3-S28 says

#### Scenario: web-content-items/R23-S19 The session ends during the call
- **GIVEN** a logged-in teacher with an item selected
- **WHEN** the `PUT` or the `DELETE` answers 401, one per run
- **THEN** the session-ended flow of web-auth R6 runs and the login page is shown, with no error text of the checkbox and no items request

#### Scenario: web-content-items/R23-S20 A refused call returns the box
- **GIVEN** a selected item that is not hidden, the `PUT` answering 403 `FORBIDDEN`, and the check of who is logged in answering the same teacher
- **WHEN** the teacher ticks the checkbox
- **THEN** once that check has answered, the box is unticked, the alert "Something went wrong. Please try again." is shown under it, and no items list is requested

#### Scenario: web-content-items/R23-S21 The item no longer exists
- **GIVEN** the selected item B of the items A, B, C, with no unsaved changes, already deleted in another tab, and in a second run B hidden
- **WHEN** the teacher presses the checkbox and the call answers 404 `NOT_FOUND`
- **THEN** the alert "This item no longer exists. The list has been updated." is shown above the rows of the part, the row of B is removed, `?item` is removed, the pane shows the prompt of R1-S18 and the items are requested again, as R3-S13 says
- **AND** focus is on the row of C, the next row (else the previous row, else "Add item")

#### Scenario: web-content-items/R23-S22 The item with unsaved changes no longer exists
- **GIVEN** the selected item B with unsaved changes, deleted in another tab
- **WHEN** the teacher ticks the checkbox and the `PUT` answers 404 `NOT_FOUND`
- **THEN** the editor shows the state of R8-S19: the typed title and text are kept, "Close item" has focus, `?item` still names B, and the head has no checkbox
- **AND** the row of B is removed with the alert of R3-S13 above the rows, as after a move (R3-S13)

#### Scenario: web-content-items/R23-S23 The part of the item no longer exists
- **GIVEN** an item of the part "Words" selected with no unsaved changes, "Words" deleted in another tab, so the `PUT` and the items request of "Words" after it answer 404; in a second run the whole lesson deleted, so the parts request answers 404 too
- **WHEN** the teacher ticks the checkbox
- **THEN** in the first run "Words" leaves the outline with "This part no longer exists. The list has been updated." and focus on the next part's head, as R3-S28 says
- **AND** in the second run the lesson not-found state of web-content-structure/R9-S6 is shown with focus on its `h1`

#### Scenario: web-content-items/R23-S24 A success for an item that was left only updates its row
- **GIVEN** the items A and B, neither with unsaved changes, A selected at 80rem and wider and its `PUT` held; in a second run the editor view of A at 360 CSS px, left for the outline with the back button while the `PUT` is held
- **WHEN** the teacher chooses B (first run) and the `PUT` then answers 200
- **THEN** in the first run B stays selected, its box unticked with no "Saving…", and a press on it while A's call still ran sent nothing
- **AND** in both runs the row of A gets its badge, nothing is announced and focus does not move

#### Scenario: web-content-items/R23-S25 A failure for an item that was left shows nothing
- **GIVEN** A selected with its `PUT` held, B chosen meanwhile, and A still in the part's list
- **WHEN** the `PUT` answers 409 `ITEM_IN_HOMEWORK`, in a second run 403 `FORBIDDEN` (the teacher still logged in), and in a third 500
- **THEN** in every run B stays selected and no alert of the checkbox is shown, for B or for A when A is chosen again
- **AND** only in the third run the part's items are requested again, and A's row shows the listed state

#### Scenario: web-content-items/R23-S26 A 404 for an item that was left removes its row and keeps the selection
- **GIVEN** A, already deleted in another tab, selected with its `PUT` held, and B chosen meanwhile
- **WHEN** the `PUT` answers 404 `NOT_FOUND`
- **THEN** the row of A is removed with the alert of R3-S13 above the rows and the items are requested again, B stays selected and focus stays on the row of B, as R3-S29 says

#### Scenario: web-content-items/R23-S27 Back on the item before the answer it is shown as if never left
- **GIVEN** the `PUT` of A held, B chosen, and then A chosen again
- **WHEN** the call then answers 200, and in a second run 409 `ITEM_IN_HOMEWORK`
- **THEN** before the answer the box of A is ticked with "Saving…" beside it
- **AND** after a 200 the badge is shown and "The item is hidden from students." is announced; after the 409 the box is unticked with the alert of R23-S13

#### Scenario: web-content-items/R23-S28 After the page is left or the lesson is gone the answer changes nothing
- **GIVEN** the `PUT` of an item held: in the first run the teacher leaves for the course page, and in the second the lesson is shown as not found because a parts list request, pressed "Try again" before the tick, answers 404
- **WHEN** the `PUT` then answers 500
- **THEN** in both runs no items list is requested and nothing is announced
- **AND** in the second run the not-found state and its focus stay

#### Scenario: web-content-items/R23-S29 A hidden item keeps its badge when it is moved or edited
- **GIVEN** the hidden item A with the items of the parts "Vocabulary" and "Dialogues" shown
- **WHEN** the teacher presses "Down", in a second run moves A to "Dialogues" with "Move", and in a third changes its title and presses "Save", each answering with `teacherOnly` true
- **THEN** in every run the row of A, in its new place, and the head show the badge, and the box is ticked

#### Scenario: web-content-items/R23-S30 A hidden item cannot be added to homework
- **GIVEN** a part with a hidden gap-fill item, a hidden theory item and a gap-fill item that is not hidden; in a second run a lesson whose only items are hidden
- **WHEN** the teacher enters select mode (web-homework R1) and presses the rows of the hidden items
- **THEN** their checkboxes are natively disabled and unticked, each row shows "Cannot be added: it is hidden from students." linked to its checkbox by `aria-describedby`, also the theory one, and no badge; their names stay "{type}, {text}"
- **AND** the count does not rise, the other item can be ticked, and in the second run the bar says "Nothing here can be added to homework."

#### Scenario: web-content-items/R23-S31 An item found hidden after it was ticked is left out
- **GIVEN** select mode with two gap-fill items ticked, "Selected: 2", in a part that shows the reload alert of R3-S12, and the first of them hidden in another tab
- **WHEN** the teacher presses that part's "Try again" and the list answers
- **THEN** the first row is disabled and unticked with the reason of R23-S30, and the count reads "Selected: 1"
- **AND** the dialog of "Add to homework" then sends the second item only

#### Scenario: web-content-items/R23-S32 A failure for a left item whose list no longer holds it removes its row
- **GIVEN** the items A, B and C, A selected with its `PUT` held, A deleted in another tab, and B chosen meanwhile
- **WHEN** the `PUT` answers 500 and the items list requested after it no longer holds A
- **THEN** exactly one items request of the part was sent, the row of A is removed with the alert "This item no longer exists. The list has been updated." above the rows, and no alert of the checkbox is shown
- **AND** B stays selected and focus stays on the row of B, as R3-S29 says

### Requirement: R24 Hiding an item in Russian, on phones and by keyboard
The checkbox, the badge and their messages SHALL be in English and Russian, fit a phone screen with no horizontal scroll, and be usable by keyboard alone.

#### Scenario: web-content-items/R24-S1 Every string is in Russian
- **GIVEN** the UI language `ru` and a theory item that is not hidden
- **WHEN** the teacher ticks the checkbox with the answer held and then answered, unticks it, meets a 409 `ITEM_IN_HOMEWORK` and a 500 whose list is unchanged, and then enters select mode with the item hidden
- **THEN** the checkbox and the badges read «Скрыт от учеников», the pending text «Сохранение…», the line under "How students see it" «Пока элемент скрыт, ученики его не видят.», and the row's name ends with «, Скрыт от учеников»
- **AND** the announcements are «Элемент скрыт от учеников.» and «Элемент больше не скрыт.», the alerts «Этот элемент входит в незавершённое домашнее задание, поэтому скрыть его нельзя. Его можно будет скрыть, когда задание будет завершено.» (U+00A0 after the first «в») and «Что-то пошло не так. Попробуйте ещё раз.», and the reason in select mode «Нельзя добавить: элемент скрыт от учеников.»

#### Scenario: web-content-items/R24-S2 A hidden item fits a phone
- **GIVEN** hidden items and one item that is not hidden, each with a 200-character title with no spaces and a long text, in `en` and in `ru`
- **WHEN** the outline, the editor view (also while the call is held and with the alert of R23-S13 on the item that is not hidden) and select mode are shown 360 and 320 CSS px wide
- **THEN** the page has no horizontal scroll, the badges and the label are shown in full inside their row or head and not clipped, the title and the texts wrap, the badges' words wrap when they do not fit, and no control overlaps another
- **AND** the row badge stands on its own line under the type and the text, no wider than that space
- **AND** the hit target of the checkbox is at least 24 by 24 CSS px

#### Scenario: web-content-items/R24-S3 The whole flow works by keyboard on a desktop
- **GIVEN** the lesson page at 80rem and wider with a theory item selected, UI language `en`
- **WHEN** the teacher tabs from "Move" of the editor head, presses Space, waits for the answer and presses Space again
- **THEN** one Tab from "Move" focuses the checkbox "Hidden from students" with the focus ring and the next Tab goes to "Title"
- **AND** the first Space sends the `PUT` and the second the `DELETE`, and focus stays on the checkbox while each call runs and after it
- **AND** after the first answer the item's row, reached by keyboard, has the accessible name ending with "Hidden from students"

#### Scenario: web-content-items/R24-S4 The whole flow works by keyboard on a phone
- **GIVEN** the editor view at 360 CSS px of a theory item, UI language `en`
- **WHEN** the teacher tabs through the head, presses Space on the checkbox, and after the answer goes back to the outline
- **THEN** the tab order in the head is "Delete", "Up", "Down", "Move", the checkbox, then "Title"
- **AND** focus stays on the checkbox through the call, and the item's row in the outline has the badge and the accessible name ending with "Hidden from students"

### Requirement: R25 The teacher sets the number of attempts and a hint of an item
The editor of a saved item of a registered type SHALL have the field "Hint for students (optional)", for an item checked automatically (web-item-test R7) also the select "Number of attempts", and one own button that saves the changed fields with `PUT` or `DELETE` on `.../items/{itemId}/attempts` and `/hint`; a failure keeps the typed value and shows at its field. These controls SHALL stand between the footer and the preview, whatever Tab list another capability gives.

#### Scenario: web-content-items/R25-S1 A type checked automatically has both fields
- **GIVEN** at 80rem and wider, UI language `en`, a saved item of each of the types gap-fill, dropdown, gap-fill-word-box, test (not unchecked), true-false, numeric, matching, reorder, sort and label-pictures, one per run
- **WHEN** the item is opened
- **THEN** in every run a separate form after the item form's footer and before "How students see it" holds the heading "Hint and attempts", the select "Number of attempts" with the options "No limit", "1" to "10" in this order and the help text "After the last attempt students see the correct answer. Students who have already used that many attempts cannot send another answer.", the textarea "Hint for students (optional)" (in the course's `lang`) with the help text "Up to 500 characters. Leave empty to remove the hint.", and the secondary button "Save hint and attempts"
- **AND** no request is sent and no note stands beside the button

#### Scenario: web-content-items/R25-S2 A type not checked automatically has only the hint
- **GIVEN** a saved item of each registered type that is not checked automatically, one per run: theory, image, audio, video, link, embed, free-text, voice-recording, photo-answer and every other such type (`wordlist` too, where it is registered)
- **WHEN** the item is opened
- **THEN** in every run the form holds the heading "Hint", the textarea "Hint for students (optional)" and the button "Save hint", and no select "Number of attempts"

#### Scenario: web-content-items/R25-S3 A type with no registry entry has neither field
- **GIVEN** an item of a type with no registry entry, holding a hint and a limit in the items answer
- **WHEN** the item is selected
- **THEN** the pane shows the head alone, with no hint field, no select and no button for them

#### Scenario: web-content-items/R25-S4 A draft has no fields until its first Save
- **GIVEN** an open draft of a type checked automatically, filled so that it can be saved, with its create held
- **WHEN** the draft is shown, the teacher presses "Save" and the create answers 201
- **THEN** while the item is a draft, also while its Save is held, there is no hint field, no select and no button for them
- **AND** after the answer the form is shown with "No limit" and an empty hint, and no note

#### Scenario: web-content-items/R25-S5 The fields show the stored values
- **GIVEN** gap-fill items whose list answer holds `maxAttempts` null and `hint` null, `maxAttempts` 1 and the hint "Look at the verb", and `maxAttempts` 10 and the hint «Вспомни падеж», one per run
- **WHEN** each is opened and its button pressed with nothing changed
- **THEN** the select shows "No limit", "1" and "10" and the textarea "", "Look at the verb" and «Вспомни падеж»
- **AND** no request is sent and no note appears

#### Scenario: web-content-items/R25-S6 A stored hint with CRLF or over 500 units is shown whole and is not unsaved
- **GIVEN** an item whose stored hint is "one\r\ntwo", and in a second run one whose stored hint is 501 `a`
- **WHEN** the item is opened, another row is pressed, the item is opened again, "3" is chosen and the button is pressed
- **THEN** the textarea holds both lines, or all 501 letters, the note is absent after opening and no "Discard changes?" dialog opens at the row press
- **AND** the press sends only the `PUT` of the limit, never the hint, and no error is shown at the hint

#### Scenario: web-content-items/R25-S7 A limit outside 1 to 10 or malformed is not changed by saving the hint
- **GIVEN** an item whose list answer holds `maxAttempts` 12, in a second run `maxAttempts` "3" (a string), in a third run 2.5
- **WHEN** the item is opened, a hint is typed and the button pressed
- **THEN** in the first run the select shows an extra option "12", selected, beside "No limit" and "1" to "10"; in the other runs it shows "No limit"
- **AND** in every run only the `PUT` of the hint is sent: no request names the limit
- **AND** in the first run choosing "3" and then "12" again leaves the limit unchanged, so it is not sent

#### Scenario: web-content-items/R25-S8 The controls stand between the footer and the preview for an item of another capability
- **GIVEN** at 80rem and wider a saved dropdown item with no unsaved changes
- **WHEN** the teacher moves focus to "Save" of the item and presses Tab
- **THEN** focus goes in turn to the select "Number of attempts", the textarea "Hint for students (optional)" and the button "Save hint and attempts" (the disabled "Discard" is skipped), and only then into the "How students see it" box

#### Scenario: web-content-items/R25-S9 Saving only the hint
- **GIVEN** a gap-fill item with no limit and no hint, UI language `en`, focus on "Save hint and attempts" after typing "Look at the verb"
- **WHEN** the teacher presses the button and the `PUT` answers 200 with the item holding the hint
- **THEN** exactly one request was sent: `PUT .../items/{itemId}/hint` with `{"text": "Look at the verb"}`
- **AND** the note beside the button reads "Saved" with the `check` icon, the page's hidden status says "Changes saved." once, and the button is enabled with focus on it
- **AND** the item's row, head and unchanged item form show the item of the answer, a title changed in another tab included, and pressing the button again sends nothing

#### Scenario: web-content-items/R25-S10 Saving only the limit
- **GIVEN** a gap-fill item with no limit and the hint "Look at the verb"
- **WHEN** the teacher chooses "3", presses the button and the `PUT` answers 200
- **THEN** exactly one request was sent: `PUT .../items/{itemId}/attempts` with `{"maxAttempts": 3}`, the note reads "Saved" and "Changes saved." is announced

#### Scenario: web-content-items/R25-S11 Saving both sends the limit first and then the hint
- **GIVEN** a gap-fill item with no limit and no hint, "3" chosen and "Look" typed, the `PUT` of the limit held
- **WHEN** the teacher presses the button and both calls then answer 200
- **THEN** while the first call is held only `PUT .../attempts` with `{"maxAttempts": 3}` has been sent; after its answer `PUT .../hint` with `{"text": "Look"}` is sent
- **AND** after the second answer the select shows "3", the textarea "Look", the note reads "Saved" and "Changes saved." is announced once, not once per call

#### Scenario: web-content-items/R25-S12 Nothing changed sends nothing
- **GIVEN** a gap-fill item with the limit 3 and the hint "Look", and no note beside the button
- **WHEN** the teacher presses the button; then types "!" and deletes it, chooses "5" and then "3", and presses the button again
- **THEN** no request is sent either time and nothing is announced
- **AND** after the values are back the note is absent again

#### Scenario: web-content-items/R25-S13 Clearing the hint and a blank hint
- **GIVEN** a theory item with the stored hint "Look"; in a second run the same; in a third run a theory item with no hint
- **WHEN** the teacher empties the textarea (first run), or replaces its text by spaces, a line break and U+00A0 (second run), or types those into the empty textarea (third run), and presses "Save hint"
- **THEN** in the first two runs one `DELETE .../hint` with no body is sent and after its 200 the textarea is empty and the note reads "Saved"
- **AND** in the third run, typed key by key, the textarea keeps what was typed, nothing is sent, no note appears and leaving the item asks nothing
- **AND** in a fourth run like the third, a letter is then typed before the press: the textarea holds the blanks followed by the letter, and `PUT .../hint` sends exactly that text

#### Scenario: web-content-items/R25-S14 "No limit" removes the limit
- **GIVEN** a gap-fill item with the limit 3
- **WHEN** the teacher chooses "No limit" and presses the button
- **THEN** exactly one request is sent: `DELETE .../attempts` with no body, and after its 200 the select shows "No limit" and the note reads "Saved"

#### Scenario: web-content-items/R25-S15 The hint is sent exactly as typed
- **GIVEN** an item with no hint; in one run a text with two spaces at each end, two line breaks and an emoji; in a second run the single character U+200B; in a third run «Ёж: смотри на окончание»
- **WHEN** the teacher presses the button
- **THEN** in every run `PUT .../hint` is sent with `text` equal to the typed text, nothing trimmed, replaced or escaped by the page

#### Scenario: web-content-items/R25-S16 The hint holds at most 500 UTF-16 units
- **GIVEN** a gap-fill item with no hint and no limit, UI language `en`; in one run a hint of 250 emoji (500 units), in a second run the same followed by "a" (501 units) with "3" chosen
- **WHEN** the teacher presses the button
- **THEN** in the first run the hint is sent whole
- **AND** in the second run no request is sent at all, the limit's included, "The hint is longer than 500 characters. Shorten it." is shown under the textarea, which is marked invalid and takes focus, and both typed values stay, unsaved
- **AND** the textarea has no `maxlength`, so a pasted text is never cut

#### Scenario: web-content-items/R25-S17 A hint the backend refuses for its characters
- **GIVEN** a hint holding U+0000, and in a second run a lone surrogate U+D800
- **WHEN** the teacher presses the button and the `PUT` answers 400 `VALIDATION_FAILED` with `[{"field": "text", "code": "INVALID_FORMAT"}]`
- **THEN** the text was sent as typed, "This value is not valid. Check it." is shown under the textarea, which takes focus, and the typed text stays, unsaved

#### Scenario: web-content-items/R25-S18 The note beside the button
- **GIVEN** an opened gap-fill item with nothing changed
- **WHEN** the teacher types a hint, saves it with a 200, then types one more letter, deletes it, and opens another item and comes back
- **THEN** the note is absent at first, reads "Unsaved changes" after typing, "Saved" after the save, "Unsaved changes" after the letter, is absent after the letter is deleted, and is absent after coming back
- **AND** the note is not a live region, and the item form's own note does not change

#### Scenario: web-content-items/R25-S19 The button while the save runs
- **GIVEN** a changed hint and limit with the first `PUT` held
- **WHEN** the teacher presses the button, presses it again and submits the form once more by script
- **THEN** the button reads "Saving…" with `aria-busy="true"`, is natively disabled and keeps its width, the note keeps "Unsaved changes", the select and the textarea stay enabled and editable, and nothing is announced
- **AND** exactly one request has been sent

#### Scenario: web-content-items/R25-S20 A value changed while the save runs stays unsaved
- **GIVEN** "3" chosen and "Look" typed, the button pressed and the `PUT` of the limit held
- **WHEN** the teacher chooses "5" and types "!" at the end of the hint, and both calls answer 200
- **THEN** the calls carried 3 and "Look", the values at the press, although the hint's call started after the change
- **AND** the select shows "5" and the textarea "Look!", the note reads "Unsaved changes", nothing is announced as saved, and the next press sends 5 and "Look!"

#### Scenario: web-content-items/R25-S21 The limit is refused and the hint is saved
- **GIVEN** "3" chosen and "Look" typed on an item with neither, focus on the button
- **WHEN** the teacher presses it, the `PUT` of the limit answers 400 `VALIDATION_FAILED` with `[{"field": "maxAttempts", "code": "INVALID_FORMAT"}]` and the `PUT` of the hint 200
- **THEN** both calls were sent; "This value is not valid. Check it." is shown under the select, which takes focus and keeps "3"; the hint is saved
- **AND** the note reads "Unsaved changes", "Changes saved." is not announced, the hidden status says the error's text, and the next press sends only the limit

#### Scenario: web-content-items/R25-S22 The limit is saved and the hint is refused
- **GIVEN** the same values
- **WHEN** the `PUT` of the limit answers 200 and the `PUT` of the hint 400 with `[{"field": "text", "code": "TOO_LONG"}]`
- **THEN** the select shows the saved "3"; "The hint is longer than 500 characters. Shorten it." is shown under the textarea, which takes focus and keeps "Look"
- **AND** the note reads "Unsaved changes", nothing is announced as saved, and the next press sends only the hint

#### Scenario: web-content-items/R25-S23 Both calls fail
- **GIVEN** the same values
- **WHEN** both calls answer 429 `RATE_LIMITED`
- **THEN** "Something went wrong. Please try again." is shown under both fields, focus is on the select, both values stay, the note reads "Unsaved changes" and no list request is sent
- **AND** the next press removes both errors as it starts and sends both calls again

#### Scenario: web-content-items/R25-S24 A limit refused because the frontend's flag is wrong
- **GIVEN** a type the registry marks as checked automatically and the backend does not, and "3" chosen
- **WHEN** the `PUT` answers 400 `VALIDATION_FAILED` with `[{"field": "maxAttempts", "code": "INVALID_FORMAT"}]`
- **THEN** "This value is not valid. Check it." is shown under the select, "3" stays and no banner is shown

#### Scenario: web-content-items/R25-S25 The session ends during the save
- **GIVEN** a changed limit and hint
- **WHEN** the `PUT` of the limit answers 401
- **THEN** the session-ended flow of web-auth R6 runs, the hint is not sent and no field error is shown

#### Scenario: web-content-items/R25-S26 A forbidden or rate-limited save
- **GIVEN** a changed limit and hint
- **WHEN** the `PUT` of the limit answers 403, in a second run 403 `CSRF_INVALID`, and the page is still shown, and the `PUT` of the hint answers 200
- **THEN** the hint is still sent, "Something went wrong. Please try again." is shown under the select, the chosen limit stays unsaved and no list request is sent

#### Scenario: web-content-items/R25-S27 A lost or unreadable answer and the list holds the sent value
- **GIVEN** a changed limit, and in a second run a changed hint, in a third run a hint being removed
- **WHEN** the call fails with a network error, in further runs with 500, or with a 200 whose body is cut JSON or is no item, and the part's list, requested once after the last call, holds the sent value (null for the removal)
- **THEN** the field counts as saved: no error, the note reads "Saved" and "Changes saved." is announced
- **AND** the list request is made under the item guard, the button reading "Saving…" until it answers

#### Scenario: web-content-items/R25-S28 A lost answer and the list holds another value
- **GIVEN** an item with the limit 3, "5" chosen
- **WHEN** the `PUT` answers 500 and the list then holds `maxAttempts` 3, in a second run 7
- **THEN** the select keeps "5", "Something went wrong. Please try again." is shown under it, and the note reads "Unsaved changes"
- **AND** choosing the listed value (3, or 7 in the second run) makes the note absent and leaving asks nothing; choosing any other value sends it on the next press

#### Scenario: web-content-items/R25-S29 A lost answer and a list that fails leaves the outcome unknown
- **GIVEN** an item with the limit 3 and no hint, "5" chosen
- **WHEN** the `PUT` fails with a network error and the list request fails too
- **THEN** the generic error is shown under the select, the part shows "The items could not be loaded." with "Try again", and the note reads "Unsaved changes"
- **AND** choosing "3" again keeps the note and the leave question, and a press sends `{"maxAttempts": 3}`
- **AND** in a further run "Try again" answers with the item holding 3 while "3" is chosen: the field is then saved, the note is absent and a press sends nothing

#### Scenario: web-content-items/R25-S30 The list read after a lost answer no longer holds the item
- **GIVEN** a changed hint
- **WHEN** the `PUT` answers 500 and the list of the part no longer holds the item
- **THEN** the alert "This item no longer exists. The list has been updated." stands above the rows, and the editor shows the state of web-content-items/R8-S19 with the typed hint kept and focus on "Close item"

#### Scenario: web-content-items/R25-S31 A request that never answers
- **GIVEN** a changed hint with the `PUT` held for good
- **WHEN** the teacher presses the button and then another row
- **THEN** the button stays "Saving…" with no time limit of its own, the textarea stays editable, and the row press opens "Discard changes?"

#### Scenario: web-content-items/R25-S32 Focus after the answer
- **GIVEN** a changed limit and hint with the calls held, in one run pressed by keyboard, in a second run with the teacher then moving focus into the Title field
- **WHEN** the calls answer 200, and in further runs one of them fails
- **THEN** after success focus is on the button in the first run and stays in the Title field in the second
- **AND** after a failure focus goes to the first field with an error when it was still on the button or lost, and stays in the Title field otherwise

#### Scenario: web-content-items/R25-S33 A limit below the attempts already used is accepted with no warning
- **GIVEN** an item with no limit for which a student has used 4 attempts
- **WHEN** the teacher chooses "2", presses the button and the `PUT` answers 200
- **THEN** the note reads "Saved" and no warning or dialog is shown; the only word about used attempts is the select's help text

#### Scenario: web-content-items/R25-S34 A 404 or 401 around the list read
- **GIVEN** a changed limit and hint, the `PUT` of the limit answering 500
- **WHEN** in one run the `PUT` of the hint answers 200 and the part's list 404 `NOT_FOUND`, the part being deleted; in a second run the `PUT` of the hint answers 404 `NOT_FOUND`; in a third run 401
- **THEN** in the first run the parts are read again and the editor stays in the gone state of web-content-items/R33-S14 with the typed limit kept
- **AND** in the second run no list is requested, and the editor shows the state of web-content-items/R8-S19 with the typed values kept and no field error
- **AND** in the third run no list is requested and the session-ended flow of web-auth R6 runs

### Requirement: R33 Unsaved attempts and hint are not lost
Unsaved attempts or hint SHALL count as unsaved changes of the item: each way out that asks about the item form SHALL ask about them too, an item found gone SHALL keep them, and "Discard" and "Load saved version" SHALL leave them alone. Their save and the other item requests SHALL exclude each other. An answer for an item left meanwhile SHALL update only its row, and no answer SHALL overwrite a typed value. A limit hidden by web-item-test R7 is exempt.

#### Scenario: web-content-items/R33-S1 Each way out asks, and the answer covers both forms
- **GIVEN** an item B open with only a typed hint unsaved, and in a second run with its title changed too
- **WHEN** the teacher, one per run, presses another row, the phone title bar's back button (360 CSS px), the "Preview" link, the "Open lesson" link of the status of an earlier move, "Select", a rail link, "Profile" or "Log out" of the profile menu, or a tree link of another lesson; activates "Keep editing", does the same again and activates "Discard changes"
- **THEN** each press first opens one "Discard changes?" dialog (web-content-items/R8-S10), and "Keep editing" closes it with the typed hint, limit and title kept
- **AND** "Discard changes" does what the press does in web-content-items/R8-S22 to R8-S37, and B opened again shows its stored limit, hint and title with no note

#### Scenario: web-content-items/R33-S2 "Move", "Add item" and a draft pick drop the typed settings on confirm
- **GIVEN** B open with a typed hint and a chosen limit unsaved; in the first two runs its hint was saved once before and a press has just been refused for both, so each field shows its error
- **WHEN** the teacher presses "Move" of the head, in a second run "Add item" of a part, in a third run picks a type with no starting payload in a picker that was open before the values were typed; and confirms "Discard changes"
- **THEN** in every run the dialog opens first, and after the confirm the Move dialog, the picker or the new draft opens as web-content-items says
- **AND** in the first two runs B stays open and shows its stored limit and hint with no error and no note, also after the Move dialog is closed or B is moved to another part of the lesson

#### Scenario: web-content-items/R33-S3 A create that answers while the teacher types leaves the item open
- **GIVEN** a create of another item held, and then a hint typed in the open item B
- **WHEN** the create answers 201
- **THEN** B stays open with the typed hint, and the new item is in its part

#### Scenario: web-content-items/R33-S4 Closing or reloading the tab
- **GIVEN** B with only a chosen limit unsaved, and in a second run B with nothing unsaved after a settings save
- **WHEN** the browser tab is closed or reloaded
- **THEN** in the first run the page cancels the `beforeunload` event and shows no dialog of its own; in the second nothing is asked

#### Scenario: web-content-items/R33-S5 Delete asks nothing about the settings
- **GIVEN** B with a typed hint unsaved
- **WHEN** the teacher presses "Delete" and confirms "Delete item", and in a second run deletes B's part through its dialog
- **THEN** only the delete dialog opens, and the typed hint goes with the item or part with no further question

#### Scenario: web-content-items/R33-S6 "Discard" and "Load saved version" leave the settings alone
- **GIVEN** B with a changed title and a typed hint; in a second run the conflict of web-content-items/R8-S15 with a typed hint
- **WHEN** the teacher presses "Discard" and confirms, and in the second run "Load saved version" and confirms
- **THEN** the title and text return to the saved ones and the typed hint stays with "Unsaved changes" beside its button
- **AND** with only the hint typed, the item's "Discard" is disabled

#### Scenario: web-content-items/R33-S7 The item's Save keeps the typed settings
- **GIVEN** B at the version 3 with a changed title, a chosen limit and a typed hint
- **WHEN** the teacher presses the item's "Save" and the `PATCH` answers 200 with the version 4
- **THEN** the `PATCH` carried only the version, title and payload, the chosen limit and typed hint stay unsaved, and a press of the settings button sends both
- **AND** the next item Save sends `"version": 4`

#### Scenario: web-content-items/R33-S8 A settings save keeps the unsaved item form and its version
- **GIVEN** B at the version 3 with a changed title and a typed hint; in a second run B saved in another tab meanwhile, so the answer of the settings save holds the version 4 and the title "Welcome"
- **WHEN** the teacher presses the settings button and it answers 200
- **THEN** the Title field keeps the typed title and the item's note "Unsaved changes", while the row and head show the item of the answer
- **AND** the next item Save sends `"version": 3`, so in the second run it answers 409 and the conflict of web-content-items/R8-S15 follows

#### Scenario: web-content-items/R33-S9 While the settings are being saved other item requests are ignored
- **GIVEN** B with unsaved title and hint and the `PUT` of the hint held
- **WHEN** the teacher presses the item's "Save", the checkbox "Hidden from students", "Up", "Down", "Delete", "Move", "Add item", "Select" and "Rename" of a part head
- **THEN** no further request is sent, no dialog or picker opens, the checkbox keeps its state, the buttons are not disabled by this, and the typed values stay unsaved
- **AND** after the answer the same presses act again

#### Scenario: web-content-items/R33-S10 The settings button is ignored while another request holds the page
- **GIVEN** B with a typed hint, and in one run the item's Save held, in a second run the checkbox call held, in a third run a move held
- **WHEN** the teacher presses the settings button
- **THEN** no `hint` or `attempts` request is sent, nothing on the form changes, and the typed hint stays unsaved
- **AND** after the held request answers, a press sends the hint

#### Scenario: web-content-items/R33-S11 A version conflict open while the settings are saved
- **GIVEN** the conflict of web-content-items/R8-S15, its list request answered, and a typed hint
- **WHEN** the teacher saves the hint with a 200 and then presses "Save again"
- **THEN** the conflict banner and the typed title and text stay through the settings save, the hint is saved, and "Save again" sends the version the banner holds

#### Scenario: web-content-items/R33-S12 The settings save finds the open item deleted
- **GIVEN** B with a chosen limit and a typed hint, B deleted in another tab
- **WHEN** the teacher presses the settings button and the `PUT` of the limit answers 404 `NOT_FOUND`
- **THEN** the hint is not sent, and the editor shows the state of web-content-items/R8-S19: its banner, focus on "Close item", the row kept
- **AND** the select and textarea keep the typed values, with no settings button and no settings note, leaving asks "Discard changes?", and "Close item" asks nothing

#### Scenario: web-content-items/R33-S13 The settings save of an item left finds it deleted
- **GIVEN** the save of B's hint held, B deleted in another tab, and the teacher having discarded to the row C
- **WHEN** the `PUT` answers 404
- **THEN** B's row leaves as web-content-items/R8-S35 and R8-S38 say, with no banner and no announcement, and C stays open unchanged

#### Scenario: web-content-items/R33-S14 An item found gone elsewhere keeps settings that are unsaved alone
- **GIVEN** B with only a typed hint unsaved and B deleted in another tab, and in a fourth run B's part deleted
- **WHEN** the page learns it from a list reload, in a second run from the 404 of the checkbox, in a third run from the 404 of "Up", in a fourth run from the part being found gone
- **THEN** in every run the editor stays in the state of web-content-items/R8-S19 with the typed hint kept and focus on "Close item"

#### Scenario: web-content-items/R33-S15 A late answer only updates the row and the second call is not sent
- **GIVEN** B with a changed limit and hint, the `PUT` of the limit held, and the teacher having confirmed "Discard changes" to open C
- **WHEN** the `PUT` answers 200, in a second run 500, in a third run after the teacher left the lesson page
- **THEN** in every run the hint is not sent, C's fields show C's stored values, and no error, note, announcement or focus move follows
- **AND** in the first run B's row is updated and B opened again shows the new limit and the stored hint; in the second the part's list is still read; in the third the answer changes nothing

#### Scenario: web-content-items/R33-S16 Coming back to the same item before the answer
- **GIVEN** the save of B's limit held, the teacher having discarded to C and then opened B again
- **WHEN** the `PUT` answers 200
- **THEN** B's fields, showing the stored values until then with the button reading "Saving…", show the saved limit, no "Saved" note appears, nothing is announced, and the hint of the old press is not sent
- **AND** a value typed in B before the answer is not overwritten

#### Scenario: web-content-items/R33-S17 A new list updates clean fields and leaves typed ones
- **GIVEN** B open, its limit and hint changed in another tab, and in a second run with a hint typed here first
- **WHEN** the part's list is read again (after "Down", or "Try again")
- **THEN** in the first run the fields show the listed values with no note; in the second the textarea keeps the typed hint as unsaved, and the untouched select shows the listed limit

#### Scenario: web-content-items/R33-S18 The layout switch and the UI language keep the typed values
- **GIVEN** a chosen limit and a typed hint unsaved, focus in the textarea with three letters selected, at 1100 CSS px
- **WHEN** the window is narrowed to 1000 CSS px and widened again, and the UI language is changed to `ru`
- **THEN** after each step the values are kept and still unsaved, and nothing is sent
- **AND** across the width switch focus and the selection stay in the textarea

#### Scenario: web-content-items/R33-S19 "Up" and "Down" keep the typed values
- **GIVEN** a chosen limit and a typed hint unsaved
- **WHEN** the teacher presses "Down" and then "Up", each answering 200
- **THEN** no dialog opens and both values stay, unsaved

### Requirement: R32 The preview box shows the attempt line and the hint button
Under the type's view the "How students see it" box of a saved item SHALL show "Attempt 1 of N" when the item is checked automatically (web-item-test R7) and a limit is chosen, and the button "Show hint" when the typed hint is not blank; pressing it SHALL show the hint in its place. Both SHALL follow the typed values, saved or not, and the box SHALL send nothing.

#### Scenario: web-content-items/R32-S1 The attempt line follows the chosen limit
- **GIVEN** a saved gap-fill item with no limit, UI language `en`
- **WHEN** the teacher chooses "3", then "5", then "No limit", without saving
- **THEN** the box shows under the view "Attempt 1 of 3", then "Attempt 1 of 5", then no attempt line, and no request is sent
- **AND** an item with a stored limit 2 shows "Attempt 1 of 2" when opened

#### Scenario: web-content-items/R32-S2 A type not checked automatically has no attempt line
- **GIVEN** a theory item whose list answer holds `maxAttempts` 3 and the hint "Look"
- **WHEN** it is opened
- **THEN** the box holds "Show hint" and no attempt line

#### Scenario: web-content-items/R32-S3 A blank hint gives no button
- **GIVEN** an item with no hint
- **WHEN** the teacher types spaces, line breaks and U+00A0, and then a letter
- **THEN** the box has no "Show hint" until the letter is typed, and has it then, with no request

#### Scenario: web-content-items/R32-S4 Pressing "Show hint" shows the text and moves focus to it
- **GIVEN** an item with the typed, unsaved hint "Look at the verb"
- **WHEN** the teacher presses "Show hint" in the box
- **THEN** the button is gone, "Look at the verb" stands in its place as plain text, focus is on that text, and no request is sent

#### Scenario: web-content-items/R32-S5 The shown hint follows the field
- **GIVEN** the hint shown by R32-S4
- **WHEN** the teacher adds "!" to the hint, then empties the field, then types "New"
- **THEN** the box shows "Look at the verb!", then neither text nor button, then the button "Show hint" with the text not shown

#### Scenario: web-content-items/R32-S6 Another item starts with the button
- **GIVEN** the hint of B shown
- **WHEN** the teacher opens C, which has a hint, and then B again
- **THEN** both show "Show hint" and no hint text

#### Scenario: web-content-items/R32-S7 The line and button are UI text and the hint is content
- **GIVEN** a course in `en` and the UI in `ru`, and in a second run a course in `ru` and the UI in `en`, with a limit 3 and a hint
- **WHEN** the box is shown and "Show hint" pressed
- **THEN** «Попытка 1 из 3» and «Показать подсказку» (in the second run "Attempt 1 of 3" and "Show hint") carry the UI language's `lang`, and the hint text is in the course's `lang`

#### Scenario: web-content-items/R32-S8 Line breaks are kept and long words wrap
- **GIVEN** at 360 CSS px a hint of two lines, the second a 300-letter word, holding `**x**`
- **WHEN** the teacher presses "Show hint"
- **THEN** the two lines stand apart, the word wraps inside the box, the asterisks are shown as typed, and the page has no horizontal scroll

#### Scenario: web-content-items/R32-S9 The lesson preview page is unchanged
- **GIVEN** a lesson whose items have limits and hints
- **WHEN** the teacher opens the lesson preview page (web-content-items/R22)
- **THEN** it shows no attempt line, no "Show hint" and no hint text

### Requirement: R29 The attempts and hint fields in Russian, on phones and by keyboard
The attempts and hint texts SHALL exist in English and Russian. The fields SHALL fit from 360 CSS px without horizontal scroll, work by keyboard and tie each error to its field. The editor's two save buttons SHALL have different names, the item form's sticky footer SHALL NOT cover the new fields, and nothing under the pointer SHALL move when the note beside the button comes or goes.

#### Scenario: web-content-items/R29-S1 The texts in Russian
- **GIVEN** the UI language `ru`
- **WHEN** an auto-checked item and a theory item are opened, a limit and hint are changed, saved, the hint made too long, and the box's button pressed
- **THEN** the headings read «Подсказка и попытки» and «Подсказка», the fields «Число попыток» with «Без ограничения» and «Подсказка для учеников (необязательно)», the help texts «После последней попытки ученики видят правильный ответ. Кто уже использовал столько попыток, не сможет отправить ответ снова.» and «До 500 символов. Пустое поле удаляет подсказку.», the buttons «Сохранить подсказку и попытки», «Сохранить подсказку» and «Показать подсказку», the line «Попытка 1 из 3», the error «Подсказка длиннее 500 символов. Сократите её.», the notes «Есть несохранённые изменения» and «Сохранено», and the announcement «Изменения сохранены.»
- **AND** U+00A0 joins «не» to «сможет», «500» to «символов», «и» to «попытки» and «из» to the number

#### Scenario: web-content-items/R29-S2 At 360 CSS px, with wider text
- **GIVEN** the editor view at 360 CSS px of an auto-checked item with a long hint, `en` and `ru`, with the letter spacing widened
- **WHEN** the form, an error under each field and the box with the hint shown are on screen
- **THEN** the page has no horizontal scroll, the fields are one column, the button's words wrap and are not cut, the note stands on its own line, and each control is at least 24 CSS px high

#### Scenario: web-content-items/R29-S3 By keyboard
- **GIVEN** at 80rem and wider, and in a second run at 360 CSS px, an auto-checked item
- **WHEN** the teacher tabs from the item form's "Save", chooses a limit with the keys, types a hint with Enter for a new line, tabs to the button, presses it, and then tabs to "Show hint" and presses it
- **THEN** the order is the select, the textarea, the button and then the box; Enter in the textarea only adds a line and sends nothing
- **AND** after the answer focus is on the button, and after "Show hint" on the hint text

#### Scenario: web-content-items/R29-S4 The two save buttons have different names
- **GIVEN** an auto-checked item and a theory item, `en` and `ru`
- **WHEN** the editor is shown
- **THEN** exactly one button is named "Save" («Сохранить»), and the other is named "Save hint and attempts" or "Save hint" («Сохранить подсказку и попытки», «Сохранить подсказку»)

#### Scenario: web-content-items/R29-S5 An error is tied to its field
- **GIVEN** errors at both fields
- **WHEN** the fields are read
- **THEN** each has `aria-invalid="true"` and an `aria-describedby` that includes its own error text and its help text
- **AND** a press that succeeds removes the marks

#### Scenario: web-content-items/R29-S6 The note moves nothing
- **GIVEN** an auto-checked item at 80rem and wider, and in a second run at 360 CSS px scrolled to the end of the page
- **WHEN** the note goes from absent to "Unsaved changes", to "Saved", and to absent
- **THEN** the settings button, the box below it, and the item form's footer and buttons keep their positions

#### Scenario: web-content-items/R29-S7 The footer does not cover the settings
- **GIVEN** an item with a textarea taller than the window, at 1280x800 and at 360x640
- **WHEN** the select, the textarea and the button of the settings are focused in turn
- **THEN** none of them is hidden behind the item form's footer or the tab bar

### Requirement: R30 The teacher sets a gap-fill item to ignore punctuation

Besides R9's text area, the gap-fill `Editor` SHALL show a checkbox "Ignore punctuation" with a hint, in a saved item, a new draft and an import region draft, ticked when `ignorePunctuation` is `true`. As exceptions to R9 and R9-S4, it stands between the text field and the footer, and a toggle emits the payload's own segments. A text edit SHALL keep the property as the payload has it. A tick emits `true`; an untick the last other value seen, else no property. The preview does not change.

#### Scenario: web-content-items/R30-S1 The checkbox stands between the text area and the footer
- **GIVEN** a saved gap-fill item whose payload is the segments text "I have a ", gap "kitty", text "." and no `ignorePunctuation`, UI language `en`, from 64rem and in a second run below 64rem, in a third run with `ignorePunctuation` `false`, in a fourth `null`, in a fifth `true` (a component test)
- **WHEN** the editor is shown
- **THEN** after the text area and its hint, and before the footer with "Save", a native checkbox named "Ignore punctuation" is shown (no `role="switch"`), unticked in the first four runs and ticked in the fifth, enabled
- **AND** directly under it the hint reads "Commas, quotes, dashes and other punctuation marks in answers do not count. Hyphens and apostrophes inside a word, and signs and separators in numbers such as -5 or 0.5, still count.", the checkbox is described by it (`aria-describedby`), and neither carries a content `lang`
- **AND** the next control after the text area in the tab order is the checkbox, and after it "Save"
- **AND** in a further run with markup errors listed after a Save (R10-S1), the list stays directly under the text area's hint, the checkbox stands below the list and is not marked invalid

#### Scenario: web-content-items/R30-S2 Ticking makes an unsaved change and Save sends the flag
- **GIVEN** the item of the first run of R30-S1 with the version 3, no title and the `PATCH` held (a component test)
- **WHEN** the teacher ticks the checkbox, then presses "Save", and the `PATCH` is answered 200 with the item holding `ignorePunctuation` `true` and the version 4
- **THEN** the tick sends no request, the note reads "Unsaved changes" and "Discard" is enabled
- **AND** exactly one `PATCH` is sent with `{"version": 3, "title": null, "payload": {"segments": [...], "ignorePunctuation": true}}`, the segments as stored
- **AND** while the request is held the checkbox stays enabled, and after the answer it stays ticked and the note reads "Saved" with "Discard" disabled
- **AND** in a further run, after the tick, choosing another row asks "Discard changes?" first (R8)
- **AND** in a further run where the item is found gone (R8), the checkbox stays enabled, as the text area does

#### Scenario: web-content-items/R30-S3 The saved flag is there after a reload, against the real backend
- **GIVEN** the real backend and a saved gap-fill item `I have a [kitty/cat].` without the flag, at 1280 CSS px
- **WHEN** the teacher ticks "Ignore punctuation", presses "Save" and reloads the page, then changes the text to `I have a [kitty/cat/pet].`, presses "Save" and reloads again
- **THEN** the first `PATCH` body's payload holds `"ignorePunctuation": true`, and after the first reload the checkbox is ticked
- **AND** the second `PATCH` body's payload holds `"ignorePunctuation": true` with the new segments, and after the second reload the checkbox is ticked and the text area holds the new text

#### Scenario: web-content-items/R30-S4 A text edit keeps the property as the payload has it
- **GIVEN** gap-fill items stored with no `ignorePunctuation`, with `null`, with `false` and with `true`, one per run, and a fifth run with a Russian course, the UI language `ru`, the text «Я иду в [школу].» and `true` (a component test)
- **WHEN** the teacher changes the text of the text area and presses "Save"
- **THEN** the `PATCH` payload holds the new segments and the property exactly as stored: no `ignorePunctuation` key in the first run, `null`, `false` and `true` in the next runs, and `true` in the fifth
- **AND** the checkbox keeps its state through the typing: ticked only for `true`

#### Scenario: web-content-items/R30-S5 Toggling back returns to the saved state
- **GIVEN** gap-fill items with no `ignorePunctuation`, with `null`, with `false` and with `true`, one per run, a gap of one holding the answers " go " and "GO" (a component test)
- **WHEN** the teacher toggles the checkbox twice (tick then untick, or for `true` untick then tick)
- **THEN** after the first toggle the note reads "Unsaved changes", after the second "Saved" with "Discard" disabled, and no request was sent
- **AND** "Save" after the two toggles sends the stored payload exactly, the edge spaces of " go " included
- **AND** in a further run the stored `false` item is ticked, its text edited and the box unticked: "Save" sends `"ignorePunctuation": false`
- **AND** in a further run the stored `true` item is unticked and saved: the `PATCH` payload has no `ignorePunctuation` key

#### Scenario: web-content-items/R30-S6 Discard, "Load saved version" and another item reset the checkbox
- **GIVEN** a part with a gap-fill item stored with `ignorePunctuation` `true` and one stored without it (a component test)
- **WHEN** in a first run the teacher unticks the first item's box and confirms "Discard changes"; in a second run ticks the second item's box, saves, gets 409 and confirms "Load saved version" for a saved version without the flag; and in a third run unticks the first item's box, chooses the second row, confirms "Discard changes" and then chooses the first row again
- **THEN** in the first run the box is ticked again, and in the second it is unticked, both with the note "Saved"
- **AND** in the third run the second item's box is unticked and then the first item's box is ticked

#### Scenario: web-content-items/R30-S7 A draft creates the item with the flag only when ticked
- **GIVEN** a new gap-fill draft with the text `I have a [kitty/cat].`, one run each: never ticked, ticked, and ticked then unticked (a component test)
- **WHEN** the draft is shown and then the teacher presses "Save"
- **THEN** the draft shows the checkbox unticked, with the note "Not saved yet", and ticking it sends no request
- **AND** in the ticked run the `POST` payload holds `"ignorePunctuation": true`, and after the 201 answer the box is ticked
- **AND** in the other two runs the `POST` payload has no `ignorePunctuation` key, the body being that of R9-S7

#### Scenario: web-content-items/R30-S8 The import region draft has the checkbox
- **GIVEN** an import region draft of the type gap fill (a component test)
- **WHEN** the teacher ticks "Ignore punctuation" and saves the draft, and in a second run saves it without ticking
- **THEN** the checkbox with its hint stands under the text area, unticked at the start
- **AND** the create request's payload holds `"ignorePunctuation": true` in the first run and has no `ignorePunctuation` key in the second
- **AND** while the create request is held the editor is `inert`, the checkbox with its other fields

#### Scenario: web-content-items/R30-S9 Toggling does not change the preview
- **GIVEN** a saved gap-fill item with two gaps, its preview shown with "puppy" typed into "Gap 1" (a component test)
- **WHEN** the teacher ticks the checkbox and then unticks it, and the preview delay passes
- **THEN** "puppy" stays in "Gap 1", the preview box shows the same text and inputs with no note or marker about punctuation, and no request is sent
- **AND** `project` of the flagged payload, which is the `View`'s `content`, holds no `ignorePunctuation`

#### Scenario: web-content-items/R30-S10 Toggling keeps the typed text and the shown messages
- **GIVEN** an item with unsaved changes and the typed text `I have a [kitty / cat].`, and in a second run the text of R10-S1 after a failed Save with its list shown (a component test)
- **WHEN** the teacher toggles the checkbox
- **THEN** the text area holds the typed text with its spacing
- **AND** in the second run the list, its messages and the text area's mark stay as they were (R10-S7)

#### Scenario: web-content-items/R30-S11 A 400 at the flag shows the footer banner only
- **GIVEN** a gap-fill item with the box ticked and the `PATCH` answered 400 `VALIDATION_FAILED` with `[{"field": "payload.ignorePunctuation", "code": "INVALID_TYPE"}]` (a component test)
- **WHEN** the teacher presses "Save"
- **THEN** the footer banner "Some of the entered values are not valid." is shown (R7-S13), and neither the text area nor the checkbox is marked or gets a message of its own
- **AND** the box stays ticked

#### Scenario: web-content-items/R30-S12 A toggle around a Save
- **GIVEN** the item of the first run of R30-S1 with the version 3, no title and the `PATCH` held, and in a second run the same item with its `PATCH` requests answered at once (a component test)
- **WHEN** in the first run the teacher ticks the box, presses "Save", unticks it while the request is held, the request is answered 200 with `ignorePunctuation` `true` and the version 4, and the teacher presses "Save" again; in the second run the teacher ticks the box, saves (200 with `true`, version 4), unticks it and saves again (200 without the property, version 5)
- **THEN** in the first run, after the answer the box is unticked, the note reads "Unsaved changes" and "Discard" is enabled, and the second `PATCH` sends the version 4 and a payload with no `ignorePunctuation` key
- **AND** in the second run the untick after the saved tick reads "Unsaved changes", the second `PATCH` payload has no `ignorePunctuation` key, and after its answer the note reads "Saved"

### Requirement: R31 The punctuation checkbox in Russian, on phones and by keyboard

The checkbox of R30 SHALL have its label and hint in `ru`, wrap them at 360 CSS px without a horizontal scroll, be one hit target of label and box, and be usable by keyboard with a visible focus that the sticky footer does not cover.

#### Scenario: web-content-items/R31-S1 The Russian label and hint
- **GIVEN** a Russian course, the UI language `ru` and a saved gap-fill item with the text «У меня есть [котёнок/кот].» (a component test)
- **WHEN** the editor is shown
- **THEN** the checkbox is named «Не учитывать знаки препинания» and described by «Запятые, кавычки, тире и другие знаки препинания в ответах не учитываются. Дефис и апостроф внутри слова и знаки в числах, например -5 или 0,5, учитываются.», the rendered text compared with plain spaces

#### Scenario: web-content-items/R31-S2 Label and hint fit at 360 CSS px
- **GIVEN** a saved gap-fill item at 360 CSS px, UI language `en`, and in a second run `ru` (a browser test)
- **WHEN** the teacher scrolls the editor to the checkbox
- **THEN** the label stands beside the box, wrapping only if it must, and the hint wraps under it, neither clipped, the page has no horizontal scroll, and neither is covered by the sticky footer or the tab bar

#### Scenario: web-content-items/R31-S3 Keyboard use of the checkbox
- **GIVEN** a saved gap-fill item at 1280 CSS px and at 360 CSS px, with focus in the text area (a browser test)
- **WHEN** the teacher presses Tab and then Space, and then Space again
- **THEN** focus is on the checkbox, whose accessible name is "Ignore punctuation" and whose accessible description is the hint, with a visible focus ring not covered by the sticky footer or the tab bar
- **AND** the first Space ticks it and the second unticks it, and neither sends a request

#### Scenario: web-content-items/R31-S4 The label and the box are one hit target
- **GIVEN** a saved gap-fill item at 1280 CSS px with a mouse, and at 360 CSS px on a touch screen (a browser test)
- **WHEN** the teacher presses the words of the label
- **THEN** the checkbox toggles
- **AND** the label with its box is at least 2rem high with a mouse and at least 2.75rem high on touch, within 0.5 CSS px
