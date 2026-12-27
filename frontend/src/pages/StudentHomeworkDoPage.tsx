import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useOutletContext, useParams } from 'react-router'
import { ApiError } from '../api/client'
import { listMyCourses, type StudentCourse } from '../api/studentCourses'
import {
  getHomework,
  sendHomework,
  type StudentHomeworkDetails,
  type StudentHomeworkItem,
} from '../api/studentHomework'
import { deleteItemAnswer, submitAnswer } from '../api/studentLessons'
import { translateStudentItem } from '../api/translate'
import { createVocabularyEntry } from '../api/vocabulary'
import { useAuth } from '../auth/AuthProvider'
import { formatCalendarDate, isBeforeToday } from '../calendarDate'
import type { Lang } from '../items/registry'
import { AnswerFrame, type StoredChange } from '../ui/AnswerFrame'
import { FrameBanner } from '../ui/AppFrame'
import { BackLink } from '../ui/BackLink'
import { ErrorWithRetry } from '../ui/ErrorWithRetry'
import { focusUnmoved } from '../ui/focusUnmoved'
import { formatLongDate } from '../ui/formatLongDate'
import { HomeworkBar } from '../ui/HomeworkBar'
import { HomeworkHead } from '../ui/HomeworkHead'
import { HomeworkLayout } from '../ui/HomeworkLayout'
import { HomeworkPanel, type PanelEntry } from '../ui/HomeworkPanel'
import type { IconName } from '../ui/icons'
import { LessonItem } from '../ui/LessonItem'
import { LessonItemView } from '../ui/LessonItemView'
import { LiveStatus } from '../ui/LiveStatus'
import { PageIntro } from '../ui/Page'
import { ClosedQuestion, Question } from '../ui/Question'
import { SendHomeworkDialog } from '../ui/SendHomeworkDialog'
import { StatusBadge } from '../ui/StatusBadge'
import { StatusMessage } from '../ui/StatusMessage'
import { TeacherComment } from '../ui/TeacherComment'
import { Text } from '../ui/Text'
import { TextLink } from '../ui/TextLink'
import { TitleBar } from '../ui/TitleBar'
import { TranslateProvider } from '../ui/TranslateProvider'
import { createAnswerStore } from './answerStore'
import { STATUS } from './homeworkStatus'
import { createReadOrder } from './readOrder'
import { translationFor } from './translationFor'

const LIST = '/student/homework'

// What the page says about a homework that is no longer new.
const STATUS_LINE = {
  'on review': 'homeworkPage.onReview',
  returned: 'homeworkPage.returned',
  completed: 'homeworkPage.completed',
} as const

export function StudentHomeworkDoPage() {
  const { homeworkId = '' } = useParams()
  // Another homework is another page: nothing of the old one is kept.
  return <Homework key={homeworkId} homeworkId={homeworkId} />
}

type Loaded =
  | { status: 'loading' }
  | {
      status: 'ready'
      homework: StudentHomeworkDetails
      // Grows with each applied read: how a frame sees new page data.
      read: number
      // The number of the read that gave `homework`.
      seq: number
      // Grows after a successful send and when a read turns the page read-only: every frame
      // is remounted, so nothing typed looks sent.
      generation: number
    }
  | { status: 'notFound' }
  | { status: 'failed' }

// How an item of a returned or completed homework stands with the teacher.
type Mark = 'toRedo' | 'redone' | 'done'

// The icon and tone of each mark, the same in the panel and in the badge at the item.
const MARK = {
  toRedo: { icon: 'todo', tone: 'neutral' },
  redone: { icon: 'check', tone: 'neutral' },
  done: { icon: 'right', tone: 'success' },
} as const

// Where focus was when new page data arrived, that item, and the item whose request asked for
// the data.
type FocusPlan = {
  was: Element | null
  itemId?: string
  actor?: string
  readOnly: boolean
}

type Ready = Extract<Loaded, { status: 'ready' }>

function isNotFound(failure: unknown) {
  return failure instanceof ApiError && failure.status === 404
}

function takesAnswers(homework: StudentHomeworkDetails) {
  return homework.status === 'new' || homework.status === 'returned'
}

// The status follows first, then the locks, and a `done` item of a returned homework is
// finished.
function isEditable(
  homework: StudentHomeworkDetails,
  item: StudentHomeworkItem,
  locked: boolean,
) {
  return (
    item.available &&
    takesAnswers(homework) &&
    !item.locked &&
    !locked &&
    !(homework.status === 'returned' && item.state === 'done')
  )
}

// Whether the focus went with what was removed (or with a button that was disabled).
function focusLost(was: Element | null) {
  return (
    !was ||
    was === document.body ||
    was.tagName === 'MAIN' ||
    !was.isConnected ||
    was.matches(':disabled')
  )
}

function itemOf(element: Element | null) {
  return (
    element?.closest('[data-question]')?.getAttribute('data-question') ??
    undefined
  )
}

function focusHeading(number: number) {
  document.getElementById(`question-${number}`)?.focus()
}

function Homework({ homeworkId }: { homeworkId: string }) {
  const { t, i18n } = useTranslation()
  const wide = useOutletContext<boolean>()
  const navigate = useNavigate()
  const auth = useAuth().state
  const [loaded, setLoaded] = useState<Loaded>({ status: 'loading' })
  const [courses, setCourses] = useState<StudentCourse[]>([])
  const [retrying, setRetrying] = useState(false)
  // Where focus goes once a retry has settled: the pressed button is gone after a success.
  const [settled, setSettled] = useState<'title' | 'retry'>()
  // By item, the number of a refused save: the lock holds over every read sent before it.
  const [lockedAt, setLockedAt] = useState<ReadonlyMap<string, number>>(
    () => new Map(),
  )
  const [unsaved, setUnsaved] = useState<ReadonlySet<string>>(() => new Set())
  // Bumped by a "Reload" of one item: only its frame is remounted.
  const [reloads, setReloads] = useState<ReadonlyMap<string, number>>(
    () => new Map(),
  )
  // The open confirmation, by the button that opened it.
  const [confirming, setConfirming] = useState<HTMLElement>()
  const [announced, setAnnounced] = useState('')
  const title = useRef<HTMLHeadingElement>(null)
  const statusLine = useRef<HTMLDivElement>(null)
  // A send succeeded: the next applied read starts every frame again.
  const justSent = useRef(false)
  const latest = useRef<StudentHomeworkDetails>(undefined)
  const focusPlan = useRef<FocusPlan>(undefined)
  const reloadFocus = useRef<{ was: Element | null; itemId: string }>(undefined)
  const retryButton = useRef<HTMLButtonElement>(null)
  const intro = useRef<HTMLDivElement>(null)
  const mounted = useRef(false)
  // A read is dropped only when a newer one was applied: one that is only started may still
  // fail.
  const [order] = useState(createReadOrder)
  // The records are read from the store at render: a write only has to render. The store
  // numbers with the page's order, so their numbers compare.
  const [, setWrites] = useState(0)
  const [store] = useState(() =>
    createAnswerStore(() => setWrites((count) => count + 1), order),
  )
  // Where the closed confirmation puts focus when "Send to" is gone with its page.
  const [afterDialog] = useState(() => ({
    get current(): HTMLElement | null {
      return statusLine.current ?? retryButton.current ?? title.current
    },
  }))

  const apply = useCallback(
    (homework: StudentHomeworkDetails, seq: number, actor?: string) => {
      const turned =
        latest.current !== undefined &&
        takesAnswers(latest.current) &&
        !takesAnswers(homework)
      if (latest.current !== undefined) {
        const was = document.activeElement
        focusPlan.current = {
          was,
          itemId: itemOf(was) ?? actor,
          actor,
          readOnly: turned,
        }
      }
      latest.current = homework
      const restarts = turned || justSent.current
      justSent.current = false
      setLoaded((before) => ({
        status: 'ready',
        homework,
        seq,
        read: before.status === 'ready' ? before.read + 1 : 0,
        generation:
          before.status === 'ready'
            ? before.generation + (restarts ? 1 : 0)
            : 0,
      }))
    },
    [],
  )

  // Gives a read to the records and, if it is the newest one, to the page: in one batch.
  const applyIfNewest = useCallback(
    (homework: StudentHomeworkDetails, seq: number, actor?: string) => {
      const answers = homework.items.flatMap((one) =>
        one.answer ? [one.answer] : [],
      )
      const { taken } = store.applyRead(answers, seq)
      if (taken) apply(homework, seq, actor)
      return taken
    },
    [store, apply],
  )

  // The homework is deleted or no longer the student's: the whole page says so.
  const gone = useCallback(() => {
    if (!mounted.current) return
    order.take(order.next())
    focusPlan.current = { was: document.activeElement, readOnly: false }
    setLoaded({ status: 'notFound' })
  }, [order])

  // No read changes the state after a newer one was applied, and none after unmount. A
  // failure other than 404 changes nothing if any read was applied since its start.
  const load = useCallback(
    async (isRetry: boolean) => {
      const seq = order.next()
      if (isRetry) setRetrying(true)
      try {
        const homework = await getHomework(homeworkId)
        if (!mounted.current) return
        // A retry starts the page afresh, after a stale one too.
        if (isRetry && seq >= order.newestRead()) latest.current = undefined
        applyIfNewest(homework, seq)
        setSettled(isRetry ? 'title' : undefined)
      } catch (failure) {
        if (!mounted.current) return
        const notFound = isNotFound(failure)
        const kept = !notFound && order.appliedSince(seq)
        if (notFound) {
          if (order.take(seq)) setLoaded({ status: 'notFound' })
        } else if (!kept) {
          setLoaded({ status: 'failed' })
        }
        setSettled(isRetry ? (notFound || kept ? 'title' : 'retry') : undefined)
      }
      setRetrying(false)
    },
    [homeworkId, applyIfNewest, order],
  )

  // Reads the homework again under the page as it is, for the item `actor`. A failure
  // leaves the page and every typed value alone; the caller gets it.
  const readAgain = useCallback(
    async (actor: string) => {
      const seq = order.next()
      const homework = await getHomework(homeworkId)
      if (mounted.current) applyIfNewest(homework, seq, actor)
      return homework
    },
    [homeworkId, applyIfNewest, order],
  )

  useEffect(() => {
    mounted.current = true
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial fetch
    void load(false)
    return () => {
      mounted.current = false
    }
  }, [load])

  // The courses give the content language; they never hold the page and their failure
  // shows nothing.
  useEffect(() => {
    const controller = new AbortController()
    listMyCourses(controller.signal)
      .then(setCourses)
      .catch(() => undefined)
    return () => controller.abort()
  }, [])

  // After a re-read: focus that went with a removed control goes to what replaced it.
  useLayoutEffect(() => {
    const plan = focusPlan.current
    if (!plan) return
    focusPlan.current = undefined
    if (!focusLost(plan.was)) return
    if (loaded.status === 'notFound') title.current?.focus()
    if (loaded.status !== 'ready') return
    if (plan.readOnly) {
      statusLine.current?.focus()
      return
    }
    if (plan.itemId === undefined) return
    const at = loaded.homework.items.findIndex((one) => one.id === plan.itemId)
    if (at === -1) title.current?.focus()
    else if (!loaded.homework.items[at].available) focusHeading(at + 1)
    // The read took the focused control from an item whose own request did not ask for it
    // (a reset): its heading takes focus.
    else if (
      plan.itemId !== plan.actor &&
      plan.was &&
      !plan.was.isConnected &&
      document.activeElement === document.body
    ) {
      focusHeading(at + 1)
    }
  }, [loaded])

  // After a "Reload" of one item: its button is gone with the old frame.
  useLayoutEffect(() => {
    const plan = reloadFocus.current
    if (!plan) return
    reloadFocus.current = undefined
    if (!focusLost(plan.was)) return
    const at =
      latest.current?.items.findIndex((one) => one.id === plan.itemId) ?? -1
    if (at !== -1) focusHeading(at + 1)
  }, [reloads])

  useLayoutEffect(() => {
    if (!settled || !focusUnmoved(retryButton.current)) return
    if (settled === 'title') title.current?.focus()
    else retryButton.current?.focus()
  }, [settled])

  const homework = loaded.status === 'ready' ? loaded.homework : undefined
  const course = courses.find((one) => one.id === homework?.courseId)
  const lang: Lang =
    course?.targetLanguage ??
    course?.instructionLanguage ??
    i18n.resolvedLanguage ??
    i18n.language
  const heading = homework
    ? (homework.title ??
      t('homeworkDialog.untitled', {
        date: formatLongDate(homework.createdAt, i18n.language),
      }))
    : t('rail.homework')

  function badge(item: StudentHomeworkItem) {
    // A completed homework says it once, in its status line.
    const mark =
      ready?.homework.status === 'returned' ? markOf(item) : undefined
    return mark ? (
      <StatusBadge tone={MARK[mark].tone} icon={MARK[mark].icon}>
        {t(`homeworkPage.state.${mark}`)}
      </StatusBadge>
    ) : undefined
  }

  function head(entry: StudentHomeworkDetails) {
    const status = STATUS[entry.status]
    const overdue =
      status.toDo && entry.dueDate !== null && isBeforeToday(entry.dueDate)
    // The teacher's overall comment belongs to a return or a completion only.
    const commented =
      entry.status === 'returned' || entry.status === 'completed'
    return (
      <HomeworkHead
        course={entry.courseTitle}
        due={
          entry.dueDate === null
            ? undefined
            : t(overdue ? 'studentHomework.overdue' : 'studentHomework.due', {
                date: formatCalendarDate(entry.dueDate, i18n.language),
              })
        }
        overdue={overdue}
        status={
          <StatusBadge tone={status.tone} icon={status.icon}>
            {t(status.label)}
          </StatusBadge>
        }
        line={
          entry.status === 'new' ? null : (
            <div ref={statusLine} tabIndex={-1}>
              <StatusMessage tone="neutral">
                {t(STATUS_LINE[entry.status])}
              </StatusMessage>
            </div>
          )
        }
        comment={
          commented ? (
            <TeacherComment
              comment={entry.reviewComment}
              commentedAt={entry.reviewCommentAt}
            />
          ) : null
        }
        instruction={entry.instruction}
      />
    )
  }

  const ready = loaded.status === 'ready' ? loaded : undefined

  // A refused save holds over a read that started before it.
  const isLocked = (item: StudentHomeworkItem) => {
    const at = lockedAt.get(item.id)
    return ready !== undefined && at !== undefined && at >= ready.seq
  }
  const isSaved = (item: StudentHomeworkItem) => {
    const record = store.get(item.id)
    return Boolean(record?.answer || record?.sent)
  }
  const editable = (item: StudentHomeworkItem) =>
    ready !== undefined && isEditable(ready.homework, item, isLocked(item))
  const notSaved = (item: StudentHomeworkItem) =>
    editable(item) && unsaved.has(item.id)

  // "Done" or not after a return, and whether the answer is newer than the send it returned.
  function markOf(item: StudentHomeworkItem): Mark | undefined {
    const entry = ready?.homework
    if (!entry || !item.available) return undefined
    if (entry.status === 'completed') {
      return item.state === 'done' ? 'done' : undefined
    }
    if (entry.status !== 'returned') return undefined
    if (item.state === 'done') return 'done'
    const sentAt = Date.parse(entry.sentAt ?? '')
    const record = store.get(item.id)
    const redone = [
      record?.answer?.submittedAt,
      record?.sent?.submittedAt,
    ].some((at) => typeof at === 'string' && Date.parse(at) > sentAt)
    return redone ? 'redone' : 'toRedo'
  }

  // The confirmed send. It resolves when the page has taken over and the dialog is closed,
  // and rejects when the dialog must say that the send failed.
  async function send() {
    setAnnounced('')
    let failure: { cause: unknown } | undefined
    try {
      await sendHomework(homeworkId)
    } catch (cause) {
      failure = { cause }
    }
    if (!mounted.current) return
    const status =
      failure?.cause instanceof ApiError ? failure.cause.status : undefined
    // Neither refused nor done for certain: the answer of a send that worked may be lost.
    const unsure = failure !== undefined && status !== 409 && status !== 404
    const announce = () => {
      if (status === 404) return
      setAnnounced(
        t(status === 409 ? 'homeworkPage.alreadySent' : 'homeworkPage.sent'),
      )
    }
    // Set before the read, so a newer read that overtakes it starts the frames again too.
    if (!failure) justSent.current = true

    const seq = order.next()
    let read: StudentHomeworkDetails
    try {
      read = await getHomework(homeworkId)
    } catch (readFailure) {
      if (unsure) throw failure!.cause
      if (!mounted.current) return
      setConfirming(undefined)
      announce()
      if (!order.take(seq)) return
      if (isNotFound(readFailure)) {
        gone()
        focusPlan.current = { was: null, readOnly: false }
        return
      }
      // The page is known to be stale: the load error replaces it, and no older read may
      // bring it back.
      setLoaded({ status: 'failed' })
      setSettled('retry')
      return
    }
    if (!mounted.current) return
    if (unsure && read.status !== 'on review') {
      applyIfNewest(read, seq)
      throw failure!.cause
    }
    if (unsure) justSent.current = true
    setConfirming(undefined)
    announce()
    if (!applyIfNewest(read, seq)) return
    if (status !== 404) focusPlan.current = { was: null, readOnly: true }
  }

  function storedChanged(itemId: string, change: StoredChange) {
    // The record says whether the item is answered.
    if (change !== 'locked') return
    const at = order.next()
    setLockedAt((before) => new Map(before).set(itemId, at))
    // The lock may be the sent homework: the page reads it again.
    void readAgain(itemId).catch((failure: unknown) => {
      if (isNotFound(failure)) gone()
    })
  }

  function unsavedChanged(itemId: string, is: boolean) {
    setUnsaved((before) => {
      const next = new Set(before)
      if (is) next.add(itemId)
      else next.delete(itemId)
      return next
    })
  }

  // The item's record after a read, for the frame that saved or retries. A frame takes no
  // read itself, so one that the page refused changes nothing. A 404 is thrown: the frame's
  // retry then says the homework is not available.
  async function reread(itemId: string) {
    await readAgain(itemId)
    return store.get(itemId)
  }

  // After a 404 on a save or a restart: is the homework, and this item, still there?
  async function probe(itemId: string): Promise<'gone' | 'there' | 'failed'> {
    try {
      const read = await readAgain(itemId)
      return read.items.some((one) => one.id === itemId && one.available)
        ? 'there'
        : 'gone'
    } catch (failure) {
      if (!isNotFound(failure)) return 'failed'
      gone()
      return 'gone'
    }
  }

  // "Reload": the homework is read again and this one item starts again from it. `false`
  // when the read failed and the page stayed as it was.
  async function reload(itemId: string) {
    let read: StudentHomeworkDetails
    try {
      read = await readAgain(itemId)
    } catch (failure) {
      if (!isNotFound(failure)) return false
      gone()
      return
    }
    // A page that turned read-only remounts every frame and takes the focus itself.
    if (!mounted.current || !takesAnswers(read)) return
    reloadFocus.current = { was: document.activeElement, itemId }
    setReloads((before) =>
      new Map(before).set(itemId, (before.get(itemId) ?? 0) + 1),
    )
  }

  function body(item: StudentHomeworkItem, ready: Ready) {
    const entry = ready.homework
    if (!item.available) {
      return (
        <LessonItem title={item.title}>
          <ClosedQuestion
            lesson={t('homeworkPage.lesson', { title: item.lessonTitle })}
            state={t('homeworkPage.state.closed')}
          />
        </LessonItem>
      )
    }
    // The page status, or the item's own state, already says why it cannot change.
    const said =
      !takesAnswers(entry) ||
      (entry.status === 'returned' && item.state === 'done')
    return (
      <LessonItemView
        key={`${ready.generation}/${reloads.get(item.id) ?? 0}`}
        itemId={item.id}
        type={item.type}
        title={item.title}
        lang={lang}
        source={{ content: item.content }}
        frame={(type) => (
          <AnswerFrame
            entry={type}
            itemId={item.id}
            content={item.content}
            lang={lang}
            title={item.title}
            record={store.get(item.id)}
            store={store}
            read={ready.read}
            readOnly={!editable(item)}
            hideLockLine={said}
            takesNoAnswers={!takesAnswers(entry)}
            held={false}
            submitLabel={t('homeworkPage.save')}
            submitBusyLabel={t('homeworkPage.saving')}
            submitVariant="secondary"
            messages={{
              sendFailed: t('homeworkPage.saveFailed'),
              tooLarge: t('homeworkPage.tooLarge'),
              answerInvalid: t('homeworkPage.answerInvalid'),
              resultLoadFailed: t('homeworkPage.resultLoadFailed'),
            }}
            send={(itemId, sent) =>
              submitAnswer(entry.courseId, item.lessonId, itemId, sent)
            }
            remove={(itemId) =>
              deleteItemAnswer(entry.courseId, item.lessonId, itemId)
            }
            reread={() => reread(item.id)}
            recheck={async () =>
              (await probe(item.id)) === 'gone' ? 'gone' : 'there'
            }
            probe={() => probe(item.id)}
            onNotFound={gone}
            onReload={() => reload(item.id)}
            onStoredChange={storedChanged}
            onUnsavedChange={unsavedChanged}
            focusAfterUnseenRemoval={() =>
              focusHeading(entry.items.indexOf(item) + 1)
            }
          />
        )}
      />
    )
  }

  function panelState(item: StudentHomeworkItem): [IconName, string] {
    if (!item.available) return ['lock', t('homeworkPage.state.closed')]
    if (notSaved(item)) return ['info', t('homeworkPage.state.notSaved')]
    const mark = markOf(item)
    if (mark) return [MARK[mark].icon, t(`homeworkPage.state.${mark}`)]
    return isSaved(item)
      ? ['check', t('homeworkPage.state.answered')]
      : ['todo', t('homeworkPage.state.notAnswered')]
  }

  function panelEntry(item: StudentHomeworkItem, index: number): PanelEntry {
    const [icon, state] = panelState(item)
    return {
      number: index + 1,
      label: t('homeworkPage.question', { number: index + 1 }),
      icon,
      state,
    }
  }

  const items = ready?.homework.items ?? []

  // The course and the lesson of an item of the homework, for the translate control.
  function sourceOf(itemId: string) {
    const item = items.find((one) => one.id === itemId)
    return ready && item
      ? { courseId: ready.homework.courseId, lessonId: item.lessonId }
      : undefined
  }
  // The item left the homework between the selection and the press.
  const gonePress = () =>
    Promise.reject(
      new ApiError({ message: '', status: 404, code: 'NOT_FOUND' }),
    )
  const translation = translationFor(
    course?.targetLanguage,
    auth.status === 'user' ? auth.user.nativeLanguage : undefined,
    {
      translate: (itemId, selection, context, signal) => {
        const source = sourceOf(itemId)
        return source
          ? translateStudentItem(
              source.courseId,
              source.lessonId,
              itemId,
              { selection, context },
              signal,
            )
          : gonePress()
      },
      addToDictionary: (entry) => {
        const source = sourceOf(entry.itemId)
        return source
          ? createVocabularyEntry({ ...source, ...entry })
          : gonePress()
      },
    },
  )
  const open = items.filter((item) => item.available)
  const changed = items.filter(notSaved).length

  return (
    <HomeworkLayout
      head={
        <>
          {wide ? (
            <BackLink to={LIST}>{t('homeworkPage.back')}</BackLink>
          ) : null}
          <TitleBar
            title={heading}
            reading
            titleRef={title}
            back={
              wide
                ? undefined
                : {
                    label: t('rail.homework'),
                    onClick: () => void navigate(LIST),
                    avoidBelow: intro,
                  }
            }
          />
        </>
      }
      panel={
        ready && items.length > 0 ? (
          <HomeworkPanel
            title={t('homeworkPage.answers')}
            entries={items.map(panelEntry)}
            whenSend={
              takesAnswers(ready.homework)
                ? {
                    title: t('homeworkPage.whenSend.title'),
                    body: t('homeworkPage.whenSend.body', {
                      name: ready.homework.teacherName,
                    }),
                  }
                : undefined
            }
          />
        ) : undefined
      }
    >
      <LiveStatus message={announced} />
      <PageIntro ref={intro}>
        <FrameBanner />
        {loaded.status === 'loading' ? (
          <Text>{t('ui.loading')}</Text>
        ) : loaded.status === 'failed' ? (
          <ErrorWithRetry
            message={t('homeworkPage.loadFailed')}
            retryVariant="secondary"
            busy={retrying}
            retryRef={retryButton}
            onRetry={() => {
              setSettled(undefined)
              void load(true)
            }}
          />
        ) : loaded.status === 'notFound' ? (
          <>
            <StatusMessage tone="danger">
              {t('homeworkPage.notFound')}
            </StatusMessage>
            <Text>
              <TextLink to={LIST}>{t('homeworkPage.toList')}</TextLink>
            </Text>
          </>
        ) : (
          head(loaded.homework)
        )}
      </PageIntro>
      <TranslateProvider translation={translation}>
        {!ready ? null : items.length === 0 ? (
          <Text>{t('homeworkPage.empty')}</Text>
        ) : (
          items.map((item, index) => (
            <Question
              key={item.id}
              itemId={item.id}
              number={index + 1}
              label={t('homeworkPage.question', { number: index + 1 })}
              badge={badge(item)}
            >
              {body(item, ready)}
            </Question>
          ))
        )}
      </TranslateProvider>
      {ready && items.length > 0 && takesAnswers(ready.homework) ? (
        <HomeworkBar
          progress={
            open.length === 0
              ? undefined
              : t('homeworkPage.progress', {
                  done: open.filter(isSaved).length,
                  total: open.length,
                })
          }
          unsaved={
            changed === 0
              ? undefined
              : t('homeworkPage.unsavedCount', { count: changed })
          }
          send={t('homeworkPage.send', { name: ready.homework.teacherName })}
          onSend={(button) => {
            setAnnounced('')
            setConfirming(button)
          }}
        />
      ) : null}
      {confirming ? (
        <SendHomeworkDialog
          unanswered={open.filter((item) => !isSaved(item)).length}
          unsaved={changed}
          opener={confirming}
          fallbackFocus={afterDialog}
          send={send}
          onCancel={() => setConfirming(undefined)}
        />
      ) : null}
    </HomeworkLayout>
  )
}
