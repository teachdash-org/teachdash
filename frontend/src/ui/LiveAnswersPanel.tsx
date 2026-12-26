import { useId, type ReactNode, type Ref } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from './Button'
import { ButtonRow } from './ButtonRow'
import styles from './LiveAnswersPanel.module.css'

// One participant's answers in the side panel of a live lesson. The section is the direct
// child of the panel, so beside the text it is what scrolls.
export function LiveAnswersPanel({
  name,
  boxRef,
  backRef,
  headingRef,
  onBack,
  head,
  children,
}: {
  name: string
  boxRef: Ref<HTMLElement>
  backRef: Ref<HTMLButtonElement>
  // A focus target, not a tab stop.
  headingRef: Ref<HTMLHeadingElement>
  onBack: () => void
  // Lines and banners under the name, a group's distance apart.
  head: ReactNode
  // The answers, which keep their own distances.
  children: ReactNode
}) {
  const { t } = useTranslation()
  const heading = useId()
  return (
    <section ref={boxRef} className={styles.panel} aria-labelledby={heading}>
      <div className={styles.head}>
        <ButtonRow flush startEdge>
          <Button
            ref={backRef}
            variant="quiet"
            icon="chevLeft"
            onClick={onBack}
          >
            {t('live.answers.back')}
          </Button>
        </ButtonRow>
        <h2
          ref={headingRef}
          id={heading}
          tabIndex={-1}
          className={styles.heading}
        >
          {name}
        </h2>
        {head}
      </div>
      {children}
    </section>
  )
}
