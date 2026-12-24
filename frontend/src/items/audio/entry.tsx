import { catalogueRowOf } from '../catalogue'
import type { ItemTypeEntry } from '../registry'
import { AudioEditor } from './Editor'
import {
  outlineText,
  project,
  type AudioContent,
  type AudioPayload,
} from './project'
import { AudioView } from './View'

const AUDIO = catalogueRowOf('audio')

export const audioEntry: ItemTypeEntry<AudioPayload, AudioContent> = {
  code: AUDIO.code,
  names: AUDIO.names,
  icon: AUDIO.icon,
  // No valid payload exists before a file is uploaded: the Editor starts from the draft. The
  // upload control takes no paste, so a draft focuses the Title field (no `draftFocus`).
  initialPayload: () => null,
  draftPayload: () => ({}),
  outlineText,
  Editor: AudioEditor,
  project,
  View: AudioView,
}
