import { useTranslation } from 'react-i18next'
import { Button } from '../../ui/Button'
import { Content } from '../../ui/Content'
import { isBlank } from '../isBlank'
import type { ViewProps } from '../registry'
import type { VoiceRecordingAnswer } from './check'
import { durationWords } from './format'
import type { VoiceRecordingContent } from './project'
import styles from './View.module.css'

// The View of a voice recording item (web-item-voice-recording R1-S7). The task, the text to
// read aloud and the limit line are the same in every form; the recorder part under them is
// the preview's (a natively disabled "Record" and a note) when there is no `onAnswer`, which
// never touches `navigator.mediaDevices` or `MediaRecorder`. The recorder states of a student's
// page (groups 3 and 4) replace `Recorder` and leave the rest as it is.
export function VoiceRecordingView({
  content,
  lang,
  onAnswer,
}: ViewProps<VoiceRecordingContent, VoiceRecordingAnswer>) {
  const { t, i18n } = useTranslation()
  const prompt = typeof content?.prompt === 'string' ? content.prompt : ''
  if (isBlank(prompt) && onAnswer === undefined) {
    return (
      <p className={styles.empty} lang={i18n.resolvedLanguage ?? i18n.language}>
        {t('items.editor.preview.empty')}
      </p>
    )
  }
  const text = content?.text
  const limit = content?.timeLimitSeconds
  return (
    <div className={styles.view}>
      {isBlank(prompt) ? (
        <p
          className={styles.empty}
          lang={i18n.resolvedLanguage ?? i18n.language}
        >
          {t('items.editor.preview.empty')}
        </p>
      ) : (
        <Content text={prompt} lang={lang} headingLevel={4} />
      )}
      {text === undefined || isBlank(text) ? null : (
        <div className={styles.read}>
          <p className={styles.readLabel}>
            {t('items.voiceRecording.view.textLabel')}
          </p>
          <Content text={text} lang={lang} headingLevel={4} />
        </div>
      )}
      {limit === undefined ? null : (
        <p className={styles.muted}>
          {t('items.voiceRecording.view.limit', {
            time: durationWords(limit, t),
          })}
        </p>
      )}
      {onAnswer === undefined ? <PreviewRecorder /> : null}
    </div>
  )
}

// The recorder part of the preview: a natively disabled "Record" and the note under it.
function PreviewRecorder() {
  const { t } = useTranslation()
  return (
    <div className={styles.recorder}>
      <Button disabled>{t('items.voiceRecording.record')}</Button>
      <p className={styles.muted}>
        {t('items.voiceRecording.view.previewNote')}
      </p>
    </div>
  )
}
