import i18n from '../../i18n'
import { catalogueRowOf } from '../catalogue'
import type { ItemTypeEntry } from '../registry'
import { PhotoAnswerResult } from './AnswerResult'
import { photoAnswerCheck, type PhotoAnswer } from './check'
import { PhotoAnswerEditor } from './Editor'
import { DEFAULT_PHOTOS } from './limits'
import {
  outlineText,
  project,
  type PhotoAnswerContent,
  type PhotoAnswerPayload,
} from './project'
import { PhotoAnswerView } from './View'

const PHOTO_ANSWER = catalogueRowOf('photo-answer')

export const photoAnswerEntry: ItemTypeEntry<
  PhotoAnswerPayload,
  PhotoAnswerContent,
  PhotoAnswer
> = {
  code: PHOTO_ANSWER.code,
  names: PHOTO_ANSWER.names,
  icon: PHOTO_ANSWER.icon,
  // The starting prompt is in the UI language whatever the content language is; a new object on
  // each call.
  initialPayload: () => ({
    prompt: i18n.t('items.placeholder.photo-answer'),
    maxPhotos: DEFAULT_PHOTOS,
  }),
  outlineText,
  Editor: PhotoAnswerEditor,
  project,
  View: PhotoAnswerView,
  answerBody: (value) => ({ mediaIds: value?.mediaIds }),
  check: photoAnswerCheck,
  AnswerResult: PhotoAnswerResult,
  teacherChecked: true,
}
