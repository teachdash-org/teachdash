import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useOutletContext } from 'react-router'
import { ApiError } from '../api/client'
import {
  getPracticeBatch,
  type LanguagePair,
  type PracticeBatch,
  type PracticeMode,
  type PracticePair,
  type PracticeResult,
  type PracticeTask,
} from '../api/vocabulary'
import { FrameBanner } from '../ui/AppFrame'
import { BackLink } from '../ui/BackLink'
import { ErrorWithRetry } from '../ui/ErrorWithRetry'
import { focusUnmoved } from '../ui/focusUnmoved'
import { Page, PageIntro } from '../ui/Page'
import { StatusMessage } from '../ui/StatusMessage'
import { Text } from '../ui/Text'
import { TitleBar } from '../ui/TitleBar'
import { PracticeQuestion } from './PracticeQuestion'
import { pairKey, PracticeStart, type StartFailure } from './PracticeStart'
import { PracticeSummary } from './PracticeSummary'

const DICTIONARY = '/student/vocabulary'

// The batch being practised, or just practised.
type Session = {
  // Sets this session apart from an earlier one with the same tasks.
  id: number
  mode: PracticeMode
  languages: LanguagePair
  tasks: PracticeTask[]
  // The index of the shown task.
  position: number
  // The judged answers, in order, with what was asked.
  answers: (PracticeResult & { task: PracticeTask })[]
  ended: boolean
}

export function PracticePage() {
  const { t } = useTranslation()
  const wide = useOutletContext<boolean>()
  const navigate = useNavigate()
  const intro = useRef<HTMLDivElement>(null)
  const title = useRef<HTMLHeadingElement>(null)
  const typeRadio = useRef<HTMLInputElement>(null)
  const startButton = useRef<HTMLButtonElement>(null)
  const startRetryButton = useRef<HTMLButtonElement>(null)
  const loadRetryButton = useRef<HTMLButtonElement>(null)
  const summaryHeading = useRef<HTMLHeadingElement>(null)
  const mounted = useRef(false)
  const sessions = useRef(0)

  // Absent until the arrival request has succeeded.
  const [pairs, setPairs] = useState<PracticePair[]>()
  const [loadError, setLoadError] = useState(false)
  const [loadRetrying, setLoadRetrying] = useState(false)
  const [chosenKey, setChosenKey] = useState<string>()
  const [mode, setMode] = useState<PracticeMode>('CHOOSE')
  const [chooseBlocked, setChooseBlocked] = useState(false)
  // The batch request of "Start" or "Practise again", or of its "Try again".
  const [pending, setPending] = useState<'start' | 'retry'>()
  const [failure, setFailure] = useState<StartFailure>()
  const [session, setSession] = useState<Session>()
  // The line that the task before this view was skipped: 0 for no line, else it counts the
  // skips in a row, so that each one puts a new text into the status region.
  const [skips, setSkips] = useState(0)
  // Where focus goes in the render that follows an answered request.
  const [focusAfter, setFocusAfter] = useState<{
    to: 'title' | 'type' | 'start' | 'retry' | 'loadRetry'
  }>()

  const pair = pairs?.find((each) => pairKey(each) === chosenKey) ?? pairs?.[0]

  // Takes the numbers of a batch: the chosen pair stays while the batch still has it, else
  // the first pair of the response is chosen.
  const showPairs = useCallback(
    (batch: PracticeBatch, wanted: LanguagePair | null) => {
      const key = wanted ? pairKey(wanted) : undefined
      const kept = batch.pairs.find((each) => pairKey(each) === key)
      const next = kept ?? batch.pairs[0]
      setPairs(batch.pairs)
      setChosenKey(next ? pairKey(next) : undefined)
      if (!kept) setChooseBlocked(false)
    },
    [],
  )

  // The arrival request: the pairs and the default one, never a 409 in `TYPE`.
  const load = useCallback(
    async (isRetry: boolean) => {
      if (isRetry) setLoadRetrying(true)
      try {
        const batch = await getPracticeBatch({ mode: 'TYPE' })
        if (!mounted.current) return
        showPairs(batch, batch.languages)
        setLoadError(false)
        setLoadRetrying(false)
        if (isRetry) setFocusAfter({ to: 'title' })
      } catch {
        if (!mounted.current) return
        setLoadError(true)
        setLoadRetrying(false)
        if (isRetry) setFocusAfter({ to: 'loadRetry' })
      }
    },
    [showPairs],
  )

  useEffect(() => {
    mounted.current = true
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial fetch
    void load(false)
    return () => {
      mounted.current = false
    }
  }, [load])

  // A held Enter or Space does nothing anywhere on this page: it would press what comes next.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.repeat && (event.key === 'Enter' || event.key === ' ')) {
        event.preventDefault()
      }
    }
    document.addEventListener('keydown', onKeyDown, true)
    return () => document.removeEventListener('keydown', onKeyDown, true)
  }, [])

  useLayoutEffect(() => {
    if (!focusAfter) return
    const target = {
      title,
      type: typeRadio,
      start: startButton,
      retry: startRetryButton,
      loadRetry: loadRetryButton,
    }[focusAfter.to].current
    // Focus the person has moved elsewhere during the request stays there.
    const from =
      focusAfter.to === 'title' || focusAfter.to === 'loadRetry'
        ? loadRetryButton.current
        : title.current
    if (
      focusUnmoved(from) ||
      document.activeElement === summaryHeading.current
    ) {
      target?.focus()
    }
  }, [focusAfter])

  // A session that ended with an answer shows its summary, one with none the start view.
  const summary =
    session?.ended && session.answers.length > 0 ? session : undefined

  // A choice is no longer possible: back to the start view, with no request.
  const blockChoice = () => {
    setSession(undefined)
    setSkips(0)
    setFailure(undefined)
    setChooseBlocked(true)
    setMode('TYPE')
    setFocusAfter({ to: 'type' })
  }

  // "Start", or "Practise again" for the mode and pair of the summary.
  const start = async (pressed: 'start' | 'retry') => {
    const sent = summary ?? (pair ? { mode, languages: pair } : undefined)
    if (!sent) return
    // The pressed button is disabled below, which would drop its focus to <body>.
    ;(summary ? summaryHeading : title).current?.focus()
    setPending(pressed)
    try {
      const batch = await getPracticeBatch({
        mode: sent.mode,
        languages: sent.languages,
      })
      if (!mounted.current) return
      setPending(undefined)
      setFailure(undefined)
      setSkips(0)
      showPairs(batch, sent.languages)
      if (batch.languages && batch.tasks.length > 0) {
        setSession({
          id: ++sessions.current,
          mode: sent.mode,
          languages: batch.languages,
          tasks: batch.tasks,
          position: 0,
          answers: [],
          ended: false,
        })
      } else {
        setSession(undefined)
        setFocusAfter({ to: 'title' })
      }
    } catch (error) {
      if (!mounted.current) return
      setPending(undefined)
      const code = error instanceof ApiError ? error.code : undefined
      if (code === 'NOT_ENOUGH_ENTRIES' && sent.mode === 'CHOOSE') {
        blockChoice()
      } else {
        setFailure({ code })
        setFocusAfter({ to: pressed })
      }
    }
  }

  // The one end of a session, after the last task and on "End session". `takeFocus` is false
  // when the person has moved the focus out of the question during a request.
  const endSession = (ended: Session, takeFocus = true) => {
    // The question goes: its focus must not drop to <body>.
    if (takeFocus) title.current?.focus()
    setSession({ ...ended, ended: true })
  }

  // Every task of the batch was deleted: the page starts over, as on arrival.
  const startOver = (takeFocus: boolean) => {
    if (takeFocus) title.current?.focus()
    setSession(undefined)
    setPairs(undefined)
    setMode('CHOOSE')
    setChooseBlocked(false)
    void load(false)
  }

  // To the task after the shown one; `gone` when the shown one was deleted.
  const advance = (from: Session, gone: boolean, takeFocus = true) => {
    setSkips((count) => (gone ? count + 1 : 0))
    if (from.position + 1 < from.tasks.length) {
      setSession({ ...from, position: from.position + 1 })
    } else if (from.answers.length > 0) {
      endSession(from, takeFocus)
    } else {
      startOver(takeFocus)
    }
  }

  const running = session && !session.ended ? session : undefined

  return (
    <Page>
      {wide ? (
        <BackLink to={DICTIONARY}>{t('vocabulary.practice.back')}</BackLink>
      ) : null}
      <TitleBar
        title={t('vocabulary.practice.title')}
        titleRef={title}
        reading
        back={
          wide
            ? undefined
            : {
                label: t('rail.dictionary'),
                onClick: () => void navigate(DICTIONARY),
                avoidBelow: intro,
              }
        }
      />
      <PageIntro ref={intro}>
        <FrameBanner />
        {/* Above every view and always there, so the line is announced when it comes. */}
        <StatusMessage tone="neutral">
          {skips ? (
            <span key={skips}>{t('vocabulary.practice.skipped')}</span>
          ) : null}
        </StatusMessage>
      </PageIntro>
      {running ? (
        <PracticeQuestion
          key={`${running.id}-${running.position}`}
          task={running.tasks[running.position]}
          number={running.position + 1}
          total={running.tasks.length}
          mode={running.mode}
          languages={running.languages}
          titleRef={title}
          onAnswered={(result) =>
            setSession({
              ...running,
              answers: [
                ...running.answers,
                { ...result, task: running.tasks[running.position] },
              ],
            })
          }
          onNext={() => advance(running, false)}
          onGone={(held) => advance(running, true, held)}
          onChoiceImpossible={blockChoice}
          onEnd={() => {
            setSkips(0)
            endSession(running)
          }}
        />
      ) : loadError ? (
        <ErrorWithRetry
          message={t('vocabulary.practice.loadFailed')}
          retryVariant="secondary"
          busy={loadRetrying}
          retryRef={loadRetryButton}
          onRetry={() => void load(true)}
        />
      ) : pairs === undefined ? (
        <Text>{t('ui.loading')}</Text>
      ) : summary ? (
        <PracticeSummary
          mode={summary.mode}
          languages={summary.languages}
          answers={summary.answers}
          titleRef={title}
          headingRef={summaryHeading}
          pending={pending}
          failure={failure}
          onAgain={() => void start('start')}
          onRetry={() => void start('retry')}
          againRef={startButton}
          retryRef={startRetryButton}
        />
      ) : (
        <PracticeStart
          pairs={pairs}
          pair={pair}
          mode={mode}
          chooseBlocked={chooseBlocked}
          pending={pending}
          failure={failure}
          onPair={(key) => {
            setChosenKey(key)
            setChooseBlocked(false)
            setFailure(undefined)
          }}
          onMode={(next) => {
            setMode(next)
            setFailure(undefined)
          }}
          onStart={() => void start('start')}
          onRetry={() => void start('retry')}
          typeRef={typeRadio}
          startRef={startButton}
          retryRef={startRetryButton}
        />
      )}
    </Page>
  )
}
