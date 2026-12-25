import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useOutletContext } from 'react-router'
import { ApiError } from '../api/client'
import type { VocabularyApi, VocabularyEntry } from '../api/vocabulary'
import { FrameBanner } from '../ui/AppFrame'
import { BackLink } from '../ui/BackLink'
import { Button } from '../ui/Button'
import { ButtonRow } from '../ui/ButtonRow'
import { DataTable, DataTableRow, type DataTableColumn } from '../ui/DataTable'
import { ErrorWithRetry } from '../ui/ErrorWithRetry'
import { LearnedMarker } from '../ui/LearnedMarker'
import { LiveStatus } from '../ui/LiveStatus'
import { Page, PageContent } from '../ui/Page'
import { PageHeader } from '../ui/PageHeader'
import { Pager } from '../ui/Pager'
import { SearchField } from '../ui/SearchField'
import { StatusBadge } from '../ui/StatusBadge'
import { StatusMessage } from '../ui/StatusMessage'
import { Text } from '../ui/Text'
import { Toolbar } from '../ui/Toolbar'
import { VocabularyEntryDetail } from '../ui/VocabularyEntryDetail'
import { VocabularyGroup } from '../ui/VocabularyGroupHeading'
import { DeleteDialog } from './LessonDialogs'
import {
  useVocabularyCourses,
  type CoursesRead,
  type VocabularyRead,
} from './useVocabularyCourses'
import { useVocabularyList } from './useVocabularyList'
import { AddWordDialog, EditWordDialog } from './VocabularyDialogs'
import {
  VocabularyImportDialog,
  type ImportTexts,
} from './VocabularyImportDialog'

// The entries in the order received, cut into runs of one lesson. The client never sorts or
// merges: a lesson's entries are contiguous, and a page border can cut a run.
function byLesson(entries: VocabularyEntry[]): VocabularyEntry[][] {
  const groups: VocabularyEntry[][] = []
  for (const entry of entries) {
    const group = groups.at(-1)
    if (group && group[0].lesson?.id === entry.lesson?.id) {
      group.push(entry)
    } else {
      groups.push([entry])
    }
  }
  return groups
}

// The texts that differ between the two roles; the rest are `vocabulary.*`.
export type VocabularyTexts = {
  title: string
  // The muted line under the header.
  lead?: string
  empty: string
  loadFailed: string
  coursesFailed: string
  noCourseHint: string
  // Why "Import" and "Add word" are disabled for a deactivated student.
  deactivatedHint?: string
  translationLabel?: string
  deleteBody: string
  added: (word: string) => string
  // The add and edit dialogs' own message for a refusal code.
  errors?: Partial<Record<string, string>>
  // The import dialog's own texts, where they differ from the student's.
  importTexts?: ImportTexts
}

// The dictionary of one person, for the student and for their teacher.
export function VocabularyScreen({
  api,
  loadCourses,
  sessionLanguage,
  texts: textsFor,
  addedByLabel,
  back,
  extra,
  notFound,
  holdLead,
}: {
  // `api` and `loadCourses` must keep their identity across renders.
  api: VocabularyApi
  loadCourses: () => Promise<CoursesRead>
  // The native language, when the courses read does not tell it.
  sessionLanguage?: string
  texts: (read: VocabularyRead) => VocabularyTexts
  // The badge of an entry; undefined for none.
  addedByLabel: (addedBy: VocabularyEntry['addedBy']) => string | undefined
  // The way back: the link on the wide layout, the title bar's parent line on the narrow one.
  back?: { to: string; label: string; parent: string }
  // A second header action and its hint, before "Import" and "Add word".
  extra?: (view: {
    total: number | undefined
    query: string
    searched: string
    canAdd: boolean
  }) => { action: ReactNode; hint: ReactNode }
  // Replaces the page when a read answers 404; without it a 404 is a failed read.
  notFound?: ReactNode
  // Keeps one blank line for the lead until the courses read ends, so the page under it
  // does not move when the line comes, at widths where the line fits on one line; where it
  // wraps (360 px) the list moves by one line, which is accepted.
  holdLead?: boolean
}) {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const wide = useOutletContext<boolean>()
  const content = useRef<HTMLDivElement>(null)
  const columns = [
    {
      header: t('vocabulary.columns.word'),
      size: 'primary',
      narrow: 'primary',
    },
    {
      header: t('vocabulary.columns.actions'),
      size: 'fit',
      narrow: 'full',
      kind: 'actions',
    },
  ] as const satisfies readonly DataTableColumn[]
  // The one message of the last write: a success, or an entry that was gone.
  const [message, setMessage] = useState<{ gone?: boolean; text: string }>()
  const clearMessage = useCallback(() => setMessage(undefined), [])
  const {
    items,
    total,
    searched,
    query,
    stale,
    page,
    pageCount,
    showPager,
    goToPage,
    status,
    loadError,
    notFound: listNotFound,
    retrying,
    retry,
    reloading,
    reload,
    reloadFirstPage,
    update,
    drop,
    draft,
    changeDraft,
    submitSearch,
    clearSearch,
    searchField,
    listArea,
    retryButton,
    topPrevious,
    topNext,
    bottomPrevious,
    bottomNext,
  } = useVocabularyList(api.list, clearMessage)
  const addButton = useRef<HTMLButtonElement>(null)
  const courses = useVocabularyCourses(
    loadCourses,
    sessionLanguage,
    addButton,
    searchField,
  )
  const { nativeLanguage, student } = courses
  const texts = textsFor({ nativeLanguage, student })
  const [adding, setAdding] = useState<{ opener: HTMLButtonElement }>()
  const [importing, setImporting] = useState<{ opener: HTMLButtonElement }>()
  type Row = { entry: VocabularyEntry; opener: HTMLButtonElement }
  const [editing, setEditing] = useState<Row>()
  const [deleting, setDeleting] = useState<Row>()
  const [editButtons] = useState(() => new Map<string, HTMLButtonElement>())
  // The rows as shown now, for the answer of a write that started before.
  const shown = useRef(items)
  // A row was removed: the entry whose "Edit" takes the focus, if there is one.
  const afterRemoval = useRef<{ id?: string }>(undefined)
  const hintId = useId()
  const canAdd = !courses.failed && !!courses.offered?.length
  // Why "Import" and "Add word" are disabled, where there is something to say: deactivated wins.
  const addHint = courses.failed
    ? undefined
    : student?.active === false
      ? texts.deactivatedHint
      : courses.offered?.length === 0
        ? texts.noCourseHint
        : undefined
  const second = extra?.({ total, query, searched, canAdd })

  // The dialogs show a refusal in the page's own words where it has them.
  async function inOwnWords<Result>(sent: Promise<Result>): Promise<Result> {
    try {
      return await sent
    } catch (failure) {
      if (!(failure instanceof ApiError) || !failure.code) {
        throw failure
      }
      const message = texts.errors?.[failure.code]
      if (!message) {
        throw failure
      }
      throw new ApiError({
        message,
        status: failure.status,
        code: failure.code,
      })
    }
  }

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
    const next = pending.id ? editButtons.get(pending.id) : undefined
    const add = addButton.current
    ;(next ?? (add && !add.disabled ? add : searchField.current))?.focus()
  })

  // A deleted or gone entry: its row goes, the list is read again, the focus moves to the
  // next row, else the previous one.
  function remove(id: string, gone: boolean, text: string) {
    const list = shown.current ?? []
    const at = list.findIndex((entry) => entry.id === id)
    afterRemoval.current = {
      id: at < 0 ? undefined : (list[at + 1] ?? list[at - 1])?.id,
    }
    setEditing(undefined)
    setDeleting(undefined)
    drop(id)
    setMessage({ gone, text })
    reload()
  }
  const removeGone = (id: string) =>
    remove(id, true, t('vocabulary.errors.gone'))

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

  // After every hook: the dialogs go with the page.
  if (notFound && (listNotFound || courses.notFound)) {
    return notFound
  }

  return (
    <Page layout="full">
      {back && wide ? (
        <PageContent>
          <BackLink to={back.to}>{back.label}</BackLink>
        </PageContent>
      ) : null}
      <PageHeader
        title={texts.title}
        phoneTitleBar
        back={
          back && !wide
            ? {
                label: back.parent,
                onClick: () => void navigate(back.to),
                avoidBelow: content,
              }
            : undefined
        }
        count={
          total === undefined
            ? undefined
            : new Intl.NumberFormat(i18n.resolvedLanguage).format(total)
        }
        reserveCount
        action={
          <ButtonRow flush>
            {second?.action}
            <Button
              variant="quiet"
              icon="plus"
              disabled={!canAdd}
              ariaDescribedBy={addHint ? hintId : undefined}
              onClick={(event) => {
                setMessage(undefined)
                setImporting({ opener: event.currentTarget })
              }}
            >
              {t('vocabulary.import.action')}
            </Button>
            <Button
              ref={addButton}
              icon="plus"
              disabled={!canAdd}
              ariaDescribedBy={addHint ? hintId : undefined}
              onClick={(event) => {
                setMessage(undefined)
                setAdding({ opener: event.currentTarget })
              }}
            >
              {t('vocabulary.add.action')}
            </Button>
          </ButtonRow>
        }
      />
      <PageContent ref={content}>
        <FrameBanner />
        {texts.lead ? (
          <Text>{texts.lead}</Text>
        ) : holdLead && courses.offered === undefined && !courses.failed ? (
          <div aria-hidden="true">
            <Text noMargin>{'\u00a0'}</Text>
          </div>
        ) : null}
        <StatusMessage tone="success">
          {message && !message.gone ? message.text : undefined}
        </StatusMessage>
        {message?.gone ? (
          <StatusMessage tone="danger">{message.text}</StatusMessage>
        ) : null}
        {loadError ? (
          <ErrorWithRetry
            message={texts.loadFailed}
            retryVariant="secondary"
            busy={retrying}
            retryRef={retryButton}
            onRetry={retry}
          />
        ) : null}
        {courses.failed ? (
          <ErrorWithRetry
            message={texts.coursesFailed}
            retryVariant="secondary"
            busy={courses.retrying}
            retryRef={courses.retryButton}
            onRetry={() => void courses.retry()}
          />
        ) : null}
        {addHint ? (
          <div id={hintId}>
            <Text noMargin>{addHint}</Text>
          </div>
        ) : null}
        {second?.hint}
      </PageContent>
      <Toolbar>
        <SearchField
          label={t('vocabulary.search.label')}
          value={draft}
          inputRef={searchField}
          onChange={changeDraft}
          onSubmit={submitSearch}
        />
        {showPager ? pager(false) : null}
      </Toolbar>
      <div ref={listArea} aria-busy={stale ? true : undefined}>
        <PageContent>
          {items === undefined || (items.length === 0 && reloading) ? (
            loadError ? null : (
              <Text>{t('ui.loading')}</Text>
            )
          ) : items.length === 0 && !loadError ? (
            searched !== '' ? (
              <>
                <Text wrap>
                  {t('vocabulary.search.noMatch', { query: searched })}
                </Text>
                <ButtonRow flush>
                  <Button variant="secondary" onClick={clearSearch}>
                    {t('vocabulary.search.clear')}
                  </Button>
                </ButtonRow>
              </>
            ) : (
              <Text>{texts.empty}</Text>
            )
          ) : null}
        </PageContent>
        {byLesson(items ?? []).map((group) => {
          const { lesson, course } = group[0]
          const heading = lesson?.title ?? t('vocabulary.group.other')
          return (
            <VocabularyGroup
              // Not the first entry's id: removing that row must not remount the group.
              key={lesson?.id ?? ''}
              title={heading}
              course={lesson ? course?.title : undefined}
            >
              <DataTable label={heading} columns={columns} hideHead>
                {group.map((entry) => {
                  const addedBy = addedByLabel(entry.addedBy)
                  return (
                    <DataTableRow
                      key={entry.id}
                      name={
                        <span lang={entry.sourceLanguage}>{entry.text}</span>
                      }
                      badge={
                        <>
                          {addedBy ? (
                            <StatusBadge
                              tone="neutral"
                              icon="people"
                              alignBaseline
                            >
                              {addedBy}
                            </StatusBadge>
                          ) : null}
                          <LearnedMarker practice={entry.practice} />
                        </>
                      }
                      detail={
                        <VocabularyEntryDetail
                          translation={entry.translation}
                          context={entry.context}
                          sourceLanguage={entry.sourceLanguage}
                          translationLanguage={entry.translationLanguage}
                        />
                      }
                      cells={[
                        <ButtonRow key="actions" flush>
                          <Button
                            ref={(element) => {
                              if (element) {
                                editButtons.set(entry.id, element)
                              } else {
                                editButtons.delete(entry.id)
                              }
                            }}
                            variant="quiet"
                            icon="pencil"
                            rowAction
                            ariaLabel={t('vocabulary.edit.actionFor', {
                              word: entry.text,
                            })}
                            onClick={(event) => {
                              setMessage(undefined)
                              setEditing({ entry, opener: event.currentTarget })
                            }}
                          >
                            {t('vocabulary.edit.action')}
                          </Button>
                          <Button
                            variant="quiet"
                            icon="trash"
                            rowAction
                            ariaLabel={t('vocabulary.delete.actionFor', {
                              word: entry.text,
                            })}
                            onClick={(event) => {
                              setMessage(undefined)
                              setDeleting({
                                entry,
                                opener: event.currentTarget,
                              })
                            }}
                          >
                            {t('vocabulary.delete.action')}
                          </Button>
                        </ButtonRow>,
                      ]}
                    />
                  )
                })}
              </DataTable>
            </VocabularyGroup>
          )
        })}
      </div>
      {showPager ? <Toolbar end>{pager(true)}</Toolbar> : null}
      <LiveStatus message={status} />
      {adding ? (
        <AddWordDialog
          courses={courses.offered ?? []}
          translationLanguage={nativeLanguage}
          translationLabel={texts.translationLabel}
          deactivatedHint={texts.deactivatedHint}
          opener={adding.opener}
          fallbackFocus={searchField}
          onRefreshCourses={courses.refresh}
          send={(entry) => inOwnWords(api.create(entry))}
          onCancel={() => setAdding(undefined)}
          onAdded={(word) => {
            setAdding(undefined)
            setMessage({ text: texts.added(word) })
            reload()
          }}
        />
      ) : null}
      {importing ? (
        <VocabularyImportDialog
          courses={courses.offered ?? []}
          translationLanguage={nativeLanguage}
          deactivatedHint={texts.deactivatedHint}
          texts={texts.importTexts}
          opener={importing.opener}
          fallbackFocus={searchField}
          onRefreshCourses={courses.refresh}
          send={api.importWords}
          onCancel={() => setImporting(undefined)}
          onPartial={reload}
          onImported={(message) => {
            setImporting(undefined)
            setMessage({ text: message })
            reloadFirstPage()
          }}
        />
      ) : null}
      {editing ? (
        <EditWordDialog
          entry={editing.entry}
          opener={editing.opener}
          fallbackFocus={searchField}
          send={(change) => inOwnWords(api.update(editing.entry.id, change))}
          onCancel={() => setEditing(undefined)}
          onSaved={({ text, translation, context }) => {
            setEditing(undefined)
            update(editing.entry.id, { text, translation, context })
            setMessage({ text: t('vocabulary.saved', { word: text }) })
          }}
          onGone={() => removeGone(editing.entry.id)}
        />
      ) : null}
      {deleting ? (
        <DeleteDialog
          heading={t('vocabulary.delete.title', { word: deleting.entry.text })}
          body={texts.deleteBody}
          describeBody
          keepLabel={t('vocabulary.delete.keep')}
          confirmLabel={t('vocabulary.delete.confirm')}
          busyLabel={t('vocabulary.delete.confirming')}
          opener={deleting.opener}
          fallbackFocus={searchField}
          send={async () => {
            await api.remove(deleting.entry.id)
            remove(
              deleting.entry.id,
              false,
              t('vocabulary.deleted', { word: deleting.entry.text }),
            )
          }}
          onCancel={() => setDeleting(undefined)}
          onGone={() => removeGone(deleting.entry.id)}
        />
      ) : null}
    </Page>
  )
}
