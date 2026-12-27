import { useEffect, useId, useRef, useState, type RefObject } from 'react'
import type { TFunction } from 'i18next'
import { useTranslation } from 'react-i18next'
import { Button } from '../../ui/Button'
import { ButtonRow } from '../../ui/ButtonRow'
import { Content } from '../../ui/Content'
import { Dialog, DialogActions } from '../../ui/Dialog'
import { ErrorWithRetry } from '../../ui/ErrorWithRetry'
import { FieldError } from '../../ui/FieldError'
import { InfoIcon, TVoiceRecordingIcon } from '../../ui/icons'
import { LiveStatus } from '../../ui/LiveStatus'
import { Panel } from '../../ui/Panel'
import { ProgressBar } from '../../ui/ProgressBar'
import { StatusMessage } from '../../ui/StatusMessage'
import { Translatable } from '../../ui/Translatable'
import { formatBytes } from '../../media/formatBytes'
import { isBlank } from '../isBlank'
import type { RemovedProps, ViewProps } from '../registry'
import type { VoiceRecordingAnswer } from './check'
import { clock, durationWords, pickFormat, type Format } from './format'
import { MAX_LIMIT, MIN_LIMIT } from './limits'
import type { VoiceRecordingContent } from './project'
import {
  useRecorder,
  type FocusTarget,
  type UploadFailure,
} from './useRecorder'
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
  errors,
  removed,
  kept,
  replaced,
  unstored,
}: ViewProps<VoiceRecordingContent, VoiceRecordingAnswer> & RemovedProps) {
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
  // The student's content is not projected: a limit that is not an integer from MIN_LIMIT to
  // MAX_LIMIT is no limit (no line, the disabled preview recorder).
  const stored: unknown = content?.timeLimitSeconds
  const limit =
    typeof stored === 'number' &&
    Number.isInteger(stored) &&
    stored >= MIN_LIMIT &&
    stored <= MAX_LIMIT
      ? stored
      : undefined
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
        <Translatable>
          <Content text={prompt} lang={lang} headingLevel={4} />
        </Translatable>
      )}
      {text === undefined || isBlank(text) ? null : (
        <div className={styles.read}>
          <p className={styles.readLabel}>
            {t('items.voiceRecording.view.textLabel')}
          </p>
          <Translatable>
            <Content text={text} lang={lang} headingLevel={4} />
          </Translatable>
        </div>
      )}
      {limit === undefined || onAnswer !== undefined ? null : (
        <p className={styles.muted}>
          {t('items.voiceRecording.view.limit', {
            time: durationWords(limit, t, true),
          })}
        </p>
      )}
      {onAnswer === undefined || limit === undefined ? (
        <PreviewRecorder />
      ) : (
        <Recorder
          limit={limit}
          answer={answer}
          onAnswer={onAnswer}
          disabled={disabled}
          errors={errors}
          removed={removed}
          kept={kept}
          replaced={replaced}
          unstored={unstored}
        />
      )}
    </div>
  )
}

// The recorder part of the preview: a natively disabled "Record" and the note under it. A
// student's View with no usable limit shows it too (proposal.md reading 2): no limit line and
// no usable "Record".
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

// The one code of `errors[0]` the View marks; anything else marks nothing.
function codeOf(errors: unknown): 'REQUIRED' | 'NOT_ATTACHED' | undefined {
  if (typeof errors !== 'object' || errors === null) return undefined
  const codes = (errors as Record<number, unknown>)[0]
  if (!Array.isArray(codes)) return undefined
  return (['REQUIRED', 'NOT_ATTACHED'] as const).find((code) =>
    codes.includes(code),
  )
}

// The message of an upload that failed; the only number is the server's own limit.
function failureText(
  failure: UploadFailure,
  t: TFunction,
  language: string,
): string {
  const use = t('items.voiceRecording.use')
  switch (failure.kind) {
    case 'tooLarge':
      return failure.limitBytes === undefined
        ? t('items.voiceRecording.errors.tooLargeNoLimit')
        : t('items.voiceRecording.errors.tooLarge', {
            limit: formatBytes(failure.limitBytes, language),
          })
    case 'quota':
      return t('items.voiceRecording.errors.quota')
    case 'format':
      return t('items.voiceRecording.errors.format')
    case 'notFound':
      return t('items.voiceRecording.errors.notFound')
    case 'network':
      return t('items.voiceRecording.errors.network', { use })
    case 'generic':
      return t('items.voiceRecording.errors.generic', { use })
  }
}

type Main = 'record' | 'cancel' | 'stop' | 'retry' | 'use' | 'uploadCancel'

// The recorder of the student's page: one state at a time (design.md "States per screen"). It
// reports `{pending: true}` from the press of "Record" and the answer it was mounted with when
// it comes back to ready with no take (decision 6); `{mediaId}` after an upload and `null`
// after a confirmed "Record again".
function Recorder({
  limit: seconds,
  answer,
  onAnswer,
  disabled,
  errors,
  removed,
  kept,
  replaced,
  unstored,
}: {
  limit: number
  answer: VoiceRecordingAnswer | undefined
  onAnswer: (value: VoiceRecordingAnswer) => void
  disabled: boolean | undefined
  errors: ViewProps<VoiceRecordingContent, VoiceRecordingAnswer>['errors']
  removed: readonly unknown[] | undefined
  kept: unknown
  replaced: boolean | undefined
  unstored: boolean | undefined
}) {
  const { t, i18n } = useTranslation()
  const [format] = useState<Format | null>(pickFormat)
  // What the page showed on mount (the note under "Record") and what the View reports when it
  // comes back to ready: a confirmed "Record again" clears the second, never the first.
  const [stored, setStored] = useState(() => storedOf(answer))
  const reportable = useRef(stored)
  // The id of the file of this mount's last finished upload.
  const attachedId = useRef<string>(undefined)
  const {
    state,
    announcement,
    record,
    cancel,
    stop,
    use,
    cancelUpload,
    discard,
    drop,
  } = useRecorder({
    format,
    limit: seconds,
    onPending: () => onAnswer({ pending: true }),
    onRest: () => onAnswer(reportable.current),
    onAttached: (mediaId) => {
      attachedId.current = mediaId
      onAnswer({ mediaId })
    },
    onDiscard: () => {
      reportable.current = null
      onAnswer(null)
    },
  })
  const recordRef = useRef<HTMLButtonElement>(null)
  const cancelRef = useRef<HTMLButtonElement>(null)
  const retryRef = useRef<HTMLButtonElement>(null)
  const stopRef = useRef<HTMLButtonElement>(null)
  const reviewRef = useRef<HTMLParagraphElement>(null)
  const useButtonRef = useRef<HTMLButtonElement>(null)
  const uploadCancelRef = useRef<HTMLButtonElement>(null)
  const keepRef = useRef<HTMLButtonElement>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const messageId = useId()
  // The "Record again" button that opened the confirmation, or `null` when it is closed.
  const [opener, setOpener] = useState<HTMLElement | null>(null)
  // The mark of a failed check lasts until the student's next recorder action or the next change
  // of state (the phase or the upload's state). It is read in the render that gets the new `errors` (their identity), never in an
  // effect: the frame's layout effect looks for `[aria-invalid="true"]` in that commit.
  const [mark, setMark] = useState({
    errors,
    phase: state.phase,
    upload: state.upload.tag,
    acted: false,
  })
  let seen = mark
  if (errors !== mark.errors) {
    seen = {
      errors,
      phase: state.phase,
      upload: state.upload.tag,
      acted: false,
    }
    setMark(seen)
  }
  const code = codeOf(errors)
  const marked =
    code !== undefined &&
    !seen.acted &&
    seen.phase === state.phase &&
    seen.upload === state.upload.tag
      ? code
      : undefined
  const acted = () => {
    if (!seen.acted) setMark({ ...seen, acted: true })
  }

  // A new `removed` without `replaced` says the server holds no answer, whichever file the
  // note spoke of.
  const [seenRemoved, setSeenRemoved] = useState(removed)
  if (removed !== seenRemoved) {
    setSeenRemoved(removed)
    if (!replaced) setStored(null)
  }

  // The server deleted these files, the one of `kept` aside: the stored one and an attached
  // take of theirs go, and the field is empty. A take that is not one of them stays.
  useEffect(() => {
    if (removed === undefined) return
    const ids = new Set(
      removed.map((one) => (one as VoiceRecordingAnswer | undefined)?.mediaId),
    )
    ids.delete(undefined)
    ids.delete((kept as VoiceRecordingAnswer | undefined)?.mediaId)
    const lost = ids.has(reportable.current?.mediaId)
    if (lost) reportable.current = null
    if (state.upload.tag === 'attached') {
      if (!ids.has(attachedId.current)) return
      reportable.current = null
      setOpener(null)
      drop(rootRef.current?.contains(document.activeElement) === true)
      onAnswer?.(null)
    } else if (
      lost &&
      !['asking', 'recording', 'review'].includes(state.phase)
    ) {
      onAnswer?.(null)
    }
    // Only newly removed answers, never a change of the recorder.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [removed])

  // The focus target of the last transition; never `<body>`.
  useEffect(() => {
    const targets: Record<FocusTarget, RefObject<HTMLElement | null>> = {
      record: recordRef,
      cancel: cancelRef,
      retry: retryRef,
      stop: stopRef,
      review: reviewRef,
      use: useButtonRef,
      uploadCancel: uploadCancelRef,
    }
    if (state.focus === null) return
    // A request that ended on its own leaves alone a control the student moved to meanwhile.
    const active = document.activeElement
    if (
      state.guarded &&
      active !== null &&
      active !== document.body &&
      !rootRef.current?.contains(active)
    ) {
      return
    }
    targets[state.focus].current?.focus()
    // Only a new move counts, not a new render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.focusSeq])

  const retry = t('ui.tryAgain')
  const take = state.take
  const upload = state.upload
  const attached = upload.tag === 'attached'
  const uploading = upload.tag === 'uploading'
  const use_ = t('items.voiceRecording.use')
  const message =
    marked === undefined
      ? undefined
      : marked === 'REQUIRED'
        ? t('items.voiceRecording.answerErrors.REQUIRED', { use: use_ })
        : state.phase === 'asking' || state.phase === 'recording'
          ? t('items.voiceRecording.answerErrors.NOT_ATTACHED_ACTIVE')
          : t('items.voiceRecording.answerErrors.NOT_ATTACHED', { use: use_ })
  // The state's main control is the one the mark sits on; while the upload runs it is "Cancel".
  const main: Main =
    state.phase === 'review'
      ? uploading
        ? 'uploadCancel'
        : 'use'
      : state.phase === 'asking'
        ? 'cancel'
        : state.phase === 'recording'
          ? 'stop'
          : state.phase === 'denied' || state.phase === 'nomic'
            ? 'retry'
            : 'record'
  const markOf = (control: Main) =>
    message !== undefined && control === main
      ? { ariaInvalid: true, ariaDescribedBy: messageId }
      : {}
  const closeConfirmation = () => setOpener(null)
  return (
    <div
      ref={rootRef}
      className={styles.student}
      lang={i18n.resolvedLanguage ?? i18n.language}
    >
      <Panel>
        {state.phase === 'unsupported' ? (
          <div
            role="group"
            tabIndex={-1}
            aria-label={t('items.voiceRecording.record')}
            aria-invalid={message === undefined ? undefined : true}
            aria-describedby={message === undefined ? undefined : messageId}
          >
            <StatusMessage tone="neutral">
              {t('items.voiceRecording.unsupported')}
            </StatusMessage>
          </div>
        ) : null}
        {state.phase === 'ready' ? (
          <>
            <p className={styles.muted}>
              {t('items.voiceRecording.view.limit', {
                time: durationWords(seconds, t, true),
              })}
            </p>
            {stored === null || unstored ? null : (
              <p className={styles.muted}>
                {t('items.voiceRecording.view.replaces')}
              </p>
            )}
            <Button
              ref={recordRef}
              disabled={disabled}
              onClick={() => {
                acted()
                record()
              }}
              {...markOf('record')}
            >
              {t('items.voiceRecording.record')}
            </Button>
          </>
        ) : null}
        {state.phase === 'asking' ? (
          <>
            <p className={styles.text}>{t('items.voiceRecording.asking')}</p>
            <ButtonRow flush startEdge>
              <Button
                ref={cancelRef}
                variant="quiet"
                onClick={() => {
                  acted()
                  cancel()
                }}
                {...markOf('cancel')}
              >
                {t('items.voiceRecording.cancel')}
              </Button>
            </ButtonRow>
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
            invalid={markOf('retry').ariaInvalid}
            describedBy={markOf('retry').ariaDescribedBy}
            onRetry={() => {
              acted()
              record()
            }}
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
            <Button ref={stopRef} onClick={stop} {...markOf('stop')}>
              {t('items.voiceRecording.stop')}
            </Button>
          </>
        ) : null}
        {state.phase === 'review' && take !== null ? (
          <>
            <p ref={reviewRef} tabIndex={-1} className={styles.reviewLabel}>
              {t('items.voiceRecording.review.label')}
            </p>
            {attached ? (
              <p className={styles.note}>
                <InfoIcon />
                <span>{t('items.voiceRecording.attached')}</span>
              </p>
            ) : (
              <>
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
              </>
            )}
            <ButtonRow flush>
              {attached ? null : (
                <Button
                  ref={useButtonRef}
                  disabled={disabled}
                  busy={uploading}
                  busyLabel={t('items.voiceRecording.uploadingButton')}
                  onClick={() => {
                    acted()
                    use()
                  }}
                  {...markOf('use')}
                >
                  {use_}
                </Button>
              )}
              <Button
                variant="secondary"
                disabled={disabled || uploading}
                onClick={(event) => {
                  acted()
                  setOpener(event.currentTarget)
                }}
              >
                {t('items.voiceRecording.again')}
              </Button>
            </ButtonRow>
            {upload.tag === 'uploading' ? (
              <div className={styles.upload}>
                <p className={styles.text}>
                  {t('items.voiceRecording.uploading')}
                </p>
                <div className={styles.progress}>
                  <div className={styles.bar}>
                    <ProgressBar
                      value={upload.percent}
                      label={t('items.voiceRecording.uploading')}
                    />
                  </div>
                  <span className={styles.percent} aria-hidden="true">
                    {new Intl.NumberFormat(i18n.language, {
                      style: 'percent',
                    }).format(upload.percent / 100)}
                  </span>
                  <Button
                    ref={uploadCancelRef}
                    variant="quiet"
                    onClick={() => {
                      acted()
                      cancelUpload()
                    }}
                    {...markOf('uploadCancel')}
                  >
                    {t('items.voiceRecording.cancel')}
                  </Button>
                </div>
              </div>
            ) : null}
            {upload.tag === 'failed' ? (
              <StatusMessage tone="danger">
                {failureText(upload.failure, t, i18n.language)}
              </StatusMessage>
            ) : null}
          </>
        ) : null}
        {message === undefined ? null : (
          <FieldError id={messageId}>{message}</FieldError>
        )}
      </Panel>
      <LiveStatus message={announcement} />
      {opener === null ? null : (
        <Dialog
          title={t('items.voiceRecording.dialog.title')}
          body={t('items.voiceRecording.dialog.body')}
          returnFocusTo={opener}
          fallbackFocus={recordRef}
          initialFocus={keepRef}
          onCancel={closeConfirmation}
          onClose={closeConfirmation}
        >
          <DialogActions>
            <Button
              ref={keepRef}
              variant="secondary"
              onClick={closeConfirmation}
            >
              {t('items.voiceRecording.dialog.keep')}
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                closeConfirmation()
                discard()
              }}
            >
              {t('items.voiceRecording.dialog.confirm')}
            </Button>
          </DialogActions>
        </Dialog>
      )}
    </div>
  )
}
