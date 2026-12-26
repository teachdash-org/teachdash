import { useLayoutEffect, type Ref, type RefObject } from 'react'
import { ButtonLink } from './ButtonLink'
import styles from './LiveSessionBanner.module.css'
import { StatusMessage } from './StatusMessage'
import { TextLink } from './TextLink'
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

  // Before the reservation and before any effect that reads where the bars stand.
  useLayoutEffect(() => {
    const element = ref.current
    if (!element || !shown) return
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
  }, [ref, shown])

  useReservedBottomBar(ref, shown)

  return (
    <div
      ref={ref}
      className={shown ? `${styles.bottom} ${styles.filled}` : styles.bottom}
    >
      <StatusMessage tone="neutral">
        {shown ? <span key={textKey}>{text}</span> : undefined}
      </StatusMessage>
      {shown ? (
        <ButtonLink to={link.to} icon="play">
          {link.label}
        </ButtonLink>
      ) : null}
    </div>
  )
}
