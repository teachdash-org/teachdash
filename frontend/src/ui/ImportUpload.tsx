import {
  useEffect,
  useRef,
  useState,
  type DragEvent,
  type RefObject,
} from 'react'
import { useTranslation } from 'react-i18next'
import { ApiError } from '../api/client'
import {
  ImportTypeError,
  PDF_TYPE,
  prepareImportImage,
  uploadImport,
  type ImportLimits,
} from '../api/imports'
import { formatBytes } from '../media/formatBytes'
import { UnsupportedImageError } from '../media/prepareImage'
import { Button } from './Button'
import { ErrorWithRetry } from './ErrorWithRetry'
import { focusUnmoved } from './focusUnmoved'
import { hasFiles, isEditable, withName } from './fileInput'
import styles from './ImportUpload.module.css'
import { LiveStatus } from './LiveStatus'
import { ProgressBar } from './ProgressBar'
import { StatusMessage } from './StatusMessage'
import { Text } from './Text'
import { TextLink } from './TextLink'

const IMAGE_TYPES = ['image/jpeg', 'image/png']
// What the client can send; the picker offers those the server lists.
const KNOWN_TYPES = [...IMAGE_TYPES, PDF_TYPE]

type View =
  | { tag: 'idle' }
  | { tag: 'preparing'; name: string }
  | { tag: 'uploading'; name: string; sizeBytes: number; percent: number }
  | { tag: 'success'; name: string; id: string }
  | { tag: 'canceled' }
  // `retry` keeps the file, and the prepared bytes when there are some, for "Try again".
  | { tag: 'error'; message: string; retry?: { file: File; blob?: Blob } }

type Attempt = { controller: AbortController }

export function ImportUpload({
  limits,
  limitsFailed,
  reloadLimits,
  chooseRef,
  importPath,
  onStored,
}: {
  limits: ImportLimits | undefined
  limitsFailed: boolean
  reloadLimits: () => Promise<ImportLimits | undefined>
  // "Choose file", for the page's focus target.
  chooseRef: RefObject<HTMLButtonElement | null>
  // The address of an import's viewer.
  importPath: (id: string) => string
  // The server has, or may have, a new file.
  onStored: () => void
}) {
  const { t, i18n } = useTranslation()
  const language = i18n.language
  const [view, setView] = useState<View>({ tag: 'idle' })
  const [oneFile, setOneFile] = useState(false)
  const [announcement, setAnnouncement] = useState('')
  const [dragging, setDragging] = useState(false)
  const [retryingLimits, setRetryingLimits] = useState(false)
  const busy = view.tag === 'preparing' || view.tag === 'uploading'
  const shown = limits !== undefined

  const rootRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const zoneRef = useRef<HTMLDivElement>(null)
  const cancelRef = useRef<HTMLButtonElement>(null)
  const alertRef = useRef<HTMLDivElement>(null)
  const limitsRetried = useRef(false)
  // The running pick, or none. Every step of an upload counts only while its attempt is this
  // one, so a canceled or left upload changes nothing.
  const attemptRef = useRef<Attempt | null>(null)
  const mountedRef = useRef(false)
  const dragDepthRef = useRef(0)
  // Where focus goes after the next render.
  const focusRef = useRef<'cancel' | 'choose' | null>(null)
  const latest = useRef({
    limits,
    reloadLimits,
    onStored,
    take: (() => undefined) as (files: File[]) => void,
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
    if (busy && focusRef.current === 'cancel') {
      cancelRef.current?.focus()
      focusRef.current = null
    }
    if (view.tag === 'error') {
      alertRef.current?.focus()
      focusRef.current = null
    }
    const ended = view.tag === 'success' || view.tag === 'canceled'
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
  }, [view, busy, chooseRef])

  // After a "Try again" of the limits, its button is gone: "Choose file" takes the focus.
  useEffect(() => {
    if (limits && limitsRetried.current) {
      limitsRetried.current = false
      if (focusUnmoved(null)) chooseRef.current?.focus()
    }
  }, [limits, chooseRef])

  async function retryLimits() {
    setRetryingLimits(true)
    limitsRetried.current = true
    const read = await reloadLimits()
    if (!mountedRef.current) return
    setRetryingLimits(false)
    if (!read) limitsRetried.current = false
  }

  function tooLargeMessage(limitBytes: number) {
    return t('imports.errors.tooLarge', {
      limit: formatBytes(limitBytes, language),
    })
  }

  function maxBytesOf(type: string | undefined) {
    return latest.current.limits?.types.find(
      (listed) => listed.contentType === type,
    )?.maxBytes
  }

  function typeMessage() {
    return t(
      maxBytesOf(PDF_TYPE) === undefined
        ? 'imports.errors.type'
        : 'imports.errors.typePdf',
    )
  }

  // The text of a refusal; undefined for a failure that "Try again" may get past.
  function refusalMessage(error: unknown, blob: Blob | undefined) {
    if (error instanceof ImportTypeError) return typeMessage()
    if (error instanceof UnsupportedImageError) {
      return t('imports.errors.unreadable')
    }
    if (!(error instanceof ApiError)) return undefined
    if (error.status === 415) return typeMessage()
    if (error.status === 413) {
      const limit = error.limitBytes ?? maxBytesOf(blob?.type)
      return limit === undefined ? undefined : tooLargeMessage(limit)
    }
    return undefined
  }

  // A 409 names no used amount: it is read from the limits.
  function quotaMessage(error: ApiError, read: ImportLimits | undefined) {
    if (read && read.usedImports >= read.maxImports) {
      return t('imports.errors.quotaCount', {
        count: read.usedImports,
        max: read.maxImports,
      })
    }
    if (read) {
      return t('imports.errors.quotaBytes', {
        used: formatBytes(read.usedBytes, language),
        quota: formatBytes(read.quotaBytes, language),
      })
    }
    const known = latest.current.limits!
    return t('imports.errors.quotaAllowed', {
      quota: formatBytes(error.limitBytes ?? known.quotaBytes, language),
      count: known.maxImports,
    })
  }

  async function start(
    file: File,
    {
      several = false,
      prepared,
      fromControl,
    }: { several?: boolean; prepared?: Blob; fromControl: boolean },
  ) {
    const attempt: Attempt = { controller: new AbortController() }
    attemptRef.current = attempt
    const current = () => mountedRef.current && attemptRef.current === attempt
    focusRef.current =
      fromControl || rootRef.current?.contains(document.activeElement)
        ? 'cancel'
        : null
    setOneFile(several)
    setDragging(false)
    setAnnouncement(t('imports.upload.uploading', { name: file.name }))
    const uploading = (sizeBytes: number): View => ({
      tag: 'uploading',
      name: file.name,
      sizeBytes,
      percent: 0,
    })
    setView(
      prepared
        ? uploading(prepared.size)
        : { tag: 'preparing', name: file.name },
    )
    const end = (next: View) => {
      attemptRef.current = null
      focusRef.current = 'choose'
      setAnnouncement('')
      setView(next)
    }
    let blob = prepared
    try {
      blob ??= await prepareImportImage(
        file,
        latest.current.limits!.types.map((listed) => listed.contentType),
      )
      if (!current()) return
      const maxBytes = maxBytesOf(blob.type)
      if (maxBytes !== undefined && blob.size > maxBytes) {
        end({ tag: 'error', message: tooLargeMessage(maxBytes) })
        return
      }
      setView(uploading(blob.size))
      const { id } = await uploadImport(blob, {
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
      end({ tag: 'success', name: file.name, id })
      latest.current.onStored()
    } catch (error) {
      if (!current()) return
      if (error instanceof ApiError && error.status === 409) {
        // Still busy while the used amounts are read again.
        const read = await latest.current.reloadLimits()
        if (!current()) return
        end({ tag: 'error', message: quotaMessage(error, read) })
        return
      }
      const message = refusalMessage(error, blob)
      if (message !== undefined) {
        end({ tag: 'error', message })
        return
      }
      const network = error instanceof ApiError && error.status === undefined
      end({
        tag: 'error',
        message: t(
          network ? 'imports.errors.network' : 'imports.errors.generic',
        ),
        retry: { file, blob },
      })
      latest.current.onStored()
    }
  }

  function cancel() {
    const attempt = attemptRef.current
    if (!attempt) return
    attemptRef.current = null
    attempt.controller.abort()
    focusRef.current = 'choose'
    setAnnouncement('')
    setView({ tag: 'canceled' })
    onStored()
  }

  // One file at a time: of several the first, and none while another is on its way.
  function take(files: File[], fromControl = false) {
    const [first] = files
    if (!first) return
    if (attemptRef.current) {
      setOneFile(true)
      return
    }
    void start(first, { several: files.length > 1, fromControl })
  }

  useEffect(() => {
    latest.current = { limits, reloadLimits, onStored, take }
  })

  useEffect(() => {
    if (!shown) return
    function onPaste(event: Event) {
      const clipboard = (event as ClipboardEvent).clipboardData
      const files = Array.from(clipboard?.files ?? [])
      if (files.length === 0) return
      if (isEditable(event.target) || document.querySelector('dialog[open]')) {
        return
      }
      event.preventDefault()
      latest.current.take(files.map(withName))
    }
    document.addEventListener('paste', onPaste)
    return () => document.removeEventListener('paste', onPaste)
  }, [shown])

  // A file dragged or dropped anywhere on the page is cancelled, so the browser does not
  // open it; only the zone takes it.
  useEffect(() => {
    function onFileDrag(event: Event) {
      const drag = event as unknown as DragEvent
      if (!drag.dataTransfer || !hasFiles(drag)) return
      event.preventDefault()
      if (event.type === 'dragover') {
        drag.dataTransfer.dropEffect = zoneRef.current?.contains(
          event.target as Node,
        )
          ? 'copy'
          : 'none'
      }
    }
    document.addEventListener('dragover', onFileDrag)
    document.addEventListener('drop', onFileDrag)
    return () => {
      document.removeEventListener('dragover', onFileDrag)
      document.removeEventListener('drop', onFileDrag)
    }
  }, [])

  function onDragDepth(event: DragEvent) {
    if (!hasFiles(event)) return
    event.preventDefault()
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
    take(Array.from(event.dataTransfer.files))
  }

  if (!limits) {
    return limitsFailed ? (
      <ErrorWithRetry
        message={t('imports.upload.limitsFailed')}
        retryVariant="secondary"
        busy={retryingLimits}
        onRetry={() => void retryLimits()}
      />
    ) : (
      <Text>{t('ui.loading')}</Text>
    )
  }

  const listed = limits.types.map((type) => type.contentType)
  const imageBytes = limits.types.find((type) =>
    IMAGE_TYPES.includes(type.contentType),
  )?.maxBytes
  const pdfBytes = limits.types.find(
    (type) => type.contentType === PDF_TYPE,
  )?.maxBytes
  const size = formatBytes(imageBytes ?? 0, language)
  const percent = view.tag === 'uploading' ? view.percent : 0
  const retry = view.tag === 'error' ? view.retry : undefined

  return (
    <div ref={rootRef} className={styles.root}>
      {view.tag === 'error' && (
        <div ref={alertRef} tabIndex={-1}>
          {retry ? (
            <ErrorWithRetry
              message={view.message}
              retryVariant="secondary"
              spaced
              onRetry={() => {
                void start(retry.file, {
                  prepared: retry.blob,
                  fromControl: true,
                })
              }}
            />
          ) : (
            <StatusMessage tone="danger">{view.message}</StatusMessage>
          )}
        </div>
      )}
      <div
        ref={zoneRef}
        className={dragging ? `${styles.zone} ${styles.over}` : styles.zone}
        onDragEnter={onDragDepth}
        onDragLeave={onDragDepth}
        onDrop={onDrop}
      >
        <input
          ref={inputRef}
          type="file"
          hidden
          accept={KNOWN_TYPES.filter((type) => listed.includes(type)).join(',')}
          onChange={(event) => {
            const files = Array.from(event.target.files ?? [])
            event.target.value = ''
            take(files, true)
          }}
        />
        <Button
          ref={chooseRef}
          disabled={busy}
          onClick={() => inputRef.current?.click()}
        >
          {t('imports.upload.choose')}
        </Button>
        <p className={styles.hint}>{t('imports.upload.hint')}</p>
      </div>
      {view.tag === 'preparing' && (
        <p className={styles.fileName}>
          {t('imports.upload.preparing', { name: view.name })}
        </p>
      )}
      {view.tag === 'uploading' && (
        <div>
          <p className={styles.fileName}>{view.name}</p>
          <p className={styles.fileSize}>
            {formatBytes(view.sizeBytes, language)}
          </p>
        </div>
      )}
      {(view.tag === 'preparing' || view.tag === 'uploading') && (
        <div className={styles.progress}>
          <div className={styles.bar}>
            <ProgressBar
              value={percent}
              label={t('imports.upload.progressName', { name: view.name })}
            />
          </div>
          <span className={styles.percent} aria-hidden="true">
            {new Intl.NumberFormat(language, { style: 'percent' }).format(
              percent / 100,
            )}
          </span>
          <Button ref={cancelRef} variant="quiet" onClick={cancel}>
            {t('imports.upload.cancel')}
          </Button>
        </div>
      )}
      <StatusMessage tone="neutral">
        {oneFile ? t('imports.upload.oneFile') : undefined}
      </StatusMessage>
      <StatusMessage tone="neutral">
        {view.tag === 'canceled' ? t('imports.upload.canceled') : undefined}
      </StatusMessage>
      <StatusMessage tone="success">
        {view.tag === 'success' ? (
          <>
            {t('imports.upload.uploaded', { name: view.name })}{' '}
            <TextLink to={importPath(view.id)}>
              {t('imports.upload.open')}
            </TextLink>
          </>
        ) : undefined}
      </StatusMessage>
      <LiveStatus message={announcement} />
      <div className={styles.notes}>
        <p>
          {pdfBytes === undefined
            ? t('imports.upload.formats', { size })
            : t('imports.upload.formatsPdf', {
                size,
                pdfSize: formatBytes(pdfBytes, language),
              })}
        </p>
        <p>
          {t('imports.upload.usage', {
            used: formatBytes(limits.usedBytes, language),
            quota: formatBytes(limits.quotaBytes, language),
            count: limits.usedImports,
            max: limits.maxImports,
          })}
        </p>
        <p>{t('imports.upload.retention', { count: limits.retentionDays })}</p>
      </div>
    </div>
  )
}
