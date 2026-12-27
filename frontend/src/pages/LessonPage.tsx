import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
  type RefObject,
} from 'react'
import i18next from 'i18next'
import { useTranslation } from 'react-i18next'
import {
  useLocation,
  useNavigate,
  useOutletContext,
  useParams,
} from 'react-router'
import { ApiError, messageForCode } from '../api/client'
import { getCourse } from '../api/courses'
import { itemDeleteImpact } from '../api/deleteImpact'
import {
  createItem,
  deleteItem,
  ITEM_LIMIT,
  moveItem,
  moveItemToPart,
  setItemAttempts,
  setItemHint,
  setItemTeacherOnly,
  updateItem,
  type Item,
} from '../api/items'
import { listLessons, type Lesson, type ListedLesson } from '../api/lessons'
import {
  listParts,
  movePart,
  setPartHidden,
  showAllParts,
  type Part,
} from '../api/parts'
import { useAuth } from '../auth/AuthProvider'
import { entryFor, typeNames, type EditorCheck } from '../items/registry'
import { catalogueRow } from '../items/catalogue'
import { FrameBanner, OWN_QUERY_CHANGE } from '../ui/AppFrame'
import { BuilderHeader, UnseenActions } from '../ui/BuilderHeader'
import { Button } from '../ui/Button'
import { ButtonRow } from '../ui/ButtonRow'
import { ButtonLink } from '../ui/ButtonLink'
import { DiscardChangesDialog } from '../ui/DiscardChangesDialog'
import { ErrorWithRetry } from '../ui/ErrorWithRetry'
import { focusUnmoved } from '../ui/focusUnmoved'
import { LessonTree, type TreeParts } from '../ui/LessonTree'
import {
  EDITOR_HEADING_ID,
  EditorPane,
  type ConflictState,
  type EditorView,
  type SaveErrors,
} from '../ui/EditorPane'
import type { EditorSettings } from '../ui/ItemSettingsForm'
import type { HeldFocus } from '../ui/useHeldFocus'
import { BuilderBody, Page } from '../ui/Page'
import { ItemPicker, useItemPicker } from '../ui/ItemPicker'
import { ItemsBody } from '../ui/ItemRows'
import { rowName, rowParts } from '../ui/rowParts'
import { CourseItemTypesProvider } from '../items/wordlist/CourseItemTypesProvider'
import { useCourseItemTypes } from '../items/wordlist/termList'
import { nextSurviving } from './nextSurviving'
import { StartLiveDialog } from './StartLiveDialog'
import { usePendingFocus } from './usePendingFocus'
import { isPlainClick, useLeaveGuardRegistration } from '../ui/LeaveGuard'
import { LiveStatus } from '../ui/LiveStatus'
import { AddPartRow, PartHead, PartList } from '../ui/PartOutline'
import { SelectBar, type SelectBarMessage } from '../ui/SelectBar'
import { SkipLink } from '../ui/SkipLink'
import { StatusMessage } from '../ui/StatusMessage'
import { Text } from '../ui/Text'
import { TextLink } from '../ui/TextLink'
import { TreeDrawer, TreePane } from '../ui/TreePane'
import { useRevealedParts } from '../ui/useRevealedParts'
import { useFieldErrors } from '../ui/useFieldErrors'
import { TREE_IN_PLACE_QUERY, useMediaQuery } from '../ui/useMediaQuery'
import {
  CreatePartDialog,
  DeletePartDialog,
  RenamePartDialog,
} from './PartDialogs'
import { HomeworkDialog } from './HomeworkDialog'
import { importsPathFrom } from './importShared'
import { EMPTY_HOMEWORK_DRAFT, type HomeworkDraft } from './homeworkDraft'
import { DeleteItemDialog } from './ItemDialogs'
import { MoveItemDialog, type ChosenPlace } from './MoveItemDialog'
import { CreateLessonDialog, RenameLessonDialog } from './LessonDialogs'
import { ownLinkState } from './linkState'
import { saveErrorsFor, withUnshownBanner } from './saveErrors'
import { normaliseTitle, useItemDraft } from './useItemDraft'
import { useItems, type PartItems } from './useItems'
import {
  hintToSend,
  holdsSent,
  useItemSettings,
  type SettingsField,
} from './useItemSettings'
import { useLessonTree } from './useLessonTree'

// What the link that opened the page passes: the titles, so the h1 and the course name exist
// at navigation time, and the part to pick once the parts have loaded (R9-S12).
type LinkState = { title?: string; courseTitle?: string; partId?: string }

function readState(state: unknown): LinkState {
  const raw = (state ?? {}) as Record<string, unknown>
  const text = (value: unknown) =>
    typeof value === 'string' && value !== '' ? value : undefined
  return {
    title: text(raw.title),
    courseTitle: text(raw.courseTitle),
    partId: text(raw.partId),
  }
}

// The router state of an entry the page pushed for an item on a phone (R1-S25, R1-S26).
function hasMarker(state: unknown) {
  return (
    typeof state === 'object' &&
    state !== null &&
    (state as Record<string, unknown>).itemEntry === true
  )
}

// The state of an entry the page replaces: a replace never carries the marker.
function withoutMarker(state: unknown) {
  if (!hasMarker(state)) return state
  const rest = { ...(state as Record<string, unknown>) }
  delete rest.itemEntry
  return Object.keys(rest).length > 0 ? rest : null
}

function isNotFound(failure: unknown) {
  return failure instanceof ApiError && failure.status === 404
}

function isVersionConflict(failure: unknown) {
  return (
    failure instanceof ApiError &&
    failure.status === 409 &&
    failure.code === 'VERSION_CONFLICT'
  )
}

// `lessonRenamed` is the open lesson's own rename from the head, shown in the same slot.
type Status =
  | {
      kind: 'created' | 'renamed' | 'deleted' | 'lessonRenamed'
      title: string
    }
  | { kind: 'moved'; title: string; position: number; total: number }
  // A move of an item to a part whose items are not shown (`title` is the part's), or to
  // another lesson (`title` is the lesson's, with the address of the item there).
  | { kind: 'itemMoved'; title: string; to?: string }
  | { kind: 'homework'; name: string; count: number }
  | { kind: 'gone' }
  | { kind: 'error' }
  | { kind: 'allShown' }

type PartButton = 'rename' | 'up' | 'down' | 'delete' | 'visibility'

// An item of a part at its index in the rows shown.
type ItemTarget = { itemId: string; partId: string; index: number }

// The open item as the editor pane shows it in its head.
type ShownItem = {
  item: Item
  partTitle: string
  position: number
  total: number
  // Set for a draft: its gone state keeps the draft head and the draft preview line (D30).
  draftNumber?: number
}

// The message (an i18n key) under a settings field whose call failed (R25): the code of a 400
// for that field, else the generic text.
function settingsErrorKey(field: SettingsField, failure: unknown): string {
  const code =
    failure instanceof ApiError && failure.status === 400
      ? failure.fieldErrors.find(
          (entry) => entry.field === (field === 'hint' ? 'text' : field),
        )?.code
      : undefined
  if (field === 'hint' && code === 'TOO_LONG') return 'items.answering.tooLong'
  return code && i18next.exists(`fieldErrors.${code}`)
    ? `fieldErrors.${code}`
    : 'errors.generic'
}

// A lesson the backend created, placed by the position it returned; a copy the list already
// holds (a load that answered after the create was sent) is replaced, never doubled.
function withLesson(list: ListedLesson[], created: ListedLesson) {
  const next = list.filter((lesson) => lesson.id !== created.id)
  next.splice(
    Math.max(0, Math.min(created.position - 1, next.length)),
    0,
    created,
  )
  return next
}

// A list from a load that started before these lessons were created: each one it lacks is
// added at its position.
function withCreated(
  list: ListedLesson[],
  created: { lesson: ListedLesson }[],
) {
  return created.reduce(
    (next, { lesson }) =>
      next.some((entry) => entry.id === lesson.id)
        ? next
        : withLesson(next, lesson),
    list,
  )
}

// The person moved focus: it is on an element that is not `pressed`, not <body> or <main> and
// not disabled, so a part that leaves or moves does not take it away (R11-S15). Read inside a
// pending focus callback: after the render, an element that has left the page reads as <body>.
function focusMoved(pressed: Element | null) {
  return !focusUnmoved(pressed) && !document.activeElement?.matches(':disabled')
}

// The backend numbers positions 1..n without gaps, so a local removal renumbers the rest.
function without(list: Part[], goneId: string) {
  return list
    .filter((part) => part.id !== goneId)
    .map((part, index) => ({ ...part, position: index + 1 }))
}

// The first control of the Editor's region (the element after the Title field in its form)
// that the Tab key reaches: natively focusable, `tabindex` not `-1`, not disabled, not hidden.
// A `tabindex="-1"` wrapper before it is skipped.
function firstEditorControl(
  title: HTMLInputElement | null,
): HTMLElement | null {
  const region = title?.form?.querySelector<HTMLElement>('[data-editor-region]')
  const controls = region?.querySelectorAll<HTMLElement>(
    'button, input:not([type="hidden"]), select, textarea, a[href], [tabindex]',
  )
  return (
    Array.from(controls ?? []).find(
      (control) =>
        control.tabIndex >= 0 &&
        !control.matches(':disabled') &&
        control.closest('[hidden], [inert]') === null &&
        // jsdom has no checkVisibility
        (typeof control.checkVisibility !== 'function' ||
          control.checkVisibility({ visibilityProperty: true })),
    ) ?? null
  )
}

// What one homework can hold (web-homework R1-S7).
const ITEMS_PER_HOMEWORK = 50

export function LessonPage() {
  const { courseId = '', lessonId = '' } = useParams()
  // Another lesson or course starts a fresh page state.
  return (
    <LessonView
      key={`${courseId}/${lessonId}`}
      courseId={courseId}
      lessonId={lessonId}
    />
  )
}

function LessonView({
  courseId,
  lessonId,
}: {
  courseId: string
  lessonId: string
}) {
  const { t, i18n } = useTranslation()
  const location = useLocation()
  const navigate = useNavigate()
  // The address as last rendered: an answer that arrives after another choice reads this,
  // not the address of the press (R3-S29).
  const latestLocation = useRef(location)
  useLayoutEffect(() => {
    latestLocation.current = location
  })
  const wide = useOutletContext<boolean>()
  const inPlace = useMediaQuery(TREE_IN_PLACE_QUERY)
  const auth = useAuth().state
  const userId = auth.status === 'user' ? auth.user.id : undefined
  const linkState = readState(ownLinkState(location.state, userId))
  const treeId = useId()
  // The state of an entry pushed for an item below 64rem.
  const itemEntryState = {
    ...OWN_QUERY_CHANGE,
    title: linkState.title,
    courseTitle: linkState.courseTitle,
    userId,
    itemEntry: true,
  }

  const [course, setCourse] = useState<{
    title?: string
    language?: string
    hasTargetLanguage?: boolean
    failed: boolean
  }>()
  const courseTypes = useCourseItemTypes(course?.hasTargetLanguage === false)
  const itemTypes = courseTypes.types
  const [lessons, setLessons] = useState<ListedLesson[]>()
  const [parts, setParts] = useState<Part[]>()
  const [lessonsFailed, setLessonsFailed] = useState(false)
  const [partsFailed, setPartsFailed] = useState(false)
  const [gone, setGone] = useState(false)
  const [retrying, setRetrying] = useState(false)
  // "Hide" is a state of this page: another lesson or a return starts shown (R9-S10).
  const [hidden, setHidden] = useState(false)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [status, setStatus] = useState<Status>()
  // The part whose show or hide request runs, and the alert of the last one that failed.
  const [visibilityBusy, setVisibilityBusy] = useState<string>()
  const [visibilityAlert, setVisibilityAlert] = useState<{
    partId: string
    message: 'errors.generic' | 'parts.visibility.inHomework'
  }>()
  // "Show all hidden parts" runs.
  const [showingAll, setShowingAll] = useState(false)
  // Counts the show and hide presses: a press takes banners away above the pressed button.
  const [visibilityPresses, setVisibilityPresses] = useState(0)
  // The list reload after an action failed: the rows stay and an alert offers "Try again".
  const [listError, setListError] = useState(false)
  const [listRetrying, setListRetrying] = useState(false)
  const [creating, setCreating] = useState<{ opener: HTMLButtonElement }>()
  const [renaming, setRenaming] = useState<{
    part: Part
    opener: HTMLButtonElement
  }>()
  const [deleting, setDeleting] = useState<{
    part: Part
    opener: HTMLButtonElement
  }>()
  // The item whose delete dialog is open, with what the dialog shows (frozen at the press).
  const [deletingItem, setDeletingItem] = useState<{
    itemId: string
    partId: string
    index: number
    heading: string
    total: number
    partTitle: string
    opener: HTMLElement | null
  }>()
  // The item whose move dialog is open, with what the dialog shows (frozen at the press).
  const [movingItem, setMovingItem] = useState<{
    itemId: string
    partId: string
    heading: string
    opener: HTMLElement | null
  }>()
  // The status of a move that waits for the outline to be on screen.
  const [movedStatus, setMovedStatus] = useState<Status>()
  // The status of a finished move, brought into the window once it is on screen.
  const revealStatus = useRef(false)
  const movedStatusId = useId()
  const visibilityAlertId = useId()
  const movedLink = useRef<HTMLAnchorElement>(null)
  // The "Discard changes?" dialog of the open item (design.md decision 6): the control that
  // opened it and what "Discard changes" then does. It closes when the selection changes. One
  // dialog serves "Discard", "Load saved version" and every guarded way out (`ask`).
  const [discarding, setDiscarding] = useState<{
    itemId: string
    opener: HTMLElement | null
    proceed: () => void
  }>()
  // The create-lesson dialog opened from the tree's "Add lesson" (in place or in the drawer).
  const [creatingLesson, setCreatingLesson] = useState<{
    opener: HTMLButtonElement
  }>()
  // The rename dialog of the open lesson, opened from the head's "Rename" with the lesson as
  // it was then.
  const [renamingLesson, setRenamingLesson] = useState<{
    lesson: Lesson
    opener: HTMLButtonElement
  }>()
  // The lesson dialog that is open (`creatingLesson` or `renamingLesson`). The not-found state
  // clears it when it closes the dialog, so an answer that comes after that changes nothing.
  const lessonDialog = useRef<object>(undefined)
  // Whether a dialog is open and whether the not-found state shows, as last rendered: answers
  // that arrive later read them.
  const dialogOpen = useRef(false)
  const notFoundShown = useRef(false)
  // The hidden status region inside the open drawer: the page behind it is inert (R20-S9).
  const [drawerAnnouncement, setDrawerAnnouncement] = useState('')
  // Bumped when focus must be set after the render that follows an answer.
  const [, setSettled] = useState(0)

  const mounted = useRef(false)
  const loadSeq = useRef(0)
  const partsSeq = useRef(0)
  // Set from a move press until the list reload that follows it has answered ("move": every
  // part action is ignored), and from a delete answer until its reload has answered
  // ("reload": only Up and Down are ignored).
  const lock = useRef<'move' | 'reload'>(undefined)
  // The answer of the newest list request (it never rejects): a lock waits for it.
  const latestReload = useRef<Promise<unknown>>(Promise.resolve())
  // Set once the person has acted (Try again), so a not-found that follows is a view change.
  const acted = useRef(false)
  const heading = useRef<HTMLHeadingElement>(null)
  const retryButton = useRef<HTMLButtonElement>(null)
  const addButton = useRef<HTMLButtonElement>(null)
  // The tree's "Add lesson": in place or in the open drawer, never both.
  const addLessonButton = useRef<HTMLButtonElement>(null)
  // The lessons created from the tree, each with the load sequence at its answer: a load that
  // was already running then may answer without it, and must not take it away (R20-S29).
  const createdLessons = useRef<{ lesson: ListedLesson; seq: number }[]>([])
  // The "Try again" buttons of the parts whose items failed, by part id.
  const [itemRetries] = useState(() => new Map<string, HTMLButtonElement>())
  // The "Add item" buttons of the parts whose items are shown, by part id.
  const [addItems] = useState(() => new Map<string, HTMLButtonElement>())
  const listRetry = useRef<HTMLButtonElement>(null)
  // The reads of the parts list after an items request answered 404 that still run.
  const partListReads = useRef(0)
  const showButton = useRef<HTMLButtonElement>(null)
  const hideButton = useRef<HTMLButtonElement>(null)
  const currentLink = useRef<HTMLAnchorElement>(null)
  const body = useRef<HTMLDivElement>(null)
  // The part heads by id, to scroll to them and focus them.
  const [heads] = useState(() => new Map<string, HTMLHeadingElement>())
  // The part buttons by kind and part id, to give them focus.
  const [partButtons] = useState(() => new Map<string, HTMLButtonElement>())
  // Focus to give once the render that follows has finished.
  const pendingFocus = usePendingFocus()

  // The hidden status of the last item action ("Item added."). Its region is rendered from
  // the first create on, empty until the answer, so assistive technology has it in the page
  // before its text changes.
  const [announcement, setAnnouncement] = useState<string>()

  // Select mode (web-homework R1): `cleared` tells that the address has lost `?item` since
  // the mode began, so a `?item` seen after that came by Back or Forward and ends it.
  const [selectMode, setSelectMode] = useState<{ cleared: boolean }>()
  const selecting = selectMode !== undefined
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set())
  // The bar's message, with the number ticked when it came: it goes when that changes.
  const [barMessage, setBarMessage] = useState<{
    kind: SelectBarMessage
    count: number
  }>()
  // The homework dialog of web-homework R2, and what it holds while the mode is on.
  const [homeworkDialog, setHomeworkDialog] = useState<{
    opener: HTMLButtonElement
  }>()
  const [homeworkDraft, setHomeworkDraft] =
    useState<HomeworkDraft>(EMPTY_HOMEWORK_DRAFT)
  // The dialog of web-live-lesson R1, opened by the head's "Start live lesson".
  const [startingLive, setStartingLive] = useState<{
    opener: HTMLButtonElement
  }>()
  const selectButton = useRef<HTMLButtonElement>(null)
  // "Cancel selection": the last focus fallback of the mode, where "Add part" is outside it.
  const cancelSelect = useRef<HTMLButtonElement>(null)

  // The first checkbox that can be ticked, of one part or of the lesson.
  function firstCheckbox(partId?: string) {
    const scope = partId === undefined ? '' : `[data-part-id="${partId}"] `
    return body.current?.querySelector<HTMLInputElement>(
      `${scope}[data-item-id] input:enabled`,
    )
  }

  // The not-found state takes away everything a dialog acts on.
  function closeDialogs() {
    setCreating(undefined)
    setRenaming(undefined)
    setDeleting(undefined)
    lessonDialog.current = undefined
    setCreatingLesson(undefined)
    setRenamingLesson(undefined)
    setDeletingItem(undefined)
    setMovingItem(undefined)
    setDiscarding(undefined)
    setHomeworkDialog(undefined)
    setStartingLive(undefined)
  }

  // The course, the lessons and the parts load together. A 404 from any is the not-found
  // state, any other failure of the lessons or the parts is the load error, and a failure of
  // the course alone only means the course name falls back to "Course" (what an earlier answer
  // said of its languages is kept). Only the newest load
  // may change the state, and none after unmount.
  async function load(): Promise<boolean> {
    const seq = ++loadSeq.current
    const [courseResult, lessonsResult, partsResult] = await Promise.allSettled(
      [
        getCourse(courseId),
        listLessons(courseId),
        listParts(courseId, lessonId),
      ],
    )
    if (!mounted.current || seq !== loadSeq.current) {
      return true
    }
    setCourse((known) =>
      courseResult.status === 'fulfilled'
        ? {
            title: courseResult.value.title,
            // The content language: the target language, else the instruction language.
            language:
              courseResult.value.targetLanguage ??
              courseResult.value.instructionLanguage,
            hasTargetLanguage: Boolean(courseResult.value.targetLanguage),
            failed: false,
          }
        : // A failed re-read keeps what an answer said of the course's languages.
          {
            failed: true,
            language: known?.language,
            hasTargetLanguage: known?.hasTargetLanguage,
          },
    )
    const results = [courseResult, lessonsResult, partsResult]
    const missing = results.some(
      (result) => result.status === 'rejected' && isNotFound(result.reason),
    )
    setGone(missing)
    // The not-found state also shows when the lessons list no longer holds this lesson.
    const absent =
      missing ||
      (lessonsResult.status === 'fulfilled' &&
        !lessonsResult.value.some((entry) => entry.id === lessonId))
    // A load that started before a dialog was opened may find the lesson gone under it.
    if (absent && dialogOpen.current) {
      closeDialogs()
      pendingFocus.set(() => heading.current?.focus())
      setSettled((count) => count + 1)
    }
    if (lessonsResult.status === 'fulfilled') {
      // A lesson created after this load started is kept; a load that started after a create
      // answered is the backend's word on it.
      const kept = createdLessons.current.filter(
        (created) => created.seq >= seq,
      )
      createdLessons.current = kept
      setLessons(withCreated(lessonsResult.value, kept))
    }
    if (partsResult.status === 'fulfilled') {
      setParts(partsResult.value)
    }
    const lessonsBad = lessonsResult.status === 'rejected'
    const partsBad = partsResult.status === 'rejected'
    setLessonsFailed(lessonsBad && !missing)
    setPartsFailed(partsBad && !missing)
    return !missing && !lessonsBad && !partsBad
  }

  useEffect(() => {
    mounted.current = true
    void load()
    return () => {
      mounted.current = false
    }
    // The page is keyed by course and lesson: it loads once per mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function retry() {
    if (retrying) return
    acted.current = true
    // Taken at the press: the ref is empty once the button has gone.
    const button = retryButton.current
    const hadFocus = document.activeElement === button
    setRetrying(true)
    const loaded = await load()
    if (!mounted.current) return
    setRetrying(false)
    if (loaded && hadFocus) {
      // The retry button is gone; "Add part" (or the h1 until it exists) takes the focus.
      pendingFocus.set(() => {
        if (focusMoved(button)) return
        ;(addButton.current ?? heading.current)?.focus()
      })
    }
  }

  function partButton(kind: PartButton, id: string) {
    return partButtons.get(`${kind}:${id}`)
  }

  // The lesson is gone (a 404 on a create, a part action or a reload): the not-found state
  // replaces the page and its h1 takes the focus the removed controls leave.
  function showGone() {
    acted.current = true
    loadSeq.current++
    partsSeq.current++
    pendingFocus.set(() => heading.current?.focus())
    closeDialogs()
    setGone(true)
    setSettled((count) => count + 1)
  }

  // Requests the list again; the rows stay on screen meanwhile. A newer request or an
  // unmount drops this answer ('stale').
  function reloadParts() {
    const request = requestParts()
    latestReload.current = request
    return request
  }

  async function requestParts(): Promise<Part[] | 'failed' | 'gone' | 'stale'> {
    const seq = ++partsSeq.current
    let list: Part[] | undefined
    let failure: unknown
    try {
      list = await listParts(courseId, lessonId)
    } catch (caught) {
      failure = caught
    }
    if (!mounted.current || seq !== partsSeq.current) {
      return 'stale'
    }
    if (list) {
      setParts(list)
      setListError(false)
      return list
    }
    if (isNotFound(failure)) {
      showGone()
      return 'gone'
    }
    setListError(true)
    return 'failed'
  }

  // Resolves once the newest list request has answered, which may be one started meanwhile.
  async function partsSettled() {
    let seen
    do {
      seen = latestReload.current
      await seen
    } while (seen !== latestReload.current)
  }

  // Releases the lock of this kind once the newest list request has answered, which may be
  // one started after the caller's own. A lock another action set meanwhile stays.
  async function releaseLock(kind: 'move' | 'reload') {
    await partsSettled()
    if (lock.current === kind) lock.current = undefined
  }

  // "Try again" of a part whose items failed. The button is gone once they are back: focus
  // that was on it goes to that part's "Add item".
  async function retryItems(partId: string) {
    const button = itemRetries.get(partId) ?? null
    const hadFocus = document.activeElement === button
    // A 404: the part may be gone, so the parts list is requested again (R1-S38).
    const loaded = await items.retry(partId, () => reloadPartsFor(partId))
    if (!mounted.current || !loaded || !hadFocus) return
    pendingFocus.set(() => {
      if (focusMoved(button)) return
      // In select mode there is no "Add item": the part's first checkbox, else its head.
      ;(
        addItems.get(partId) ??
        firstCheckbox(partId) ??
        heads.get(partId) ??
        cancelSelect.current
      )?.focus()
    })
    setSettled((count) => count + 1)
  }

  // The list alert is leaving with the focus on its "Try again": "Add part" takes it.
  function focusAfterListRetry(button: Element | null) {
    pendingFocus.set(() => {
      if (!focusMoved(button)) {
        ;(addButton.current ?? cancelSelect.current)?.focus()
      }
    })
    setSettled((count) => count + 1)
  }

  // The list reload that "Try again" runs under the alert; focus on the button moves to
  // "Add part" once the alert is gone. Ignored while an item request runs or the list is read
  // after an items 404: a second read would drop the answer they wait for (R12-S11).
  async function retryList() {
    if (listRetrying || items.busy() || partListReads.current > 0) return
    const button = listRetry.current
    const hadFocus = document.activeElement === button
    setListRetrying(true)
    const result = await reloadParts()
    if (!mounted.current) return
    setListRetrying(false)
    if (hadFocus && Array.isArray(result)) focusAfterListRetry(button)
  }

  // After a part is gone: the next part's head, else the previous part's, else "Add part".
  function focusAfterGone(list: Part[], goneId: string) {
    pendingFocus.set(() => {
      if (focusMoved(null)) return
      focusPartNear(
        list.map((part) => part.id),
        goneId,
      )
    })
  }

  // The head of the next part still on the page, else of the previous one, else "Add part".
  // Read after the render that took the gone parts, and their heads, away.
  function focusPartNear(order: readonly string[], goneId: string) {
    const neighbour = nextSurviving(order, goneId, (id) => heads.has(id))
    ;(
      (neighbour && heads.get(neighbour)) ||
      (addButton.current ?? cancelSelect.current)
    )?.focus()
  }

  // Removes a part that the backend no longer has and says so; the caller reloads the list.
  function dropGone(goneId: string) {
    if (parts === undefined) return
    focusAfterGone(parts, goneId)
    setParts(without(parts, goneId))
    setStatus({ kind: 'gone' })
  }

  // An items request answered 404 where the part's items were expected (the first load, a
  // retry, the reload after an item move or delete, or a create): the part, or the whole
  // lesson, may be gone. The list is requested again as the part flows do: a part it no
  // longer holds leaves with the message and focus of R11-S11 and drops the selection of its
  // item, a lesson gone shows the not-found state (R1-S38, R1-S39, R2-S27, R3-S28). A first
  // load (`moveFocus` false) moves only focus on an element that leaves the page with the
  // part, or that is on the "Try again" of the list alert, which this read takes away
  // (R12-S11). When the selected item of that part has unsaved changes (or already shows the
  // gone state), the selection stays and the editor shows the gone state with focus on "Close
  // item", which then focuses the head the part leaves the focus to (M27). Resolves true when
  // the part has left the page.
  async function reloadPartsFor(
    partId: string,
    moveFocus = true,
  ): Promise<boolean> {
    // The not-found state: a late 404 of a list read asks for nothing (R9-S44).
    if (notFoundShown.current) return true
    const shown = parts
    partListReads.current++
    const result = await reloadParts()
    partListReads.current--
    if (result === 'gone' || notFoundShown.current) return true
    if (!mounted.current || !Array.isArray(result) || shown === undefined) {
      return false
    }
    // Read before the render that takes the alert away.
    const listButton = listRetry.current
    const onListRetry =
      listButton !== null && document.activeElement === listButton
    if (result.some((part) => part.id === partId)) {
      if (onListRetry) focusAfterListRetry(listButton)
      return false
    }
    // The part is still on screen, and so is what has the focus: it is looked at again once
    // the part has left (its head, its rows, its link in the tree). The order is the latest
    // one shown, since parts may have moved since this request started.
    const held = focusUnmoved(null) ? null : document.activeElement
    const latest = latestParts.current
    const order = latest?.some((part) => part.id === partId) ? latest : shown
    if (!keepGoneOfPart(partId)) {
      dropSelectionOf(partId)
      if (moveFocus) focusAfterGone(order, partId)
      else if (onListRetry) focusAfterListRetry(listButton)
      else if (held) focusAfterLeaving(held, order, partId, result)
    }
    setStatus({ kind: 'gone' })
    setSettled((count) => count + 1)
    return true
  }

  // A part that left on a first load takes the focus with it only when the focused element
  // left the page: then its neighbour takes it, or, behind the drawer, where the heads are
  // inert, the current lesson's link in the drawer (R1-S38).
  function focusAfterLeaving(
    held: Element,
    list: Part[],
    goneId: string,
    left: Part[],
  ) {
    // With several parts gone, only the last answer gets here: the neighbour is counted from
    // the part of the focused element, not from the part that answered.
    const holder = held.closest<HTMLElement>('[data-part-id], [data-tree-part]')
    const own = holder?.dataset.partId ?? holder?.dataset.treePart
    const from = own && !left.some((part) => part.id === own) ? own : goneId
    pendingFocus.set(() => {
      if (held.isConnected || focusMoved(null)) return
      if (drawerLive.current) currentLink.current?.focus()
      else {
        focusPartNear(
          list.map((part) => part.id),
          from,
        )
      }
    })
  }

  function onCreated(created: Part) {
    if (!mounted.current || notFoundShown.current) return
    // A part created now has no items: it is ready and empty, with no items request.
    items.placeEmpty(created.id)
    // A reload that started earlier must not bring the old list back.
    partsSeq.current++
    setParts((current) => {
      const next = [...(current ?? [])]
      next.splice(
        Math.max(0, Math.min(created.position - 1, next.length)),
        0,
        created,
      )
      return next
    })
    setStatus({ kind: 'created', title: created.title })
    setCreating(undefined)
  }

  function onRenamed(renamed: Part) {
    if (!mounted.current || notFoundShown.current) return
    partsSeq.current++
    reveal.markAction(renamed.id)
    setParts((current) =>
      current?.map((part) => (part.id === renamed.id ? renamed : part)),
    )
    setStatus({ kind: 'renamed', title: renamed.title })
    setRenaming(undefined)
  }

  // Delete answered 404 or rename answered 404: the part is already gone.
  function onPartGone(goneId: string, close: () => void, renamed = false) {
    if (!mounted.current || notFoundShown.current) return
    lock.current = 'reload'
    // An edited draft of the part is no row the delete answer takes: it shows the gone state
    // with its typed text (R17-S10).
    if (!renamed) {
      dropSelectionOf(goneId, true)
      // As after a delete that succeeded: what was typed into a saved item of the part goes
      // with it, so focus stays on a part head (web-content-items R33-S5).
      const draft = lastDraft.current
      if (draft?.partId === goneId && draft.itemId !== 'new') {
        lastDraft.current = undefined
      }
    }
    dropGone(goneId)
    // A rename takes no item away: an edited one keeps its text in the gone state, whose
    // focus replaces the head's (web-content-items R1-S42).
    if (renamed && !keepGoneOfPart(goneId)) {
      dropSelectionOf(goneId)
    }
    close()
    void reloadParts()
    void releaseLock('reload')
  }

  // The part that holds the selected item is leaving: `?item` goes, replacing the entry. The
  // address read is the latest one, since an answer may arrive after another choice. An item in
  // the gone state belongs to the part it was found gone in, although its row has gone.
  function dropSelectionOf(partId: string, keepEditedDraft = false) {
    const current = latestLocation.current
    const params = new URLSearchParams(current.search)
    const selected = params.get('item')
    if (selected === null) return
    if (
      selected === 'new' &&
      keepEditedDraft &&
      lastDraft.current?.itemId === 'new' &&
      lastDraft.current.unsaved
    ) {
      return
    }
    const kept = latestGone.current
    const holder =
      kept?.itemId === selected
        ? kept.partId
        : selected === 'new'
          ? (firstSave.current?.partId ?? lastDraft.current?.partId)
          : items.partOfItem(selected)
    if (holder !== partId) return
    params.delete('item')
    void navigate(
      { pathname: current.pathname, search: params.toString() },
      { replace: true, state: withoutMarker(current.state) },
    )
  }

  function onDeleted(deleted: Part) {
    if (!mounted.current || notFoundShown.current || parts === undefined) return
    dropSelectionOf(deleted.id)
    // What was typed into an item of this part goes with it, and focus goes to a part head.
    // The list loses the part before the address loses `?item`: without this the render in
    // between would take the gone state and its focus (web-content-items R33-S5).
    if (lastDraft.current?.partId === deleted.id) lastDraft.current = undefined
    lock.current = 'reload'
    focusAfterGone(parts, deleted.id)
    setParts(without(parts, deleted.id))
    setStatus({ kind: 'deleted', title: deleted.title })
    setDeleting(undefined)
    void reloadParts()
    void releaseLock('reload')
  }

  // The target is the part's index in the shown list plus or minus one, never its stored
  // position. Every part action is ignored until the reload that follows has answered.
  async function onMove(part: Part, direction: 'up' | 'down') {
    if (lock.current || items.busy() || parts === undefined) return
    // The part is the part of the last action from the press, before the request (R9-S36).
    reveal.markAction(part.id)
    lock.current = 'move'
    setStatus(undefined)
    setVisibilityAlert(undefined)
    const index = parts.findIndex((item) => item.id === part.id)
    let moved: Part | undefined
    let failure: unknown
    try {
      moved = await movePart(
        courseId,
        lessonId,
        part.id,
        index + 1 + (direction === 'up' ? -1 : 1),
      )
    } catch (caught) {
      failure = caught
    }
    if (!mounted.current) return
    if (notFoundShown.current) {
      lock.current = undefined
      return
    }
    const partGone = failure !== undefined && isNotFound(failure)
    if (partGone) {
      dropGone(part.id)
      setSettled((count) => count + 1)
    } else if (failure !== undefined) {
      setStatus({ kind: 'error' })
    }
    const result = await reloadParts()
    void releaseLock('move')
    if (!mounted.current || result === 'gone' || notFoundShown.current) return
    if (moved && Array.isArray(result)) {
      setStatus({
        kind: 'moved',
        title: moved.title,
        position: moved.position,
        total: result.length,
      })
    }
    if (!partGone) {
      // The pressed button, else the other one when the move disabled it.
      const other = direction === 'up' ? 'down' : 'up'
      pendingFocus.set(() => {
        const pressed = partButton(direction, part.id)
        if (focusMoved(pressed ?? null)) return
        ;(pressed && !pressed.disabled
          ? pressed
          : (partButton(other, part.id) ?? addButton.current)
        )?.focus()
      })
    }
    setSettled((count) => count + 1)
  }

  // The answer of a show or hide is a snapshot that may be older than what the page has read
  // since, so only `hidden` and `updatedAt` are taken from it, by id.
  function mergeVisibility(answered: Part[]) {
    // A list read that started earlier must not bring the old mark back.
    partsSeq.current++
    const byId = new Map(answered.map((part) => [part.id, part]))
    setParts((current) =>
      current?.map((item) => {
        const part = byId.get(item.id)
        return part
          ? { ...item, hidden: part.hidden, updatedAt: part.updatedAt }
          : item
      }),
    )
  }

  // After a refusal that a hidden part may have caused (web-content-structure R31): the parts
  // are read again, and only `hidden` and `updatedAt` are taken from the read, so nothing else
  // on the page changes. A list read or a show or hide answer of meanwhile is newer and wins.
  async function rereadVisibility() {
    await partsSettled()
    const seq = partsSeq.current
    let list: Part[]
    try {
      list = await listParts(courseId, lessonId)
    } catch {
      return
    }
    if (mounted.current && seq === partsSeq.current) mergeVisibility(list)
  }

  // Show all hidden parts (web-content-structure R29). It holds the page as a move does.
  async function onShowAll(button: HTMLButtonElement) {
    if (lock.current || items.busy()) return
    lock.current = 'move'
    setStatus(undefined)
    setVisibilityAlert(undefined)
    setShowingAll(true)
    let answer: Part[] | undefined
    let failure: unknown
    try {
      answer = await showAllParts(courseId, lessonId)
    } catch (caught) {
      failure = caught
    }
    if (!mounted.current || notFoundShown.current) {
      lock.current = undefined
      return
    }
    setShowingAll(false)
    // The button leaves with the last hidden part: the lesson's title takes the focus,
    // unless the teacher has moved it meanwhile.
    const focusTitle = () => {
      pendingFocus.set(() => {
        if (!focusMoved(button)) heading.current?.focus()
      })
      setSettled((count) => count + 1)
    }
    if (answer) {
      mergeVisibility(answer)
      setStatus({ kind: 'allShown' })
      focusTitle()
      void reloadParts()
      void releaseLock('move')
      return
    }
    if (isNotFound(failure)) {
      // The lesson is gone.
      lock.current = undefined
      showGone()
      return
    }
    // (A 401 shows nothing: the session-ended flow runs.)
    if (failure instanceof ApiError && failure.status === 401) {
      lock.current = undefined
      return
    }
    // The server may have applied the call, so the parts are read again.
    setStatus({ kind: 'error' })
    void reloadParts()
    await releaseLock('move')
    const read = await latestReload.current
    if (
      mounted.current &&
      Array.isArray(read) &&
      !(read as Part[]).some((part) => part.hidden)
    ) {
      focusTitle()
    }
  }

  // Show or hide one part (web-content-structure R28). It holds the page as a move does. The
  // pressed button keeps its place (R28-S11).
  async function onVisibility(part: Part) {
    if (lock.current || items.busy()) return
    reveal.markAction(part.id)
    // Not only the focused element: a click gives Safari's buttons no focus.
    const pressed = () => partButtons.get(`visibility:${part.id}`) ?? null
    reveal.holdPosition(pressed())
    setVisibilityPresses((count) => count + 1)
    lock.current = 'move'
    setStatus(undefined)
    setVisibilityAlert(undefined)
    // The status region is in the page before its text comes.
    setAnnouncement('')
    setVisibilityBusy(part.id)
    let answer: Part | undefined
    let failure: unknown
    try {
      answer = await setPartHidden(courseId, lessonId, part.id, !part.hidden)
    } catch (caught) {
      failure = caught
    }
    if (!mounted.current || notFoundShown.current) {
      lock.current = undefined
      return
    }
    setVisibilityBusy(undefined)
    if (answer) {
      const { id, hidden } = answer
      // Measured right before the change, however long the answer took.
      reveal.holdPosition(pressed())
      mergeVisibility([answer])
      // The title as the page shows it now: the answer's may be an older one.
      const title =
        latestParts.current?.find((item) => item.id === id)?.title ?? part.title
      setAnnouncement(
        t(hidden ? 'parts.visibility.hiddenDone' : 'parts.visibility.shown', {
          title,
        }),
      )
      void reloadParts()
    } else if (isNotFound(failure)) {
      // Not `onPartGone`: that drops what was typed into a saved item of the part.
      if (!(await reloadPartsFor(part.id))) {
        setVisibilityAlert({ partId: part.id, message: 'errors.generic' })
      }
    } else if (!(failure instanceof ApiError && failure.status === 401)) {
      // (A 401 shows nothing: the session-ended flow runs.) The server may have applied a
      // call that was not answered, so the parts are read again.
      setVisibilityAlert({
        partId: part.id,
        message:
          failure instanceof ApiError && failure.code === 'ITEM_IN_HOMEWORK'
            ? 'parts.visibility.inHomework'
            : 'errors.generic',
      })
      void reloadParts()
    }
    void releaseLock('move')
  }

  // An item request of any part holds the part actions as a part move holds the item ones.
  const moveLocked = () => lock.current === 'move' || items.busy()

  const lesson = lessons?.find((item) => item.id === lessonId)
  const notFound = gone || (lessons !== undefined && lesson === undefined)
  const loadError = lessonsFailed || partsFailed
  const title = notFound
    ? t('parts.pageTitleFallback')
    : (lesson?.title ?? linkState.title ?? t('parts.pageTitleFallback'))
  const loadedCourseTitle = course?.failed ? undefined : course?.title
  const courseName =
    loadedCourseTitle ??
    (course === undefined ? linkState.courseTitle : undefined) ??
    t('tree.course')
  // Until the first load has answered, the tree does not repeat "Course" under its label.
  const treeCourseName =
    course === undefined && linkState.courseTitle === undefined
      ? undefined
      : courseName
  const currentParts: TreeParts = partsFailed
    ? { status: 'error' }
    : parts
      ? { status: 'ok', parts }
      : { status: 'loading' }
  const tree = useLessonTree(courseId, lessonId, currentParts)
  const items = useItems(
    courseId,
    lessonId,
    parts,
    () => lock.current === 'move',
    (partId) => void reloadPartsFor(partId, false),
  )

  // The open lesson's tree row counts the rows the page shows, so no change site patches a
  // count. The item count needs the items of every part: until then the last one shown stays.
  // Parts kept from an earlier load under a load error are not rows the page shows.
  const loadedItemCount = parts?.reduce<number | undefined>((sum, part) => {
    const entry = items.of(part.id)
    return sum !== undefined && entry?.status === 'ready'
      ? sum + entry.items.length
      : undefined
  }, 0)
  const [shownItemCount, setShownItemCount] = useState<number>()
  if (
    lessons &&
    !partsFailed &&
    loadedItemCount !== undefined &&
    loadedItemCount !== shownItemCount
  ) {
    setShownItemCount(loadedItemCount)
  }
  // A row whose listed counts are missing has no line, whatever the page has loaded.
  const treeLessons = lessons?.map((entry) =>
    entry.id === lessonId &&
    entry.partCount !== undefined &&
    parts &&
    !partsFailed
      ? {
          ...entry,
          partCount: parts.length,
          itemCount: loadedItemCount ?? shownItemCount ?? entry.itemCount,
        }
      : entry,
  )

  // The selected item is `?item` and nothing else (R1-S15). Its state against the parts is
  // what the editor pane reads: found, loading, failed or unknown.
  const itemInAddress =
    new URLSearchParams(location.search).get('item') ?? undefined
  // The local draft of a type with no starting payload (web-content-items R15, design.md
  // decisions 1 and 2): held here, outside `useItems`, so it is no saved item. It is the open
  // item while the address is `?item=new`; `arrived` tells that the address has been `new`
  // since the pick, so a draft whose address went elsewhere (another row, the phone Back) is
  // dropped, and a pick that has not yet reached the address is not.
  const [pageDraft, setPageDraft] = useState<{
    partId: string
    type: string
    number: number
    arrived: boolean
    // The id of the item its first Save created, while the address is still `?item=new`: the
    // page selects that item in the same update that appends it, so no render shows `new` with
    // no draft (the unknown-id rule would drop it, R16-S4).
    created?: string
  }>()
  const draftCount = useRef(0)
  // The part list the draft lives in: a draft whose part left the list is dropped (the
  // question and the gone state of an edited one are task 4.1).
  if (pageDraft) {
    const partListed =
      parts === undefined || parts.some((part) => part.id === pageDraft.partId)
    if (!partListed || (pageDraft.arrived && itemInAddress !== 'new')) {
      setPageDraft(undefined)
    } else if (!pageDraft.arrived && itemInAddress === 'new') {
      setPageDraft({ ...pageDraft, arrived: true })
    }
  }
  if (selectMode) {
    if (itemInAddress !== undefined) {
      if (selectMode.cleared) {
        setSelectMode(undefined)
        setAnnouncement('')
      }
    } else if (!selectMode.cleared) {
      setSelectMode({ cleared: true })
    }
  }
  // The ticked items as the lesson lists them now, in outline order: one that left the list
  // or cannot be ticked is not counted. An item of a hidden part is treated as teacher-only.
  const selectedIds =
    parts?.flatMap((part) => {
      const entry = items.of(part.id)
      return entry?.status === 'ready' && !part.hidden
        ? entry.items
            .filter(
              (item) =>
                ticked.has(item.id) &&
                !item.teacherOnly &&
                catalogueRow(item.type)?.group !== 'material',
            )
            .map((item) => item.id)
        : []
    }) ?? []
  const nothingSelectable =
    parts?.every((part) => {
      const entry = items.of(part.id)
      return (
        entry?.status === 'ready' &&
        entry.items.every(
          (item) =>
            part.hidden ||
            item.teacherOnly ||
            catalogueRow(item.type)?.group === 'material',
        )
      )
    }) ?? false
  if (barMessage && barMessage.count !== selectedIds.length) {
    setBarMessage(undefined)
  }
  const countText = t('homeworkSelect.count', { count: selectedIds.length })
  // The mode says the number ticked in the page's hidden status region, on entering and on
  // each change. It comes a moment later: the region is in the page before its text.
  useEffect(() => {
    if (!selecting) return
    const timer = window.setTimeout(() => setAnnouncement(countText), 100)
    return () => window.clearTimeout(timer)
  }, [selecting, countText])

  // The selected item: `?item`, and the created item while the address still reads `new`.
  const selectedItemId =
    itemInAddress === 'new' && pageDraft?.created !== undefined
      ? pageDraft.created
      : itemInAddress
  const draftSelected =
    pageDraft !== undefined &&
    pageDraft.created === undefined &&
    itemInAddress === 'new'
  // The form of a created item keeps the key of its draft, so it is not remounted (R16-S12).
  const [adopted, setAdopted] = useState<{ id: string; key: string }>()
  if (adopted && adopted.id !== selectedItemId) setAdopted(undefined)
  const contentLang = course?.language ?? i18n.resolvedLanguage ?? i18n.language
  // The synthetic item `useItemDraft` is given for the draft: no title and the type's
  // `draftPayload`, so "unsaved" is a comparison with that start (decision 1).
  const draftType = pageDraft?.type
  const draftItem = useMemo<Item | undefined>(() => {
    if (draftType === undefined) return undefined
    const payload = entryFor(draftType, itemTypes)?.draftPayload?.(contentLang)
    if (payload === undefined) return undefined
    return {
      id: 'new',
      type: draftType,
      title: null,
      payload,
      position: 0,
      version: 0,
      teacherOnly: false,
      hint: null,
      maxAttempts: null,
      createdAt: '',
      updatedAt: '',
    }
  }, [draftType, itemTypes, contentLang])
  // `new` is found only while a draft exists; with none it is an unknown id like any other
  // (R1-S41).
  const selection =
    selectedItemId === undefined || draftSelected
      ? undefined
      : items.resolve(selectedItemId)
  // The selected item no longer exists (design.md decision 5; M15, M27, M33): the editor shows
  // the gone state with "Close item", the typed text kept. `shown` is the item as the editor
  // last showed it, for the head and the draft once no part lists it. `close` is what "Close
  // item" does: 'path' (a Save, "Save again" or the list after a 409 found it gone, the row
  // still listed) runs the gone path of R3-S13; 'row' and 'part' (the page's own gone path
  // already showed the alert, removed the row or the part and requested the list) only clear
  // the selection and `?item` and focus the neighbour row or part head (R8-S20).
  // Cleared when the selection changes.
  const [goneItem, setGoneItem] = useState<{
    itemId: string
    partId: string
    shown: ShownItem
    close: 'path' | 'row' | 'part'
  }>()
  if (goneItem && goneItem.itemId !== selectedItemId) {
    setGoneItem(undefined)
  }
  const openGone = goneItem?.itemId === selectedItemId ? goneItem : undefined
  // The draft of the selected item: kept while the item reloads, dropped when the selection
  // changes (design.md decision 2); kept in the gone state while no part lists the item.
  const openItem = draftSelected
    ? draftItem
    : selection?.kind === 'found'
      ? selection.item
      : openGone?.shown.item
  const itemDraft = useItemDraft(
    selectedItemId,
    openItem,
    (item) =>
      entryFor(item.type, itemTypes)?.normalisePayload?.(item.payload) ??
      item.payload,
  )
  // Whether the item takes a limit of attempts, asked of its saved and its edited payload.
  const takesLimit = (payload: unknown) =>
    openItem === undefined ||
    (entryFor(openItem.type, itemTypes)?.attemptsApply?.(payload) ?? true)
  const storedTakesNone = !takesLimit(openItem?.payload)
  const limitHidden =
    storedTakesNone || (!!itemDraft && !takesLimit(itemDraft.payload))
  // The number of attempts and the hint typed for the same item, apart from its draft.
  const itemSettings = useItemSettings(selectedItemId, openItem, {
    hidden: limitHidden,
    stored: storedTakesNone,
  })
  // The item whose settings are being saved, and the run of that save, `left` as `saveRun`'s.
  const [savingSettings, setSavingSettings] = useState<string>()
  const settingsRun = useRef<{ itemId: string; left: boolean }>(undefined)
  const limitField = useRef<HTMLSelectElement>(null)
  const hintField = useRef<HTMLTextAreaElement>(null)
  // The messages under the settings fields (i18n keys) and the focus of their form, the item
  // whose messages they are, and the item whose note reads "Saved". Both go with the selection.
  const settingsFields = useFieldErrors<SettingsField>([
    { key: 'maxAttempts', backend: 'maxAttempts', ref: limitField },
    { key: 'hint', backend: 'text', ref: hintField },
  ])
  const [settingsErrorsOf, setSettingsErrorsOf] = useState<string>()
  if (settingsErrorsOf && settingsErrorsOf !== selectedItemId) {
    setSettingsErrorsOf(undefined)
  }
  const [settingsSaved, setSettingsSaved] = useState<string>()
  if (settingsSaved && settingsSaved !== selectedItemId) {
    setSettingsSaved(undefined)
  }
  // A message about a field that is not on the page cannot be acted on: the limit's goes with
  // the hidden limit, and does not return with it (web-item-test R7).
  if (limitHidden && settingsFields.errors.maxAttempts !== undefined) {
    settingsFields.clear('maxAttempts')
  }
  // What follows a save once its answers have rendered: whether a field is unsaved then.
  const afterSettings = usePendingFocus()
  // The times the draft was set back to the saved version: the preview then shows it at once
  // (design.md decision 7).
  const [draftResets, setDraftResets] = useState(0)
  // The editor's focused control while the pane is mounted anew by the window crossing
  // 64rem (`useHeldFocus`). The new pane reads it before this empties it.
  const heldFocus = useRef<HeldFocus>(undefined)
  useLayoutEffect(() => {
    heldFocus.current = undefined
  })
  // The draft, the gone state and the parts as last rendered, for answers that arrive later.
  const latestDraft = useRef(itemDraft)
  const latestSettings = useRef(itemSettings)
  const latestGone = useRef(openGone)
  const latestParts = useRef(parts)
  const latestLimitHidden = useRef(limitHidden)
  useLayoutEffect(() => {
    latestLimitHidden.current = limitHidden
    latestDraft.current = itemDraft
    latestSettings.current = itemSettings
    latestGone.current = openGone
    latestParts.current = parts
  })

  // An id found in no part is dropped, replacing the entry, once every part has answered;
  // while a part loads or failed it may belong to that part, so it stays (R1-S17, R1-S30).
  // This also clears the id of a part deleted before its items answered (the holder of the
  // id was unknown then, R1-S34).
  // The reveal rule of the part heads (R9-S16 to R9-S29): S is the part of the selected item.
  const hiddenIds = parts
    ?.filter((part) => part.hidden)
    .map((part) => part.id)
    .sort()
  const reveal = useRevealedParts({
    wide,
    layoutState: `${visibilityPresses} ${hiddenIds?.join()}`,
    selectedItemId,
    selectedPartId:
      selection?.kind === 'found'
        ? selection.partId
        : draftSelected
          ? pageDraft.partId
          : undefined,
  })

  // An item in the gone state keeps its id although no part lists it (M27).
  const unknownSelection =
    selection?.kind === 'unknown' && openGone === undefined

  // The item whose Save is in flight, and the run of that Save: `left` once the selection
  // changed while it ran, so its answer only updates or removes the row (R8-S35). The focus
  // restore of the editor form after a Save (the opt-in restore of `useFieldErrors`).
  const [savingItem, setSavingItem] = useState<string>()
  const saveRun = useRef<{ itemId: string; left: boolean }>(undefined)
  // The part of the draft whose first Save runs: a part found gone meanwhile takes that draft
  // to the gone state, typed or not, since its Save can never succeed (R16-S8).
  const firstSave = useRef<{ partId: string }>(undefined)
  useEffect(() => {
    const run = saveRun.current
    if (run && run.itemId !== selectedItemId) run.left = true
    const settings = settingsRun.current
    if (settings && settings.itemId !== selectedItemId) settings.left = true
  })
  const saveFocus = useFieldErrors<never>([])
  // The errors of the open item's last Save (design.md decision 4): cleared when the next Save
  // starts, on a confirmed Discard and when the selection changes (the draft goes then too).
  const [saveErrors, setSaveErrors] = useState<
    { itemId: string; errors: SaveErrors } | undefined
  >()
  if (saveErrors && saveErrors.itemId !== selectedItemId) {
    setSaveErrors(undefined)
  }
  // The version conflict of the open item's last Save (design.md decision 5): cleared when the
  // next Save starts, on a confirmed Discard or "Load saved version", and when the selection
  // changes. `conflictRun` is the conflict the list request after the 409 (or its "Try again")
  // answers for: once it is cleared, that answer only updates the rows.
  const [conflict, setConflict] = useState<
    { itemId: string; state: ConflictState } | undefined
  >()
  if (conflict && conflict.itemId !== selectedItemId) {
    setConflict(undefined)
  }
  const conflictRun = useRef<object>(undefined)
  // The call of the checkbox "Hidden from students" in flight, and the alert of the item
  // whose last one failed (it goes when the selection changes), both by item id.
  const [hiding, setHiding] = useState<{
    itemId: string
    requested: boolean
  }>()
  const [hideAlert, setHideAlert] = useState<{
    itemId: string
    message: 'items.hidden.inHomework' | 'errors.generic'
  }>()
  if (hideAlert && hideAlert.itemId !== selectedItemId) {
    setHideAlert(undefined)
  }
  const hideAlertId = useId()
  // The conflict banner's "Save again", the focus target after a "Try again" that loaded the
  // list (R8-S18).
  const saveAgain = useRef<HTMLButtonElement | null>(null)
  // The gone banner's "Close item", focused when the gone state appears (R8-S19).
  const closeItem = useRef<HTMLButtonElement | null>(null)
  const closeWaiting = useRef(false)
  // Focus after "Close item" of a part found gone: on a phone it waits for the outline.
  const closedFocus = useRef<() => void>(undefined)

  // The editor pane (64rem and wider): the item once found, "Loading…" while the id is
  // unresolved and a part loads, else the prompt (no id, an unknown id, a part failed).
  const foundPart =
    selection?.kind === 'found'
      ? parts?.find((part) => part.id === selection.partId)
      : undefined
  const draftPart = draftSelected
    ? parts?.find((part) => part.id === pageDraft.partId)
    : undefined
  const draftRows = draftPart ? items.of(draftPart.id) : undefined
  const settingsView: EditorSettings | undefined = itemSettings && {
    maxAttempts: itemSettings.maxAttempts,
    hint: itemSettings.hint,
    storedMaxAttempts: itemSettings.base.maxAttempts,
    hidden: limitHidden,
    onMaxAttempts: (maxAttempts) => {
      setSettingsSaved(undefined)
      itemSettings.setMaxAttempts(maxAttempts)
    },
    onHint: (hint) => {
      setSettingsSaved(undefined)
      itemSettings.setHint(hint)
    },
    saving: savingSettings === itemSettings.itemId,
    note: itemSettings.unsaved
      ? 'unsaved'
      : settingsSaved === itemSettings.itemId
        ? 'saved'
        : undefined,
    errors:
      settingsErrorsOf === itemSettings.itemId ? settingsFields.errors : {},
    limitRef: limitField,
    hintRef: hintField,
  }
  const editorView: EditorView =
    draftSelected && draftPart && draftItem && itemDraft
      ? {
          kind: 'item',
          item: draftItem,
          partTitle: draftPart.title,
          position:
            (draftRows?.status === 'ready' ? draftRows.items.length : 0) + 1,
          total:
            (draftRows?.status === 'ready' ? draftRows.items.length : 0) + 1,
          lang: contentLang,
          draft: itemDraft,
          resets: draftResets,
          draftNumber: pageDraft.number,
          saving: savingItem === 'new',
          errors: saveErrors?.itemId === 'new' ? saveErrors.errors : undefined,
        }
      : selection?.kind === 'found' && foundPart && itemDraft && settingsView
        ? {
            kind: 'item',
            settings: settingsView,
            item: selection.item,
            partTitle: foundPart.title,
            position: selection.index + 1,
            total: selection.count,
            // The content is in the course's language; the UI language stands in only when the
            // course request failed.
            lang: course?.language ?? i18n.resolvedLanguage ?? i18n.language,
            draft: itemDraft,
            saving: savingItem === selection.item.id,
            hiding:
              hiding?.itemId === selection.item.id
                ? hiding.requested
                : undefined,
            hidingAlertId:
              hideAlert?.itemId === selection.item.id ? hideAlertId : undefined,
            formKey:
              adopted?.id === selection.item.id ? adopted.key : undefined,
            errors:
              saveErrors?.itemId === selection.item.id
                ? saveErrors.errors
                : undefined,
            conflict:
              openGone === undefined && conflict?.itemId === selection.item.id
                ? conflict.state
                : undefined,
            gone: openGone !== undefined,
            resets: draftResets,
          }
        : openGone && itemDraft && settingsView
          ? {
              kind: 'item',
              ...openGone.shown,
              ...(openGone.shown.draftNumber === undefined
                ? { draftNumber: undefined, settings: settingsView }
                : { draftNumber: openGone.shown.draftNumber }),
              lang: course?.language ?? i18n.resolvedLanguage ?? i18n.language,
              draft: itemDraft,
              gone: true,
              resets: draftResets,
            }
          : selection?.kind === 'loading' && !loadError && !notFound
            ? { kind: 'loading' }
            : { kind: 'prompt' }
  // The two skip links (R14): only while the pane shows an item's head.
  const showSkipLinks = wide && editorView.kind === 'item'
  const skipLinkFirst = showSkipLinks ? (
    <SkipLink targetId={EDITOR_HEADING_ID} />
  ) : undefined
  const skipLinkSecond = showSkipLinks ? (
    <SkipLink targetId={EDITOR_HEADING_ID} edge="end" />
  ) : undefined
  // The item as the editor last showed it: what the gone state keeps showing.
  const lastShown = useRef<ShownItem>(undefined)
  useLayoutEffect(() => {
    if (editorView.kind !== 'item') return
    const { item, partTitle, position, total, draftNumber } = editorView
    lastShown.current = {
      item,
      // An item of this page always stands in a part.
      partTitle: partTitle ?? '',
      position,
      total,
      draftNumber,
    }
  })
  // The unsaved state of the last draft shown for the item open, and the part it was found in:
  // a list answer that no longer holds the item shows no draft (the hook has no item then), so
  // this is what tells that typed text is about to be dropped (M27, M33).
  const lastDraft = useRef<{
    itemId: string
    unsaved: boolean
    partId?: string
  }>(undefined)
  useLayoutEffect(() => {
    if (itemDraft) {
      lastDraft.current = {
        itemId: itemDraft.itemId,
        unsaved: itemDraft.unsaved || itemSettings?.unsaved === true,
        partId:
          selection?.kind === 'found'
            ? selection.partId
            : draftSelected
              ? pageDraft.partId
              : undefined,
      }
    } else if (lastDraft.current?.itemId !== selectedItemId) {
      lastDraft.current = undefined
    }
  })

  // The rows of the open item's part and the parts, as last shown while the item was found:
  // "Close item" picks the nearest row or part still there from them, since a list answer may
  // have taken several away (R1-S43).
  const lastOrder = useRef<{
    itemId: string
    rows: string[]
    parts: string[]
  }>(undefined)
  useLayoutEffect(() => {
    const holder = draftSelected ? draftPart : foundPart
    if (selectedItemId === undefined || holder === undefined) return
    const listed = items.of(holder.id)
    const rows =
      listed?.status === 'ready' ? listed.items.map((row) => row.id) : []
    if (draftSelected) rows.push(selectedItemId)
    lastOrder.current = {
      itemId: selectedItemId,
      rows,
      parts: (parts ?? []).map((part) => part.id),
    }
  })

  // Where focus goes once the dialog is gone, or a kept row leaves: the next row of the part,
  // else the previous, else its "Add item" (R3-S17 to R3-S19, R3-S21). Taken by an effect as
  // soon as the outline is shown.
  // `retry`: the load error hides the outline, so its "Try again" takes the focus.
  // `status`: a move's status follows, and its effect below does the scrolling.
  const deleteFocus = useRef<{
    partId: string
    neighbour?: string
    retry?: boolean
    status?: boolean
  }>(undefined)

  // A gone state entered with its row kept ('path') and left by any way other than "Close
  // item" (another row, a guarded link, the back control): the part's list is requested again
  // under the item guard, so the row of the gone item goes and does not reopen as saved (its
  // 404 lets the part leave as R3-S28 says). A request that holds the page skips it.
  const keptRow = useRef<{ itemId: string; partId: string }>(undefined)
  // The kept row "Close item" removes through the delete path: the effect below must not
  // request its part's list again, which on a slow commit of the new address would run after
  // that path and drop its alert.
  const closedRow = useRef<string>(undefined)
  useEffect(() => {
    const kept = keptRow.current
    if (kept && kept.itemId !== selectedItemId) {
      keptRow.current = undefined
      const closed = closedRow.current === kept.itemId
      if (closed) closedRow.current = undefined
      const release = closed ? undefined : items.hold()
      if (release) {
        // The focused row of the gone item may go with the list: the next row, else the
        // previous, else "Add item" then takes the focus (as R3-S13).
        const rows = items.of(kept.partId)
        const list = rows?.status === 'ready' ? rows.items : []
        const at = list.findIndex((entry) => entry.id === kept.itemId)
        const neighbour = list[at + 1]?.id ?? list[at - 1]?.id
        const reloading = items.reload(kept.partId)
        void (async () => {
          // The effects of this commit (the phone outline focuses the row) have run by now.
          await Promise.resolve()
          const active = document.activeElement
          const focusedRow =
            active instanceof HTMLElement &&
            active.dataset.itemId === kept.itemId
              ? active
              : undefined
          const reloaded = await reloading
          if (focusedRow && mounted.current) {
            // Once the list is shown: the row that went took the focus with it.
            pendingFocus.set(() => {
              const now = document.activeElement
              if (focusedRow.isConnected) return
              if (now !== null && now !== document.body) return
              deleteFocus.current = { partId: kept.partId, neighbour }
            })
            setSettled((count) => count + 1)
          }
          if (reloaded === 'notFound' && mounted.current) {
            await reloadPartsFor(kept.partId)
          }
          release()
        })()
      }
    }
    if (openGone?.close === 'path') {
      keptRow.current = { itemId: openGone.itemId, partId: openGone.partId }
    }
  })

  // The one open item picker (one at a time, R2-S12; locked while a create runs, R2-S23).
  const pickers = useItemPicker()

  // An entry of the picker was pressed: the create runs under the one item guard (any other
  // request holds it, and the press is ignored), with the panel locked and busy. The payload
  // is the registry entry's `initialPayload` for the content language (the theory placeholder
  // is in the UI language and is stored as data). On success the item is the last of its
  // part and is selected (the new item wins over a row chosen meanwhile, R2-S26), unless the
  // item open then has unsaved changes (also in the gone state): it stays open with its draft
  // and focus where it was, and the new item is only placed and announced (M26). On failure
  // the panel stays with its banner and focus returns to the pressed entry. A 404 reloads the
  // parts list under the guard; a part gone leaves with its picker (R2-S27).
  // A pick of a type with no starting payload (R15-S1, R15-S4, R15-S5): at the part's limit of
  // loaded items the panel shows the limit banner at once and focus stays on the pressed entry;
  // else the panel closes and the draft replaces any draft before it (an edited one was asked
  // about by "Add item"), the address becomes `?item=new` (replacing the entry from 64rem,
  // pushing one with the marker below it) and the Title field takes focus. No request is sent
  // and nothing is announced.
  function openDraft(partId: string, type: string, entry: HTMLButtonElement) {
    const loaded = items.of(partId)
    if (loaded?.status === 'ready' && loaded.items.length >= ITEM_LIMIT) {
      pickers.fail(messageForCode('ITEM_LIMIT_REACHED'))
      pendingFocus.set(() => entry.focus())
      setSettled((count) => count + 1)
      return
    }
    draftCount.current += 1
    // A fresh draft starts with no errors of an earlier draft's Save (R15).
    setSaveErrors(undefined)
    endConflict()
    setPageDraft({
      partId,
      type,
      number: draftCount.current,
      arrived: itemInAddress === 'new',
    })
    setMoveFailedFor(undefined)
    reveal.markAction(partId)
    pickers.finish()
    focusItem.current = {
      id: 'new',
      on:
        entryFor(type, itemTypes)?.draftFocus === 'editor' ? 'editor' : 'title',
    }
    const params = new URLSearchParams(location.search)
    params.set('item', 'new')
    if (wide) {
      void navigate(
        { pathname: location.pathname, search: params.toString() },
        { replace: true, state: withoutMarker(location.state) },
      )
    } else {
      void navigate(
        { pathname: location.pathname, search: params.toString() },
        {
          state: itemEntryState,
        },
      )
    }
  }

  async function pickType(
    partId: string,
    type: string,
    entry: HTMLButtonElement,
  ) {
    const typeEntry = entryFor(type, itemTypes)
    if (!typeEntry) return
    const starting = typeEntry.initialPayload(contentLang)
    // A type with no valid starting payload opens a local draft instead of a create (R2-S29):
    // no guard is held and no request is sent, and the page never posts a `null` payload.
    if (starting === null) {
      // The ready-type pick is ignored while a request holds the page (items.hold below).
      if (moveLocked()) return
      // The open item has unsaved changes (the picker was opened before they were typed):
      // the picker closes and the question comes first (D27, R8-S10); "Keep editing" returns
      // to that part's "Add item".
      const loaded = items.of(partId)
      const atLimit =
        loaded?.status === 'ready' && loaded.items.length >= ITEM_LIMIT
      if (openItemChanged && !atLimit) {
        pickers.finish()
        ask(
          () => latestActions.current?.openDraftDiscarding(partId, type, entry),
          addItems.get(partId) ?? null,
        )
        return
      }
      openDraft(partId, type, entry)
      return
    }
    const release = items.hold()
    if (!release) return
    pickers.begin(type)
    setAnnouncement('')
    let created: Item | undefined
    let failure: unknown
    try {
      created = await createItem(courseId, lessonId, partId, type, starting)
    } catch (caught) {
      failure = caught
    }
    if (notFoundShown.current) {
      release()
      return
    }
    const partLeft =
      created === undefined && isNotFound(failure) && mounted.current
        ? await reloadPartsFor(partId)
        : false
    release()
    if (!mounted.current) return
    if (partLeft) {
      pickers.finish()
      return
    }
    if (created === undefined) {
      pickers.fail(
        failure instanceof ApiError && failure.code === 'ITEM_LIMIT_REACHED'
          ? messageForCode(failure.code)
          : t('errors.generic'),
      )
      pendingFocus.set(() => entry.focus())
      setSettled((count) => count + 1)
      return
    }
    items.append(partId, created)
    // The part is the part of the last action (R9-S24).
    reveal.markAction(partId)
    pickers.finish()
    setAnnouncement(t('items.created'))
    if (openItemUnsaved()) return
    const params = new URLSearchParams(location.search)
    params.set('item', created.id)
    focusItem.current = { id: created.id, on: 'title' }
    if (wide) {
      void navigate(
        { pathname: location.pathname, search: params.toString() },
        {
          replace: true,
          state: withoutMarker(latestLocation.current.state),
        },
      )
    } else {
      void navigate(
        { pathname: location.pathname, search: params.toString() },
        {
          state: itemEntryState,
        },
      )
    }
  }

  // The item whose last move failed: its alert shows under the editor head (M4, R3-S11).
  const [moveFailedFor, setMoveFailedFor] = useState<string>()
  // The editor head's "Up" and "Down", to give them focus after a move.
  const [headButtons] = useState(() => new Map<string, HTMLButtonElement>())

  // An item the backend no longer has, found by its own request or by a list read for it:
  // the row and the selection go at once; the list follows and keeps the notice. The
  // selection and the focus go only while the gone item is still the selected one: a row
  // chosen while the request ran stays selected (R3-S29). `neighbour`: the row that takes the
  // focus. Answers true when the editor keeps the typed text in the gone state.
  function takeGoneItem(
    partId: string,
    itemId: string,
    neighbour: string | undefined,
  ): boolean {
    const current = latestLocation.current
    const params = new URLSearchParams(current.search)
    const selected = params.get('item') === itemId
    // On a phone back on the outline the gone row holds the focus (R3-S30).
    const active = document.activeElement
    const rowFocused =
      active instanceof HTMLElement && active.dataset.itemId === itemId
    // Unsaved changes: the editor (on a phone the editor view) stays in the gone state with
    // `?item` kept; "Close item" then clears it and focuses the neighbour (R3-S13, R3-S23).
    const keptGone = selected && keepsGone(itemId)
    items.remove(partId, itemId)
    if (keptGone) {
      enterGone(itemId, partId, 'row')
      return true
    }
    // The focus waits for the outline (a phone shows it once the address is replaced).
    if (selected || rowFocused) deleteFocus.current = { partId, neighbour }
    if (selected) {
      params.delete('item')
      void navigate(
        { pathname: current.pathname, search: params.toString() },
        { replace: true, state: withoutMarker(current.state) },
      )
    }
    return false
  }

  // "Up" or "Down" of the editor head. The target is the item's index in the shown list plus
  // or minus one, never its stored position. The request and the list reload that follows run
  // under the one item guard, so every other item or part request is ignored until the list
  // has answered. The part is the part of the last action from the press (R9-S25).
  async function onMoveItem(direction: 'up' | 'down') {
    if (selection?.kind !== 'found') return
    const { partId, item, index, count } = selection
    const release = items.hold()
    if (!release) return
    reveal.markAction(partId)
    setMoveFailedFor(undefined)
    setHideAlert(undefined)
    setAnnouncement('')
    const shown = items.of(partId)
    const rows = shown?.status === 'ready' ? shown.items : []
    let moved: Item | undefined
    let failure: unknown
    try {
      moved = await moveItem(
        courseId,
        lessonId,
        partId,
        item.id,
        index + 1 + (direction === 'up' ? -1 : 1),
      )
    } catch (caught) {
      failure = caught
    }
    if (!mounted.current) return
    if (notFoundShown.current) {
      release()
      return
    }
    const itemGone = failure !== undefined && isNotFound(failure)
    // The row that takes the focus the gone item leaves: the next, else the previous.
    const neighbour = rows[index + 1]?.id ?? rows[index - 1]?.id
    // The editor shows the gone state, with focus on "Close item".
    let keptGone = false
    if (itemGone) {
      keptGone = takeGoneItem(partId, item.id, neighbour)
    } else if (failure !== undefined) {
      setMoveFailedFor(item.id)
    }
    const reloaded = await items.reload(partId, itemGone)
    if (notFoundShown.current) {
      release()
      return
    }
    // The items answered 404: the part may be gone too (R3-S28).
    const partLeft =
      reloaded === 'notFound' && mounted.current
        ? await reloadPartsFor(partId)
        : false
    release()
    if (!mounted.current || partLeft || keptGone) return
    if (moved && reloaded === 'loaded') {
      setAnnouncement(
        t('items.moved', { position: moved.position, total: count }),
      )
    }
    const other = direction === 'up' ? 'down' : 'up'
    pendingFocus.set(() => {
      const active = document.activeElement
      if (
        active &&
        active !== document.body &&
        active !== headButtons.get(direction) &&
        active.isConnected
      ) {
        return
      }
      if (itemGone) return
      const pressed = headButtons.get(direction)
      const target =
        pressed && !pressed.disabled ? pressed : headButtons.get(other)
      ;(target ?? editorHeading.current)?.focus()
    })
    setSettled((count) => count + 1)
  }

  // The checkbox of the editor head, under the one item guard: with no guard nothing is sent
  // and the box keeps its state. The badges and the rows follow what the server confirmed,
  // not the press, and the page moves no focus unless the item is gone. After a network or
  // server failure the part's list is read under the same guard, to learn whether the change
  // happened. After a 404 the item is gone, as after a move. An item left meanwhile takes the
  // answer only in its row; once the page is left or the lesson is gone nothing is done.
  async function onHiddenChange(requested: boolean) {
    if (selection?.kind !== 'found') return
    const { partId, item } = selection
    const release = items.hold()
    if (!release) return
    // The rows as they are now: a gone item's neighbour is read from them.
    const shown = items.of(partId)
    const order =
      shown?.status === 'ready' ? shown.items.map((row) => row.id) : []
    setHiding({ itemId: item.id, requested })
    setHideAlert(undefined)
    setMoveFailedFor(undefined)
    // Emptied at the press, so the same sentence for another item is announced again.
    setAnnouncement('')
    setDrawerAnnouncement('')
    let answer: Item | undefined
    let failure: unknown
    try {
      answer = await setItemTeacherOnly(
        courseId,
        lessonId,
        partId,
        item.id,
        requested,
      )
    } catch (caught) {
      failure = caught
    }
    const over = () => !mounted.current || notFoundShown.current
    if (over()) {
      release()
      return
    }
    const status = failure instanceof ApiError ? failure.status : undefined
    let confirmed = answer !== undefined
    let alert: NonNullable<typeof hideAlert>['message'] | undefined
    if (answer) {
      items.replaceItem(partId, answer)
    } else if (
      failure instanceof ApiError &&
      failure.code === 'ITEM_IN_HOMEWORK'
    ) {
      alert = 'items.hidden.inHomework'
    } else if (status === 403) {
      alert = 'errors.generic'
    } else if (status === 404) {
      takeGoneItem(
        partId,
        item.id,
        nextSurviving(order, item.id, () => true),
      )
      setHiding(undefined)
      const reloaded = await items.reload(partId, true)
      // The items answered 404: the part may be gone too (R3-S28).
      if (reloaded === 'notFound' && mounted.current) {
        await reloadPartsFor(partId)
      }
      release()
      return
    } else if (status !== 401) {
      // (A 401 shows nothing: the session-ended flow runs.)
      const list = await items.relist(
        partId,
        (rows) => {
          if (notFoundShown.current) return false
          if (rows.some((row) => row.id === item.id)) return true
          takeGoneItem(
            partId,
            item.id,
            nextSurviving(order, item.id, (id) =>
              rows.some((row) => row.id === id),
            ),
          )
          return 'gone'
        },
        true,
      )
      if (over()) {
        release()
        return
      }
      if (Array.isArray(list)) {
        const listed = list.find((row) => row.id === item.id)
        confirmed = listed?.teacherOnly === requested
        if (listed && !confirmed) alert = 'errors.generic'
      } else if (list !== 'notFound' || !(await reloadPartsFor(partId))) {
        alert = 'errors.generic'
      }
    }
    release()
    if (!mounted.current) return
    setHiding(undefined)
    if (!isOpen(item.id)) return
    if (alert) setHideAlert({ itemId: item.id, message: alert })
    if (!confirmed) return
    const message = t(requested ? 'items.hidden.done' : 'items.hidden.undone')
    if (drawerLive.current) setDrawerAnnouncement(message)
    else setAnnouncement(message)
  }

  // The editor head's "Delete": the dialog's opener, and its focus fallback when the head was
  // rebuilt by a layout switch while the dialog was open.
  const deleteHead = useRef<HTMLButtonElement | null>(null)

  // "Delete" of the editor head opens the dialog; a running item or part request ignores it.
  function onDeleteItem() {
    if (selection?.kind !== 'found' || moveLocked()) return
    const part = parts?.find((entry) => entry.id === selection.partId)
    if (!part) return
    const { item } = selection
    setDeletingItem({
      itemId: item.id,
      partId: part.id,
      index: selection.index,
      heading: item.title?.trim()
        ? item.title
        : t(typeNames(entryFor(item.type, itemTypes)).full),
      total: selection.count,
      partTitle: part.title,
      opener: deleteHead.current,
    })
  }

  // Takes the one item guard for a delete of the open item, as a move does: undefined when an
  // item or part request already holds the page. The neighbour is read before the row goes.
  function startItemDelete(target: ItemTarget) {
    const release = items.hold()
    if (!release) return undefined
    reveal.markAction(target.partId)
    setMoveFailedFor(undefined)
    setAnnouncement('')
    const shown = items.of(target.partId)
    const rows = shown?.status === 'ready' ? shown.items : []
    const neighbour = rows[target.index + 1]?.id ?? rows[target.index - 1]?.id
    return { release, neighbour }
  }

  // What follows the answer that the open item is deleted or gone, under the guard taken by
  // `startItemDelete`: the row leaves, `?item` is replaced, the focus waits for the neighbour
  // row, the dialog closes and the part's items are requested again (on their 404 the parts
  // too, R3-S28). `itemGone`: the backend no longer had the item, so the alert of R3-S13
  // stays and no "Item deleted." is given (R3-S21).
  async function finishItemDelete(
    target: ItemTarget,
    neighbour: string | undefined,
    itemGone: boolean,
    release: () => void,
  ) {
    items.remove(target.partId, target.itemId, itemGone)
    // The editor's entry is replaced by the outline address: Back never reopens the item.
    const params = new URLSearchParams(location.search)
    params.delete('item')
    void navigate(
      { pathname: location.pathname, search: params.toString() },
      { replace: true, state: withoutMarker(location.state) },
    )
    if (!itemGone) setAnnouncement(t('items.deleted'))
    deleteFocus.current = { partId: target.partId, neighbour }
    setDeletingItem(undefined)
    const reloaded = await items.reload(target.partId, itemGone)
    // The items answered 404: the part may be gone too (R3-S28).
    if (reloaded === 'notFound' && mounted.current) {
      await reloadPartsFor(target.partId)
    }
    release()
  }

  // The confirm of the dialog. The request and the list reload that follows run under the one
  // item guard. A 404 is the item already gone (R3-S21): the same removal, with the alert of
  // R3-S13 and no "Item deleted." A failure throws back into the dialog, which stays open.
  // 'ignored': another request holds the page, nothing is sent and the dialog stays open.
  async function deleteOpenItem(
    target: NonNullable<typeof deletingItem>,
  ): Promise<'ignored' | void> {
    const started = startItemDelete(target)
    if (!started) return 'ignored'
    let itemGone = false
    try {
      await deleteItem(courseId, lessonId, target.partId, target.itemId)
    } catch (failure) {
      if (!isNotFound(failure)) {
        started.release()
        throw failure
      }
      itemGone = true
    }
    if (!mounted.current) return
    // The not-found state has closed the dialog: the late answer changes nothing.
    if (notFoundShown.current) {
      started.release()
      return
    }
    await finishItemDelete(target, started.neighbour, itemGone, started.release)
  }

  // The dialog's count answered 404: the item is gone (web-content-structure R15-S3, R15-S4).
  // The same path as a delete answered 404, with no `DELETE`. The dialog applies the answer
  // only while no delete of its own runs, and it opens only while no item or part request
  // runs, so the guard is free here; were it not, the answer is dropped.
  function openItemGone(target: NonNullable<typeof deletingItem>) {
    if (notFoundShown.current) return
    const started = startItemDelete(target)
    if (!started) return
    void finishItemDelete(target, started.neighbour, true, started.release)
  }

  // The editor head's "Move": the dialog's opener, and its focus fallback when the head was
  // rebuilt by a layout switch while the dialog was open.
  const moveHead = useRef<HTMLButtonElement | null>(null)

  // "Move" of the editor head: ignored while a part move or an item request runs and in the
  // gone state. With unsaved changes it asks first, then drops them and opens the dialog.
  function onMoveTo() {
    if (selection?.kind !== 'found' || moveLocked() || openGone) return
    leaveItem(() => latestActions.current?.openMove(), moveHead.current)
  }

  function openMove() {
    if (selection?.kind !== 'found' || moveLocked() || openGone) return
    if (itemDraft?.unsaved) dropDraft(itemDraft)
    dropSettings()
    const { item, partId } = selection
    // The status of the move before this one goes. The hidden region is in the page before
    // a move under the load error fills it.
    setStatus(undefined)
    setAnnouncement('')
    setMovingItem({
      itemId: item.id,
      partId,
      heading: item.title?.trim()
        ? item.title
        : t(typeNames(entryFor(item.type, itemTypes)).full),
      opener: moveHead.current,
    })
  }

  // The item the move dialog is about, at its index in the rows shown.
  function movingTarget(moving: NonNullable<typeof movingItem>): ItemTarget {
    const shown = items.of(moving.partId)
    const rows = shown?.status === 'ready' ? shown.items : []
    return {
      itemId: moving.itemId,
      partId: moving.partId,
      index: rows.findIndex((row) => row.id === moving.itemId),
    }
  }

  // The dialog's move. The request and the reloads that follow run under the one item guard.
  // A failure throws back into the dialog, which stays open.
  async function moveOpenItem(
    moving: NonNullable<typeof movingItem>,
    place: ChosenPlace,
  ) {
    const target = movingTarget(moving)
    const started = startItemDelete(target)
    if (!started) return
    let moved: Item
    try {
      moved = await moveItemToPart(
        { courseId, lessonId, partId: moving.partId },
        moving.itemId,
        place,
      )
    } catch (failure) {
      started.release()
      throw failure
    }
    if (!mounted.current) return
    // The not-found state has closed the dialog: the late answer changes nothing.
    if (notFoundShown.current) {
      started.release()
      return
    }
    // The latest render's: whether the target's items are shown is read at the answer.
    latestActions.current?.finishMove(target, place, moved, started)
  }

  // The dialog's item turned out to be gone: the dialog closes and the path of a delete
  // answered 404 follows (design.md decision 11).
  function moveItemGone(moving: NonNullable<typeof movingItem>) {
    const target = movingTarget(moving)
    const started = startItemDelete(target)
    setMovingItem(undefined)
    if (!started) return
    void finishItemDelete(target, started.neighbour, true, started.release)
  }

  // What follows the answer of a move (design.md decision 9). Inside the lesson, with the
  // target's items shown, the row changes parts in one update, so the item stays selected and
  // the dialog's close leaves focus on "Move". Else it leaves like a deleted one, with a
  // status in the outline. The items are then requested again, and the row of another lesson
  // of this list counts one more.
  function finishMove(
    source: ItemTarget,
    place: ChosenPlace,
    moved: Item,
    started: { release: () => void; neighbour?: string },
  ) {
    setMovingItem(undefined)
    const sameLesson = place.lessonId === lessonId
    if (sameLesson && items.of(place.partId)?.status === 'ready') {
      items.transfer(source.partId, place.partId, moved)
      reveal.markAction(place.partId)
      setAnnouncement(t('items.movedTo', { part: place.partTitle }))
      // No head is left after the browser's Back on a phone: the neighbour of the old place.
      if (!moveHead.current) {
        deleteFocus.current = {
          partId: source.partId,
          neighbour: started.neighbour,
        }
      }
    } else {
      // A row chosen while the move ran stays selected.
      const current = latestLocation.current
      const params = new URLSearchParams(current.search)
      const selected = params.get('item') === source.itemId
      items.remove(source.partId, source.itemId, false)
      // Under the load error the outline has no status place: the page's hidden status
      // says it.
      if (loadError) {
        setAnnouncement(
          sameLesson
            ? t('items.movedTo', { part: place.partTitle })
            : t('items.movedToLesson', { lesson: place.lessonTitle }),
        )
      } else {
        setMovedStatus(
          sameLesson
            ? { kind: 'itemMoved', title: place.partTitle }
            : {
                kind: 'itemMoved',
                title: place.lessonTitle,
                to:
                  `/teacher/courses/${encodeURIComponent(place.courseId)}` +
                  `/lessons/${encodeURIComponent(place.lessonId)}` +
                  `?item=${encodeURIComponent(moved.id)}`,
              },
        )
      }
      if (!sameLesson) {
        setLessons((list) =>
          list?.map((entry) =>
            entry.id === place.lessonId && entry.itemCount !== undefined
              ? { ...entry, itemCount: entry.itemCount + 1 }
              : entry,
          ),
        )
      }
      if (selected || loadError || !moveHead.current) {
        deleteFocus.current = {
          partId: source.partId,
          neighbour: started.neighbour,
          retry: loadError,
          status: !loadError,
        }
      }
      if (selected) {
        params.delete('item')
        void navigate(
          { pathname: current.pathname, search: params.toString() },
          { replace: true, state: withoutMarker(current.state) },
        )
      }
    }
    void reloadAfterMove(
      sameLesson ? [source.partId, place.partId] : [source.partId],
      started.release,
    )
  }

  // The items of these parts again; a failed read keeps the rows under its notice, a 404 reads
  // the parts too.
  async function reloadAfterMove(partIds: string[], release: () => void) {
    const answers = await Promise.all(partIds.map((id) => items.reload(id)))
    for (const [index, answer] of answers.entries()) {
      if (answer === 'notFound' && mounted.current) {
        await reloadPartsFor(partIds[index])
      }
    }
    release()
  }

  // A row was chosen: the id goes to the address, replacing the entry from 64rem (one entry
  // for the page's selection) and pushing below it (Back leaves the editor view). From 64rem
  // the page focuses the row itself, since Safari and Firefox on macOS do not focus a
  // clicked button (programmatic: a click shows no ring).
  // Another item while the open one has unsaved changes asks "Discard changes?" first, with
  // the row as the opener; the open item's own row asks nothing (R8-S22).
  function chooseItem(item: Item, row: HTMLButtonElement) {
    // On phones a row press during a create is ignored: the view stays on the outline, so a
    // failure shows its banner and focus there (R2-S26). From 64rem it only selects.
    if (!wide && pickers.busy) return
    if (item.id === selectedItemId) {
      selectItem(item, row)
      return
    }
    leaveItem(() => latestActions.current?.selectItem(item, row), row)
  }

  function selectItem(item: Item, row: HTMLButtonElement) {
    if (!wide && pickers.busy) return
    setMoveFailedFor(undefined)
    const params = new URLSearchParams(location.search)
    params.set('item', item.id)
    reveal.holdPosition(row)
    // Below 64rem the entry is marked, so the back button knows it may go back (R1-S25); a
    // replace keeps the entry's state without the marker (R1-S36, R20-S31). The editor view's
    // heading of this item takes focus once it is shown (R1-S37).
    if (!wide) focusItem.current = { id: item.id, on: 'heading' }
    void navigate(
      { pathname: location.pathname, search: params.toString() },
      wide
        ? { replace: true, state: withoutMarker(location.state) }
        : {
            // The frame moves no focus for a query change of the page's own (the heading
            // takes it below).
            state: itemEntryState,
          },
    )
    if (wide) row.focus({ preventScroll: true })
  }

  // The phone editor view: below 64rem an id in the address shows the editor in place of
  // the outline, unless the page itself failed (then the outline's error shows) or the id is
  // unknown (dropped at once, the outline shows).
  const editorShown =
    !wide &&
    selectedItemId !== undefined &&
    !notFound &&
    !loadError &&
    !unknownSelection

  // Read when a lesson rename answers, which may be after the width changed.
  const editorShownNow = useRef(false)
  useLayoutEffect(() => {
    editorShownNow.current = editorShown
  })

  // The back button: one entry back when this one carries the marker, else the outline
  // address replaces it (a deep link, or a choice made at 64rem and wider then narrowed).
  function backToOutline() {
    // A draft has no row to take focus back: the part's "Add item" does (R17-S7).
    if (draftSelected) deleteFocus.current = { partId: pageDraft.partId }
    if (hasMarker(location.state)) {
      void navigate(-1)
      return
    }
    const params = new URLSearchParams(location.search)
    params.delete('item')
    void navigate(
      { pathname: location.pathname, search: params.toString() },
      { replace: true, state: withoutMarker(location.state) },
    )
  }

  // Focus on the phone editor view: the heading after a tap, the row that was open after
  // the view went back to the outline (the back button and the browser's Back).
  const openId = useRef<string>(undefined)
  // The item that takes focus once it is shown: a created item on its Title input (R2-S14,
  // R2-S15), on phones a tapped row on its heading (R1-S37). The address and the item arrive
  // in renders of their own, after a closing picker or alert, so a flag would be cleared too
  // early (R1-S37); the id is cleared only once the item has taken focus.
  const focusItem = useRef<{ id: string; on: 'title' | 'editor' | 'heading' }>(
    undefined,
  )
  // The editor heading of `id` takes focus once it is shown.
  function focusHeadingOf(id: string) {
    focusItem.current = { id, on: 'heading' }
  }
  const editorHeading = useRef<HTMLHeadingElement>(null)
  // The Title input of the open item's form (pane or phone editor view).
  const titleInput = useRef<HTMLInputElement>(null)
  const wasSelecting = useRef(false)
  useEffect(() => {
    // Back or Forward ended select mode and the focused checkbox went with it: the heading
    // of the item now shown takes the focus.
    const ended = wasSelecting.current && !selecting
    wasSelecting.current = selecting
    // (WebKit focuses no pressed checkbox: the focus is then already on <main>.)
    if (ended && itemInAddress !== undefined && focusUnmoved(null)) {
      focusItem.current = { id: itemInAddress, on: 'heading' }
    }
    const target = focusItem.current
    if (
      target !== undefined &&
      target.id === selectedItemId &&
      editorView.kind === 'item' &&
      editorHeading.current
    ) {
      focusItem.current = undefined
      // A draft of an entry with `draftFocus` takes the first tabbable control of its Editor
      // (R15-S9); with none, as with no such field, the Title field.
      ;(
        (target.on === 'editor'
          ? firstEditorControl(titleInput.current)
          : null) ??
        (target.on !== 'heading' ? titleInput.current : null) ??
        editorHeading.current
      ).focus()
    }
    if (editorShown) {
      openId.current = selectedItemId
      return
    }
    const was = openId.current
    openId.current = undefined
    if (was === undefined || wide) return
    const row = Array.from(
      body.current?.querySelectorAll<HTMLElement>('[data-item-id]') ?? [],
    ).find((element) => element.dataset.itemId === was)
    row?.focus()
  })

  if (discarding && discarding.itemId !== selectedItemId) {
    setDiscarding(undefined)
  }
  // The dialog as last asked or rendered: a second press while it is open asks no second
  // question and keeps the first `proceed`.
  const discardingNow = useRef(discarding)
  useLayoutEffect(() => {
    discardingNow.current = discarding
  })
  // What a confirmed "Discard changes" does, run once the dialog has closed and handed focus
  // back to its opener, so the leave's own focus (the picker's entry, the outline's row) comes
  // after it.
  const confirmed = useRef<() => void>(undefined)
  // The functions of the latest render, for a leave confirmed after the address or the width
  // changed under the dialog.
  const latestActions = useRef<{
    enterSelect: typeof enterSelect
    selectItem: typeof selectItem
    backToOutline: typeof backToOutline
    openPickerDiscarding: typeof openPickerDiscarding
    leaveDraft: typeof leaveDraft
    openDraftDiscarding: typeof openDraftDiscarding
    openMove: typeof openMove
    finishMove: typeof finishMove
    openStartLive: typeof openStartLive
  }>(undefined)
  // Focus when the dialog's opener has left the page (the window crossed 64rem, so the pane
  // was rebuilt): the Title input, else the editor's heading, never <body> (R8-S11).
  const [editorFallback] = useState<RefObject<HTMLElement | null>>(() => ({
    get current() {
      return titleInput.current ?? editorHeading.current
    },
  }))
  // Asks "Discard changes?" about the open item: `proceed` runs once "Discard changes" is
  // confirmed; "Keep editing" and Escape return focus to `opener`, else to `editorFallback`
  // (R8-S11). Only a confirmed Discard or "Load saved version" focuses the Title input; a
  // confirmed leave puts focus where that leave does (M12). Also what the rail and the tree ask
  // through the guard (design.md decision 6).
  function ask(proceed: () => void, opener: HTMLElement | null) {
    const draft = itemDraft
    if (draft === undefined) {
      proceed()
      return
    }
    if (discardingNow.current) return
    const next = { itemId: draft.itemId, opener, proceed }
    discardingNow.current = next
    setDiscarding(next)
  }

  // Whether what the open item's two forms hold differs from what is saved.
  const openItemChanged =
    itemDraft?.unsaved === true || itemSettings?.unsaved === true

  // A guarded way out of the open item (a row press, "Add item", the phone back button): asks
  // while it has unsaved changes, also in the gone state (R8-S19), else leaves at once. Until a
  // Save answers 200 the changes stay unsaved, so a leave during a Save asks too (M25).
  // A draft counts as unsaved until its first Save answers 201 (R16-S11). Typed settings of
  // the item count as its changes do (R33-S1).
  const leaveGuarded = openItemChanged || savingItem === 'new'
  function leaveItem(proceed: () => void, opener: HTMLElement | null) {
    if (leaveGuarded) ask(proceed, opener)
    else proceed()
  }

  // The not-found state shows no typed text any more, so leaving it asks nothing (R9-S43).
  useLeaveGuardRegistration(leaveGuarded && !notFound, ask)

  const anyDialog = Boolean(
    creating ||
    renaming ||
    deleting ||
    creatingLesson ||
    renamingLesson ||
    deletingItem ||
    movingItem ||
    discarding ||
    startingLive ||
    (selecting && homeworkDialog),
  )
  useLayoutEffect(() => {
    dialogOpen.current = anyDialog
    notFoundShown.current = notFound
  })

  // Whether the item open now (the latest `?item`) has unsaved changes: a create answering 201
  // then leaves it open (R2-S26).
  function openItemUnsaved() {
    const selected = new URLSearchParams(latestLocation.current.search).get(
      'item',
    )
    return selected !== null && hasUnsaved(selected)
  }

  // As `openItemChanged`, for an answer that arrives later.
  function hasUnsaved(itemId: string) {
    const draft = latestDraft.current
    const settings = latestSettings.current
    return (
      (draft?.itemId === itemId && draft.unsaved) ||
      (settings?.itemId === itemId && settings.unsaved)
    )
  }

  // The typed settings are thrown away with their errors and the note "Saved".
  function dropSettings() {
    itemSettings?.drop()
    clearSettingsMarks()
  }

  // The open item's draft goes back to the saved version, with its errors and conflict banner;
  // the preview shows it at once.
  function dropDraft(draft: NonNullable<typeof itemDraft>) {
    draft.discard()
    setDraftResets((count) => count + 1)
    setSaveErrors(undefined)
    endConflict()
  }

  // "Add item" asked "Discard changes?" and it was confirmed: the draft goes and the picker
  // opens, so no dialog ever sits over an open picker (M24, R8-S23). A request that started
  // meanwhile holds the page, and nothing happens.
  function openPickerDiscarding(partId: string) {
    if (moveLocked()) return
    if (draftSelected) removeItemFromAddress()
    else {
      if (itemDraft) dropDraft(itemDraft)
      dropSettings()
    }
    pickers.propsFor(partId).onOpenChange(true)
  }

  // `?item` is removed by replacing the entry; the render rule drops an open draft once the
  // address has left `new`. On a phone the marker of the entry goes too.
  function removeItemFromAddress() {
    const params = new URLSearchParams(location.search)
    params.delete('item')
    void navigate(
      { pathname: location.pathname, search: params.toString() },
      { replace: true, state: withoutMarker(location.state) },
    )
  }

  // "Discard" of a draft, or its confirmation: the draft and its row go, the pane shows its
  // prompt (from 64rem, `?item` removed by replacing the entry) or the outline (on phones,
  // back one entry as the back button does), with focus on the part's "Add item" (R17-S1).
  function leaveDraft() {
    if (!draftSelected) return
    if (wide) {
      deleteFocus.current = { partId: pageDraft.partId }
      removeItemFromAddress()
    } else {
      backToOutline()
    }
  }

  // A pick of a draft type while the open item has unsaved changes asked "Discard changes?"
  // and it was confirmed: the open draft goes back to its start (a saved item leaves with the
  // selection) and the new draft opens (D27). A request that started meanwhile holds the page.
  function openDraftDiscarding(
    partId: string,
    type: string,
    entry: HTMLButtonElement,
  ) {
    if (moveLocked()) return
    // The part reached its limit while the question was open: nothing is dropped (D27); the
    // picker opens again with the limit banner.
    const loaded = items.of(partId)
    if (loaded?.status === 'ready' && loaded.items.length >= ITEM_LIMIT) {
      pickers.propsFor(partId).onOpenChange(true)
      pickers.fail(messageForCode('ITEM_LIMIT_REACHED'))
      return
    }
    if (draftSelected && itemDraft) dropDraft(itemDraft)
    openDraft(partId, type, entry)
  }
  // A head button that leaves the open item is ignored while a request holds the page, except
  // the Save of the open item, which the leave guard covers as it does a row press.
  const headPressIgnored = () =>
    lock.current === 'move' || (items.busy() && savingItem === undefined)

  function onSelect(opener: HTMLButtonElement) {
    if (headPressIgnored()) return
    leaveItem(() => latestActions.current?.enterSelect(), opener)
  }

  function onStartLive(opener: HTMLButtonElement) {
    if (headPressIgnored()) return
    leaveItem(() => latestActions.current?.openStartLive(opener), opener)
  }

  // The dialog leaves the page as it is, so unsaved work is dropped first: "Discard changes"
  // was confirmed (web-content-items R33 covers the typed settings).
  function openStartLive(opener: HTMLButtonElement) {
    if (leaveGuarded) {
      if (draftSelected) removeItemFromAddress()
      else {
        if (itemDraft) {
          // A Save still running counts as left: its answer only updates the row, which the
          // dropped draft then follows.
          const run = saveRun.current
          if (run?.itemId === itemDraft.itemId) run.left = true
          dropDraft(itemDraft)
        }
        dropSettings()
      }
    }
    setStartingLive({ opener })
  }

  function enterSelect() {
    setStatus(undefined)
    setMoveFailedFor(undefined)
    pickers.finish()
    setTicked(new Set())
    setBarMessage(undefined)
    setHomeworkDialog(undefined)
    setHomeworkDraft(EMPTY_HOMEWORK_DRAFT)
    setAnnouncement('')
    setSelectMode({ cleared: itemInAddress === undefined })
    if (itemInAddress !== undefined) removeItemFromAddress()
    pendingFocus.set(() => (firstCheckbox() ?? cancelSelect.current)?.focus())
  }

  function cancelSelection() {
    setSelectMode(undefined)
    setAnnouncement('')
    pendingFocus.set(() => selectButton.current?.focus())
  }

  function toggleTicked(itemId: string, checked: boolean) {
    setTicked((current) => {
      const next = new Set(current)
      if (checked) next.add(itemId)
      else next.delete(itemId)
      return next
    })
  }

  // The ticked items with their row names, for the dialog.
  function selectedItems() {
    const listed =
      parts?.flatMap((part) => {
        const entry = items.of(part.id)
        return entry?.status === 'ready' ? entry.items : []
      }) ?? []
    return selectedIds.flatMap((id) => {
      const item = listed.find((entry) => entry.id === id)
      if (!item) return []
      const { name, text } = rowParts(item, itemTypes, t)
      return [{ id, name: rowName(name, text) }]
    })
  }

  // A homework request answered 404: the parts' visibility and the items of every part are
  // requested again, the rows staying meanwhile; a part's own 404 reads the parts.
  function reloadAllItems() {
    void rereadVisibility()
    for (const part of parts ?? []) {
      void items.reload(part.id).then((answer) => {
        if (answer === 'notFound') void reloadPartsFor(part.id, false)
      })
    }
  }

  function onAddToHomework(event: MouseEvent<HTMLButtonElement>) {
    const count = selectedIds.length
    if (count === 0) setBarMessage({ kind: 'none', count })
    else if (count > ITEMS_PER_HOMEWORK) {
      setBarMessage({ kind: 'tooMany', count })
    } else setHomeworkDialog({ opener: event.currentTarget })
  }

  // Every item was added: the dialog and the mode end, and the page says what happened.
  function onHomeworkAdded(name: string, count: number) {
    setHomeworkDialog(undefined)
    setSelectMode(undefined)
    setAnnouncement('')
    setStatus({ kind: 'homework', name, count })
    pendingFocus.set(() => selectButton.current?.focus())
  }

  useLayoutEffect(() => {
    latestActions.current = {
      enterSelect,
      selectItem,
      backToOutline,
      openPickerDiscarding,
      leaveDraft,
      openDraftDiscarding,
      openMove,
      finishMove,
      openStartLive,
    }
  })

  // "Discard": asks first; "Discard changes" returns the form to the saved version and puts
  // focus on the Title input, sending nothing (R8-S10 to R8-S12).
  function onDiscard(opener: HTMLButtonElement) {
    const draft = itemDraft
    // A draft goes with no question when untouched (R17-S1), else after one (R17-S2).
    if (draftSelected) {
      if (!draft?.unsaved) leaveDraft()
      else ask(() => latestActions.current?.leaveDraft(), opener)
      return
    }
    if (!draft?.unsaved) return
    ask(() => {
      dropDraft(draft)
      pendingFocus.setOnScreen(() => editorFallback.current?.focus())
    }, opener)
  }

  // The conflict banner goes; a list request still running for it only updates the rows.
  function endConflict() {
    conflictRun.current = undefined
    setConflict(undefined)
  }

  // Whether `itemId` is the item open now (`?item` as last rendered).
  function isOpen(itemId: string) {
    return (
      new URLSearchParams(latestLocation.current.search).get('item') === itemId
    )
  }

  // The list request of a version conflict (design.md decision 5, M14), under the item guard
  // the caller holds: the part's list again, to learn the item's saved version. While the
  // conflict is still the open item's, a list that holds it places its rows (the head and the
  // row show the saved state), `base` becomes the listed item and the banner offers "Save
  // again" and "Load saved version"; a failed request keeps the banner with "Try again". When
  // the item was left or the conflict ended meanwhile (M25), the answer only updates the rows.
  // A list without the item, or a part answered 404, is the item gone: the gone state of
  // R8-S19, with the row kept until "Close item" (R8-S18). Resolves what the editor shows now,
  // or 'left' when the answer no longer acts.
  async function listAfterConflict(
    partId: string,
    run: { itemId: string; left: boolean },
    draft: NonNullable<typeof itemDraft>,
  ): Promise<'ready' | 'failed' | 'gone' | 'left'> {
    const token = {}
    conflictRun.current = token
    const acting = () =>
      !run.left && isOpen(run.itemId) && conflictRun.current === token
    const answer = await items.relist(
      partId,
      (list) => !acting() || list.some((entry) => entry.id === run.itemId),
    )
    if (!mounted.current || notFoundShown.current || !acting()) return 'left'
    const listed = Array.isArray(answer)
      ? answer.find((entry) => entry.id === run.itemId)
      : undefined
    if (listed) {
      draft.rebase(listed)
      setConflict({ itemId: run.itemId, state: 'ready' })
      return 'ready'
    }
    if (answer === 'failed' || answer === 'stale') {
      setConflict({ itemId: run.itemId, state: 'failed' })
      return 'failed'
    }
    enterGone(run.itemId, partId, 'path')
    return 'gone'
  }

  // "Try again" of the conflict banner: the list request again, under the item guard (ignored
  // while another item request runs). Focus, kept on "Try again" while it runs, moves to "Save
  // again" once the list holds the item, and to "Close item" when it no longer does (R8-S18).
  async function retryConflict() {
    if (selection?.kind !== 'found' || itemDraft === undefined) return
    const draft = itemDraft
    if (conflict?.itemId !== draft.itemId) return
    const { partId } = selection
    const release = items.hold()
    if (!release) return
    // WebKit leaves the page's `main` focused after a click on "Try again".
    const started = document.activeElement
    const run = { itemId: draft.itemId, left: false }
    saveRun.current = run
    setConflict({ itemId: run.itemId, state: 'retrying' })
    const shown = await listAfterConflict(partId, run, draft)
    release()
    if (saveRun.current === run) saveRun.current = undefined
    // The gone state puts focus on "Close item" itself.
    if (!mounted.current || shown === 'gone' || notFoundShown.current) return
    pendingFocus.set(() => {
      const active = document.activeElement
      if (active === null || active === document.body || active === started) {
        saveAgain.current?.focus()
      }
    })
    setSettled((count) => count + 1)
  }

  // "Load saved version" of the conflict banner: asks "Discard changes?" first, then shows the
  // listed item's title and payload with focus on the Title input (R8-S17). Ignored while the
  // list request runs, so the saved version is the listed one (R8-S15).
  function onLoadSaved(opener: HTMLButtonElement) {
    const draft = itemDraft
    if (!draft || items.busy() || conflict?.itemId !== draft.itemId) return
    const proceed = (fromEffect: boolean) => {
      dropDraft(draft)
      const focus = () => editorFallback.current?.focus()
      if (fromEffect) pendingFocus.setOnScreen(focus)
      else pendingFocus.set(focus)
    }
    // Nothing typed differs from the saved version: nothing is lost, so nothing is asked.
    if (!draft.unsaved) {
      proceed(false)
      return
    }
    ask(() => proceed(true), opener)
  }

  // Whether the open item `itemId` takes the gone state when it is found gone: it has unsaved
  // changes, typed settings included, or already shows that state (M27, M33).
  function keepsGone(itemId: string) {
    return (
      latestGone.current?.itemId === itemId ||
      hasUnsaved(itemId) ||
      (itemId === 'new' &&
        (firstSave.current !== undefined ||
          (lastDraft.current?.itemId === 'new' && lastDraft.current.unsaved)))
    )
  }

  // A part found gone holds the selected item that keeps the gone state: the editor shows it,
  // `?item` stays, and "Close item" then focuses the head of the nearest part left, else
  // "Add part" (R1-S39, R3-S28).
  function keepGoneOfPart(partId: string) {
    const selected = new URLSearchParams(latestLocation.current.search).get(
      'item',
    )
    if (selected === null || !keepsGone(selected)) return false
    const current = latestGone.current
    const holder =
      current?.itemId === selected
        ? current.partId
        : selected === 'new'
          ? (firstSave.current?.partId ?? lastDraft.current?.partId)
          : items.partOfItem(selected)
    if (holder !== partId) return false
    enterGone(selected, partId, 'part')
    return true
  }

  // The open item is gone (design.md decision 5): the editor shows the gone banner with "Close
  // item" and focuses it, unless focus is in an open dialog; the errors and the conflict go.
  function enterGone(
    itemId: string,
    partId: string,
    close: 'path' | 'row' | 'part',
    fromEffect = false,
  ) {
    const previous = latestGone.current
    const shown =
      lastShown.current?.item.id === itemId
        ? lastShown.current
        : previous?.itemId === itemId
          ? previous.shown
          : undefined
    if (shown === undefined) return
    setGoneItem({ itemId, partId, shown, close })
    setSaveErrors(undefined)
    setHideAlert(undefined)
    clearSettingsMarks()
    endConflict()
    // From an effect (a part found gone by a rename or a move) the banner is not rendered
    // yet: it takes the focus as it appears. A row gone (an own delete) waits for nothing.
    const focus = () => {
      if (document.activeElement?.closest('dialog[open]')) return
      if (closeItem.current) closeItem.current.focus()
      // An effect's call comes before the render that shows the banner. A row an own delete
      // or move took waits for nothing: that flow places the focus (`deleteFocus`).
      else if (close === 'part' || (fromEffect && !deleteFocus.current)) {
        closeWaiting.current = true
      }
    }
    // An effect's call runs in its own pass, while the dialog of an own delete is still open.
    if (fromEffect) pendingFocus.setOnScreen(focus)
    else pendingFocus.set(focus)
    setSettled((count) => count + 1)
  }

  useEffect(() => {
    if (!unknownSelection) return
    // A list answer (a retry, the reload after a move, a parts reload) that no longer holds
    // the open item with unsaved changes, or its part: the gone state keeps the typed text
    // (M27); "Close item" then only clears the selection. The part gone as well leaves focus
    // to the part heads.
    const kept = lastDraft.current
    if (
      kept?.unsaved &&
      kept.partId !== undefined &&
      kept.itemId === selectedItemId &&
      lastShown.current?.item.id === selectedItemId
    ) {
      const partListed = parts?.some((part) => part.id === kept.partId)
      enterGone(selectedItemId, kept.partId, partListed ? 'row' : 'part', true)
      return
    }
    const params = new URLSearchParams(location.search)
    params.delete('item')
    void navigate(
      { pathname: location.pathname, search: params.toString() },
      { replace: true, state: withoutMarker(location.state) },
    )
    // Runs when the id turns unknown; the address it reads is the one that made it so.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unknownSelection, selectedItemId])

  // "Close item" of the gone banner, with no "Discard changes?" (R8-S20). After a Save, "Save
  // again" or the list after a 409 found the item gone, it runs the gone path of R3-S13 under
  // the item guard (ignored while another item request runs): the alert, the row removed, the
  // selection and `?item` cleared by replacing the entry, the list requested again (on its 404
  // the part leaves, R3-S28) and focus on the neighbour row. After the page's own gone path,
  // which already did all that, or once the part has left the page, it only clears the
  // selection and `?item` and places the focus. The neighbour row or part is the nearest one
  // still listed now (R1-S43).
  function onCloseGone() {
    const current = openGone
    if (current === undefined) return
    const { itemId, partId } = current
    const order =
      lastOrder.current?.itemId === itemId ? lastOrder.current : undefined
    const partListed = parts?.some((part) => part.id === partId) ?? false
    const listed = items.of(partId)
    const rows = listed?.status === 'ready' ? listed.items : []
    const row = nextSurviving(order?.rows ?? [], itemId, (id) =>
      rows.some((entry) => entry.id === id),
    )
    if (current.close === 'path' && partListed) {
      const target = {
        itemId,
        partId,
        index: rows.findIndex((entry) => entry.id === itemId),
      }
      const started = startItemDelete(target)
      if (!started) return
      closedRow.current = itemId
      void finishItemDelete(target, row, true, started.release)
      return
    }
    // The part has left with its rows: its list is not read again, also when the gone state
    // of a Save was entered anew with the part.
    if (keptRow.current?.itemId === itemId) closedRow.current = itemId
    const params = new URLSearchParams(location.search)
    params.delete('item')
    void navigate(
      { pathname: location.pathname, search: params.toString() },
      { replace: true, state: withoutMarker(location.state) },
    )
    if (current.close !== 'part' && partListed) {
      deleteFocus.current = { partId, neighbour: row }
    } else {
      closedFocus.current = () => focusPartNear(order?.parts ?? [], partId)
    }
    setSettled((count) => count + 1)
  }

  // "Save" of the open item (design.md decision 3): one `PATCH` with the version the draft is
  // based on, the title as typed (`null` for an empty field) and the whole payload, under the
  // one item guard, so it sends nothing while another item request runs and every other item
  // request is ignored while it runs (R8-S7). While it runs "Save" is busy and "Discard"
  // disabled; the fields stay editable (R8-S6). On 200 the row and the head show the answer,
  // `base` becomes it, the draft too unless it changed meanwhile, and "Changes saved." is
  // announced; focus returns to "Save" unless the teacher moved it (R8-S5). A failure keeps the
  // draft unsaved and shows its errors (design.md decision 4): field errors at their controls
  // with focus on the first one (the form moves it), else the footer banner with focus back on
  // "Save" by the restore; a 401 shows nothing (the session-ended flow runs). A 409
  // `VERSION_CONFLICT` keeps the guard for the part's list request and shows the conflict banner
  // (design.md decision 5), and a 404 `NOT_FOUND` the gone state with focus on "Close item"
  // (R8-S19). When the item was left while the Save ran, a 200 only updates its row, a 404
  // removes it (R8-S38) and any other failure is dropped (R8-S35). `fromBanner`: "Save again"
  // of the conflict banner, which leaves with the banner as the Save starts, so focus returns
  // to "Save" (R8-S16).
  // The first Save of a draft (R16, design.md decision 4): one `POST` under the item guard.
  // On 201 the item is appended last and selected in one update, `?item` is replaced once (the
  // marker of the entry stays on phones), focus goes to the editor heading from "Save" or the
  // body, and "Item added." is announced. What was typed while the request ran stays as unsaved
  // changes (`adopt`). When the draft was left meanwhile (R16-S11) the 201 only appends the row
  // and a failure is dropped. A 400 goes to the fields as for a `PATCH`, a 409, a 5xx and a
  // network failure to the footer banner; a 404 reloads the parts: a part gone takes the draft
  // to the gone state, a part still listed shows the generic banner (R16-S13).
  async function saveFirst(form: HTMLFormElement, check?: EditorCheck) {
    const draft = itemDraft
    if (!pageDraft || draft === undefined || draft.itemId !== 'new') return
    const { partId, type, number } = pageDraft
    const release = items.hold()
    if (!release) return
    if (stoppedByCheck(check, 'new')) {
      release()
      return
    }
    const sent = { title: normaliseTitle(draft.title), payload: draft.payload }
    const startedOn = document.activeElement
    firstSave.current = { partId }
    setAnnouncement('')
    setSaveErrors(undefined)
    saveFocus.rememberFocus(form)
    setSavingItem('new')
    let created: Item | undefined
    let failure: unknown
    try {
      created = await createItem(
        courseId,
        lessonId,
        partId,
        type,
        sent.payload,
        sent.title,
      )
    } catch (caught) {
      failure = caught
    }
    if (notFoundShown.current) {
      firstSave.current = undefined
      release()
      setSavingItem(undefined)
      return
    }
    const open = isOpen('new')
    const partLeft =
      created === undefined && open && isNotFound(failure) && mounted.current
        ? await reloadPartsFor(partId)
        : false
    firstSave.current = undefined
    release()
    if (!mounted.current) return
    setSavingItem(undefined)
    if (created) {
      items.append(partId, created)
      setAnnouncement(t('items.created'))
      if (!open) return
      const active = document.activeElement
      const submit = form.querySelector('button[type="submit"]')
      const inField =
        active instanceof HTMLElement &&
        form.contains(active) &&
        active !== submit
      if (
        active === null ||
        active === document.body ||
        active === submit ||
        (active === startedOn && !inField)
      ) {
        focusHeadingOf(created.id)
      }
      setAdopted({ id: created.id, key: `new:${number}` })
      setPageDraft((current) =>
        current ? { ...current, created: created.id } : current,
      )
      draft.adopt(created, sent)
      setDiscarding((current) =>
        current?.itemId === 'new'
          ? { ...current, itemId: created.id }
          : current,
      )
      const params = new URLSearchParams(latestLocation.current.search)
      params.set('item', created.id)
      void navigate(
        {
          pathname: latestLocation.current.pathname,
          search: params.toString(),
        },
        { replace: true, state: latestLocation.current.state },
      )
      return
    }
    if (!open || partLeft) return
    saveFocus.endRequest()
    const errors = saveErrorsFor(failure)
    if (errors) setSaveErrors({ itemId: 'new', errors })
  }

  // Runs the check the type's Editor registered, after the in-flight guard is taken and before
  // the Save starts (R7-S15). Errors replace those shown (the Editor gets them through the
  // same prop as a 400's); no request is sent, and the caller releases the guard. Nothing else
  // changes, so the conflict banner stays (R8-S16).
  function stoppedByCheck(check: EditorCheck | undefined, itemId: string) {
    const found = check?.()
    if (!found || Object.keys(found).length === 0) return false
    setSaveErrors({ itemId, errors: { payload: found } })
    return true
  }

  // The row of a left item that is gone leaves with no alert. Only focus on that row moves,
  // by the delete rule: the next row of the part, else the previous, else its "Add item". In
  // select mode the row is a checkbox: the next enabled one of the part, else the previous,
  // else "Cancel selection".
  function removeLeftRow(partId: string, itemId: string) {
    const focused = document.activeElement
    const row = focused?.closest<HTMLElement>('[data-item-id]')
    if (row?.dataset.itemId === itemId) {
      const selectRow = focused instanceof HTMLInputElement
      const rows = new Map(
        Array.from(
          row.closest('ul')!.querySelectorAll<HTMLElement>('[data-item-id]'),
          (element) => [element.dataset.itemId!, element],
        ),
      )
      const neighbour = nextSurviving(
        [...rows.keys()],
        itemId,
        (id) => !selectRow || rows.get(id)!.querySelector(':enabled') !== null,
      )
      if (selectRow) {
        const box = neighbour
          ? rows.get(neighbour)!.querySelector('input')
          : null
        pendingFocus.set(() => (box ?? cancelSelect.current)?.focus())
      } else {
        deleteFocus.current = { partId, neighbour }
      }
      setSettled((count) => count + 1)
    }
    items.remove(partId, itemId, false)
  }

  async function onSave(
    form: HTMLFormElement,
    fromBanner = false,
    check?: EditorCheck,
  ) {
    if (draftSelected) {
      await saveFirst(form, check)
      return
    }
    if (selection?.kind !== 'found' || itemDraft === undefined) return
    const draft = itemDraft
    if (draft.itemId !== selection.item.id) return
    const { partId } = selection
    const release = items.hold()
    if (!release) return
    if (stoppedByCheck(check, draft.itemId)) {
      release()
      return
    }
    const sent = {
      version: draft.base.version,
      title: normaliseTitle(draft.title),
      payload: draft.payload,
    }
    const run = { itemId: draft.itemId, left: false }
    saveRun.current = run
    setAnnouncement('')
    setSaveErrors(undefined)
    endConflict()
    saveFocus.rememberFocus(form)
    setSavingItem(draft.itemId)
    let answer: Item | undefined
    let failure: unknown
    try {
      answer = await updateItem(courseId, lessonId, partId, draft.itemId, sent)
    } catch (caught) {
      failure = caught
    }
    if (!mounted.current || notFoundShown.current) {
      release()
      if (saveRun.current === run) saveRun.current = undefined
      setSavingItem(undefined)
      return
    }
    const open = !run.left && isOpen(run.itemId)
    // A conflict of the item still open keeps the guard and the run for its list request.
    const conflicted =
      open && answer === undefined && isVersionConflict(failure)
    if (!conflicted) {
      release()
      if (saveRun.current === run) saveRun.current = undefined
    }
    setSavingItem(undefined)
    saveFocus.endRequest(fromBanner)
    if (answer) items.replaceItem(partId, answer)
    // Left and not open again, and gone: its row goes (R8-S35, R8-S38).
    if (answer === undefined && isNotFound(failure) && !isOpen(run.itemId)) {
      removeLeftRow(partId, run.itemId)
      return
    }
    if (!open) return
    if (conflicted) {
      setConflict({ itemId: run.itemId, state: 'listing' })
      await listAfterConflict(partId, run, draft)
      release()
      if (saveRun.current === run) saveRun.current = undefined
      return
    }
    if (answer === undefined && isNotFound(failure)) {
      // The item (or its part) was deleted elsewhere: the gone state, the row kept (R8-S19).
      enterGone(run.itemId, partId, 'path')
      return
    }
    if (answer === undefined) {
      const errors = saveErrorsFor(failure)
      if (errors) setSaveErrors({ itemId: run.itemId, errors })
      return
    }
    draft.saved(answer, sent)
    const message = t('items.editor.saved')
    if (drawerLive.current) setDrawerAnnouncement(message)
    else setAnnouncement(message)
  }

  // The errors and the note "Saved" of the settings are the page's, not the hook's: they go at
  // each save press, with the gone state and wherever the typed settings are dropped.
  function clearSettingsMarks() {
    setSettingsErrorsOf(undefined)
    setSettingsSaved(undefined)
  }

  // The save of the number of attempts and the hint (web-content-items R25), under the one item
  // guard: with no guard nothing is sent or changed. Only changed fields are sent, the values
  // those of the press, the limit first. Each answer updates the row and, while its item is
  // open, its field. A refused field keeps what is typed and shows why. After a call with no
  // known outcome the part's list is read once, under the same guard, to learn what is stored;
  // when that read fails too the field stays unsaved until a later list or answer says it.
  // After a 404 the item is gone; after a 401 the session-ended flow runs.
  async function onSettingsSave(form: HTMLFormElement) {
    if (selection?.kind !== 'found' || itemSettings === undefined) return
    const settings = itemSettings
    const { partId, item } = selection
    if (settings.itemId !== item.id) return
    const release = items.hold()
    if (!release) return
    setSettingsErrorsOf(undefined)
    settingsFields.clearAll()
    const fields = (['maxAttempts', 'hint'] as const).filter(
      (field) => settings.changed[field],
    )
    if (fields.length === 0) {
      release()
      return
    }
    setSettingsSaved(undefined)
    setAnnouncement('')
    setDrawerAnnouncement('')
    const announce = (message: string) => {
      if (drawerLive.current) setDrawerAnnouncement(message)
      else setAnnouncement(message)
    }
    const pressed = {
      maxAttempts: settings.maxAttempts,
      hint: settings.hint,
    }
    const text = hintToSend(pressed.hint)
    if (fields.includes('hint') && text !== null && text.length > 500) {
      release()
      setSettingsErrorsOf(item.id)
      settingsFields.show({ hint: 'items.answering.tooLong' })
      announce(t('items.answering.tooLong'))
      return
    }
    // The rows as they are now: a gone item's neighbour is read from them.
    const shown = items.of(partId)
    const order =
      shown?.status === 'ready' ? shown.items.map((row) => row.id) : []
    const run = { itemId: item.id, left: false }
    settingsRun.current = run
    settings.markSent(fields)
    settingsFields.rememberFocus(form)
    setSavingSettings(item.id)
    // The fields whose call had no known outcome: they stay sent until every call, and the list
    // read, has ended.
    const unknown: SettingsField[] = []
    const failures: Partial<Record<SettingsField, unknown>> = {}
    let refused: 401 | 404 | undefined
    let saved = 0
    for (const field of fields) {
      if (run.left || latestGone.current?.itemId === run.itemId) break
      let answer: Item | undefined
      let failure: unknown
      try {
        answer =
          field === 'maxAttempts'
            ? await setItemAttempts(
                courseId,
                lessonId,
                partId,
                item.id,
                pressed.maxAttempts,
              )
            : await setItemHint(courseId, lessonId, partId, item.id, text)
      } catch (caught) {
        failure = caught
      }
      if (!mounted.current || notFoundShown.current) break
      if (answer) {
        saved += 1
        items.replaceItem(partId, answer)
        // In the same update as the row. An item left meanwhile takes the answer in its row.
        if (!run.left) settings.settle(field, answer, pressed[field])
        continue
      }
      const status = failure instanceof ApiError ? failure.status : undefined
      // The session has ended, or the item is gone: nothing more is sent or read.
      if (status === 401 || status === 404) {
        refused = status
        break
      }
      failures[field] = failure
      // No answer, a server error or an unreadable 200: it may or may not be stored.
      if (status === undefined || status >= 500) unknown.push(field)
    }
    const over = () => !mounted.current || notFoundShown.current
    // The list read found the item, or its part, gone.
    let gone = false
    let listed: Item | undefined
    if (unknown.length > 0 && refused === undefined && !over()) {
      const list = await items.relist(
        partId,
        (rows) => {
          if (notFoundShown.current) return false
          if (rows.some((row) => row.id === item.id)) return true
          gone = true
          takeGoneItem(
            partId,
            item.id,
            nextSurviving(order, item.id, (id) =>
              rows.some((row) => row.id === id),
            ),
          )
          return 'gone'
        },
        true,
      )
      // A read that failed, or that a newer one dropped, says nothing.
      if (Array.isArray(list)) {
        listed = list.find((row) => row.id === item.id)
      } else if (list === 'notFound' && !over()) {
        gone = await reloadPartsFor(partId)
      }
    }
    for (const field of unknown) {
      if (run.left) break
      if (!listed) {
        settings.markUnknown(field)
        continue
      }
      settings.settle(field, listed, pressed[field])
      if (holdsSent(field, listed, pressed[field])) {
        saved += 1
        delete failures[field]
      }
    }
    release()
    if (settingsRun.current === run) settingsRun.current = undefined
    if (!mounted.current) return
    // Refused or never sent; a field settled or unknown above is not marked as sent any more.
    fields.forEach(settings.release)
    setSavingSettings(undefined)
    if (notFoundShown.current) return
    // Left and not open again, and gone: its row goes, as after a Save.
    if (refused === 404 && !isOpen(run.itemId)) {
      removeLeftRow(partId, run.itemId)
      return
    }
    if (run.left || !isOpen(run.itemId)) return
    if (refused === 404) {
      enterGone(run.itemId, partId, 'path')
      return
    }
    if (refused === 401 || gone || latestGone.current?.itemId === run.itemId) {
      return
    }
    const errors: Partial<Record<SettingsField, string>> = {}
    for (const field of fields) {
      // A limit hidden while its call ran: nothing to show or announce.
      if (field === 'maxAttempts' && latestLimitHidden.current) continue
      if (field in failures) {
        errors[field] = settingsErrorKey(field, failures[field])
      }
    }
    const firstError = errors.maxAttempts ?? errors.hint
    if (firstError) {
      // `show` focuses the first field with an error, so nothing returns to the button.
      setSettingsErrorsOf(item.id)
      settingsFields.show(errors)
      announce(t(firstError))
      return
    }
    settingsFields.endRequest()
    if (saved !== fields.length) return
    // "Saved" only if no field is unsaved once the answers have rendered.
    afterSettings.set(() => {
      const now = latestSettings.current
      if (run.left || latestGone.current) return
      if (now?.itemId !== run.itemId || now.unsaved) return
      setSettingsSaved(run.itemId)
      announce(t('items.editor.saved'))
    })
    setSettled((count) => count + 1)
  }

  const editorActions = {
    onSettingsSave: (form: HTMLFormElement) => void onSettingsSave(form),
    onMove: (direction: 'up' | 'down') => void onMoveItem(direction),
    onHiddenChange: (hidden: boolean) => void onHiddenChange(hidden),
    onSave: (
      form: HTMLFormElement,
      fromBanner?: boolean,
      check?: EditorCheck,
    ) => void onSave(form, fromBanner, check),
    onDiscard,
    onLoadSaved,
    onRetryConflict: () => void retryConflict(),
    onCloseGone,
    registerSaveAgain: (element: HTMLButtonElement | null) => {
      saveAgain.current = element
    },
    registerCloseItem: (element: HTMLButtonElement | null) => {
      closeItem.current = element
      if (element && closeWaiting.current) {
        closeWaiting.current = false
        if (!document.activeElement?.closest('dialog[open]')) element.focus()
      }
    },
    // The type's Editor showed none of the payload errors: the banner says so (R7-S13).
    onErrorsUnshown: () =>
      setSaveErrors((current) =>
        current && current.errors.banner === undefined
          ? { ...current, errors: withUnshownBanner(current.errors) }
          : current,
      ),
    registerUp: (element: HTMLButtonElement | null) => {
      if (element) headButtons.set('up', element)
      else headButtons.delete('up')
    },
    registerDown: (element: HTMLButtonElement | null) => {
      if (element) headButtons.set('down', element)
      else headButtons.delete('down')
    },
    onDelete: onDeleteItem,
    registerDelete: (element: HTMLButtonElement | null) => {
      deleteHead.current = element
    },
    onMoveTo,
    registerMoveTo: (element: HTMLButtonElement | null) => {
      moveHead.current = element
    },
  }
  // One alert under the head: of a failed move or of the checkbox, whichever was pressed last.
  const headNotice =
    selection?.kind !== 'found' ? undefined : hideAlert?.itemId ===
      selection.item.id ? (
      <StatusMessage tone="danger" id={hideAlertId}>
        {t(hideAlert.message)}
      </StatusMessage>
    ) : moveFailedFor === selection.item.id ? (
      <StatusMessage tone="danger">{t('errors.generic')}</StatusMessage>
    ) : undefined

  const lessonHref = (id: string) =>
    `/teacher/courses/${encodeURIComponent(courseId)}/lessons/${encodeURIComponent(id)}`
  const courseHref = `/teacher/courses/${encodeURIComponent(courseId)}`
  const previewHref = `${lessonHref(lessonId)}/preview`
  // The tree is in place from 80rem unless hidden, a drawer from 64rem, absent below.
  const treeShown = wide && !notFound
  const treeInPlace = treeShown && inPlace && !hidden
  const showButtonShown = treeShown && !treeInPlace
  const drawerBand = treeShown && !inPlace
  const drawerShown = drawerBand && drawerOpen
  // Whether the drawer is open as last rendered: a create that answers later reads it, to
  // write its status where it can be heard (the drawer's region, else the page's).
  const drawerLive = useRef(false)
  // The head's "Rename" once the page has loaded; while the first load runs and on a load error
  // its row is kept empty, so nothing under the h1 moves when it comes (R20-S14). Not on
  // not-found, and not in the phone editor view (R20-S13).
  const pageReady =
    !notFound && !loadError && lesson !== undefined && parts !== undefined
  const headActions = !notFound && !editorShown
  useLayoutEffect(() => {
    drawerLive.current = drawerShown
  })

  // The width left the drawer band with the drawer open: it is gone and the h1 takes the
  // focus it held; turning back does not reopen it.
  useEffect(() => {
    if (drawerOpen && !drawerBand) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- follows the media query
      setDrawerOpen(false)
      if (document.activeElement === document.body) heading.current?.focus()
    }
  }, [drawerOpen, drawerBand])

  // A confirmed "Discard changes" acts once the dialog has closed (its cleanup has returned
  // focus to the opener). It runs in this passive effect, so the focus it sets with
  // `setOnScreen` is consumed by the `run` below in this same pass.
  useEffect(() => {
    const proceed = confirmed.current
    if (proceed === undefined || discarding) return
    confirmed.current = undefined
    proceed()
  })

  // Focus that waits for the render of the state it follows.
  useEffect(() => pendingFocus.run())
  useEffect(() => afterSettings.run())

  // Focus after an item delete: on a phone it waits for the outline, which the replaced
  // address brings back. The row is the next, else the previous, else "Add item".
  useEffect(() => {
    const target = deleteFocus.current
    if (!target || (!wide && editorShown)) return
    deleteFocus.current = undefined
    if (target.retry) {
      retryButton.current?.focus()
      return
    }
    const row =
      target.neighbour === undefined
        ? undefined
        : Array.from(
            body.current?.querySelectorAll<HTMLElement>('[data-item-id]') ?? [],
          ).find((element) => element.dataset.itemId === target.neighbour)
    // WebKit scrolls to a focused element late, over the status scrolled into the window.
    ;(row ?? addItems.get(target.partId))?.focus({
      preventScroll: target.status,
    })
  })
  // The status region is in the page before its text comes: on a phone the outline that holds
  // it mounts only once the editor view has closed.
  useEffect(() => {
    if (movedStatus === undefined || editorShown) return
    /* eslint-disable react-hooks/set-state-in-effect -- follows the commit that mounts the region */
    setStatus(movedStatus)
    setMovedStatus(undefined)
    /* eslint-enable react-hooks/set-state-in-effect */
    revealStatus.current = true
  }, [movedStatus, editorShown])
  // A move's status outside the window is scrolled into it. It follows the focus effects
  // above and leaves focus: the focused row first, then the link, then the status, so that
  // the status wins where they do not all fit.
  useEffect(() => {
    if (!revealStatus.current || status?.kind !== 'itemMoved') return
    revealStatus.current = false
    document.activeElement?.scrollIntoView?.({ block: 'nearest' })
    movedLink.current?.scrollIntoView({ block: 'nearest' })
    document.getElementById(movedStatusId)?.scrollIntoView({ block: 'nearest' })
  }, [status, movedStatusId])
  useEffect(() => {
    const focus = closedFocus.current
    if (!focus || (!wide && editorShown)) return
    closedFocus.current = undefined
    focus()
  })

  // A reload that finds the lesson gone removes the focused button: the h1 takes the focus.
  useEffect(() => {
    if (notFound && acted.current && document.activeElement === document.body) {
      heading.current?.focus()
    }
  }, [notFound])

  function scrollToHead(partId: string, focus = true) {
    const head = heads.get(partId)
    if (!head) return false
    head.scrollIntoView({ block: 'start' })
    if (focus) head.focus({ preventScroll: true })
    return true
  }

  // The part that the opening link asks for: once the parts have loaded the outline scrolls
  // to its head and focuses it, else the h1 takes the focus; the state is then cleared so Back
  // or a reload does not scroll again (R9-S12).
  const wantedPart = linkState.partId
  useEffect(() => {
    if (!wantedPart || !parts) return
    if (!scrollToHead(wantedPart)) {
      heading.current?.focus()
    }
    void navigate(
      { pathname: location.pathname, search: location.search },
      {
        replace: true,
        state: {
          title: linkState.title,
          courseTitle: linkState.courseTitle,
          userId,
        },
      },
    )
    // The pick runs once per state that carries a part.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wantedPart, parts])

  function closeDrawer(then?: () => void) {
    setDrawerOpen(false)
    pendingFocus.set(() => {
      showButton.current?.focus({ preventScroll: true })
      then?.()
    })
  }

  function openLesson(id: string, partId?: string) {
    const target = lessons?.find((item) => item.id === id)
    void navigate(lessonHref(id), {
      state: {
        title: target?.title,
        courseTitle: loadedCourseTitle ?? linkState.courseTitle,
        partId,
        userId,
      },
    })
  }

  function onPickPart(id: string, partId: string) {
    if (id !== lessonId) {
      openLesson(id, partId)
    } else if (drawerShown) {
      // D5: the drawer closes, the head comes into view and focus returns to "Show lessons".
      closeDrawer(() => void scrollToHead(partId, false))
    } else {
      scrollToHead(partId)
    }
  }

  function onPickLesson(id: string) {
    if (id !== lessonId) {
      openLesson(id)
    } else if (drawerShown) {
      closeDrawer()
    } else {
      window.scrollTo({ top: 0 })
      heading.current?.focus()
    }
  }

  // "Add lesson" in the tree opens the create dialog. Both status regions are emptied first,
  // so each is in the page and empty before its text comes, also when a title repeats (R20-S4,
  // R20-S9).
  function onAddLesson(event: MouseEvent<HTMLButtonElement>) {
    setAnnouncement('')
    setDrawerAnnouncement('')
    const dialog = { opener: event.currentTarget }
    lessonDialog.current = dialog
    setCreatingLesson(dialog)
  }

  // The dialog returns focus to its opener while it is still in the page. When the opener left
  // under the dialog (the drawer closed, or the width crossed 64 or 80rem) the page focuses a
  // named target once the dialog is gone, never <body>: the in-place "Add lesson", else "Show
  // lessons", else, below 64rem, the h1 (R20-S10, R20-S26, R20-S28).
  function closeLessonCreate(opener: HTMLElement) {
    pendingFocus.set(() => {
      if (opener.isConnected) return
      ;(
        addLessonButton.current ??
        showButton.current ??
        heading.current
      )?.focus()
    })
    lessonDialog.current = undefined
    setCreatingLesson(undefined)
  }

  // The page stays on the open lesson: the new one joins the tree at its position and its
  // status goes to the region that can be heard now. An answer for a dialog that the
  // not-found state has closed changes nothing.
  function onLessonCreated(
    created: Lesson,
    dialog: { opener: HTMLButtonElement },
  ) {
    if (!mounted.current || lessonDialog.current !== dialog) return
    const { opener } = dialog
    // A new lesson is empty; the create answers without counts.
    const listed = { ...created, partCount: 0, itemCount: 0 }
    createdLessons.current.push({ lesson: listed, seq: loadSeq.current })
    setLessons((current) => withLesson(current ?? [], listed))
    const message = t('lessons.created', { title: created.title })
    if (drawerLive.current) {
      setDrawerAnnouncement(message)
    } else {
      setAnnouncement(message)
    }
    closeLessonCreate(opener)
  }

  // The head's "Rename" returns the focus through the dialog while it is in the page; when it
  // left under the dialog (the width dropped below 64rem into the phone editor view) the h1
  // takes it once the dialog is gone, never <body> (R20-S27).
  function closeLessonRename(opener: HTMLElement) {
    pendingFocus.set(() => {
      if (!opener.isConnected) heading.current?.focus()
    })
    lessonDialog.current = undefined
    setRenamingLesson(undefined)
  }

  // The h1 and the tree read the lessons; the status replaces any part status. The entry is
  // replaced with the new title in its router state (same address, the rest of the state kept),
  // so a reload or Back and Forward show it while the lessons load. A replace and the page's
  // own mark keep the frame from treating it as a view change (R20-S16). An answer that comes
  // after the page left this lesson changes nothing: the page is unmounted; nor does one for a
  // dialog that the not-found state has closed.
  function onLessonRenamed(
    renamed: Lesson,
    dialog: { lesson: Lesson; opener: HTMLButtonElement },
  ) {
    if (!mounted.current || lessonDialog.current !== dialog) return
    const { opener } = dialog
    setLessons((current) =>
      // Merged: the rename answers without counts.
      current?.map((entry) =>
        entry.id === renamed.id ? { ...entry, ...renamed } : entry,
      ),
    )
    // The phone editor view shows no status line: the hidden region announces it, and no
    // line appears later in the outline.
    if (editorShownNow.current) {
      setAnnouncement(t('lessons.renamed', { title: renamed.title }))
    } else {
      setStatus({ kind: 'lessonRenamed', title: renamed.title })
    }
    const current = latestLocation.current
    // Another account's titles and part are not adopted under this user's id.
    const kept = ownLinkState(current.state, userId)
    void navigate(
      {
        pathname: current.pathname,
        search: current.search,
        hash: current.hash,
      },
      {
        replace: true,
        state: {
          ...kept,
          ...OWN_QUERY_CHANGE,
          userId,
          title: renamed.title,
        },
      },
    )
    closeLessonRename(opener)
  }

  function renderTree(inDrawer: boolean) {
    return (
      <LessonTree
        courseName={treeCourseName}
        lessons={treeLessons}
        lessonsStatus={lessons ? 'ok' : lessonsFailed ? 'error' : 'loading'}
        currentId={lessonId}
        currentPartId={
          selection?.kind === 'found' ? selection.partId : undefined
        }
        lessonHref={lessonHref}
        expanded={tree.expanded}
        partsOf={tree.partsOf}
        onToggle={tree.toggle}
        onRetry={(id) =>
          id === lessonId ? void retry() : void tree.reload(id)
        }
        onPickPart={onPickPart}
        onPickLesson={onPickLesson}
        onHide={
          inDrawer
            ? undefined
            : () => {
                setHidden(true)
                pendingFocus.set(() => showButton.current?.focus())
              }
        }
        hideRef={hideButton}
        currentLinkRef={currentLink}
        paneId={treeId}
        onAddLesson={onAddLesson}
        addLessonRef={addLessonButton}
      />
    )
  }

  return (
    <CourseItemTypesProvider value={courseTypes}>
      <Page
        layout="builder"
        editor={
          wide && !notFound ? (
            <EditorPane
              view={editorView}
              headingRef={editorHeading}
              titleRef={titleInput}
              actions={editorActions}
              notice={headNotice}
              heldFocusRef={heldFocus}
            />
          ) : undefined
        }
        aside={
          treeInPlace ? (
            <TreePane id={treeId}>{renderTree(false)}</TreePane>
          ) : null
        }
      >
        <BuilderHeader
          title={title}
          titleRef={heading}
          back={
            wide
              ? undefined
              : editorShown
                ? {
                    label: courseName,
                    target: title,
                    // With unsaved changes it asks first (R8-S26).
                    onClick: (event) =>
                      leaveItem(
                        () => latestActions.current?.backToOutline(),
                        event.currentTarget,
                      ),
                    avoidBelow: body,
                  }
                : {
                    label: courseName,
                    onClick: () => void navigate(courseHref),
                    avoidBelow: body,
                  }
          }
          course={wide && !treeInPlace && !notFound ? courseName : undefined}
          treeButton={
            showButtonShown ? (
              <Button
                ref={showButton}
                variant="quiet"
                icon="sidebar"
                ariaExpanded={drawerShown}
                ariaControls={treeId}
                onClick={() => {
                  if (inPlace) {
                    setHidden(false)
                    // The current link is absent while the lessons load or after they failed.
                    pendingFocus.set(() =>
                      (currentLink.current ?? hideButton.current)?.focus(),
                    )
                  } else {
                    setDrawerAnnouncement('')
                    setDrawerOpen(true)
                  }
                }}
              >
                {t('tree.show')}
              </Button>
            ) : undefined
          }
          actions={
            !headActions ? undefined : !selecting && pageReady && lesson ? (
              <>
                <Button
                  variant="quiet"
                  icon="pencil"
                  ariaLabel={t('lessons.rename.actionFor', {
                    title: lesson.title,
                  })}
                  onClick={(event) => {
                    // As the part buttons do, so the same status text after the rename is new.
                    setStatus(undefined)
                    // The region is in the page before a rename answered in the phone editor
                    // view fills it (R20-S27).
                    setAnnouncement('')
                    const dialog = { lesson, opener: event.currentTarget }
                    lessonDialog.current = dialog
                    setRenamingLesson(dialog)
                  }}
                >
                  {t('lessons.rename.action')}
                </Button>
                <ButtonLink
                  to={previewHref}
                  state={{
                    title: lesson.title,
                    courseTitle: loadedCourseTitle,
                    userId,
                  }}
                  icon="eye"
                  ariaLabel={t('lessonPreview.actionFor', {
                    title: lesson.title,
                  })}
                  onClick={(event) => {
                    // A modified or middle click is the browser's (a new tab): no dialog, no
                    // `preventDefault`. A plain one leaves through the guard (R21-S5, R21-S6).
                    if (!isPlainClick(event)) return
                    event.preventDefault()
                    const state = {
                      title: lesson.title,
                      courseTitle: loadedCourseTitle,
                      userId,
                    }
                    leaveItem(
                      () => void navigate(previewHref, { state }),
                      event.currentTarget,
                    )
                  }}
                >
                  {t('lessonPreview.action')}
                </ButtonLink>
                <Button
                  ref={selectButton}
                  variant="quiet"
                  onClick={(event) => onSelect(event.currentTarget)}
                >
                  {t('homeworkSelect.start')}
                </Button>
                <ButtonLink
                  to={importsPathFrom(courseId, lessonId)}
                  icon="plus"
                  onClick={(event) => {
                    // As "Preview": only a plain click leaves through the guard.
                    if (!isPlainClick(event)) return
                    event.preventDefault()
                    leaveItem(
                      () => void navigate(importsPathFrom(courseId, lessonId)),
                      event.currentTarget,
                    )
                  }}
                >
                  {t('imports.entry')}
                </ButtonLink>
                <Button
                  variant="quiet"
                  icon="play"
                  onClick={(event) => onStartLive(event.currentTarget)}
                >
                  {t('live.start.action')}
                </Button>
              </>
            ) : (
              <UnseenActions
                actions={[
                  { label: t('lessons.rename.action'), icon: 'pencil' },
                  { label: t('lessonPreview.action'), icon: 'eye' },
                  { label: t('homeworkSelect.start') },
                  { label: t('imports.entry'), icon: 'plus' },
                  { label: t('live.start.action'), icon: 'play' },
                ]}
              />
            )
          }
        />
        <BuilderBody ref={body}>
          <FrameBanner />
          {announcement === undefined ? null : (
            <LiveStatus message={announcement} />
          )}
          {editorShown ? (
            <EditorPane
              phone
              view={editorView}
              headingRef={editorHeading}
              titleRef={titleInput}
              actions={editorActions}
              notice={headNotice}
              heldFocusRef={heldFocus}
            />
          ) : notFound ? (
            <>
              <StatusMessage tone="danger">
                {t('parts.lessonNotFound')}
              </StatusMessage>
              <Text>
                <TextLink to={courseHref}>{t('parts.toCourse')}</TextLink>
              </Text>
            </>
          ) : loadError ? (
            <ErrorWithRetry
              message={t('parts.loadFailed')}
              retryVariant="secondary"
              busy={retrying}
              retryRef={retryButton}
              onRetry={() => void retry()}
            />
          ) : parts === undefined ? (
            <Text>{t('ui.loading')}</Text>
          ) : (
            <>
              {/* The list alert hides the part statuses, not the lesson's own rename. */}
              <StatusMessage
                id={status?.kind === 'itemMoved' ? movedStatusId : undefined}
                tone={
                  status?.kind === 'gone' || status?.kind === 'error'
                    ? 'danger'
                    : 'success'
                }
              >
                {status &&
                !(
                  listError &&
                  status.kind !== 'gone' &&
                  status.kind !== 'error' &&
                  status.kind !== 'lessonRenamed' &&
                  status.kind !== 'itemMoved' &&
                  status.kind !== 'homework' &&
                  status.kind !== 'allShown'
                )
                  ? status.kind === 'gone'
                    ? t('parts.errors.gone')
                    : status.kind === 'error'
                      ? t('errors.generic')
                      : status.kind === 'itemMoved'
                        ? status.to === undefined
                          ? t('items.movedTo', { part: status.title })
                          : t('items.movedToLesson', { lesson: status.title })
                        : status.kind === 'allShown'
                          ? t('parts.visibility.allShown')
                          : status.kind === 'homework'
                            ? t('homeworkDialog.success', status)
                            : status.kind === 'moved'
                              ? t('parts.moved', status)
                              : status.kind === 'lessonRenamed'
                                ? t('lessons.renamed', { title: status.title })
                                : t(`parts.${status.kind}`, {
                                    title: status.title,
                                  })
                  : undefined}
              </StatusMessage>
              {status?.kind === 'itemMoved' && status.to !== undefined ? (
                <Text>
                  <TextLink
                    ref={movedLink}
                    to={status.to}
                    state={{ title: status.title, userId }}
                    onClick={(event) => {
                      // As the head's "Preview": only a plain click with unsaved changes is
                      // taken, to ask first (R17-S13).
                      if (!leaveGuarded || !isPlainClick(event)) return
                      event.preventDefault()
                      const { to, title: name } = status
                      leaveItem(
                        () =>
                          void navigate(to!, {
                            state: { title: name, userId },
                          }),
                        event.currentTarget,
                      )
                    }}
                  >
                    {t('items.moveTo.openLesson', { lesson: status.title })}
                  </TextLink>
                </Text>
              ) : null}
              {listError ? (
                <ErrorWithRetry
                  message={t('parts.loadFailed')}
                  retryVariant="secondary"
                  busy={listRetrying}
                  retryRef={listRetry}
                  onRetry={() => void retryList()}
                />
              ) : null}
              {!selecting && parts.some((part) => part.hidden) ? (
                <ButtonRow flush>
                  <Button
                    variant="secondary"
                    ariaDisabled={showingAll}
                    reserveLabel={t(
                      showingAll
                        ? 'parts.visibility.showAll'
                        : 'parts.visibility.showingAll',
                    )}
                    onClick={(event) => void onShowAll(event.currentTarget)}
                  >
                    {t(
                      showingAll
                        ? 'parts.visibility.showingAll'
                        : 'parts.visibility.showAll',
                    )}
                  </Button>
                </ButtonRow>
              ) : null}
              {parts.length === 0 ? (
                // Under the load alert the list is not known to be empty (R12-S10).
                listError ? null : (
                  <Text>
                    {t(selecting ? 'homeworkSelect.noParts' : 'parts.empty')}
                  </Text>
                )
              ) : (
                <PartList
                  label={t('parts.listLabel')}
                  before={skipLinkFirst}
                  {...reveal.listProps}
                >
                  {parts.map((part, index) => {
                    const button =
                      (kind: PartButton) =>
                      (element: HTMLButtonElement | null) => {
                        if (element) {
                          partButtons.set(`${kind}:${part.id}`, element)
                        } else {
                          partButtons.delete(`${kind}:${part.id}`)
                        }
                      }
                    // A part the hook has not started on yet (its first commit) is loading too.
                    const partItems: PartItems = items.of(part.id) ?? {
                      status: 'loading',
                    }
                    return (
                      <PartHead
                        key={part.id}
                        partId={part.id}
                        // A part with no items, whose items are loading or failed, or that is
                        // hidden from students always shows its actions (R9-S18 to R9-S20,
                        // R28-S1).
                        revealed={reveal.isRevealed(
                          part.id,
                          partItems.status !== 'ready' ||
                            partItems.items.length === 0 ||
                            part.hidden === true,
                        )}
                        mark={part.hidden ? t('parts.hidden.mark') : undefined}
                        busy={partItems.status === 'loading'}
                        body={
                          partItems.status === 'loading' ? (
                            <Text>{t('ui.loading')}</Text>
                          ) : partItems.status === 'failed' ? (
                            <ErrorWithRetry
                              message={t('items.loadFailed')}
                              retryVariant="secondary"
                              busy={partItems.retrying}
                              retryRef={(element) => {
                                if (element) {
                                  itemRetries.set(part.id, element)
                                } else {
                                  itemRetries.delete(part.id)
                                }
                              }}
                              onRetry={() => void retryItems(part.id)}
                            />
                          ) : (
                            <ItemsBody
                              title={part.title}
                              items={partItems.items}
                              selectedId={selectedItemId}
                              onChoose={chooseItem}
                              afterSelected={skipLinkSecond}
                              select={
                                selecting
                                  ? {
                                      checked: ticked,
                                      onToggle: toggleTicked,
                                      partHidden: part.hidden,
                                    }
                                  : undefined
                              }
                              draft={
                                !selecting &&
                                pageDraft?.partId === part.id &&
                                pageDraft.created === undefined
                                  ? {
                                      type: pageDraft.type,
                                      selected: draftSelected,
                                      onChoose: (row) => {
                                        if (wide)
                                          row.focus({ preventScroll: true })
                                      },
                                    }
                                  : undefined
                              }
                              notice={
                                partItems.notice === 'reloadFailed' ? (
                                  <ErrorWithRetry
                                    message={t('items.loadFailed')}
                                    retryVariant="secondary"
                                    busy={partItems.retrying}
                                    retryRef={(element) => {
                                      if (element) {
                                        itemRetries.set(part.id, element)
                                      } else {
                                        itemRetries.delete(part.id)
                                      }
                                    }}
                                    onRetry={() => void retryItems(part.id)}
                                  />
                                ) : partItems.notice === 'gone' ? (
                                  <StatusMessage tone="danger">
                                    {t('items.errors.gone')}
                                  </StatusMessage>
                                ) : undefined
                              }
                            >
                              {selecting ? null : (
                                <ItemPicker
                                  triggerRef={(element) => {
                                    if (element) {
                                      addItems.set(part.id, element)
                                    } else {
                                      addItems.delete(part.id)
                                    }
                                  }}
                                  {...pickers.propsFor(part.id)}
                                  hasTargetLanguage={course?.hasTargetLanguage}
                                  onOpenChange={(open) => {
                                    // A running item request or part move holds the page: a
                                    // picker does not open meanwhile (R3-S10, R3-S26).
                                    if (open && moveLocked()) return
                                    // With unsaved changes it asks before the picker opens, and
                                    // "Keep editing" returns to this "Add item" (M24, R8-S23).
                                    if (open && openItemChanged) {
                                      ask(
                                        () =>
                                          latestActions.current?.openPickerDiscarding(
                                            part.id,
                                          ),
                                        addItems.get(part.id) ?? null,
                                      )
                                      return
                                    }
                                    pickers.propsFor(part.id).onOpenChange(open)
                                  }}
                                  onPick={(type, entry) =>
                                    pickType(part.id, type, entry)
                                  }
                                />
                              )}
                            </ItemsBody>
                          )
                        }
                        count={
                          partItems.status === 'ready'
                            ? t('items.count', {
                                count: partItems.items.length,
                              })
                            : undefined
                        }
                        title={part.title}
                        headingRef={(element) => {
                          if (element) {
                            heads.set(part.id, element)
                          } else {
                            heads.delete(part.id)
                          }
                        }}
                        deleteAction={
                          selecting ? undefined : (
                            <Button
                              ref={button('delete')}
                              variant="muted"
                              ariaLabel={t('parts.delete.actionFor', {
                                title: part.title,
                              })}
                              onClick={(event) => {
                                if (moveLocked()) return
                                // A dialog takes focus off the part: the head stays (R9-S35).
                                reveal.markAction(part.id)
                                setStatus(undefined)
                                setVisibilityAlert(undefined)
                                setDeleting({
                                  part,
                                  opener: event.currentTarget,
                                })
                              }}
                            >
                              {t('parts.delete.action')}
                            </Button>
                          )
                        }
                        notice={
                          !selecting && visibilityAlert?.partId === part.id ? (
                            <StatusMessage tone="danger" id={visibilityAlertId}>
                              {t(visibilityAlert.message)}
                            </StatusMessage>
                          ) : undefined
                        }
                        actions={
                          selecting ? undefined : (
                            <>
                              <Button
                                ref={button('rename')}
                                variant="muted"
                                compact
                                ariaLabel={t('parts.rename.actionFor', {
                                  title: part.title,
                                })}
                                onClick={(event) => {
                                  if (moveLocked()) return
                                  reveal.markAction(part.id)
                                  setStatus(undefined)
                                  setVisibilityAlert(undefined)
                                  setRenaming({
                                    part,
                                    opener: event.currentTarget,
                                  })
                                }}
                              >
                                {t('parts.rename.action')}
                              </Button>
                              <Button
                                ref={button('up')}
                                variant="muted"
                                compact
                                disabled={index === 0}
                                ariaLabel={t('parts.move.upFor', {
                                  title: part.title,
                                })}
                                onClick={() => void onMove(part, 'up')}
                              >
                                {t('parts.move.up')}
                              </Button>
                              <Button
                                ref={button('down')}
                                variant="muted"
                                compact
                                disabled={index === parts.length - 1}
                                ariaLabel={t('parts.move.downFor', {
                                  title: part.title,
                                })}
                                onClick={() => void onMove(part, 'down')}
                              >
                                {t('parts.move.down')}
                              </Button>
                              <Button
                                ref={button('visibility')}
                                variant="muted"
                                compact
                                ariaDisabled={visibilityBusy === part.id}
                                ariaDescribedBy={
                                  visibilityAlert?.partId === part.id
                                    ? visibilityAlertId
                                    : undefined
                                }
                                ariaLabel={t(
                                  part.hidden
                                    ? 'parts.visibility.showFor'
                                    : 'parts.visibility.hideFor',
                                  { title: part.title },
                                )}
                                onClick={() => void onVisibility(part)}
                              >
                                {t(
                                  part.hidden
                                    ? 'parts.visibility.show'
                                    : 'parts.visibility.hide',
                                )}
                              </Button>
                            </>
                          )
                        }
                      />
                    )
                  })}
                </PartList>
              )}
              {selecting ? (
                <SelectBar
                  count={selectedIds.length}
                  message={barMessage?.kind}
                  nothing={nothingSelectable}
                  onAdd={onAddToHomework}
                  onCancel={cancelSelection}
                  cancelRef={cancelSelect}
                />
              ) : (
                <AddPartRow>
                  <Button
                    ref={addButton}
                    variant="quiet"
                    icon="plus"
                    onClick={(event) => {
                      if (moveLocked()) return
                      setStatus(undefined)
                      setCreating({ opener: event.currentTarget })
                    }}
                  >
                    {t('parts.add')}
                  </Button>
                </AddPartRow>
              )}
            </>
          )}
          {selecting && homeworkDialog ? (
            <HomeworkDialog
              courseId={courseId}
              items={selectedItems()}
              lang={contentLang}
              draft={homeworkDraft}
              setDraft={setHomeworkDraft}
              opener={homeworkDialog.opener}
              onCancel={() => setHomeworkDialog(undefined)}
              onAdded={onHomeworkAdded}
              onGone={reloadAllItems}
              onRefusedHidden={() => void rereadVisibility()}
            />
          ) : null}
          {startingLive ? (
            <StartLiveDialog
              courseId={courseId}
              lessonId={lessonId}
              courseHref={courseHref}
              opener={startingLive.opener}
              fallbackFocus={heading}
              onCancel={() => setStartingLive(undefined)}
              onGone={showGone}
            />
          ) : null}
          {creating ? (
            <CreatePartDialog
              courseId={courseId}
              lessonId={lessonId}
              opener={creating.opener}
              onCancel={() => setCreating(undefined)}
              onCreated={onCreated}
              onNotFound={showGone}
            />
          ) : null}
          {renaming ? (
            <RenamePartDialog
              courseId={courseId}
              lessonId={lessonId}
              part={renaming.part}
              opener={renaming.opener}
              onCancel={() => setRenaming(undefined)}
              onRenamed={onRenamed}
              onGone={() =>
                onPartGone(renaming.part.id, () => setRenaming(undefined), true)
              }
            />
          ) : null}
          {deleting ? (
            <DeletePartDialog
              courseId={courseId}
              lessonId={lessonId}
              part={deleting.part}
              opener={deleting.opener}
              onCancel={() => setDeleting(undefined)}
              onDeleted={() => onDeleted(deleting.part)}
              onGone={() =>
                onPartGone(deleting.part.id, () => setDeleting(undefined))
              }
            />
          ) : null}
          {deletingItem ? (
            <DeleteItemDialog
              heading={deletingItem.heading}
              position={deletingItem.index + 1}
              total={deletingItem.total}
              partTitle={deletingItem.partTitle}
              opener={deletingItem.opener}
              fallbackFocus={deleteHead}
              read={(signal) =>
                itemDeleteImpact(
                  courseId,
                  lessonId,
                  deletingItem.partId,
                  deletingItem.itemId,
                  signal,
                )
              }
              send={() => deleteOpenItem(deletingItem)}
              onCancel={() => setDeletingItem(undefined)}
              onGone={() => openItemGone(deletingItem)}
            />
          ) : null}
          {movingItem ? (
            <MoveItemDialog
              source={{ courseId, lessonId, partId: movingItem.partId }}
              heading={movingItem.heading}
              opener={movingItem.opener}
              fallbackFocus={moveHead}
              onCancel={() => {
                // No head is left after the browser's Back on a phone: the item's row.
                if (!moveHead.current) {
                  deleteFocus.current = {
                    partId: movingItem.partId,
                    neighbour: movingItem.itemId,
                  }
                }
                setMovingItem(undefined)
              }}
              onPageGone={showGone}
              onItemGone={() => moveItemGone(movingItem)}
              readImpact={(signal) =>
                itemDeleteImpact(
                  courseId,
                  lessonId,
                  movingItem.partId,
                  movingItem.itemId,
                  signal,
                )
              }
              onMove={(place) => moveOpenItem(movingItem, place)}
              onInHomework={() => void rereadVisibility()}
            />
          ) : null}
          {discarding ? (
            <DiscardChangesDialog
              opener={discarding.opener}
              fallbackFocus={editorFallback}
              onCancel={() => setDiscarding(undefined)}
              onConfirm={() => {
                confirmed.current = discarding.proceed
                setDiscarding(undefined)
              }}
            />
          ) : null}
          {creatingLesson ? (
            // Rendered outside the drawer: a dialog's cancel and close would reach the
            // drawer's own handlers through the React tree.
            <CreateLessonDialog
              courseId={courseId}
              opener={creatingLesson.opener}
              onCancel={() => closeLessonCreate(creatingLesson.opener)}
              onCreated={(created) => onLessonCreated(created, creatingLesson)}
              onNotFound={showGone}
            />
          ) : null}
          {renamingLesson ? (
            <RenameLessonDialog
              courseId={courseId}
              lesson={renamingLesson.lesson}
              opener={renamingLesson.opener}
              onCancel={() => closeLessonRename(renamingLesson.opener)}
              onRenamed={(renamed) => onLessonRenamed(renamed, renamingLesson)}
              onGone={showGone}
            />
          ) : null}
          {drawerShown ? (
            <TreeDrawer
              id={treeId}
              onClose={() => closeDrawer()}
              initialFocus={currentLink}
              status={drawerAnnouncement}
            >
              {renderTree(true)}
            </TreeDrawer>
          ) : null}
        </BuilderBody>
      </Page>
    </CourseItemTypesProvider>
  )
}
