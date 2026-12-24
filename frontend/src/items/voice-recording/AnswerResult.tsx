import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { mediaUrl } from '../image/project'
import type { AnswerResultProps } from '../registry'
import styles from './AnswerResult.module.css'

const CANONICAL_UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

// The stored recording under the item's result line (web-item-voice-recording R4): a group named
// by the visible label "Sent recording" over a native player on `GET /api/media/{id}`. Any
// answer that is not `{mediaId}` with a canonical lowercase UUID is no answer and draws nothing.
// It reads its props only, so the lesson page and the results pages mount it alike; `marks` and
// `acceptedAnswers` are `null` for this type and are not read. An empty `lang` means "no content
// language": no `lang` attribute. The label and the player's name are UI-language text.
export function VoiceRecordingAnswerResult({
  answer,
}: AnswerResultProps<unknown, unknown>) {
  const { t, i18n } = useTranslation()
  const labelId = useId()
  const mediaId =
    typeof answer === 'object' && answer !== null && !Array.isArray(answer)
      ? (answer as Record<string, unknown>).mediaId
      : undefined
  if (typeof mediaId !== 'string' || !CANONICAL_UUID.test(mediaId)) return null
  const label = t('items.voiceRecording.result.sent')
  const uiLang = i18n.resolvedLanguage
  return (
    <div role="group" aria-labelledby={labelId} className={styles.sent}>
      <span id={labelId} className={styles.label} lang={uiLang}>
        {label}
      </span>
      <audio
        className={styles.player}
        controls
        preload="metadata"
        src={mediaUrl(mediaId)}
        aria-label={label}
        lang={uiLang}
      />
    </div>
  )
}
