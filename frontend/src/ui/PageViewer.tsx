import type { KeyboardEvent, MouseEvent, ReactNode, Ref } from 'react'
import styles from './PageViewer.module.css'

// The layout of the pages of an import: the thumbnails, a toolbar row and the page, and a
// second column beside them from 64rem. The image is sized by its own column, never by the
// window.
export function PageViewer({
  thumbnails,
  toolbar,
  note,
  label,
  areaRef,
  onKeyDown,
  aside,
  noTabStop,
  split,
  children,
}: {
  thumbnails?: ReactNode
  // The row above the page; it takes no room while there is no control.
  toolbar?: ReactNode
  // What stands between the toolbar and the page, such as a message about the toolbar.
  note?: ReactNode
  // The name of the page area.
  label: string
  areaRef: Ref<HTMLDivElement>
  // The keys of the whole viewer.
  onKeyDown: (event: KeyboardEvent) => void
  // The column beside the page; below 64rem it follows the page.
  aside?: ReactNode
  // For a page area that has a tab stop of its own inside; a script can still focus it.
  noTabStop?: boolean
  // From 64rem the two columns are equal, and the second holds a pane of its own height.
  split?: boolean
  children: ReactNode
}) {
  // Safari gives a clicked button no focus, and the arrow keys need focus in here.
  function focusPressed(event: MouseEvent) {
    ;(event.target as Element).closest('button')?.focus()
  }

  const classes = [styles.viewer]
  if (thumbnails) classes.push(styles.withThumbnails)
  if (aside) classes.push(styles.withAside)
  if (split) classes.push(styles.split)

  return (
    <div
      className={classes.join(' ')}
      onKeyDown={onKeyDown}
      onClickCapture={focusPressed}
    >
      {thumbnails}
      <div className={styles.main}>
        <div className={styles.controls}>
          <div className={styles.toolbar}>{toolbar}</div>
          {note}
        </div>
        <div
          ref={areaRef}
          className={styles.area}
          role="group"
          tabIndex={noTabStop ? -1 : 0}
          aria-label={label}
        >
          {children}
        </div>
      </div>
      {aside ? <div className={styles.aside}>{aside}</div> : null}
    </div>
  )
}
