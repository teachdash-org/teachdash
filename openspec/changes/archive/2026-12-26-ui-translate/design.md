# Design

## Context

See proposal.md. Paths are relative to `frontend/src/`.

- The three pages (`pages/StudentLessonPage.tsx`, `StudentHomeworkDoPage.tsx`, `LessonPreviewPage.tsx`) render items through `ui/LessonItemView.tsx` -> `ui/LessonItem.tsx` (h3 and body). A closed homework item uses `LessonItem` alone.
- Ids: lesson page from the route; homework `entry.courseId`, `item.lessonId`; preview the route and `part.id`.
- Native language: `useAuth().state.user.nativeLanguage`. Target language: `listMyCourses` on the student pages (a failed read is silent); on the preview `useLessonPreview` folds it into `targetLanguage ?? instructionLanguage`, so it must also keep the raw `targetLanguage` of the course it already reads. No extra request anywhere.
- `api/client.ts` `apiRequest` handles 401 (`setUnauthorizedHandler`, session end, web-auth R6) and 403 `FORBIDDEN` itself and throws `ApiError {status, code, fieldErrors}`; a network failure has no status. Both calls use it with default options, so the panel adds nothing for 401.
- `api/vocabulary.ts` `NewVocabularyEntry` lacks `lessonId` and `itemId`, which the backend accepts.
- Backend matching: the selection is a contiguous run of the context words; the context words are an ordered subsequence of ONE stored string, tokenised as raw Markdown.

## Goals / Non-Goals

**Goals:** one component set shared by the three pages; a missing mark costs a button, never a wrong request.

**Non-Goals:** see proposal "Out of scope". `ui/Dialog.tsx` and `ui/AnswerFrame.tsx` are not edited.

## Decisions

1. **Pure text module** (`ui/translateText.ts`): the word rule (port of `TranslationWords.java`, seven steps; on raw DOM text the characters the rule deletes count as part of a word), completing a selection to words, the text of a block with offsets (walk text nodes; skip formula nodes, the hidden new-tab text and controls, each as a space; `<br>` a space), the context window and the limits. Sent values have whitespace runs collapsed to one space and are trimmed; limits are counted on the sent values. Add sends `text` also in NFC. Alternative `Selection.toString()`: includes hidden and formula text and glues words across `<br>`.
2. **Opt-in marks** (D1): a small wrapper (`ui/Translatable.tsx`) around one element that renders one stored string. It only marks: it sets `data-translate` and draws nothing. Without a provider it renders the element alone. Alternative "nearest block tag": fails on gap sentences (joined segments give 400) and offers UI text. `items/PlainText.tsx` does not mark itself: it also shows joined values.
3. **Provider per page** (`ui/TranslateProvider.tsx`, as `WordlistActions`): the page gives `translate(itemId, selection, context, signal)`, an optional `addToDictionary`, the course and native languages; `null` when D14 hides it (`pages/translationFor.ts`). `LessonItemView` turns marking on and puts the item id on the `LessonItem` frame (`data-translate-item`), so `LessonItem` alone (closed homework item) offers nothing. The preview finds the item's part at the press. The selection and the single panel live in `ui/TranslateControl.tsx`, beside the items, so a selection re-renders no item and the panel survives an item re-render.
4. **Selection tracking**: `selectionchange`, applied after a short settle delay and not while a pointer is down (the pointer is up again on `pointerup` or `pointercancel`; a touch long press or handle drag may end with the latter); hiding is delayed and cancelled by a `pointerdown` on the button, so a tap that collapses the selection still presses it. The button also stays while its panel is open and while it has focus (D20). A selection that covers any unmarked text, apart from whitespace and the nodes of decision 1 that are skipped, offers nothing (D22). A range that ends at offset 0 of a next node is cut back (triple click). Selection changes inside the panel are ignored; a new offerable selection closes an open panel, and if focus is in that panel it first goes back to the button, never to `<body>` (decided in the unattended run). Escape on a button with no panel remembers that selection, so a later pointer release does not bring the button back.
5. **Label guard** (D3): on `click` in a marked label, `preventDefault` only when the label's preceding `pointerdown` had `pointerType` "mouse" (not read from the `click`: WebKit's may carry none), `detail > 0` and the selection is non-empty inside that label. The first click of a double click has no selection and passes (D18). A click on the control itself (`input`, `select`, `textarea`) is never suppressed, so a selection left in a label cannot block its radio (decided in the unattended run).
6. **DOM position** (D7, S1): one host element (`display: contents`) is inserted after the target and the button is portalled into it (decided in the unattended run; `Translatable` only marks). The target is the marked element; after the label for options and the numeric question; after the `fieldset` when it is disabled, at the time the button appears or later (its `disabled` attribute is observed while the button is shown; a moved button that had focus is focused again). A button is always `type="button"` (items sit in the answer form). Alternative "one button at the end of the item": Tab would pass the inputs first.
7. **Positioning**: `ui/overlayPosition.ts` `watchOverlayPosition` is widened to take a rectangle source (the range) with a parent element to observe. Position is set with `style.setProperty`; the sheet is CSS only, below 64rem. The open panel is clamped into the window and never hidden on scroll. Where the button and the popover go is computed by a pure function (`ui/translatePlacement.ts`: rectangles, window size, tab bar top, homework bar top and breakpoint in, position out), covered by Vitest: below the selection's end, `--space-group` from it, clear of the letters (in a line with an input the painted highlight may reach the button, #1162); the button's own right edge ends where the selection ends and a hint runs on past it, with the whole box kept in the window; flip above from 64rem only; from 64rem the top of the sticky homework bar, while it is on screen, is the lower limit (less the same gap), so button and popover flip above the words before they cover it, and with no room above either they stay inside the window, over the bar (z-index); `useReservedBottomBar` marks the bar, so no component or token is added for it; below 64rem clamped to the tab bar top, so the button covers the selection only when the room under it is too small. When the range's nodes are gone or its rectangle is empty (the item was read again), button and panel keep their last position. The popover stands beyond the button, below or above both, and does not cover it where the window has room (decided in the unattended run). A button whose words are scrolled out of the window is transparent and still focusable. The origin of a containing block of the fixed box is taken off the position.
8. **Panel**: one `div role="dialog"` (no `aria-modal`) portalled to `body`, with its own status regions, rendered from the moment it opens: one for the translation and, for a student, a second one in the UI language for "In your dictionary" (decided in the unattended run). Focus handling and the document Escape and outside-press listeners live in it. An outside press is a `pointerdown` outside followed by `pointerup` with no `pointercancel` or scroll between, and not on "Translate" (not on `pointerdown` alone, unlike `Menu`: a finger scroll must not close the sheet). The quoted words and the translation are rendered as React text, never as Markdown, formula or HTML. The add button moves focus to the dialog before it is disabled. A retry that fails again clears the error message for one render, so the alert is inserted anew while the retry button stays (`ui/ErrorWithRetry` is not edited). The item to fall back to is found by item id (`tabindex="-1"` set on it only then), so a remounted item still works. Alternatives: modal `<dialog>` (locks the page, touches #1142's file); Popover API (support not verified).
9. **Requests**: translate takes an `AbortSignal`, aborted when the panel closes, is replaced or the page unmounts; an aborted or stale answer changes nothing. The add has no signal. A 200 without a text `translation` is an unexpected failure. On the homework page a press or an add for an item that is no longer in the homework fails as 404 `NOT_FOUND` without a request.
10. **Errors**: chosen by `ApiError.code` and `status` in the component; the shared `errors.TRANSLATION_NOT_APPLICABLE` text speaks of adding words and is not used. `errors.VOCABULARY_LIMIT_REACHED` is reused.

## Item type table

"Offered" gets a mark. The title `h3` is offered for every type, unless it is inside a link.

| Type | Marked element (one stored string) | Not offered |
|---|---|---|
| theory | `Content` root; context the nearest block | empty-state text |
| gap fill | a new `span` around each text segment (`items/gapFill`) | inputs, unit marks, messages |
| dropdown | the same spans | select options, gap labels |
| word box | the same spans | box chips, gaps (buttons), hint, status |
| matching | result rows: left, sent and right texts (`PlainText`) | chips (buttons), headings |
| test | the question `legend`; each option's text in its `label` | joined values |
| true or false | the statement `legend` | True, False, Not stated |
| numeric | the question `label` | unit, input, joined values |
| free text | prompt `Content` | textarea, typed answer |
| reorder | the exercise `hint` (stored, `entries[].hint`); result sentences in sentence mode | unit chips, joined words and letters |
| sort | column titles in the view; result word and column title | word chips, "Column n" |
| video, embed | title `p` | iframe |
| link | note; title only when not in `a` | link text, host, hint |
| image | `figcaption` | alt, "Open full size" |
| audio | script `Content` (absent when hidden, also in the preview) | summary, player |
| picture labels | result rows in "drag" and "pick": sent and right label | labels on controls, alt, hint; "type" mode labels |
| voice recording | prompt and text `Content` | recorder |
| photo answer | prompt `Content` | upload |
| word list | word column | translation column, add buttons |

Never: teacher comment, verdicts, attempts line, the item-level hint, part and lesson titles.

## UI design

### Screens touched

Student lesson page, student homework page, teacher lesson preview. No new page.

### Layout (desktop and 360 px)

```
from 64rem                              below 64rem
  I like [green apples].                  I like [green apples].
              [ Translate ]                        [ Translate ]
  +------------------------ x +           ----------------------------
  | green apples              |           | green apples           x |
  | зелёные яблоки            |           | зелёные яблоки           |
  | English – Russian         |           | English – Russian        |
  | [ Add to dictionary ]     |           | [ Add to dictionary ]    |
  +---------------------------+           ---------- tab bar ---------
```

The button floats (fixed) by the selection; the page does not move. Below 64rem the sheet spans the width, sits on top of the tab bar (bottom `--tabbar-occupied-height`), is at most half the window high and scrolls inside; on the homework page it is drawn above the sticky bar while open.

### States per screen

The same on all three; the preview has no add button.

| State | Content |
|---|---|
| no selection | nothing |
| button | "Translate" |
| too long | button dimmed, `aria-disabled`, hint beside it |
| loading | selected words, disabled busy button, close |
| success | words, translation, language pair; student: add button |
| error | danger alert; "Try again" for unavailable, unexpected and network only |
| adding | busy add button, width kept |
| added | "In your dictionary" with a check icon in the button's place |
| add failed | translation stays; alert with "Try again" (none when full) |
| empty | not applicable |

### Copy (i18n keys and text)

New section `selectionTranslate`, placed after `content`; no other key is moved. U+00A0 after one-letter Russian words.

| Key | en | ru |
|---|---|---|
| `action` | Translate | Перевести |
| `title` | Translation | Перевод |
| `loading` | Translating… | Перевод… |
| `close` | Close translation | Закрыть перевод |
| `tooManyWords` | Select 10 words or fewer. | Выделите не больше 10 слов. |
| `tooLong` | Select a shorter passage. | Выделите фрагмент короче. |
| `limit` | You have used all translations for today. The limit resets at midnight UTC. | Переводы на сегодня закончились. Лимит обновится в полночь по UTC. |
| `unavailable` | Translation is not available right now. | Перевод сейчас недоступен. |
| `network` | No connection to the server. Check your internet and try again. | Нет связи с сервером. Проверьте интернет и попробуйте ещё раз. |
| `notApplicable` | Translation is not available for this course. | Для этого курса перевод недоступен. |
| `refused` | These words could not be translated. Select other words. If the lesson has changed, reload the page. | Не удалось перевести эти слова. Выделите другие слова. Если урок изменился, обновите страницу. |
| `gone` | This item is no longer available. | Этот элемент больше недоступен. |
| `add` | Add to dictionary | Добавить в словарь |
| `addFailed` | Could not add to your dictionary. Try again. | Не удалось добавить в словарь. Попробуйте ещё раз. |

Reused: `items.wordlist.view.adding` («Добавление…») and `.added` («В вашем словаре»), `errors.VOCABULARY_LIMIT_REACHED`, `ui.tryAgain`, `languages.*` through `ui/languagePair.ts`. The limit text is the same for both 429 codes.

### A11y (focus order, keyboard, aria)

- The button takes no focus; DOM order right after its text (decision 6). Too long: `aria-disabled="true"` and `aria-describedby` the hint.
- Dialog named by its title (`aria-label`, no visible heading), focused on open (`tabindex="-1"`); order: close, then retry or add. Tab with no control left after the focused element, or Shift+Tab on the dialog or its first control, closes and returns to the button. Escape and close return to the button; a completed outside press leaves focus where pressed; pressing "Add to dictionary" moves focus to the dialog; fallback the item, never `<body>`.
- The status regions inside the dialog (decision 8) exist before the answer and the add; errors are `role="alert"`. Quote `lang` = course language, translation `lang` = native language, UI text the UI language.
- Close is an `IconButton` (accessible name and tooltip). Busy buttons as web-client R29; the retry keeps focus with `aria-disabled`.

### Components and tokens

Reused: `ui/Button` (secondary), `ui/IconButton` (`close` icon), `ui/ErrorWithRetry`, `ui/StatusMessage`, `ui/LiveStatus`, `ui/overlayPosition`, `ui/languagePair`, the `check` icon. New: `Translatable`, `TranslateProvider`, `TranslateControl`, the button and panel components with their CSS modules. New tokens: none; no new radius or shadow.

### Visual plan

**Button (all three pages).** Primary: the lesson text; secondary: the button; nothing else changes. `Button` secondary on `--color-surface` with `--shadow-overlay`, `--control-height`; `--space-group` from the selection (clear of the letters and of touch handles; in a line with an input the highlight may reach the button); `user-select: none`.

**Too long.** Button dimmed; hint beside it in a surface box (`--text-small`, `--color-text-muted`, border, `--radius`).

**Panel from 64rem.** Primary: the translation (`--text-reading`, `--color-text`). Secondary: the selected words (`--color-text-muted`), "Add to dictionary" (secondary). Tertiary: the language pair (`--text-small`, muted), the close icon button. `--picker-width`, padding `--space-block`, groups `--space-group`, rows `--space-adjacent`, `overflow-wrap: anywhere`, scrolls inside; control border, `--radius`, `--shadow-overlay`.

**Sheet below 64rem.** Same order, full width, top corners `--radius`, `--shadow-overlay`, no backdrop, no drag handle, at most half the window, `overscroll-behavior: contain`; no safe-area padding of its own, the tab bar is under it on all three pages.

**States in the panel.** Loading: words, busy button, close; no spinner. Success: translation, then add for a student. Error: danger `StatusMessage`, retry secondary. Added: plain text with `check` (`--color-success-text`), in the button's place.

**Homework page.** As above; from 64rem button and popover stay above the sticky bar where there is room above the words (decision 7); below 64rem the bar is not considered. z-index above the sticky bar and the tab bar. Sent, returned and read-only homework look the same.

**Preview.** As the lesson page without "Add to dictionary".

### Live-check items

A real translation was not tried: the local stack has no LLM provider and no key (O2). The block says so.

| Route, account | State | Why not a shot |
|---|---|---|
| `/student/courses/:courseId/lessons/:lessonId`, student, native ru, UI ru, 360 | sheet with a long Russian error and a busy add; no sideways scroll; tab bar clear | phone and locale |
| same, iPhone Safari and Android Chrome, real device | native selection menu against the button below; a tap keeps the text | needs a device |
| same, student, UI en, Safari desktop | drag-select inside a test option does not tick it | behaviour |
| `/student/homework/:homeworkId`, student, 1280 | selection just above the homework bar: button and popover stand above the words, not over the bar | Vitest only, no e2e |
| `/student/homework/:homeworkId`, student, ru, 360 | selection low on screen: button and sheet against the homework bar and tab bar; typed answer kept after close | phone |
| same, sent and returned homework, 1280 | the control works, also in a disabled test; the comment is not offered | behaviour |
| `/teacher/courses/:courseId/lessons/:lessonId/preview`, teacher, ru, 360 | sheet without add; formula and table inside text | phone |
| lesson page, student, 1280, keyboard with caret browsing (F7) | Tab reaches the button, Escape returns focus | keyboard |
| lesson page, 200% zoom, 1280 | the panel fits and scrolls | zoom |

### Design rules in play

Valid for this change only; on a conflict `design-code.md` wins.

- "accent ... for actions and place, never for status"; "Status is never colour alone". (`design-code.md#Direction`)
- "`--shadow-overlay` ... overlays only: dialog, tooltip, menu, picker". (`design-code.md#Tokens/Shape and motion`)
- One `--radius`; transitions on background, border, colour, opacity only; "Buttons never touch fields, cards or each other". (`design-code.md#Space and shape`)
- Loading: "the button is disabled, its label becomes the progressive form, aria-busy=true, width does not change". (`design-code.md#States`)
- A pending retry keeps focus with `aria-disabled`. (`design-code.md#States`)
- Danger banner `role="alert"`, neutral/success `role="status"`, retry button below. (`design-code.md#Components/Banner`)
- Popover look: control border, `--radius`, surface, `--shadow-overlay`; Escape closes and returns focus to the trigger; an outside click leaves focus where clicked. (`design-code.md#Components/Menu`)
- Close may be an icon-only button with a tooltip. (`design-code.md#Buttons, icons and tooltips/Tooltips and icon-only buttons`)
- Sentence case, no apologies; ru: вы, infinitive on action buttons, busy labels as nouns with «…», ё, non-breaking space after one-letter words. (`design-code.md#Copy and languages`)
- Focus never to `<body>`; sticky bottom bars reserve their height; content blocks carry the course `lang`. (`design-code.md#Accessibility`)
- Runtime overlay geometry via `style.setProperty` in a `src/ui` helper. (`design-code.md#Departures from the project rules`)
- Tokens only; pages import no CSS and set no `className`; native elements first; 24px target floor; no icon libraries. (`project-rules.md#C3, C5, C7, C9, C16`)
- `overscroll-behavior: contain` in sheets; `env(safe-area-inset-*)`; no layout reads in render; async updates announced politely. (`checklist.md`)
- A down-event must not trigger the action. (`accessibility-wcag22.md#2.5.2`)
- A focused element is not fully hidden by author content. (`accessibility-wcag22.md#2.4.11`)
- The language of a passage is programmatic. (`accessibility-wcag22.md#3.1.2`)
- Status messages are announced without moving focus. (`accessibility-wcag22.md#4.1.3`)

### Shot list

1280x800, student native `ru`, UI `en`, mocked translate. No "before" shots: the page looks the same without a selection.

1. Lesson page, words selected, button shown (full): the trigger in context.
2. Lesson page, popover with translation and add button (full): the main state.
3. Homework page, popover over an item (full): the sticky bar coexists.
4. Teacher preview, popover without add (full).
5. Crops: loading; limit error; unavailable with "Try again"; network error; refused words (the longest text); adding; add failed; dictionary full; added; long selected words with a long translation; the pending "Try again". The dimmed button with its hint is a full screen, so its place by the selection shows.

### Proposed `design-code.md` text (not edited here; for the PR block "Decisions to check")

A new "Components" subsection, plus "selection translation" added to the `--shadow-overlay` use list:

> ### Selection translation
> A secondary "Translate" button floats by a selection inside lesson item text; it takes no layout space. The result is a non-modal dialog with the overlay look of the menu: from `64rem` a popover of `--picker-width` by the selection; below it a sheet on the bottom edge above the tab bar, at most half the window high, scrolling inside, with `env(safe-area-inset-bottom)` where no tab bar is under it. The popover does not cover the button. It holds the selected words, the translation, the language pair, a close icon button and at most one action.

## Tests

- Vitest: the text module; marks per type; body and URL per page; limits, window, hidden cases; every panel and add state; focus, Tab out, outside press; no storage or console writes. The placement function is tested with plain rectangles. jsdom has no `Range.getBoundingClientRect`: stub it per test. Selections are made with `Range` and a dispatched `selectionchange`, with fake timers for the settle delay.
- e2e (new `e2e/translate.spec.ts`, translate and vocabulary answered by `page.route`, seed as `e2e/studentSetup.ts`, hold with `e2e/hold.ts`): R1-S22 (one test per project; the placement rules are also in Vitest), R4-S1, R4-S2, R4-S3 and a real-selection run of R4-S4. Select by setting a DOM range in the page, not by mouse coordinates that depend on fonts. R4-S3 clicks the text before setting the range, or Tab may start at the top of the page, and skips phone-safari by the `SKIP_WEBKIT_PHONE` convention. No agent runs e2e before the merge, so each spec is read once more before the code gate.

## Risks / Trade-offs

- [A word split by markup or an entity gets the `refused` text] -> D17, filed as #1153; the text asks for other words first, since a reload loses unsent answers.
- [A double-click to select a word in a radio or checkbox label acts as one click: its first click replaces a radio pick and toggles a checkbox] -> accepted for v1 (D18): the pick is visible and nothing is sent until the answer button; for the PR block "Decisions to check".
- [Safari may tick an option after a drag-select] -> the guard; live-check item.
- [iOS collapses the selection on tap; its menu position is unverified] -> captured data and delayed hiding; live-check on a device.
- [New `span`s in gap sentences could break tests that read child nodes] -> the spans keep the same text; run those item tests in the slice.
- [WebKit may not Tab to buttons in the phone-safari project] -> the Tab check skips it by `SKIP_WEBKIT_PHONE`, as the existing keyboard specs do.
