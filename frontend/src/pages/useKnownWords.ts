import { useEffect, useState } from 'react'
import type { VocabularyEntry } from '../api/vocabulary'
import type { PageKind } from './useVocabularyCourses'

// What "Practise" is: the link, the disabled button without or with its hint, or nothing.
export type Practise = 'link' | 'off' | 'hint' | 'none'

type State = {
  // Whether the student is known to have a word; `failed`: the read did not say.
  words: 'unknown' | 'yes' | 'no' | 'failed'
  // Only the answer of the newest read counts.
  seq: number
  pending: boolean
  // The last list answer acted on, and the one a read was sent for.
  answer?: VocabularyEntry[]
  asked?: VocabularyEntry[]
  // What "Practise" was when no read was out: it stays so while one is.
  shown: Practise
}

// The header's "Practise" of the student's dictionary (web-vocabulary R12-S17 to S19). Practice
// takes words only so far, so a student found to have none is offered none, unless the
// dictionary is empty. Holds until `ui-dictionary-term-practice`.
export function useKnownWords({
  readWords,
  items,
  isAnswer,
  total,
  query,
  searched,
  canAdd,
  pageKind,
  termsSeen,
}: {
  // The number of saved words; without it the hook does nothing. Must keep its identity.
  readWords: (() => Promise<number>) | undefined
  items: VocabularyEntry[] | undefined
  // Whether the shown rows are an answer as received, not a local change of one.
  isAnswer: (items: VocabularyEntry[]) => boolean
  total: number | undefined
  query: string
  searched: string
  canAdd: boolean
  pageKind: PageKind
  // A course without a target language is offered, or a term was shown.
  termsSeen: boolean
}) {
  const [state, setState] = useState<State>({
    words: 'unknown',
    seq: 0,
    pending: false,
    shown: 'off',
  })

  // The search of the shown total; with nothing shown, the one in the URL. With a search the
  // unsearched total is not known, so "Practise" is enabled.
  const searchActive = (total === undefined ? query : searched) !== ''
  // An empty dictionary is decided first: there is nothing to practise, whatever a read said.
  const current: Practise =
    !searchActive && total === 0
      ? pageKind === 'TERM'
        ? 'none'
        : canAdd
          ? 'hint'
          : 'off'
      : state.words === 'no'
        ? 'none'
        : state.words === 'failed' || searchActive || !!total
          ? 'link'
          : 'off'

  // Adjusted while rendering, so that no frame shows what the read is about to take away.
  const answer = readWords && items && isAnswer(items) ? items : undefined
  const fresh = answer !== undefined && answer !== state.answer
  const hasWord = !!answer?.some((entry) => entry.kind === 'WORD')
  const ask =
    answer !== undefined &&
    answer !== state.asked &&
    !hasWord &&
    state.words !== 'yes' &&
    (answer.length > 0 || (searched !== '' && termsSeen))
  if (ask) {
    setState({
      ...state,
      words: state.words === 'failed' ? 'unknown' : state.words,
      seq: state.seq + 1,
      pending: true,
      answer,
      asked: answer,
    })
  } else if (fresh) {
    setState({
      ...state,
      ...(hasWord
        ? { words: 'yes', seq: state.seq + 1, pending: false }
        : { words: state.words === 'failed' ? 'unknown' : state.words }),
      answer,
    })
  } else if (!state.pending && state.shown !== current) {
    setState({ ...state, shown: current })
  }

  const { pending, seq } = state
  useEffect(() => {
    if (!pending || !readWords) {
      return
    }
    const settle = (words: State['words']) =>
      setState((previous) =>
        previous.seq === seq
          ? { ...previous, words, pending: false }
          : previous,
      )
    void readWords().then(
      (count) => settle(count > 0 ? 'yes' : 'no'),
      () => settle('failed'),
    )
  }, [pending, seq, readWords])

  return {
    practise: pending ? state.shown : current,
    // A word was deleted or is gone: whether another is left is not known.
    forget() {
      setState((previous) => ({
        ...previous,
        words: 'unknown',
        seq: previous.seq + 1,
        pending: false,
      }))
    },
  }
}
