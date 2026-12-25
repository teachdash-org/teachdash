import i18n from '../../i18n'
import { catalogueRowOf } from '../catalogue'
import { isBlank } from '../isBlank'
import type { ItemTypeEntry } from '../registry'
import { LabelPicturesAnswerResult } from './AnswerResult'
import { check, type Answer } from './answer'
import { LabelPicturesEditor } from './Editor'
import {
  objectOf,
  project,
  textOf,
  type LabelPicturesContent,
  type LabelPicturesPayload,
} from './project'
import { LabelPicturesView } from './View'

// The row's text: "n pictures: first label", "n pictures" for an unlabelled first picture.
// Empty for no picture, `null` and unknown data.
function outlineText(payload: LabelPicturesPayload | null): string {
  const { pictures } = objectOf(payload)
  if (!Array.isArray(pictures) || pictures.length === 0) return ''
  const count = i18n.t('items.labelPictures.outline', {
    count: pictures.length,
  })
  const label = textOf(objectOf(pictures[0]).label)
  return isBlank(label) ? count : `${count}: ${label}`
}

const LABEL_PICTURES = catalogueRowOf('label-pictures')

export const labelPicturesEntry: ItemTypeEntry<
  LabelPicturesPayload,
  LabelPicturesContent,
  Answer
> = {
  code: LABEL_PICTURES.code,
  autoChecked: true,
  names: LABEL_PICTURES.names,
  icon: LABEL_PICTURES.icon,
  // No valid payload exists before two pictures are uploaded: the Editor starts from the draft.
  initialPayload: () => null,
  draftPayload: () => ({ mode: 'type', pictures: [] }),
  outlineText,
  Editor: LabelPicturesEditor,
  project,
  View: LabelPicturesView,
  check,
  AnswerResult: LabelPicturesAnswerResult,
}
