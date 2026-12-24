import type { ReactNode, Ref } from 'react'
import buttonStyles from './Button.module.css'
import { icons, type IconName } from './icons'
import styles from './BuilderHeader.module.css'
import { TitleBar, type Back } from './TitleBar'

// The builder outline's header. Below 64rem it is the phone title bar (back button, parent
// line, the wrapping h1). From 64rem it is the h1 with, above it, the "Show lessons" button
// and the course name as a small muted line where the tree is not in place.
// `actions` is a wrapping row of the head's quiet buttons under the h1 (below 64rem the first
// row under the title bar); while the buttons cannot be shown the caller passes
// `UnseenActions`, so nothing under the head moves when they come or go.
export function BuilderHeader({
  title,
  titleRef,
  back,
  course,
  treeButton,
  actions,
}: {
  title: string
  titleRef?: Ref<HTMLHeadingElement>
  // The phone title bar's back button and parent line; pass it only below 64rem.
  back?: Back
  course?: string
  treeButton?: ReactNode
  actions?: ReactNode
}) {
  return (
    <div className={styles.header}>
      {treeButton ? (
        <div className={`${styles.tree} ${buttonStyles.startEdge}`}>
          {treeButton}
        </div>
      ) : null}
      {course ? <p className={styles.course}>{course}</p> : null}
      <TitleBar title={title} back={back} titleRef={titleRef} />
      {actions ? (
        <div className={`${styles.actions} ${buttonStyles.startEdge}`}>
          {actions}
        </div>
      ) : null}
    </div>
  )
}

// The look of the head's quiet buttons, unseen: not visible, not focusable and not in the
// accessibility tree, and as wide as the buttons, so the row has the lines they will have.
// The labels are generated text, so the page's text does not hold them.
export function UnseenActions({
  actions,
}: {
  actions: { label: string; icon?: IconName }[]
}) {
  return actions.map(({ label, icon }) => {
    const Icon = icon ? icons[icon] : null
    const classes = [buttonStyles.button, buttonStyles.quiet, styles.unseen]
    if (Icon) classes.push(buttonStyles.withIcon)
    return (
      <span key={label} className={classes.join(' ')} aria-hidden="true">
        {Icon && <Icon />}
        <span className={styles.unseenLabel} data-label={label} />
      </span>
    )
  })
}
