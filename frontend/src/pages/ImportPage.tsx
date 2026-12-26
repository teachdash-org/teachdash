import {
  Fragment,
  useCallback,
  useEffect,
  useEffectEvent,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
} from 'react'
import { useTranslation } from 'react-i18next'
import {
  useNavigate,
  useOutletContext,
  useParams,
  useSearchParams,
} from 'react-router'
import { ApiError } from '../api/client'
import { getImport, pageImageUrl, type ImportDetail } from '../api/imports'
import { MAX_DRAFT_PAGES } from '../api/pageDrafts'
import { CATALOGUE } from '../items/catalogue'
import { entryFor } from '../items/registry'
import { BackLink } from '../ui/BackLink'
import { Button } from '../ui/Button'
import { Choice } from '../ui/Choice'
import { ErrorWithRetry } from '../ui/ErrorWithRetry'
import { FieldError } from '../ui/FieldError'
import { focusUnmoved } from '../ui/focusUnmoved'
import { formatLongDate } from '../ui/formatLongDate'
import { PAGE_PATTERN } from '../ui/listQuery'
import { LiveStatus } from '../ui/LiveStatus'
import { Page, PageContent } from '../ui/Page'
import {
  DraftPageBadge,
  PageDraftPanel,
  type DraftPanelRow,
  type PanelPart,
} from '../ui/PageDraftPanel'
import { PageHeader } from '../ui/PageHeader'
import { PageImage } from '../ui/PageImage'
import { Pager } from '../ui/Pager'
import { PageThumbnails } from '../ui/PageThumbnails'
import { PageViewer } from '../ui/PageViewer'
import { toFractions, tooSmall, type Rect } from '../ui/regionGeometry'
import { RegionHelp, RegionSelect } from '../ui/RegionSelect'
import { StatusBadge } from '../ui/StatusBadge'
import { StatusMessage } from '../ui/StatusMessage'
import { Text } from '../ui/Text'
import { TextLink } from '../ui/TextLink'
import { explainFailure, offersImage } from './extractionFailure'
import {
  ImportPagesDialog,
  type StartChoice,
  type StartRefusal,
} from './ImportPagesDialog'
import { ImportRegionDraft } from './ImportRegionDraft'
import { ImportRegionFailure } from './ImportRegionFailure'
import { ImportRegionImageForm } from './ImportRegionImageForm'
import { ImportRegionSetup } from './ImportRegionSetup'
import { keptSearch, lessonPath } from './importShared'
import {
  failureKey,
  finishedPages,
  isDraftActive,
  isFollowed,
  rowFailure,
  rowState,
  stopCode,
} from './pageDraftMessages'
import { alreadySaved, closedFailure, messageValues } from './regionMessages'
import { useExtraction } from './useExtraction'
import { usePageDrafts } from './usePageDrafts'
import { usePolling } from './usePolling'
import { useRegionDraft } from './useRegionDraft'
import { useRegionImage } from './useRegionImage'
import { useRegionImageForm } from './useRegionImageForm'
import { useRegionLeave } from './useRegionLeave'
import { useRegionLists } from './useRegionLists'

// The failures with a text of their own; any other code, or none, reads as unknown.
const FAILURES = [
  'PDF_ENCRYPTED',
  'PDF_UNREADABLE',
  'PDF_TOO_MANY_PAGES',
  'IMPORT_QUOTA_EXCEEDED',
] as const

type ReadResult = 'read' | 'gone' | 'failed' | 'left'
type PagerButton = 'previous' | 'next'

// What "Get draft" was pressed without; each goes when its value is given.
const NOTHING_MISSING = { region: false, type: false, course: false }

// Below 64rem the help stands between the page and the selects. The parts are keyed, so
// crossing the width keeps them mounted.
function byWidth(wide: boolean, parts: ReactNode[]) {
  return wide ? parts : [...parts].reverse()
}

// Another id starts fresh.
export function ImportPage() {
  const { importId = '' } = useParams()
  return <Viewer key={importId} id={importId} />
}

function Viewer({ id }: { id: string }) {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const wide = useOutletContext<boolean>()
  const [searchParams, setSearchParams] = useSearchParams()
  const [detail, setDetail] = useState<ImportDetail>()
  const [gone, setGone] = useState(false)
  const [failed, setFailed] = useState(false)
  const [retrying, setRetrying] = useState(false)
  // Counts the retries of the page image: each one mounts it again.
  const [attempt, setAttempt] = useState(0)
  // Where focus goes when the control that had it is gone.
  const [focusAfter, setFocusAfter] = useState<{
    to: 'heading' | 'area' | 'surface' | 'pages'
  }>()
  // What the request gives focus to once it is there.
  const [focusOn, setFocusOn] = useState<{
    to:
      | 'get'
      | 'cancel'
      | 'alert'
      | 'asImage'
      | 'course'
      | 'surface'
      | 'choose'
      | 'pages'
      | 'panel'
  }>()
  const [announcement, setAnnouncement] = useState('')
  // The mode that selects a region, and the region on the shown page, in its stored pixels.
  const [selecting, setSelecting] = useState(false)
  const [region, setRegion] = useState<Rect | null>(null)
  // The teacher's own choices, kept for the next time the mode is started.
  const [pickedType, setPickedType] = useState('')
  const [pickedCourse, setPickedCourse] = useState('')
  // A course was found gone: none is chosen until the teacher does.
  const [courseLost, setCourseLost] = useState(false)
  const [missing, setMissing] = useState(NOTHING_MISSING)
  // The mode that chooses pages for a lesson, and the pages ticked in it.
  const [choosing, setChoosing] = useState(false)
  const [ticked, setTicked] = useState<ReadonlySet<number>>(new Set())
  // "Choose a lesson" was pressed with nothing ticked.
  const [noneTicked, setNoneTicked] = useState(false)
  // The open dialog of the chosen pages, with the button its "Cancel" goes back to.
  const [draftDialog, setDraftDialog] = useState<{
    opener: HTMLButtonElement | null
  }>()
  // Whether the rows of the panel are unfolded, below 64rem.
  const [rowsOpen, setRowsOpen] = useState(false)
  const pageDrafts = usePageDrafts(
    id,
    !gone && detail?.status === 'ready',
    detail?.pages.length ?? 0,
    {
      // The region mode and an open draft hide the panel, so nothing is said of it.
      onProgress: (done, total) => {
        if (selecting || draft) return
        setAnnouncement(t('imports.pages.processed', { done, total }))
      },
      // The panel's own banner says the end.
      onEnded: () => {
        if (selecting || draft) return
        setAnnouncement('')
        if (document.activeElement === stopButton.current) {
          setFocusOn({ to: 'panel' })
        }
      },
      // The button goes with the answer; focus the teacher moved stays.
      onStopped: () => {
        if (stopButton.current && focusUnmoved(stopButton.current)) {
          setFocusOn({ to: 'panel' })
        }
      },
      onMissing: draftMissing,
      onClosed: () => {
        const panel = panelHeading.current?.parentElement
        if (panel?.contains(document.activeElement)) {
          setFocusAfter({ to: 'pages' })
        }
      },
    },
  )
  const reads = useRegionLists(selecting)
  const image = useRegionImage(id)
  const regionDraft = useRegionDraft({
    image,
    address: {
      lessonId: searchParams.get('lessonId'),
      partId: searchParams.get('partId'),
    },
    onCourseGone: (courseId) => {
      reads.dropCourse(courseId)
      forgetCourse()
    },
    onImageLine: (line) => {
      const message = line && alreadySaved(line)
      setAnnouncement(message ? t(message.key, message.values) : '')
    },
    onSaved: () => {
      setRegion(null)
      setFocusAfter({ to: 'surface' })
    },
  })
  const { draft, saving } = regionDraft
  const imageForm = useRegionImageForm({
    image,
    place: regionDraft.place,
    onSaved: () => {
      setRegion(null)
      setFocusAfter({ to: 'surface' })
    },
  })
  const imageSaving = (image.running || imageForm.reading) && !draft
  const { guard, dialog, askDiscard } = useRegionLeave({
    open: draft !== undefined,
    saving,
    imageCaption: imageForm.open && imageForm.caption.trim() !== '',
    imageSaving,
    imageSaved: Object.keys(image.saved).length > 0,
    draftImageSaved: regionDraft.imageLine !== undefined,
    savingBoth: regionDraft.savingImage,
    onDiscard: () => {
      regionDraft.discard()
      setAnnouncement('')
      setFocusOn({ to: 'get' })
    },
  })
  const pageTooSmallId = useId()
  const helpId = useId()
  const blockedId = useId()
  const noneId = useId()
  const regionErrorId = useId()
  const surface = useRef<HTMLDivElement>(null)
  const typeSelect = useRef<HTMLSelectElement>(null)
  const courseSelect = useRef<HTMLSelectElement>(null)
  const getButton = useRef<HTMLButtonElement>(null)
  const asImageButton = useRef<HTMLButtonElement>(null)
  const cancelButton = useRef<HTMLButtonElement>(null)
  const alert = useRef<HTMLDivElement>(null)

  const content = useRef<HTMLDivElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const area = useRef<HTMLDivElement>(null)
  const previousButton = useRef<HTMLButtonElement>(null)
  const nextButton = useRef<HTMLButtonElement>(null)
  const modeButton = useRef<HTMLButtonElement>(null)
  const pagesButton = useRef<HTMLButtonElement>(null)
  const chooseButton = useRef<HTMLButtonElement>(null)
  const panelHeading = useRef<HTMLHeadingElement>(null)
  const stopButton = useRef<HTMLButtonElement>(null)
  const carriedPart = useRef<PanelPart>(undefined)
  // The pager button that may have to hand its focus on after a page change.
  const handOff = useRef<PagerButton>(undefined)
  const left = useRef(new AbortController())

  const read = useCallback(async (): Promise<ReadResult> => {
    const { signal } = left.current
    try {
      const answer = await getImport(id, signal)
      if (signal.aborted) return 'left'
      setDetail(answer)
      setFailed(false)
      return 'read'
    } catch (error) {
      if (signal.aborted) return 'left'
      if (error instanceof ApiError && error.status === 404) {
        setGone(true)
        // "Back to imports" above the title goes too. With focus on <body>, as on a first
        // load, nothing loses it.
        if (document.activeElement !== document.body) {
          setFocusAfter({ to: 'heading' })
        }
        return 'gone'
      }
      // What is shown stays; only a first read shows the failure.
      setFailed(true)
      return 'failed'
    }
  }, [id])

  useEffect(() => {
    const controller = new AbortController()
    left.current = controller
    void read()
    return () => controller.abort()
  }, [read])

  const processing = !gone && detail?.status === 'processing'
  usePolling(processing, read)

  const [status, setStatus] = useState(detail?.status)
  if (detail && detail.status !== status) {
    setStatus(detail.status)
    if (status === 'processing' && detail.status === 'ready') {
      setAnnouncement(t('imports.viewer.ready'))
    }
  }

  // The buttons ignore a press while busy, so one retry runs at a time.
  async function retry(focus: 'heading' | 'area') {
    setRetrying(true)
    const result = await read()
    if (result === 'left') return
    setRetrying(false)
    if (result === 'read') {
      setAttempt((count) => count + 1)
      setFocusAfter({ to: focus })
    } else if (result === 'gone') {
      // Focus may have gone to <body> while the read ran.
      setFocusAfter({ to: 'heading' })
    }
  }

  useEffect(() => {
    if (!focusAfter) return
    // Asked for a pressed or focused control, so <body> means it is gone with its focus;
    // focus moved elsewhere stays.
    if (document.activeElement === document.body) {
      const target = {
        heading: heading.current,
        area: area.current,
        surface: surface.current ?? area.current,
        pages: pagesButton.current?.disabled
          ? area.current
          : pagesButton.current,
      }[focusAfter.to]
      target?.focus()
    }
  }, [focusAfter])

  const { courseSelect: imageCourseSelect } = imageForm
  useEffect(() => {
    if (!focusOn) return
    const target = {
      get: getButton,
      cancel: cancelButton,
      alert,
      asImage: asImageButton,
      course: imageCourseSelect,
      // There is no selection until the page image has loaded.
      surface: surface.current ? surface : area,
      choose: chooseButton,
      pages: pagesButton,
      panel: panelHeading,
    }[focusOn.to]
    target.current?.focus()
  }, [focusOn, imageCourseSelect])

  const pages = !gone && detail?.status === 'ready' ? detail.pages : []
  const count = pages.length
  const raw = searchParams.get('n')
  const valid = raw === null || (PAGE_PATTERN.test(raw) && Number(raw) <= count)
  const current = raw !== null && valid ? Number(raw) : 1
  const wrong = count > 0 && !valid
  const extraction = useExtraction(current)
  const { requesting } = extraction
  // A file that is gone or not ready ends the mode: the viewer says why.
  const unavailable =
    gone || (detail !== undefined && detail.status !== 'ready')

  // A region belongs to its page, also when the address alone changes it.
  const [regionPage, setRegionPage] = useState(current)
  if (regionPage !== current) {
    setRegionPage(current)
    setRegion(null)
    setMissing(NOTHING_MISSING)
    // A file gone or not ready has no pages: the fall back to 1 is not a change of page,
    // and what a save said stays.
    if (!unavailable) {
      clearSaved()
      imageForm.clearMessages()
    }
  }

  const writePage = useCallback(
    (page: number) => {
      setSearchParams(
        (previous) => {
          const params = new URLSearchParams(previous)
          if (page === 1) params.delete('n')
          else params.set('n', String(page))
          return params
        },
        { replace: true },
      )
    },
    [setSearchParams],
  )

  const wantsSelect = searchParams.get('select') === '1'

  // With `select=1` the same address write removes the wrong page.
  useEffect(() => {
    if (wrong && !wantsSelect) writePage(1)
  }, [wrong, wantsSelect, writePage])

  function select(page: number, pressed?: PagerButton) {
    if (requesting || imageSaving) return
    if (page < 1 || page > count || page === current) return
    const active = document.activeElement
    handOff.current =
      pressed ??
      (active === previousButton.current
        ? 'previous'
        : active === nextButton.current
          ? 'next'
          : undefined)
    writePage(page)
    setAnnouncement(t('imports.viewer.pageOf', { page, pages: count }))
  }

  // A pager button that the change disabled hands its focus to the other one.
  useLayoutEffect(() => {
    const from = handOff.current
    handOff.current = undefined
    if (!from || current !== (from === 'next' ? count : 1)) return
    const [pressed, other] =
      from === 'next'
        ? [nextButton.current, previousButton.current]
        : [previousButton.current, nextButton.current]
    const active = document.activeElement
    if (active === pressed || active === document.body) other?.focus()
  }, [current, count])

  // What the last save said.
  function clearSaved() {
    regionDraft.clearSaved()
    imageForm.clearSaved()
  }

  function forgetCourse() {
    setPickedCourse('')
    setCourseLost(true)
  }

  // `keepSaved` for a save that ends as the import turns gone or not ready: still to be said.
  function stopSelecting({ keepSaved = false } = {}) {
    setSelecting(false)
    setRegion(null)
    setMissing(NOTHING_MISSING)
    extraction.reset()
    imageForm.close({ unavailable: keepSaved })
    if (!keepSaved) clearSaved()
  }

  // The form that says why an image save failed closes with the mode.
  const closedAlert =
    unavailable && imageForm.alert ? closedFailure(imageForm.alert) : undefined
  if (selecting && !draft && unavailable) {
    stopSelecting({ keepSaved: true })
    setFocusAfter({ to: 'heading' })
  }

  if ((choosing || draftDialog) && unavailable) {
    endChoosing()
    setFocusAfter({ to: 'heading' })
  }

  // The import as it is now, shown by the viewer.
  async function readImportAgain(signal: AbortSignal) {
    try {
      const answer = await getImport(id, signal)
      if (!signal.aborted) setDetail(answer)
      return answer.status
    } catch (error) {
      if (!(error instanceof ApiError && error.status === 404)) throw error
      if (!signal.aborted) setGone(true)
      return 'gone' as const
    }
  }

  // Whether the import of a draft that was not found is still there.
  async function draftMissing() {
    const { signal } = left.current
    const focused = document.activeElement !== document.body
    let status
    try {
      status = await readImportAgain(signal)
    } catch {
      return false
    }
    if (signal.aborted) return false
    if (status === 'ready') return true
    if (focused) setFocusAfter({ to: 'heading' })
    return false
  }

  function onKeyDown(event: KeyboardEvent) {
    if (
      selecting ||
      count < 2 ||
      (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey
    ) {
      return
    }
    event.preventDefault()
    select(current + (event.key === 'ArrowLeft' ? -1 : 1))
  }

  const selectable = pages
    .map((page) => page.n)
    .filter((n) => !pageDrafts.draftedPages.has(n))
  const chosenPages = selectable.filter((n) => ticked.has(n))
  const atLimit = chosenPages.length >= MAX_DRAFT_PAGES
  // Nothing more can be ticked: "Select all" reads "Clear".
  const allTicked =
    chosenPages.length > 0 &&
    chosenPages.length >= Math.min(selectable.length, MAX_DRAFT_PAGES)
  // Only the reasons with a text of their own.
  const blockedReason =
    pageDrafts.blocked === 'unknown' ? undefined : pageDrafts.blocked

  function changeTicked(next: ReadonlySet<number>) {
    setTicked(next)
    setNoneTicked(false)
    setAnnouncement('')
  }

  function tick(page: number, checked: boolean) {
    const next = new Set(chosenPages)
    if (checked) next.add(page)
    else next.delete(page)
    changeTicked(next)
  }

  function startChoosing() {
    clearSaved()
    // One page has no strip to choose from: the dialog takes it.
    if (count < 2) {
      setAnnouncement('')
      setDraftDialog({ opener: pagesButton.current })
      return
    }
    changeTicked(new Set())
    setChoosing(true)
    setFocusOn({ to: 'choose' })
  }

  // Closes the dialog and the select mode.
  function endChoosing() {
    setDraftDialog(undefined)
    setChoosing(false)
    changeTicked(new Set())
  }

  function stopChoosing() {
    endChoosing()
    setFocusOn({ to: 'pages' })
  }

  function chooseLesson() {
    if (chosenPages.length > 0) {
      // The dialog keeps these pages; a tick of a page drafted meanwhile is dropped.
      changeTicked(new Set(chosenPages))
      setDraftDialog({ opener: chooseButton.current })
      return
    }
    setNoneTicked(true)
    setAnnouncement(t('imports.pages.none'))
  }

  // The pages the dialog sends. A later list of drafted pages does not shorten them: only a
  // start refused for drafted pages does.
  const dialogPages = pages
    .map((page) => page.n)
    .filter((n) => count === 1 || ticked.has(n))

  function cancelDialog() {
    if (pageDrafts.showFound()) {
      endChoosing()
      setFocusOn({ to: 'panel' })
    } else {
      setDraftDialog(undefined)
    }
  }

  async function startDraft({
    courseId,
    lessonId,
    title,
    lang,
  }: StartChoice): Promise<StartRefusal | undefined> {
    const chosen = dialogPages
    const outcome = await pageDrafts.start(
      { courseId, lessonId, pages: chosen },
      { title, lang },
    )
    switch (outcome.kind) {
      case 'left':
        return
      case 'started':
        endChoosing()
        setAnnouncement(t('imports.pages.running'))
        setFocusOn({ to: 'panel' })
        return
      case 'draftRunning':
        return 'DRAFT_RUNNING'
      case 'notReady':
        return 'notReady'
      case 'notFound':
        try {
          const status = await readImportAgain(left.current.signal)
          // A file that is gone or not ready closes the dialog by itself.
          return status === 'ready' ? 'targetGone' : undefined
        } catch {
          return 'start'
        }
      case 'pagesTaken': {
        const { draftedPages } = outcome
        if (!draftedPages) return 'start'
        const remaining = chosen.filter((n) => !draftedPages.includes(n))
        if (remaining.length > 0) {
          setTicked(new Set(remaining))
          return 'PAGE_ALREADY_DRAFTED'
        }
        endChoosing()
        setAnnouncement(t('imports.pages.errors.PAGE_ALREADY_DRAFTED'))
        if (pageDrafts.showFound()) setFocusOn({ to: 'panel' })
        else setFocusAfter({ to: 'pages' })
        return
      }
      default:
        return 'start'
    }
  }

  async function retryDrafts() {
    if (await pageDrafts.retry()) setFocusAfter({ to: 'pages' })
  }

  const shownDraft = pageDrafts.shown?.draft
  // Changes when the slots of the thumbnails get another size, but not with each read.
  const slotsChange = [
    choosing,
    pageDrafts.draftedPages.size > 0,
    shownDraft !== undefined,
  ].join()

  function pageMark(n: number) {
    // The pages of a draft that is still read show its state, but for those a stop left out.
    const page =
      !choosing && shownDraft && isFollowed(shownDraft)
        ? shownDraft.pages.find((entry) => entry.n === n)
        : undefined
    const state = page && rowState(shownDraft!, page)
    if (state && state !== 'notAdded') return <DraftPageBadge state={state} />
    if (pageDrafts.draftedPages.has(n)) {
      return (
        <StatusBadge tone="success" icon="check">
          {t('imports.pages.status.done')}
        </StatusBadge>
      )
    }
    if (!choosing) return null
    const checked = chosenPages.includes(n)
    return (
      <Choice
        type="checkbox"
        ariaLabel={t('imports.pages.check', { n })}
        checked={checked}
        disabled={!checked && atLimit}
        onChange={(next) => tick(n, next)}
      />
    )
  }

  const list = `/teacher/imports${keptSearch(searchParams)}`
  const savedDraft = regionDraft.saved
  const savedItem = imageForm.saved ?? savedDraft
  const savedMessage = savedItem ? (
    <>
      {t(savedItem.key, savedItem.values)}{' '}
      {!imageForm.saved && savedDraft?.then ? `${t(savedDraft.then)} ` : null}
      <TextLink to={savedItem.to}>{t('imports.region.open')}</TextLink>
    </>
  ) : undefined
  const toList = (event: MouseEvent<HTMLAnchorElement>) =>
    void guard.guardClick(event, () => void navigate(list))
  const shown = pages[current - 1]
  const label = t('imports.viewer.pageOf', { page: current, pages: count })
  const importFailure = FAILURES.find((code) => code === detail?.failureCode)
  const src = (n: number) => pageImageUrl(id, n)
  const pageTooSmall = shown !== undefined && tooSmall(shown)
  const regionTooSmall = region !== null && tooSmall(region)

  const offered = CATALOGUE.filter(
    ({ code }) => reads.lists?.types.includes(code) && entryFor(code),
  )
  const courses = reads.lists?.courses ?? []
  const type =
    offered.find(({ code }) => code === pickedType)?.code ??
    (offered.length === 1 ? offered[0].code : '')
  const listed = (courseId: string | null) =>
    courses.find((course) => course.id === courseId)?.id
  const byDefault = courseLost
    ? ''
    : (listed(searchParams.get('courseId')) ??
      (courses.length === 1 ? courses[0].id : ''))
  const courseId = listed(pickedCourse) ?? byDefault
  const failure = extraction.failure
  const refused = failure?.code === 'region'
  const regionRefused = refused || imageForm.regionRefused
  const imageOffered =
    failure !== null && offersImage(failure) && courses.length > 0
  const describedBy = [
    helpId,
    regionTooSmall || missing.region || regionRefused
      ? regionErrorId
      : undefined,
  ]
    .filter(Boolean)
    .join(' ')

  function changeRegion(rect: Rect | null) {
    if (refused) extraction.reset()
    setRegion(rect)
    if (rect) setMissing((before) => ({ ...before, region: false }))
    clearSaved()
    imageForm.clearRegionMessages()
  }

  // The held picture goes with its region. A file found gone keeps it: its page number
  // falls back to 1, which is not a change of the page.
  const { keepOnly } = image
  useEffect(() => {
    if (gone || !shown) return
    keepOnly(region && { page: current, rect: toFractions(region, shown) })
  }, [gone, current, shown, region, keepOnly])

  function getDraft() {
    setMissing({ region: !region, type: !type, course: !courseId })
    if (!shown || !region || tooSmall(region)) {
      ;(surface.current ?? area.current)?.focus()
    } else if (!type) {
      typeSelect.current?.focus()
    } else if (!courseId) {
      courseSelect.current?.focus()
    } else {
      setAnnouncement('')
      clearSaved()
      const course = courses.find((entry) => entry.id === courseId)!
      const crop = { page: current, rect: toFractions(region, shown) }
      void extraction.start(
        id,
        { courseId, rect: crop.rect, type },
        {
          onDraft: (extracted) => {
            regionDraft.open(
              extracted,
              {
                id: course.id,
                title: course.title,
                lang: course.targetLanguage ?? course.instructionLanguage,
              },
              crop,
            )
            const line = image.saved[course.id]
            const already = line && alreadySaved(line)
            setAnnouncement(
              [
                t('imports.region.ready'),
                extracted.answerSource === 'suggested'
                  ? t('imports.region.suggested')
                  : undefined,
                already ? t(already.key, already.values) : undefined,
              ]
                .filter(Boolean)
                .join(' '),
            )
          },
          explain: (error, signal) =>
            explainFailure(
              error,
              course,
              {
                readImport: readImportAgain,
                readTypes: reads.readTypes,
                readCourses: reads.readCourses,
              },
              signal,
            ),
          onFailed: ({ code }) => {
            // What no longer exists is not chosen.
            if (code === 'UNKNOWN_TYPE') setPickedType('')
            if (code === 'courseGone') forgetCourse()
            // Focus moved elsewhere during the request stays.
            if (!focusUnmoved(cancelButton.current)) {
              // The message by the image has no live role of its own.
              if (code === 'region') {
                setAnnouncement(t('imports.region.tooSmall'))
              }
              return
            }
            if (code === 'region') setFocusAfter({ to: 'surface' })
            else setFocusOn({ to: 'alert' })
          },
        },
      )
      setFocusOn({ to: 'cancel' })
    }
  }

  // Whether the region can be sent; else the image says why and takes the focus.
  function usableRegion() {
    setMissing({ ...NOTHING_MISSING, region: !region })
    if (region && !tooSmall(region)) return true
    ;(surface.current ?? area.current)?.focus()
    return false
  }

  function openImageForm() {
    if (!usableRegion()) return
    extraction.reset()
    imageForm.show(courses.find((course) => course.id === courseId))
    setFocusOn({ to: 'course' })
  }

  function saveImage() {
    if (image.busy() || imageForm.busy()) return
    if (!usableRegion() || !shown || !region) return
    regionDraft.clearSaved()
    void imageForm.save(
      { page: current, rect: toFractions(region, shown) },
      courseId,
      {
        readImport: () => readImportAgain(left.current.signal),
        onRegionRefused: (unmoved) => {
          if (unmoved) setFocusOn({ to: 'surface' })
          // The message by the image has no live role of its own.
          else setAnnouncement(t('imports.region.tooSmall'))
        },
      },
    )
  }

  function closeImageForm() {
    imageForm.close()
    // With no course left there is no "Save as image" to go back to.
    setFocusOn({ to: courses.length > 0 ? 'asImage' : 'surface' })
  }

  function chooseCourse(next: string) {
    setPickedCourse(next)
    setCourseLost(false)
    setMissing((before) => ({ ...before, course: false }))
  }

  function cancelDraft() {
    extraction.cancel()
    setAnnouncement(t('imports.region.canceled'))
    setFocusOn({ to: 'get' })
  }

  async function retryLists() {
    if (await reads.retry()) setFocusAfter({ to: 'surface' })
  }

  function toggleSelecting() {
    if (!selecting) {
      clearSaved()
      setSelecting(true)
      return
    }
    stopSelecting()
    // The button is disabled on a page that is too small, and focus must not be lost.
    if (pageTooSmall) area.current?.focus()
  }

  // The course shown before an address with `select=1` came.
  const courseBefore = useRef('')
  useEffect(() => {
    if (!wantsSelect) courseBefore.current = courseId
  }, [wantsSelect, courseId])

  // "Convert by region": `select=1` is removed, and starts the mode where it can.
  const takeSelect = useEffectEvent(() => {
    setSearchParams(
      (previous) => {
        const params = new URLSearchParams(previous)
        params.delete('select')
        if (wrong) params.delete('n')
        return params
      },
      { replace: true },
    )
    // What is open stays, also a course that was only taken from the address.
    if (selecting) {
      if (courseBefore.current) setPickedCourse(courseBefore.current)
      return
    }
    if (gone || detail?.status !== 'ready' || wrong || pageTooSmall) return
    clearSaved()
    if (choosing || draftDialog) endChoosing()
    setSelecting(true)
    setPickedCourse(searchParams.get('courseId') ?? '')
    setCourseLost(false)
    regionDraft.place.forget()
    setFocusOn({ to: 'surface' })
  })
  // A processing import waits.
  const readForSelect =
    gone || (detail !== undefined && detail.status !== 'processing')
  useEffect(() => {
    if (wantsSelect && readForSelect) takeSelect()
  }, [wantsSelect, readForSelect])

  // Where a page with image items is converted into an item of the drafted lesson.
  function convertPath(page: number, ids: Record<string, string>) {
    const params = new URLSearchParams({
      n: String(page),
      ...ids,
      select: '1',
    })
    return `/teacher/imports/${encodeURIComponent(id)}?${params}`
  }

  function closePanel() {
    pageDrafts.close()
    setFocusAfter({ to: 'pages' })
  }

  function draftPanel() {
    const view = pageDrafts.shown
    // The region mode and an open draft have no panel.
    if (!view || selecting || draft) return undefined
    const { draft: read, place, status } = view
    const active = isDraftActive(status)
    const lessonGone =
      place === 'gone' ||
      (read?.pages.some((page) => page.failureCode === 'LESSON_DELETED') ??
        false)
    const rows: DraftPanelRow[] =
      read?.pages.map((page) => {
        const state = rowState(read, page)
        const failure = rowFailure(read, page)
        return {
          n: page.n,
          state,
          counts:
            state === 'done'
              ? {
                  items: page.items.saved,
                  images: page.items.asImage,
                  failed: page.items.failed,
                }
              : undefined,
          failure: failure && t(failure),
        }
      }) ?? []
    const code = read && stopCode(read)
    const finished = read !== undefined && !isFollowed(read)
    const added =
      read?.pages.filter((page) => rowState(read, page) === 'done') ?? []
    const { courseId, lessonId } = view
    const result =
      finished && !lessonGone && added.length > 0
        ? {
            lessonPath: lessonPath(
              new URLSearchParams({ courseId, lessonId }),
            )!,
            images: added
              .filter((page) => page.imageItemIds.length > 0)
              .map((page) => ({
                n: page.n,
                images: page.imageItemIds.length,
                to: convertPath(page.n, {
                  courseId,
                  lessonId,
                  partId: page.partId!,
                }),
              })),
          }
        : undefined
    const total = (of: 'saved' | 'asImage' | 'failed') =>
      added.reduce((sum, page) => sum + page.items[of], 0)
    return (
      <PageDraftPanel
        lesson={lessonGone ? undefined : place}
        gone={lessonGone}
        ended={!active}
        queued={status === 'queued'}
        progress={
          active && read
            ? { done: finishedPages(read), total: read.pages.length }
            : undefined
        }
        rows={rows}
        stopped={status === 'cancelled'}
        stillReading={
          status === 'cancelled' ? pageDrafts.stillReading : undefined
        }
        alert={code && t(failureKey(code))}
        summary={
          status === 'done' && read
            ? {
                done: added.length,
                total: read.pages.length,
                items: total('saved'),
                images: total('asImage'),
                failed: total('failed'),
              }
            : undefined
        }
        result={result}
        onClose={finished ? closePanel : undefined}
        stop={
          active || view.stopping
            ? {
                busy: view.stopping,
                failed: view.stopFailed,
                onStop: () => void pageDrafts.stop(),
              }
            : undefined
        }
        rowsOpen={rowsOpen}
        onToggleRows={() => setRowsOpen((open) => !open)}
        foldRows={!wide}
        headingRef={panelHeading}
        stopRef={stopButton}
        carry={carriedPart}
      />
    )
  }
  const panel = draftPanel()

  // After the panel has taken it, or is gone for good.
  useLayoutEffect(() => {
    carriedPart.current = undefined
  })

  return (
    <Page layout="full">
      {wide && !gone ? (
        <PageContent>
          <BackLink to={list} onClick={toList}>
            {t('imports.backToList')}
          </BackLink>
        </PageContent>
      ) : null}
      <PageHeader
        title={t('imports.viewer.title')}
        titleRef={heading}
        phoneTitleBar
        back={
          wide
            ? undefined
            : {
                label: t('imports.listParent'),
                onClick: (event) =>
                  guard.leave(() => void navigate(list), event.currentTarget),
                avoidBelow: content,
              }
        }
        count={
          detail && !gone
            ? t('imports.list.expires', {
                date: formatLongDate(detail.expiresAt, i18n.resolvedLanguage),
              })
            : undefined
        }
        reserveCount={!detail && !gone && !failed}
      />
      <PageContent ref={content}>
        {/* A save can end after the import is gone or not ready; always in the page, so it is
            announced. */}
        <StatusMessage tone="success">
          {unavailable ? savedMessage : undefined}
        </StatusMessage>
        <StatusMessage tone="danger">
          {closedAlert
            ? t(
                closedAlert.key,
                messageValues(closedAlert, i18n.resolvedLanguage),
              )
            : undefined}
        </StatusMessage>
        <StatusMessage tone="neutral">
          {unavailable && imageForm.note ? (
            <>
              {t(imageForm.note.key, imageForm.note.values)}{' '}
              <TextLink to={imageForm.note.to} target="_blank">
                {t('imports.region.open')}
              </TextLink>
            </>
          ) : undefined}
        </StatusMessage>
        {gone ? (
          <>
            <Text wrap tone="body">
              {t('imports.viewer.notAvailable')}
            </Text>
            <Text>
              <TextLink to={list} onClick={toList}>
                {t('imports.backToList')}
              </TextLink>
            </Text>
          </>
        ) : !detail ? (
          failed ? (
            <ErrorWithRetry
              message={t('imports.viewer.loadFailed')}
              retryVariant="secondary"
              onRetry={() => void retry('heading')}
              busy={retrying}
            />
          ) : (
            <Text>{t('ui.loading')}</Text>
          )
        ) : null}
        {/* Always in the page, so the start of the processing is announced. */}
        <StatusMessage tone="neutral">
          {processing ? t('imports.viewer.processing') : undefined}
        </StatusMessage>
        {!gone && detail?.status === 'ready' && pageDrafts.loadFailed ? (
          <ErrorWithRetry
            message={t('imports.pages.loadFailed')}
            retryVariant="secondary"
            onRetry={() => void retryDrafts()}
            busy={pageDrafts.retrying}
          />
        ) : null}
        {processing && detail.pagesRendered !== undefined ? (
          <Text>
            {t('imports.viewer.pagesSoFar', { count: detail.pagesRendered })}
          </Text>
        ) : null}
        {!gone && detail?.status === 'failed' ? (
          <StatusMessage tone="danger">
            {t(`imports.failure.${importFailure ?? 'unknown'}`)}
          </StatusMessage>
        ) : null}
      </PageContent>
      {!wide && shown && panel ? <PageContent>{panel}</PageContent> : null}
      {shown || draft ? (
        <PageViewer
          label={shown ? label : ''}
          split={draft !== undefined}
          areaRef={area}
          onKeyDown={onKeyDown}
          thumbnails={
            count > 1 && !draft ? (
              <PageThumbnails
                pages={pages}
                current={current}
                src={src}
                onSelect={(page) => select(page)}
                mark={pageMark}
                revealAgain={slotsChange}
              />
            ) : undefined
          }
          toolbar={
            draft ? null : (
              <>
                {count > 1 ? (
                  <Pager
                    page={current}
                    pages={count}
                    previousRef={previousButton}
                    nextRef={nextButton}
                    onPrevious={() => select(current - 1, 'previous')}
                    onNext={() => select(current + 1, 'next')}
                  />
                ) : null}
                {choosing ? (
                  <>
                    <Text noMargin>
                      {t('imports.pages.selected', {
                        selected: chosenPages.length,
                      })}
                    </Text>
                    <Button
                      variant="secondary"
                      reserveLabel={t(
                        allTicked
                          ? 'imports.pages.selectAll'
                          : 'imports.pages.clear',
                      )}
                      onClick={() =>
                        changeTicked(
                          new Set(
                            allTicked
                              ? []
                              : selectable.slice(0, MAX_DRAFT_PAGES),
                          ),
                        )
                      }
                    >
                      {t(
                        allTicked
                          ? 'imports.pages.clear'
                          : 'imports.pages.selectAll',
                      )}
                    </Button>
                    <Button
                      ref={chooseButton}
                      ariaDescribedBy={noneTicked ? noneId : undefined}
                      onClick={chooseLesson}
                    >
                      {t('imports.pages.choose')}
                    </Button>
                    <Button variant="quiet" onClick={stopChoosing}>
                      {t('imports.pages.cancel')}
                    </Button>
                  </>
                ) : (
                  <>
                    <Button
                      ref={modeButton}
                      variant="secondary"
                      disabled={
                        selecting ? requesting || imageSaving : pageTooSmall
                      }
                      ariaDescribedBy={
                        pageTooSmall ? pageTooSmallId : undefined
                      }
                      reserveLabel={t(
                        selecting
                          ? 'imports.region.start'
                          : 'imports.region.done',
                      )}
                      onClick={toggleSelecting}
                    >
                      {t(
                        selecting
                          ? 'imports.region.done'
                          : 'imports.region.start',
                      )}
                    </Button>
                    {pageTooSmall ? (
                      <div id={pageTooSmallId}>
                        <Text noMargin>{t('imports.region.pageTooSmall')}</Text>
                      </div>
                    ) : null}
                    {selecting ? null : (
                      <>
                        <Button
                          ref={pagesButton}
                          variant="secondary"
                          disabled={pageDrafts.blocked !== undefined}
                          ariaDescribedBy={
                            blockedReason ? blockedId : undefined
                          }
                          onClick={startChoosing}
                        >
                          {t('imports.pages.start')}
                        </Button>
                        {blockedReason ? (
                          <div id={blockedId}>
                            <Text noMargin>
                              {t(`imports.pages.${blockedReason}`, {
                                n: pageDrafts.stillReading,
                              })}
                            </Text>
                          </div>
                        ) : null}
                      </>
                    )}
                  </>
                )}
              </>
            )
          }
          note={
            choosing ? (
              <>
                {noneTicked ? (
                  <FieldError id={noneId}>{t('imports.pages.none')}</FieldError>
                ) : null}
                {atLimit ? (
                  <Text noMargin>{t('imports.pages.limit')}</Text>
                ) : null}
              </>
            ) : undefined
          }
          noTabStop={selecting || !shown}
          aside={
            draft ? (
              <ImportRegionDraft
                state={regionDraft}
                draft={draft}
                phone={!wide}
                onDiscard={askDiscard}
              />
            ) : selecting ? (
              [
                <StatusMessage key="saved" tone="success">
                  {savedMessage}
                </StatusMessage>,
                ...byWidth(wide, [
                  <Fragment key="setup">
                    <ImportRegionSetup
                      reads={reads}
                      onRetry={() => void retryLists()}
                      types={offered}
                      type={type}
                      onType={(next) => {
                        setPickedType(next)
                        setMissing((before) => ({ ...before, type: false }))
                      }}
                      typeMissing={missing.type}
                      typeRef={typeSelect}
                      courses={courses}
                      courseId={courseId}
                      onCourse={chooseCourse}
                      courseMissing={missing.course}
                      courseRef={courseSelect}
                      requesting={requesting}
                      alert={
                        failure && failure.code !== 'region' ? (
                          <ImportRegionFailure
                            failure={failure}
                            onRetry={getDraft}
                            onImage={imageOffered ? openImageForm : undefined}
                            list={list}
                            onList={toList}
                            ref={alert}
                          />
                        ) : null
                      }
                      onGet={getDraft}
                      getRef={getButton}
                      onCancel={cancelDraft}
                      cancelRef={cancelButton}
                      onAsImage={openImageForm}
                      asImageRef={asImageButton}
                      asImageDisabled={requesting || imageSaving}
                      imageOffered={imageOffered}
                      imageForm={
                        imageForm.open ? (
                          <ImportRegionImageForm
                            form={imageForm}
                            place={regionDraft.place}
                            courses={courses}
                            courseId={courseId}
                            onCourse={(next) => {
                              chooseCourse(next)
                              imageForm.chooseCourse(
                                courses.find((course) => course.id === next),
                              )
                            }}
                            saving={imageSaving}
                            onSave={saveImage}
                            onCancel={closeImageForm}
                          />
                        ) : null
                      }
                    />
                  </Fragment>,
                  <Fragment key="help">
                    {missing.region || regionTooSmall || regionRefused ? (
                      <FieldError id={regionErrorId}>
                        {t(
                          missing.region
                            ? 'imports.region.needRegion'
                            : 'imports.region.tooSmall',
                        )}
                      </FieldError>
                    ) : null}
                    <RegionHelp id={helpId}>
                      <Text>{t('imports.region.help')}</Text>
                    </RegionHelp>
                  </Fragment>,
                ]),
              ]
            ) : wide ? (
              panel
            ) : undefined
          }
        >
          {shown ? (
            <PageImage
              key={`${current}-${attempt}`}
              src={src(shown.n)}
              width={shown.width}
              height={shown.height}
              alt={label}
              onRetry={() => void retry('area')}
              retrying={retrying}
            >
              {selecting && !pageTooSmall ? (
                <RegionSelect
                  page={current}
                  size={shown}
                  ref={surface}
                  region={region}
                  readOnly={requesting || imageSaving || draft !== undefined}
                  onChange={changeRegion}
                  onStart={clearSaved}
                  onAnnounce={setAnnouncement}
                  onEnter={() => {
                    if (!imageForm.open) getButton.current?.focus()
                  }}
                  onLeave={() => {
                    stopSelecting()
                    modeButton.current?.focus()
                  }}
                  describedBy={describedBy}
                />
              ) : null}
            </PageImage>
          ) : null}
        </PageViewer>
      ) : null}
      <LiveStatus message={announcement} />
      {draftDialog ? (
        <ImportPagesDialog
          address={{
            courseId: searchParams.get('courseId'),
            lessonId: searchParams.get('lessonId'),
          }}
          pageCount={dialogPages.length}
          opener={draftDialog.opener}
          onCancel={cancelDialog}
          onStart={startDraft}
        />
      ) : null}
      {dialog}
    </Page>
  )
}
