import { useId, useState, type RefCallback } from 'react'
import type { TFunction } from 'i18next'
import { useTranslation } from 'react-i18next'
import { formatBytes } from '../../media/formatBytes'
import { Button } from '../../ui/Button'
import { ButtonRow } from '../../ui/ButtonRow'
import { FieldError } from '../../ui/FieldError'
import { CheckIcon } from '../../ui/icons'
import { ProgressBar } from '../../ui/ProgressBar'
import { mediaUrl } from '../image/project'
import styles from './PhotoTile.module.css'
import { Thumb } from './Thumb'
import { retryable, type ButtonName, type Tile } from './tile'

// One photo of the list (web-item-photo-answer R2-S6, design.md "State tables" P1 to P6): the
// thumbnail frame, "Photo n", one status line and the buttons of the state. A control is absent
// or enabled; only the frame's `disabled` disables "Remove photo" and "Try again", and
// "Cancel" stays enabled under it.
export function PhotoTile({
  tile,
  n,
  total,
  disabled,
  bind,
  marked,
  noteId,
  onCancel,
  onRemove,
  onRetry,
}: {
  tile: Tile
  n: number
  total: number
  disabled?: boolean
  bind: (name: ButtonName) => RefCallback<HTMLButtonElement>
  // The button a failed check marks (`aria-invalid`), and the element that says why: the
  // View's message, the over-limit note, or (undefined) this tile's own error.
  marked?: ButtonName
  noteId?: string
  onCancel: () => void
  onRemove: () => void
  onRetry: () => void
}) {
  const { t, i18n } = useTranslation()
  // A stored photo whose image cannot be shown (P6): it keeps its tile and its value.
  const [shown, setShown] = useState<'ok' | 'failed'>('ok')
  const busy = tile.state === 'preparing' || tile.state === 'uploading'
  const src =
    tile.thumb ?? (tile.stored ? mediaUrl(tile.mediaId as string) : undefined)
  const failure =
    tile.state === 'failed' || tile.state === 'rejected'
      ? tile.failure
      : undefined
  const errorId = useId()
  const markOf = (name: ButtonName) =>
    marked === name
      ? { ariaInvalid: true, ariaDescribedBy: noteId ?? errorId }
      : {}
  return (
    <li className={styles.tile}>
      <Thumb
        key={src}
        src={src}
        lazy={tile.stored}
        onFailed={tile.stored ? () => setShown('failed') : undefined}
      />
      <p className={styles.name}>{t('items.photoAnswer.tile.name', { n })}</p>
      {busy ? (
        <div className={styles.busy}>
          <p className={styles.status}>
            {t(
              tile.state === 'preparing'
                ? 'items.photoAnswer.tile.preparing'
                : 'items.photoAnswer.tile.uploading',
              { n },
            )}
          </p>
          <div className={styles.progress}>
            <ProgressBar
              value={tile.progress}
              label={t('items.photoAnswer.tile.progress', { n })}
            />
            <span className={styles.percent} aria-hidden="true">
              {tile.progress}%
            </span>
            <span className={styles.cancel}>
              <Button
                ref={bind('cancel')}
                variant="quiet"
                {...markOf('cancel')}
                ariaLabel={t('items.photoAnswer.tile.cancelNamed', { n })}
                onClick={onCancel}
              >
                {t('media.upload.cancel')}
              </Button>
            </span>
          </div>
        </div>
      ) : null}
      {tile.state === 'uploaded' ? (
        <>
          <p className={styles.status}>
            <CheckIcon size="small" />
            {t('items.photoAnswer.tile.uploaded')}
          </p>
          {shown === 'failed' ? (
            <p className={styles.status}>
              {t('items.photoAnswer.errors.loadFailed')}
            </p>
          ) : null}
        </>
      ) : null}
      {failure ? (
        <FieldError id={errorId}>
          {failureText(failure, t, i18n.language)}
        </FieldError>
      ) : null}
      {busy ? null : (
        <ButtonRow flush>
          {failure && retryable(failure) ? (
            <Button
              ref={bind('retry')}
              variant="secondary"
              disabled={disabled}
              {...markOf('retry')}
              ariaLabel={t('items.photoAnswer.tile.retryNamed', { n })}
              onClick={onRetry}
            >
              {t('ui.tryAgain')}
            </Button>
          ) : null}
          <Button
            ref={bind('remove')}
            variant="secondary"
            disabled={disabled}
            {...markOf('remove')}
            ariaLabel={t('items.photoAnswer.tile.removeNamed', { n, total })}
            onClick={onRemove}
          >
            {t('items.photoAnswer.tile.remove')}
          </Button>
        </ButtonRow>
      )}
    </li>
  )
}

function failureText(
  failure: NonNullable<Tile['failure']>,
  t: TFunction,
  language: string,
): string {
  const retry = t('ui.tryAgain')
  switch (failure.kind) {
    case 'unsupported':
      return t('items.photoAnswer.errors.unsupported')
    case 'tooLarge':
      return failure.limitBytes === undefined
        ? t('items.photoAnswer.errors.tooLargeNoLimit')
        : t('items.photoAnswer.errors.tooLarge', {
            limit: formatBytes(failure.limitBytes, language),
          })
    case 'quota':
      return t('items.photoAnswer.errors.quota')
    case 'invalid':
      return t('items.photoAnswer.errors.invalid')
    case 'network':
      return t('items.photoAnswer.errors.network', { retry })
    case 'generic':
      return t('items.photoAnswer.errors.generic', { retry })
  }
}
