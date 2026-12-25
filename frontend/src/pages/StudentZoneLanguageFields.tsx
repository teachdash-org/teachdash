import type { RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import { LanguageSelect } from '../ui/LanguageSelect'
import { TimeZoneSelect } from '../ui/TimeZoneSelect'

// The time zone and native language of a new student, shared by "Add a student" and "Add
// several students".
export function StudentZoneLanguageFields({
  zones,
  timeZone,
  onTimeZone,
  timeZoneError,
  timeZoneRef,
  nativeLanguage,
  onNativeLanguage,
  nativeLanguageError,
  nativeLanguageRef,
  disabled,
}: {
  zones: string[]
  timeZone: string
  onTimeZone: (value: string) => void
  timeZoneError?: string
  timeZoneRef: RefObject<HTMLSelectElement | null>
  nativeLanguage: string
  onNativeLanguage: (value: string) => void
  nativeLanguageError?: string
  nativeLanguageRef: RefObject<HTMLSelectElement | null>
  disabled?: boolean
}) {
  const { t } = useTranslation()
  return (
    <>
      <TimeZoneSelect
        label={t('students.create.timeZone')}
        required
        value={timeZone}
        onChange={onTimeZone}
        error={timeZoneError}
        inputRef={timeZoneRef}
        zones={zones}
        disabled={disabled}
      />
      <LanguageSelect
        label={t('students.create.nativeLanguage')}
        ariaRequired
        hint={t('students.create.languageHint')}
        value={nativeLanguage}
        onChange={onNativeLanguage}
        error={nativeLanguageError}
        inputRef={nativeLanguageRef}
        disabled={disabled}
      />
    </>
  )
}
