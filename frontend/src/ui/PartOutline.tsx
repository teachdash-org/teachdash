import { useId } from 'react'
import type {
  FocusEventHandler,
  PointerEventHandler,
  ReactNode,
  Ref,
} from 'react'
import buttonStyles from './Button.module.css'
import styles from './PartOutline.module.css'
import { StatusBadge } from './StatusBadge'

// The outline's list of parts, named by the caller ("Parts").
export function PartList({
  label,
  onFocus,
  onBlur,
  onPointerDown,
  before,
  children,
}: {
  label: string
  // Rendered right before the list in a container that anchors its overlay (the first skip link).
  before?: ReactNode
  // The handlers of the reveal rule (`useRevealedParts`): focus and pointer events bubble here.
  onFocus?: FocusEventHandler
  onBlur?: FocusEventHandler
  onPointerDown?: PointerEventHandler
  children: ReactNode
}) {
  const list = (
    <ul
      aria-label={label}
      className={styles.list}
      onFocus={onFocus}
      onBlur={onBlur}
      onPointerDown={onPointerDown}
    >
      {children}
    </ul>
  )
  // The container is always there, so the list is not remounted when the link comes or goes.
  return (
    <div className={styles.anchor}>
      {before}
      {list}
    </div>
  )
}

// A part's head: the name as a heading of level 2 that is a focus target only (a pick and a
// delete move focus here), "Delete" at the right of the first line and the other actions on
// a second line. The tab order is the visual order, so `deleteAction` comes first. A head
// that is not `revealed` keeps both lines and their space but hides them, so nothing moves on
// a reveal and the buttons leave the tab order and the accessibility tree (R9-S17). The
// stylesheet and unit tests (jsdom applies no CSS) rely on `aria-hidden`. Both lines carry
// `data-head-actions`, so the reveal rule knows focus on them and which heads are shown.
export function PartHead({
  partId,
  revealed,
  title,
  count,
  mark,
  headingRef,
  deleteAction,
  actions,
  notice,
  body,
  busy,
}: {
  partId: string
  revealed: boolean
  title: string
  // The item count, plain muted text beside the name (a sibling of the heading).
  count?: string
  // A neutral badge after the count, such as "Hidden from students"; it describes the heading.
  mark?: string
  headingRef?: Ref<HTMLHeadingElement>
  deleteAction?: ReactNode
  actions?: ReactNode
  // A message about the head's actions, under them; shown also while the actions are hidden.
  notice?: ReactNode
  // What the part holds below its head; `busy` marks it as still loading.
  body?: ReactNode
  busy?: boolean
}) {
  const markId = useId()
  return (
    <li className={styles.part} data-part-id={partId}>
      <div className={styles.name}>
        <div className={styles.identity}>
          <h2
            ref={headingRef}
            tabIndex={-1}
            className={styles.title}
            aria-describedby={mark ? markId : undefined}
          >
            {title}
          </h2>
          {count ? <span className={styles.count}>{count}</span> : null}
          {mark ? (
            <span id={markId}>
              <StatusBadge tone="neutral" alignBaseline>
                {mark}
              </StatusBadge>
            </span>
          ) : null}
        </div>
        {deleteAction ? (
          <div
            className={styles.delete}
            data-head-actions=""
            aria-hidden={revealed ? undefined : true}
          >
            {deleteAction}
          </div>
        ) : null}
      </div>
      {actions ? (
        <div
          className={`${styles.actions} ${buttonStyles.startEdgeCompact}`}
          data-head-actions=""
          aria-hidden={revealed ? undefined : true}
        >
          {actions}
        </div>
      ) : null}
      {notice ? <div className={styles.notice}>{notice}</div> : null}
      {body ? (
        <div className={styles.body} aria-busy={busy || undefined}>
          {body}
        </div>
      ) : null}
    </li>
  )
}

// The row after the last part (or after the empty text) that holds "Add part": it keeps the
// button's own width instead of the body's full width.
export function AddPartRow({ children }: { children: ReactNode }) {
  return (
    <div className={`${styles.add} ${buttonStyles.startEdge}`}>{children}</div>
  )
}
