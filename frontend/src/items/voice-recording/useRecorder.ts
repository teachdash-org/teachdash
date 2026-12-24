import { useCallback, useEffect, useReducer, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { clock, durationWords, type Format } from './format'

// The recorder of a voice recording item (design.md decision 4): the states of "States per
// screen" as a reducer, and the effects (the microphone, the `MediaRecorder`, the timers, the
// announcements) around it. Everything that touches the browser is in the functions below; the
// reducer is pure.

export type Phase =
  | 'unsupported'
  | 'ready'
  | 'asking'
  | 'denied'
  | 'nomic'
  | 'recording'
  | 'review'

// The control that takes the focus after a transition (design.md "States per screen").
export type FocusTarget = 'record' | 'cancel' | 'retry' | 'stop' | 'review'

export type Take = {
  blob: Blob
  url: string
  seconds: number
  format: Format
}

export type Note = 'limit' | 'interrupted'

export type RecorderState = {
  phase: Phase
  take: Take | null
  note: Note | null
  // Whole seconds shown on the timer while recording.
  elapsed: number
  focus: FocusTarget | null
  // Counts the focus moves, so the same target twice in a row still moves focus.
  focusSeq: number
}

type Action =
  | { type: 'asking' }
  | { type: 'cancel' }
  | { type: 'rejected'; denied: boolean }
  | { type: 'recording' }
  | { type: 'tick'; elapsed: number }
  | { type: 'finished'; take: Take; note: Note | null }

function moveFocus(state: RecorderState, target: FocusTarget): RecorderState {
  return { ...state, focus: target, focusSeq: state.focusSeq + 1 }
}

function reduce(state: RecorderState, action: Action): RecorderState {
  switch (action.type) {
    case 'asking':
      return moveFocus({ ...state, phase: 'asking' }, 'cancel')
    case 'cancel':
      return moveFocus({ ...state, phase: 'ready' }, 'record')
    case 'rejected':
      return moveFocus(
        { ...state, phase: action.denied ? 'denied' : 'nomic' },
        'retry',
      )
    case 'recording':
      return moveFocus({ ...state, phase: 'recording', elapsed: 0 }, 'stop')
    case 'tick':
      return { ...state, elapsed: action.elapsed }
    case 'finished':
      return moveFocus(
        { ...state, phase: 'review', take: action.take, note: action.note },
        'review',
      )
  }
}

// What one press of "Record" or "Try again" runs. A run is cancelled by "Cancel" and by the
// unmount; every handler of a run checks that before it acts.
type Run = {
  cancelled: boolean
  stream: MediaStream | null
  recorder: MediaRecorder | null
  chunks: Blob[]
  startedAt: number | null
  // Whole seconds the timer showed last.
  shown: number
  // Who asked the recorder to stop; `null` for a stop nobody asked for (an interruption).
  reason: 'manual' | 'limit' | 'interrupt' | null
  seconds: number
  finished: boolean
  limitTimer: ReturnType<typeof setTimeout> | undefined
  ticker: ReturnType<typeof setInterval> | undefined
}

const TICK_MS = 250
const ANNOUNCE_EVERY = 30
const ANNOUNCE_LAST = 10

const DENIED = new Set(['NotAllowedError', 'SecurityError'])

function errorName(error: unknown): string {
  return typeof error === 'object' && error !== null && 'name' in error
    ? String((error as { name: unknown }).name)
    : ''
}

// The whole seconds since the recorder's `start` event, never above the limit.
function elapsedOf(run: Run, limit: number): number {
  if (run.startedAt === null) return 0
  const whole = Math.floor((Date.now() - run.startedAt) / 1000)
  return Math.max(0, Math.min(limit, whole))
}

function stopTracks(stream: MediaStream | null) {
  stream?.getTracks().forEach((track) => track.stop())
}

function clearTimers(run: Run) {
  clearTimeout(run.limitTimer)
  clearInterval(run.ticker)
}

// The remaining time that gets an announcement while the timer moves to `seconds`, if any: a
// multiple of 30 seconds and 10 seconds (never at the limit itself, never every second).
function announced(
  limit: number,
  from: number,
  to: number,
): number | undefined {
  let found: number | undefined
  for (let second = from + 1; second <= to; second++) {
    const left = limit - second
    if (left <= 0) continue
    if (left % ANNOUNCE_EVERY === 0 || (left === ANNOUNCE_LAST && limit > 10)) {
      found = left
    }
  }
  return found
}

export function useRecorder({
  format,
  limit,
  onPending,
  onRest,
}: {
  // `null`: this browser cannot record (state "not supported").
  format: Format | null
  limit: number
  // The press of "Record" or "Try again": the value is no longer the stored answer.
  onPending: () => void
  // The recorder is back where no take exists (Cancel, a rejection, a thrown recorder).
  onRest: () => void
}) {
  const { t } = useTranslation()
  const [state, dispatch] = useReducer(
    reduce,
    format,
    (start): RecorderState => ({
      phase: start === null ? 'unsupported' : 'ready',
      take: null,
      note: null,
      elapsed: 0,
      focus: null,
      focusSeq: 0,
    }),
  )
  const [announcement, setAnnouncement] = useState('')
  const live = useRef({ format, limit, onPending, onRest, t })
  const runRef = useRef<Run | null>(null)
  const takeRef = useRef<Take | null>(null)
  const sayTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  useEffect(() => {
    live.current = { format, limit, onPending, onRest, t }
  })

  // One announcement: the region is emptied and written in a later task, never in one batch,
  // so a text that repeats is announced again.
  const say = useCallback((text: string) => {
    clearTimeout(sayTimer.current)
    setAnnouncement('')
    sayTimer.current = setTimeout(() => setAnnouncement(text), 0)
  }, [])

  // A stop that ends the run: tracks, timers and the recorder.
  const release = useCallback((run: Run) => {
    run.cancelled = true
    clearTimers(run)
    stopTracks(run.stream)
    if (run.recorder && run.recorder.state !== 'inactive') {
      try {
        run.recorder.stop()
      } catch {
        // Already stopped.
      }
    }
  }, [])

  useEffect(() => {
    return () => {
      const run = runRef.current
      if (run) release(run)
      runRef.current = null
      clearTimeout(sayTimer.current)
      if (takeRef.current) URL.revokeObjectURL(takeRef.current.url)
      takeRef.current = null
    }
  }, [release])

  const fail = useCallback(
    (run: Run, denied: boolean) => {
      release(run)
      dispatch({ type: 'rejected', denied })
      live.current.onRest()
    },
    [release],
  )

  // The recorder stopped (by us or not) and the take is built from the chunks.
  const finish = useCallback(
    (run: Run) => {
      if (run.finished || run.cancelled) return
      run.finished = true
      clearTimers(run)
      stopTracks(run.stream)
      const { format: chosen, t: translate } = live.current
      const blob = new Blob(run.chunks, {
        type: run.recorder?.mimeType || chosen?.mime || '',
      })
      if (blob.size === 0 || chosen === null) {
        run.cancelled = true
        dispatch({ type: 'rejected', denied: false })
        live.current.onRest()
        return
      }
      const url = URL.createObjectURL(blob)
      const take: Take = { blob, url, seconds: run.seconds, format: chosen }
      takeRef.current = take
      const note: Note | null =
        run.reason === 'limit'
          ? 'limit'
          : run.reason === 'manual'
            ? null
            : 'interrupted'
      dispatch({ type: 'finished', take, note })
      say(
        note === 'limit'
          ? translate('items.voiceRecording.limitReached')
          : translate('items.voiceRecording.announce.stopped', {
              time: clock(run.seconds),
            }),
      )
    },
    [say],
  )

  // Ends the recording: `reason` says who asked; the take is built on the recorder's `stop`
  // event (or at once when the recorder is already inactive).
  const requestStop = useCallback(
    (run: Run, reason: 'manual' | 'limit' | 'interrupt') => {
      if (run.cancelled || run.finished || run.reason !== null) return
      run.reason = reason
      clearTimers(run)
      run.seconds =
        reason === 'limit'
          ? live.current.limit
          : elapsedOf(run, live.current.limit)
      const recorder = run.recorder
      if (recorder && recorder.state !== 'inactive') {
        try {
          recorder.stop()
        } catch {
          finish(run)
        }
      } else {
        finish(run)
      }
    },
    [finish],
  )

  const tick = useCallback(
    (run: Run) => {
      if (run.cancelled || run.reason !== null) return
      const elapsed = elapsedOf(run, live.current.limit)
      if (elapsed === run.shown) return
      const { limit: total, t: translate } = live.current
      const left = announced(total, run.shown, elapsed)
      run.shown = elapsed
      dispatch({ type: 'tick', elapsed })
      if (left !== undefined) {
        say(
          translate('items.voiceRecording.announce.left', {
            time: durationWords(left, translate),
          }),
        )
      }
    },
    [say],
  )

  const granted = useCallback(
    (run: Run, stream: MediaStream) => {
      // A stream that arrives after "Cancel" or the unmount is released at once.
      if (run.cancelled) {
        stopTracks(stream)
        return
      }
      const chosen = live.current.format
      run.stream = stream
      try {
        if (chosen === null) throw new Error('no format')
        const recorder = new MediaRecorder(stream, { mimeType: chosen.mime })
        run.recorder = recorder
        recorder.addEventListener('dataavailable', (event) => {
          const data = (event as BlobEvent).data
          if (!run.cancelled && data && data.size > 0) run.chunks.push(data)
        })
        recorder.addEventListener('start', () => {
          if (run.cancelled || run.startedAt !== null) return
          run.startedAt = Date.now()
          const { limit: total, t: translate } = live.current
          run.limitTimer = setTimeout(
            () => requestStop(run, 'limit'),
            total * 1000,
          )
          run.ticker = setInterval(() => tick(run), TICK_MS)
          say(
            translate('items.voiceRecording.announce.started', {
              time: durationWords(total, translate),
            }),
          )
        })
        recorder.addEventListener('stop', () => {
          if (run.cancelled || run.finished) return
          if (run.reason === null) {
            run.reason = 'interrupt'
            run.seconds = elapsedOf(run, live.current.limit)
          }
          finish(run)
        })
        recorder.addEventListener('error', () => requestStop(run, 'interrupt'))
        stream.getTracks().forEach((track) => {
          track.addEventListener('ended', () => requestStop(run, 'interrupt'))
        })
        recorder.start()
      } catch {
        fail(run, false)
        return
      }
      dispatch({ type: 'recording' })
    },
    [fail, finish, requestStop, say, tick],
  )

  // Both handlers below call `getUserMedia` synchronously: iOS accepts the prompt only from
  // inside the tap.
  const record = useCallback(() => {
    const previous = runRef.current
    if (previous) release(previous)
    const run: Run = {
      cancelled: false,
      stream: null,
      recorder: null,
      chunks: [],
      startedAt: null,
      shown: 0,
      reason: null,
      seconds: 0,
      finished: false,
      limitTimer: undefined,
      ticker: undefined,
    }
    runRef.current = run
    live.current.onPending()
    dispatch({ type: 'asking' })
    say(live.current.t('items.voiceRecording.asking'))
    let request: Promise<MediaStream>
    try {
      request = navigator.mediaDevices.getUserMedia({ audio: true })
    } catch (error) {
      request = Promise.reject(error)
    }
    request.then(
      (stream) => granted(run, stream),
      (error: unknown) => {
        if (run.cancelled) return
        fail(run, DENIED.has(errorName(error)))
      },
    )
  }, [fail, granted, release, say])

  const cancel = useCallback(() => {
    const run = runRef.current
    if (run) release(run)
    runRef.current = null
    dispatch({ type: 'cancel' })
    live.current.onRest()
  }, [release])

  const stop = useCallback(() => {
    const run = runRef.current
    if (run) requestStop(run, 'manual')
  }, [requestStop])

  return { state, announcement, record, cancel, stop }
}
