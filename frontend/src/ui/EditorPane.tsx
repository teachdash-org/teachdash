import {
  use,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type FocusEvent,
  type ReactNode,
  type Ref,
  type RefObject,
} from 'react'
import { useTranslation } from 'react-i18next'
import type { Item } from '../api/items'
import {
  entryFor,
  ItemTypesContext,
  typeNames,
  type AnyItemTypeEntry,
  type EditorCheck,
  type PayloadErrors,
} from '../items/registry'
import { Button } from './Button'
import { Choice } from './Choice'
import { EditorFooter } from './EditorFooter'
import { icons } from './icons'
import { ItemSettingsForm, type EditorSettings } from './ItemSettingsForm'
import { HintPreview } from './HintPreview'
import { revealInPreview } from './revealInPreview'
import { StatusBadge } from './StatusBadge'
import { StatusMessage } from './StatusMessage'
import { TextInput } from './TextInput'
import {
  PREVIEW_DEBOUNCE_MS,
  useDebouncedCallback,
} from './useDebouncedCallback'
import { useHeldFocus, type HeldFocus } from './useHeldFocus'
import styles from './EditorPane.module.css'

// The id of the head's title: the target of the skip links of the outline.
export const EDITOR_HEADING_ID = 'item-editor-heading'

// The draft of the open item as the form edits it; the page keeps it (`pages/useItemDraft`).
// `setTitle` and `setPayload` belong to the item they were made for.
export type EditorDraft = {
  title: string
  payload: unknown
  unsaved: boolean
  setTitle: (title: string) => void
  setPayload: (payload: unknown) => void
}

// A failed Save of the open item as the form shows it (design.md decision 4, web-client R17):
// the i18n key of the message at the Title field, the codes per backend path `payload.<path>`
// for the type's Editor, and the i18n key of the footer banner. Keys, not texts, so a
// language switch translates them again.
export type SaveErrors = {
  title?: string
  payload: PayloadErrors
  banner?: string
}

// A version conflict of the open item's last Save (design.md decision 5, M14): the part's list
// requested after the 409 is running ('listing') or has answered with the item ('ready'), both
// with "Save again" and "Load saved version"; or it failed ('failed'), with the extra line and
// "Try again" ('retrying' while that request runs).
export type ConflictState = 'listing' | 'ready' | 'failed' | 'retrying'

// What the pane shows: the prompt (no item, an unknown id, an id kept while a part failed),
// "Loading…" while the id is unresolved and a part loads, or the item.
export type EditorView =
  | { kind: 'prompt' }
  | { kind: 'loading' }
  | ({
      kind: 'item'
      item: Item
      partTitle: string
      position: number
      total: number
      // The content language: the course's target language, else its instruction language
      // (the UI language when the course request failed).
      lang: string
      draft: EditorDraft
      // A Save of this item is in flight: "Save" shows "Saving…" and "Discard" is disabled.
      saving?: boolean
      // The call of the checkbox "Hidden from students" is in flight: the state it asked for,
      // which the box shows with "Saving…" (the badge shows `item.teacherOnly` meanwhile).
      hiding?: boolean
      // The id of the checkbox's alert under it, which describes the control.
      hidingAlertId?: string
      // The errors of this item's last Save; cleared when the next one starts.
      errors?: SaveErrors
      // The version conflict of this item's last Save; cleared when the next one starts.
      conflict?: ConflictState
      // The item no longer exists (a Save, the list after a 409, or the page's own gone path
      // found it gone): the gone banner with "Close item", and no "Save" or "Discard".
      gone?: boolean
      // Counts the times the draft was set back to the saved version (a confirmed Discard,
      // "Load saved version"): the preview then shows the draft at once, not after the pause.
      resets?: number
      // A local draft that no request has created yet (web-content-items R15): `item` is its
      // synthetic stand-in. Its head shows the type's name and no "Up", "Down" or "Delete", its
      // footer the note "Not saved yet", and its preview area a line instead of the box. The
      // number (`draftNumber`, below) tells one draft from the next (a replaced draft remounts
      // the form).
      // The key of the form when it must stay mounted though the item changed from a draft to
      // the item its first Save created (focus and the Editor's own state stay, R16-S12).
      formKey?: string
    } &
      // A saved item has the form of its attempts and hint; a draft has none.
      (
        | { draftNumber?: undefined; settings: EditorSettings }
        | { draftNumber: number; settings?: undefined }
      ))

// The actions of the head: "Up" and "Down" move the item, "Delete" and "Move" (`onMoveTo`, to
// another part, lesson or course) open the page's dialogs.
// The page reads the buttons through the refs to give focus (R3-S8, R3-S9, R3-S15). The
// form's: `onSave` is its submit, given the form (not called while the type's Editor is busy
// or a Save runs; given the check the type's Editor registered, which the page runs once the
// in-flight guard is taken and before it sends, R7-S15), `onDiscard` the footer's "Discard", given the pressed button, and
// `onErrorsUnshown` the report that the type's Editor marked no control invalid for the
// payload errors it was given (R7-S13). The conflict banner's: `onSave` with `fromBanner`
// for "Save again" (the same Save, whose focus then returns to "Save", since the pressed
// button leaves with the banner), `onLoadSaved` for "Load saved version", given the pressed
// button, and `onRetryConflict` for its "Try again". The gone banner's: `onCloseGone` for
// "Close item", which the page focuses through `registerCloseItem`.
export type EditorActions = {
  onMove?: (direction: 'up' | 'down') => void
  // The checkbox "Hidden from students", given the state it asks for.
  onHiddenChange?: (hidden: boolean) => void
  onDelete?: () => void
  onMoveTo?: () => void
  onSave?: (
    form: HTMLFormElement,
    fromBanner?: boolean,
    check?: EditorCheck,
  ) => void
  onDiscard?: (opener: HTMLButtonElement) => void
  // The submit of the form of attempts and hint, given the form.
  onSettingsSave?: (form: HTMLFormElement) => void
  onErrorsUnshown?: () => void
  onLoadSaved?: (opener: HTMLButtonElement) => void
  onRetryConflict?: () => void
  onCloseGone?: () => void
  registerSaveAgain?: (element: HTMLButtonElement | null) => void
  registerCloseItem?: (element: HTMLButtonElement | null) => void
  registerUp?: (element: HTMLButtonElement | null) => void
  registerDown?: (element: HTMLButtonElement | null) => void
  registerDelete?: (element: HTMLButtonElement | null) => void
  registerMoveTo?: (element: HTMLButtonElement | null) => void
}

// The head of the open item: the type icon, the heading and the position line, then the
// word buttons in the visual order "Up", "Down", "Delete", "Move". They sit at the right on the
// title's baseline when the column has room for the identity block's minimum, else they
// wrap under it (EH1, EH2). On phones "Delete" is at the right of the title's first line and
// "Up", "Down" and "Move" are on the line below, in that order in the DOM too (EV1, EV2).
function EditorHead({
  item,
  partTitle,
  position,
  total,
  actions,
  phone,
  headingRef,
  draft,
  badgeLine,
  hidden,
}: {
  item: Item
  // The line of the badge under the position line: a saved item that is not gone keeps it
  // free while it has no badge, so nothing below moves when the badge comes or goes.
  badgeLine: boolean
  // The badge "Hidden from students" on that line.
  hidden: boolean
  partTitle: string
  position: number
  total: number
  actions: EditorActions
  phone: boolean
  headingRef?: Ref<HTMLHeadingElement>
  // A draft: the position line names the part and there are no word buttons.
  draft: boolean
}) {
  const { t } = useTranslation()
  const entry = entryFor(item.type, use(ItemTypesContext))
  const Icon = entry ? icons[entry.icon] : null
  const heading = item.title?.trim() ? item.title : t(typeNames(entry).full)
  const upButton = (
    <Button
      ref={(element) => actions.registerUp?.(element)}
      variant="muted"
      disabled={position <= 1}
      ariaLabel={t('items.move.upFor', { title: heading })}
      onClick={() => actions.onMove?.('up')}
    >
      {t('items.move.up')}
    </Button>
  )
  const downButton = (
    <Button
      ref={(element) => actions.registerDown?.(element)}
      variant="muted"
      disabled={position >= total}
      ariaLabel={t('items.move.downFor', { title: heading })}
      onClick={() => actions.onMove?.('down')}
    >
      {t('items.move.down')}
    </Button>
  )
  const deleteButton = (
    <Button
      ref={(element) => actions.registerDelete?.(element)}
      variant="muted"
      ariaLabel={t('items.delete.actionFor', { title: heading })}
      onClick={() => actions.onDelete?.()}
    >
      {t('items.delete.action')}
    </Button>
  )
  const moveToButton = (
    <Button
      ref={(element) => actions.registerMoveTo?.(element)}
      variant="muted"
      ariaLabel={t('items.move.actionFor', { title: heading })}
      onClick={() => actions.onMoveTo?.()}
    >
      {t('items.move.action')}
    </Button>
  )
  // Under the position line. On a phone it is a line of the head, not of the title column
  // beside "Delete", so that the words fit on one line with wider fonts too.
  const badge = badgeLine ? (
    <div
      className={
        phone
          ? `${styles.hiddenBadge} ${styles.hiddenBadgeLine}`
          : styles.hiddenBadge
      }
    >
      {hidden ? (
        <StatusBadge tone="neutral" wrapLabelOnNarrow>
          {t('items.hidden.label')}
        </StatusBadge>
      ) : null}
    </div>
  ) : null
  return (
    <div className={styles.head}>
      <div className={styles.identity}>
        <span className={styles.icon} aria-hidden="true">
          {Icon ? <Icon /> : null}
        </span>
        <div className={styles.titles}>
          <h2
            id={EDITOR_HEADING_ID}
            tabIndex={-1}
            ref={headingRef}
            className={styles.title}
          >
            {heading}
          </h2>
          <p className={styles.position}>
            {draft
              ? t('items.editor.positionDraft', { part: partTitle })
              : t('items.editor.position', {
                  position,
                  total,
                  part: partTitle,
                })}
          </p>
          {phone ? null : badge}
        </div>
      </div>
      {phone ? badge : null}
      {draft ? null : phone ? (
        <>
          {deleteButton}
          <div className={styles.moves}>
            {upButton}
            {downButton}
            {moveToButton}
          </div>
        </>
      ) : (
        <div className={styles.actions}>
          {upButton}
          {downButton}
          {deleteButton}
          {moveToButton}
        </div>
      )}
    </div>
  )
}

// No error at any payload path.
const NO_ERRORS: PayloadErrors = Object.freeze({})

// Brings the form's banner into view with the buttons under it (its block, the alert's parent),
// above the sticky footer and the tab bar that the scroll padding reserves (design.md decision 9).
function showBanner(form: HTMLFormElement) {
  form
    .querySelector('[role="alert"]')
    ?.parentElement?.scrollIntoView?.({ block: 'nearest' })
}

// The form of an item of a registered type: the Title field, the type's Editor and the
// footer. It is mounted per item (keyed by its id), so the Editor's busy state belongs to one
// mounted Editor of one item: it starts "not busy" for another item and after a remount (the
// window crossing 64rem), and the `onChange` and `onBusy` calls of an Editor that has
// unmounted are ignored (design.md decision 1).
//
// A failed Save (design.md decision 4): the Title field shows its message, the Editor gets the
// payload errors, and once they have rendered focus goes to the first control marked invalid
// in document order (web-client R17); when the Editor marked none, the page is told so and
// shows the banner instead, focus going back to "Save" by the page's restore (R7-S13). The
// banner sits at the top of the footer from 64rem and in the flow directly above it below
// 64rem (`phone`), and is scrolled into view when it appears (design.md decision 9).
//
// A version conflict (design.md decision 5) shows its banner in the same place, with the
// secondary buttons "Save again" and "Load saved version" under it, or, once the list request
// after the 409 failed, the line that the saved version could not be loaded and "Try again"
// (kept focusable while its request runs).
//
// An item that no longer exists (design.md decision 5, R8-S19) shows the gone banner with
// "Close item" in the same place, and no "Save" or "Discard": the fields stay editable, so the
// text can be copied, and the form sends nothing (Enter in the Title field included).
function ItemForm({
  entry,
  draft,
  lang,
  saving,
  errors,
  conflict,
  gone,
  resets,
  phone,
  actions,
  titleRef,
  isDraft,
}: {
  entry: AnyItemTypeEntry
  draft: EditorDraft
  lang: string
  // The form of a local draft (no saved item yet).
  isDraft: boolean
  saving: boolean
  errors?: SaveErrors
  conflict?: ConflictState
  gone: boolean
  // `EditorView.resets`: the Editor is mounted anew for each.
  resets: number
  phone: boolean
  actions: EditorActions
  titleRef?: Ref<HTMLInputElement>
}) {
  const { t } = useTranslation()
  const [busy, setBusy] = useState(false)
  // A reset drops the old Editor with its uploads, which report no end, so "busy" is set back
  // during the render, before the new Editor's effects run.
  const [seenResets, setSeenResets] = useState(resets)
  if (resets !== seenResets) {
    setSeenResets(resets)
    setBusy(false)
  }
  // The draft and the actions as last rendered, so the Editor's callbacks keep one identity
  // and the error effect reads the page's current report function.
  const latest = useRef(draft)
  const latestActions = useRef(actions)
  useLayoutEffect(() => {
    latest.current = draft
    latestActions.current = actions
  })
  const form = useRef<HTMLFormElement>(null)
  // The check the Editor registered (R7-S15); it belongs to this form's Editor, so it goes
  // with the form when the item changes (R7-S16); an Editor removes it with `null`.
  const check = useRef<EditorCheck | null>(null)
  // The Editor's own region: the Title field and the footer are outside it.
  const editorRegion = useRef<HTMLDivElement>(null)
  // The errors this form has acted on: those present when it mounted (a remount when the
  // window crosses 64rem moves no focus), then each new set once.
  const handled = useRef(errors)
  // What had the focus when the last Save was sent: WebKit gives a pressed button no focus,
  // so it can be the page's `main` region, not a control of this form.
  const saveStarted = useRef<Element | null>(null)
  function sendSave(fromBanner: boolean, target: HTMLFormElement) {
    saveStarted.current = document.activeElement
    actions.onSave?.(target, fromBanner, check.current ?? undefined)
  }
  useEffect(() => {
    if (errors === handled.current) return
    const previous = handled.current
    handled.current = errors
    const element = form.current
    if (!errors || !element) return
    if (errors.banner !== undefined) {
      // A banner that has just appeared is brought into view (the focus stays where the page
      // puts it, on "Save").
      if (previous?.banner === undefined) showBanner(element)
      return
    }
    const invalid = element.querySelector<HTMLElement>('[aria-invalid="true"]')
    // Focus moves only from the page body or from a control of this form (the pressed "Save",
    // or the field Enter was pressed in), never out of a dialog or another region the teacher
    // moved to meanwhile.
    if (invalid) {
      const active = document.activeElement
      if (
        active === null ||
        active === document.body ||
        element.contains(active) ||
        active === saveStarted.current
      ) {
        invalid.focus()
        // A control already in the window is not scrolled by `focus()`, so its message list can
        // sit under the sticky footer: the first message is brought clear of it (R10-S9).
        const listId = invalid
          .getAttribute('aria-describedby')
          ?.split(' ')
          .find((id) => document.getElementById(id)?.tagName === 'UL')
        document
          .getElementById(listId ?? '')
          ?.firstElementChild?.scrollIntoView({ block: 'nearest' })
      }
    }
    // The Editor shows fewer controls than the payload keys it was given (R7-S13, R7-S14): the
    // banner is added to the marks.
    const keys = Object.keys(errors.payload ?? NO_ERRORS).length
    const marked =
      editorRegion.current?.querySelectorAll('[aria-invalid="true"]').length ??
      0
    if (marked < keys) latestActions.current.onErrorsUnshown?.()
  }, [errors])
  // The conflict banner is brought into view when it appears, and again when it grows by the
  // line of a failed list request; so is the gone banner (the focus stays where the page puts
  // it).
  const reloadFailed = conflict === 'failed' || conflict === 'retrying'
  const conflictShown = gone
    ? 'gone'
    : conflict === undefined
      ? undefined
      : reloadFailed
        ? 'failed'
        : 'shown'
  const conflictHandled = useRef(conflictShown)
  useEffect(() => {
    if (conflictShown === conflictHandled.current) return
    conflictHandled.current = conflictShown
    if (conflictShown === undefined || !form.current) return
    showBanner(form.current)
  }, [conflictShown])
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])
  const onChange = useCallback((payload: unknown) => {
    if (mounted.current) latest.current.setPayload(payload)
  }, [])
  const onBusy = useCallback((next: boolean) => {
    if (mounted.current) setBusy(next)
  }, [])
  const registerCheck = useCallback((next: EditorCheck | null) => {
    check.current = next
  }, [])
  const Editor = entry.Editor
  const showConflict =
    !gone && conflict !== undefined && errors?.banner === undefined
  const banner = gone ? (
    <StatusMessage tone="danger">
      {t('items.editor.gone.message')}
    </StatusMessage>
  ) : errors?.banner !== undefined ? (
    <StatusMessage tone="danger">{t(errors.banner)}</StatusMessage>
  ) : showConflict ? (
    <StatusMessage tone="danger">
      {t('items.editor.conflict.message')}
      {reloadFailed ? (
        <>
          <br />
          {t('items.editor.conflict.reloadFailed')}
        </>
      ) : null}
    </StatusMessage>
  ) : undefined
  const bannerActions = gone ? (
    <Button
      variant="secondary"
      ref={(element) => actions.registerCloseItem?.(element)}
      onClick={() => actions.onCloseGone?.()}
    >
      {t('items.editor.gone.close')}
    </Button>
  ) : !showConflict ? undefined : reloadFailed ? (
    <Button
      variant="secondary"
      ariaDisabled={conflict === 'retrying'}
      onClick={() => {
        if (conflict !== 'retrying') actions.onRetryConflict?.()
      }}
    >
      {t('ui.tryAgain')}
    </Button>
  ) : (
    <>
      <Button
        variant="secondary"
        ref={(element) => actions.registerSaveAgain?.(element)}
        onClick={() => {
          if (!busy && !saving && form.current) {
            sendSave(true, form.current)
          }
        }}
      >
        {t('items.editor.conflict.saveAgain')}
      </Button>
      <Button
        variant="secondary"
        onClick={(event) => actions.onLoadSaved?.(event.currentTarget)}
      >
        {t('items.editor.conflict.load')}
      </Button>
    </>
  )
  return (
    <form
      ref={form}
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        if (!busy && !saving && !gone) sendSave(false, event.currentTarget)
      }}
    >
      <TextInput
        label={t('items.editor.titleLabel')}
        value={draft.title}
        lang={lang}
        onChange={draft.setTitle}
        inputRef={titleRef}
        error={errors?.title === undefined ? undefined : t(errors.title)}
      />
      <div
        ref={editorRegion}
        className={styles.editorRegion}
        data-editor-region
      >
        <Editor
          key={resets}
          payload={draft.payload}
          onChange={onChange}
          errors={errors?.payload ?? NO_ERRORS}
          lang={lang}
          onBusy={onBusy}
          registerCheck={registerCheck}
        />
      </div>
      <EditorFooter
        unsaved={draft.unsaved}
        draft={isDraft}
        editorBusy={busy}
        saving={saving}
        onDiscard={actions.onDiscard}
        buttonsHidden={gone}
        banner={banner}
        bannerActions={bannerActions}
        bannerInFlow={phone}
      />
    </form>
  )
}

// "How students see it" (web-content-items R8-S29, R8-S30, design.md decision 7): the type's
// View over `project` of the draft's payload, given no answer props, so it keeps its own state
// and sends nothing (E5). The box follows the draft `PREVIEW_DEBOUNCE_MS` after the last
// change. It is mounted per item and per reset of the draft (keyed by the pane), so opening an
// item, a confirmed Discard and "Load saved version" show the draft at once, and a pending
// update of another item, or of the draft before the reset, is dropped with the unmount: the
// box never shows another item's text. Not a live region; the box root carries the content
// language. On phones the type's full name stands above the heading on a small muted line
// (R8-S33).
function ItemPreview({
  entry,
  payload,
  lang,
  phone,
  hidden,
  settings,
}: {
  entry: AnyItemTypeEntry
  payload: unknown
  settings: EditorSettings
  lang: string
  phone: boolean
  // A line says students do not see the item.
  hidden: boolean
}) {
  const { t } = useTranslation()
  const [shown, setShown] = useState(payload)
  const { schedule } = useDebouncedCallback(setShown, PREVIEW_DEBOUNCE_MS)
  useEffect(() => {
    schedule(payload)
  }, [payload, schedule])
  const content = useMemo(() => entry.project(shown), [entry, shown])
  const View = entry.View
  return (
    <div className={styles.preview} {...revealInPreview}>
      <div className={styles.previewHead}>
        {phone ? (
          <p className={styles.typeName}>{t(entry.names.full)}</p>
        ) : null}
        <h3 className={styles.previewHeading}>
          {t('items.editor.preview.heading')}
        </h3>
        {hidden ? (
          <p className={styles.hiddenNote}>{t('items.hidden.preview')}</p>
        ) : null}
      </div>
      <div className={styles.box} lang={lang} data-surface="sunken">
        <View content={content} lang={lang} />
        <HintPreview
          hint={settings.hint}
          maxAttempts={entry.autoChecked ? settings.maxAttempts : null}
        />
      </div>
    </div>
  )
}

// What stands in the preview's place until a draft's first Save: the heading and a muted line,
// with no box, since an empty box could pass for an input (web-content-items R15-S2). On
// phones the type's full name stands above the heading as for a saved item (R8-S33).
function DraftPreview({
  entry,
  phone,
}: {
  entry: AnyItemTypeEntry
  phone: boolean
}) {
  const { t } = useTranslation()
  return (
    <div className={styles.preview}>
      <div className={styles.previewHead}>
        {phone ? (
          <p className={styles.typeName}>{t(entry.names.full)}</p>
        ) : null}
        <h3 className={styles.previewHeading}>
          {t('items.editor.preview.heading')}
        </h3>
      </div>
      <p className={styles.muted}>{t('items.draft.preview')}</p>
    </div>
  )
}

// WebKit reveals a focused field with its own scroll a moment after the focus, ignoring the
// `scroll-padding` that reserves the tab bar and the footer: a field behind them stays hidden
// (R10-S9) or lands clipped. Scrolling it once, at the focus and before that reveal, finds it
// in view and leaves it there; `nearest` honours the reserve and moves nothing when the field
// is already clear.
function keepFieldClear(event: FocusEvent<HTMLElement>) {
  const field = event.target
  if (
    field instanceof HTMLInputElement ||
    field instanceof HTMLTextAreaElement ||
    field instanceof HTMLSelectElement
  ) {
    // The box of a radio or a checkbox is only the first line of its row: reveal the whole row.
    const row =
      field instanceof HTMLInputElement &&
      (field.type === 'radio' || field.type === 'checkbox')
        ? field.closest('label')
        : null
    ;(row ?? field).scrollIntoView({ block: 'nearest' })
  }
}

// The third pane of the lesson page, from 64rem, and the phone editor view. One column at most
// `--reading-width` wide, start-aligned: the head, then for a registered type the form (the
// Title field, the type's Editor and the footer), for a saved item the form of attempts and
// hint under it, and, after them, "How students see it".
// From a pane of 50rem inner width the head spans two columns, the forms on the left and the
// preview, sticky, on the right (R3-S31). A type with no registry entry ("Other") shows the
// head alone (M8).
export function EditorPane({
  view,
  actions = {},
  phone = false,
  headingRef,
  titleRef,
  notice,
  heldFocusRef,
}: {
  view: EditorView
  actions?: EditorActions
  // The phone editor view (below 64rem): no pane chrome, the head of EV1 and EV2.
  phone?: boolean
  headingRef?: Ref<HTMLHeadingElement>
  // The Title input of a registered type's form, a focus target (R2-S14, R8-S12).
  titleRef?: Ref<HTMLInputElement>
  // An alert directly under the head, `--space-inline` below it (a failed move, M4).
  notice?: ReactNode
  // Where the focused control waits while the pane is mounted anew (`useHeldFocus`).
  heldFocusRef?: RefObject<HeldFocus | undefined>
}) {
  const { t } = useTranslation()
  const types = use(ItemTypesContext)
  const entry =
    view.kind === 'item' ? entryFor(view.item.type, types) : undefined
  // The marker of an item hidden from students; an item that is gone has none.
  const hidden = view.kind === 'item' && view.item.teacherOnly && !view.gone
  // A saved item that is not gone: it has the checkbox and the line of the badge.
  const saved =
    view.kind === 'item' && view.draftNumber === undefined && !view.gone
  // The field that lost the focus because the window or the tab did: when it gets the focus
  // back the page stays where the teacher left it. It is recorded when the window blurs, while
  // the field still holds the focus: `document.hasFocus()` inside the field's own blur differs
  // by browser.
  const lostWithWindow = useRef<EventTarget | null>(null)
  const sectionRef = useRef<HTMLElement>(null)
  // A press that is under way (down, not yet up): the focus it gives a field must not scroll
  // the page before the click lands.
  const pressing = useRef(false)
  useHeldFocus(
    sectionRef,
    view.kind === 'item' ? view.item.id : undefined,
    heldFocusRef,
  )
  useEffect(() => {
    if (!phone) return
    function recordField() {
      const active = document.activeElement
      lostWithWindow.current =
        active && sectionRef.current?.contains(active) ? active : null
    }
    function onHidden() {
      if (document.visibilityState === 'hidden') recordField()
    }
    function release() {
      pressing.current = false
    }
    window.addEventListener('blur', recordField)
    document.addEventListener('visibilitychange', onHidden)
    document.addEventListener('pointerup', release, true)
    document.addEventListener('pointercancel', release, true)
    return () => {
      window.removeEventListener('blur', recordField)
      document.removeEventListener('visibilitychange', onHidden)
      document.removeEventListener('pointerup', release, true)
      document.removeEventListener('pointercancel', release, true)
    }
  }, [phone])
  function onFieldFocus(event: FocusEvent<HTMLElement>) {
    const returning = lostWithWindow.current === event.target
    lostWithWindow.current = null
    if (!returning && !pressing.current) keepFieldClear(event)
  }
  return (
    <section
      ref={sectionRef}
      aria-label={t('items.editor.label')}
      className={phone ? styles.view : styles.pane}
      onFocus={phone ? onFieldFocus : undefined}
      onPointerDown={
        phone
          ? () => {
              pressing.current = true
              lostWithWindow.current = null
            }
          : undefined
      }
      onKeyDown={
        phone
          ? () => {
              pressing.current = false
            }
          : undefined
      }
    >
      {view.kind === 'prompt' ? (
        <p className={styles.muted}>{t('items.editor.empty')}</p>
      ) : view.kind === 'loading' ? (
        <p className={styles.muted}>{t('ui.loading')}</p>
      ) : (
        <div className={styles.column}>
          <div className={styles.headBlock}>
            <EditorHead
              item={view.item}
              partTitle={view.partTitle}
              position={view.position}
              total={view.total}
              actions={actions}
              phone={phone}
              headingRef={headingRef}
              draft={view.draftNumber !== undefined}
              badgeLine={saved}
              hidden={hidden}
            />
            {/* The last row of the head, outside the item form: in no Save and no unsaved
                comparison. A draft and an item that is gone have none. */}
            {saved ? (
              <div className={styles.hiddenSwitch}>
                <Choice
                  type="checkbox"
                  checked={view.hiding ?? view.item.teacherOnly}
                  onChange={(next) => actions.onHiddenChange?.(next)}
                  describedBy={view.hidingAlertId}
                >
                  {t('items.hidden.label')}
                </Choice>
                {view.hiding === undefined ? null : (
                  <span className={styles.hiddenSaving}>
                    {t('items.editor.saving')}
                  </span>
                )}
              </div>
            ) : null}
            {notice}
          </div>
          {entry ? (
            <div className={styles.formColumn}>
              <ItemForm
                key={
                  view.formKey ??
                  (view.draftNumber === undefined
                    ? view.item.id
                    : `${view.item.id}:${view.draftNumber}`)
                }
                isDraft={view.draftNumber !== undefined}
                entry={entry}
                draft={view.draft}
                lang={view.lang}
                saving={view.saving ?? false}
                errors={view.errors}
                conflict={view.conflict}
                gone={view.gone ?? false}
                resets={view.resets ?? 0}
                phone={phone}
                actions={actions}
                titleRef={titleRef}
              />
              {view.settings ? (
                <ItemSettingsForm
                  // The item form is keyed by the item's id too.
                  key={`settings:${view.item.id}`}
                  settings={view.settings}
                  autoChecked={entry.autoChecked === true}
                  lang={view.lang}
                  gone={view.gone ?? false}
                  onSave={actions.onSettingsSave}
                />
              ) : null}
            </div>
          ) : null}
          {entry && view.draftNumber === undefined ? (
            <ItemPreview
              key={`${view.item.id}:${view.resets ?? 0}`}
              entry={entry}
              payload={view.draft.payload}
              lang={view.lang}
              phone={phone}
              hidden={hidden}
              settings={view.settings}
            />
          ) : entry ? (
            <DraftPreview entry={entry} phone={phone} />
          ) : null}
        </div>
      )}
    </section>
  )
}
