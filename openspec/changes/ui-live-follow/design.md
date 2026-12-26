# Design

## Context

- `PUT /api/teacher/live-sessions/{id}/state` takes `{partId, itemId}`, both keys always, each an id or null; 204. A same-value write sends no event. Refusals: 404 (session, part or item not found), 409 `LIVE_SESSION_ENDED`, 409 `ITEM_TEACHER_ONLY`, 400 (an item of another part). `GET` of the same path gives `{partId, itemId, updatedAt}`, 404 once ended.
- The first stream event `state` carries `sessionId`, `partId`, `itemId`; `state-changed` carries `partId`, `itemId`. Both go to every stream of the session, the writer's tab included. Quick changes may coalesce. A deleted, hidden or moved focused item gives `itemId: null`; a deleted focused part gives both null; new content sends nothing.
- `useLiveStream` already delivers both events; neither page uses `partId` or `itemId` yet.
- Both pages show all parts as `h2` sections in one document scroll: no tabs, no collapse.
- The student's `reload()` remounts the items and drops typed text, so following never reloads.

## Goals / Non-Goals

**Goals:** the follow behaviour in own files, with the smallest edits in the files #506 also changes.

**Non-Goals:** a lesson re-read on either page; holding a jump; storing the checkbox; a switch component.

## Decisions

### Files

New, all of this change's own:

| File | Holds |
|---|---|
| `pages/useLiveFollow.ts` | teacher: shown state, write, refusals, announcement |
| `pages/useFollowTeacher.ts` | student: held and applied state, following, jump, announcement |
| `ui/FollowActions.tsx` (+ css) | one quiet follow row with its badge and failure banner |
| `ui/FollowMark.tsx` (+ css) | the highlight and its badge |
| `ui/FollowBar.tsx` (+ css) | the student's bottom bar |

Changed: `api/liveSessions.ts` gets `putLiveState` and `getLiveState` (with a shape check). `LessonParts` gets optional `partExtra(partId)` and `itemExtra(item, partId)`; `StudentLessonParts` gets the same kind of optional slots plus anchor ids and the current block. `LessonItemView` and `LessonItem` pass through optional `anchorId`, `current` and `extra` (a node after the title, outside `Translatable`). The slots know nothing of following, so #506 can put its counter in `itemExtra`; `LessonPreviewPage` and `StudentLessonPage` pass none and do not change. Strings go under `live.follow.*`.

Shared with #506, edits kept minimal: `LiveTeacherPage.tsx` (the hook call, two stream handlers, the `LessonParts` props, the head action), `LessonParts.tsx`, `en.json`, `ru.json`, `LiveTeacherPage.test.tsx` (the R2-S10 loop; new tests go to `LiveTeacherFollow.test.tsx`). Alternative: inline all of it in the two pages; fewer files, larger conflicts.

### Teacher state and writes

- The shown state is set by `state` (only of the session on the page) and by `state-changed`. A counter of those events is taken at each press; on 204 the sent value is applied only if the counter did not move. The re-read after a refusal is applied on the same condition.
- One write at a time: while one is pending, presses of follow buttons are ignored.
- Refusals: 404, 400 and code `ITEM_TEACHER_ONLY` read the state again, then show `changed`; code `LIVE_SESSION_ENDED`, or a 404 of the re-read, sets the page's `ended` flag; any other failure shows `failed`. 401 and 403 keep the rules of `apiRequest`. The banner stands under the row of the pressed button (under the head's buttons for "Clear") and goes at the next press.
- Once the session has ended, the answer of a pending write is ignored.

### Applying the teacher's state (student)

The hook keeps the latest state tagged with its session id (`state-changed` takes the id of the last `state`), the last applied state and `followed`, the last state applied while following. A state is applied only when the lesson of its session is shown. "Target" is the item with that id if the page has it, else the part with that id if the page has it, else none. The highlight is derived from the applied state at each render: its target, or nothing.

| Situation | Highlight | Move | Announce | `followed` | "Go" shown |
|---|---|---|---|---|---|
| lesson not shown yet | none | no | no | unchanged | no bar, or no button |
| new state equal to the last applied | unchanged | no | no | unchanged | unchanged |
| differs, following, has a target | target | to it | yes | = it | no |
| differs, following, no target (both null, or unknown part) | none | no | no | = it | no |
| differs, not following, has a target | target | no | no | unchanged | if it differs from `followed` |
| differs, not following, no target | none | no | no | unchanged | no |
| checkbox ticked, has a target | target | to it | no | = applied | no |
| checkbox ticked, no target | none | no | no | = applied | no |
| "Go" pressed | target | to it, focus on it | no | = applied | no |
| ended | none | no | no | dropped | no bar |

- The move is `scrollIntoView({ block: 'start', behavior: 'instant' })`, run in a layout effect after the highlight and its badge are in the page. Anchors have `scroll-margin-block: var(--space-group)`. Only "Go" calls `focus({ preventScroll: true })`.
- A part's anchor is its `h2` (`Section` `id`, which already makes it a focus target); an item's is its block, with `tabIndex={-1}`.
- The follow state is reset with the session id. A lesson read again keeps it, so nothing moves.

### Bar

`FollowBar` copies the homework bar's pattern (`ui/HomeworkBar.module.css`): sticky, surface fill, divider on top, `--action-bar-height`, above `--live-bar-height` (0 on this page) and, below 64rem, above the tab bar; `useReservedBottomBar` reserves its height and makes the "Translate" button stand above it. In a window matching `SHORT_NARROW_QUERY` it is not sticky and reserves nothing, as the live lesson bar (R4-S31). It needs no new token, radius or shadow, so D5 holds; if the implementer finds that it does, the controls go to the page head and the PR says so.

### Follow rows and the translation

The follow rows and badges on the student's page carry `OWN_UI_ATTRIBUTE`, so selection translation neither captures nor sends their text.

## Risks / Trade-offs

- [Images or embeds loading after a jump push the target out of view] → accepted; the student has the highlight, and unticking and ticking moves again.
- [A phone keyboard is open at a jump: the next keystroke scrolls back to the caret] → accepted by D1.
- [A part or item added after the load cannot be shown] → D2; follow-up issue #1223.
- [#506 changes the same teacher files] → own files and generic slots; the second to merge rebases.
- [On a lesson shorter than the window the sticky bar stands after the content] → as the homework bar; covered by the live check.

## Migration Plan

None: frontend only, no Flyway migration, no new dependency. Rollback is a revert.

## UI design

### Screens touched

`/teacher/live/<sessionId>` and `/student/live`.

### Layout (desktop and 360 px)

```
Teacher                                   Student
h1, started, connected count              h1, started, teacher line
[Clear] [End live lesson]                 Part (h2)
Part (h2)                                 [badge: Teacher is here]   (part only)
[Bring students here] [Current part]      |  [badge] Item title      (item)
  Item title                              |  content
  [Focus] [In focus]                      ...
  content                                 --------------------------------------
                                          [x] Following the teacher   [Go ...]
```

Desktop: the existing columns. 360 px: head buttons and follow rows wrap, the badge under the button; the bar is above the tab bar, and when checkbox and button do not fit one row they stack with the button full width. No horizontal scroll; long titles `overflow-wrap: anywhere`.

### States per screen

| State | Teacher | Student |
|---|---|---|
| loading, load error, not found, no live lesson, lesson not available | no follow control | no bar, no highlight |
| before the first `state` | buttons usable, no badge, "Clear" `aria-disabled` | bar with the checkbox only |
| empty (nothing set) | no badge, "Clear" `aria-disabled` | checkbox only, no highlight |
| success | badges; `aria-disabled` on the no-op buttons; announcement | highlight; announcement while following |
| disabled / in progress | pressed button "Sending…"; others ignore presses | none |
| error | danger banner under the row | none (no write) |
| following off, place differs | - | highlight and "Go to the teacher's place" |
| connection lost | controls unchanged, existing notice | bar enabled, highlight stays, existing notice |
| ended | no control, no mark | no bar, no highlight |

### Copy

| Key `live.follow.*` | en | ru |
|---|---|---|
| `bring` | Bring students here | Привести учеников сюда |
| `bringFor` | Bring students here: {{part}} | Привести учеников сюда: {{part}} |
| `focus` | Focus | Выделить |
| `focusFor` | Focus: {{item}} | Выделить: {{item}} |
| `itemNumber` | item {{number}} | задание {{number}} |
| `clear` | Clear | Снять выделение |
| `sending` | Sending… | Отправка… |
| `currentPart` | Current part | Текущая часть |
| `focused` | In focus | Выделено |
| `teacherHere` | Teacher is here | Учитель здесь |
| `following` | Following the teacher | Следовать за учителем |
| `goToTeacher` | Go to the teacher's place | Перейти к месту учителя (U+00A0 after «к») |
| `moved` | Your teacher moved to: {{place}} | Учитель перешёл: {{place}} |
| `sent` | Students were brought to: {{place}} | Ученики направлены: {{place}} |
| `changed` | That part or item has changed. Reload the page. | Эта часть или задание изменились. Обновите страницу. |
| `failed` | The change could not be sent. Try again. | Не удалось отправить изменение. Повторите попытку. |

`{{place}}` and `{{item}}`: the item's title, else "{{part}}, " and `itemNumber`, the number among the part's shown items. A part's place is its title. `sending` joins `BUSY_KEYS`.

### A11y

- Focus order: the head's "Clear", then "End live lesson"; in each part its row after the heading; in each item its row after the title, before the content. Student: the bar after the lesson, checkbox then button.
- Keyboard: native buttons and checkbox, no key handlers.
- `aria-current="true"` on the marked block; badge words, never colour alone. Names contain the visible words (`bringFor`, `focusFor`). `aria-disabled` keeps focus; `busy` disables natively and focus is put back unless moved.
- One new `LiveStatus` per page, in the page before its text changes, cleared before the same text is said again. Failures are `role="alert"` banners.
- Focus after actions: "Go" puts it on the target; an automatic move never moves it; a removed control gives it to the `h1` by the existing end rules.
- The bar's height is reserved, so it hides no focused control.

### Components and tokens

Reused: `Button` (quiet, secondary, `busy`, `ariaDisabled`), `Choice`, `StatusBadge` (neutral, `info` icon), `StatusMessage`, `LiveStatus`, `ButtonRow`, `Section`, `useReservedBottomBar`. New components: `FollowActions`, `FollowMark`, `FollowBar`. New tokens: none. Used: `--color-accent`, `--color-accent-subtle`, `--color-surface`, `--color-divider`, `--border-width`, `--selection-bar-width`, `--action-bar-height`, `--space-adjacent`, `--space-inline`, `--space-group`, `--space-block`, `--space-button-gap`, `--live-bar-height`, `--tabbar-occupied-height`.

### Visual plan

**Teacher, running.** Primary: the lesson content. Secondary: the current part and item badges. Tertiary: "Bring students here", "Focus" (quiet, starting on the content edge by the negative start margin of `design-code.md#Button roles`). Head row: "Clear" (secondary), then "End live lesson", `--space-button-gap`, wrapping. Part: `h2`, then the row, `--space-inline` gap, `--space-group` below. Item: title, row, content; untitled: the row first. One short row per part and item, its height unchanged when the badge appears.

**Teacher, states.** Before the first `state`: no badge, "Clear" dimmed. Sending: "Sending…" at a reserved width. Failed or changed: danger `StatusMessage` directly under that row, `--space-block` below. Lost: unchanged. Ended, loading, load error: no follow controls.

**Student, running.** Primary: the lesson and the highlighted item. Secondary: the "Teacher is here" badge. Tertiary: the bar. Highlight: a `::before` bar of `--selection-bar-width` in `--color-accent` in the start gutter and a `--color-accent-subtle` fill reaching `--space-inline` to each side, by pseudo-element so nothing shifts, no shadow. Part only: the same on the heading row, not the whole part. Badge above the item title or after the part heading. Bar: checkbox left, "Go to the teacher's place" (secondary) right.

**Student, states and 360 px.** Following with nothing set: checkbox only. Off and different: button shown, highlight shown; matching: button gone. Ended, no lesson, loading, load error: no bar, no highlight. Lost: bar enabled, last highlight stays. 360 px: bar above the tab bar, stacked when both do not fit, Russian wraps and is never cut. Very short narrow window: the bar at the end of the page. Teacher at 360 px: head buttons and rows wrap; `--control-height` 2.75rem on touch keeps targets above the floor.

### Live-check items

A teacher and a student account on the local stack, one running session.

| Route, account, locale | State | Why not a shot |
|---|---|---|
| `/student/live`, student, ru, 360 | bar with long Russian labels, button shown, above the tab bar | phone and locale |
| `/student/live`, student, en, 360, on-screen keyboard | teacher moves while the student types: the page scrolls, focus and text stay | needs a device keyboard |
| `/student/live`, student, en, 1280x800 and 360 | move to an item low in a long lesson with images still loading; a short lesson with the bar | motion, timing |
| `/student/live`, student, en | teacher moves while a restart dialog is open | dialog over a moving page |
| `/student/live`, student, ru, screen reader | move announced once, not over "Connection restored." | audio output |
| `/student/live`, student, en, reduced motion | instant move, highlight visible | OS setting |
| `/student/live`, student, en, 400% zoom | bar not fixed, content readable | zoom |
| `/student/live`, student, en, keyboard only | checkbox, "Go", focus after "Go" | focus path |
| `/student/live`, student, en | recording or video playing while the teacher moves | media devices |
| `/teacher/live/<id>`, teacher, ru, 360 | head buttons, part and item rows wrap | phone and locale |
| `/teacher/live/<id>`, teacher, en, two tabs | marks follow the other tab; delete the focused item, then "Focus" a stale one | two sessions |

### Design rules in play

valid for this change only; on a conflict `design-code.md` wins

- `design-code.md#Direction`: "The 3px bar is reserved for these two meanings and is never used as decoration." (current place; selected = `accent-subtle` fill plus the same bar) "Status is never colour alone."
- `design-code.md#Direction`: one accent, "used rarely, for actions and place, never for status".
- `design-code.md#States`: "`:focus-visible` shows a `--border-width-strong` outline ... `outline: none` is never used." "Selected / current: `aria-current` (... `true` for a part or item)".
- `design-code.md#States` Loading: "the button is disabled, its label becomes the progressive form, `aria-busy=\"true\"`, and its width does not change". Error: "A form-level error is a banner."
- `design-code.md#Buttons, icons and tooltips/Button roles`: "Quiet: transparent, text colour, hover fill." Quiet groups under a heading are shifted so the label is on the content edge. "Do not append arrows to button text."
- `design-code.md#Buttons, icons and tooltips/Icons`: "Meanings are fixed" (`eye` is "Preview as student"; `check` marks chosen, saved, just added).
- `design-code.md#Components/Badge`: "Icon (`--icon-size-small`) + word, `--text-small`, weight 600 ... no wrapping." Neutral tone pair.
- `design-code.md#Components/Banner`: "Error banners are `role=\"alert\"`; success and neutral banners are `role=\"status\"`."
- `design-code.md#Space and shape`: "Shadow only on overlays." "Transitions: background-color, border-color, color and opacity only". "Buttons never touch fields, cards or each other (`--space-button-gap`)."
- `design-code.md#Lesson and homework (student)`: "Action bar: sticky at the bottom of the text area (above the tab bar on phones), a divider on top".
- `design-code.md#Accessibility`: "Every sticky or fixed bottom bar ... reserves its height on the scrolling container with `scroll-padding-bottom`". "When the pressed control disappears, focus moves to a named target, never to `<body>`". "nothing is restored when the person moved focus to another control".
- `design-code.md#Copy and languages`: ru action buttons are infinitives, messages imperative, "A busy label on a button is a noun", U+00A0 after one-letter words, «» quotes, «…».
- `design-code.md#Layout and screens`: "At 360 every page fits without horizontal scroll." "Russian runs 20 to 40 percent longer: layouts absorb it with wrapping".
- `project-rules.md#Base rules` / C3, C5: tokens only; pages set no `className`, import no CSS. C6: reduced motion "removes non-essential motion but keeps state feedback". C7: native elements first; no key handlers on buttons. C9/C18: floor 24 CSS px, controls `--control-height`. C10: neutral, second person, no apologies.
- `accessibility.md#Focus not obscured (2.4.11)`: a focused element "must not be entirely hidden by ... sticky headers, footers".
- `accessibility-wcag22.md#Level A (minimum)`: 2.5.3 Label in Name (accessible name contains the visible words); 3.2.1/3.2.2 no unexpected changes on focus or input.
- `accessibility-patterns.md#Live regions and notifications`: the region is in the page before its text changes; clear it before repeating a text.
- `checklist.md#Animation`: "Honor `prefers-reduced-motion`". `checklist.md#Focus States`: "Sticky headers/footers/overlays must not cover the focused element".
- `visual-criteria.md#1. Hierarchy`: one primary element per screen; secondary quieter.

### Shot list

Desktop 1280x800. No "before" full shots: the look changes by added rows only.

1. `/teacher/live/<id>` with a current part and a focused item: the main teacher screen.
2. `/student/live` following, an item highlighted, the bar: the main student screen.
3. `/student/live` following off with "Go to the teacher's place": the second state of that screen.
4. Crop: teacher part and item rows idle, with a "before" crop of the same place from `main`: the added rows.
5. Crop: teacher button "Sending…": reserved width.
6. Crop: teacher failure banner under a row: placement.
7. Crop: teacher head with "Clear" disabled and enabled: two new head states.
8. Crop: student highlight of a part with no item: the other highlight shape.
9. Crop: ended student page, lower edge: bar and highlight gone.
