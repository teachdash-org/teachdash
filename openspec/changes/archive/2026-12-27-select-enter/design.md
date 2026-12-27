# Design

## Context

See proposal.md, "Why". `ui/Select.tsx` renders every labelled native `<select>`; `ui/InlineSelect.tsx` (the dropdown gap) has its own `<select>` and already prevents the Enter `keypress`; `ui/ItemSettingsForm.tsx` does the same on its form for its one select. Selects in forms: the pick answer (`ui/AnswerFrame.tsx` wraps the view in a form), the item and settings forms of the editor, the dialogs and the profile, join and practice start pages.

## Goals / Non-Goals

**Goals:** Enter on a closed `ui/Select` never submits a form.

**Non-Goals:** see proposal.md, "Out of scope".

## Decisions

### The handler sits on the `<select>` of `ui/Select`

`onKeyPress` on the `<select>`: `if (event.key === 'Enter') event.preventDefault()`. Its comment says:

- why: on macOS, Chromium (and Safari, by its source) submits the form on the `keypress` of Enter in a closed select; only a button or a field sends;
- the price: Chromium on Linux and Windows opens the list on that `keypress`, so there Enter no longer opens it; Space still does;
- `keydown` is untouched.

The handler and comment of `ui/ItemSettingsForm.tsx` go: its form has one select, a `ui/Select`. `InlineSelect` is unchanged (D10).

Rejected:

- Prevent only when the select has a form (D8): behaviour would differ between selects.
- A function shared with `InlineSelect` (D10): one more file and an edit of a component that is not broken.

### Departure from the design sources (D9)

`checklist.md#Accessibility` allows key handlers only on custom widgets and `design-code.md#Accessibility` says to use native keyboard behaviour first. This change departs for `<select>`: the spec ranks higher (`index.md#Precedence`) and `InlineSelect` is the precedent. No design file is edited.

### Browser behaviour, closed select

Nothing was reproduced in a browser (D4). The browser sources were read through summaries and excerpts.

| Browser | Enter today | With the change | Status |
|---|---|---|---|
| Chromium macOS | submits (clicks the submit button) | no submit | confirmed in source |
| Chromium Windows and Linux | opens the list | does not open | confirmed in source and Mozilla bug 1715027 |
| Safari/WebKit macOS | submits | no submit | from source, the Cocoa default inferred; a bug comment agrees |
| WebKit GTK/WPE | opens the list | does not open | from source; Playwright's behaviour inferred |
| Firefox | nothing | nothing | confirmed |

Inferred, not confirmed: Enter in an open native list is handled by the list, not by the closed select's `keypress`, so it still picks (live check).

### Tests (D12)

jsdom submits nothing from a key, clicks no button from Enter and opens no native list, so the component tests prove that the `keypress` of Enter is prevented (with `charCode: 13`, else React's handler is never reached), also on a select with no form around it (D8), that `keydown` is not, that the Enter `keypress` of "Check" is not prevented and that a click sends. No e2e is added: Chromium on Linux never submits from a select, so an e2e could not fail without the fix.

## Risks / Trade-offs

- A Windows or Linux keyboard user who opens a list with Enter presses it and nothing happens, also outside a form (the public language select) → Space and Alt+Down open it, the arrow keys change the value (D2, D7).
- A macOS user who started a practice session by Enter on the pair select now uses "Start" → no spec asks for that shortcut.

## UI design

No rendered UI change; only the keyboard behaviour of the select changes.

### Screens touched

No screen changes its look. Behaviour changes wherever `ui/Select` is used.

### Layout (desktop and 360 px)

Unchanged.

### States per screen (empty, error, loading, disabled, success)

Unchanged.

### Copy

None: no i18n key is added or changed.

### A11y

Focus order, `aria-*` and `keydown` are unchanged. Enter on a closed select does nothing; Space opens the list, the arrow keys change the value, Alt+Down opens it on Windows and Linux. Enter on a button or in a text field still sends.

### Components and tokens

`ui/Select` reused; no new component or token.

### Visual plan

no screenshots: no markup, CSS, copy or token change; one event handler. A closed select looks the same, and a still shot shows neither a key press nor the browser's own list.

### Live-check items

Real browser, Chromium on macOS (a unit test cannot show it):

1. `/student/courses/<courseId>/lessons/<lessonId>`, student, en, a "pick" picture-labels item with every picture labelled: Enter on a closed select sends nothing (Network: no `PUT`); Space opens the list; arrows and Enter in the open list pick the option and send nothing; Enter on "Check" sends one `PUT`. Not a shot: a key press and a native list.
2. `/teacher/students`, teacher, en, the "Add student" dialog with name and email filled: Enter on the closed time zone or language select leaves the dialog open and sends nothing; Space opens; Enter in the open list picks. Not a shot: same reason.
3. If at hand, not required: Safari on macOS for item 1; Chromium on Windows or Linux for item 1 (Enter does not open, Space and Alt+Down do). Not a shot: other browsers and systems.

### Design rules in play

valid for this change only; on a conflict `design-code.md` wins

- `index.md#Precedence`: "the change's spec > design code > `project-rules.md` > `visual-criteria.md` > vendored sources".
- `design-code.md#Accessibility`: "Use native keyboard behavior first (project rules C7)."
- `design-code.md#Accessibility`: "After a form request ends, in every form, focus returns to the control that had it when the request started (the field that submitted by Enter, or the submit button)". A select no longer submits by Enter; fields and buttons still do.
- `project-rules.md#Resolved conflicts` C7: "Native elements first (`<button>`, `<a>`, `<input>`, `<select>`, `<dialog>`). Never add key handlers to a `<button>`: it already handles Enter and Space."
- `project-rules.md#Base rules`: "New UI built in a change meets these rules and WCAG 2.2 AA."
- `checklist.md#Accessibility`: "Native elements first [...]: they handle the keyboard; key handlers only on custom widgets, never on a `<button>` (C7)". This change departs for `<select>` by its spec.
- `accessibility.md#Keyboard accessible (2.1)`: "All functionality must be keyboard accessible." The list stays openable by Space.
- `design-code.md#Components/Fields`: "Select: native `<select>`". It stays native; no look changes.
- `critique-rubric.md#5. Error prevention`: "Better than a good error message is a design that prevents the problem."
- `critique-rubric.md#7. Flexibility and efficiency of use`: "keyboard paths for common actions (native controls, Enter to submit)". Enter still submits from fields and buttons.

### Shot list

- Closed select, any screen: no shot: nothing visible changes (`Select.test.tsx`).
- Pick answer after Enter: no shot: covered by the R5-S10 test and live-check item 1.
- Dialog after Enter: no shot: covered by the `Select.test.tsx` test and live-check item 2.
- Open native list: no shot: drawn by the browser; live-check items 1 and 2.
