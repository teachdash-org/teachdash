import { useTranslation } from 'react-i18next'
import { Outlet } from 'react-router'
import styles from './PublicFrame.module.css'
import { UiLanguageSelect } from './UiLanguageSelect'

// The band above the public pages (login, forgot-password, set-password, join and
// verify-email): the wordmark and the interface language select.
// A layout route, so it stays while the page shows its loading text or startup error.
export function PublicFrame() {
  const { t } = useTranslation()
  return (
    <>
      <header className={styles.band}>
        <p className={styles.wordmark} translate="no">
          {t('app.name')}
        </p>
        <UiLanguageSelect />
      </header>
      <Outlet />
    </>
  )
}
