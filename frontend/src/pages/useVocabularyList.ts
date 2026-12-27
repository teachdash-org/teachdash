import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type RefObject,
} from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigationType, useSearchParams } from 'react-router'
import { ApiError } from '../api/client'
import { OWN_QUERY_CHANGE } from '../ui/AppFrame'
import { focusUnmoved } from '../ui/focusUnmoved'
import { PAGE_PATTERN, readPage, readQuery } from '../ui/listQuery'
import { useDebouncedCallback } from '../ui/useDebouncedCallback'

const PAGE_SIZE = 20

type LoadPage<Item> = (request: {
  page: number
  size: number
  q?: string
}) => Promise<{ items: Item[]; total: number }>

// What the last successful response showed: the rows, the total and the view they belong to.
type Loaded<Item> = { items: Item[]; total: number; q: string; page: number }

// A searched and paged dictionary list kept in the URL, with the rules of the admin teacher
// list (web-admin-teachers R6): debounce, stale answers, past-the-end page, pager focus,
// announcements. `loadPage` must keep its identity across renders. The import list uses it
// without the search, with `options`; the Students page uses it with `found` and `retryTarget`.
export function useVocabularyList<Item extends { id: string }>(
  loadPage: LoadPage<Item>,
  // A search, a page change, Back or Forward, not the past-the-end replace. Must keep its
  // identity across renders.
  onViewChange: () => void,
  options?: {
    // The announcement of a response that is not a page of several; `q` is its search.
    found?: (total: number, q: string, rows: Item[]) => string
    // Takes the focus where the search field did, so also from a row that a read drops.
    focusTarget?: () => HTMLElement | null
    // Takes the focus after a successful "Try again", where that is not the field. A page that
    // gives it has its own rules for focus that leaves with its rows: none is held for it.
    retryTarget?: () => HTMLElement | null
  },
) {
  const { t, i18n } = useTranslation()
  const [searchParams, setSearchParams] = useSearchParams()
  const location = useLocation()
  const rawQ = searchParams.get('q')
  const rawPage = searchParams.get('page')
  const q = readQuery(rawQ)
  const page = readPage(rawPage)
  const [draft, setDraft] = useState(q)
  const [loaded, setLoaded] = useState<Loaded<Item>>()
  const [status, setStatus] = useState('')
  const [loadError, setLoadError] = useState(false)
  // The newest load that answered or failed was a 404.
  const [notFound, setNotFound] = useState(false)
  // A "Try again" press is pending: the error and its button stay.
  const [retrying, setRetrying] = useState(false)
  // The list is being read again after a write: no rows then means "Loading…", not empty.
  const [reloading, setReloading] = useState(false)
  const mounted = useRef(false)
  const loadSeq = useRef(0)
  // The newest load has not answered yet.
  const loading = useRef(false)
  // The next view change is the past-the-end replace: not one the person made.
  const pastEnd = useRef(false)
  const searchField = useRef<HTMLInputElement>(null)
  const optionsRef = useRef(options)
  // The element of the list area that had focus when a read answered or failed; if the rows or
  // the load error then remove it, the search field (or `focusTarget`) takes the focus.
  const heldRow = useRef<Element | null>(null)
  // The view in the URL now: a load reads it when it is sent.
  const viewRef = useRef({ q, page })
  const setParamsRef = useRef(setSearchParams)
  // The next location change is this page's own (a search commit, the past-the-end replace):
  // the draft and the typing timer are left alone.
  const ownChange = useRef(false)
  // The next response is the answer to a search or a page change: it is announced.
  const announce = useRef<'search' | 'page' | false>(false)
  const retryPressed = useRef(false)
  // Another load removed the pressed "Try again" and failed too: the new one takes the focus.
  const focusRetry = useRef(false)
  const navigationType = useNavigationType()
  const lastLocation = useRef({ key: location.key, q, page })
  const listArea = useRef<HTMLDivElement>(null)
  const retryButton = useRef<HTMLButtonElement>(null)
  const topPrevious = useRef<HTMLButtonElement>(null)
  const topNext = useRef<HTMLButtonElement>(null)
  const bottomPrevious = useRef<HTMLButtonElement>(null)
  const bottomNext = useRef<HTMLButtonElement>(null)
  // The pager button that has focus now, if any; kept when a press disables it.
  const pagerFocus = useRef<RefObject<HTMLButtonElement | null> | null>(null)

  useEffect(() => {
    viewRef.current = { q, page }
    setParamsRef.current = setSearchParams
    optionsRef.current = options
  })

  const focusHome = useCallback((focusOptions?: FocusOptions) => {
    const own = optionsRef.current?.focusTarget
    const target = own ? own() : searchField.current
    target?.focus(focusOptions)
  }, [])

  const holdRowFocus = useCallback(() => {
    const active = document.activeElement
    // Off for the Students page, the one with `retryTarget`: it moves focus itself
    // (web-teacher-students R3-S14 and R3-S20), and a held row would fight that.
    heldRow.current =
      !optionsRef.current?.retryTarget && listArea.current?.contains(active)
        ? active
        : null
  }, [])

  // Only the newest load may change the state, and none after unmount. A retry keeps the
  // error until the answer; every other load clears it at the start.
  const load = useCallback(
    async (retry = false) => {
      const seq = ++loadSeq.current
      const view = viewRef.current
      loading.current = true
      if (retry) {
        setRetrying(true)
      } else {
        setLoadError(false)
      }
      if (announce.current) {
        // Cleared first, so a result with the same text is announced again.
        setStatus('')
      }
      try {
        const result = await loadPage({
          page: view.page - 1,
          size: PAGE_SIZE,
          q: view.q,
        })
        if (!mounted.current || seq !== loadSeq.current) {
          return
        }
        loading.current = false
        // A page the total says exists, with no rows, is a malformed answer.
        if (
          result.items.length === 0 &&
          result.total > (view.page - 1) * PAGE_SIZE
        ) {
          throw new Error('Response is not a page')
        }
        setNotFound(false)
        setRetrying(false)
        setReloading(false)
        const now = viewRef.current
        if (
          result.items.length === 0 &&
          view.page > 1 &&
          now.q === view.q &&
          now.page === view.page
        ) {
          // Past the end: "Loading…" until the replace to the last page (or page 1) has loaded.
          const last = Math.ceil(result.total / PAGE_SIZE)
          // A pressed "Try again" leaves with this view: hand its focus on now, before the
          // page takes a removed button's focus to the search field.
          const target = optionsRef.current?.retryTarget
          if (
            retryPressed.current &&
            target &&
            focusUnmoved(retryButton.current)
          ) {
            retryPressed.current = false
            target()?.focus()
          }
          holdRowFocus()
          setLoaded(undefined)
          ownChange.current = true
          pastEnd.current = true
          setParamsRef.current(
            (previous) => {
              const next = new URLSearchParams(previous)
              if (last > 1) {
                next.set('page', String(last))
              } else {
                next.delete('page')
              }
              return next
            },
            { replace: true },
          )
          return
        }
        setLoadError(false)
        holdRowFocus()
        setLoaded({ items: result.items, total: result.total, ...view })
        if (announce.current) {
          const pages = Math.ceil(result.total / PAGE_SIZE)
          const format = new Intl.NumberFormat(i18n.resolvedLanguage)
          setStatus(
            announce.current === 'page' && pages > 1
              ? t('adminTeachers.pager.page', {
                  page: format.format(view.page),
                  pages: format.format(pages),
                })
              : optionsRef.current?.found
                ? optionsRef.current.found(result.total, view.q, result.items)
                : result.total === 0 && view.q !== ''
                  ? t('vocabulary.search.noMatchStatus')
                  : t('vocabulary.search.found', { count: result.total }),
          )
          announce.current = false
        }
        if (retryPressed.current) {
          retryPressed.current = false
          // Checked before the render that removes the button.
          if (focusUnmoved(retryButton.current)) {
            const target = optionsRef.current?.retryTarget
            if (target) {
              target()?.focus()
            } else {
              focusHome()
            }
          }
        }
      } catch (error) {
        if (mounted.current && seq === loadSeq.current) {
          loading.current = false
          setNotFound(error instanceof ApiError && error.status === 404)
          announce.current = false
          focusRetry.current = retryPressed.current && !retry
          retryPressed.current = false
          setRetrying(false)
          // `reloading` stays: the next view must not take the emptied list for an empty one.
          setStatus('')
          // A failed refresh of the same view keeps its rows; a failed view change drops them.
          holdRowFocus()
          setLoaded((previous) =>
            previous && previous.q === view.q && previous.page === view.page
              ? previous
              : undefined,
          )
          setLoadError(true)
        }
      }
    },
    [t, i18n, loadPage, focusHome, holdRowFocus],
  )

  useLayoutEffect(() => {
    const held = heldRow.current
    if (!held) {
      return
    }
    heldRow.current = null
    if (!held.isConnected) {
      focusHome()
    }
  }, [loaded, loadError, focusHome])

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  // Back and Forward within the page are announced once after their response, like the change
  // they restore. A layout effect, so it runs before the load effect reads `announce`.
  useLayoutEffect(() => {
    const last = lastLocation.current
    if (last.key === location.key) {
      return
    }
    lastLocation.current = { key: location.key, q, page }
    if (!pastEnd.current && (last.q !== q || last.page !== page)) {
      onViewChange()
    }
    pastEnd.current = false
    if (navigationType === 'POP' && !ownChange.current) {
      if (last.q !== q) {
        announce.current = 'search'
      } else if (last.page !== page) {
        announce.current = 'page'
      }
    }
  }, [location.key, q, page, navigationType, onViewChange])

  useLayoutEffect(() => {
    if (loadError && focusRetry.current) {
      focusRetry.current = false
      if (document.activeElement === document.body) {
        retryButton.current?.focus()
      }
    }
  }, [loadError])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch for the URL's view
    void load()
  }, [load, q, page])

  // An invalid `page`, a blank or over-long `q` in the URL is rewritten (replace).
  useEffect(() => {
    const badQuery = rawQ !== null && (q === '' || rawQ !== q)
    const badPage = rawPage !== null && !PAGE_PATTERN.test(rawPage)
    if (badQuery || badPage) {
      setSearchParams(
        (previous) => {
          const next = new URLSearchParams(previous)
          if (badQuery) {
            if (q === '') {
              next.delete('q')
            } else {
              next.set('q', q)
            }
          }
          if (badPage) {
            next.delete('page')
          }
          return next
        },
        { replace: true },
      )
    }
  }, [rawQ, rawPage, q, setSearchParams])

  // A search that differs from the URL's `q` replaces the entry and drops `page`.
  function commitSearch(text: string) {
    const next = readQuery(text)
    if (next === viewRef.current.q) {
      return
    }
    announce.current = 'search'
    ownChange.current = true
    setParamsRef.current(
      (previous) => {
        const params = new URLSearchParams(previous)
        if (next === '') {
          params.delete('q')
        } else {
          params.set('q', next)
        }
        params.delete('page')
        return params
      },
      { replace: true },
    )
  }

  const search = useDebouncedCallback(commitSearch)
  const cancelSearch = search.cancel

  // The field follows the URL on every location change the page did not make (Back,
  // Forward, the rail link); a pending search is dropped with it.
  useEffect(() => {
    if (ownChange.current) {
      ownChange.current = false
      return
    }
    cancelSearch()
    setDraft(q)
  }, [location.key, q, cancelSearch])

  // A pager press pushes `?page=` (absent for page 1). The field and the typing timer follow
  // the new location like for Back, so a pending search is dropped.
  function goToPage(target: number, bottom: boolean) {
    announce.current = 'page'
    setSearchParams(
      (previous) => {
        const params = new URLSearchParams(previous)
        if (target <= 1) {
          params.delete('page')
        } else {
          params.set('page', String(target))
        }
        return params
      },
      { state: OWN_QUERY_CHANGE },
    )
    if (bottom) {
      listArea.current?.scrollIntoView({ behavior: 'auto', block: 'start' })
    }
  }

  const pageCount = loaded ? Math.ceil(loaded.total / PAGE_SIZE) : 0
  const showPager = pageCount > 1

  // Which pager button has focus: a button that is disabled or gone keeps counting, because
  // that is the case the rule below is for; a real move of focus elsewhere clears it.
  useEffect(() => {
    const buttons = [topPrevious, topNext, bottomPrevious, bottomNext]
    const onIn = (event: FocusEvent) => {
      pagerFocus.current =
        buttons.find((button) => button.current === event.target) ?? null
    }
    const onOut = (event: FocusEvent) => {
      const target = event.target as HTMLButtonElement
      if (target.isConnected && !target.disabled) {
        pagerFocus.current = null
      }
    }
    document.addEventListener('focusin', onIn)
    document.addEventListener('focusout', onOut)
    return () => {
      document.removeEventListener('focusin', onIn)
      document.removeEventListener('focusout', onOut)
    }
  }, [])

  // Focus never falls to the body from a pager: a pressed button that became disabled hands
  // focus to the other chevron of its pager; a pager that is gone hands it to "Try again" or
  // the search field. Without focus in the pager nothing moves.
  useLayoutEffect(() => {
    const at = pagerFocus.current
    if (!at) {
      return
    }
    if (!showPager) {
      pagerFocus.current = null
      if (retryButton.current) {
        retryButton.current.focus({ preventScroll: true })
      } else {
        focusHome({ preventScroll: true })
      }
      return
    }
    if (at.current?.disabled) {
      const other =
        at === topPrevious
          ? topNext
          : at === topNext
            ? topPrevious
            : at === bottomPrevious
              ? bottomNext
              : bottomPrevious
      other.current?.focus({ preventScroll: true })
    }
  }, [showPager, page, pageCount, loadError, focusHome])

  return {
    items: loaded?.items,
    total: loaded?.total,
    // The search text the shown rows answer.
    searched: loaded?.q ?? '',
    // The search text in the URL.
    query: q,
    // The rows shown belong to another view than the URL's.
    stale: loaded !== undefined && (loaded.q !== q || loaded.page !== page),
    page,
    pageCount,
    showPager,
    goToPage,
    status,
    loadError,
    notFound,
    retrying,
    reloading,
    // A load is on its way.
    isReading: () => loading.current,
    // After a write: the same view again, its rows staying meanwhile and after a failure.
    // Resolves when the read has been handled, failed or not.
    reload(): Promise<void> {
      // The write answered after the page was left.
      if (!mounted.current) {
        return Promise.resolve()
      }
      setReloading(true)
      return load()
    },
    // After an import with nothing rejected: page 1 of the same search. A change of page is
    // this page's own, as the past-the-end replace: not announced, and no view change that
    // would clear the message of the write. It starts from the current URL, not the one of
    // the submit: a Back during the request keeps its search. Either way one request is sent.
    reloadFirstPage() {
      if (!mounted.current) {
        return
      }
      setReloading(true)
      // A pager read still waiting is replaced by this one, which announces no page.
      if (announce.current === 'page') {
        announce.current = false
      }
      if (viewRef.current.page === 1) {
        void load()
        return
      }
      ownChange.current = true
      pastEnd.current = true
      setParamsRef.current(
        (previous) => {
          const params = new URLSearchParams(previous)
          params.delete('page')
          return params
        },
        { replace: true, state: OWN_QUERY_CHANGE },
      )
    },
    // After an edit: the row takes the new values where it is. A load still on its way may
    // have been answered before the write, so it is sent again.
    update(id: string, change: Partial<Item>) {
      setLoaded(
        (previous) =>
          previous && {
            ...previous,
            items: previous.items.map((item) =>
              item.id === id ? { ...item, ...change } : item,
            ),
          },
      )
      if (loading.current && mounted.current) {
        void load()
      }
    },
    // The row of a deleted or gone entry goes at once; the last count stays until a reload,
    // unless `lowerTotal`: then it loses one for a row that was here, never below 0.
    drop(id: string, lowerTotal = false) {
      setLoaded((previous) => {
        if (!previous) {
          return previous
        }
        const items = previous.items.filter((item) => item.id !== id)
        const gone = lowerTotal && items.length < previous.items.length
        return {
          ...previous,
          items,
          total: gone ? Math.max(0, previous.total - 1) : previous.total,
        }
      })
    },
    retry() {
      retryPressed.current = true
      void load(true)
    },
    draft,
    changeDraft(value: string) {
      setDraft(value)
      search.schedule(value)
    },
    submitSearch() {
      cancelSearch()
      commitSearch(draft)
    },
    clearSearch() {
      cancelSearch()
      setDraft('')
      searchField.current?.focus()
      commitSearch('')
    },
    searchField,
    listArea,
    retryButton,
    topPrevious,
    topNext,
    bottomPrevious,
    bottomNext,
  }
}
