import { createContext, type ComponentType } from 'react'
import type { IconName } from '../ui/icons'
import { audioEntry } from './audio/entry'
import { dropdownEntry } from './dropdown/entry'
import { embedEntry } from './embed/entry'
import { freeTextEntry } from './free-text/entry'
import { gapFillEntry } from './gapFill/entry'
import { imageEntry } from './image/entry'
import { labelPicturesEntry } from './labelPictures/entry'
import { linkEntry } from './link/entry'
import { matchingEntry } from './matching/entry'
import { numericEntry } from './numeric/entry'
import { photoAnswerEntry } from './photo-answer/entry'
import { reorderEntry } from './reorder/entry'
import { sortEntry } from './sort/entry'
import { testEntry } from './test/entry'
import { theoryEntry } from './theory/entry'
import { trueFalseEntry } from './true-false/entry'
import { videoEntry } from './video/entry'
import { voiceRecordingEntry } from './voice-recording/entry'
import { wordBoxEntry } from './wordBox/entry'
import { wordlistEntry } from './wordlist/entry'

// The item type registry and the contract every item editor plugs into (web-content-items
// R7, design.md decision 1). The picker lists the registered types; a row and the editor
// pane take a type's parts from its entry; a type with no entry is "Other".

// An ISO 639-1 code: the content language of the course (its target language, else its
// instruction language).
export type Lang = string

// A backend field path "payload.<path>" (indexes as numbers, "payload.items.0.text") to its
// error codes.
export type PayloadErrors = Readonly<Record<string, readonly string[]>>

// A check an Editor registers (web-content-items R7-S15): `ItemForm` runs it on submit before
// the Save is sent; the errors it returns reach the Editor through `errors`, as a 400's do,
// and no request is sent. `null`, `undefined` or `{}` is "nothing found".
export type EditorCheck = () => PayloadErrors | null | undefined

export type EditorProps<P> = {
  payload: P
  onChange: (payload: P) => void
  errors: PayloadErrors
  lang: Lang
  // `true` holds the footer's Save until `false` (an upload in progress).
  onBusy: (busy: boolean) => void
  // Registers the Editor's check, or removes it with `null`; the registration ends when the
  // Editor unmounts.
  registerCheck: (check: EditorCheck | null) => void
}

// Without `onAnswer` a View keeps its own state and sends nothing (the teacher's preview);
// with it the answer frame of #135 controls it. `errors` holds the error codes of each unit by
// its index, as `EditorProps.errors` does by path (web-content-items R7-S8). An empty `lang`
// means there is no content language: the View then renders no `lang` attribute.
export type ViewProps<C, A> = {
  content: C
  lang: Lang
  answer?: A
  onAnswer?: (value: A) => void
  disabled?: boolean
  errors?: Readonly<Record<number, readonly string[]>>
}

// What the answer frame passes a `View` that holds files, beside `ViewProps`: the answers the
// server held before, a new array each time; the answer it holds now, whose files stay (every
// other file of `removed` is deleted); whether it holds one at all; and whether the value the
// `View` was mounted with is not stored.
export type RemovedProps = {
  removed?: readonly unknown[]
  kept?: unknown
  replaced?: boolean
  unstored?: boolean
}

// `checked` is the answer the shown result was checked for, with its marks; given only to an
// entry with `marksInView`, and never for a partial result or a changed item.
export type MarkedViewProps<C, A> = ViewProps<C, A> & {
  checked?: { answer: A; marks: unknown; acceptedAnswers: unknown }
}

// `AnswerFrame` draws no `AnswerResult` for a changed item: `marks` and `acceptedAnswers` come
// from the answered snapshot (answers R8), which need not line up with the current content. The
// teacher's results page (`AnswerResultItem`) draws that snapshot, so it always draws it.
export type AnswerResultProps<C, A> = {
  content: C
  answer: A
  // The per-unit marks of a results entry (answers R8); typed by #135.
  marks: unknown
  // The right answer per wrong unit; typed by #135.
  acceptedAnswers: unknown
  // The content language. '' means "no content language" (the course could not be read, D25):
  // render no `lang` attribute then (`lang=""` would mean "unknown language", not "inherit"),
  // and use the UI language for any language-dependent formatting.
  lang: Lang
}

type EntryCommon<P, C, A> = {
  code: string
  autoChecked?: true
  // i18n keys, so #545 can move the texts into the catalogue; a `group` can be added later.
  names: { short: string; full: string; description: string }
  icon: IconName
  // The picker offers the type only for a course with a target language. A stored item of
  // the type is shown and edited in every course.
  needsTargetLanguage?: boolean
  // The text of the item's row in the outline.
  outlineText: (payload: P) => string
  Editor: ComponentType<EditorProps<P>>
  // The student's content, computed on the client.
  project: (payload: P) => C
  // The body of an answer; the default is `{answer: value}` (voice and photo return value).
  answerBody?: (value: A) => unknown
  // A client check run by the answer frame before a send (web-student-content R4-S18): unit
  // errors by index stop the send and reach the `View` as `errors`; `undefined` or `{}` is
  // "nothing found" and the send goes on. Only units the `View` marks belong in the result.
  check?: (
    value: A,
    content: C,
  ) => Readonly<Record<number, readonly string[]>> | undefined
  // The teacher checks the answer, not the backend at once: the submit button reads "Send",
  // not "Check". A function where it depends on the item: it takes the student's content.
  teacherChecked?: true | ((content: C) => boolean)
  // The payload as the draft holds and compares it, so that an optional flag a stored item
  // lacks is no change. It returns the same object each time it is given the same object.
  normalisePayload?: (payload: P) => P
  // Whether an item with this payload takes a limit of attempts; absent means it does. Asked
  // only of an `autoChecked` type.
  attemptsApply?: (payload: P) => boolean
  // Answerable types only.
  AnswerResult?: ComponentType<AnswerResultProps<C, A>>
}

type EntryView<C, A> =
  | {
      // `unknown` rejects a `View` that reads `checked`: a plain `ViewProps` would take it,
      // as its extra prop is optional.
      View: ComponentType<ViewProps<C, A> & { checked?: unknown }>
      marksInView?: never
    }
  | {
      View: ComponentType<MarkedViewProps<C, A>>
      // The `View` marks each unit itself (`checked`), so the answer frame draws no
      // `AnswerResult`; the teacher's results page still does.
      marksInView: true
    }

// `initialPayload` is the payload a new item is created with. A type with no valid one
// returns `null` and then gives `draftPayload`, the incomplete object its Editor starts from,
// never sent as it is (#578).
export type ItemTypeEntry<P = unknown, C = unknown, A = unknown> = EntryCommon<
  P,
  C,
  A
> &
  EntryView<C, A> &
  (
    | {
        initialPayload: (lang: Lang) => P
        draftPayload?: never
        draftFocus?: never
      }
    | {
        initialPayload: (lang: Lang) => P | null
        draftPayload: (lang: Lang) => P
        // A draft of this type puts the focus on the first tabbable control of its Editor
        // instead of the Title field (web-content-items R15-S9).
        draftFocus?: 'editor'
      }
  )

// An entry of any type, as the registry holds it: the payload, content and answer types are
// each in and out positions of an entry, so entries of different types share no narrower type.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyItemTypeEntry = ItemTypeEntry<any, any, any>

// The application's registry, in the picker's order: Theory (#119), then Gap fill (#120), then List choice (#464), then Matching (#465), then Test (#466), then Number answer (#467), then Written answer (#468), then True or false (#469), then Ordering (#470), then Sorting into columns (#471), then Gap fill with a word box (#472), then Video (#475), then Link (#474), then Embed (#547), then Picture labels (#473), then Image (#477), then Audio (#478), then Voice recording (#479), then Photo answer (#480), then Word list (#500).
export const ITEM_TYPES: readonly AnyItemTypeEntry[] = [
  theoryEntry,
  gapFillEntry,
  dropdownEntry,
  matchingEntry,
  testEntry,
  numericEntry,
  freeTextEntry,
  trueFalseEntry,
  reorderEntry,
  sortEntry,
  wordBoxEntry,
  videoEntry,
  linkEntry,
  embedEntry,
  labelPicturesEntry,
  imageEntry,
  audioEntry,
  voiceRecordingEntry,
  photoAnswerEntry,
  wordlistEntry,
]

// The registry the picker, the rows and the editor pane read; a component test gives a stub.
export const ItemTypesContext =
  createContext<readonly AnyItemTypeEntry[]>(ITEM_TYPES)

// The entry of a type, undefined for a type with no entry ("Other").
export function entryFor(
  type: string,
  types: readonly AnyItemTypeEntry[] = ITEM_TYPES,
): AnyItemTypeEntry | undefined {
  return types.find((entry) => entry.code === type)
}

// The i18n keys of a type's short and full name; "Other" for a type with no entry.
export function typeNames(entry: AnyItemTypeEntry | undefined): {
  short: string
  full: string
} {
  return entry
    ? entry.names
    : { short: 'items.types.other.short', full: 'items.types.other.full' }
}
