import type { ReactNode } from 'react'
import { AlertIcon, CheckIcon, InfoIcon } from './icons'
import styles from './StatusMessage.module.css'

export type StatusTone = 'neutral' | 'success' | 'danger'

const toneIcon = { neutral: InfoIcon, success: CheckIcon, danger: AlertIcon }

// A success or neutral message is announced only if its status region was in the page before
// it: render the element always and pass no children for "no message". A conditional
// `{x ? <StatusMessage/> : null}` around it silently brings the defect back. An alert is
// announced when inserted, so it is mounted with its text.
export function StatusMessage({
  tone,
  id,
  block,
  children,
}: {
  tone: StatusTone
  // For a field that names the message in `aria-describedby`.
  id?: string
  // The content holds blocks (lines, a list), which a paragraph cannot.
  block?: boolean
  children?: ReactNode
}) {
  const Icon = toneIcon[tone]
  const danger = tone === 'danger'
  const Box = block ? 'div' : 'p'
  const Content = block ? 'div' : 'span'
  const message =
    children === undefined ||
    children === null ||
    children === false ||
    children === '' ? null : (
      <Box
        id={id}
        role={danger ? 'alert' : undefined}
        className={`${styles.status} ${styles[tone]}`}
      >
        <Icon />
        <Content>{children}</Content>
      </Box>
    )
  return danger ? message : <div role="status">{message}</div>
}
