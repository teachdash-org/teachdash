import { useTranslation } from 'react-i18next'
import type { KeyboardEvent, Ref } from 'react'
import { Button } from './Button'
import { RightIcon, WrongIcon } from './icons'
import styles from './PracticeOptions.module.css'

const DIGITS = ['1', '2', '3', '4']

// The translations of a choose-the-translation task: four buttons in a named group, which the
// keys 1 to 4 press while focus is inside it, and, once the answer is judged, a plain list
// with the chosen one marked. Both forms take the same room, so nothing moves.
export function PracticeOptions({
  options,
  lang,
  labelledBy,
  describedBy,
  groupRef,
  chosen,
  pending,
  locked,
  correct,
  onPick,
}: {
  options: string[]
  lang: string
  labelledBy: string
  describedBy: string
  groupRef: Ref<HTMLDivElement>
  // The index of the option that was sent.
  chosen: number | undefined
  // The chosen option itself is waiting for its answer.
  pending: boolean
  // No option can be pressed: they stay focusable and `aria-disabled`.
  locked: boolean
  // Set by the judged answer, which turns the buttons into a list.
  correct: boolean | undefined
  onPick: (index: number) => void
}) {
  const { t } = useTranslation()

  const content = (option: string, index: number, mark?: boolean) => (
    <span className={styles.option}>
      <span className={styles.digit} aria-hidden="true">
        {DIGITS[index]}
      </span>
      <span className={styles.text} lang={lang}>
        {option}
      </span>
      <span className={styles.mark}>
        {mark === undefined ? null : mark ? <RightIcon /> : <WrongIcon />}
      </span>
    </span>
  )

  if (correct !== undefined) {
    return (
      <ul className={styles.options}>
        {options.map((option, index) => {
          const own = index === chosen
          const marked = correct ? styles.right : styles.wrong
          return (
            <li
              key={index}
              className={own ? `${styles.item} ${marked}` : styles.item}
            >
              {own ? (
                <span className={styles.hidden}>
                  {t('vocabulary.practice.answer')}
                </span>
              ) : null}
              {content(option, index, own ? correct : undefined)}
            </li>
          )
        })}
      </ul>
    )
  }

  const onKeyDown = (event: KeyboardEvent) => {
    const index = DIGITS.indexOf(event.key)
    if (index < 0 || event.repeat) return
    if (event.ctrlKey || event.metaKey || event.altKey) return
    event.preventDefault()
    if (!locked && !pending) onPick(index)
  }

  return (
    <div
      ref={groupRef}
      role="group"
      tabIndex={-1}
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      className={styles.options}
      onKeyDown={onKeyDown}
    >
      {options.map((option, index) => {
        const busy = pending && index === chosen
        return (
          <Button
            key={index}
            variant="secondary"
            busy={busy}
            busyLabel={t('vocabulary.practice.checking')}
            ariaDisabled={(locked || pending) && !busy}
            onClick={() => {
              if (!locked && !pending) onPick(index)
            }}
          >
            {content(option, index)}
          </Button>
        )
      })}
    </div>
  )
}
