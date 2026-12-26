import {
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  type MouseEvent,
  type Ref,
  type RefObject,
} from 'react'
import { ButtonLink } from './ButtonLink'
import { TOUCH_RELEASE_EVENTS } from './keepFieldClear'
import { LiveBarShown } from './liveBarShown'
import styles from './LiveSessionBanner.module.css'
import { StatusMessage } from './StatusMessage'
import { TextLink } from './TextLink'
import { SHORT_NARROW_QUERY, useMediaQuery } from './useMediaQuery'
import { useReservedBottomBar } from './useReservedBottomBar'

// The running live lesson on the teacher's start page (web-live-lesson R15). The status region
// is always rendered, so a message that arrives later is announced.
export function LiveSessionBanner({
  children,
  link,
  ref,
}: {
  children?: string
  link?: { to: string; label: string }
  // The outer element, for a page that asks whether focus is inside.
  ref?: Ref<HTMLDivElement>
}) {
  return (
    <div ref={ref} className={styles.banner}>
      <StatusMessage tone="neutral">
        {children ? (
          <>
            {children}{' '}
            {link ? <TextLink to={link.to}>{link.label}</TextLink> : null}
          </>
        ) : undefined}
      </StatusMessage>
    </div>
  )
}

// The height of the bar, for what must stand above it or end its page below it.
const HEIGHT_PROPERTY = '--live-bar-height'

// The running live lesson at the bottom of a student's page (web-live-lesson R4). The status
// region is always rendered; without a `text` there is nothing to see and nothing reserved.
export function LiveSessionBottomBar({
  text,
  textKey,
  link,
  ref,
}: {
  text?: string
  // A new key puts new content into the region, so the same text is announced again.
  textKey?: string
  link: { to: string; label: string }
  ref: RefObject<HTMLDivElement | null>
}) {
  const shown = text !== undefined
  // In a very small window a fixed bar would leave no room for the page: it stands at the
  // end of the page, and nothing is set, reserved or told for it (web-live-lesson R4-S31).
  const flows = useMediaQuery(SHORT_NARROW_QUERY)
  const fixed = shown && !flows

  // Before the reservation and before any effect that reads where the bars stand.
  useLayoutEffect(() => {
    const element = ref.current
    if (!element || !fixed) return
    const style = document.documentElement.style
    const measure = () =>
      style.setProperty(HEIGHT_PROPERTY, `${element.offsetHeight}px`)
    measure()
    const observer =
      typeof ResizeObserver === 'function'
        ? new ResizeObserver(measure)
        : undefined
    observer?.observe(element)
    return () => {
      observer?.disconnect()
      style.removeProperty(HEIGHT_PROPERTY)
    }
  }, [ref, fixed])

  useReservedBottomBar(ref, fixed)

  // After the reservation: the frame then scrolls a covered control clear of all the bars.
  const tellFrame = useContext(LiveBarShown)
  useEffect(() => {
    if (!fixed) return
    tellFrame(true)
    return () => tellFrame(false)
  }, [tellFrame, fixed])

  // The bar appears under a finger or a pointer that may already be down: the click of that
  // one press does not join (web-live-lesson R4-S23). Every other click does, also one whose
  // press was never seen (assistive technology).
  const pressing = useRef(false)
  const early = useRef(false)
  useEffect(() => {
    const begin = () => {
      pressing.current = true
      early.current = false
    }
    const release = (event: Event) => {
      pressing.current = false
      // A click on this bar is left to the handler of the link.
      const onBar = ref.current?.contains(event.target as Node)
      if (event.type !== 'click' || !onBar) early.current = false
    }
    document.addEventListener('pointerdown', begin, true)
    TOUCH_RELEASE_EVENTS.forEach((type) =>
      document.addEventListener(type, release, true),
    )
    return () => {
      document.removeEventListener('pointerdown', begin, true)
      TOUCH_RELEASE_EVENTS.forEach((type) =>
        document.removeEventListener(type, release, true),
      )
    }
  }, [ref])
  useLayoutEffect(() => {
    if (shown) early.current = pressing.current
  }, [shown])
  // A click that the browser handles itself (a modifier, the middle button) and one of the
  // keyboard are never stopped.
  const onClick = (event: MouseEvent<HTMLAnchorElement>) => {
    const { detail, button, ctrlKey, metaKey, shiftKey, altKey } = event
    const wasEarly = early.current
    early.current = false
    if (detail === 0 || button !== 0) return
    if (ctrlKey || metaKey || shiftKey || altKey) return
    if (wasEarly) event.preventDefault()
  }

  return (
    <div
      ref={ref}
      className={shown ? `${styles.bottom} ${styles.filled}` : styles.bottom}
    >
      <StatusMessage tone="neutral">
        {shown ? <span key={textKey}>{text}</span> : undefined}
      </StatusMessage>
      {shown ? (
        <ButtonLink to={link.to} icon="play" onClick={onClick}>
          {link.label}
        </ButtonLink>
      ) : null}
    </div>
  )
}
