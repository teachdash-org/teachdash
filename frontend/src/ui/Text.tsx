import type { ReactNode } from 'react'
import styles from './Text.module.css'

// `wrap` lets a long word without spaces, such as an email, break across lines.
// `strong` is a line that carries the page's content: body colour, weight 600.
// `tone="body"` is the body colour alone, for the text a confirmation warns with.
// `reserveControl` keeps the line as tall as a button, for a state that a button replaces.
// `live` puts the line in a polite status region that is always rendered, so it exists before
// its text changes; the paragraph is there only while there is text, so no text adds no space.
// `reserve`, with `live`, keeps the region as tall as that text would be, whatever it holds.
// `afterMessage` keeps a line, such as a link, a gap under the banner it belongs to.
export function Text({
  children,
  wrap,
  strong,
  tone,
  reserveControl,
  live,
  reserve,
  noMargin,
  afterMessage,
}: {
  children?: ReactNode
  wrap?: boolean
  strong?: boolean
  tone?: 'body'
  reserveControl?: boolean
  live?: boolean
  reserve?: string
  // For a line inside a block that does its own spacing (a data table row's detail).
  noMargin?: boolean
  afterMessage?: boolean
}) {
  const classes = [styles.text]
  if (wrap) classes.push(styles.wrap)
  if (strong) classes.push(styles.strong)
  if (tone === 'body') classes.push(styles.body)
  if (reserveControl) classes.push(styles.reserveControl)
  if (noMargin) classes.push(styles.noMargin)
  if (afterMessage) classes.push(styles.afterMessage)
  const paragraph = <p className={classes.join(' ')}>{children}</p>
  if (!live) {
    return paragraph
  }
  const empty = children === undefined || children === null || children === ''
  // A plain block with no margin or padding: the paragraph's margin collapses through it.
  const region = <div role="status">{empty ? null : paragraph}</div>
  if (reserve === undefined) {
    return region
  }
  // The hidden copy is outside the region, so it is never announced.
  return (
    <div className={styles.reserve} data-reserve={reserve}>
      {region}
    </div>
  )
}
