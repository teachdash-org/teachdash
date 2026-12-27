# Spec Delta

## MODIFIED Requirements

### Requirement: R3 A gap-fill item can ignore punctuation
A gap-fill payload MAY have a boolean `ignorePunctuation` (`null` = absent; R1), omitted by `studentView`. When `true`, as an exception to answers R4's order (only R4-S8's "inner punctuation is not ignored" fails), check and marks add a step on both sides after the R5 rules and NFC: each of `.,;:!?…¿¡"()[]{}‚‹›‒―`, and each `'` or `-` not between two letters, digits or combining marks, SHALL become a space, except in numbers (R3-S6); spaces collapse and strip; no text is emptied.

#### Scenario: item-gap-fill/R3-S1 The flag is added, listed and edited as sent, and null or absent leaves no property
- **GIVEN** a logged-in teacher A with the course "English B1" (instruction "en", target "en") with a part
- **WHEN** teacher A adds four items of the type `gap-fill` with the same segments (one gap) and with `ignorePunctuation` `true`, `false`, `null` and absent, lists the items of the part, then edits the fourth item to `true` and the first item to a payload without the property, and lists them again
- **THEN** the four adds are 201 and the first list holds `ignorePunctuation` `true` for the first item, `false` for the second and no such property for the third and the fourth; both edits are 200 with `version` 2 and the second list shows the fourth item with `true` and the first without the property; each response payload and stored payload has the same properties as the listed one

#### Scenario: item-gap-fill/R3-S2 A flag that is not a boolean, or inside a segment, is rejected, and the limits stay
- **GIVEN** a logged-in teacher A with a part
- **WHEN** teacher A adds items of the type `gap-fill` with: a valid gap and `ignorePunctuation` `"true"`, `1`, `""`, `[]` and `{}`; a gap segment that itself has `"ignorePunctuation": true`; `ignorePunctuation` `true` with an accepted answer of 101 letters "a"; and `ignorePunctuation` `true` with the accepted answers `["go.", "go"]`
- **THEN** the first five responses are 400 with code `VALIDATION_FAILED` and `errors` exactly `[{field: "payload.ignorePunctuation", code: "INVALID_TYPE"}]`; the sixth has `errors` exactly `[{field: "payload", code: "UNKNOWN_FIELD"}]`; the seventh exactly `[{field: "payload.segments[0].answers[0]", code: "TOO_LONG"}]`; the eighth is 201 (a repeat is still only an exact match), and the part has exactly that one item

#### Scenario: item-gap-fill/R3-S3 An English dictation is correct without its punctuation, only on a flagged item
- **GIVEN** a logged-in student with an open lesson in an English course holding three gap-fill items with the gaps ("If it rains, we stay in.") and ("we stay in"), with `ignorePunctuation` `true` on the first, absent on the second and `false` on the third
- **WHEN** the student submits ["if it rains we stay in", "We stay, in."] to all three items, then ["If it rains — we stay in!", "(we stay in)"] and ["if it rains we stay out", "we stay in"] to the first, each as a first answer: the teacher resets the item's answer (answers R16) before the next submit to it
- **THEN** the first item's results are `correct`, `correct` and `wrong` in that order of submits, and the second and third items' results are `wrong`

#### Scenario: item-gap-fill/R3-S4 A Russian dictation ignores commas, guillemets, a dash between words and ё
- **GIVEN** a logged-in student with an open lesson in a course with the instruction language "ru" holding two gap-fill items with the gap ("Он сказал: «Москва — наша ёлка», и ушёл."), the first with `ignorePunctuation` `true`, the second without it
- **WHEN** the student submits ["он сказал москва наша елка и ушел"] and ["Он сказал, Москва – наша ёлка! И ушёл?"] to both, and ["он сказал москва ваша елка и ушел"] to the first, each as a first answer: the teacher resets the item's answer (answers R16) before the next submit to it
- **THEN** the first two submits are `correct` on the first item and `wrong` on the second, and the last one is `wrong`

#### Scenario: item-gap-fill/R3-S5 Apostrophes and hyphens count inside a word and are ignored elsewhere
- **GIVEN** `'` and `-` (after the quote and dash mapping of answers R4) counting only between two letters, digits or combining marks, and a logged-in student with flagged gap-fill items in open lessons: in an English course one with the gaps ("don't"), ("well-known"), ("dogs'"), ("'s"), ("'yes'"), ("rock 'n' roll"), ("q\u0301-tip"), ("-ing") and ("well-"), in a Russian course one with the gaps ("из-за"), ("Москва — столица") and ("5-10")
- **WHEN** the student submits ["don’t", "well–known", "dogs", "s", "yes", "rock n roll", "q\u0301-tip", "ing", "well"] and ["из-за", "москва столица", "5-10"], then the same answers with one gap changed at a time to "dont", "well known", "q\u0301 tip", "из за", "москва-столица" and "5 10", each as a first answer: the teacher resets the item's answer (answers R16) before the next submit to it
- **THEN** the first two submits are `correct` and each of the six others is `wrong`

#### Scenario: item-gap-fill/R3-S6 Numbers keep their signs and separators, and symbols still count
- **GIVEN** `.`, `,` and `:` between two digits being kept (digits of the number rule are `0`-`9`), a number keeping its leading `-`, `.` or `-.` when no letter, digit or `.` stands directly before that sign, and `% / \ @ + № # & * = $ ~` still counting; a logged-in student with flagged gap-fill items in open lessons: in an "en" course one with the gaps ("-5"), (".5"), ("-.5"), ("0.5"), ("1,000"), ("10:30"), ("wait 5") and ("p. 5") and one with a gap ("x<s>y") per symbol s of that list; in a "ru" course one with the gaps ("-5"), ("0,5"), ("№ 5") and ("стр. 5")
- **WHEN** the student submits ["(-5).", "(.5)", "(-.5)", "(0,5),", "1,000!", "«10:30»", "wait...5", "p.5"], the accepted strings "x<s>y" to the symbol item, and ["\u22125.", "0.5;", "(№ 5)", "стр.5"] to the "ru" item; then, one gap changed at a time, "x y" for "x<s>y" for each symbol s, "5" for "-5", "5" for ".5", "-5" for "-.5", "05" for "0.5", "1000" for "1,000", "10 30" for "10:30", and in the "ru" item "5", "05" and "5" for the first three gaps, each as a first answer: the teacher resets the item's answer (answers R16) before the next submit to it
- **THEN** the first submit to each of the three items is `correct`, and every submit with a changed gap is `wrong`

#### Scenario: item-gap-fill/R3-S7 Each ignored character is a space, and a text is never emptied
- **GIVEN** a logged-in student with flagged gap-fill items in an open English lesson with the gaps ("one two"), ("yes,no"), ("e.g."), ("in"), and ("!"), ("?"), ("«»")
- **WHEN** the student submits "one<c>two" for ("one two") for each c of `.,;:!?…¿¡"()[]{}‚‹›‒―«»“”„`; "yes no" and "yes , no" for ("yes,no"); "e g" for ("e.g."); "in ." and "( in )" for ("in"); and ["!", "?", "\"\""] for the last three; and then "yesno", "eg", ["?", "?", "«»"] and ["!", "?", ""], each as a first answer: the teacher resets the item's answer (answers R16) before the next submit to it
- **THEN** every submit before "yesno" is `correct` and the last four are `wrong`

#### Scenario: item-gap-fill/R3-S8 Another teacher cannot add or edit an item with the flag
- **GIVEN** teacher A with a part holding a gap-fill item without the flag, and a logged-in teacher B
- **WHEN** teacher B adds a gap-fill item with `ignorePunctuation` `true` to teacher A's part and edits teacher A's item with the same payload, and then teacher A sends the same two requests
- **THEN** teacher B's responses are 404 and the part still holds only the unchanged item at `version` 1; teacher A's add is 201 and edit 200, both with the flag

#### Scenario: item-gap-fill/R3-S9 The student does not see the flag, and a flag edit keeps the stored result until the next submit
- **GIVEN** teacher A and a student with an open lesson holding a flagged gap-fill item with the gaps ("Yes, sir.") and ("cat")
- **WHEN** the student reads the lesson, submits ["yes sir", "dog"] and reads the answers, submits ["yes sir", "cat"], teacher A edits the flag to `false`, the student and teacher A read the answers, and the student submits ["yes sir", "cat"] again and reads them
- **THEN** the lesson's item payload is exactly `{"segments": [...]}` without answers or `ignorePunctuation`; the first read has the result `wrong`, `marks` ["correct", "wrong"] and `acceptedAnswers` [["Yes, sir."], ["cat"]]; after the edit both reads keep `correct`, `marks` ["correct", "correct"] and `itemChanged` true, and teacher A's `item.payload` has `ignorePunctuation` `true`; the last read has `wrong` and `marks` ["wrong", "correct"]

#### Scenario: item-gap-fill/R3-S10 The flag of one item changes no other item's check
- **GIVEN** a logged-in student with an open English lesson holding a flagged gap-fill item, a gap-fill item without the flag and a `gap-fill-word-box` item, each with the single gap ("wait, stop")
- **WHEN** the student submits ["wait stop"] to all three
- **THEN** the flagged item's result is `correct` and the other two are `wrong`
