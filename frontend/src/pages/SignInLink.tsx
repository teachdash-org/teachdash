import { useTranslation } from 'react-i18next'
import { useAuth } from '../auth/AuthProvider'
import { cabinetPath } from '../auth/guards'
import { Text } from '../ui/Text'
import { TextLink } from '../ui/TextLink'

// The way out of a public page's message: sign in, or the signed-in person's cabinet.
export function SignInLink() {
  const { t } = useTranslation()
  const { state } = useAuth()
  return (
    <Text>
      {state.status === 'user' ? (
        <TextLink to={cabinetPath[state.user.role]}>
          {t('join.cabinet')}
        </TextLink>
      ) : (
        <TextLink to="/login">{t('join.signIn')}</TextLink>
      )}
    </Text>
  )
}
