import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useOutletContext, useSearchParams } from 'react-router'
import {
  deleteImport,
  listImports,
  PDF_TYPE,
  type ImportStatus,
  type ImportSummary,
} from '../api/imports'
import { BackLink } from '../ui/BackLink'
import { Button } from '../ui/Button'
import { ButtonRow } from '../ui/ButtonRow'
import { DataTable, DataTableRow, type DataTableColumn } from '../ui/DataTable'
import { ErrorWithRetry } from '../ui/ErrorWithRetry'
import { formatLongDate } from '../ui/formatLongDate'
import type { IconName } from '../ui/icons'
import { ImportUpload } from '../ui/ImportUpload'
import { LiveStatus } from '../ui/LiveStatus'
import { Page, PageContent } from '../ui/Page'
import { PageHeader } from '../ui/PageHeader'
import { Pager } from '../ui/Pager'
import { StatusBadge } from '../ui/StatusBadge'
import { StatusMessage, type StatusTone } from '../ui/StatusMessage'
import { Text } from '../ui/Text'
import { TextLink } from '../ui/TextLink'
import { Toolbar } from '../ui/Toolbar'
import { formatImportTime, keptSearch, lessonPath } from './importShared'
import { DeleteDialog } from './LessonDialogs'
import { useImportLimits } from './useImportLimits'
import { usePolling } from './usePolling'
import { useVocabularyList } from './useVocabularyList'

const BADGES: Record<ImportStatus, { tone: StatusTone; icon: IconName }> = {
  ready: { tone: 'success', icon: 'right' },
  processing: { tone: 'neutral', icon: 'clock' },
  failed: { tone: 'danger', icon: 'wrong' },
}

export function ImportsPage() {
  const { t, i18n } = useTranslation()
  const language = i18n.resolvedLanguage
  const navigate = useNavigate()
  const wide = useOutletContext<boolean>()
  const [searchParams] = useSearchParams()
  const content = useRef<HTMLDivElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  // "Choose file" of the upload part.
  const chooseButton = useRef<HTMLButtonElement>(null)
  // Where focus goes when its place is gone: "Choose file", or the h1 while there is no
  // such button or it is disabled.
  const home = useCallback(() => {
    const choose = chooseButton.current
    return choose && !choose.disabled ? choose : heading.current
  }, [])
  const homeRef = useMemo(
    () => ({
      get current() {
        return home()
      },
    }),
    [home],
  )
  const limits = useImportLimits()
  // The one message of the last delete: done, or a file that was gone.
  const [message, setMessage] = useState<{ gone?: boolean; text: string }>()
  // The last announcement of a status that changed while the list was followed.
  const [changed, setChanged] = useState('')
  const onViewChange = useCallback(() => {
    setMessage(undefined)
    setChanged('')
  }, [])
  const {
    items,
    stale,
    page,
    pageCount,
    showPager,
    goToPage,
    status,
    loadError,
    retrying,
    retry,
    reloading,
    reload,
    reloadFirstPage,
    isReading,
    drop,
    listArea,
    retryButton,
    topPrevious,
    topNext,
    bottomPrevious,
    bottomNext,
  } = useVocabularyList(listImports, onViewChange, {
    found: (total) => t('imports.list.found', { count: total }),
    focusTarget: home,
  })

  const statusName = (status: ImportStatus) => t(`imports.status.${status}`)
  const importPath = (id: string) =>
    `/teacher/imports/${encodeURIComponent(id)}${keptSearch(searchParams)}`

  const [compared, setCompared] = useState(items)
  if (items !== compared) {
    setCompared(items)
    const changes = (items ?? [])
      .filter((item) =>
        compared?.some(
          (old) => old.id === item.id && old.status !== item.status,
        ),
      )
      .map((item) =>
        t('imports.list.statusChanged', {
          date: formatImportTime(item.createdAt, language),
          status: statusName(item.status),
        }),
      )
    if (changes.length > 0) {
      setChanged(changes.join(' '))
    }
  }

  usePolling(
    !loadError &&
      !stale &&
      !!items?.some((item) => item.status === 'processing'),
    () => (isReading() ? Promise.resolve() : reload()),
  )

  const [deleting, setDeleting] = useState<{
    item: ImportSummary
    opener: HTMLButtonElement
  }>()
  const [links] = useState(() => new Map<string, HTMLAnchorElement>())
  // The rows as shown now, for the answer of a delete that started before.
  const shown = useRef(items)
  // A row was removed: the row whose link takes the focus, if there is one.
  const afterRemoval = useRef<{ id?: string }>(undefined)

  useEffect(() => {
    shown.current = items
  })

  // An effect, so it runs after the closing dialog has tried to hand the focus back.
  useEffect(() => {
    const pending = afterRemoval.current
    if (!pending) {
      return
    }
    afterRemoval.current = undefined
    const next = pending.id ? links.get(pending.id) : undefined
    ;(next ?? home())?.focus()
  })

  // A deleted or gone file: its row goes, the list and the limits are read again, the focus
  // moves to the next row, else the previous one.
  function remove(id: string, gone: boolean) {
    const rows = shown.current ?? []
    const at = rows.findIndex((item) => item.id === id)
    afterRemoval.current = {
      id: at < 0 ? undefined : (rows[at + 1] ?? rows[at - 1])?.id,
    }
    setDeleting(undefined)
    drop(id)
    setMessage({
      gone,
      text: t(gone ? 'imports.list.gone' : 'imports.list.deleted'),
    })
    void reload()
    void limits.reload()
  }

  const columns = [
    {
      header: t('imports.list.uploaded'),
      size: 'primary',
      narrow: 'primary',
    },
    {
      header: t('imports.list.status'),
      size: 'secondary',
      narrow: 'end-top',
    },
    {
      header: t('imports.list.expiry'),
      size: 'secondary',
      narrow: 'end-bottom',
    },
    {
      header: t('imports.list.actions'),
      size: 'fit',
      narrow: 'full',
      kind: 'actions',
    },
  ] as const satisfies readonly DataTableColumn[]

  const pager = (bottom: boolean) => (
    <Pager
      page={page}
      pages={pageCount}
      previousRef={bottom ? bottomPrevious : topPrevious}
      nextRef={bottom ? bottomNext : topNext}
      onPrevious={() => goToPage(page - 1, bottom)}
      onNext={() => goToPage(page + 1, bottom)}
    />
  )

  function row(item: ImportSummary) {
    const date = formatImportTime(item.createdAt, language)
    const kind = t(
      item.contentType === PDF_TYPE ? 'imports.list.pdf' : 'imports.list.image',
    )
    const expires = formatLongDate(item.expiresAt, language)
    return (
      <DataTableRow
        key={item.id}
        name={
          <TextLink
            ref={(link) => {
              if (link) links.set(item.id, link)
              else links.delete(item.id)
            }}
            to={importPath(item.id)}
          >
            {date}
          </TextLink>
        }
        detail={
          item.pageCount === null
            ? kind
            : `${kind}, ${t('imports.list.pages', { count: item.pageCount })}`
        }
        cells={[
          <StatusBadge key="status" {...BADGES[item.status]} wrapLabelOnNarrow>
            {statusName(item.status)}
          </StatusBadge>,
          t('imports.list.expires', { date: expires }),
          <ButtonRow key="actions" flush>
            <Button
              variant="quiet"
              icon="trash"
              rowAction
              ariaLabel={t('imports.delete.actionFor', { date })}
              onClick={(event) => {
                setMessage(undefined)
                setDeleting({ item, opener: event.currentTarget })
              }}
            >
              {t('imports.delete.action')}
            </Button>
          </ButtonRow>,
        ]}
      />
    )
  }

  const lesson = lessonPath(searchParams)

  return (
    <Page layout="full">
      {lesson && wide ? (
        <PageContent>
          <BackLink to={lesson}>{t('imports.back')}</BackLink>
        </PageContent>
      ) : null}
      <PageHeader
        title={t('imports.title')}
        titleRef={heading}
        phoneTitleBar
        back={
          lesson && !wide
            ? {
                label: t('imports.backParent'),
                onClick: () => void navigate(lesson),
                avoidBelow: content,
              }
            : undefined
        }
      />
      <PageContent ref={content}>
        <ImportUpload
          limits={limits.limits}
          limitsFailed={limits.failed}
          reloadLimits={limits.reload}
          chooseRef={chooseButton}
          importPath={importPath}
          onStored={() => {
            // The file may be on the server now: page 1 shows it, newest first.
            reloadFirstPage()
            void limits.reload()
          }}
        />
        <StatusMessage tone="success">
          {message && !message.gone ? message.text : undefined}
        </StatusMessage>
        {message?.gone ? (
          <StatusMessage tone="danger">{message.text}</StatusMessage>
        ) : null}
        {loadError ? (
          <ErrorWithRetry
            message={t('imports.list.loadFailed')}
            retryVariant="secondary"
            onRetry={retry}
            busy={retrying}
            retryRef={retryButton}
          />
        ) : null}
      </PageContent>
      {showPager ? <Toolbar end>{pager(false)}</Toolbar> : null}
      <div ref={listArea} aria-busy={stale ? true : undefined}>
        {items === undefined || (items.length === 0 && reloading) ? (
          loadError ? null : (
            <PageContent>
              <Text>{t('ui.loading')}</Text>
            </PageContent>
          )
        ) : items.length === 0 ? (
          loadError ? null : (
            <PageContent>
              <Text wrap>{t('imports.list.empty')}</Text>
            </PageContent>
          )
        ) : (
          <DataTable label={t('imports.list.label')} columns={columns}>
            {items.map(row)}
          </DataTable>
        )}
      </div>
      {showPager ? <Toolbar end>{pager(true)}</Toolbar> : null}
      <LiveStatus message={status} />
      <LiveStatus message={changed} />
      {deleting ? (
        <DeleteDialog
          heading={t('imports.delete.title')}
          body={t('imports.delete.body')}
          describeBody
          keepLabel={t('imports.delete.keep')}
          confirmLabel={t('imports.delete.confirm')}
          busyLabel={t('imports.delete.confirming')}
          opener={deleting.opener}
          fallbackFocus={homeRef}
          send={async () => {
            await deleteImport(deleting.item.id)
            remove(deleting.item.id, false)
          }}
          onCancel={() => setDeleting(undefined)}
          onGone={() => remove(deleting.item.id, true)}
        />
      ) : null}
    </Page>
  )
}
