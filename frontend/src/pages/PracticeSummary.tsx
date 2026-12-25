import { useLayoutEffect } from 'react'
import type { Ref, RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import type {
  LanguagePair,
  PracticeMode,
  PracticeResult,
  PracticeTask,
} from '../api/vocabulary'
import { Button } from '../ui/Button'
import { ButtonLink } from '../ui/ButtonLink'
import { focusUnmoved } from '../ui/focusUnmoved'
import { SummaryActions, WordList } from '../ui/PracticeResults'
import { Section } from '../ui/Section'
import { BatchFailure, type StartFailure } from './PracticeStart'

// The end of a session with at least one answer: how many were right, the words learned and
// missed, and "Practise again".
export function PracticeSummary({
  mode,
  languages,
  answers,
  titleRef,
  headingRef,
  pending,
  failure,
  onAgain,
  onRetry,
  againRef,
  retryRef,
}: {
  mode: PracticeMode
  languages: LanguagePair
  answers: (PracticeResult & { task: PracticeTask })[]
  // The page's h1: focus left there by the end of the session moves on to the summary.
  titleRef: RefObject<HTMLHeadingElement | null>
  headingRef: RefObject<HTMLHeadingElement | null>
  // The button whose batch request is running.
  pending: 'start' | 'retry' | undefined
  failure: StartFailure | undefined
  onAgain: () => void
  onRetry: () => void
  againRef: Ref<HTMLButtonElement>
  retryRef: Ref<HTMLButtonElement>
}) {
  const { t } = useTranslation()

  useLayoutEffect(() => {
    if (focusUnmoved(titleRef.current)) headingRef.current?.focus()
  }, [headingRef, titleRef])

  // The word first in both modes: it is what was asked in `CHOOSE`, and expected in `TYPE`.
  const words = (chosen: typeof answers) =>
    chosen.map(({ task, expected }) => ({
      key: task.entryId,
      word: mode === 'CHOOSE' ? task.prompt : expected,
      translation: mode === 'CHOOSE' ? expected : task.prompt,
    }))
  const lists = [
    {
      title: t('vocabulary.practice.learnedList'),
      words: words(answers.filter((answer) => answer.learned)),
    },
    {
      title: t('vocabulary.practice.missed'),
      words: words(answers.filter((answer) => !answer.correct)),
    },
  ]

  return (
    <>
      <Section
        title={t('vocabulary.practice.score', {
          right: answers.filter((answer) => answer.correct).length,
          total: answers.length,
        })}
        headingRef={headingRef}
      />
      {lists.map((list) =>
        list.words.length > 0 ? (
          <Section key={list.title} title={list.title}>
            <WordList
              words={list.words}
              wordLang={languages.sourceLanguage}
              translationLang={languages.translationLanguage}
            />
          </Section>
        ) : null,
      )}
      <SummaryActions>
        <Button
          ref={againRef}
          busy={pending === 'start'}
          busyLabel={t('ui.loading')}
          disabled={pending === 'retry'}
          onClick={onAgain}
        >
          {t('vocabulary.practice.again')}
        </Button>
        <ButtonLink to="/student/vocabulary">
          {t('vocabulary.practice.toDictionary')}
        </ButtonLink>
      </SummaryActions>
      <BatchFailure
        failure={failure}
        pending={pending}
        onRetry={onRetry}
        retryRef={retryRef}
      />
    </>
  )
}
