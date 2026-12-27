import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useOutletContext } from 'react-router'
import { ApiError } from '../api/client'
import type { StudentCourse } from '../api/studentCourses'
import type {
  VocabularyApi,
  VocabularyEntry,
  VocabularyKind,
} from '../api/vocabulary'
import { FrameBanner } from '../ui/AppFrame'
import { BackLink } from '../ui/BackLink'
import { Button } from '../ui/Button'
import { ButtonLink } from '../ui/ButtonLink'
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
import { useKnownWords } from './useKnownWords'
import {
  pageKind,
  useVocabularyCourses,
  type CoursesRead,
  type PageKind,
  type VocabularyRead,
} from './useVocabularyCourses'
import { useVocabularyList } from './useVocabularyList'
import { AddWordDialog, EditWordDialog } from './VocabularyDialogs'
import {
  VocabularyImportDialog,
  type ImportTexts,
} from './VocabularyImportDialog'
import { groupEntries, type EntryGroup } from './vocabularyGroups'

// The texts that differ between the two roles; the rest are `vocabulary.*`.
export type VocabularyTexts = {
  title: string
  // The muted line under the header.
  lead?: string
  // The texts of the page that follow the kind of the courses read.
  byKind: Record<
    PageKind,
    {
      addAction: string
      empty: string
      // Why "Import" and "Add" are disabled for a deactivated student.
      deactivatedHint?: string
    }
  >
  loadFailed: string
  coursesFailed: string
  noCourseHint: string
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
  readWords,
  notFound,
  holdLead,
}: {
  // `api` and `loadCourses` must keep their identity across renders.
  api: VocabularyApi
  loadCourses: () => Promise<CoursesRead>
  // The native language, when the courses read does not tell it.
  sessionLanguage?: string
  // `courses` are all the courses read, undefined until a read answers.
  texts: (read: VocabularyRead, courses?: StudentCourse[]) => VocabularyTexts
  // The badge of an entry; undefined for none.
  addedByLabel: (addedBy: VocabularyEntry['addedBy']) => string | undefined
  // The way back: the link on the wide layout, the title bar's parent line on the narrow one.
  back?: { to: string; label: string; parent: string }
  // The number of saved words. With it the page is the student's own and has "Practise",
  // before "Import" and "Add". Must keep its identity across renders.
  readWords?: () => Promise<number>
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
  // The one message of the last write: a success, or an entry that was gone.
  const [message, setMessage] = useState<{ gone?: boolean; text: string }>()
  const clearMessage = useCallback(() => setMessage(undefined), [])
  // The rows of each answer as received, to tell them from a local drop or update.
  const [answers] = useState(() => new WeakSet<VocabularyEntry[]>())
  const list = useCallback(
    async (request: Parameters<VocabularyApi['list']>[0]) => {
      const result = await api.list({ ...request, kind: 'ALL' })
      answers.add(result.items)
      return result
    },
    [api, answers],
  )
  // A term was shown on this visit.
  const [termShown, setTermShown] = useState(false)
  // Told by the courses read; until it answers, a student is taken to have words only.
  const termCourse = useRef(false)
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
  } = useVocabularyList(list, clearMessage, {
    // Words, or entries for a student who has, or has seen, more than words.
    found: (count, q, rows) => {
      const entries =
        termCourse.current ||
        termShown ||
        rows.some((entry) => entry.kind === 'TERM')
      if (count === 0 && q !== '') {
        return t(
          entries
            ? 'vocabulary.search.nothing'
            : 'vocabulary.search.noMatchStatus',
        )
      }
      return t(
        entries ? 'vocabulary.search.entries' : 'vocabulary.search.found',
        { count },
      )
    },
  })
  const addButton = useRef<HTMLButtonElement>(null)
  const courses = useVocabularyCourses(
    loadCourses,
    sessionLanguage,
    addButton,
    searchField,
  )
  const { nativeLanguage, student } = courses
  const texts = textsFor({ nativeLanguage, student }, courses.courses)
  const hasTermCourse = !!courses.courses?.some(
    (course) => course.targetLanguage === null,
  )
  useEffect(() => {
    termCourse.current = hasTermCourse
  }, [hasTermCourse])
  if (!termShown && items?.some((entry) => entry.kind === 'TERM')) {
    setTermShown(true)
  }
  const kind = courses.failed
    ? 'WORD'
    : pageKind(courses.courses ?? [], nativeLanguage)
  const byKind = texts.byKind[kind]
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
      ? byKind.deactivatedHint
      : courses.offered?.length === 0
        ? texts.noCourseHint
        : undefined
  const known = useKnownWords({
    readWords,
    items,
    isAnswer: (rows) => answers.has(rows),
    total,
    query,
    searched,
    canAdd,
    pageKind: kind,
    termsSeen:
      termShown ||
      !!courses.offered?.some((course) => course.targetLanguage === null),
  })
  // The "Practise" link, and the one that left the page with the focus on it.
  const practiseLink = useRef<HTMLAnchorElement>(null)
  const leftFocused = useRef<HTMLAnchorElement>(null)
  const holdPractiseLink = useCallback((element: HTMLAnchorElement | null) => {
    if (!element && document.activeElement === practiseLink.current) {
      leftFocused.current = practiseLink.current
    }
    practiseLink.current = element
  }, [])
  useLayoutEffect(() => {
    const left = leftFocused.current
    leftFocused.current = null
    if (left && !left.isConnected) {
      searchField.current?.focus()
    }
  })
  const practiseHintId = useId()
  const practise = readWords ? known.practise : 'none'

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
  function remove(
    id: string,
    kind: VocabularyKind,
    gone: boolean,
    text: string,
  ) {
    if (kind === 'WORD') {
      known.forget()
    }
    // In the shown order, which is not the received one.
    const list = groupEntries(shown.current ?? []).flatMap((each) => each.rows)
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
  const removeGone = ({ id, kind }: VocabularyEntry) =>
    remove(id, kind, true, t('vocabulary.errors.gone'))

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

  const heading = ({ lesson, course, rows }: EntryGroup) =>
    lesson?.title ??
    (rows[0].kind === 'WORD'
      ? t('vocabulary.group.other')
      : (course?.title ?? t('vocabulary.group.otherTerms')))
  // The name column says what the rows of the group are.
  const columnsOf = ({ rows }: EntryGroup) =>
    [
      {
        header: t(
          rows.every((entry) => entry.kind === 'WORD')
            ? 'vocabulary.columns.word'
            : rows.every((entry) => entry.kind === 'TERM')
              ? 'vocabulary.columns.term'
              : 'vocabulary.columns.wordOrTerm',
        ),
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
            {practise === 'link' ? (
              <ButtonLink
                ref={holdPractiseLink}
                to="/student/vocabulary/practice"
                icon="play"
              >
                {t('vocabulary.practice.action')}
              </ButtonLink>
            ) : practise === 'none' ? null : (
              <Button
                variant="quiet"
                icon="play"
                disabled
                ariaDescribedBy={
                  practise === 'hint' ? practiseHintId : undefined
                }
              >
                {t('vocabulary.practice.action')}
              </Button>
            )}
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
              {byKind.addAction}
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
        {practise === 'hint' ? (
          <div id={practiseHintId}>
            <Text noMargin>{t('vocabulary.practice.hint')}</Text>
          </div>
        ) : null}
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
                  {hasTermCourse || termShown
                    ? t('vocabulary.search.nothing')
                    : t('vocabulary.search.noMatch', { query: searched })}
                </Text>
                <ButtonRow flush>
                  <Button variant="secondary" onClick={clearSearch}>
                    {t('vocabulary.search.clear')}
                  </Button>
                </ButtonRow>
              </>
            ) : (
              <Text>{byKind.empty}</Text>
            )
          ) : null}
        </PageContent>
        {groupEntries(items ?? []).map((group) => {
          const title = heading(group)
          return (
            <VocabularyGroup
              key={group.key}
              title={title}
              course={group.lesson ? group.rows[0].course?.title : undefined}
            >
              <DataTable label={title} columns={columnsOf(group)} hideHead>
                {group.rows.map((entry) => {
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
          deactivatedHint={byKind.deactivatedHint}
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
          deactivatedHint={byKind.deactivatedHint}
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
          onGone={() => removeGone(editing.entry)}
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
              deleting.entry.kind,
              false,
              t('vocabulary.deleted', { word: deleting.entry.text }),
            )
          }}
          onCancel={() => setDeleting(undefined)}
          onGone={() => removeGone(deleting.entry)}
        />
      ) : null}
    </Page>
  )
}
