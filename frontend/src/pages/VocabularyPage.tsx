import { useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { listVocabulary, type VocabularyEntry } from '../api/vocabulary'
import { useAuth } from '../auth/AuthProvider'
import { FrameBanner } from '../ui/AppFrame'
import { Button } from '../ui/Button'
import { ButtonRow } from '../ui/ButtonRow'
import { DataTable, DataTableRow, type DataTableColumn } from '../ui/DataTable'
import { ErrorWithRetry } from '../ui/ErrorWithRetry'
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
import { useVocabularyCourses } from './useVocabularyCourses'
import { useVocabularyList } from './useVocabularyList'
import { AddWordDialog } from './VocabularyDialogs'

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
  const {
    items,
    total,
    searched,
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
  } = useVocabularyList(listVocabulary)
  const { state } = useAuth()
  const nativeLanguage =
    state.status === 'user' ? state.user.nativeLanguage : undefined
  const addButton = useRef<HTMLButtonElement>(null)
  const courses = useVocabularyCourses(nativeLanguage, addButton, searchField)
  const [adding, setAdding] = useState<{ opener: HTMLButtonElement }>()
  // The one message of the last write.
  const [message, setMessage] = useState<string>()
  const hintId = useId()
  const noCourse = !courses.failed && courses.offered?.length === 0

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
          <Button
            ref={addButton}
            icon="plus"
            disabled={courses.failed || !courses.offered?.length}
            ariaDescribedBy={noCourse ? hintId : undefined}
            onClick={(event) => {
              setMessage(undefined)
              setAdding({ opener: event.currentTarget })
            }}
          >
            {t('vocabulary.add.action')}
          </Button>
        }
      />
      <PageContent>
        <FrameBanner />
        <StatusMessage tone="success">{message}</StatusMessage>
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
            <Text>{t('vocabulary.add.hint')}</Text>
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
              key={group[0].id}
              title={heading}
              course={lesson ? course?.title : undefined}
            >
              <DataTable label={heading} columns={columns} hideHead>
                {group.map((entry) => (
                  <DataTableRow
                    key={entry.id}
                    name={<span lang={entry.sourceLanguage}>{entry.text}</span>}
                    badge={
                      entry.addedBy === 'TEACHER' ? (
                        <StatusBadge tone="neutral" icon="people">
                          {t('vocabulary.fromTeacher')}
                        </StatusBadge>
                      ) : undefined
                    }
                    detail={
                      <VocabularyEntryDetail
                        translation={entry.translation}
                        context={entry.context}
                        sourceLanguage={entry.sourceLanguage}
                        translationLanguage={entry.translationLanguage}
                      />
                    }
                    cells={[null]}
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
          onCancel={() => setAdding(undefined)}
          onAdded={(word) => {
            setAdding(undefined)
            setMessage(t('vocabulary.added', { word }))
            reload()
          }}
        />
      ) : null}
    </Page>
  )
}
