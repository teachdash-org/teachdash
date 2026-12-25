import i18n from '../../i18n'
import { catalogueRowOf } from '../catalogue'
import type { ItemTypeEntry } from '../registry'
import { VoiceRecordingAnswerResult } from './AnswerResult'
import { voiceRecordingCheck, type VoiceRecordingAnswer } from './check'
import { VoiceRecordingEditor } from './Editor'
import { DEFAULT_LIMIT } from './limits'
import {
  outlineText,
  project,
  type VoiceRecordingContent,
  type VoiceRecordingPayload,
} from './project'
import { VoiceRecordingView } from './View'

const VOICE_RECORDING = catalogueRowOf('voice-recording')

export const voiceRecordingEntry: ItemTypeEntry<
  VoiceRecordingPayload,
  VoiceRecordingContent,
  VoiceRecordingAnswer
> = {
  code: VOICE_RECORDING.code,
  names: VOICE_RECORDING.names,
  icon: VOICE_RECORDING.icon,
  // The starting prompt is in the UI language whatever the content language is; a new object on
  // each call.
  initialPayload: () => ({
    prompt: i18n.t('items.placeholder.voice-recording'),
    timeLimitSeconds: DEFAULT_LIMIT,
  }),
  outlineText,
  Editor: VoiceRecordingEditor,
  project,
  View: VoiceRecordingView,
  answerBody: (value) => ({ mediaId: value?.mediaId }),
  check: voiceRecordingCheck,
  AnswerResult: VoiceRecordingAnswerResult,
  teacherChecked: true,
}
