import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  createVocabularyEntry,
  deleteVocabularyEntry,
  listVocabulary,
  updateVocabularyEntry,
  type VocabularyEntry,
} from '../api/vocabulary'
import { useAuth } from '../auth/AuthProvider'
import { FrameBanner } from '../ui/AppFrame'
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
import { useVocabularyCourses } from './useVocabularyCourses'
import { useVocabularyList } from './useVocabularyList'
import { AddWordDialog, EditWordDialog } from './VocabularyDialogs'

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

export function VocabularyPage() {
  const { t, i18n } = useTranslation()
  const title = t('rail.dictionary')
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
    retrying,
    retry,
    reloading,
    reload,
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
  } = useVocabularyList(listVocabulary, clearMessage)
  const { state } = useAuth()
  const nativeLanguage =
    state.status === 'user' ? state.user.nativeLanguage : undefined
  const addButton = useRef<HTMLButtonElement>(null)
  const courses = useVocabularyCourses(nativeLanguage, addButton, searchField)
  const [adding, setAdding] = useState<{ opener: HTMLButtonElement }>()
  type Row = { entry: VocabularyEntry; opener: HTMLButtonElement }
  const [editing, setEditing] = useState<Row>()
  const [deleting, setDeleting] = useState<Row>()
  const [editButtons] = useState(() => new Map<string, HTMLButtonElement>())
  // The rows as shown now, for the answer of a write that started before.
  const shown = useRef(items)
  // A row was removed: the entry whose "Edit" takes the focus, if there is one.
  const afterRemoval = useRef<{ id?: string }>(undefined)
  const hintId = useId()
  const practiseHintId = useId()
  const noCourse = !courses.failed && courses.offered?.length === 0
  const canAdd = !courses.failed && !!courses.offered?.length
  // The search of the shown total; with nothing shown, the one in the URL. With a search the
  // unsearched total is not known, so "Practise" is enabled.
  const searchActive = (total === undefined ? query : searched) !== ''
  const canPractise = searchActive || !!total
  const practiseHint = !canPractise && total === 0 && canAdd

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

  return (
    <Page layout="full">
      <PageHeader
        title={title}
        phoneTitleBar
        count={
          total === undefined
            ? undefined
            : new Intl.NumberFormat(i18n.resolvedLanguage).format(total)
        }
        reserveCount
        action={
          <ButtonRow flush>
            {canPractise ? (
              <ButtonLink to="/student/vocabulary/practice" icon="play">
                {t('vocabulary.practice.action')}
              </ButtonLink>
            ) : (
              <Button
                variant="quiet"
                icon="play"
                disabled
                ariaDescribedBy={practiseHint ? practiseHintId : undefined}
              >
                {t('vocabulary.practice.action')}
              </Button>
            )}
            <Button
              ref={addButton}
              icon="plus"
              disabled={!canAdd}
              ariaDescribedBy={noCourse ? hintId : undefined}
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
      <PageContent>
        <FrameBanner />
        <StatusMessage tone="success">
          {message && !message.gone ? message.text : undefined}
        </StatusMessage>
        {message?.gone ? (
          <StatusMessage tone="danger">{message.text}</StatusMessage>
        ) : null}
        {loadError ? (
          <ErrorWithRetry
            message={t('vocabulary.loadFailed')}
            retryVariant="secondary"
            busy={retrying}
            retryRef={retryButton}
            onRetry={retry}
          />
        ) : null}
        {courses.failed ? (
          <ErrorWithRetry
            message={t('vocabulary.coursesFailed')}
            retryVariant="secondary"
            busy={courses.retrying}
            retryRef={courses.retryButton}
            onRetry={() => void courses.retry()}
          />
        ) : null}
        {noCourse ? (
          <div id={hintId}>
            <Text noMargin>{t('vocabulary.add.hint')}</Text>
          </div>
        ) : null}
        {practiseHint ? (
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
                  {t('vocabulary.search.noMatch', { query: searched })}
                </Text>
                <ButtonRow flush>
                  <Button variant="secondary" onClick={clearSearch}>
                    {t('vocabulary.search.clear')}
                  </Button>
                </ButtonRow>
              </>
            ) : (
              <Text>{t('vocabulary.empty')}</Text>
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
                {group.map((entry) => (
                  <DataTableRow
                    key={entry.id}
                    name={<span lang={entry.sourceLanguage}>{entry.text}</span>}
                    badge={
                      <>
                        {entry.addedBy === 'TEACHER' ? (
                          <StatusBadge
                            tone="neutral"
                            icon="people"
                            alignBaseline
                          >
                            {t('vocabulary.fromTeacher')}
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
                            setDeleting({ entry, opener: event.currentTarget })
                          }}
                        >
                          {t('vocabulary.delete.action')}
                        </Button>
                      </ButtonRow>,
                    ]}
                  />
                ))}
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
          opener={adding.opener}
          fallbackFocus={searchField}
          onRefreshCourses={courses.refresh}
          send={createVocabularyEntry}
          onCancel={() => setAdding(undefined)}
          onAdded={(word) => {
            setAdding(undefined)
            setMessage({ text: t('vocabulary.added', { word }) })
            reload()
          }}
        />
      ) : null}
      {editing ? (
        <EditWordDialog
          entry={editing.entry}
          opener={editing.opener}
          fallbackFocus={searchField}
          send={(change) => updateVocabularyEntry(editing.entry.id, change)}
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
          body={t('vocabulary.delete.body')}
          describeBody
          keepLabel={t('vocabulary.delete.keep')}
          confirmLabel={t('vocabulary.delete.confirm')}
          busyLabel={t('vocabulary.delete.confirming')}
          opener={deleting.opener}
          fallbackFocus={searchField}
          send={async () => {
            await deleteVocabularyEntry(deleting.entry.id)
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
