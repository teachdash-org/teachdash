import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import styles from './LiveParticipants.module.css'
import { StateList } from './StateList'
import { StatusBadge } from './StatusBadge'
import { Text } from './Text'

// The participants of a live lesson. The section is the named tab stop and, beside the text,
// what scrolls, so the arrow keys scroll it.
export function LiveParticipants({
  participants,
}: {
  participants: {
    studentId: string
    name: string
    // null until the stream has said.
    connected: boolean | null
  }[]
}) {
  const { t } = useTranslation()
  const heading = useId()
  const title = t('courseStudents.title')

  return (
    <section className={styles.panel} tabIndex={0} aria-labelledby={heading}>
      <h2 id={heading} className={styles.heading}>
        {title}
      </h2>
      {participants.length === 0 ? (
        <Text noMargin>{t('live.noStudents')}</Text>
      ) : (
        <StateList
          label={title}
          ownScroll={false}
          items={participants.map(({ studentId, name, connected }) => ({
            key: studentId,
            name,
            state: (
              <span className={styles.mark}>
                {/* The room of the widest badge, with no text in the page. */}
                <span className={styles.room} aria-hidden="true">
                  <StatusBadge tone="neutral" icon="clock">
                    <span data-room={t('live.notConnected')} />
                  </StatusBadge>
                </span>
                {connected === null ? null : (
                  <StatusBadge
                    tone={connected ? 'success' : 'neutral'}
                    icon={connected ? 'right' : 'clock'}
                  >
                    {t(connected ? 'live.connected' : 'live.notConnected')}
                  </StatusBadge>
                )}
              </span>
            ),
          }))}
        />
      )}
    </section>
  )
}
