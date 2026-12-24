import { useEffect, useRef, useState, type RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../ui/Button'
import { ButtonRow } from '../../ui/ButtonRow'
import { Content } from '../../ui/Content'
import { ErrorWithRetry } from '../../ui/ErrorWithRetry'
import { InfoIcon, TVoiceRecordingIcon } from '../../ui/icons'
import { LiveStatus } from '../../ui/LiveStatus'
import { Panel } from '../../ui/Panel'
import { ProgressBar } from '../../ui/ProgressBar'
import { StatusMessage } from '../../ui/StatusMessage'
import { isBlank } from '../isBlank'
import type { ViewProps } from '../registry'
import type { VoiceRecordingAnswer } from './check'
import { clock, durationWords, pickFormat, type Format } from './format'
import { DEFAULT_LIMIT } from './limits'
import type { VoiceRecordingContent } from './project'
import { useRecorder, type FocusTarget } from './useRecorder'
import styles from './View.module.css'

// The View of a voice recording item (web-item-voice-recording R1-S7). The task, the text to
// read aloud and the limit line are the same in every form; the recorder part under them is
// the preview's (a natively disabled "Record" and a note) when there is no `onAnswer`, which
// never touches `navigator.mediaDevices` or `MediaRecorder`. With `onAnswer` the recorder of a
// student's page follows (design.md "States per screen"); its limit line is part of its ready
// state, so the header leaves it out.
export function VoiceRecordingView({
  content,
  lang,
  answer,
  onAnswer,
  disabled,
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
      {limit === undefined || onAnswer !== undefined ? null : (
        <p className={styles.muted}>
          {t('items.voiceRecording.view.limit', {
            time: durationWords(limit, t),
          })}
        </p>
      )}
      {onAnswer === undefined ? (
        <PreviewRecorder />
      ) : (
        <Recorder
          limit={limit}
          answer={answer}
          onAnswer={onAnswer}
          disabled={disabled}
        />
      )}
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

// The answer the View was mounted with when it is an attached recording, else `null`.
function storedOf(answer: VoiceRecordingAnswer | undefined) {
  return typeof answer?.mediaId === 'string'
    ? { mediaId: answer.mediaId }
    : null
}

// The recorder of the student's page: one state at a time (design.md "States per screen"). It
// reports `{pending: true}` from the press of "Record" and the answer it was mounted with when
// it comes back to ready with no take (decision 6).
function Recorder({
  limit,
  answer,
  onAnswer,
  disabled,
}: {
  limit: number | undefined
  answer: VoiceRecordingAnswer | undefined
  onAnswer: (value: VoiceRecordingAnswer) => void
  disabled: boolean | undefined
}) {
  const { t, i18n } = useTranslation()
  const [format] = useState<Format | null>(pickFormat)
  const [mounted] = useState(() => storedOf(answer))
  const seconds =
    typeof limit === 'number' && Number.isFinite(limit) && limit >= 1
      ? Math.floor(limit)
      : DEFAULT_LIMIT
  const { state, announcement, record, cancel, stop } = useRecorder({
    format,
    limit: seconds,
    onPending: () => onAnswer({ pending: true }),
    onRest: () => onAnswer(mounted),
  })
  const recordRef = useRef<HTMLButtonElement>(null)
  const cancelRef = useRef<HTMLButtonElement>(null)
  const retryRef = useRef<HTMLButtonElement>(null)
  const stopRef = useRef<HTMLButtonElement>(null)
  const reviewRef = useRef<HTMLParagraphElement>(null)

  // The focus target of the last transition; never `<body>`.
  useEffect(() => {
    const targets: Record<FocusTarget, RefObject<HTMLElement | null>> = {
      record: recordRef,
      cancel: cancelRef,
      retry: retryRef,
      stop: stopRef,
      review: reviewRef,
    }
    if (state.focus !== null) targets[state.focus].current?.focus()
    // Only a new move counts, not a new render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.focusSeq])

  const retry = t('ui.tryAgain')
  const take = state.take
  return (
    <div
      className={styles.student}
      lang={i18n.resolvedLanguage ?? i18n.language}
    >
      <Panel>
        {state.phase === 'unsupported' ? (
          <StatusMessage tone="neutral">
            {t('items.voiceRecording.unsupported')}
          </StatusMessage>
        ) : null}
        {state.phase === 'ready' ? (
          <>
            <p className={styles.muted}>
              {t('items.voiceRecording.view.limit', {
                time: durationWords(seconds, t),
              })}
            </p>
            {mounted === null ? null : (
              <p className={styles.muted}>
                {t('items.voiceRecording.view.replaces')}
              </p>
            )}
            <div className={styles.phoneWide}>
              <Button ref={recordRef} disabled={disabled} onClick={record}>
                {t('items.voiceRecording.record')}
              </Button>
            </div>
          </>
        ) : null}
        {state.phase === 'asking' ? (
          <>
            <p className={styles.text}>{t('items.voiceRecording.asking')}</p>
            <Button ref={cancelRef} variant="quiet" onClick={cancel}>
              {t('items.voiceRecording.cancel')}
            </Button>
          </>
        ) : null}
        {state.phase === 'denied' || state.phase === 'nomic' ? (
          <ErrorWithRetry
            message={t(
              state.phase === 'denied'
                ? 'items.voiceRecording.denied'
                : 'items.voiceRecording.noMic',
              { retry },
            )}
            retryRef={retryRef}
            disabled={disabled}
            onRetry={record}
          />
        ) : null}
        {state.phase === 'recording' ? (
          <>
            <p className={styles.recording}>
              <TVoiceRecordingIcon />
              {t('items.voiceRecording.recording.label')}
            </p>
            <div className={styles.times}>
              <span className={styles.elapsed}>{clock(state.elapsed)}</span>
              <span className={styles.muted}>
                {t('items.voiceRecording.recording.left', {
                  time: clock(seconds - state.elapsed),
                })}
              </span>
            </div>
            <ProgressBar
              value={Math.round((state.elapsed / seconds) * 100)}
              label={t('items.voiceRecording.recording.progress')}
            />
            <Button ref={stopRef} onClick={stop}>
              {t('items.voiceRecording.stop')}
            </Button>
          </>
        ) : null}
        {state.phase === 'review' && take !== null ? (
          <>
            <p ref={reviewRef} tabIndex={-1} className={styles.reviewLabel}>
              {t('items.voiceRecording.review.label')}
            </p>
            <p className={styles.muted}>
              {t('items.voiceRecording.review.length', {
                time: clock(take.seconds),
              })}
            </p>
            <audio
              className={styles.player}
              controls
              preload="metadata"
              src={take.url}
              aria-label={t('items.voiceRecording.review.label')}
            />
            {state.note === null ? null : (
              <p className={styles.note}>
                <InfoIcon />
                <span>
                  {t(
                    state.note === 'limit'
                      ? 'items.voiceRecording.limitReached'
                      : 'items.voiceRecording.interrupted',
                  )}
                </span>
              </p>
            )}
            {/* The upload, the confirmation and the attached state are group 4's: these two
                buttons only stand in the review. */}
            <ButtonRow flush>
              <Button disabled={disabled}>
                {t('items.voiceRecording.use')}
              </Button>
              <Button variant="secondary" disabled={disabled}>
                {t('items.voiceRecording.again')}
              </Button>
            </ButtonRow>
          </>
        ) : null}
      </Panel>
      <LiveStatus message={announcement} />
    </div>
  )
}
