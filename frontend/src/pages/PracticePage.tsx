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
  // Tasks whose entry was deleted: they have no answer.
  skipped: number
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
  const mounted = useRef(false)
  const sessions = useRef(0)

  // Absent until the arrival request has succeeded.
  const [pairs, setPairs] = useState<PracticePair[]>()
  const [loadError, setLoadError] = useState(false)
  const [loadRetrying, setLoadRetrying] = useState(false)
  const [chosenKey, setChosenKey] = useState<string>()
  const [mode, setMode] = useState<PracticeMode>('CHOOSE')
  const [chooseBlocked, setChooseBlocked] = useState(false)
  const [pending, setPending] = useState<'start' | 'retry'>()
  const [failure, setFailure] = useState<StartFailure>()
  const [session, setSession] = useState<Session>()
  // The line that the task before this view was skipped.
  const [skipLine, setSkipLine] = useState(false)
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
    if (focusUnmoved(from)) target?.focus()
  }, [focusAfter])

  const start = async (pressed: 'start' | 'retry') => {
    if (!pair) return
    const sent = { mode, languages: pair }
    // The pressed button is disabled below, which would drop its focus to <body>.
    title.current?.focus()
    setPending(pressed)
    try {
      const batch = await getPracticeBatch(sent)
      if (!mounted.current) return
      setPending(undefined)
      setFailure(undefined)
      showPairs(batch, sent.languages)
      if (batch.languages && batch.tasks.length > 0) {
        setSkipLine(false)
        setSession({
          id: ++sessions.current,
          mode: sent.mode,
          languages: batch.languages,
          tasks: batch.tasks,
          position: 0,
          answers: [],
          skipped: 0,
          ended: false,
        })
      }
    } catch (error) {
      if (!mounted.current) return
      setPending(undefined)
      const code = error instanceof ApiError ? error.code : undefined
      if (code === 'NOT_ENOUGH_ENTRIES' && sent.mode === 'CHOOSE') {
        setFailure(undefined)
        setChooseBlocked(true)
        setMode('TYPE')
        setFocusAfter({ to: 'type' })
      } else {
        setFailure({ code })
        setFocusAfter({ to: pressed })
      }
    }
  }

  // The one end of a session, after the last task and on "End session". For now it leads back
  // to the start view whatever was answered.
  const endSession = (ended: Session) => {
    title.current?.focus()
    setSession({ ...ended, ended: true })
  }

  // To the task after the shown one; `gone` when the shown one was deleted.
  const advance = (from: Session, gone: boolean) => {
    const skipped = from.skipped + (gone ? 1 : 0)
    setSkipLine(gone)
    if (from.position + 1 < from.tasks.length) {
      setSession({ ...from, position: from.position + 1, skipped })
    } else {
      endSession({ ...from, skipped })
    }
  }

  // A choice is no longer possible: back to the start view, with no request.
  const blockChoice = () => {
    setSession(undefined)
    setSkipLine(false)
    setFailure(undefined)
    setChooseBlocked(true)
    setMode('TYPE')
    setFocusAfter({ to: 'type' })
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
          {skipLine ? t('vocabulary.practice.skipped') : null}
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
          onGone={() => advance(running, true)}
          onChoiceImpossible={blockChoice}
          onEnd={() => {
            setSkipLine(false)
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
