import { useTranslation } from 'react-i18next'
import { type PracticeTask } from '../api/vocabulary'
import { Text } from '../ui/Text'

// One numbered task of a session.
export function PracticeQuestion({
  task,
  number,
  total,
  lang,
}: {
  task: PracticeTask
  number: number
  total: number
  // The language of the prompt.
  lang: string
}) {
  const { t } = useTranslation()
  return (
    <>
      <Text>{t('vocabulary.practice.progress', { n: number, total })}</Text>
      <div lang={lang}>
        <Text wrap strong>
          {task.prompt}
        </Text>
      </div>
    </>
  )
}
