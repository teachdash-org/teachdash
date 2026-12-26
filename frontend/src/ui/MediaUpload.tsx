import {
  useEffect,
  useId,
  useRef,
  useState,
  type ClipboardEvent as ReactClipboardEvent,
  type DragEvent,
} from 'react'
import { useTranslation } from 'react-i18next'
import { ApiError } from '../api/client'
import { getMediaLimits, uploadMedia, type MediaLimits } from '../api/media'
import type { UploadedMedia } from '../api/media'
import { formatBytes } from '../media/formatBytes'
import {
  prepareImage,
  sniffImageType,
  UnsupportedImageError,
} from '../media/prepareImage'
import { Button } from './Button'
import { ErrorWithRetry } from './ErrorWithRetry'
import { handledPastes, hasFiles, isEditable, withName } from './fileInput'
import { LiveStatus } from './LiveStatus'
import styles from './MediaUpload.module.css'
import { ProgressBar } from './ProgressBar'
import { StatusMessage } from './StatusMessage'

export type MediaKind = 'image' | 'audio'
export type MediaEndpoint = 'teacher' | 'student'

// The type lists of the picker before the limits answer and for the student endpoint (the
// `media-files` lists); the extensions go with them because some browsers type a file wrongly.
const ACCEPT = {
  teacher: {
    image: {
      types: 'image/jpeg,image/png,image/webp,image/gif',
      extensions: '.jpg,.jpeg,.png,.webp,.gif',
    },
    audio: {
      types: 'audio/mpeg,audio/mp4,audio/x-m4a',
      extensions: '.mp3,.m4a',
    },
  },
  student: {
    image: {
      types: 'image/jpeg,image/png,image/webp',
      extensions: '.jpg,.jpeg,.png,.webp',
    },
    audio: { types: 'audio/webm,audio/mp4', extensions: '.webm,.mp4' },
  },
}

const UPLOAD_PATH: Record<MediaEndpoint, string> = {
  teacher: '/api/teacher/media',
  student: '/api/student/media',
}

type View =
  | { tag: 'idle' }
  | { tag: 'preparing'; name: string }
  | {
      tag: 'uploading'
      name: string
      sizeBytes: number
      resized: boolean
      percent: number
    }
  | { tag: 'success'; name: string; sizeBytes: number }
  | { tag: 'canceled' }
  | { tag: 'error'; message: string }
  // A failure that keeps the file for "Try again": the prepared Blob when there is one.
  | {
      tag: 'retry'
      message: string
      file: File
      blob?: Blob
      sizeBytes: number
      resized: boolean
    }

type Attempt = { controller: AbortController }

function isImageFile(file: File) {
  return (
    file.type.startsWith('image/') || /\.(jpe?g|png|webp|gif)$/i.test(file.name)
  )
}

export function MediaUpload({
  kind,
  endpoint,
  pageWidePaste = false,
  label,
  onUploaded,
  onBusyChange,
}: {
  kind: MediaKind
  endpoint: MediaEndpoint
  // Takes a paste while focus is on the page body or a link, not only inside the control.
  pageWidePaste?: boolean
  label?: string
  onUploaded: (media: UploadedMedia) => void
  onBusyChange?: (busy: boolean) => void
}) {
  const { t, i18n } = useTranslation()
  const language = i18n.language
  const student = endpoint === 'student'
  const labelId = useId()
  const [view, setView] = useState<View>({ tag: 'idle' })
  const [oneFile, setOneFile] = useState(false)
  const [announcement, setAnnouncement] = useState('')
  const [limits, setLimits] = useState<MediaLimits>()
  const [dragging, setDragging] = useState(false)
  const busy = view.tag === 'preparing' || view.tag === 'uploading'

  const rootRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const chooseRef = useRef<HTMLButtonElement>(null)
  const cancelRef = useRef<HTMLButtonElement>(null)
  // The running pick, or none. A preparation, a request and a limits refresh count only while
  // their attempt is this one, so a late end of a canceled pick changes nothing.
  const attemptRef = useRef<Attempt | null>(null)
  const mountedRef = useRef(false)
  const limitsAbortRef = useRef<AbortController | null>(null)
  const dragDepthRef = useRef(0)
  // The number of the last limits request; an older answer that lands later is dropped.
  const limitsSeqRef = useRef(0)
  // Where focus goes after the next render: to "Cancel" when the pick started from the
  // control, to "Choose file" when it ended with focus in the control or nowhere.
  const focusRef = useRef<'cancel' | 'choose' | null>(null)
  const latest = useRef({
    onUploaded,
    onBusyChange,
    limits: undefined as MediaLimits | undefined,
    paste: (() => undefined) as (event: Event) => void,
  })

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      attemptRef.current?.controller.abort()
      attemptRef.current = null
    }
  }, [])

  useEffect(() => {
    if (student) return
    const controller = new AbortController()
    limitsAbortRef.current = controller
    const seq = ++limitsSeqRef.current
    getMediaLimits(controller.signal).then(
      (answer) => {
        if (seq === limitsSeqRef.current) setLimits(answer)
      },
      () => {
        // A failed request does not block an upload: the control shows formats only.
      },
    )
    return () => controller.abort()
  }, [student])

  useEffect(() => {
    // The ref is cleared only where it is used: a late run of this effect for the
    // 'uploading' render must not drop a 'choose' set by a request that already failed.
    if (busy && focusRef.current === 'cancel') {
      cancelRef.current?.focus()
      focusRef.current = null
    }
    const ended =
      view.tag === 'success' ||
      view.tag === 'canceled' ||
      view.tag === 'error' ||
      view.tag === 'retry'
    if (ended && focusRef.current === 'choose') {
      const active = document.activeElement
      if (
        !active ||
        active === document.body ||
        rootRef.current?.contains(active)
      ) {
        chooseRef.current?.focus()
      }
      focusRef.current = null
    }
  }, [view.tag, busy])

  function unsupportedMessage() {
    return t(
      `media.upload.errorUnsupported${kind === 'image' ? 'Image' : 'Audio'}${student ? 'Student' : ''}`,
    )
  }

  function tooLargeMessage(limitBytes: number | undefined) {
    return limitBytes === undefined
      ? t('media.upload.errorTooLargeUnknown')
      : t('media.upload.errorTooLarge', {
          limit: formatBytes(limitBytes, language),
        })
  }

  // The refusal of the server, in words; a failure to retry has no message here.
  function refusalMessage(error: unknown) {
    if (error instanceof UnsupportedImageError) return unsupportedMessage()
    if (!(error instanceof ApiError)) return undefined
    if (error.status === 415) return unsupportedMessage()
    if (error.status === 413) {
      return tooLargeMessage(
        error.limitBytes ?? latest.current.limits?.[kind].maxBytes,
      )
    }
    if (error.status === 409) {
      if (student) return t('media.upload.errorQuotaStudent')
      const known = latest.current.limits
      return error.limitBytes !== undefined && known
        ? t('media.upload.errorQuota', {
            used: formatBytes(known.usedBytes, language),
            quota: formatBytes(error.limitBytes, language),
          })
        : t('media.upload.errorQuotaUnknown')
    }
    return undefined
  }

  async function toUploadBlob(file: File): Promise<Blob> {
    if (kind === 'audio') return file
    if (student) {
      const head = new Uint8Array(await file.slice(0, 16).arrayBuffer())
      if (sniffImageType(head) === 'image/gif')
        throw new UnsupportedImageError()
    }
    return prepareImage(file)
  }

  async function start(file: File, several: boolean, prepared?: Blob) {
    if (attemptRef.current) return
    const attempt: Attempt = { controller: new AbortController() }
    attemptRef.current = attempt
    const current = () => mountedRef.current && attemptRef.current === attempt
    const active = document.activeElement
    focusRef.current = rootRef.current?.contains(active) ? 'cancel' : null
    setOneFile(several)
    setAnnouncement(t('media.upload.uploading', { name: file.name }))
    setView(
      kind === 'image' && !prepared
        ? { tag: 'preparing', name: file.name }
        : {
            tag: 'uploading',
            name: file.name,
            sizeBytes: (prepared ?? file).size,
            resized: prepared !== undefined && prepared !== file,
            percent: 0,
          },
    )
    latest.current.onBusyChange?.(true)
    const end = (next: View) => {
      attemptRef.current = null
      focusRef.current = 'choose'
      setAnnouncement('')
      setView(next)
      latest.current.onBusyChange?.(false)
    }
    let blob: Blob | undefined = prepared
    try {
      blob ??= await toUploadBlob(file)
      if (!current()) return
      const maxBytes = student
        ? undefined
        : latest.current.limits?.[kind].maxBytes
      if (maxBytes !== undefined && blob.size > maxBytes) {
        end({ tag: 'error', message: tooLargeMessage(maxBytes) })
        return
      }
      setView({
        tag: 'uploading',
        name: file.name,
        sizeBytes: blob.size,
        resized: blob !== file,
        percent: 0,
      })
      const uploaded = await uploadMedia(UPLOAD_PATH[endpoint], blob, {
        signal: attempt.controller.signal,
        onProgress: (loaded, total) => {
          if (!current() || total <= 0) return
          const percent = Math.round((loaded * 100) / total)
          setView((now) =>
            now.tag === 'uploading' ? { ...now, percent } : now,
          )
        },
      })
      if (!current()) return
      end({
        tag: 'success',
        name: file.name,
        sizeBytes: uploaded.sizeBytes,
      })
      latest.current.onUploaded(uploaded)
      refreshLimits()
    } catch (error) {
      if (!current()) return
      const message = refusalMessage(error)
      if (message !== undefined) {
        end({ tag: 'error', message })
        return
      }
      const network = error instanceof ApiError && error.status === undefined
      end({
        tag: 'retry',
        message: t(
          network ? 'media.upload.errorNetwork' : 'media.upload.errorGeneric',
        ),
        file,
        blob,
        sizeBytes: (blob ?? file).size,
        resized: blob !== undefined && blob !== file,
      })
    }
  }

  function refreshLimits() {
    const signal = limitsAbortRef.current?.signal
    if (student || !signal) return
    const seq = ++limitsSeqRef.current
    getMediaLimits(signal).then(
      (answer) => {
        if (seq === limitsSeqRef.current) setLimits(answer)
      },
      () => {
        // The last values stay.
      },
    )
  }

  function cancel() {
    const attempt = attemptRef.current
    if (!attempt) return
    attemptRef.current = null
    attempt.controller.abort()
    focusRef.current = 'choose'
    setAnnouncement('')
    setView({ tag: 'canceled' })
    latest.current.onBusyChange?.(false)
  }

  function take(files: File[]) {
    const [first] = files
    if (first) void start(first, files.length > 1)
  }

  function paste(event: Event, inside: boolean) {
    const clipboard = (event as globalThis.ClipboardEvent).clipboardData
    if (kind !== 'image' || handledPastes.has(event) || !clipboard) return
    const images = Array.from(clipboard.files).filter(isImageFile)
    if (images.length === 0) return
    if (!inside && isEditable(event.target)) return
    handledPastes.add(event)
    if (attemptRef.current) return
    event.preventDefault()
    take(images.map(withName))
  }

  useEffect(() => {
    latest.current = {
      onUploaded,
      onBusyChange,
      limits,
      paste: (event: Event) => {
        paste(event, false)
      },
    }
  })

  useEffect(() => {
    if (!pageWidePaste || kind !== 'image') return
    const listener = (event: Event) => latest.current.paste(event)
    document.addEventListener('paste', listener)
    return () => document.removeEventListener('paste', listener)
  }, [pageWidePaste, kind])

  function onDrag(event: DragEvent) {
    event.preventDefault()
    if (event.type === 'dragover') {
      if (hasFiles(event)) event.dataTransfer.dropEffect = 'copy'
      return
    }
    if (!hasFiles(event)) return
    // Counted while busy too, so the depth never drifts; only the highlight waits.
    dragDepthRef.current = Math.max(
      0,
      dragDepthRef.current + (event.type === 'dragenter' ? 1 : -1),
    )
    setDragging(dragDepthRef.current > 0 && !attemptRef.current)
  }

  function onDrop(event: DragEvent) {
    event.preventDefault()
    dragDepthRef.current = 0
    setDragging(false)
    if (attemptRef.current) return
    take(Array.from(event.dataTransfer.files))
  }

  const percentFormat = new Intl.NumberFormat(language, { style: 'percent' })
  const group = ACCEPT[endpoint][kind]
  const accept = `${
    !student && limits ? limits[kind].types.join(',') : group.types
  },${group.extensions}`
  const formats = t(
    `media.upload.formats${kind === 'image' ? 'Image' : 'Audio'}${student ? 'Student' : ''}`,
  )
  const showLimits = !student && limits !== undefined
  const fileSize =
    view.tag === 'uploading'
      ? view.resized
        ? t('media.upload.resizedSize', {
            size: formatBytes(view.sizeBytes, language),
          })
        : formatBytes(view.sizeBytes, language)
      : ''
  const progressName =
    view.tag === 'preparing' || view.tag === 'uploading' ? view.name : ''

  return (
    <div
      ref={rootRef}
      role="group"
      aria-labelledby={labelId}
      className={styles.root}
      onPaste={(event: ReactClipboardEvent) => paste(event.nativeEvent, true)}
    >
      <div className={styles.field}>
        <span id={labelId} className={styles.label}>
          {label ??
            t(`media.upload.label${kind === 'image' ? 'Image' : 'Audio'}`)}
        </span>
        <div
          className={dragging ? `${styles.zone} ${styles.over}` : styles.zone}
          tabIndex={kind === 'image' ? -1 : undefined}
          onDragEnter={onDrag}
          onDragOver={onDrag}
          onDragLeave={onDrag}
          onDrop={onDrop}
        >
          <input
            ref={inputRef}
            type="file"
            hidden
            accept={accept}
            onChange={(event) => {
              const files = Array.from(event.target.files ?? [])
              event.target.value = ''
              take(files)
            }}
          />
          <Button
            ref={chooseRef}
            variant="secondary"
            disabled={busy}
            onClick={() => inputRef.current?.click()}
          >
            {t('media.upload.choose')}
          </Button>
          <p className={styles.hint}>
            {t(`media.upload.hint${kind === 'image' ? 'Image' : 'Audio'}`)}
          </p>
          <p className={styles.formats}>
            {showLimits
              ? t('media.upload.formatsWithLimit', {
                  formats,
                  size: formatBytes(limits[kind].maxBytes, language),
                })
              : `${formats}.`}
          </p>
        </div>
      </div>
      {view.tag === 'preparing' && (
        <div className={styles.file}>
          <p className={styles.fileName}>
            {t('media.upload.preparing', { name: view.name })}
          </p>
        </div>
      )}
      {view.tag === 'retry' && (
        <div className={styles.file}>
          <p className={styles.fileName}>{view.file.name}</p>
          <p className={styles.fileSize}>
            {view.resized
              ? t('media.upload.resizedSize', {
                  size: formatBytes(view.sizeBytes, language),
                })
              : formatBytes(view.sizeBytes, language)}
          </p>
        </div>
      )}
      {view.tag === 'uploading' && (
        <div className={styles.file}>
          <p className={styles.fileName}>{view.name}</p>
          <p className={styles.fileSize}>{fileSize}</p>
        </div>
      )}
      {busy && (
        <div className={styles.progress}>
          <div className={styles.bar}>
            <ProgressBar
              value={view.tag === 'uploading' ? view.percent : 0}
              label={t('media.upload.progressName', { name: progressName })}
            />
          </div>
          <span className={styles.percent} aria-hidden="true">
            {percentFormat.format(
              (view.tag === 'uploading' ? view.percent : 0) / 100,
            )}
          </span>
          <Button ref={cancelRef} variant="quiet" onClick={cancel}>
            {t('media.upload.cancel')}
          </Button>
        </div>
      )}
      <StatusMessage tone="neutral">
        {oneFile ? t('media.upload.oneFile') : undefined}
      </StatusMessage>
      <StatusMessage tone={view.tag === 'canceled' ? 'neutral' : 'success'}>
        {view.tag === 'success'
          ? t('media.upload.uploaded', {
              name: view.name,
              size: formatBytes(view.sizeBytes, language),
            })
          : view.tag === 'canceled'
            ? t('media.upload.canceled')
            : undefined}
      </StatusMessage>
      <StatusMessage tone="danger">
        {view.tag === 'error' ? view.message : undefined}
      </StatusMessage>
      {view.tag === 'retry' && (
        <ErrorWithRetry
          message={view.message}
          retryVariant="secondary"
          onRetry={() => {
            void start(view.file, false, view.blob)
          }}
        />
      )}
      <LiveStatus message={announcement} />
      {showLimits && (
        <p className={styles.library}>
          {t('media.upload.library', {
            used: formatBytes(limits.usedBytes, language),
            quota: formatBytes(limits.quotaBytes, language),
          })}
        </p>
      )}
    </div>
  )
}
