import { useId, useState } from 'react'
import { Button } from './Button'
import { icons, type IconName } from './icons'
import styles from './HomeworkPanel.module.css'

export type PanelEntry = {
  number: number
  // What the number is read as: "Question 3".
  label: string
  icon: IconName
  state: string
}

// The panel of a homework: the questions with their states, each a link to its heading, and
// what happens on sending. Where it is under the text the list folds behind a button.
export function HomeworkPanel({
  title,
  entries,
  whenSend,
}: {
  title: string
  entries: PanelEntry[]
  whenSend?: { title: string; body: string }
}) {
  const [open, setOpen] = useState(false)
  const list = useId()

  return (
    <div>
      <h2 className={styles.heading}>{title}</h2>
      <div className={styles.toggle}>
        <Button
          variant="secondary"
          icon={open ? 'chevDown' : 'chevRight'}
          ariaExpanded={open}
          ariaControls={list}
          onClick={() => setOpen(!open)}
        >
          {title}
        </Button>
      </div>
      <ol id={list} className={open ? styles.list : styles.closed}>
        {entries.map(({ number, label, icon, state }) => {
          const Icon = icons[icon]
          return (
            <li key={number}>
              <a
                href={`#question-${number}`}
                className={styles.link}
                onClick={(event) => {
                  // Move focus without adding a hash to the router's URL.
                  event.preventDefault()
                  const heading = document.getElementById(`question-${number}`)
                  heading?.focus({ preventScroll: true })
                  heading?.scrollIntoView?.({ block: 'start' })
                }}
              >
                <span aria-hidden="true" className={styles.number}>
                  {number}
                </span>
                <span className={styles.hidden}>{label}</span>{' '}
                <span className={styles.state}>
                  <Icon size="small" />
                  {state}
                </span>
              </a>
            </li>
          )
        })}
      </ol>
      {whenSend ? (
        <div className={styles.whenSend}>
          <h2 className={styles.title}>{whenSend.title}</h2>
          <p>{whenSend.body}</p>
        </div>
      ) : null}
    </div>
  )
}
