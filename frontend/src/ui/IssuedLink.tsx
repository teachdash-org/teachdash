import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from './Button'
import { ButtonRow } from './ButtonRow'
import styles from './IssuedLink.module.css'
import { StatusMessage } from './StatusMessage'

type CopyResult = 'copied' | 'manual'
// A result carries the link it belongs to, so it is never shown on another link's box.
export type CopyStatus = 'idle' | { link: string; result: CopyResult }
// What a moved box takes over from the old one: the focused control (`index` -1 when focus was
// outside the box) and a "Copy" that is not answered yet (`pending`).
export type IssuedLinkFocus = {
  link: string
  index: number
  pending?: Promise<CopyResult>
}

// Focuses the field with a caret before the first character, so the link is read from its
// start (a focused field would otherwise show its end).
function focusAtStart(field: HTMLInputElement) {
  field.setSelectionRange(0, 0)
  field.focus()
  field.scrollLeft = 0
}

// Selects the whole link for copying by hand, with its start in view. `select()` alone
// selects nothing in a read-only field on iOS Safari.
function selectFromStart(field: HTMLInputElement) {
  field.focus()
  field.select()
  field.setSelectionRange(0, field.value.length)
  field.scrollLeft = 0
}

// `onClose` is optional: without it there is no Close button. `label` and `note` come from the
// owner; without them the link is a one-time link for `name` (the password links). `actions`
// are extra buttons after Copy.
// Shows a link once, as plain text in a read-only field (never as an <a>).
// When the owner moves the box (a new element), it can keep the copy status in its own state
// (`copy`, `onCopyChange`) and a `focusMemoryRef` ref. Focus transfers only if it was
// inside the old box immediately before removal and hasn't moved to another control. A pending
// "Copy" moves with the box, and the moved box shows its result.
export function IssuedLink({
  name = '',
  link,
  label,
  note,
  onClose,
  actions,
  disabled,
  focusOnMount,
  onFocusedOnMount,
  copy: givenCopy,
  onCopyChange,
  focusMemoryRef,
  bare,
}: {
  name?: string
  link: string
  label?: string
  note?: string
  onClose?: () => void
  actions?: ReactNode
  // Copy is disabled while the owner has a request running.
  disabled?: boolean
  // The field takes focus when the box appears (after the owner created the link).
  focusOnMount?: boolean
  // Called once the field took that focus, so the owner can spend the request.
  onFocusedOnMount?: () => void
  copy?: CopyStatus
  onCopyChange?: (copy: CopyStatus) => void
  focusMemoryRef?: RefObject<IssuedLinkFocus | null>
  // Only the box's content, for an owner that has its own box. `focusMemoryRef` does not work
  // with it: there is no box element to read.
  bare?: boolean
}) {
  const { t } = useTranslation()
  const id = useId()
  const input = useRef<HTMLInputElement>(null)
  const box = useRef<HTMLElement>(null)
  // A newer press or a cancel drops an older press's result.
  const presses = useRef(0)
  const repeatWaiting = useRef(false)
  // The answer of the newest press while it is awaited.
  const pending = useRef<Promise<CopyResult>>(undefined)
  const [ownCopy, setOwnCopy] = useState<CopyStatus>('idle')
  const copy = givenCopy ?? ownCopy
  const result = copy !== 'idle' && copy.link === link ? copy.result : undefined
  const setCopy = (next: CopyStatus) => {
    setOwnCopy(next)
    onCopyChange?.(next)
  }

  // Shows the answer of `press`, unless it was dropped or a newer press was made.
  function follow(
    answer: Promise<CopyResult>,
    press: number,
    onFailure?: () => void,
  ) {
    pending.current = answer
    void answer.then((outcome) => {
      if (press !== presses.current) return
      pending.current = undefined
      repeatWaiting.current = false
      if (outcome === 'manual') onFailure?.()
      setCopy({ link, result: outcome })
    })
  }

  useEffect(() => {
    if (!focusOnMount || !input.current) return
    focusAtStart(input.current)
    onFocusedOnMount?.()
    // Only a change of the request matters, not the owner's callback.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusOnMount])

  useLayoutEffect(() => {
    const element = box.current
    if (!element || !focusMemoryRef) return

    const document = element.ownerDocument
    const controls = () => [
      ...element.querySelectorAll<HTMLElement>('input, button'),
    ]
    const previous = focusMemoryRef.current
    focusMemoryRef.current = null
    if (previous?.link === link && document.activeElement === document.body) {
      const control = controls()[previous.index]
      if (control instanceof HTMLInputElement) {
        // After a failed copy the link stays selected, so it can be copied by hand.
        if (result === 'manual') selectFromStart(control)
        else focusAtStart(control)
      } else control?.focus()
    }
    // A moved box follows the "Copy" that was pending in the old one.
    if (previous?.link === link && previous.pending) {
      follow(previous.pending, ++presses.current, () => {
        // Focus the person has elsewhere is not taken.
        if (input.current && element.contains(document.activeElement)) {
          selectFromStart(input.current)
        }
      })
    }

    return () => {
      // Layout cleanup runs while the old controls are still attached.
      const focused = controls().findIndex(
        (control) => control === document.activeElement,
      )
      focusMemoryRef.current =
        focused === -1 && !pending.current
          ? null
          : { link, index: focused, pending: pending.current }
    }
    // `result` is not a dependency: a run for a new result would follow again a press that the
    // same commit dropped.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `follow` and `result` are read for a memory of this link, which only a box that has just mounted finds
  }, [focusMemoryRef, link])

  // A layout effect: a write that settles after the new link is on screen is already dropped.
  useLayoutEffect(
    () => () => {
      presses.current++
      repeatWaiting.current = false
      pending.current = undefined
    },
    [link, disabled],
  )

  function onCopy() {
    const press = ++presses.current
    const repeat = result !== undefined || repeatWaiting.current
    repeatWaiting.current = repeat
    // The same text again is announced only after the region was empty for a moment.
    if (repeat) setCopy('idle')
    const answer = async (): Promise<CopyResult> => {
      let outcome: CopyResult = 'copied'
      try {
        // Called before any wait, while the click's user activation lasts.
        await navigator.clipboard.writeText(link)
      } catch {
        outcome = 'manual'
        if (press === presses.current && input.current) {
          selectFromStart(input.current)
        }
      }
      if (repeat) await new Promise((resolve) => setTimeout(resolve, 100))
      return outcome
    }
    follow(answer(), press)
  }

  const content = (
    <>
      <label htmlFor={id} className={styles.label}>
        {label ?? t('issuedLink.label', { name })}
      </label>
      <input
        id={id}
        ref={input}
        className={styles.input}
        type="text"
        readOnly
        value={link}
      />
      <p className={styles.note}>{note ?? t('issuedLink.note')}</p>
      <ButtonRow>
        <Button disabled={disabled} onClick={onCopy}>
          {t('issuedLink.copy')}
        </Button>
        {actions}
        {onClose ? (
          <Button variant="secondary" onClick={onClose}>
            {t('issuedLink.close')}
          </Button>
        ) : null}
      </ButtonRow>
      <StatusMessage tone={result === 'manual' ? 'neutral' : 'success'}>
        {result === undefined
          ? null
          : t(
              result === 'copied'
                ? 'issuedLink.copied'
                : 'issuedLink.copyByHand',
            )}
      </StatusMessage>
    </>
  )
  return bare ? (
    content
  ) : (
    <section ref={box} className={styles.box}>
      {content}
    </section>
  )
}
