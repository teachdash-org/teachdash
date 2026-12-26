import {
  useEffect,
  useId,
  useLayoutEffect,
  useState,
  type RefObject,
} from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { Button } from './Button'
import styles from './TranslateButton.module.css'
import { OWN_UI_ATTRIBUTE } from './translateContext'
import { watchSelectionPosition } from './translateAnchor'
import { useIsWide } from './useIsWide'
import type { TranslateCapture } from './useTranslateSelection'

function createHost() {
  const host = document.createElement('span')
  host.className = styles.host
  return host
}

// The element the button follows: the marked one; its label; or, when that would disable the
// button, the outermost disabled fieldset around it (web-translate R1-S21, R1-S24).
function targetOf(mark: Element) {
  let fieldset: Element | null = null
  for (
    let next = mark.closest('fieldset[disabled]');
    next;
    next = next.parentElement?.closest('fieldset[disabled]') ?? null
  ) {
    fieldset = next
  }
  return fieldset ?? mark.closest('label') ?? mark
}

// The floating "Translate" button. It is portalled into a host that stands right after the
// marked text in the document, so Tab reaches it there.
export function TranslateButton({
  capture,
  buttonRef,
  onPress,
  onBlur,
}: {
  capture: TranslateCapture
  buttonRef: RefObject<HTMLButtonElement | null>
  onPress: (capture: TranslateCapture, trigger: HTMLButtonElement) => void
  onBlur: () => void
}) {
  const { t, i18n } = useTranslation()
  const hintId = useId()
  const wide = useIsWide()
  const [host] = useState(createHost)
  const [float, setFloat] = useState<HTMLSpanElement | null>(null)
  const { mark, limit } = capture

  useEffect(() => () => host.remove(), [host])

  useLayoutEffect(() => {
    function place() {
      // A mark that was removed leaves the button where it is.
      if (!mark.isConnected) return
      const target = targetOf(mark)
      if (target.nextSibling === host) return
      const focused = host.contains(document.activeElement)
      target.after(host)
      if (focused) buttonRef.current?.focus({ preventScroll: true })
    }
    place()
    const observer = new MutationObserver(place)
    for (
      let fieldset = mark.closest('fieldset');
      fieldset;
      fieldset = fieldset.parentElement?.closest('fieldset') ?? null
    ) {
      observer.observe(fieldset, { attributeFilter: ['disabled'] })
    }
    return () => observer.disconnect()
  }, [mark, host, buttonRef])

  useLayoutEffect(() => {
    if (!float) return
    return watchSelectionPosition(capture, float, wide)
  }, [float, capture, wide])

  return createPortal(
    <span
      ref={setFloat}
      className={styles.float}
      // The host may stand inside content of the course language.
      lang={i18n.resolvedLanguage ?? i18n.language}
      {...{ [OWN_UI_ATTRIBUTE]: true }}
      onBlur={onBlur}
    >
      <span className={styles.button} data-translate-lead>
        <Button
          ref={buttonRef}
          variant="secondary"
          ariaDisabled={limit !== null}
          ariaDescribedBy={limit ? hintId : undefined}
          onClick={(event) => onPress(capture, event.currentTarget)}
        >
          {t('selectionTranslate.action')}
        </Button>
      </span>
      {limit && (
        <span id={hintId} className={styles.hint}>
          {t(`selectionTranslate.${limit}`)}
        </span>
      )}
    </span>,
    host,
  )
}
