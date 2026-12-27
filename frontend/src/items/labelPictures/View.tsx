import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
} from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../ui/Button'
import { FieldError } from '../../ui/FieldError'
import { LiveStatus } from '../../ui/LiveStatus'
import { Select } from '../../ui/Select'
import { TextInput } from '../../ui/TextInput'
import { PlainText } from '../PlainText'
import type { ViewProps } from '../registry'
import { nextStatus } from '../reorder/status'
import { PictureFrame } from './PictureFrame'
import { unitMessage } from './answerMessages'
import { fit, fits, placements, type Answer } from './answer'
import type { LabelPicturesContent } from './project'
import styles from './View.module.css'

// Where focus goes after a press: a label of the list by its index, or the button under a
// picture by the picture's index, and whether a pointer made the press (then the focus call
// carries `preventScroll`, so a tap does not make the page jump).
type Target = { part: 'bank' | 'picture'; at: number; pointer: boolean }

// The view of a picture labels item as students see it (web-item-label-pictures R3). Each picture
// is named by its alt text or "Picture n", never by its label. The UI strings carry the UI
// language, since the box around the View has the course's. The answers are local: nothing is
// sent, and they start again when the mode, the pictures or the labels change. In the drag mode
// a label is picked from the list and put on a picture; a label is known by its index in the
// received list, so equal texts stay apart, and is used once (R4).
//
// With `onAnswer` the type and pick modes are controlled by the answer frame (R5): the View shows
// `fit(answer)`, keeps no copy of it, reports the whole fitted array on every change, and when
// it mounts or the picture count or the pool's set of texts changes while `answer` does not
// fit. `disabled` is native; `errors` mark pictures, a mark leaving when its picture's value
// changes (once for each `errors` object). The drag mode is controlled the same way (R6): a
// picture's value is the text of the label on it, found by text in the pool, so the pool's order
// never matters; only the selected label is the View's own, cleared when the list of labels
// changes, and a mark stands on the picture's cell group (a `div`, always script-focusable).
export function LabelPicturesView({
  content,
  lang,
  answer: given,
  onAnswer,
  disabled,
  errors,
}: ViewProps<LabelPicturesContent, Answer>) {
  const { t, i18n } = useTranslation()
  const ui = i18n.resolvedLanguage ?? i18n.language
  const format = new Intl.NumberFormat(i18n.language)
  const labels = content.labels ?? []
  const controlled = onAnswer !== undefined
  const drag = content.mode === 'drag'
  // Uncontrolled: everything starts again when the mode, the pictures or the labels change.
  // Controlled: only the selected label does, when the list of labels changes (D5).
  const key = controlled
    ? JSON.stringify([content.mode, labels])
    : JSON.stringify([
        content.mode,
        content.pictures.map((picture) => picture.url),
        labels,
      ])
  // By the picture's index: the typed text, or the index of the chosen label. `picked` is the
  // label selected in the drag mode.
  type State = {
    key: string
    values: Record<number, string>
    picked: number | null
  }
  const start: State = { key, values: {}, picked: null }
  const [state, setState] = useState(start)
  if (state.key !== key) setState(start)
  const { values, picked } = state.key === key ? state : start
  const answer = (index: number, value: string) =>
    setState({ key, values: { ...values, [index]: value }, picked })
  const [status, setStatus] = useState('')
  const bankId = useId()
  const messageIds = useId()
  const captionIds = useId()
  const nodes = useRef(new Map<string, HTMLButtonElement>())
  const target = useRef<Target | null>(null)

  // The controlled mode: the shown value is `fit(answer)`.
  const count = content.pictures.length
  const shown: Answer = controlled ? fit(given, content) : []
  // The pool as a set of texts: a reorder of the same texts reports nothing.
  const poolSet =
    content.mode === 'type' ? '' : JSON.stringify([...new Set(labels)].sort())
  // The drag mode: the pool entry under each picture, the entries placed and the list's rest.
  const slots = controlled && drag ? placements(shown, labels) : []
  const slotOf = (index: number): number | undefined =>
    controlled
      ? (slots[index] ?? undefined)
      : values[index] === undefined
        ? undefined
        : Number(values[index])
  const placed = drag
    ? controlled
      ? slots.filter((at) => at !== null)
      : Object.values(values).map(Number)
    : []
  const bank = drag
    ? labels.map((_, at) => at).filter((at) => !placed.includes(at))
    : []
  // A selected label that left the list (placed by a new answer) is no selection.
  const selected = picked !== null && bank.includes(picked) ? picked : null
  const latest = useRef({ answer: given, onAnswer, content })
  useEffect(() => {
    latest.current = { answer: given, onAnswer, content }
  })
  // The fitted array is reported when the View mounts and when the picture count or the pool's
  // set of texts changes, only when `answer` does not already fit (R5-S1), so a first Check never
  // posts a missing or a longer array.
  useEffect(() => {
    const { answer, onAnswer: report, content: now } = latest.current
    if (controlled && report && !fits(answer, now)) report(fit(answer, now))
  }, [controlled, count, poolSet])

  // The pictures whose value changed since `errors` last changed (their marks are hidden), and
  // the values they were compared with. Reset in the render that receives a new `errors`
  // identity, never in an effect: the frame's focus effect reads the marked inputs in the commit
  // that applies the errors (D7).
  const [record, setRecord] = useState<{
    errors: typeof errors
    values: Answer | null
    changed: readonly number[]
  }>({ errors, values: null, changed: [] })
  let seen = record
  if (controlled) {
    if (errors !== record.errors || record.values === null) {
      seen = { errors, values: shown, changed: [] }
    } else {
      const before = record.values
      const moved = shown.flatMap((text, at) =>
        (before[at] ?? null) !== text && !record.changed.includes(at)
          ? [at]
          : [],
      )
      if (moved.length > 0 || before.length !== shown.length) {
        seen = {
          errors,
          values: shown,
          changed: [...record.changed, ...moved],
        }
      }
    }
  }
  if (seen !== record) setRecord(seen)

  // The input or select of each picture, and the picture that last had focus: a re-read that
  // removes it moves focus to the last remaining one (D13), never while the frame has the View
  // disabled (its restore applies after the request). A blur counts only while the control is
  // still in the page, since removing a control may blur it too.
  const controls = useRef(new Map<number, HTMLElement>())
  const focused = useRef<number | null>(null)
  useLayoutEffect(() => {
    const at = focused.current
    if (!controlled || drag || at === null || at < count) return
    focused.current = null
    if (disabled || count === 0) return
    const active = document.activeElement
    if (active !== null && active !== document.body) return
    controls.current.get(count - 1)?.focus()
  })

  // The drag mode, D13: a page re-read (a new list of labels or picture count) that leaves the
  // control that had focus gone or disabled moves focus to the first label of the list, else
  // to the cell group of that control's picture, else of the first picture; never while the
  // frame has the View disabled (its restore applies after the request).
  const lastFocus = useRef<{ node: HTMLElement; picture: number } | null>(null)
  const read = useRef(JSON.stringify([labels, count]))
  const groups = useRef(new Map<number, HTMLElement>())
  const pictureList = useRef<HTMLUListElement | null>(null)
  useLayoutEffect(() => {
    const now = JSON.stringify([labels, count])
    if (read.current === now) return
    read.current = now
    const last = lastFocus.current
    if (!controlled || !drag || last === null || disabled) return
    const gone =
      !last.node.isConnected ||
      (last.node instanceof HTMLButtonElement && last.node.disabled)
    if (!gone) return
    const active = document.activeElement
    if (active !== null && active !== document.body && active !== last.node) {
      return
    }
    lastFocus.current = null
    const first = bank[0]
    const picture = last.picture >= 0 && last.picture < count ? last.picture : 0
    if (first !== undefined) nodes.current.get(`bank-${first}`)?.focus()
    else groups.current.get(picture)?.focus()
  })

  // Focus goes to the control the press computed, once the DOM holds it.
  useLayoutEffect(() => {
    const goal = target.current
    if (goal === null) return
    target.current = null
    nodes.current
      .get(`${goal.part}-${goal.at}`)
      ?.focus(goal.pointer ? { preventScroll: true } : undefined)
  })

  if (content.pictures.length === 0) {
    return (
      <p className={styles.empty} lang={ui}>
        {t('items.labelPictures.view.empty')}
      </p>
    )
  }

  // The options are indexes, so a label is never looked up as a key of an object.
  const options = labels.map((_, at) => String(at))
  const optionTexts = Object.fromEntries([
    ['', t('items.labelPictures.view.choose')],
    ...labels.map((label, at) => [String(at), label]),
  ])
  const optionLangs = Object.fromEntries(
    lang ? options.map((option) => [option, lang]) : [],
  )

  const announce = (message: string) =>
    setStatus((before) => nextStatus(before, message))
  const register =
    (part: Target['part'], at: number) => (node: HTMLButtonElement | null) => {
      if (node) nodes.current.set(`${part}-${at}`, node)
      else nodes.current.delete(`${part}-${at}`)
    }
  // A click with a detail above 0 comes from a pointer; a key press gives 0.
  const goTo = (
    part: Target['part'],
    at: number,
    event: MouseEvent<HTMLButtonElement>,
  ) => {
    target.current = { part, at, pointer: event.detail > 0 }
  }

  const choose = (at: number) => {
    const unselect = selected === at
    setState({ key, values, picked: unselect ? null : at })
    announce(
      t(
        `items.labelPictures.view.live.${unselect ? 'unselected' : 'selected'}`,
        {
          label: labels[at],
        },
      ),
    )
  }
  const put = (index: number, event: MouseEvent<HTMLButtonElement>) => {
    if (selected === null) return
    const at = bank.indexOf(selected)
    const next = bank[at + 1] ?? bank[at - 1]
    if (next === undefined) goTo('picture', index, event)
    else goTo('bank', next, event)
    if (controlled) {
      onAnswer?.(
        shown.map((text, picture) =>
          picture === index ? labels[selected] : text,
        ),
      )
      setState({ key, values, picked: null })
    } else {
      setState({
        key,
        values: { ...values, [index]: String(selected) },
        picked: null,
      })
    }
    const text = t('items.labelPictures.view.live.placed', {
      label: labels[selected],
      number: format.format(index + 1),
    })
    announce(
      placed.length + 1 === content.pictures.length
        ? `${text} ${t('items.labelPictures.view.live.allPlaced')}`
        : text,
    )
  }
  // Takes the label of a picture back; a selected label stays selected, and the focus with it
  // stays on the picture's button, which puts it there.
  const take = (index: number, event: MouseEvent<HTMLButtonElement>) => {
    const at = slotOf(index) ?? 0
    if (controlled) {
      const rest = shown.map((text, picture) =>
        picture === index ? null : text,
      )
      onAnswer?.(rest)
      const left = placements(rest, labels)
      const back = labels.findIndex(
        (label, entry) => label === labels[at] && !left.includes(entry),
      )
      if (selected === null) goTo('bank', back, event)
      else goTo('picture', index, event)
    } else {
      const rest = { ...values }
      delete rest[index]
      if (selected === null) goTo('bank', at, event)
      else goTo('picture', index, event)
      setState({ key, values: rest, picked })
    }
    announce(
      t('items.labelPictures.view.live.taken', {
        label: labels[at],
        number: format.format(index + 1),
      }),
    )
  }
  const startAgain = (event: MouseEvent<HTMLButtonElement>) => {
    goTo('bank', 0, event)
    if (controlled) {
      onAnswer?.(shown.map(() => null))
      setState({ key, values: {}, picked: null })
    } else setState(start)
    announce(t('items.labelPictures.view.live.reset'))
  }

  // The message of a marked picture: the first code of its `errors`, while its value has not
  // changed since `errors` last did (D7).
  const markOf = (index: number): string | undefined => {
    const codes = controlled && !seen.changed.includes(index) && errors?.[index]
    if (!Array.isArray(codes) || codes.length === 0) return undefined
    const message = unitMessage(codes[0], (name) => i18n.exists(name))
    return t(message.key, message.values)
  }

  // The id of a picture's caption, which describes the control under it (R8).
  const captionOf = (index: number): string | undefined =>
    content.pictures[index].caption === undefined
      ? undefined
      : `${captionIds}-${index}`

  const dropButton = (index: number) => {
    const number = format.format(index + 1)
    const at = slotOf(index)
    const error = markOf(index)
    const messageId = `${messageIds}-${index}`
    return (
      <div lang={ui} className={styles.control}>
        <div
          ref={(node) => {
            if (node) groups.current.set(index, node)
            else groups.current.delete(index)
          }}
          role="group"
          className={styles.group}
          aria-label={t('items.labelPictures.view.answer', { number })}
          tabIndex={-1}
          aria-invalid={error === undefined ? undefined : 'true'}
          aria-describedby={error === undefined ? undefined : messageId}
        >
          <button
            ref={register('picture', index)}
            type="button"
            className={at === undefined ? styles.target : styles.placed}
            lang={ui}
            aria-label={
              at === undefined
                ? t('items.labelPictures.view.targetFor', { number })
                : t('items.labelPictures.view.placedFor', {
                    label: labels[at],
                    number,
                  })
            }
            aria-describedby={captionOf(index)}
            disabled={
              (at === undefined && selected === null) ||
              (controlled && disabled === true)
            }
            onClick={(event) =>
              at === undefined ? put(index, event) : take(index, event)
            }
          >
            {at === undefined ? (
              t('items.labelPictures.view.target')
            ) : (
              <PlainText text={labels[at]} lang={lang || undefined} />
            )}
          </button>
        </div>
        {error === undefined ? null : (
          <FieldError id={messageId}>{error}</FieldError>
        )}
      </div>
    )
  }

  const control = (index: number): ReactNode => {
    if (drag) return dropButton(index)
    const label = t('items.labelPictures.view.answer', {
      number: format.format(index + 1),
    })
    const type = content.mode === 'type'
    const text = shown[index] ?? null
    // The select's value is the index of the shown label, never the text.
    const value = controlled
      ? type
        ? (text ?? '')
        : text === null
          ? ''
          : String(labels.indexOf(text))
      : (values[index] ?? '')
    const change = (next: string) => {
      if (!controlled) return answer(index, next)
      const chosen = next === '' ? null : type ? next : labels[Number(next)]
      onAnswer?.(shown.map((was, at) => (at === index ? chosen : was)))
    }
    const error = markOf(index)
    const register = (node: HTMLElement | null) => {
      if (node) controls.current.set(index, node)
      else controls.current.delete(index)
    }
    return (
      <div lang={ui}>
        {type ? (
          <TextInput
            label={label}
            value={value}
            onChange={change}
            autoComplete="off"
            lang={lang || undefined}
            disabled={controlled && disabled}
            error={error}
            describedBy={captionOf(index)}
            inputRef={register}
            flush
          />
        ) : (
          <Select
            label={label}
            value={value}
            onChange={change}
            options={['', ...options]}
            labels={optionTexts}
            optionLang={optionLangs}
            disabled={controlled && disabled}
            error={error}
            describedBy={captionOf(index)}
            inputRef={register}
            flush
          />
        )}
      </div>
    )
  }

  return (
    <div
      className={styles.view}
      onFocus={(event) => {
        const node = event.target as HTMLElement
        lastFocus.current = {
          node,
          picture: Array.from(pictureList.current?.children ?? []).findIndex(
            (cell) => cell.contains(node),
          ),
        }
      }}
      onBlur={(event) => {
        const node = event.target as HTMLElement
        const enabled = !(node instanceof HTMLButtonElement && node.disabled)
        if (node.isConnected && enabled) lastFocus.current = null
      }}
    >
      {drag ? (
        <>
          <p className={styles.hint} lang={ui}>
            {t('items.labelPictures.view.hint')}
          </p>
          <div className={styles.bank}>
            <p id={bankId} className={styles.caption} lang={ui}>
              {t('items.labelPictures.view.bankName')}
            </p>
            {bank.length === 0 ? (
              <p className={styles.bankEmpty} lang={ui}>
                {t('items.labelPictures.view.bankEmpty')}
              </p>
            ) : (
              <ul className={styles.labels} aria-labelledby={bankId}>
                {bank.map((at) => (
                  // keyed by text and occurrence, not by position: a reordered pool keeps its
                  // nodes (and focus), and a label that leaves the pool is gone
                  <li
                    key={`${labels[at]}-${labels.slice(0, at).filter((text) => text === labels[at]).length}`}
                  >
                    <button
                      ref={register('bank', at)}
                      type="button"
                      className={styles.label}
                      aria-pressed={selected === at}
                      disabled={controlled && disabled === true}
                      onClick={() => choose(at)}
                    >
                      <PlainText text={labels[at]} lang={lang || undefined} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      ) : null}
      <ul className={styles.pictures} ref={pictureList}>
        {content.pictures.map((picture, index) => {
          const frame = (
            <PictureFrame
              url={picture.url}
              alt={
                picture.alt ??
                t('items.labelPictures.view.pictureName', {
                  number: format.format(index + 1),
                })
              }
              altLang={picture.alt === undefined ? ui : lang || undefined}
              failedText={t('items.labelPictures.view.loadFailed')}
              textLang={ui}
              lazy
            />
          )
          return (
            <li
              key={index}
              className={
                picture.caption === undefined ? styles.cell : styles.captioned
              }
              onFocus={() => (focused.current = index)}
              onBlur={(event) => {
                if (event.currentTarget.isConnected) focused.current = null
              }}
            >
              {picture.caption === undefined ? (
                frame
              ) : (
                <figure className={styles.figure}>
                  {frame}
                  <figcaption
                    id={captionOf(index)}
                    className={styles.pictureCaption}
                  >
                    <PlainText
                      text={picture.caption}
                      lang={lang || undefined}
                    />
                  </figcaption>
                </figure>
              )}
              {control(index)}
            </li>
          )
        })}
      </ul>
      {drag ? (
        // no box of its own: it only carries the UI language
        <div className={styles.foot} lang={ui}>
          <div className={styles.start}>
            <Button
              variant="quiet"
              disabled={
                placed.length === 0 || (controlled && disabled === true)
              }
              onClick={startAgain}
            >
              {t('items.labelPictures.view.startAgain')}
            </Button>
          </div>
          <LiveStatus message={status} />
        </div>
      ) : null}
    </div>
  )
}
