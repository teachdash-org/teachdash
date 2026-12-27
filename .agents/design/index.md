# Design source index

The one place that says what the frontend roles read: the core files, the always-read rule, the doubt triggers, the precedence and the tables from topic to section. The role files point here. A heading renamed in a source updates this file in the same change.

## Core files

Every frontend role reads `product-brief.md`, `project-rules.md` and this file first. `design-code.md` is read by section, as below, not whole. The first `frontend-researcher` of a change reads all the sources in full once and writes the "Design rules in play" excerpt; the other roles read that excerpt. For a change with `UI design: none` there is no excerpt and roles read the core files and this index.

`ui-ux-pro-max/` is query-only for every role: read-only `search.py` queries or grep, never the data files read whole. The other files are read on demand.

## Reference form

`file#Heading` is the text of a `##` or `###` heading in that file. A heading that repeats in `design-code.md` is written with its parent: `design-code.md#Tokens/Colour` is the `###` Colour under `## Tokens`; `design-code.md#Colour` is the top-level `## Colour`. Same for Type and Layout (`#Tokens/Layout` against `#Layout and screens`).

## Always-read rule

The `frontend-implementer`, the `frontend-spec-critic`, the `code-gate-reviewer` and the `visual-reviewer` read:

- always: Tokens (its subsections except the Rename map, which is reference) and States;
- when the change has buttons, icons or tooltips: "Buttons, icons and tooltips";
- per touched component: Components, the rows of the components the change touches; per touched screen: "Layout and screens".

Doubt triggers send a role to any other row, or to a full source, and are the only reasons to read beyond the rule above: a rule needed for the work is not in the excerpt; the excerpt conflicts with a screenshot, the code or the visual plan; a component or screen is not covered by the excerpt; the role's checklist points to a source section. The role gives the trigger in "Sources used". The `visual-reviewer` does not use doubt triggers for the visual sources: it reads by the table "Visual sources" below.

## Precedence

the change's spec > design code > `project-rules.md` > `visual-criteria.md` > vendored sources

The design code is `design-code.md`; #171 records the chosen direction and the token plan there. Where a source says something else, follow the one higher in the line (C0). The vendored sources are adapted copies: their own Title Case, uppercase labels, web fonts, raw values and scores are already removed.

A change which alters a behaviour stated in a `.agents/design/` file updates that file in the same PR. That sentence counts as a requested change: the edit may be made without asking again (the permission files ask first for edits under `.agents/design/**`).

## design-code.md

| Topic or component | Section |
|---|---|
| Direction, look and feel | `design-code.md#Direction` |
| Tokens (all subsections below except the Rename map, which is reference, read when a change renames tokens) | `design-code.md#Tokens` |
| Colour tokens | `design-code.md#Tokens/Colour` |
| Type tokens | `design-code.md#Tokens/Type` |
| Space tokens (named by role) | `design-code.md#Tokens/Space (named by role)` |
| Shape and motion tokens | `design-code.md#Tokens/Shape and motion` |
| Control and icon tokens | `design-code.md#Tokens/Controls and icons` |
| Layout tokens and containers | `design-code.md#Tokens/Layout` |
| Rename map (reference, read when a change renames tokens; not a rule) | `design-code.md#Tokens/Rename map from today's tokens` |
| Colour use | `design-code.md#Colour` |
| Type use | `design-code.md#Type` |
| Space and shape use | `design-code.md#Space and shape` |
| States: focus, hover, active, disabled, loading, error, empty, selected | `design-code.md#States` |
| Buttons, icons and tooltips (all subsections below) | `design-code.md#Buttons, icons and tooltips` |
| Button roles | `design-code.md#Buttons, icons and tooltips/Button roles` |
| Icons | `design-code.md#Buttons, icons and tooltips/Icons` |
| Tooltips and icon-only buttons | `design-code.md#Buttons, icons and tooltips/Tooltips and icon-only buttons` |
| Components (all subsections below) | `design-code.md#Components` |
| Fields | `design-code.md#Components/Fields` |
| Badge | `design-code.md#Components/Badge` |
| Banner | `design-code.md#Components/Banner` |
| Dialog | `design-code.md#Components/Dialog` |
| Menu | `design-code.md#Components/Menu` |
| Rail, phone tab bar, and occupied-height clearance | `design-code.md#Components/Rail and phone tab bar`, `design-code.md#Tokens/Layout`, `design-code.md#Accessibility` |
| Page header | `design-code.md#Components/Page header` |
| Data table (including the join-link panel and `Panel`) | `design-code.md#Components/Data table` |
| Search field, pager, live status (admin teacher list, teacher Students page) | `design-code.md#Components/Data table`, `design-code.md#Components/Fields` |
| Short link list | `design-code.md#Components/Short link list` |
| Tree (lesson tree) | `design-code.md#Components/Tree (lesson tree)` |
| Builder | `design-code.md#Components/Builder` |
| Lesson and homework (student) | `design-code.md#Components/Lesson and homework (student)` |
| Login, set-password and the join page (`/join`) | `design-code.md#Components/Login and set-password` |
| Layout and screens | `design-code.md#Layout and screens` |
| Copy and languages | `design-code.md#Copy and languages` |
| Accessibility | `design-code.md#Accessibility` |
| Departures from the project rules | `design-code.md#Departures from the project rules` |
| Deferred | `design-code.md#Deferred` |
| Redesign plan | `design-code.md#Redesign plan` |

## Small files

| Topic | File |
|---|---|
| Project rules (C-numbered rules) | `project-rules.md` |
| Visual criteria (yardstick for self-critique and review) | `visual-criteria.md` |
| Product brief | `product-brief.md` |
| Web interface checklist | `checklist.md` |
| Critique rubric | `critique-rubric.md` |
| Accessibility checks | `accessibility.md` |
| Copy and design principles | `frontend-design-copy.md`, `frontend-design-principles.md` |
| Layout patterns | `refactoring-ui.md`, `refactoring-ui-patterns.md`, `visual-layout.md` |
| Colour and type passes | `visual-colour.md`, `visual-type.md`, `visual-passes.md` |

## Visual sources

The `visual-reviewer` checks the diff and the shot list against this table and reads every source that matches. A new screen matches all its types.

| The diff or the shots show | Read |
|---|---|
| Typography (a font, size, weight, line height or text style) | `visual-type.md` |
| Colours or colour tokens | `visual-colour.md` |
| A new layout or grid | `visual-layout.md` |
| A new component type | the matching section of `refactoring-ui-patterns.md` |

`refactoring-ui.md`, `frontend-design-principles.md` and `visual-passes.md` are not read by the visual-reviewer; the first researcher reads them and quotes what applies in the excerpt.

In this project only desktop is shot (1280x800 and state crops). A source rule to verify every viewport or locale is met by the phone Playwright projects, the `code-gate-reviewer`'s code check and the PR "Live check" block. This note overrides `visual-passes.md` ("Verify every supported viewport") and `visual-layout.md` ("Inspect representative states and viewports").
