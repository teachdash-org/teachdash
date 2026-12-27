# Design

## Context

`ui/Rail.tsx` holds a static link list per role; no data is loaded for navigation. `AppFrame` survives page changes but unmounts on the public pages (`/login`, `/join`, `/set-password`, `/verify-email`); `Rail` remounts at each 64rem crossing. No Flyway migration, no dependency.

## Goals / Non-Goals

Goal: web-client R36, the student's Dictionary entry. Non-goals: see the proposal, "Out of scope".

## Decisions

### 1. State above the routes, keyed by sign-in

`App` holds `useState<string>()`: the key `${currentSessionEpoch()}:${user.id}` for which the entry is shown, and hands it with its setter to `AppFrame`. Only "shown" is stored. `shown = stored === key` is derived while rendering, so no frame shows the previous account's value. Every sign-in and Log out moves the epoch.

Not web storage: it would outlive a reload and need its own clearing. Not a module variable: it outlives the sign-in and leaks between the tests of a file. Not state in `AppFrame` or `Rail`: lost on a `/join` round trip or a 64rem crossing.

### 2. Where it is read

A hook called by `AppFrame` (so never on a public page), only for a `STUDENT`. It does nothing when `stored === key`. Its effect passes an `AbortSignal` to the reads, and the cleanup aborts it; an answer is stored only while the signal is not aborted. Against an earlier sign-in's late answer, the abort check and the key (taken when the read starts) each alone keep it from showing the new sign-in's entry, and only the abort check keeps it from overwriting the new sign-in's stored key, which would hide a shown entry and read again. A "hidden" answer is not stored, so a new mount of the frame reads again.

### 3. The rule in one function

`api/dictionaryEntry.ts`:

```ts
export async function readDictionaryEntry(signal: AbortSignal): Promise<boolean> {
  try {
    const courses = await listMyCourses(signal)
    if (courses.some((course) => course.targetLanguage !== null)) return true
    const { total } = await listVocabulary({ page: 0, size: 1, signal })
    return total > 0
  } catch {
    return true
  }
}
```

One `try` around both: a failed courses read sends no dictionary read. A 401 and a 403 go through the session handlers of `apiRequest` as for any read. #1292 changes two expressions: `courses.some(...)` becomes `courses.length > 0`, and the dictionary read asks for every kind (`kind=ALL`, a parameter `listVocabulary` gets then).

The page's own courses read is repeated on `/student` and course pages. Sharing it needs a cache in the API layer; not worth it.

### 4. Rail and focus

`Rail` gets a flag that leaves `/student/vocabulary` out of its links, before the bar is split, so "More" follows from the count (R47).

On a phone the arriving entry moves "Teachers" under "More" and removes its link. Just before storing "shown", the hook's owner notes the focused element if it is inside `[data-frame-layout]`, and the hook stores "shown" with `flushSync`, so no input event can move the focus between the note and the commit. In a layout effect of that commit, if that element is no longer connected, focus goes to the "More" button. Any other focus, and "Teachers" on the wide rail, stays connected and is not touched.

## Risks / Trade-offs

- A test backend without the mock answers the new read 401 and ends the session → the module is mocked in `test-setup.ts`.
- A tap on "Teachers" just as the answer arrives lands on "More" → accepted (D7).
- A Profile menu already open on the wide rail keeps its height when the link appears → needs a click within the first request; accepted.

## UI design

### Screens touched

The signed-in student frame (every student page); `/student/vocabulary` unchanged, only its navigation.

### Layout (desktop and 360 px)

Desktop: rail Home, Homework, Teachers, [Dictionary], Profile. 360 px: without the entry Home, Homework, Teachers, Profile; with it Home, Homework, More, Profile, as today. Four columns in both.

### States per screen

Pending and hidden look the same: no link, no placeholder, no spinner. Success: the link appears, no animation. Error: a failed read shows the link; no message. Empty and disabled: none.

### Copy

None new; `rail.dictionary`, `rail.teachers`, `rail.more`.

### A11y

Focus order follows the links shown. Phone: focus from the removed "Teachers" link goes to "More". No `aria-current` item on `/student/vocabulary` without the entry.

### Components and tokens

Existing `Rail` and its tokens. No new component or token.

### Visual plan

No new element, token or string. Navigation only.

**Student frame, entry hidden or pending (wide).** Rail: wordmark, Home, Homework, Teachers, Profile. Primary is the current item (white tab, 3px accent bar); others muted icon + word. No gap or placeholder where Dictionary would be.
**Student frame, entry hidden or pending (below 64rem).** Bar: Home, Homework, Teachers, Profile; 4 equal columns; no "More".
**Student frame, entry shown.** As today: rail has Dictionary after Teachers; bar has Home, Homework, More, Profile, with Teachers and Dictionary in the menu.
**Transition pending to shown.** Instant, no animation. Focus on the phone "Teachers" tab goes to "More"; any other focus stays.
**`/student/vocabulary` without entry.** Page unchanged; no current nav item.
Tokens: existing rail tokens only. Density: unchanged.

### Live-check items

- `/student`, student without course or words, en and ru, 360 and 320 px: 4 columns, no "More", labels whole. Phone is not shot.
- Same account, 64rem-79rem and 1920: rail with 3 entries.
- `/student`, student with a language course, 360 px, ru: entry under "More" after load; note the slot swap on reload (Slow 3G). Timing is not a shot.
- Phone, hold Tab focus on "Teachers" while the courses request is delayed: focus lands on "More". Vitest covers; real browser check.
- Log out, sign in as a second student without a course in the same tab: no Dictionary at any moment.
- Teacher assigns a language course: after reload the student sees the entry.

### Shot list

Desktop 1280x800. Two states only, so 2 full screens plus one crop (below the usual 3-5: the change shows or hides one rail link).

- Hidden (wide): `student-home-no-language.png`, full, `/student`, course without target language and no words, rail of 3. Before shot too (rail of 4).
- `/student/vocabulary` without entry: `dictionary-by-address.png`, full, same student, no current item.
- Shown: `rail-language-course.png`, crop of the rail, student with a language course.
- Shown by a word: no shot: same rail as `rail-language-course.png`; Vitest S38.
- Hidden or pending (below 64rem): no shot: phone is not shot (Vitest, e2e, live check).
- Pending, failed reads, 401: no shot: Vitest.
- Transition and focus move: no shot: Vitest, live check.

### Design rules in play

Valid for this change only; on a conflict `design-code.md` wins.

- design-code.md#Components/Rail and phone tab bar: "items are `--rail-item-height` high, the icon (`--icon-size-rail`, muted) above a `--text-small` label"; "A role's item is current on its own routes only, each item with its own match, so at most one role item is current".
- Same: "Narrow: the rail becomes a fixed bottom tab bar of 2 to 4 columns, never more than 4". "When the role's links plus Profile would make more than 4, the bar shows the first two links, "More" [...], then Profile, and the other links are in the "More" menu".
- Same: "The items share the width equally, with a minimum `--tabbar-height` plus any browser-exposed bottom safe-area inset."
- design-code.md#States: "A list of unknown height reserves no space: the content grows downward. Space is reserved for what has a known height".
- design-code.md#States: "Selected / current: `aria-current` (`page` in the rail and the "More" menu)".
- design-code.md#Accessibility: "`aria-current="page"` on the current rail item ("More" too when the page is one of its links)".
- design-code.md#Accessibility: "When the pressed control disappears, focus moves to a named target, never to `<body>`".
- design-code.md#Copy and languages: "Russian rail labels are short words chosen for the rail: Курсы, Ученики, Главная, Задания, Учителя, Ещё, Профиль".
- design-code.md#Layout and screens: "Wide is `64rem` and up (rail); narrow is below"; "At 360 every page fits without horizontal scroll".
- project-rules.md: "Controls go exactly where the spec says."

## Text for design-code.md (PR block, not edited)

In `.agents/design/design-code.md`, section "Rail and phone tab bar", at the end of the third bullet's list of the student's items (after "Teachers (`people` icon, `rail.teachers`, opens `/student/teachers`, added by #36) and Profile."):

> Dictionary (`book`, `rail.dictionary`) shows only for a student with a language course or saved words.

## Decisions to check

Engineer must look:

- **D9, D13.** The delta is smaller than the issue names: only `web-client` R36. R47's text already covers a list of three links; `web-vocabulary` R2 does not name the entry. R36's sentence ("Unless they say otherwise, all specs assume it shown and ignore its reads.") covers the requirements and scenarios of every capability, so `web-homework` R12, `web-student-content` R1-S1 and R3, and `web-vocabulary` R1-S2 and R6-S5 are not modified.

Routine:

- **D2.** "While the session lasts" is in memory, per sign-in.
- **D4.** No live update during the session.
- **D5.** The dictionary page by address has no current item and no entry.
- **D7.** The phone's slot 3 changes from "Teachers" to "More" on each full load of a language student.
- The changed tests: R36-S34's GIVEN and the e2e mocks of tasks.md 2.1.
- **D10.** The `design-code.md` sentence above.
