import type { IconName } from '../ui/icons'

// The catalogue of the 20 item types (web-content-items R12): the picker's order, each type's
// group, icon and the i18n keys of its names and description. It holds data only, no editor
// part: a type's registry entry takes its parts from the row of its code.

export type CatalogueGroup =
  'material' | 'gaps' | 'questions' | 'orderMatch' | 'recorded'

export type CatalogueRow = {
  code: string
  group: CatalogueGroup
  icon: IconName
  names: { short: string; full: string; description: string }
}

// A type's keys are `items.types.<key>.short`, `.full` and `.description`.
function row(
  code: string,
  key: string,
  group: CatalogueGroup,
  icon: IconName,
): CatalogueRow {
  return {
    code,
    group,
    icon,
    names: {
      short: `items.types.${key}.short`,
      full: `items.types.${key}.full`,
      description: `items.types.${key}.description`,
    },
  }
}

export const CATALOGUE: readonly CatalogueRow[] = [
  row('theory', 'theory', 'material', 'tTheory'),
  row('image', 'image', 'material', 'tImage'),
  row('audio', 'audio', 'material', 'tAudio'),
  row('video', 'video', 'material', 'tVideo'),
  row('link', 'link', 'material', 'tLink'),
  row('embed', 'embed', 'material', 'tEmbed'),
  row('wordlist', 'wordlist', 'material', 'book'),
  row('gap-fill', 'gapFill', 'gaps', 'tType'),
  row('dropdown', 'dropdown', 'gaps', 'tPick'),
  row('gap-fill-word-box', 'gapFillWordBox', 'gaps', 'tWordBox'),
  row('test', 'test', 'questions', 'tTest'),
  row('true-false', 'trueFalse', 'questions', 'tTrueFalse'),
  row('numeric', 'numeric', 'questions', 'tNumeric'),
  row('free-text', 'freeText', 'questions', 'tFreeText'),
  row('matching', 'matching', 'orderMatch', 'tMatching'),
  row('reorder', 'reorder', 'orderMatch', 'tReorder'),
  row('sort', 'sort', 'orderMatch', 'tSort'),
  row('label-pictures', 'labelPictures', 'orderMatch', 'tLabelPictures'),
  row('voice-recording', 'voiceRecording', 'recorded', 'tVoiceRecording'),
  row('photo-answer', 'photoAnswer', 'recorded', 'tPhotoAnswer'),
]

// The groups in the picker's order, each with the i18n key of its label.
export const CATALOGUE_GROUPS: readonly {
  id: CatalogueGroup
  label: string
}[] = [
  { id: 'material', label: 'items.groups.material' },
  { id: 'gaps', label: 'items.groups.gaps' },
  { id: 'questions', label: 'items.groups.questions' },
  { id: 'orderMatch', label: 'items.groups.orderMatch' },
  { id: 'recorded', label: 'items.groups.recorded' },
]

export function catalogueRow(code: string): CatalogueRow | undefined {
  return CATALOGUE.find((entry) => entry.code === code)
}

// The row of a code that is known to be in the catalogue (a registry entry's own code).
export function catalogueRowOf(code: string): CatalogueRow {
  const found = catalogueRow(code)
  if (found === undefined) {
    throw new Error(`Item type ${code} is not in the catalogue`)
  }
  return found
}
