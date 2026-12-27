import { useId, useRef, type ComponentType } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../ui/Button'
import { ButtonRow } from '../../ui/ButtonRow'
import { Content } from '../../ui/Content'
import { LiveStatus } from '../../ui/LiveStatus'
import { StatusMessage } from '../../ui/StatusMessage'
import { Translatable } from '../../ui/Translatable'
import { isBlank } from '../isBlank'
import type { RemovedProps, ViewProps } from '../registry'
import type { PhotoAnswer } from './check'
import { MAX_PHOTOS, MIN_PHOTOS } from './limits'
import { FieldError } from '../../ui/FieldError'
import { answerMark } from './mark'
import { PhotoTile } from './PhotoTile'
import type { PhotoAnswerContent } from './project'
import { usePhotoList } from './usePhotoList'
import styles from './View.module.css'

// The View of a photo answer item. Without `onAnswer` (the preview in "How students see it" and
// the lesson preview page, web-item-photo-answer R1-S7) it is the prompt through `Content` and
// a natively disabled "Take or choose a photo", and it never touches `<input type=file>`,
// `URL.createObjectURL`, `prepareImage` or `uploadMedia`; a blank prompt gives the muted line
// alone. With `onAnswer` (the student's form inside the answer frame) the two pickers, the
// counter and the list of tiles follow (R2); the upload errors of a send follow in group 5.
export const PhotoAnswerView: ComponentType<
  ViewProps<PhotoAnswerContent, PhotoAnswer> & RemovedProps
> = function PhotoAnswerView({
  content,
  lang,
  answer,
  onAnswer,
  disabled,
  errors,
  removed,
  kept,
}) {
  const { t, i18n } = useTranslation()
  const prompt = typeof content?.prompt === 'string' ? content.prompt : ''
  const blank = isBlank(prompt)
  if (onAnswer !== undefined) {
    return (
      <Form
        prompt={blank ? undefined : prompt}
        lang={lang}
        // The student's content is not projected: a limit that is not an integer from
        // MIN_PHOTOS to MAX_PHOTOS is no limit (no counter, no tile, both pickers disabled).
        stored={content?.maxPhotos}
        answer={answer}
        onAnswer={onAnswer}
        disabled={disabled}
        errors={errors}
        removed={removed}
        kept={kept}
      />
    )
  }
  if (blank) {
    return (
      <p className={styles.empty} lang={i18n.resolvedLanguage ?? i18n.language}>
        {t('items.editor.preview.empty')}
      </p>
    )
  }
  return (
    <div className={styles.view}>
      <div className={styles.prompt}>
        <Translatable>
          <Content text={prompt} lang={lang} headingLevel={4} />
        </Translatable>
      </div>
      <Button variant="secondary" disabled>
        {t('items.photoAnswer.view.previewButton')}
      </Button>
    </div>
  )
}

// The student's form: the prompt, the pickers, the counter and notes, the list of tiles.
function Form({
  prompt,
  lang,
  stored,
  answer,
  onAnswer,
  disabled,
  errors,
  removed,
  kept,
}: {
  prompt: string | undefined
  lang: ViewProps<PhotoAnswerContent, PhotoAnswer>['lang']
  stored: unknown
  answer: unknown
  onAnswer: (value: PhotoAnswer) => void
  disabled?: boolean
  errors: ViewProps<PhotoAnswerContent, PhotoAnswer>['errors']
  removed: readonly unknown[] | undefined
  kept: unknown
}) {
  const { t, i18n } = useTranslation()
  const max =
    typeof stored === 'number' &&
    Number.isInteger(stored) &&
    stored >= MIN_PHOTOS &&
    stored <= MAX_PHOTOS
      ? stored
      : undefined
  const counter = useRef<HTMLParagraphElement>(null)
  const list = usePhotoList({
    answer,
    max,
    onAnswer,
    counter,
    errors,
    removed,
    kept,
  })
  const ids = useId()
  const countId = `${ids}-count`
  const limitId = `${ids}-limit`
  const overId = `${ids}-over`
  const take = useRef<HTMLInputElement>(null)
  const choose = useRef<HTMLInputElement>(null)
  const { tiles } = list
  const full = max !== undefined && tiles.length >= max
  const over = max !== undefined && tiles.length > max
  const noteId = over ? overId : full ? limitId : undefined
  // The two pickers are also disabled at the limit, over it and with no usable limit: each has
  // a reason on the page or none to offer (nothing can be added).
  const pickersOff = disabled || max === undefined || full
  // The mark of a failed check, derived from the list in this render (the frame's focus effect
  // looks for `[aria-invalid]` in the commit that brings `errors`): one control and one message.
  const mark = list.marked
    ? answerMark({
        ...list.marked,
        invalid: list.marked.invalid.length > 0,
        tiles,
        max,
        pickersOff: pickersOff === true,
      })
    : undefined
  const messageId = `${ids}-message`

  function picked(files: FileList | null, input: HTMLInputElement) {
    const chosen = Array.from(files ?? [])
    // The same file can be picked again.
    input.value = ''
    list.pick(chosen)
  }

  return (
    <div className={styles.view}>
      {prompt === undefined ? (
        <p
          className={styles.empty}
          lang={i18n.resolvedLanguage ?? i18n.language}
        >
          {t('items.editor.preview.empty')}
        </p>
      ) : (
        <div className={styles.prompt}>
          <Translatable>
            <Content text={prompt} lang={lang} headingLevel={4} />
          </Translatable>
        </div>
      )}
      <ButtonRow flush>
        <input
          ref={take}
          type="file"
          hidden
          accept="image/*"
          capture="environment"
          onChange={(event) => picked(event.target.files, event.target)}
        />
        <input
          ref={choose}
          type="file"
          hidden
          accept="image/*"
          multiple
          onChange={(event) => picked(event.target.files, event.target)}
        />
        <Button
          variant="secondary"
          disabled={pickersOff}
          ariaInvalid={mark?.control === 'take' ? true : undefined}
          ariaDescribedBy={mark?.control === 'take' ? messageId : noteId}
          onClick={() => take.current?.click()}
        >
          {t('items.photoAnswer.view.take')}
        </Button>
        <Button
          variant="secondary"
          disabled={pickersOff}
          ariaDescribedBy={noteId}
          onClick={() => choose.current?.click()}
        >
          {t('items.photoAnswer.view.choose')}
        </Button>
      </ButtonRow>
      <div className={styles.notes}>
        {max === undefined ? null : (
          <p id={countId} ref={counter} tabIndex={-1} className={styles.count}>
            {t('items.photoAnswer.view.count', { n: tiles.length, max })}
          </p>
        )}
        {over ? (
          <StatusMessage tone="neutral" id={overId}>
            {t('items.photoAnswer.view.overLimit', {
              count: tiles.length - max,
            })}
          </StatusMessage>
        ) : full ? (
          <p id={limitId} className={styles.limit}>
            {t('items.photoAnswer.view.limitReached')}
          </p>
        ) : null}
        <StatusMessage tone="neutral">
          {list.extra > 0
            ? t('items.photoAnswer.view.extra', { count: list.extra })
            : undefined}
        </StatusMessage>
        {tiles.length === 0 ? null : (
          <ul className={styles.grid} aria-labelledby={countId}>
            {tiles.map((tile, index) => (
              <PhotoTile
                key={tile.key}
                tile={tile}
                n={index + 1}
                total={tiles.length}
                disabled={disabled}
                bind={(name) => list.bind(tile.key, name)}
                marked={
                  typeof mark?.control === 'object' &&
                  mark.control.key === tile.key
                    ? mark.control.name
                    : undefined
                }
                noteId={
                  mark?.message
                    ? messageId
                    : mark?.note === 'over'
                      ? overId
                      : undefined
                }
                onCancel={() => list.cancel(tile.key)}
                onRemove={() => list.remove(tile.key)}
                onRetry={() => list.retry(tile.key)}
              />
            ))}
          </ul>
        )}
      </div>
      {mark?.message ? (
        <FieldError id={messageId}>
          {t(`items.photoAnswer.answerErrors.${mark.message}`)}
        </FieldError>
      ) : null}
      <LiveStatus message={list.announcement} />
    </div>
  )
}
