# Design: ui-audio-script-hidden

## Context

`frontend/src/items/audio/Editor.tsx` reads the box as `scriptHidden === true` (`fieldsOf`) and sends the flag whenever the box is ticked (`payloadOf`). A draft is a synthetic item whose payload is `draftPayload` (`{}` for audio), and the Editor gets no draft/stored flag. After an upload a draft's payload is `{mediaId}`, the same as a stored item with no script. See proposal.md for the decisions.

No new dependency. No Flyway migration.

## Goals / Non-Goals

**Goals:** a teacher who types a first script gets it hidden unless they untick the box.

**Non-Goals:** protecting items already saved with a script and no flag (they stay shown, decision 1).

## Decisions

Two expressions change:

- `fieldsOf`: `hidden: scriptHidden === true || (scriptHidden === undefined && isBlank(script))`, computed from the string-or-empty `script`.
- `payloadOf`: `...(hidden && !isBlank(script) ? { scriptHidden: true } : {})`.

The header comments of `payloadOf` and `AudioEditor` say the same. Both expressions are needed: with `fieldsOf` alone the flag would be sent with a blank script.

Alternatives rejected:

- `draftPayload: { scriptHidden: true }`: with decision 2 the first emit with a blank script drops the flag, so it would live only in the Editor's local state. The pane is mounted anew when the window crosses 64rem, the box would come back unticked and a script typed next would be shown. It would also make an untouched draft differ from its base after an upload or a tick and untick, and would change R1-S1.
- An `isDraft` prop on `EditorProps`: changes `EditorProps` and `EditorPane`, still loses the state on a remount, and shows at once a script typed later into a saved script-less item.

The reset at the top of the Editor (it compares `payloadOf` of the payload and of the local fields) needs no change: with a blank script both sides leave the flag out, so a toggled box keeps its state.

## Risks / Trade-offs

- [A teacher unticks before typing, then the window crosses 64rem or the item is reopened] the box is ticked again → students see less, not more; the teacher unticks once more.
- [A saved item with a shown script: the teacher deletes all of it, saves and reopens] the box is ticked and a new script is hidden → accepted.
- [A stored flag with no script] the item opens ticked and not dirty, and after any edit the flag leaves the payload, so typing a letter and deleting it leaves "Unsaved changes" with nothing visibly changed → accepted effect of decision 2.
- [Items saved with a script and no flag] stay shown → decision 1.

## UI design

### Screens touched

The audio item editor (lesson page, builder editor pane).

### Layout (desktop and 360 px)

Unchanged: the `--space-block` column of `Editor.module.css`; at 360 px the box and its label stack and wrap as today.

### States per screen

- Empty (new draft): the box is ticked, also before a file or a script exists.
- Stored item with no script and no flag, or with a flag and no script: the box is ticked, footer "Saved".
- Stored item with a script: unchanged, the box shows the stored value.
- Error, loading, disabled: unchanged; the box stays enabled with a blank script.
- Success: after the first Save with the box ticked, "How students see it" shows the player and no "Show transcript".

### Copy (i18n keys and text)

No new or changed string. `items.audio.hide`: "Hide the script from students" / «Скрыть текст от учеников».

### A11y

Unchanged: native checkbox through `Choice`, no autofocus, tab order Title, "Choose file", script, checkbox, "Save", "Discard"; Space toggles; no new `aria-*`.

### Components and tokens

Reused: `Choice`, `TextArea`, `MediaUpload`. No new component or token.

### Visual plan

No new component, token or string. One screen: the audio item editor (lesson page, builder editor pane).

**New draft (from the picker)**

- Hierarchy unchanged: primary "Save"; then the upload control and script; the checkbox and "Discard" after.
- Change: "Hide the script from students" starts ticked, also before a file or a script exists.
- Layout, density, tokens: unchanged (`Editor.module.css`, `--space-block` column, native accent box).

**Saved item with no script and no flag**

- The box shows ticked; footer "Saved"; nothing else differs.

**Saved item with a script**

- Unchanged: the box shows the stored value.

**After the first Save with the box ticked**

- "How students see it" shows the player and no "Show transcript" (existing look).

### Live-check items

- `/teacher/courses/<c>/lessons/<l>?item=new` (picker, "Audio"), teacher, `ru`, 1280: the box is ticked and «Скрыть текст от учеников» reads on one line. Not a shot: other locale.
- Same, teacher, `en` and `ru`, 360 px: the ticked box and label stack and wrap, no horizontal scroll. Not a shot: phone width (R1-S13 on the phone projects covers the layout).
- Same, teacher, `en`: keyboard only, Tab from the script to the box, Space unticks and ticks, then "Save". Not a shot: interaction.
- Same, teacher, `en`: with a file uploaded and no script, narrow the window below 64rem and back: the box is still ticked. Not a shot: state across widths.
- `/student/courses/<c>/lessons/<l>`, student, `en`: an item with a typed script, saved with the box left ticked, in an open lesson, shows the player and no transcript. Not a shot: existing look (R3-S2).

### Shot list

1280x800, `en`.

- Full: new draft with an uploaded file and a typed script, the box ticked (the one screen the change alters).
- Crop: untouched new draft, script field and checkbox, ticked; "before" crop from `main`, unticked.
- Crop: saved item with no script, checkbox and footer "Saved"; "before" crop from `main`, unticked.
- no shot: unticked box and saved items with a script: look unchanged (R1-S6, R1-S7).
- no shot: preview without the transcript after Save: existing look (R4-S2 browser test, student live-check item).

### Design rules in play

valid for this change only; on a conflict `design-code.md` wins

- "A field is a label (600), the control, an optional hint (`--text-small`, muted) and an error, with `--space-adjacent` between them; fields in a form are `--space-block` apart." (`design-code.md#Components/Fields`)
- "Focus: `:focus-visible` shows a `--border-width-strong` outline in `--color-focus-ring` at `--focus-offset`, on every interactive element; `outline: none` is never used." (`design-code.md#States`)
- "Disabled = `--opacity-disabled`, `cursor: not-allowed` and the native `disabled` attribute" (`design-code.md#Space and shape`)
- "Editor footer: \"Save\" (primary), \"Discard\" (secondary) and a status note (\"Saved\" with `check`, or \"Unsaved changes\", `--text-small`, muted)." (`design-code.md#Components/Builder`)
- "The student preview is \"How students see it\", a `--color-surface-sunken` box in `--text-reading`." (`design-code.md#Components/Builder`)
- "Use native keyboard behavior first (project rules C7)." (`design-code.md#Accessibility`)
- "UI copy is neutral, sentence case, second person, no apologies" (`design-code.md#Copy and languages`)
- "Russian runs 20 to 40 percent longer: layouts absorb it with wrapping and fixed per-language widths" (`design-code.md#Layout and screens`)
- "Checkboxes/radios: label + control share single hit target (no dead zones)" (`checklist.md#Forms`)
- "Warn before navigation with unsaved changes (`beforeunload` or router guard)" (`checklist.md#Forms`)
- "sensible defaults; clear labels that prevent misunderstanding" (`critique-rubric.md#5. Error prevention`)
- "If it is said elsewhere, do not repeat it here." (`visual-passes.md#Distill`)
- "Tokens only. Reuse an existing token first" (`project-rules.md#Resolved conflicts`, C3)
