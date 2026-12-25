import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { PracticeResult } from '../api/vocabulary'
import styles from './PracticeTask.module.css'
import { ResultLine } from './ResultLine'
import { StatusBadge } from './StatusBadge'

// The progress line and the word or translation asked for. Their ids name and describe the
// control the answer is given in.
export function PracticePrompt({
  progressId,
  progress,
  promptId,
  prompt,
  lang,
}: {
  progressId: string
  progress: string
  promptId: string
  prompt: string
  lang: string
}) {
  return (
    <div className={styles.head}>
      <p id={progressId} className={styles.progress}>
        {progress}
      </p>
      <p id={promptId} className={styles.prompt} lang={lang}>
        {prompt}
      </p>
    </div>
  )
}

// The judged answer. The status region is rendered with the task, so it is on the page before
// the result it announces.
export function PracticeFeedback({
  result,
  lang,
}: {
  result: PracticeResult | undefined
  // The language of the expected answer.
  lang: string
}) {
  const { t } = useTranslation()
  // The expected text is content: it stands in its own `lang` within the translated line.
  const [before, after] = t('vocabulary.practice.expected', {
    word: '\u0000',
  }).split('\u0000')
  return (
    <div role="status" className={styles.feedback}>
      {result ? (
        <>
          <ResultLine result={result.correct ? 'correct' : 'wrong'} />
          <p className={styles.expected}>
            {before}
            <span lang={lang}>{result.expected}</span>
            {after}
          </p>
          {result.learned ? (
            <StatusBadge tone="success" icon="check">
              {t('vocabulary.practice.learnedNow')}
            </StatusBadge>
          ) : null}
        </>
      ) : null}
    </div>
  )
}

// The one button that moves the task on ("Check", "Next"): the width of the column on phones.
export function PracticeAction({ children }: { children: ReactNode }) {
  return <div className={styles.action}>{children}</div>
}

// A block of the task with room above it: the failure of an answer, or "Next".
export function PracticeStep({ children }: { children: ReactNode }) {
  return <div className={styles.step}>{children}</div>
}

// "End session", set apart from the answer.
export function PracticeEnd({ children }: { children: ReactNode }) {
  return <div className={styles.end}>{children}</div>
}
