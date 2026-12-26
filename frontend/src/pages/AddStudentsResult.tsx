import type { TFunction } from 'i18next'
import { useTranslation } from 'react-i18next'
import type { BulkResult } from '../api/teacherStudents'
import type { BulkStudent } from '../bulkStudents'
import { Button } from '../ui/Button'
import { DialogActions } from '../ui/Dialog'
import { LineTable } from '../ui/LineTable'
import { Text } from '../ui/Text'

export type FailedLine = {
  student: BulkStudent
  result: Extract<BulkResult, { status: 'failed' }>
}

// The codes whose own error text says why a line was not added.
const ERROR_CODES = [
  'EMAIL_TAKEN',
  'ALREADY_ENROLLED',
  'STUDENT_EXISTS',
  'EMAIL_NOT_DELIVERABLE',
]

function reason({ code, fields }: FailedLine['result'], t: TFunction) {
  if (code !== undefined && ERROR_CODES.includes(code)) {
    return t(`errors.${code}`)
  }
  if (code === 'RATE_LIMITED') {
    return t('students.bulk.reason.rateLimited')
  }
  const named =
    code === 'VALIDATION_FAILED'
      ? ['name', 'email']
          .filter((field) => fields.includes(field))
          .map((field) => t(`students.bulk.reason.${field}`))
      : []
  return named.length > 0 ? named.join(' ') : t('students.bulk.reason.other')
}

// The answer of a bulk add, in place of the form. Both counts are the dialog's title; `mode`
// is how the added get their link, absent when nobody was added or the answer does not say.
export function AddStudentsResult({
  mode,
  modeId,
  failed,
  onClose,
  onRetry,
}: {
  mode?: 'mail' | 'response'
  modeId: string
  failed: FailedLine[]
  onClose: () => void
  onRetry: () => void
}) {
  const { t } = useTranslation()
  return (
    <>
      {mode ? (
        <div id={modeId}>
          <Text tone="body">
            {t(
              mode === 'mail'
                ? 'students.bulk.result.mailed'
                : 'students.bulk.result.response',
            )}
          </Text>
        </div>
      ) : null}
      {failed.length > 0 ? (
        <LineTable
          caption={t('students.bulk.result.table')}
          lineHeader={t('students.bulk.result.line')}
          studentHeader={t('students.bulk.result.student')}
          rows={failed.map(({ student, result }) => ({
            line: student.number,
            name: student.name,
            email: student.email,
            reason: reason(result, t),
          }))}
        />
      ) : null}
      <DialogActions>
        <Button
          variant={failed.length > 0 ? 'secondary' : 'primary'}
          onClick={onClose}
        >
          {t('students.bulk.result.close')}
        </Button>
        {failed.length > 0 ? (
          <Button onClick={onRetry}>{t('students.bulk.result.retry')}</Button>
        ) : null}
      </DialogActions>
    </>
  )
}
