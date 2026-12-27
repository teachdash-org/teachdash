import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { useTranslation } from 'react-i18next'
import type { UploadedMedia } from '../../api/media'
import { jsonEqual } from '../../pages/useItemDraft'
import { Button } from '../../ui/Button'
import { Choice } from '../../ui/Choice'
import { FieldErrors } from '../../ui/FieldErrors'
import { InfoIcon } from '../../ui/icons'
import { LiveStatus } from '../../ui/LiveStatus'
import { MediaUpload } from '../../ui/MediaUpload'
import { TextArea } from '../../ui/TextArea'
import { TextInput } from '../../ui/TextInput'
import { isBlank } from '../isBlank'
import type { EditorProps } from '../registry'
import { nextStatus } from '../reorder/status'
import { RowList } from '../rowList/RowList'
import { focusKey, newId, type Removing } from '../rowList/rows'
import { useRowFocus } from '../rowList/useRowFocus'
import {
  MAX_EXTRA_LABELS,
  MAX_OTHER_ANSWERS,
  MAX_PICTURES,
  MIN_PICTURES,
} from './limits'
import {
  labelPicturesErrors,
  labelPicturesMessages,
  type Message,
  type Snapshot,
} from './messages'
import { PictureFrame } from './PictureFrame'
import { TextList, type TextEntry } from './TextList'
import {
  mediaUrl,
  modeOf,
  objectOf,
  textOf,
  type LabelPicturesMode,
  type LabelPicturesPayload,
} from './project'
import styles from './Editor.module.css'

const MODES: readonly LabelPicturesMode[] = ['type', 'pick', 'drag']

// A picture as the rows hold it: an empty `mediaId` is a row with no file. The other accepted
// answers belong to the typing mode; a row keeps them in the other modes, unsent.
type Picture = {
  mediaId: string
  label: string
  alt: string
  caption: string
  otherAnswers: string[]
}
type Row = Omit<Picture, 'otherAnswers'> & {
  id: number
  otherAnswers: TextEntry[]
}
type Fields = {
  mode: LabelPicturesMode
  pictures: Picture[]
  extraLabels: string[]
}
type Form = {
  mode: LabelPicturesMode
  rows: Row[]
  extraLabels: TextEntry[]
}

const blank = (): Picture => ({
  mediaId: '',
  label: '',
  alt: '',
  caption: '',
  otherAnswers: [],
})

// What a picture loses with its row beside its label and alt text; blank fields do not count.
const hasTexts = ({ caption, otherAnswers }: Row) =>
  !isBlank(caption) || otherAnswers.some((answer) => !isBlank(answer.text))

const entry = (text: string): TextEntry => ({ id: newId(), text })

// A payload as the Editor reads it: a missing text is "", a blank alt or caption too, an empty
// list of pictures is two blank rows, only the typing mode has other accepted answers, and it
// has no extra labels.
function fieldsFrom(payload: LabelPicturesPayload | null): Fields {
  const { mode, pictures, extraLabels } = objectOf(payload)
  const list = Array.isArray(pictures) ? pictures : []
  return {
    mode: modeOf(mode),
    pictures:
      list.length === 0
        ? [blank(), blank()]
        : list.map((picture) => {
            const { mediaId, label, alt, caption, otherAnswers } =
              objectOf(picture)
            return {
              mediaId: textOf(mediaId),
              label: textOf(label),
              alt: isBlank(textOf(alt)) ? '' : textOf(alt),
              caption: isBlank(textOf(caption)) ? '' : textOf(caption),
              otherAnswers:
                modeOf(mode) === 'type' && Array.isArray(otherAnswers)
                  ? otherAnswers.map(textOf)
                  : [],
            }
          }),
    extraLabels:
      modeOf(mode) !== 'type' && Array.isArray(extraLabels)
        ? extraLabels.map(textOf)
        : [],
  }
}

function formFrom({ mode, pictures, extraLabels }: Fields): Form {
  const rows = pictures.map((picture) => ({
    ...picture,
    id: newId(),
    otherAnswers: picture.otherAnswers.map(entry),
  }))
  return { mode, rows, extraLabels: extraLabels.map(entry) }
}

// What the Editor emits: the texts as typed, no `mediaId` for a row without a file, no blank
// alt or caption, no `otherAnswers` when there is none or outside the typing mode, and no
// `extraLabels` when there is none or in the typing mode (design.md decision 10).
function emit({ mode, rows, extraLabels }: Form): LabelPicturesPayload {
  return {
    mode,
    pictures: rows.map(({ mediaId, label, alt, caption, otherAnswers }) => ({
      ...(mediaId === '' ? {} : { mediaId }),
      label,
      ...(mode !== 'type' || otherAnswers.length === 0
        ? {}
        : { otherAnswers: otherAnswers.map((answer) => answer.text) }),
      ...(isBlank(caption) ? {} : { caption }),
      ...(isBlank(alt) ? {} : { alt }),
    })),
    ...(mode === 'type' || extraLabels.length === 0
      ? {}
      : { extraLabels: extraLabels.map((extra) => extra.text) }),
  }
}

// The picture labels Editor (web-item-label-pictures R1, R2, R8): the mode, 2 to 12 picture rows
// of a thumbnail, "Label", in the typing mode up to 4 other accepted answers, "Caption", "Alt
// text" and an upload control, or "Replace picture" for a row with a file, and in the pick and
// drag modes up to 5 extra labels. It holds the rows itself, each with a local id, and emits the
// payload on each change, never on mount. The pane mounts it anew after a Discard or "Load saved
// version"; otherwise the rows are re-derived only when the payload no longer matches them
// (design.md decision 2).
export function LabelPicturesEditor({
  payload,
  onChange,
  errors,
  lang,
  onBusy,
  registerCheck,
}: EditorProps<LabelPicturesPayload>) {
  const { t, i18n } = useTranslation()
  const modeName = useId()
  const base = useId()
  const warningId = `${base}-warning`
  const modeErrorId = `${base}-mode-error`
  const extraListId = `${base}-extra-list`
  const [form, setForm] = useState(() => formFrom(fieldsFrom(payload)))
  const [removing, setRemoving] = useState<Removing>(null)
  // The rows whose upload control is open over a picture they already have.
  const [replacing, setReplacing] = useState<ReadonlySet<number>>(new Set())
  const [status, setStatus] = useState('')

  // Resync during the render, as React advises for state derived from a prop. Every row gets a
  // new id, so what belonged to the old rows (open controls, uploads) goes with them.
  let current = form
  const derived = fieldsFrom(payload)
  if (!jsonEqual(derived, fieldsFrom(emit(form)))) {
    current = formFrom(derived)
    setForm(current)
    if (removing !== null) setRemoving(null)
  }
  const { mode, rows, extraLabels } = current

  // What the upload callbacks read: two uploads can end before a render.
  const latest = useRef(current)
  useLayoutEffect(() => {
    latest.current = current
  })

  // The rows with a running upload. A control reports nothing when it goes, so the rows that
  // are gone are dropped here.
  const busy = useRef(new Set<number>())
  // The rows whose open replacement ended without a new file (design.md decision 4).
  const failed = useRef(new Set<number>())
  function markBusy(id: number, on: boolean) {
    if (on) busy.current.add(id)
    else busy.current.delete(id)
    onBusy(busy.current.size > 0)
  }
  useEffect(() => {
    const gone = [...busy.current].filter(
      (id) => !rows.some((row) => row.id === id),
    )
    if (gone.length === 0) return
    gone.forEach((id) => busy.current.delete(id))
    onBusy(busy.current.size > 0)
  }, [rows, onBusy])

  // The rows as they stood at the last Save press: the messages go to them by id.
  const snapshot = useRef<Snapshot | undefined>(undefined)
  function takeSnapshot(): Snapshot {
    const { mode, rows, extraLabels } = latest.current
    return {
      mode,
      pictures: rows.map(({ id, mediaId, label, caption, otherAnswers }) => ({
        id,
        mediaId,
        label,
        caption,
        ...(mode === 'type' ? { otherAnswers } : {}),
        notReplaced: failed.current.has(id),
      })),
      extraLabels,
    }
  }
  useEffect(() => {
    registerCheck(() => {
      snapshot.current = takeSnapshot()
      return labelPicturesErrors(snapshot.current)
    })
    return () => registerCheck(null)
  }, [registerCheck])

  // The rows whose file message went with a new file or "Keep the current picture", for the
  // set of errors it was part of.
  const [settled, setSettled] = useState<{
    errors: typeof errors
    ids: ReadonlySet<number>
  }>({ errors, ids: new Set() })
  function settle(id: number) {
    failed.current.delete(id)
    setSettled((before) => ({
      errors,
      ids: new Set([...(before.errors === errors ? before.ids : []), id]),
    }))
  }

  // Built once per set of errors (and UI language); a later edit changes nothing. A code with
  // no message of its own and none of `fieldErrors` shows nothing.
  const shown = useMemo(() => {
    const number = new Intl.NumberFormat(i18n.language)
    const text = (message: Message | undefined) => {
      if (message === undefined || !i18n.exists(message.key)) return undefined
      const values = { ...message.values }
      for (const name of ['max', 'min']) {
        if (values[name] !== undefined) {
          values[name] = number.format(Number(values[name]))
        }
      }
      return t(message.key, values)
    }
    const each = (messages: ReadonlyMap<number, Message>) =>
      new Map(
        [...messages].flatMap(([id, message]) => {
          const shownText = text(message)
          return shownText === undefined ? [] : [[id, shownText] as const]
        }),
      )
    const list = (messages: readonly Message[]) =>
      messages.flatMap((message) => {
        const shownText = text(message)
        return shownText === undefined ? [] : [shownText]
      })
    // eslint-disable-next-line react-hooks/refs -- the Save press's snapshot, read when the errors arrive
    const taken = snapshot.current ?? { ...takeSnapshot(), remounted: true }
    const placed = labelPicturesMessages(errors, taken)
    return {
      // the file of each row at the press: its file message is about that file only
      files: new Map(taken.pictures.map((row) => [row.id, row.mediaId])),
      mode: text(placed.mode),
      media: each(placed.media),
      label: each(placed.label),
      alt: each(placed.alt),
      caption: each(placed.caption),
      answer: each(placed.answer),
      answerList: new Map(
        [...placed.answerList].map(([id, messages]) => [id, list(messages)]),
      ),
      list: list(placed.list),
      extra: each(placed.extra),
      extraList: list(placed.extraList),
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [errors, i18n.language])

  // "Add picture" focuses the new row's "Choose file"; the dialog's fallback is the first label.
  const focus = useRowFocus({ fallback: 'input' })
  const { register } = focus
  // The upload area of each row; its first button is "Choose file" or "Replace picture".
  const areas = useRef(new Map<number, HTMLElement>())
  const format = new Intl.NumberFormat(i18n.language)

  function change(next: Form) {
    latest.current = next
    setForm(next)
    onChange(emit(next))
  }

  function editRow(id: number, patch: Partial<Row>) {
    const form = latest.current
    change({
      ...form,
      rows: form.rows.map((row) =>
        row.id === id ? { ...row, ...patch } : row,
      ),
    })
  }

  function setOpen(id: number, open: boolean) {
    setReplacing((before) => {
      const next = new Set(before)
      if (open) next.add(id)
      else next.delete(id)
      return next
    })
  }

  function uploaded(id: number, media: UploadedMedia) {
    const at = latest.current.rows.findIndex((row) => row.id === id)
    if (at < 0) return
    // read before the control goes: the focus moves only when it would be lost
    const active = document.activeElement
    if (
      active === null ||
      active === document.body ||
      areas.current.get(id)?.contains(active)
    ) {
      focus.focusAfter(focusKey('area', id))
    }
    setOpen(id, false)
    settle(id)
    const message = t('items.labelPictures.uploaded', {
      number: format.format(at + 1),
    })
    setStatus((before) => nextStatus(before, message))
    editRow(id, { mediaId: media.id })
  }

  function add() {
    const row = { ...blank(), id: newId(), otherAnswers: [] }
    focus.focusAdded(focusKey('area', row.id))
    change({ ...current, rows: [...rows, row] })
  }

  function confirmRemove(id: number) {
    const at = rows.findIndex((row) => row.id === id)
    setRemoving(null)
    if (at < 0) return
    const next = rows.filter((row) => row.id !== id)
    // the row that took its place, else (the last one went) the one before it
    const target = next[at] ?? next[at - 1]
    focus.focusAfter(target === undefined ? null : focusKey('label', target.id))
    change({ ...current, rows: next })
  }

  const contentLang = lang || undefined
  const hasExtras = extraLabels.length > 0
  const hasAnswers = rows.some((row) => row.otherAnswers.length > 0)
  // Each kind of kept text has its own warning and note (design.md "Both kinds of kept text"):
  // the warning while its inputs are on the screen, the note while the mode hides them.
  const typing = mode === 'type'
  const warned = typing ? hasAnswers : hasExtras
  const cleared = (typing ? hasExtras : hasAnswers)
    ? t(`items.labelPictures.${typing ? 'extra' : 'answers'}.cleared`)
    : ''

  return (
    <>
      <div className={styles.modeGroup}>
        <fieldset
          className={styles.modes}
          aria-describedby={warned ? warningId : undefined}
        >
          <legend className={styles.legend}>
            {t('items.labelPictures.mode.legend')}
          </legend>
          <div className={styles.radios}>
            {MODES.map((value) => (
              <Choice
                key={value}
                type="radio"
                name={modeName}
                checked={mode === value}
                invalid={shown.mode !== undefined && mode === value}
                describedBy={shown.mode === undefined ? undefined : modeErrorId}
                onChange={() => change({ ...current, mode: value })}
              >
                {t(`items.labelPictures.mode.${value}`)}
              </Choice>
            ))}
          </div>
          <FieldErrors
            id={modeErrorId}
            messages={shown.mode === undefined ? [] : [shown.mode]}
          />
        </fieldset>
        <p className={styles.note}>
          {t(`items.labelPictures.mode.hint.${mode}`)}
        </p>
        {warned ? (
          <p id={warningId} className={styles.note}>
            {t(
              `items.labelPictures.${typing ? 'answers' : 'extra'}.willRemove`,
            )}
          </p>
        ) : null}
        {cleared === '' ? null : (
          <p className={`${styles.note} ${styles.cleared}`}>
            <InfoIcon size="small" />
            {cleared}
          </p>
        )}
        <LiveStatus message={cleared} />
      </div>
      <RowList
        rows={rows}
        min={MIN_PICTURES}
        max={MAX_PICTURES}
        focus={focus}
        onMove={(next, focusName) => {
          focus.focusAfter(focusName)
          change({ ...current, rows: next })
        }}
        onAdd={add}
        onRemove={confirmRemove}
        removing={removing}
        setRemoving={setRemoving}
        copy={{
          label: t('items.labelPictures.label'),
          // the typing mode lets two pictures share a label
          hint: t(
            mode === 'type'
              ? 'items.labelPictures.hintType'
              : 'items.labelPictures.hint',
          ),
          add: t('items.labelPictures.add'),
          remove: t('items.labelPictures.remove'),
          removeFor: (index) =>
            t('items.labelPictures.removeFor', {
              number: format.format(index + 1),
            }),
          heading: (index) =>
            t('items.labelPictures.rowName', {
              number: format.format(index + 1),
            }),
          dialog: (index) => {
            const number = format.format(index + 1)
            return {
              title: t('items.labelPictures.removeDialog.title', { number }),
              body: t(
                hasTexts(rows[index])
                  ? 'items.labelPictures.removeDialog.bodyTexts'
                  : 'items.labelPictures.removeDialog.body',
                { number },
              ),
              cancel: t('items.labelPictures.removeDialog.cancel'),
              confirm: t('items.labelPictures.removeDialog.confirm'),
            }
          },
        }}
        counters={[
          {
            text: t('items.labelPictures.counter', {
              count: format.format(rows.length),
              max: format.format(MAX_PICTURES),
            }),
          },
        ]}
        messages={shown.list}
        status={status}
      >
        {(row, index, headingId) => {
          const hasFile = row.mediaId !== ''
          const open = !hasFile || replacing.has(row.id)
          const fileMessage =
            (settled.errors === errors && settled.ids.has(row.id)) ||
            shown.files.get(row.id) !== row.mediaId
              ? undefined
              : shown.media.get(row.id)
          const fileNameId = `${base}-file-${row.id}`
          const fileErrorId = `${base}-file-error-${row.id}`
          return (
            <div className={styles.content}>
              <div className={styles.picture}>
                <div className={styles.thumbnail}>
                  <PictureFrame
                    url={hasFile ? mediaUrl(row.mediaId) : undefined}
                    alt={
                      isBlank(row.alt)
                        ? t('items.labelPictures.view.pictureName', {
                            number: format.format(index + 1),
                          })
                        : row.alt
                    }
                    altLang={isBlank(row.alt) ? undefined : contentLang}
                    failedText={t('items.labelPictures.view.loadFailed')}
                  />
                </div>
                <div className={styles.fields}>
                  <TextInput
                    flush
                    label={t('items.labelPictures.pictureLabel')}
                    value={row.label}
                    lang={contentLang}
                    autoComplete="off"
                    inputRef={register(focusKey('label', row.id))}
                    error={shown.label.get(row.id)}
                    onChange={(label) => editRow(row.id, { label })}
                  />
                  {typing ? (
                    <TextList
                      entries={row.otherAnswers}
                      max={MAX_OTHER_ANSWERS}
                      focus={focus}
                      part="answer"
                      addName={focusKey('add-answer', row.id)}
                      lang={contentLang}
                      errors={shown.answer}
                      listId={`${base}-answers-${row.id}`}
                      listMessages={shown.answerList.get(row.id) ?? []}
                      itemName={(at) =>
                        t('items.labelPictures.answers.item', {
                          number: format.format(at + 1),
                        })
                      }
                      removeKey="items.labelPictures.answers.remove"
                      removeContext={(answer) =>
                        t('items.labelPictures.answers.removeContext', {
                          answer,
                          number: format.format(index + 1),
                        })
                      }
                      addText={t('items.labelPictures.answers.add')}
                      addLabel={t('items.labelPictures.answers.addFor', {
                        number: format.format(index + 1),
                      })}
                      counter={
                        row.otherAnswers.length === 0
                          ? undefined
                          : t('items.labelPictures.answers.counter', {
                              count: format.format(row.otherAnswers.length),
                              max: format.format(MAX_OTHER_ANSWERS),
                            })
                      }
                      onChange={(otherAnswers) =>
                        editRow(row.id, { otherAnswers })
                      }
                    />
                  ) : null}
                  <TextArea
                    flush
                    label={t('items.labelPictures.caption')}
                    hint={t('items.labelPictures.captionHint')}
                    rows={2}
                    value={row.caption}
                    error={shown.caption.get(row.id)}
                    lang={contentLang}
                    onChange={(caption) => editRow(row.id, { caption })}
                  />
                  <TextInput
                    flush
                    label={t('items.labelPictures.alt')}
                    hint={t('items.labelPictures.altHint')}
                    value={row.alt}
                    error={shown.alt.get(row.id)}
                    lang={contentLang}
                    autoComplete="off"
                    onChange={(alt) => editRow(row.id, { alt })}
                  />
                </div>
              </div>
              <div
                role="group"
                tabIndex={-1}
                aria-labelledby={`${headingId} ${fileNameId}`}
                aria-invalid={fileMessage === undefined ? undefined : true}
                aria-describedby={
                  fileMessage === undefined ? undefined : fileErrorId
                }
                className={styles.upload}
                ref={(element) => {
                  if (element === null) areas.current.delete(row.id)
                  else areas.current.set(row.id, element)
                  register(focusKey('area', row.id))(
                    element?.querySelector('button') ?? null,
                  )
                }}
              >
                <span id={fileNameId} className={styles.hidden}>
                  {t('items.labelPictures.file')}
                </span>
                {open ? (
                  <MediaUpload
                    kind="image"
                    endpoint="teacher"
                    label={t('items.labelPictures.file')}
                    onBusyChange={(on) => {
                      // a success is reported right after, and clears the mark
                      if (on || !hasFile) failed.current.delete(row.id)
                      else failed.current.add(row.id)
                      markBusy(row.id, on)
                    }}
                    onUploaded={(media) => uploaded(row.id, media)}
                  />
                ) : (
                  <Button
                    variant="quiet"
                    onClick={() => {
                      focus.focusAfter(focusKey('area', row.id))
                      setOpen(row.id, true)
                    }}
                  >
                    {t('items.labelPictures.replace')}
                  </Button>
                )}
                {open && hasFile ? (
                  <Button
                    variant="quiet"
                    onClick={() => {
                      // the control's running upload ends with it, unreported
                      markBusy(row.id, false)
                      settle(row.id)
                      focus.focusAfter(focusKey('area', row.id))
                      setOpen(row.id, false)
                    }}
                  >
                    {t('items.labelPictures.keep')}
                  </Button>
                ) : null}
                <FieldErrors
                  id={fileErrorId}
                  messages={fileMessage === undefined ? [] : [fileMessage]}
                />
              </div>
            </div>
          )
        }}
      </RowList>
      {mode === 'type' ? null : (
        <fieldset className={styles.extras}>
          <legend className={styles.legend}>
            {t('items.labelPictures.extra.label')}
          </legend>
          <TextList
            entries={extraLabels}
            max={MAX_EXTRA_LABELS}
            focus={focus}
            part="extra"
            addName="add-extra"
            lang={contentLang}
            errors={shown.extra}
            listId={extraListId}
            listMessages={shown.extraList}
            itemName={(index) =>
              t('items.labelPictures.extra.item', {
                number: format.format(index + 1),
              })
            }
            removeKey="items.labelPictures.extra.remove"
            removeContext={(subject) => subject}
            addText={t('items.labelPictures.extra.add')}
            counter={t('items.labelPictures.extra.counter', {
              count: format.format(extraLabels.length),
              max: format.format(MAX_EXTRA_LABELS),
            })}
            onChange={(next) => change({ ...current, extraLabels: next })}
          />
        </fieldset>
      )}
    </>
  )
}
