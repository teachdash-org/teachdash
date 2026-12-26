import type { MouseEvent, ReactNode, Ref } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import styles from './TextLink.module.css'

export function TextLink({
  to,
  state,
  ariaLabel,
  onClick,
  target,
  replace,
  children,
  ref,
}: {
  to: string
  state?: unknown
  // A name that tells the link apart from its like; start it with the visible text.
  ariaLabel?: string
  // May `preventDefault` to take the click over (an unsaved-changes question).
  onClick?: (event: MouseEvent<HTMLAnchorElement>) => void
  // A link that opens a new tab says so to assistive technology.
  target?: '_blank'
  // A plain click takes the place of the current history entry.
  replace?: boolean
  children: ReactNode
  // For a page that scrolls the link into view.
  ref?: Ref<HTMLAnchorElement>
}) {
  const { t } = useTranslation()
  return (
    <Link
      ref={ref}
      to={to}
      state={state}
      replace={replace}
      aria-label={ariaLabel}
      className={styles.link}
      onClick={onClick}
      target={target}
      rel={target ? 'noopener' : undefined}
    >
      {children}
      {target ? (
        <>
          {' '}
          <span className={styles.hidden}>{t('content.opensInNewTab')}</span>
        </>
      ) : null}
    </Link>
  )
}
