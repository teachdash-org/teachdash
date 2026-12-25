import { useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useOutletContext } from 'react-router'
import { FrameBanner } from '../ui/AppFrame'
import { BackLink } from '../ui/BackLink'
import { Page, PageIntro } from '../ui/Page'
import { TitleBar } from '../ui/TitleBar'

const DICTIONARY = '/student/vocabulary'

export function PracticePage() {
  const { t } = useTranslation()
  const wide = useOutletContext<boolean>()
  const navigate = useNavigate()
  const intro = useRef<HTMLDivElement>(null)

  return (
    <Page>
      {wide ? (
        <BackLink to={DICTIONARY}>{t('vocabulary.practice.back')}</BackLink>
      ) : null}
      <TitleBar
        title={t('vocabulary.practice.title')}
        reading
        back={
          wide
            ? undefined
            : {
                label: t('rail.dictionary'),
                onClick: () => void navigate(DICTIONARY),
                avoidBelow: intro,
              }
        }
      />
      <PageIntro ref={intro}>
        <FrameBanner />
      </PageIntro>
    </Page>
  )
}
