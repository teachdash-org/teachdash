import { useId, type Ref } from 'react'
import { useTranslation } from 'react-i18next'
import {
  type LanguagePair,
  type PracticeMode,
  type PracticePair,
} from '../api/vocabulary'
import { messageForCode } from '../api/client'
import { Button } from '../ui/Button'
import { ButtonRow } from '../ui/ButtonRow'
import { Choice } from '../ui/Choice'
import { ChoiceGroup, ChoiceHint } from '../ui/ChoiceGroup'
import { Form } from '../ui/Form'
import { languagePair } from '../ui/languagePair'
import { Select } from '../ui/Select'
import { StatusMessage } from '../ui/StatusMessage'
import { Text } from '../ui/Text'
import { TextLink } from '../ui/TextLink'

export const pairKey = (pair: LanguagePair) =>
  `${pair.sourceLanguage}-${pair.translationLanguage}`

// A failed "Start": the code, not the translated text, so a language switch re-renders it.
export type StartFailure = { code: string | undefined }

// The failure of a batch request, under the button that sent it.
export function BatchFailure({
  failure,
  pending,
  onRetry,
  retryRef,
}: {
  failure: StartFailure | undefined
  pending: 'start' | 'retry' | undefined
  onRetry: () => void
  retryRef: Ref<HTMLButtonElement>
}) {
  const { t } = useTranslation()
  if (!failure) return null
  return (
    <>
      <StatusMessage tone="danger">
        {messageForCode(failure.code)}
      </StatusMessage>
      <ButtonRow>
        <Button
          ref={retryRef}
          variant="secondary"
          busy={pending === 'retry'}
          busyLabel={t('ui.loading')}
          disabled={pending === 'start'}
          onClick={onRetry}
        >
          {t('ui.tryAgain')}
        </Button>
      </ButtonRow>
    </>
  )
}

// The start view of the loaded practice: the pair, the mode and "Start". The choices are the
// page's, so they stay for the length of a session.
export function PracticeStart({
  pairs,
  pair,
  mode,
  chooseBlocked,
  pending,
  failure,
  onPair,
  onMode,
  onStart,
  onRetry,
  typeRef,
  startRef,
  retryRef,
}: {
  pairs: PracticePair[]
  // The chosen one of `pairs`; absent only when there is none.
  pair: PracticePair | undefined
  mode: PracticeMode
  // The pair has too few different translations for a choice.
  chooseBlocked: boolean
  // The button whose batch request is running.
  pending: 'start' | 'retry' | undefined
  failure: StartFailure | undefined
  onPair: (key: string) => void
  onMode: (mode: PracticeMode) => void
  onStart: () => void
  onRetry: () => void
  typeRef: Ref<HTMLInputElement>
  startRef: Ref<HTMLButtonElement>
  retryRef: Ref<HTMLButtonElement>
}) {
  const { t } = useTranslation()
  const hintId = useId()
  const modeName = useId()

  if (!pair) {
    return (
      <>
        <Text>{t('vocabulary.practice.empty')}</Text>
        <TextLink to="/student/vocabulary">
          {t('vocabulary.practice.openDictionary')}
        </TextLink>
      </>
    )
  }

  const busy = pending !== undefined
  const select =
    pairs.length > 1 ? (
      <Select
        label={t('vocabulary.practice.languages')}
        value={pairKey(pair)}
        onChange={onPair}
        disabled={busy}
        wrapValue
        options={pairs.map(pairKey)}
        labels={Object.fromEntries(
          pairs.map((each) => [
            pairKey(each),
            t('vocabulary.practice.pair', {
              pair: languagePair(
                t,
                each.sourceLanguage,
                each.translationLanguage,
              ),
              count: each.total,
              learned: each.learned,
            }),
          ]),
        )}
      />
    ) : null

  if (pair.learned >= pair.total) {
    return (
      <>
        {select}
        <Text>{t('vocabulary.practice.allLearned')}</Text>
      </>
    )
  }

  return (
    <>
      <Form
        onSubmit={(event) => {
          event.preventDefault()
          onStart()
        }}
      >
        {select}
        <ChoiceGroup legend={t('vocabulary.practice.mode')}>
          <Choice
            type="radio"
            name={modeName}
            checked={mode === 'CHOOSE'}
            onChange={() => onMode('CHOOSE')}
            disabled={busy || chooseBlocked}
            describedBy={chooseBlocked ? hintId : undefined}
          >
            {t('vocabulary.practice.choose')}
          </Choice>
          {chooseBlocked ? (
            <ChoiceHint id={hintId}>
              {t('vocabulary.practice.chooseHint')}
            </ChoiceHint>
          ) : null}
          <Choice
            type="radio"
            name={modeName}
            checked={mode === 'TYPE'}
            onChange={() => onMode('TYPE')}
            disabled={busy}
            inputRef={typeRef}
          >
            {t('vocabulary.practice.type')}
          </Choice>
        </ChoiceGroup>
        <Button
          ref={startRef}
          type="submit"
          busy={pending === 'start'}
          busyLabel={t('ui.loading')}
          disabled={pending === 'retry'}
        >
          {t('vocabulary.practice.start')}
        </Button>
      </Form>
      <BatchFailure
        failure={failure}
        pending={pending}
        onRetry={onRetry}
        retryRef={retryRef}
      />
    </>
  )
}
