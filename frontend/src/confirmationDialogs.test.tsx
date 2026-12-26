import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import i18next from 'i18next'
import { createRef } from 'react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import './i18n'
import { ApiError } from './api/client'
import { App } from './App'
import en from './i18n/en.json'
import { RemoveRowDialog } from './items/rowList/RemoveRowDialog'
import {
  CloseAllLessonsDialog,
  ConfirmCloseDialog,
} from './pages/CloseAllLessonsDialog'
import { DeleteCourseDialog } from './pages/CourseDialogs'
import { DeleteItemDialog } from './pages/ItemDialogs'
import { DiscardChangesDialog } from './ui/DiscardChangesDialog'
import { DeleteLessonDialog } from './pages/LessonDialogs'
import { DeletePartDialog } from './pages/PartDialogs'
import { RemoveStudentDialog } from './pages/RemoveStudentDialog'
import { UnassignStudentDialog } from './pages/UnassignStudentDialog'
import { setWide } from './test-viewport'
import { Dialog } from './ui/Dialog'
import dialogStyles from './ui/Dialog.module.css'
import { RestartDialog } from './ui/RestartDialog'

const fetchMock = vi.fn()

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
  window.scrollTo = vi.fn()
})

afterEach(() => {
  cleanup()
  fetchMock.mockReset()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
const failure = () =>
  new Response(JSON.stringify({ status: 500, code: 'INTERNAL_ERROR' }), {
    status: 500,
    headers: { 'Content-Type': 'application/problem+json' },
  })
const rejected = () =>
  new ApiError({
    message: en.errors.INTERNAL_ERROR,
    status: 500,
    code: 'INTERNAL_ERROR',
    isProblem: true,
  })
const never = () => new Promise<never>(() => undefined)
const noop = () => undefined

// The first write answers 500, the next one never answers; the counts answer 3.
function failOnce() {
  let writes = 0
  fetchMock.mockImplementation((_url: string, init?: RequestInit) => {
    if ((init?.method ?? 'GET') === 'GET') {
      return Promise.resolve(json({ affectedStudents: 3 }))
    }
    writes += 1
    return writes === 1 ? Promise.resolve(failure()) : never()
  })
}

function failsOnce() {
  let calls = 0
  return () => {
    calls += 1
    return calls === 1 ? Promise.reject(rejected()) : never()
  }
}

function opener() {
  const button = document.createElement('button')
  document.body.append(button)
  return button
}

const student = {
  id: 's1',
  name: 'Anna Smith',
  email: 'anna@example.com',
  timeZone: 'UTC',
  active: true,
  nativeLanguage: 'en',
}
const course = {
  id: 'c1',
  title: 'English B1',
  instructionLanguage: 'en',
  targetLanguage: null,
}
const stamps = {
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
}
const lesson = { id: 'l1', title: 'Past simple', position: 1, ...stamps }
const part = { id: 'p1', title: 'Quiz', position: 1, ...stamps }
const fill = (text: string, values: Record<string, unknown>) =>
  i18next.t(text, values)

type Case = {
  name: string
  // Opens the dialog.
  open: () => unknown
  title: string
  body: string
  safe: string
  danger: string
}

function restart(kind: 'item' | 'lesson'): Case {
  const copy = en.studentLesson.restart[kind]
  return {
    name: `start the ${kind} again`,
    open: () =>
      render(
        <RestartDialog
          kind={kind}
          opener={opener()}
          request={failsOnce()}
          onCancel={noop}
          onDone={noop}
          onMissing={() => Promise.resolve(false)}
        />,
      ),
    title: copy.title,
    // Two paragraphs; textContent joins them with nothing between.
    body: copy.body + copy.earlier,
    safe: en.studentLesson.restart.cancel,
    danger: copy.action,
  }
}

const unassign: Case = {
  name: 'unassign a student',
  open: () =>
    render(
      <UnassignStudentDialog
        courseId="c1"
        student={{ ...student, assignedAt: '2026-01-01T00:00:00Z' }}
        opener={opener()}
        onCancel={noop}
        onUnassigned={noop}
        onGone={noop}
      />,
    ),
  title: en.courseStudents.unassign.title.replace('{{name}}', 'Anna Smith'),
  body: en.courseStudents.unassign.body,
  safe: en.courseStudents.unassign.keep,
  danger: en.courseStudents.unassign.confirm,
}

const remove: Case = {
  name: 'remove a student',
  open: () =>
    render(
      <RemoveStudentDialog
        student={student}
        opener={opener()}
        fallbackFocus={createRef()}
        onCancel={noop}
        onRemoved={noop}
        onGone={noop}
      />,
    ),
  title: en.students.remove.title.replace('{{name}}', 'Anna Smith'),
  body: en.students.remove.body,
  safe: en.students.remove.keep,
  danger: en.students.remove.confirm,
}

const turnOff: Case = {
  name: 'turn off the join link',
  open: async () => {
    const answer = fetchMock.getMockImplementation()!
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if (url.endsWith('/api/me')) {
        return Promise.resolve(
          json({
            id: '1',
            name: 'Tina',
            email: 'tina@example.com',
            role: 'TEACHER',
            timeZone: 'UTC',
          }),
        )
      }
      if ((init?.method ?? 'GET') !== 'GET') return answer(url, init)
      if (url.includes('join-link')) {
        return Promise.resolve(
          json({
            link: 'https://teachdash.test/join#token=abc',
            expiresAt: '2026-12-17T14:05:00Z',
          }),
        )
      }
      return Promise.resolve(json({ items: [student], total: 1 }))
    })
    render(
      <MemoryRouter initialEntries={['/teacher/students']}>
        <App />
      </MemoryRouter>,
    )
    fireEvent.click(
      await screen.findByRole('button', { name: en.students.joinLink.open }),
    )
    fireEvent.click(
      await screen.findByRole('button', {
        name: en.students.joinLink.turnOff,
      }),
    )
  },
  title: en.students.joinLink.confirm.title,
  body: en.students.joinLink.confirm.body,
  safe: en.students.joinLink.confirm.keep,
  danger: en.students.joinLink.confirm.submit,
}

const deactivate: Case = {
  name: 'deactivate a teacher',
  open: async () => {
    fetchMock.mockImplementation((url: string) => {
      if (url.endsWith('/api/me')) {
        return Promise.resolve(
          json({
            id: '1',
            name: 'Ada',
            email: 'ada@example.com',
            role: 'ADMIN',
            timeZone: 'UTC',
          }),
        )
      }
      if (url.endsWith('/api/languages')) return Promise.resolve(json([]))
      return Promise.resolve(
        json({
          items: [
            {
              ...student,
              role: 'TEACHER',
              hasPassword: true,
            },
          ],
          total: 1,
        }),
      )
    })
    render(
      <MemoryRouter initialEntries={['/admin']}>
        <App />
      </MemoryRouter>,
    )
    fireEvent.click(
      await screen.findByRole('button', {
        name: new RegExp(`^${en.adminTeachers.deactivate.confirm}`),
      }),
    )
  },
  title: en.adminTeachers.deactivate.title.replace('{{name}}', 'Anna Smith'),
  body: en.adminTeachers.deactivate.body.replaceAll('{{name}}', 'Anna Smith'),
  safe: en.adminTeachers.deactivate.cancel,
  danger: en.adminTeachers.deactivate.confirm,
}

// The row editors (entry, column, question, statement) share this dialog with their copy.
function row(
  name: string,
  dialog: { title: string; body: string; cancel: string; confirm: string },
  values: Record<string, unknown>,
): Case {
  const copy = {
    title: fill(dialog.title, values),
    body: fill(dialog.body, values),
    cancel: fill(dialog.cancel, values),
    confirm: fill(dialog.confirm, values),
  }
  return {
    name: `remove ${name}`,
    open: () =>
      render(
        <RemoveRowDialog
          {...copy}
          opener={opener()}
          fallbackFocus={createRef()}
          onCancel={noop}
          onConfirm={noop}
        />,
      ),
    title: copy.title,
    body: copy.body,
    safe: copy.cancel,
    danger: copy.confirm,
  }
}

const rowKeys = (type: string) => ({
  title: `items.${type}.removeDialog.title`,
  body: `items.${type}.removeDialog.body`,
  cancel: `items.${type}.removeDialog.cancel`,
  confirm: `items.${type}.removeDialog.confirm`,
})

const picture: Case = {
  name: 'remove a picture',
  open: async () => {
    setWide(true)
    const parts = 'teacher/courses/c1/lessons/l1/parts'
    const answers: Record<string, unknown> = {
      me: {
        id: '1',
        name: 'Anna',
        email: 'anna@example.com',
        role: 'TEACHER',
        timeZone: 'UTC',
      },
      'teacher/courses/c1': course,
      'teacher/courses/c1/lessons': [lesson],
      [parts]: [part],
      [`${parts}/p1/items`]: [
        {
          id: 'i1',
          type: 'label-pictures',
          title: null,
          payload: {
            mode: 'type',
            pictures: ['A', 'B', 'C'].map((label) => ({
              mediaId: `m-${label}`,
              label,
              alt: label,
            })),
          },
          position: 1,
          version: 1,
          createdAt: '2026-01-01T00:00:00Z',
          updatedAt: '2026-01-01T00:00:00Z',
        },
      ],
      'teacher/media/limits': {
        image: { maxBytes: 1, types: ['image/png'] },
        audio: { maxBytes: 1, types: ['audio/mpeg'] },
        usedBytes: 0,
        quotaBytes: 1,
      },
    }
    fetchMock.mockImplementation((url: string) =>
      Promise.resolve(json(answers[url.replace('/api/', '')] ?? [])),
    )
    render(
      <MemoryRouter initialEntries={['/teacher/courses/c1/lessons/l1?item=i1']}>
        <App />
      </MemoryRouter>,
    )
    fireEvent.click(
      await screen.findByRole('button', {
        name: fill('items.labelPictures.removeFor', { number: 2 }),
      }),
    )
  },
  title: fill('items.labelPictures.removeDialog.title', { number: 2 }),
  body: fill('items.labelPictures.removeDialog.body', { number: 2 }),
  safe: en.items.labelPictures.removeDialog.cancel,
  danger: en.items.labelPictures.removeDialog.confirm,
}

const discard: Case = {
  name: 'discard changes',
  open: () =>
    render(
      <DiscardChangesDialog
        opener={opener()}
        onCancel={noop}
        onConfirm={noop}
      />,
    ),
  title: en.items.discard.title,
  body: en.items.discard.body,
  safe: en.items.discard.cancel,
  danger: en.items.discard.confirm,
}

const deleteCourse: Case = {
  name: 'delete a course',
  open: () =>
    render(
      <DeleteCourseDialog
        course={course}
        opener={opener()}
        onCancel={noop}
        onDeleted={noop}
        onGone={noop}
      />,
    ),
  title: en.courses.delete.title.replace('{{title}}', 'English B1'),
  body: en.courses.delete.body,
  safe: en.courses.delete.cancel,
  danger: en.courses.delete.confirm,
}

const deleteLesson: Case = {
  name: 'delete a lesson',
  open: () =>
    render(
      <DeleteLessonDialog
        courseId="c1"
        lesson={lesson}
        opener={opener()}
        onCancel={noop}
        onDeleted={noop}
        onGone={noop}
      />,
    ),
  title: en.lessons.delete.title.replace('{{title}}', 'Past simple'),
  body: en.lessons.delete.body,
  safe: en.lessons.delete.cancel,
  danger: en.lessons.delete.confirm,
}

const deletePart: Case = {
  name: 'delete a part',
  open: () =>
    render(
      <DeletePartDialog
        courseId="c1"
        lessonId="l1"
        part={part}
        opener={opener()}
        onCancel={noop}
        onDeleted={noop}
        onGone={noop}
      />,
    ),
  title: en.parts.delete.title.replace('{{title}}', 'Quiz'),
  body: en.parts.delete.body,
  safe: en.parts.delete.cancel,
  danger: en.parts.delete.confirm,
}

const deleteItem: Case = {
  name: 'delete an item',
  open: () =>
    render(
      <DeleteItemDialog
        heading="Theory"
        position={1}
        total={2}
        partTitle="Quiz"
        opener={opener()}
        read={() => Promise.resolve(3)}
        send={failsOnce()}
        onCancel={noop}
        onGone={noop}
      />,
    ),
  title: en.items.delete.title.replace('{{title}}', 'Theory'),
  body: en.items.delete.body,
  safe: en.items.delete.cancel,
  danger: en.items.delete.confirm,
}

const described = (dialog: HTMLElement) => {
  const id = dialog.getAttribute('aria-describedby')
  return id === null ? null : document.getElementById(id)!.textContent
}

async function openCase(one: Case) {
  await one.open()
  return screen.findByRole('dialog', { name: one.title })
}

test('[web-client/R50-S1] The body text is the dialog description, and focus is on the safe choice', async () => {
  const bodyIsDescription = [
    restart('item'),
    restart('lesson'),
    unassign,
    remove,
    turnOff,
    deactivate,
    row('an entry', rowKeys('numeric'), { number: 2 }),
    row('a column', rowKeys('sort'), { number: 2 }),
    row('a question', rowKeys('test'), { number: 2 }),
    row('a statement', rowKeys('trueFalse'), { number: 2 }),
    picture,
    discard,
    deleteCourse,
  ]
  for (const one of bodyIsDescription) {
    failOnce()
    const dialog = await openCase(one)
    expect(described(dialog), one.name).toBe(one.body)
    expect(document.activeElement, one.name).toBe(
      within(dialog).getByRole('button', { name: one.safe }),
    )
    if (one === deleteCourse) {
      // the count is in the dialog but not in its description
      await waitFor(() =>
        expect(within(dialog).getByRole('status').textContent).toContain('3'),
      )
      expect(described(dialog), one.name).toBe(one.body)
    }
    cleanup()
    document.body.replaceChildren()
    fetchMock.mockReset()
  }
  for (const one of [deleteLesson, deletePart, deleteItem]) {
    failOnce()
    const dialog = await openCase(one)
    expect(dialog.textContent, one.name).toContain(one.body)
    expect(dialog.hasAttribute('aria-describedby'), one.name).toBe(false)
    cleanup()
    document.body.replaceChildren()
    fetchMock.mockReset()
  }
})

test('[web-client/R50-S4] The request error is below the footer buttons', async () => {
  const failing: [Case, string][] = [
    [restart('item'), en.studentLesson.restart.item.failed],
    [restart('lesson'), en.studentLesson.restart.lesson.failed],
    [unassign, en.errors.INTERNAL_ERROR],
    [remove, en.errors.INTERNAL_ERROR],
    [turnOff, en.errors.INTERNAL_ERROR],
    [deleteItem, en.errors.INTERNAL_ERROR],
    [deleteLesson, en.errors.INTERNAL_ERROR],
  ]
  for (const [one, text] of failing) {
    failOnce()
    const dialog = await openCase(one)
    const buttons = [one.safe, one.danger].map((name) =>
      within(dialog).getByRole('button', { name }),
    )
    fireEvent.click(buttons[1])
    const alert = await within(dialog).findByRole('alert')
    expect(within(dialog).getAllByRole('alert'), one.name).toHaveLength(1)
    expect(alert.textContent, one.name).toBe(text)
    for (const button of buttons) {
      expect(
        button.compareDocumentPosition(alert) &
          Node.DOCUMENT_POSITION_FOLLOWING,
        one.name,
      ).toBeTruthy()
    }
    await waitFor(() =>
      expect((buttons[1] as HTMLButtonElement).disabled).toBe(false),
    )
    fireEvent.click(buttons[1])
    await waitFor(() =>
      expect(within(dialog).queryByRole('alert'), one.name).toBeNull(),
    )
    expect(dialog.isConnected, one.name).toBe(true)
    cleanup()
    document.body.replaceChildren()
    fetchMock.mockReset()
  }
})

const closeAll: Case = {
  name: 'close all lessons',
  open: () =>
    render(
      <CloseAllLessonsDialog
        name="Anna"
        opener={opener()}
        onCancel={noop}
        onConfirm={failsOnce()}
      />,
    ),
  title: en.lessonAccess.closeAll.title.replace('{{name}}', 'Anna'),
  body: en.lessonAccess.closeAll.body,
  safe: en.lessonAccess.closeAll.keep,
  danger: en.lessonAccess.closeAll.confirm,
}

// The confirm step of "All students", with the strings `AllStudentsDialog` gives it.
const forAll = en.lessonAccess.allStudents
const closeForAll: Case = {
  name: 'close a lesson for all students',
  open: () =>
    render(
      <ConfirmCloseDialog
        title={forAll.confirm.title.replace('{{title}}', 'Greetings')}
        body={forAll.confirm.body}
        keepLabel={forAll.confirm.keep}
        confirmLabel={forAll.close}
        confirmingLabel={forAll.closing}
        opener={opener()}
        onCancel={noop}
        onConfirm={failsOnce()}
      />,
    ),
  title: forAll.confirm.title.replace('{{title}}', 'Greetings'),
  body: forAll.confirm.body,
  safe: forAll.confirm.keep,
  danger: forAll.close,
}

const endLive: Case = {
  name: 'end a live lesson',
  open: () =>
    render(
      <ConfirmCloseDialog
        title={en.live.end.title}
        body={en.live.end.body}
        keepLabel={en.live.end.keep}
        confirmLabel={en.live.end.confirm}
        confirmingLabel={en.live.end.confirming}
        opener={opener()}
        onCancel={noop}
        onConfirm={failsOnce()}
      />,
    ),
  title: en.live.end.title,
  body: en.live.end.body,
  safe: en.live.end.keep,
  danger: en.live.end.confirm,
}

test('[web-client/R50-S1] [web-client/R50-S4] "Close all" and "Close for all" are described by their body and show the request error after both buttons', async () => {
  for (const one of [closeAll, closeForAll, endLive]) {
    const dialog = await openCase(one)
    expect(described(dialog), one.name).toBe(one.body)
    const buttons = [one.safe, one.danger].map((name) =>
      within(dialog).getByRole('button', { name }),
    )
    expect(document.activeElement, one.name).toBe(buttons[0])
    fireEvent.click(buttons[1])
    const alert = await within(dialog).findByRole('alert')
    expect(within(dialog).getAllByRole('alert'), one.name).toHaveLength(1)
    expect(alert.textContent, one.name).toBe(en.errors.INTERNAL_ERROR)
    for (const button of buttons) {
      expect(
        button.compareDocumentPosition(alert) &
          Node.DOCUMENT_POSITION_FOLLOWING,
        one.name,
      ).toBeTruthy()
    }
    await waitFor(() =>
      expect((buttons[1] as HTMLButtonElement).disabled).toBe(false),
    )
    fireEvent.click(buttons[1])
    await waitFor(() =>
      expect(within(dialog).queryByRole('alert'), one.name).toBeNull(),
    )
    cleanup()
    document.body.replaceChildren()
  }
})

test('A dialog without a body has no description and is not a confirmation', () => {
  render(
    <Dialog
      title="A form"
      initialFocus={createRef()}
      onCancel={noop}
      onClose={noop}
    >
      <input />
    </Dialog>,
  )
  const dialog = screen.getByRole('dialog', { name: 'A form' })
  expect(dialog.hasAttribute('aria-describedby')).toBe(false)
  expect(dialogStyles.confirmation).toBeTruthy()
  expect(dialog.classList).not.toContain(dialogStyles.confirmation)
})
