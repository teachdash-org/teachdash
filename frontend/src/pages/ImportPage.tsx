import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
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
import { BackLink } from '../ui/BackLink'
import { Button } from '../ui/Button'
import { ErrorWithRetry } from '../ui/ErrorWithRetry'
import { FieldError } from '../ui/FieldError'
import { formatLongDate } from '../ui/formatLongDate'
import { PAGE_PATTERN } from '../ui/listQuery'
import { LiveStatus } from '../ui/LiveStatus'
import { Page, PageContent } from '../ui/Page'
import { PageHeader } from '../ui/PageHeader'
import { PageImage } from '../ui/PageImage'
import { Pager } from '../ui/Pager'
import { PageThumbnails } from '../ui/PageThumbnails'
import { PageViewer } from '../ui/PageViewer'
import { tooSmall, type Rect } from '../ui/regionGeometry'
import { RegionHelp, RegionSelect } from '../ui/RegionSelect'
import { StatusMessage } from '../ui/StatusMessage'
import { Text } from '../ui/Text'
import { TextLink } from '../ui/TextLink'
import { keptSearch } from './importShared'
import { usePolling } from './usePolling'

// The failures with a text of their own; any other code, or none, reads as unknown.
const FAILURES = [
  'PDF_ENCRYPTED',
  'PDF_UNREADABLE',
  'PDF_TOO_MANY_PAGES',
  'IMPORT_QUOTA_EXCEEDED',
] as const

type ReadResult = 'read' | 'gone' | 'failed' | 'left'
type PagerButton = 'previous' | 'next'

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
  const [focusAfter, setFocusAfter] = useState<{ to: 'heading' | 'area' }>()
  const [announcement, setAnnouncement] = useState('')
  // The mode that selects a region, and the region on the shown page, in its stored pixels.
  const [selecting, setSelecting] = useState(false)
  const [region, setRegion] = useState<Rect | null>(null)
  const pageTooSmallId = useId()
  const helpId = useId()
  const regionErrorId = useId()

  const content = useRef<HTMLDivElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const area = useRef<HTMLDivElement>(null)
  const previousButton = useRef<HTMLButtonElement>(null)
  const nextButton = useRef<HTMLButtonElement>(null)
  const modeButton = useRef<HTMLButtonElement>(null)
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
      const target = focusAfter.to === 'area' ? area.current : heading.current
      target?.focus()
    }
  }, [focusAfter])

  const pages = !gone && detail?.status === 'ready' ? detail.pages : []
  const count = pages.length
  const raw = searchParams.get('n')
  const valid = raw === null || (PAGE_PATTERN.test(raw) && Number(raw) <= count)
  const current = raw !== null && valid ? Number(raw) : 1
  const wrong = count > 0 && !valid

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

  useEffect(() => {
    if (wrong) writePage(1)
  }, [wrong, writePage])

  function select(page: number, pressed?: PagerButton) {
    if (page < 1 || page > count || page === current) return
    const active = document.activeElement
    handOff.current =
      pressed ??
      (active === previousButton.current
        ? 'previous'
        : active === nextButton.current
          ? 'next'
          : undefined)
    setRegion(null)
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

  function stopSelecting() {
    setSelecting(false)
    setRegion(null)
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

  const list = `/teacher/imports${keptSearch(searchParams)}`
  const shown = pages[current - 1]
  const label = t('imports.viewer.pageOf', { page: current, pages: count })
  const failure = FAILURES.find((code) => code === detail?.failureCode)
  const src = (n: number) => pageImageUrl(id, n)
  const pageTooSmall = shown !== undefined && tooSmall(shown)
  const regionTooSmall = region !== null && tooSmall(region)

  function toggleSelecting() {
    if (!selecting) {
      setSelecting(true)
      return
    }
    stopSelecting()
    // The button is disabled on a page that is too small, and focus must not be lost.
    if (pageTooSmall) area.current?.focus()
  }

  return (
    <Page layout="full">
      {wide && !gone ? (
        <PageContent>
          <BackLink to={list}>{t('imports.backToList')}</BackLink>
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
                onClick: () => void navigate(list),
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
        {gone ? (
          <>
            <Text wrap tone="body">
              {t('imports.viewer.notAvailable')}
            </Text>
            <Text>
              <TextLink to={list}>{t('imports.backToList')}</TextLink>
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
        {processing && detail.pagesRendered !== undefined ? (
          <Text>
            {t('imports.viewer.pagesSoFar', { count: detail.pagesRendered })}
          </Text>
        ) : null}
        {!gone && detail?.status === 'failed' ? (
          <StatusMessage tone="danger">
            {t(`imports.failure.${failure ?? 'unknown'}`)}
          </StatusMessage>
        ) : null}
      </PageContent>
      {shown ? (
        <PageViewer
          label={label}
          areaRef={area}
          onKeyDown={onKeyDown}
          thumbnails={
            count > 1 ? (
              <PageThumbnails
                pages={pages}
                current={current}
                src={src}
                onSelect={(page) => select(page)}
              />
            ) : undefined
          }
          toolbar={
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
              <Button
                ref={modeButton}
                variant="secondary"
                disabled={!selecting && pageTooSmall}
                ariaDescribedBy={pageTooSmall ? pageTooSmallId : undefined}
                reserveLabel={t(
                  selecting ? 'imports.region.start' : 'imports.region.done',
                )}
                onClick={toggleSelecting}
              >
                {t(selecting ? 'imports.region.done' : 'imports.region.start')}
              </Button>
              {pageTooSmall ? (
                <div id={pageTooSmallId}>
                  <Text noMargin>{t('imports.region.pageTooSmall')}</Text>
                </div>
              ) : null}
            </>
          }
          noTabStop={selecting}
          aside={
            selecting ? (
              <>
                {regionTooSmall ? (
                  <FieldError id={regionErrorId}>
                    {t('imports.region.tooSmall')}
                  </FieldError>
                ) : null}
                <RegionHelp id={helpId}>
                  <Text>{t('imports.region.help')}</Text>
                </RegionHelp>
              </>
            ) : undefined
          }
        >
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
                region={region}
                onChange={setRegion}
                onAnnounce={setAnnouncement}
                onLeave={() => {
                  stopSelecting()
                  modeButton.current?.focus()
                }}
                describedBy={
                  regionTooSmall ? `${helpId} ${regionErrorId}` : helpId
                }
              />
            ) : null}
          </PageImage>
        </PageViewer>
      ) : null}
      <LiveStatus message={announcement} />
    </Page>
  )
}
