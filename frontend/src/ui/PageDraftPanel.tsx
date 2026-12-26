import { useId, useLayoutEffect, type Ref, type RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from './Button'
import { ButtonRow } from './ButtonRow'
import type { IconName } from './icons'
import styles from './PageDraftPanel.module.css'
import { ProgressBar } from './ProgressBar'
import { StatusBadge } from './StatusBadge'
import { StatusMessage, type StatusTone } from './StatusMessage'
import { Text } from './Text'
import { TextLink } from './TextLink'

// Where the lesson's title goes in the translated heading, so it can carry its own `lang`.
const LESSON = '\u0000'

export type DraftPageState =
  'pending' | 'running' | 'done' | 'failed' | 'notAdded'

const badges: Record<DraftPageState, { tone: StatusTone; icon: IconName }> = {
  pending: { tone: 'neutral', icon: 'info' },
  running: { tone: 'neutral', icon: 'info' },
  done: { tone: 'success', icon: 'check' },
  failed: { tone: 'danger', icon: 'alert' },
  notAdded: { tone: 'neutral', icon: 'ban' },
}

// The state of one page, in the panel's row and under its thumbnail.
export function DraftPageBadge({ state }: { state: DraftPageState }) {
  const { t } = useTranslation()
  return (
    <StatusBadge {...badges[state]}>
      {t(`imports.pages.status.${state}`)}
    </StatusBadge>
  )
}

export type DraftPanelRow = {
  n: number
  state: DraftPageState
  counts?: { items: number; images: number; failed: number }
  failure?: string
}

export type PanelPart = 'heading' | 'stop'

export type DraftPanelResult = {
  lessonPath: string
  // The pages with items kept as images, each with the link to its region mode.
  images: { n: number; images: number; to: string }[]
}

// The page draft of an import: how far it is, its pages, "Stop adding pages" and what it
// leads to when it has ended.
export function PageDraftPanel({
  lesson,
  gone,
  ended,
  queued,
  progress,
  rows,
  stopped,
  stillReading,
  alert,
  summary,
  result,
  onClose,
  stop,
  rowsOpen,
  onToggleRows,
  foldRows,
  headingRef,
  stopRef,
  carry,
}: {
  // Unknown: the heading names no lesson.
  lesson?: { title: string; lang: string }
  // The lesson of the draft no longer exists.
  gone: boolean
  ended: boolean
  queued: boolean
  // Only while the draft is queued or running.
  progress?: { done: number; total: number }
  rows: DraftPanelRow[]
  stopped: boolean
  // The page that may still be added after a stop.
  stillReading?: number
  // Why the draft stopped early.
  alert?: string
  // The totals of a draft that is done.
  summary?: {
    done: number
    total: number
    items: number
    images: number
    failed: number
  }
  // Absent until a draft that added a page has ended.
  result?: DraftPanelResult
  // Absent until the draft has ended.
  onClose?: () => void
  // Absent when there is nothing to stop.
  stop?: { busy: boolean; failed: boolean; onStop: () => void }
  rowsOpen: boolean
  onToggleRows: () => void
  // Below 64rem the rows stand behind a button.
  foldRows: boolean
  headingRef: RefObject<HTMLHeadingElement | null>
  stopRef: Ref<HTMLButtonElement>
  // Keeps focus in the panel when it is mounted again in the other place of the layout.
  carry: RefObject<PanelPart | undefined>
}) {
  const { t } = useTranslation()
  const rowsId = useId()

  useLayoutEffect(() => {
    const heading = headingRef.current!
    const panel = heading.parentElement!
    if (carry.current) {
      const button = panel.querySelector<HTMLButtonElement>(
        '[data-part=stop] button',
      )
      ;(carry.current === 'stop' && button ? button : heading).focus()
    }
    return () => {
      const focused = document.activeElement
      if (!focused || !panel.contains(focused)) return
      carry.current = focused.closest('[data-part=stop]') ? 'stop' : 'heading'
    }
  }, [carry, headingRef])

  const key = !lesson ? 'titleNoLesson' : ended ? 'titleEnded' : 'title'
  const [before, after] = t(`imports.pages.${key}`, { lesson: LESSON }).split(
    LESSON,
  )
  const progressText = queued
    ? t('imports.pages.queued')
    : progress && t('imports.pages.processed', progress)

  return (
    <section className={styles.panel}>
      <h2 ref={headingRef} className={styles.title} tabIndex={-1}>
        {before}
        {lesson ? <span lang={lesson.lang}>{lesson.title}</span> : null}
        {after}
      </h2>
      {gone && alert !== t('imports.pages.failure.LESSON_DELETED') ? (
        <Text noMargin>{t('imports.pages.failure.LESSON_DELETED')}</Text>
      ) : null}
      {progress && progressText ? (
        <div className={styles.progress}>
          <p className={styles.line}>{progressText}</p>
          <ProgressBar
            value={(progress.done / Math.max(progress.total, 1)) * 100}
            label={progressText}
          />
        </div>
      ) : null}
      {stop ? (
        <div className={styles.stop} data-part="stop">
          <Button
            ref={stopRef}
            variant="secondary"
            ariaDisabled={stop.busy}
            reserveLabel={t(
              stop.busy ? 'imports.pages.stop' : 'imports.pages.stopping',
            )}
            onClick={stop.onStop}
          >
            {t(stop.busy ? 'imports.pages.stopping' : 'imports.pages.stop')}
          </Button>
          {stop.failed ? (
            <StatusMessage tone="danger">
              {t('imports.pages.errors.stop')}
            </StatusMessage>
          ) : null}
        </div>
      ) : null}
      {/* Always in the panel, so the end of the draft is announced. */}
      <StatusMessage
        tone={!gone && summary && summary.done > 0 ? 'success' : 'neutral'}
        block
      >
        {summary ? (
          <>
            <div>{t('imports.pages.summary', summary)}</div>
            <div>{t('imports.pages.counts', summary)}</div>
          </>
        ) : stopped && !gone ? (
          [
            t('imports.pages.stopped'),
            stillReading === undefined
              ? undefined
              : t('imports.pages.stillReading', { n: stillReading }),
          ]
            .filter(Boolean)
            .join(' ')
        ) : undefined}
      </StatusMessage>
      {alert ? <StatusMessage tone="danger">{alert}</StatusMessage> : null}
      {result ? (
        <div className={styles.result}>
          <div className={styles.group}>
            <TextLink to={result.lessonPath}>
              {t('imports.region.openLesson')}
            </TextLink>
            <Text noMargin>{t('imports.pages.checkItems')}</Text>
          </div>
          {result.images.length > 0 ? (
            <div className={styles.group}>
              <div className={styles.images}>
                {result.images.map(({ n, images, to }) => (
                  <div key={n} className={styles.image}>
                    <span>{t('imports.pages.images', { n, images })}</span>
                    <TextLink
                      to={to}
                      replace
                      ariaLabel={t('imports.pages.convertName', { n })}
                    >
                      {t('imports.pages.convert')}
                    </TextLink>
                  </div>
                ))}
              </div>
              <Text noMargin>{t('imports.pages.deleteImage')}</Text>
            </div>
          ) : null}
        </div>
      ) : null}
      {foldRows && rows.length > 0 ? (
        <div>
          <Button
            variant="secondary"
            icon={rowsOpen ? 'chevDown' : 'chevRight'}
            ariaExpanded={rowsOpen}
            ariaControls={rowsId}
            onClick={onToggleRows}
          >
            {t('imports.pages.rows')}
          </Button>
        </div>
      ) : null}
      {/* Safari drops the list role of a list without markers. */}
      <ul
        id={rowsId}
        role="list"
        className={foldRows && !rowsOpen ? styles.closed : styles.rows}
      >
        {rows.map((row) => (
          <li key={row.n} className={styles.row}>
            <div className={styles.head}>
              <span>{t('imports.viewer.page', { number: row.n })}</span>
              <DraftPageBadge state={row.state} />
            </div>
            {row.counts ? (
              <p className={styles.counts}>
                {t('imports.pages.counts', row.counts)}
              </p>
            ) : null}
            {row.failure ? (
              <p className={styles.failure}>{row.failure}</p>
            ) : null}
          </li>
        ))}
      </ul>
      {onClose ? (
        <ButtonRow flush startEdge>
          <Button variant="quiet" onClick={onClose}>
            {t('imports.pages.close')}
          </Button>
        </ButtonRow>
      ) : null}
    </section>
  )
}
