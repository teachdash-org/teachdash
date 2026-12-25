import i18next from 'i18next'
import { createRoot } from 'react-dom/client'
import { I18nextProvider } from 'react-i18next'
import en from '../../src/i18n/en.json'
import ru from '../../src/i18n/ru.json'
import '../../src/styles/base.css'
import '../../src/styles/tokens.css'
import { Button } from '../../src/ui/Button'
import { ButtonRow } from '../../src/ui/ButtonRow'
import { DataTable, DataTableRow } from '../../src/ui/DataTable'
import { IssuedLink } from '../../src/ui/IssuedLink'
import { PageHeader } from '../../src/ui/PageHeader'
import { StatusBadge } from '../../src/ui/StatusBadge'
import { Title } from '../../src/ui/Title'
import styles from './dataTableFixture.module.css'

export type FixtureRow = {
  name: string
  email: string
  status: 'ACTIVE' | 'WAITING' | 'DEACTIVATED'
  timeZone: string
  // The pinned "Just added" row: a badge after the name.
  badge?: boolean
  // A follow row holding an `IssuedLink`.
  follow?: boolean
}

export type CourseFixtureRow = {
  title: string
  language: string
  // The muted line under the language.
  target?: string
}

export type StudentFixtureRow = {
  name: string
  email: string
  language: string
  timeZone: string
}

export type FixtureConfig = {
  rows: FixtureRow[]
  // Renders the Courses table (Title, Language, actions) in place of the teachers table.
  courses?: CourseFixtureRow[]
  // Renders the students table (Name, Language, Time zone; no actions) in place of the teachers table.
  students?: StudentFixtureRow[]
  // Renders the students table that opted in (`actionsBelow`): the actions column, and each row
  // an invited one with its badge and four actions.
  invitedStudents?: StudentFixtureRow[]
  count: string
  // The page action's label; empty for a header with no action.
  action: string
  // Render a plain `Title` (without the option that drops its margin) beside the header.
  plainTitle: boolean
}

const lang = document.documentElement.lang === 'ru' ? 'ru' : 'en'
const i18n = i18next.createInstance()
void i18n.init({
  lng: lang,
  resources: { en: { translation: en }, ru: { translation: ru } },
})

const copy =
  lang === 'ru'
    ? {
        title: 'Учителя',
        label: 'Учителя',
        name: 'Имя',
        status: 'Статус',
        timeZone: 'Часовой пояс',
        language: 'Язык',
        actions: 'Действия',
        reset: ru.adminTeachers.actions.resetLink,
        deactivate: ru.adminTeachers.actions.deactivate,
      }
    : {
        title: 'Teachers',
        label: 'Teachers',
        name: 'Name',
        status: 'Status',
        timeZone: 'Time zone',
        language: 'Language',
        actions: 'Actions',
        reset: en.adminTeachers.actions.resetLink,
        deactivate: en.adminTeachers.actions.deactivate,
      }

const badges = {
  ACTIVE: { tone: 'success', icon: 'right' },
  WAITING: { tone: 'neutral', icon: 'clock' },
  DEACTIVATED: { tone: 'neutral', icon: 'ban' },
} as const

const columns = [
  { header: copy.name, size: 'primary', narrow: 'primary' },
  { header: copy.status, size: 'secondary', narrow: 'end-top' },
  { header: copy.timeZone, size: 'secondary', narrow: 'end-bottom' },
  { header: copy.actions, size: 'fit', narrow: 'full', kind: 'actions' },
] as const

const courseColumns = [
  { header: 'Title', size: 'primary', narrow: 'primary' },
  { header: 'Language', size: 'secondary', narrow: 'end-top' },
  { header: copy.actions, size: 'fit', narrow: 'full', kind: 'actions' },
] as const

const studentColumns = [
  { header: copy.name, size: 'primary', narrow: 'primary' },
  { header: copy.language, size: 'secondary', narrow: 'end-top' },
  { header: copy.timeZone, size: 'secondary', narrow: 'end-bottom' },
] as const

const invitedColumns = [
  ...studentColumns,
  { header: copy.actions, size: 'fit', narrow: 'full', kind: 'actions' },
] as const

const studentsCopy = (lang === 'ru' ? ru : en).students
const invitedActions = [
  { icon: 'book', label: studentsCopy.dictionary.label },
  { icon: 'link', label: studentsCopy.resendInvite.label },
  { icon: 'pencil', label: studentsCopy.changeEmail.label },
  { icon: 'trash', label: studentsCopy.remove.action },
] as const

const rename =
  lang === 'ru' ? ru.courses.rename.action : en.courses.rename.action

function Fixture({
  rows,
  courses,
  students,
  invitedStudents,
  count,
  action,
  plainTitle,
}: FixtureConfig) {
  return (
    <I18nextProvider i18n={i18n}>
      <div className={styles.column} data-fixture-column>
        <main className={styles.main}>
          {plainTitle ? (
            <div data-plain-title>
              <Title>{copy.title}</Title>
            </div>
          ) : null}
          <PageHeader
            title={copy.title}
            count={count || undefined}
            action={action ? <Button icon="plus">{action}</Button> : undefined}
          />
          {invitedStudents ? (
            <DataTable
              label={copy.label}
              columns={invitedColumns}
              equalNarrowTracks
              actionsBelow
            >
              {invitedStudents.map((student) => (
                <DataTableRow
                  key={student.email}
                  name={student.name}
                  badge={
                    <StatusBadge tone="neutral" icon="clock" wrapLabelOnNarrow>
                      {studentsCopy.inviteNotUsed}
                    </StatusBadge>
                  }
                  detail={student.email}
                  cells={[
                    student.language,
                    student.timeZone,
                    <ButtonRow key="actions" flush>
                      {invitedActions.map(({ icon, label }) => (
                        <Button
                          key={label}
                          variant="quiet"
                          icon={icon}
                          rowAction
                        >
                          {label}
                        </Button>
                      ))}
                    </ButtonRow>,
                  ]}
                />
              ))}
            </DataTable>
          ) : students ? (
            <DataTable label={copy.label} columns={studentColumns}>
              {students.map((student) => (
                <DataTableRow
                  key={student.email}
                  name={student.name}
                  detail={student.email}
                  cells={[student.language, student.timeZone]}
                />
              ))}
            </DataTable>
          ) : courses ? (
            <DataTable label="Courses" columns={courseColumns}>
              {courses.map((course) => (
                <DataTableRow
                  key={course.title}
                  name={course.title}
                  cells={[
                    <>
                      {course.language}
                      {course.target ? <div>{course.target}</div> : null}
                    </>,
                    <Button
                      key="rename"
                      variant="quiet"
                      icon="pencil"
                      rowAction
                    >
                      {rename}
                    </Button>,
                  ]}
                />
              ))}
            </DataTable>
          ) : (
            <DataTable label={copy.label} columns={columns}>
              {rows.map((row) => (
                <DataTableRow
                  key={row.email}
                  name={row.name}
                  badge={
                    row.badge ? (
                      <StatusBadge tone="neutral" icon="check">
                        {i18n.t('adminTeachers.justAdded')}
                      </StatusBadge>
                    ) : undefined
                  }
                  detail={row.email}
                  cells={[
                    <StatusBadge key="status" {...badges[row.status]}>
                      {i18n.t(`adminTeachers.status.${row.status}`)}
                    </StatusBadge>,
                    row.timeZone,
                    <ButtonRow key="actions">
                      <Button variant="secondary">{copy.reset}</Button>
                      <Button variant="danger">{copy.deactivate}</Button>
                    </ButtonRow>,
                  ]}
                  follow={
                    row.follow ? (
                      <IssuedLink
                        name={row.name}
                        link="https://app.example.com/set-password#token=abc123"
                        onClose={() => undefined}
                      />
                    ) : undefined
                  }
                />
              ))}
            </DataTable>
          )}
        </main>
      </div>
    </I18nextProvider>
  )
}

const mount = document.getElementById('fixture')!
createRoot(mount).render(
  <Fixture {...(JSON.parse(mount.dataset.config!) as FixtureConfig)} />,
)
