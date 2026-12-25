import { use, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { WordsToAdd } from '../../api/studentLessons'
import { ApiError } from '../../api/client'
import { focusUnmoved } from '../../ui/focusUnmoved'
import { WordlistActions } from './actions'

// The row whose "Add" was pressed, or "Add all".
export type Target = number | 'all'
type Press = { words: WordsToAdd; target: Target }
export type Failure = {
  kind: 'full' | 'notApplicable' | 'failed' | 'changed'
  press: Press
}

// The add presses of every list, counted: an answer moves focus only when no later press
// was made (web-item-wordlist R3-S3).
let presses = 0

function kindOf(error: unknown): Failure['kind'] {
  if (!(error instanceof ApiError)) return 'failed'
  if (error.code === 'VOCABULARY_LIMIT_REACHED') return 'full'
  if (error.code === 'TRANSLATION_NOT_APPLICABLE') return 'notApplicable'
  if (error.status === 400 || error.status === 404) return 'changed'
  return 'failed'
}

// Adding the words of one list to the dictionary (web-item-wordlist R3): the marks and the
// last answer are kept here, so a new load of the lesson starts with none.
export function useWordlistAdd() {
  const actions = use(WordlistActions)
  const [marks, setMarks] = useState<ReadonlySet<string>>(new Set())
  const [result, setResult] = useState<{ added: number; skipped: number }>()
  const [failure, setFailure] = useState<Failure>()
  const [pending, setPending] = useState<{ target: Target; retry: boolean }>()
  const [reloading, setReloading] = useState(false)
  // Where focus goes after an answer; `from` is the control that was pressed.
  const [focus, setFocus] = useState<{
    to: 'done' | 'button' | 'retry'
    target: Target
    from: Element | null
  }>()
  const mounted = useRef(false)
  // The "Try again" or "Reload" of the alert.
  const retryButton = useRef<HTMLButtonElement>(null)
  // The View: its action cells are found by their `data-target`.
  const view = useRef<HTMLDivElement>(null)

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  useLayoutEffect(() => {
    if (!focus || !focusUnmoved(focus.from)) return
    if (focus.to === 'retry') {
      retryButton.current?.focus()
      return
    }
    const cell = view.current?.querySelector(`[data-target="${focus.target}"]`)
    const badge = cell?.querySelector<HTMLElement>('[tabindex="-1"]')
    const button = cell?.querySelector('button')
    if (focus.to === 'done' && badge) badge.focus()
    else button?.focus()
  }, [focus])

  async function run(press: Press, from: Element | null, retry = false) {
    if (!actions || pending) return
    const order = ++presses
    setPending({ target: press.target, retry })
    setResult(undefined)
    // "Try again" keeps its alert until the answer.
    if (!retry) setFailure(undefined)
    let to: 'done' | 'button' | 'retry' = 'done'
    try {
      const answer = await actions.add(press.words)
      if (!mounted.current) return
      setMarks(
        (before) => new Set([...before, ...answer.added, ...answer.skipped]),
      )
      setResult({
        added: answer.added.length,
        skipped: answer.skipped.length,
      })
      setFailure(undefined)
    } catch (error) {
      if (!mounted.current) return
      const kind = kindOf(error)
      setFailure({ kind, press })
      to = kind === 'failed' || kind === 'changed' ? 'retry' : 'button'
    }
    setPending(undefined)
    if (order === presses) setFocus({ to, target: press.target, from })
  }

  function reload() {
    setReloading(true)
    void actions?.reload().finally(() => {
      if (mounted.current) setReloading(false)
    })
  }

  return {
    offered: actions !== null,
    marks,
    result,
    failure,
    pending,
    reloading,
    retryButton,
    view,
    run,
    reload,
  }
}
