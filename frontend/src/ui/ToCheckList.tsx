import { useLayoutEffect, useRef, type MouseEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { ErrorWithRetry } from './ErrorWithRetry'
import { formatLongDate } from './formatLongDate'
import { List, ListItem } from './List'
import { Section } from './Section'
import { Text } from './Text'
import { TextLink } from './TextLink'
import styles from './ToCheckList.module.css'

export type ToCheckEntry = {
  key: string
  // What the answered item is called, and its lesson.
  item: string
  lesson: string
  submittedAt: string
  to: string
  state: unknown
  // May `preventDefault` to take the click over (an item of the same page).
  onClick: (event: MouseEvent<HTMLAnchorElement>) => void
}

// The section "To check" of the teacher's results page (web-course-students R9). When a new
// list removes the focused link or "Try again", focus goes to the section's heading, never to
// <body>; no other change of the list moves focus.
export function ToCheckList({
  entries,
  capped,
  retrying,
  onRetry,
}: {
  // `null` when the list could not be read.
  entries: ToCheckEntry[] | null
  // The list holds as many entries as the endpoint gives.
  capped: boolean
  retrying: boolean
  onRetry: () => void
}) {
  const { t, i18n } = useTranslation()
  const heading = useRef<HTMLHeadingElement>(null)
  // The element of the section that has, or last had, focus.
  const focused = useRef<Element>(null)

  useLayoutEffect(() => {
    const last = focused.current
    if (!last || last.isConnected) return
    focused.current = null
    const active = document.activeElement
    if (!active || active === document.body) heading.current?.focus()
  })

  return (
    <div
      className={styles.section}
      onFocus={(event) => {
        focused.current = event.target
      }}
      onBlur={(event) => {
        const { target } = event
        // Forget an element the person left. A removed one loses focus too, so look after
        // the commit: it is still in the page only if it was left.
        queueMicrotask(() => {
          if (target.isConnected && document.activeElement !== target) {
            focused.current = null
          }
        })
      }}
    >
      <Section
        title={t('lessonResults.review.toCheck.title')}
        headingRef={heading}
      >
        {entries === null ? (
          <ErrorWithRetry
            message={t('lessonResults.review.toCheck.loadFailed')}
            retryVariant="secondary"
            busy={retrying}
            onRetry={onRetry}
          />
        ) : entries.length === 0 ? (
          <Text noMargin>{t('lessonResults.review.toCheck.empty')}</Text>
        ) : (
          <>
            <Text>
              {capped
                ? t('lessonResults.review.toCheck.capped')
                : t('lessonResults.review.toCheck.count', {
                    count: entries.length,
                  })}
            </Text>
            <List>
              {entries.map((entry) => {
                const date = formatLongDate(
                  entry.submittedAt,
                  i18n.resolvedLanguage,
                )
                return (
                  <ListItem
                    key={entry.key}
                    title={
                      <TextLink
                        to={entry.to}
                        state={entry.state}
                        ariaLabel={t('lessonResults.review.toCheck.entry', {
                          item: entry.item,
                          lesson: entry.lesson,
                        })}
                        onClick={entry.onClick}
                      >
                        {entry.item}
                      </TextLink>
                    }
                    details={
                      <>
                        <p>{entry.lesson}</p>
                        {date === undefined ? null : (
                          <p>
                            {t('lessonResults.review.toCheck.sent', { date })}
                          </p>
                        )}
                      </>
                    }
                  />
                )
              })}
            </List>
          </>
        )}
      </Section>
    </div>
  )
}
