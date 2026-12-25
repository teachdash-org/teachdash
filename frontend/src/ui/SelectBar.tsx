import { useRef, type MouseEvent, type Ref } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from './Button'
import { StatusMessage } from './StatusMessage'
import { useReservedBottomBar } from './useReservedBottomBar'
import styles from './SelectBar.module.css'

export type SelectBarMessage = 'none' | 'tooMany'

// The bar of select mode (web-homework R1), sticky at the bottom of the outline: the number
// ticked, the messages, then "Add to homework" and "Cancel selection". While it is shown the
// document reserves its height (and the tab bar's below 64rem) at the bottom, so it covers no
// focused control.
export function SelectBar({
  count,
  message,
  nothing,
  onAdd,
  onCancel,
  cancelRef,
}: {
  count: number
  message?: SelectBarMessage
  // Every part's items are loaded and none can be selected.
  nothing: boolean
  onAdd: (event: MouseEvent<HTMLButtonElement>) => void
  onCancel: () => void
  cancelRef: Ref<HTMLButtonElement>
}) {
  const { t } = useTranslation()
  const bar = useRef<HTMLDivElement>(null)
  useReservedBottomBar(bar)

  return (
    <div ref={bar} className={styles.bar}>
      <p className={styles.count}>{t('homeworkSelect.count', { count })}</p>
      {/* The region is in the page before its text comes, so it is announced. */}
      <StatusMessage tone="neutral">
        {nothing ? t('homeworkSelect.nothing') : undefined}
      </StatusMessage>
      {message ? (
        <StatusMessage tone="danger">
          {t(`homeworkSelect.${message}`)}
        </StatusMessage>
      ) : null}
      <div className={styles.buttons}>
        <Button onClick={onAdd}>{t('homeworkSelect.add')}</Button>
        <Button ref={cancelRef} variant="quiet" onClick={onCancel}>
          {t('homeworkSelect.cancel')}
        </Button>
      </div>
    </div>
  )
}
