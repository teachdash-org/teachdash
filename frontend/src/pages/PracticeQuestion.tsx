import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import type { RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import { ApiError, messageForCode } from '../api/client'
import {
  answerPractice,
  type LanguagePair,
  type PracticeMode,
  type PracticeResult,
  type PracticeTask,
} from '../api/vocabulary'
import { Button } from '../ui/Button'
import { ButtonRow } from '../ui/ButtonRow'
import { focusUnmoved } from '../ui/focusUnmoved'
import { Form } from '../ui/Form'
import { PracticeOptions } from '../ui/PracticeOptions'
import {
  PracticeAction,
  PracticeEnd,
  PracticeFeedback,
  PracticePrompt,
  PracticeStep,
} from '../ui/PracticeTask'
import { StatusMessage } from '../ui/StatusMessage'
import { TextInput } from '../ui/TextInput'

// The codes of a refused typed answer that the field shows as its error.
const FIELD_CODES = ['REQUIRED', 'TOO_LONG']

// The answer to a task: not sent, on its way (`code` set while it is a retry), failed or
// judged. A failure is kept as its code, so a language switch re-renders its text.
type Answer =
  | { status: 'idle' }
  | { status: 'pending'; retry?: { code: string | undefined } }
  | { status: 'failed'; code: string | undefined }
  | { status: 'judged'; result: PracticeResult }

// One numbered task of a session. The page mounts it anew for every session and task, so an
// answer that arrives after it is gone changes nothing.
export function PracticeQuestion({
  task,
  number,
  total,
  mode,
  languages,
  titleRef,
  onAnswered,
  onNext,
  onGone,
  onChoiceImpossible,
  onEnd,
}: {
  task: PracticeTask
  number: number
  total: number
  mode: PracticeMode
  languages: LanguagePair
  // The page's h1: focus left there by "Start" moves on to the task.
  titleRef: RefObject<HTMLHeadingElement | null>
  onAnswered: (result: PracticeResult) => void
  onNext: () => void
  // The entry was deleted. `held`: the focus is still in the question, or nowhere.
  onGone: (held: boolean) => void
  // Too few different translations are left for a choice.
  onChoiceImpossible: () => void
  onEnd: () => void
}) {
  const { t } = useTranslation()
  const progressId = useId()
  const promptId = useId()
  const [answer, setAnswer] = useState<Answer>({ status: 'idle' })
  const [chosen, setChosen] = useState<number>()
  const [typed, setTyped] = useState('')
  const [fieldError, setFieldError] = useState<string>()
  // Where focus goes in the render that follows an answered request.
  const [focusAfter, setFocusAfter] = useState<{
    to: 'next' | 'retry' | 'input'
  }>()
  const area = useRef<HTMLDivElement>(null)
  const group = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const next = useRef<HTMLButtonElement>(null)
  const retry = useRef<HTMLButtonElement>(null)
  const end = useRef<HTMLButtonElement>(null)
  const shown = useRef(true)
  const choosing = mode === 'CHOOSE'
  const control = choosing ? group : input

  useEffect(() => {
    shown.current = true
    return () => {
      shown.current = false
    }
  }, [])

  // A new task takes the focus, unless the person has moved it elsewhere.
  useLayoutEffect(() => {
    if (focusUnmoved(titleRef.current)) control.current?.focus()
  }, [control, titleRef])

  useLayoutEffect(() => {
    if (!focusAfter) return
    const target = { next, retry, input }[focusAfter.to].current
    // From the answer itself the focus moves on; from anywhere else it stays.
    if (
      focusUnmoved(null) ||
      area.current?.contains(document.activeElement) === true
    ) {
      target?.focus()
    }
  }, [focusAfter])

  const send = async (text: string, isRetry: boolean) => {
    // The pressed button is disabled below, which would drop its focus to <body>.
    control.current?.focus()
    setAnswer((current) => ({
      status: 'pending',
      retry:
        isRetry && current.status === 'failed'
          ? { code: current.code }
          : undefined,
    }))
    try {
      const result = await answerPractice(task.entryId, { mode, answer: text })
      if (!shown.current) return
      setAnswer({ status: 'judged', result })
      setFocusAfter({ to: 'next' })
      onAnswered(result)
    } catch (error) {
      if (!shown.current) return
      const failure = error instanceof ApiError ? error : undefined
      const refused = failure?.fieldErrors.find(
        (each) => each.field === 'answer' && FIELD_CODES.includes(each.code),
      )
      if (failure?.status === 404) {
        onGone(
          focusUnmoved(end.current) ||
            area.current?.contains(document.activeElement) === true,
        )
      } else if (choosing && failure?.code === 'NOT_ENOUGH_ENTRIES') {
        onChoiceImpossible()
      } else if (!choosing && failure?.status === 400 && refused) {
        setAnswer({ status: 'idle' })
        setFieldError(refused.code)
        setFocusAfter({ to: 'input' })
      } else {
        setAnswer({ status: 'failed', code: failure?.code })
        setFocusAfter({ to: 'retry' })
      }
    }
  }

  const check = () => {
    if (answer.status !== 'idle') return
    if (typed.trim() === '') {
      setFieldError('EMPTY')
      input.current?.focus()
      return
    }
    setFieldError(undefined)
    void send(typed, false)
  }

  const result = answer.status === 'judged' ? answer.result : undefined
  const retrying = answer.status === 'pending' ? answer.retry : undefined
  const failure = answer.status === 'failed' ? answer : retrying

  return (
    <>
      <PracticePrompt
        progressId={progressId}
        progress={t('vocabulary.practice.progress', { n: number, total })}
        promptId={promptId}
        prompt={task.prompt}
        lang={
          choosing ? languages.sourceLanguage : languages.translationLanguage
        }
      />
      <div ref={area}>
        {choosing ? (
          <PracticeOptions
            options={task.options!}
            lang={languages.translationLanguage}
            labelledBy={promptId}
            describedBy={progressId}
            groupRef={group}
            chosen={chosen}
            pending={answer.status === 'pending' && !retrying}
            locked={failure !== undefined}
            correct={result?.correct}
            onPick={(index) => {
              setChosen(index)
              void send(task.options![index], false)
            }}
          />
        ) : (
          <Form
            onSubmit={(event) => {
              event.preventDefault()
              check()
            }}
          >
            <TextInput
              label={t('vocabulary.practice.answer')}
              value={typed}
              onChange={(value) => {
                setTyped(value)
                setFieldError(undefined)
              }}
              inputRef={input}
              lang={languages.sourceLanguage}
              readOnly={answer.status !== 'idle'}
              judged={result !== undefined}
              autoComplete="off"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              describedBy={`${promptId} ${progressId}`}
              error={
                fieldError === undefined
                  ? undefined
                  : fieldError === 'EMPTY'
                    ? t('vocabulary.practice.typeWord')
                    : t(`fieldErrors.${fieldError}`)
              }
            />
            {result ? null : (
              <PracticeAction>
                <Button
                  type="submit"
                  busy={answer.status === 'pending' && !retrying}
                  busyLabel={t('vocabulary.practice.checking')}
                  disabled={failure !== undefined}
                >
                  {t('vocabulary.practice.check')}
                </Button>
              </PracticeAction>
            )}
          </Form>
        )}
        <PracticeFeedback
          result={result}
          lang={
            choosing ? languages.translationLanguage : languages.sourceLanguage
          }
        />
        {failure ? (
          <PracticeStep>
            <StatusMessage tone="danger">
              {messageForCode(failure.code)}
            </StatusMessage>
            <ButtonRow>
              <Button
                ref={retry}
                variant="secondary"
                busy={retrying !== undefined}
                busyLabel={t('vocabulary.practice.checking')}
                onClick={() =>
                  void send(choosing ? task.options![chosen!] : typed, true)
                }
              >
                {t('ui.tryAgain')}
              </Button>
            </ButtonRow>
          </PracticeStep>
        ) : null}
        {result ? (
          <PracticeStep>
            <PracticeAction>
              <Button ref={next} onClick={onNext}>
                {t('vocabulary.practice.next')}
              </Button>
            </PracticeAction>
          </PracticeStep>
        ) : null}
      </div>
      <PracticeEnd>
        <ButtonRow flush startEdge>
          <Button ref={end} variant="quiet" onClick={onEnd}>
            {t('vocabulary.practice.end')}
          </Button>
        </ButtonRow>
      </PracticeEnd>
    </>
  )
}
