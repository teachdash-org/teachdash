import { useTranslation } from 'react-i18next'
import { ResultRow, ResultRows } from '../../ui/ResultRows'
import { Translatable } from '../../ui/Translatable'
import { PlainText } from '../PlainText'
import type { AnswerResultProps } from '../registry'
import {
  isAcceptedList,
  isMarkList,
  listOf,
  SLOT,
  withSlot,
} from '../resultUnits'
import { isUnlabelled, type Answer } from './answer'
import styles from './AnswerResult.module.css'
import { PictureFrame } from './PictureFrame'
import type { LabelPicturesContent } from './project'

// The per-picture result under the item's result line (web-item-label-pictures R7): for each
// picture its mark, "Picture n", a thumbnail, the label sent ("No label" if none) and, for a
// wrong one, every accepted answer. It draws nothing unless `answer`, `marks` and `acceptedAnswers`
// all line up with the pictures. It reads its props only, so the lesson page and the teacher's
// results page mount it alike.
export function LabelPicturesAnswerResult({
  content,
  answer,
  marks,
  acceptedAnswers,
  lang,
}: AnswerResultProps<LabelPicturesContent, Answer>) {
  const { t, i18n } = useTranslation()
  const pictures = Array.isArray(content?.pictures) ? content.pictures : []
  if (
    !isMarkList(marks, pictures.length) ||
    !isAcceptedList(acceptedAnswers, pictures.length) ||
    !Array.isArray(answer) ||
    answer.length !== pictures.length
  ) {
    return null
  }
  const ui = i18n.resolvedLanguage ?? i18n.language
  const format = new Intl.NumberFormat(i18n.language)
  // An empty `lang` means "no content language": no `lang` attribute.
  const own = lang === '' ? undefined : lang
  // In "type" mode the sent label is typed and the right one is not a student's to see, so
  // neither is offered for translation.
  const stored = (text: string) => {
    const shown = <PlainText text={text} lang={own} />
    return content.mode === 'type' ? (
      shown
    ) : (
      <Translatable>{shown}</Translatable>
    )
  }
  return (
    <ResultRows
      label={t('items.labelPictures.result.perPicture')}
      layout="stacked"
    >
      {marks.map((mark, at) => {
        const picture = pictures[at]
        const name = t('items.labelPictures.view.pictureName', {
          number: format.format(at + 1),
        })
        const sent: unknown = answer[at]
        const text =
          typeof sent === 'string' && !isUnlabelled(sent) ? sent : null
        const accepted = acceptedAnswers[at]
        return (
          <ResultRow
            key={at}
            mark={mark}
            label={name}
            media={
              <PictureFrame
                url={picture.url}
                alt={picture.alt ?? name}
                altLang={picture.alt === undefined ? ui : own}
                failedText={t('items.labelPictures.view.loadFailed')}
                textLang={ui}
                lazy
              />
            }
            sent={
              text === null ? (
                <span className={styles.none}>
                  {t('items.labelPictures.result.noLabel')}
                </span>
              ) : (
                withSlot(
                  t('items.labelPictures.result.yourLabel', { label: SLOT }),
                  stored(text),
                )
              )
            }
            rightAnswer={
              mark === 'correct' || accepted.length === 0 ? undefined : (
                <p>
                  {withSlot(
                    t('items.labelPictures.result.rightAnswer', {
                      answer: SLOT,
                    }),
                    stored(listOf(accepted, own ?? ui, ui)),
                  )}
                </p>
              )
            }
          />
        )
      })}
    </ResultRows>
  )
}
