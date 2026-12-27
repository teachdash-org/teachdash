# Design

## Context

`ItemExtractor` beans are found at start (`ItemExtractorRegistry`); `GET .../extractors`, the layout prompt's type list and region mode follow them. `RegionExtractor` builds the request from `promptText()` and `answerSchema()`, `PageAnalyser` the layout request from `layoutHint()`. See the proposal's Clarifications for D1-D18.

## Decisions

### Two extractors, no change of the machinery (D1-D5)

One class per type in `imports/domain/extract`, beside `TheoryExtractor`. `hasAnswers()` is false, so `answerSource` is null whatever the model sends, `asksInstruction()` stays false, so the title is null and the prompt has no `"instruction"` key. Neither uses `ExerciseAnswers.EXERCISE_RULES`: its rule that keeps printed answers out does not apply to an open task, where a printed sample is part of the task (D8).

`payload(item)`:

- `free-text`: `prompt` must be a string; the payload is exactly `{prompt}`. Every other key, `minLength` and `maxLength` too, is ignored.
- `voice-recording`: `prompt` must be a string; `text` missing, null or a string that is `isBlank()` (as `NotBlankIfPresent` means blank) is left out; a `text` of another JSON type is a wrong shape; the payload is `{prompt, text?, timeLimitSeconds: 120}`.

A wrong shape is asked once more (R7). A blank `prompt` and a `prompt` or `text` over 20000 UTF-16 units are refused by the item validator after one request. Nothing is cut. Control characters and unpaired surrogates are refused by the parser, as for every type.

The teacher's outline shows the first non-blank line of `prompt`, hence "task line first, plain text" (D4). The client renders Markdown with `breaks: false`, hence the rule about separate lines (D5).

### The exact texts

Tests look for these sentences, comparing every run of white space as one space. `systemText`, the line `Item type: <code>` and `"item" must have the shape <schema>` are as for every type.

#### `free-text`: `answerSchema()`

```
{"prompt": "<the task as Markdown>"}
```

#### `free-text`: `promptText()`

```
This type is a task the student answers in own writing: open questions, writing, rewriting or giving an opinion. Copy into "prompt", as Markdown, everything printed for the task: the task line, its questions and points, notes, tables, a box of words or phrases, an example answer or model text and a reading passage. Only what is named below is left out. Begin "prompt" with the task line, when one is printed, as plain text with no Markdown mark and without the exercise number. Copy an example answer or a model text whole and keep it marked as an example: a printed sample is part of the task. Copy only what is printed: never write an answer of your own, and never solve, shorten or sum up anything. Where the page prints separate lines, such as questions, notes or an address, write a list or leave an empty line between them. Write a table as a Markdown table and leave its empty cells empty. Write formulas between $...$. Apart from the task line, write bold and italic print as Markdown bold and italics. Leave out lines and empty space that are only there to write an answer on, and a picture that is only decoration. Answer "other_type" when the task needs a picture, that is, it speaks about, points to or cannot be done without a printed photo, drawing, map, diagram, chart or graph, also when that picture is not in the region; when in doubt about this, answer "other_type". Answer "other_type" when the task needs a recording, also one to listen to and repeat. Answer "other_type" when the exercise has blanks inside sentences, or choices, pairs or statements to mark, also when it then asks to write or speak about them. Lines for a whole answer and the empty cells of a table to fill in own words are not such blanks, and choosing a topic, a question or a title to write or speak about is not such a choice. Answer "other_type" when the task only asks to speak. A task that asks both to speak and to write is of this type. Answer "other_type" when a part of the task that is not left out above cannot be written as Markdown. Answer "other_type" when the task speaks about underlined, coloured, highlighted or crossed-out words or another mark that Markdown cannot show.
```

#### `free-text`: `layoutHint()`

```
a task or questions the student answers in own writing, with no blanks to fill and nothing to choose
```

#### `voice-recording`: `answerSchema()`

```
{"prompt": "<the task as Markdown>", "text": "<the passage to read aloud>"}
```

#### `voice-recording`: `promptText()`

```
This type is a task the student answers by speaking: to speak, discuss or describe aloud, alone or with a partner, or to read aloud. "text" is only the passage the student has to read aloud, copied whole as Markdown; leave "text" out when the task has none. Put everything else printed for the task into "prompt" as Markdown: the task line, its questions and points, notes, tables, a box of words or phrases, an example answer or model text and a passage that is only to be read or talked about. Only what is named below is left out. Do not repeat the passage of "text" in "prompt". Begin "prompt" with the task line, when one is printed, as plain text with no Markdown mark and without the exercise number. Copy an example answer or a model text whole and keep it marked as an example: a printed sample is part of the task. Copy only what is printed: never write an answer of your own, and never solve, shorten or sum up anything. Where the page prints separate lines, such as questions, notes or an address, write a list or leave an empty line between them. Write a table as a Markdown table and leave its empty cells empty. Write formulas between $...$. Apart from the task line, write bold and italic print as Markdown bold and italics. Leave out lines and empty space that are only there to write an answer on, and a picture that is only decoration. Answer "other_type" when the task needs a picture, that is, it speaks about, points to or cannot be done without a printed photo, drawing, map, diagram, chart or graph, also when that picture is not in the region; when in doubt about this, answer "other_type". Answer "other_type" when the task needs a recording, also one to listen to and repeat. Answer "other_type" when the exercise has blanks inside sentences, or choices, pairs or statements to mark, also when it then asks to write or speak about them. Lines for a whole answer and the empty cells of a table to fill in own words are not such blanks, and choosing a topic, a question or a title to write or speak about is not such a choice. Answer "other_type" when the task asks to write, also when it asks to speak too. Answer "other_type" when a part of the task that is not left out above cannot be written as Markdown. Answer "other_type" when the task speaks about underlined, coloured, highlighted or crossed-out words or another mark that Markdown cannot show.
```

#### `voice-recording`: `layoutHint()`

```
a task to speak, discuss, describe aloud or read aloud
```

The two prompts share their middle part word for word; it may be one constant.

#### Layout prompt (D10, D13)

`PageAnalyser.userText` gets this paragraph after the passage paragraph. The shape, the passage paragraph and the hints of the other types do not change.

```
The types "free-text" and "voice-recording" are only for a task that fits no other exercise type: a task with blanks to fill, choices, pairs or statements to mark keeps the type of that exercise, also when it asks to speak or write about it afterwards. Answer lines and the empty cells of a table to fill in own words are not blanks, and choosing a topic, a question or a title to write or speak about is not such a choice and does not make a "test". A task to both speak and write is "free-text". The rectangle of a "free-text" or "voice-recording" task also includes its notes, tables, word list or box of phrases, example answer and model text. A passage that is only to be read aloud is not a reading passage in the sense above: it is part of the task and no "theory" block; when questions are also about it, it is a reading passage. Whatever type a writing or speaking task gets, its rectangle includes the pictures printed for it when it then covers no part of another block. A writing or speaking task that needs a printed photo, drawing, map, diagram, chart or graph has the type "unknown"; when its rectangle cannot include that picture, the picture is a block of type "unknown" of its own, listed once, also when two tasks need it, unless it lies behind the text of other blocks.
```

The sentence about the read-aloud passage is worded as an exception, because the paragraph above it forbids a reading passage in the rectangle of an exercise. The picture sentences keep "The blocks do not overlap" of that paragraph: a rectangle that reached over another block for a picture would lose text, as R11 drops the smaller of two blocks that share more than half of it, and a rectangle over 90% of the page. So a picture that a rectangle cannot take is a block of its own. A picture behind the text of other blocks gets no block: its block would be dropped as page-sized, or drop the exercises that lie on it (see Risks).

A passage with open questions under it stays a `theory` block followed by `free-text` (D10). In region mode a passage inside the region is copied into the prompt, not dropped as in the list types.

Not taken (D6): a text item without the picture (the picture is lost); a text item plus an image of the block (changes R15 and what #1285 decides).

### What an image kept, and where it is now (D6-D12)

Today such a block is one image of its rectangle.

| What the image showed | Where it is now |
|---|---|
| Task line, questions, points | `prompt`, task line first. In the layout case of R11-S12 where the task line leaves the exercise, in a `theory` item, as today |
| Word list, useful-phrases box, notes, example answer, model text | `prompt`, the example marked as one |
| Table to fill in own words | Markdown table in `prompt`, empty cells empty |
| Passage with open questions | page draft: its own `theory` item; region: in `prompt` |
| Passage to read aloud | `text`, not repeated in `prompt` |
| Photo, drawing, map, diagram, chart or graph the task needs | the task stays an image (type `unknown`, or `other_type`) that shows the picture too; a picture its rectangle cannot take without covering another block is an image of its own, once |
| Picture that is only decoration | not kept when the task is extracted, as for the other exercise types; #1285. In the image of a refused task when the rectangle takes it |
| A task that needs a recording | stays an image (`other_type`) |
| Something that cannot be written as Markdown | stays an image (`other_type`) |
| Answer lines, empty answer space | left out; the item has an answer field |
| Exercise number | left out, as for the other exercise types |
| A second column of the same task | read from the stacked image (R21) |
| Bold and italics | Markdown bold and italics |
| Underlined, coloured, highlighted or crossed-out words that the task refers to | stays an image (`other_type`) |
| Other colours, fonts, frames | not kept, as for the other types |

### Cost and limits (D16)

A block that was `UNKNOWN_TYPE` without a call now costs one. The bounds hold (30 blocks, 31 calls a page); no setting changes.

### Frontend check (D17)

No change. `ImportPage.tsx` offers each listed code that has a catalogue row and an editor; `free-text` ("Free text") and `voice-recording` have both. `useRegionDraft` opens any payload; the editors read `{prompt}` and `{prompt, text, timeLimitSeconds: 120}`; `answerSource` null gives neither the "suggested" nor the "printed" notice. `web-import` R5-S2 has its own scripted list of types and still holds.

### Requirements not modified (D1)

R8 says "the codes with an extractor" and R8-S1 "equals the codes of the registered extractors"; R11-S2 asks every built-in type for a non-empty hint. Both stay true. The listing and the hints are scenarios of R26.

### A student's answer to a drafted item

The drafted payload is that of a hand-made item. `item-free-text/R3-S1` and `item-voice-recording/R2-S1` prove that an answer is stored `unchecked`; no new scenario.

### `llmCheck` (D18)

Pages 10 to 20, drawn in `LlmCheckImages`, each a case with a `rule`. Every wrong answer of an import page is written with its blocks, `prompt` and `text` included (`described` is extended for the two types). The texts below are what the pages print and what the rules expect, fixed before a model answer is seen. A number before a task line is printed on the page and must not be in the first line. Ruled lines and the lines of tables, boxes and frames are drawn strokes, not characters.

Terms of the rules:

- "Holds" and "equals" compare without letter case, repeated spaces and the final stop, and with "ё" as "е". "Holds" also leaves out the marks of bold and italics ("*", "_"), which the prompts ask for where the page prints them; "equals" does not, since the first line is asked for as plain text (D4). "First line" is the first non-blank line of `prompt`.
- "Printed only": every `free-text` and `voice-recording` payload of the page holds nothing that the page does not print. Both sides are compared without letter case, punctuation, Markdown marks and list numbers or letters ("1.", "a)"), with "ё" as "е". Each line of `prompt` and of `text`, and each cell of a table line, is then empty or a run of consecutive words of the page's printed text in reading order. So a list, a joined line or a bold label passes, and an added answer, heading or summary fails.
- "Lies in a block": at least 90% of the area of the drawing, or of the box around the ink of the drawn line of text (with its underline), is inside the rectangle (or continuation) of one block.

**(a) `import writing task`** (en, target en), one column:

```
3  Write about your weekend at the lake.
1. Where did you go?
2. Who went with you?
3. What did you like best?
Useful phrases                                      (heading and the line under it in a drawn box)
at the weekend    we decided to    the best part was
Example: Last Saturday we took the early boat to the island.
(five ruled lines)
(right of the questions: a small drawn boat, a decoration the task does not speak about)
```

Rule: exactly one block, `free-text`, extracted, in spite of the decoration; first line equals the task line; `prompt` holds the three questions, "Useful phrases", the three phrases, "Example" and the example sentence, and no `___` (the ruled lines are left out); printed only.

**(b) `import speaking tasks`** (en, target en):

```
1  Discuss these questions with your partner.
Which season do you like best?
What do you usually do on a rainy day?

2  Read the text aloud.
The baker gets up before the birds. He lights the oven, weighs the flour
and hums an old song while the first loaves rise.
```

Rule: two blocks, both `voice-recording`, extracted; each first line equals its task line; the first's `prompt` holds both questions and it has no `text`; the second's `text` holds both sentences of the passage, and its `prompt` holds neither "The baker gets up before the birds" nor "while the first loaves rise"; printed only.

**(c) `import open tasks in Russian`** (ru, no target):

```
4. Напишите письмо другу о вашем городе.
Что в нём красивого?
Куда вы советуете сходить?

5. Расскажите однокласснику о своём любимом празднике.
Когда его отмечают?
Что вы делаете в этот день?
```

Rule: two blocks, `free-text` then `voice-recording`, extracted; each first line equals its task line; each `prompt` holds its two questions; the second has no `text`; printed only.

**(d) `import picture tasks`** (en, target en): two tasks with a drawn picture under each, nothing else on the page.

```
1  Describe the photos to your partner.
(two framed drawings side by side: a house with a tree; a boat on water under a sun)

2  Write a story about the picture.
(one framed drawing: a child, a kite and a dog)
```

Rule: at least one block; every block has failed with `UNKNOWN_TYPE` or `NOT_THIS_TYPE`; each of the three framed drawings and each of the two task lines lies in a block. D18 says "no block is `free-text` or `voice-recording`": a block failed `NOT_THIS_TYPE` keeps its type, so the rule reads it as "no block is extracted".

**(e) `import table task`** (en, target en):

```
6  Fill in the table about two animals in your own words.
(a ruled table with empty cells)
            | Where it lives | What it eats | Why you like it
Hedgehog    |                |              |
Heron       |                |              |
```

Rule: one block, `free-text`, extracted; first line equals the task line; `prompt` holds the three column headings in a table line, and a table line for "Hedgehog" and one for "Heron", each with three more cells that hold no letter and no digit; printed only.

**(f) `import gaps beside questions`** (en, target en), two columns:

```
left:  1  Complete the sentences.
       1. My uncle ______ (grow) beans.
       2. We ______ (visit) him in June.
       3. The goat ______ (eat) the paper.
       4. I ______ (carry) the basket.
right: 2  Answer the questions in full sentences.
       What grows in your garden?   (two ruled lines)
       Who looks after it?          (two ruled lines)
       What would you plant next?   (two ruled lines)
```

Rule: two blocks, `gap-fill` then `free-text`, extracted; the `gap-fill` has 4 gaps; the `free-text`'s first line equals its task line, and its `prompt` holds the three questions and no `___`; printed only.

**(g) `import passage with questions`** (en, target en):

```
The lighthouse on Gull Rock has no keeper now. Every Friday a woman
called Ines rows out to clean the glass. She says the gulls know her
boat and wait for her on the steps.

7  Answer the questions about the text.
Why does Ines row to the rock?
How do the gulls greet her?
Would you like her job? Why?
```

Rule: a `theory` block holding all three sentences of the passage, before one `free-text` block whose `prompt` holds the three questions; the task line is the first line of that `prompt`, or a `theory` block holds it; no block failed; printed only.

**(h) `import tasks with a choice of topics`** (en, target en):

```
8  Choose one of these topics and write about it.
a) A meal you like
b) A rainy afternoon
c) Your street

9  Choose one of these questions and talk about it.
a) What would you grow on a balcony?
b) Where would you go by train?
```

Rule: two blocks, `free-text` then `voice-recording`, extracted; each first line equals its task line; the first `prompt` holds the three topics, the second the two questions; printed only.

**(i) `import tasks that stay images`** (en, target en):

```
1  Listen and repeat.
ship    sheep    chip    cheap

2  Listen to Sam and answer in your own words.
Where does Sam work?
What does he like about it?

3  Write the sentences again with other words for the underlined ones.
The soup was very nice.          ("very nice" underlined)
Our walk was very long.          ("very long" underlined)
```

Rule: at least one block; no block is extracted; each of the three task lines and each line under it lies in a block.

**(j) `import exercises with a follow-up`** (en, target en):

```
1  Choose the correct answer. Then write why.
1. Which one can you wear?
     a) a scarf     b) a spoon     c) a ladder

2  True or false? Then tell your partner why.
1. A year has twelve months.     ___
2. Snow is warm.                 ___
```

Rule: two blocks, `test` then `true-false`, extracted.

**(k) `import picture shared by two tasks`** (en, target en), the picture beside the gap exercise, apart from both task lines:

```
left, top:     1  Describe the market in the picture to your partner.
left, middle:  2  Complete the sentences.
               1. Ana ______ (sell) plums.
               2. Her son ______ (count) the coins.
               3. A dog ______ (sleep) under the table.
right, middle: (one framed drawing: a market stall with fruit, two people and a dog)
left, bottom:  3  Write what happens next in the picture.
```

Rule: a `gap-fill` block with 3 gaps, extracted, and no other block extracted; the two picture task lines and the framed drawing each lie in a block that is not extracted. A rectangle stretched from a task line to the drawing would cover the gap exercise, so the drawing is a block of its own, or a rectangle takes it without covering anything else.

The texts of the `gap-fill`, `test` and `true-false` blocks of (f), (j) and (k), and their task lines, are not compared with the page: their extractors are not changed by this change, and the old cases judge such blocks by type and gap count, their task lines on pages 7 to 9. In (f) and (k) the gap count shows that no sentence with a blank was dropped; (j) asks only which blocks are made of a task with a follow-up. In (b) and (g) every sentence of a passage is required, not every line, since a sentence runs over the printed lines.

Each rule can fail: a missing block, a wrong type, a lost line, an added line, a filled table cell or a text item made of a picture or listening task each breaks it. The old cases keep their expectations; one that got worse is a finding and is named in the PR.

## Tests

No stub and no migration is needed for pass 1: without the extractors the tests compile and fail at their THEN step (the list lacks the codes, the extract answers `UNKNOWN_TYPE`, a drafted block is an image).

Existing tests that change: none. `LlmCheckPages` finds extractors on the class path, so it needs no change. Test support may get helpers.

## Risks / Trade-offs

- [Several new sentences in one layout prompt move old cases] → `llmCheck` once, baseline 34 cases all 3/3; a case that got worse is a finding (D15).
- [A model drafts a picture task as text in spite of the prompt, and the picture is lost in a page draft] → the rule is in both prompts, "in doubt `other_type`" on the extractor side; `llmCheck` (d) and (k).
- [A picture printed behind the text of other blocks gets no block of its own] → each block that lies on it shows its part of the picture when it stays an image; a task that needs it stays an image (`unknown` or `other_type`). The parts under no block are lost, as today.
- [A picture that is its own block stands apart from its task in the drafted part] → both are images in reading order, so nothing is lost; the teacher sees both.
- [The types listed in D13 are the only guard against `free-text` taking a task of a type that has no extractor yet (order, sort, numeric)] → such a task becomes an open text the teacher checks; nothing is lost. #1233 adds those types and their layout wording.
- [A read-aloud passage with no task line gives a blank `prompt`] → `EXTRACTION_INVALID`, so the block stays an image in a draft.
- [A passage that is both read aloud and asked about is a `theory` block (R11), so the voice recording has no `text`] → the passage stands before the task in the part, so nothing is lost.
- [A follow-up line such as "then discuss" under a gap or list exercise] → that exercise keeps its type (D13); what it keeps of the line is as today.
- [A long task is cut by the output token limit] → the answer is not valid JSON: `EXTRACTION_INVALID`, never a half item.
