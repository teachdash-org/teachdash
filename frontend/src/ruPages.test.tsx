import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import i18next from 'i18next'
import { readFileSync } from 'node:fs'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import './i18n'
import { App } from './App'
import { leaves } from './i18n/bundleTools'
import en from './i18n/en.json'
import ru from './i18n/ru.json'
import { fewTimeZones } from './test-timezones'
import { setWide } from './test-viewport'

// Pages, dialogs and message states with the UI language Russian: no text on them
// is an `en` leaf value (R15-S3), and the names and roles keep their case (R15-S4).

// jsdom has no layout: the menu's placement would find its opener off screen. Placement
// is checked in the browser (e2e/rail.spec.ts).
vi.mock('./ui/overlayPosition', async (importActual) => ({
  ...(await importActual<typeof import('./ui/overlayPosition')>()),
  watchOverlayPosition: () => () => {},
}))

const fetchMock = vi.fn()

// Same text in both languages: `app.name`, `uiLanguage.name.en`, and the `en` value of
// `uiLanguage.name.ru` (which is `languages.ru` in `ru`).
const ALLOW = new Set(['teachdash', 'English', 'Русский'])
const enValues = new Set(
  leaves(en)
    .map(([, text]) => text.trim())
    .filter((text) => !ALLOW.has(text)),
)

let zoneList: ReturnType<typeof fewTimeZones>

beforeEach(async () => {
  vi.stubGlobal('fetch', fetchMock)
  zoneList = fewTimeZones()
  await i18next.changeLanguage('ru')
})

afterEach(async () => {
  cleanup()
  zoneList.mockRestore()
  fetchMock.mockReset()
  vi.unstubAllGlobals()
  await i18next.changeLanguage('en')
  localStorage.clear()
  document.documentElement.lang = 'en'
})

// The trimmed text content of every element and the text attributes, as the user sees
// or hears them.
function shownTexts(): string[] {
  const found: string[] = []
  for (const element of Array.from(document.body.querySelectorAll('*'))) {
    found.push(element.textContent ?? '')
    for (const name of ['aria-label', 'title', 'placeholder', 'alt']) {
      found.push(element.getAttribute(name) ?? '')
    }
  }
  return found.map((text) => text.trim()).filter((text) => text !== '')
}

function expectNoEnglish(state: string) {
  const left = shownTexts().filter((text) => enValues.has(text))
  expect(left, `English text left on: ${state}`).toEqual([])
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function problem(status: number, code: string, errors?: unknown[]) {
  return new Response(JSON.stringify({ status, code, errors }), {
    status,
    headers: { 'Content-Type': 'application/problem+json' },
  })
}

function user(role: string) {
  return {
    id: '1',
    name: 'Анна',
    email: 'anna@example.com',
    role,
    timeZone: 'UTC',
    nativeLanguage: role === 'TEACHER' ? 'de' : undefined,
  }
}

const teachers = [
  {
    id: '2',
    name: 'Борис',
    email: 'boris@example.com',
    role: 'TEACHER',
    timeZone: 'UTC',
    active: true,
    hasPassword: false,
  },
  {
    id: '3',
    name: 'Вера',
    email: 'vera@example.com',
    role: 'TEACHER',
    timeZone: 'UTC',
    active: true,
    hasPassword: true,
  },
  {
    id: '4',
    name: 'Глеб',
    email: 'gleb@example.com',
    role: 'TEACHER',
    timeZone: 'UTC',
    active: false,
    hasPassword: true,
  },
]

type Route = (init: RequestInit) => Response | Promise<Response>

// Answers by "METHOD path"; `routes` override the defaults. `role` undefined is anonymous.
function backend(role?: string, routes: Record<string, Route> = {}) {
  fetchMock.mockImplementation((url: string, init: RequestInit = {}) => {
    const path = String(url).replace('/api/', '').split('?')[0]
    const key = `${init.method ?? 'GET'} ${path}`
    if (routes[key]) {
      return Promise.resolve(routes[key](init))
    }
    if (key === 'GET me') {
      return Promise.resolve(
        role ? json(user(role)) : problem(401, 'UNAUTHENTICATED'),
      )
    }
    if (key === 'GET admin/teachers') {
      return Promise.resolve(json({ items: teachers, total: teachers.length }))
    }
    if (key === 'GET teacher/courses') {
      return Promise.resolve(json({ items: [], total: 0 }))
    }
    if (key === 'GET languages') {
      return Promise.resolve(
        json(
          ['de', 'en', 'es', 'fr', 'it', 'pl', 'pt', 'ru', 'sr', 'uk'].map(
            (code) => ({ code }),
          ),
        ),
      )
    }
    return Promise.resolve(problem(500, 'INTERNAL_ERROR'))
  })
}

// `wide` is the layout: false below 64rem (the header), true at 64rem and wider (the rail).
function open(path: string, wide = false) {
  setWide(wide)
  window.history.replaceState(null, '', path)
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  )
}

function type(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
}

// The default matcher folds U+00A0 into a plain space; the copy rules need it kept.
function findExact(text: string) {
  return screen.findByText(text, { normalizer: (value) => value.trim() })
}

async function heading(name: string) {
  return screen.findByRole('heading', { name })
}

test('[web-client/R15-S3] Russian pages show Russian text: login, set-password, not found', async () => {
  const pages: Array<[string, string, string]> = [
    ['/login', ru.login.title, 'login'],
    ['/set-password#token=abc', ru.setPassword.title, 'set-password'],
    ['/set-password', ru.setPassword.title, 'set-password, incomplete link'],
    ['/nowhere', ru.notFound.title, 'not found'],
  ]
  for (const [path, title, state] of pages) {
    backend(undefined, {
      'POST password-links/check': () => new Response(null, { status: 204 }),
    })
    const view = open(path)
    await heading(title)
    if (state === 'set-password') {
      // the h1 also heads the loading screen: the form is what is checked
      await screen.findByLabelText(ru.setPassword.password)
    }
    expectNoEnglish(state)
    view.unmount()
  }
  expect(ru.login.title).toBe('Вход')
  expect(ru.setPassword.title).toBe('Задайте пароль')
  expect(ru.notFound.title).toBe('Страница не найдена')
  // the incomplete link shows its message
  backend()
  open('/set-password')
  expect(await screen.findByText(ru.setPassword.incompleteLink)).toBeTruthy()
  expect(screen.queryByLabelText(ru.setPassword.password)).toBeNull()
})

test('[web-client/R15-S3] Russian pages show Russian text: not found for a signed-in user', async () => {
  for (const wide of [false, true]) {
    backend('TEACHER')
    const view = open('/nowhere', wide)
    await heading(ru.notFound.title)
    await screen.findByRole('navigation', { name: ru.rail.label })
    expectNoEnglish(`not found, signed in, wide=${wide}`)
    view.unmount()
  }
})

test('[web-client/R15-S3] Russian pages show Russian text: the cabinets and Profile', async () => {
  const pages: Array<[string, string, string, string]> = [
    ['TEACHER', '/teacher', ru.rail.courses, 'учитель'],
    ['STUDENT', '/student', ru.cabinet.student, 'ученик'],
    ['TEACHER', '/profile', ru.profile.title, 'учитель'],
    ['ADMIN', '/profile', ru.profile.title, 'администратор'],
  ]
  for (const [role, path, title] of pages) {
    backend(role)
    const view = open(path)
    await heading(title)
    expectNoEnglish(`${role} ${path}`)
    view.unmount()
  }
  expect(ru.rail.courses).toBe('Курсы')
  expect(ru.cabinet.student).toBe('Кабинет ученика')
  expect(ru.profile.title).toBe('Ваш профиль')
  // the back link of Profile and the language options
  backend('TEACHER')
  open('/profile')
  await heading(ru.profile.title)
  expect(
    screen.getByRole('button', {
      name: `${ru.titleBar.back}: ${ru.rail.courses}`,
    }),
  ).toBeTruthy()
  await screen.findByRole('option', { name: ru.languages.uk })
  for (const code of Object.keys(en.languages).filter(
    (key) => key.length === 2,
  )) {
    expect(
      screen.getAllByRole('option', {
        name: ru.languages[code as keyof typeof ru.languages],
      }).length,
      code,
    ).toBeGreaterThan(0)
  }
  expectNoEnglish('profile with languages')
})

test('[web-client/R15-S3] Russian pages show Russian text: the Courses page and its dialogs', async () => {
  const course = {
    id: '7',
    title: 'Чтение',
    instructionLanguage: 'ru',
    targetLanguage: 'de',
  }
  let attempt = 0
  backend('TEACHER', {
    'GET teacher/courses': () => json({ items: [course], total: 1 }),
    'GET languages': () =>
      json(['de', 'ru'].map((code) => ({ code, content: true }))),
    'POST teacher/courses': () => {
      attempt += 1
      return attempt === 1
        ? problem(409, 'TITLE_TAKEN', [{ field: 'title', code: 'TITLE_TAKEN' }])
        : attempt === 2
          ? problem(409, 'COURSE_LIMIT_REACHED')
          : json({ ...course, id: '8', title: 'Письмо' }, 201)
    },
    'PATCH teacher/courses/7': () => json({ ...course, title: 'Чтение 2' }),
  })
  open('/teacher')
  const table = await screen.findByRole('table', {
    name: ru.courses.tableLabel,
  })
  expect(ru.rail.courses).toBe('Курсы')
  expect(within(table).getByText('Немецкий', { exact: false })).toBeTruthy()
  expectNoEnglish('courses list')

  fireEvent.click(screen.getByRole('button', { name: ru.courses.add }))
  const dialog = await screen.findByRole('dialog', {
    name: ru.courses.create.title,
  })
  await within(dialog).findAllByRole('option', { name: ru.languages.de })
  expectNoEnglish('create dialog')
  type(ru.courses.create.titleLabel, 'Письмо')
  type(ru.courses.create.language, 'ru')
  const submit = ru.courses.create.submit
  fireEvent.click(within(dialog).getByRole('button', { name: submit }))
  expect(
    await within(dialog).findByText(ru.courses.errors.titleTaken),
  ).toBeTruthy()
  expectNoEnglish('create dialog, title taken')
  fireEvent.click(within(dialog).getByRole('button', { name: submit }))
  expect(
    await within(dialog).findByText(ru.errors.COURSE_LIMIT_REACHED),
  ).toBeTruthy()
  expectNoEnglish('create dialog, limit')
  fireEvent.click(within(dialog).getByRole('button', { name: submit }))
  expect(await screen.findByText('Курс «Письмо» добавлен.')).toBeTruthy()
  expectNoEnglish('created')

  fireEvent.click(
    screen.getByRole('button', { name: `${ru.courses.rename.action}: Чтение` }),
  )
  await screen.findByRole('dialog', { name: ru.courses.rename.title })
  expectNoEnglish('rename dialog')
  fireEvent.click(
    screen.getByRole('button', { name: ru.courses.rename.submit }),
  )
  expect(await screen.findByText('Курс переименован: «Чтение 2».')).toBeTruthy()
  expectNoEnglish('renamed')
})

test('[web-client/R15-S3] Russian Courses page: empty list, failed load and field errors', async () => {
  let attempt = 0
  backend('TEACHER', {
    'GET languages': () =>
      json(['de', 'ru'].map((code) => ({ code, content: true }))),
    'POST teacher/courses': () => {
      attempt += 1
      return problem(400, 'VALIDATION_FAILED', [
        {
          field: 'instructionLanguage',
          code: attempt === 1 ? 'REQUIRED' : 'UNSUPPORTED_COURSE_LANGUAGE',
        },
      ])
    },
  })
  const empty = open('/teacher')
  expect(await findExact(ru.courses.empty)).toBeTruthy()
  expectNoEnglish('courses empty')

  fireEvent.click(screen.getByRole('button', { name: ru.courses.add }))
  const dialog = await screen.findByRole('dialog', {
    name: ru.courses.create.title,
  })
  await within(dialog).findAllByRole('option', { name: ru.languages.de })
  fireEvent.click(
    within(dialog).getByRole('button', { name: ru.courses.create.submit }),
  )
  expect(
    await within(dialog).findByText(ru.courses.errors.languageRequired),
  ).toBeTruthy()
  expectNoEnglish('create dialog, language required')

  type(ru.courses.create.titleLabel, 'Письмо')
  type(ru.courses.create.language, 'ru')
  fireEvent.click(
    within(dialog).getByRole('button', { name: ru.courses.create.submit }),
  )
  expect(
    await within(dialog).findByText(ru.courses.errors.languageUnsupported),
  ).toBeTruthy()
  expectNoEnglish('create dialog, language unsupported')
  empty.unmount()

  backend('TEACHER', {
    'GET teacher/courses': () => problem(500, 'INTERNAL_ERROR'),
  })
  open('/teacher')
  expect(await screen.findByText(ru.courses.loadFailed)).toBeTruthy()
  expectNoEnglish('courses load failed')
})

const reading = {
  id: '7',
  title: 'Чтение',
  instructionLanguage: 'ru',
  targetLanguage: null,
}

async function openCourseDelete(routes: Parameters<typeof backend>[1]) {
  backend('TEACHER', {
    'GET teacher/courses': () => json({ items: [reading], total: 1 }),
    'GET teacher/courses/7/delete-impact': () => json({ affectedStudents: 0 }),
    ...routes,
  })
  const view = open('/teacher')
  const button = await screen.findByRole('button', { name: 'Удалить: Чтение' })
  expect(button.textContent).toBe('Удалить')
  fireEvent.click(button)
  const dialog = await screen.findByRole('dialog', {
    name: 'Удалить «Чтение»?',
  })
  return { view, dialog }
}

test('[web-content-structure/R25-S1] The delete reads in Russian', async () => {
  // The shipped file, not the import: the unit tests read plain spaces there.
  const shipped = JSON.parse(
    readFileSync(`${import.meta.dirname}/i18n/ru.json`, 'utf8'),
  ) as typeof ru
  const { delete: copy, deleted, errors } = shipped.courses
  for (const text of [...Object.values(copy), deleted, errors.gone]) {
    expect(text).not.toMatch(/(?<![\p{L}\p{N}])\p{Script=Cyrillic} /u)
  }
  for (const status of [204, 404]) {
    let release: (response: Response) => void = () => undefined
    const { view, dialog } = await openCourseDelete({
      'DELETE teacher/courses/7': () =>
        new Promise<Response>((resolve) => {
          release = resolve
        }),
    })
    expect(
      within(dialog).getByText(
        'Курс и всё его содержимое будут удалены, в том числе ответы учеников. Все ученики, которым он назначен, потеряют к нему доступ. Это действие нельзя отменить.',
      ),
    ).toBeTruthy()
    expect(
      within(dialog).getByRole('button', { name: 'Оставить курс' }),
    ).toBeTruthy()
    expectNoEnglish('course delete dialog')
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Удалить курс' }),
    )
    expect(
      await within(dialog).findByRole('button', { name: 'Удаление…' }),
    ).toBeTruthy()
    expectNoEnglish('course delete, busy')
    release(
      status === 204
        ? new Response(null, { status })
        : problem(404, 'NOT_FOUND'),
    )
    expect(
      await screen.findByText(
        status === 204
          ? 'Курс «Чтение» удалён.'
          : 'Этого курса больше нет. Список обновлён.',
      ),
    ).toBeTruthy()
    expectNoEnglish(`course delete answered ${status}`)
    view.unmount()
  }
})

test.each([
  [1, '1\u00a0ученик с открытым уроком потеряет доступ к курсу.'],
  [2, '2\u00a0ученика с открытым уроком потеряют доступ к курсу.'],
  [5, '5\u00a0учеников с открытым уроком потеряют доступ к курсу.'],
  [11, '11\u00a0учеников с открытым уроком потеряют доступ к курсу.'],
  [21, '21\u00a0ученик с открытым уроком потеряет доступ к курсу.'],
])(
  '[web-content-structure/R25-S2] The Russian plural forms (%i)',
  async (affectedStudents, sentence) => {
    const { dialog } = await openCourseDelete({
      'GET teacher/courses/7/delete-impact': () => json({ affectedStudents }),
    })
    await waitFor(() =>
      expect(within(dialog).getByRole('status').textContent).toBe(sentence),
    )
  },
)

test('[web-content-structure/R4-S1] The page and dialogs read in Russian', async () => {
  const course = {
    id: '7',
    title: 'Чтение',
    instructionLanguage: 'ru',
    targetLanguage: null,
  }
  let attempt = 0
  backend('TEACHER', {
    'GET teacher/courses': () => json({ items: [course], total: 1 }),
    'GET languages': () =>
      json(['de', 'ru'].map((code) => ({ code, content: true }))),
    'POST teacher/courses': () => {
      attempt += 1
      return attempt === 1
        ? problem(409, 'TITLE_TAKEN', [{ field: 'title', code: 'TITLE_TAKEN' }])
        : attempt === 2
          ? problem(409, 'COURSE_LIMIT_REACHED')
          : json({ ...course, id: '8', title: 'Письмо' }, 201)
    },
    'PATCH teacher/courses/7': () => json({ ...course, title: 'Чтение 2' }),
  })
  open('/teacher')
  const table = await screen.findByRole('table', { name: 'Курсы' })
  expect((await screen.findByRole('heading', { level: 1 })).textContent).toBe(
    'Курсы',
  )
  expect(
    within(table)
      .getAllByRole('columnheader')
      .map((header) => header.textContent),
  ).toEqual(['Название', 'Язык', 'Действия'])
  expect(screen.getByRole('button', { name: 'Добавить курс' })).toBeTruthy()
  expect(
    within(table).getByRole('button', { name: 'Переименовать: Чтение' })
      .textContent,
  ).toBe('Переименовать')
  expectNoEnglish('list')

  fireEvent.click(screen.getByRole('button', { name: 'Добавить курс' }))
  const dialog = await screen.findByRole('dialog', { name: 'Новый курс' })
  await within(dialog).findAllByRole('option', { name: ru.languages.de })
  const hint = 'Языки курса нельзя изменить после создания.'
  const target = within(dialog).getByLabelText('Изучаемый язык')
  expect(within(dialog).getByLabelText('Название')).toBeTruthy()
  expect(within(dialog).getByLabelText('Язык обучения')).toBeTruthy()
  expect((target as HTMLSelectElement).selectedOptions[0].textContent).toBe(
    'Нет',
  )
  expect(
    document.getElementById(target.getAttribute('aria-describedby')!)
      ?.textContent,
  ).toBe(hint)
  expect(within(dialog).getByText(hint)).toBeTruthy()
  expect(within(dialog).getByRole('button', { name: 'Отмена' })).toBeTruthy()
  expectNoEnglish('create dialog')

  type('Название', 'Письмо')
  type('Язык обучения', 'ru')
  const submit = () =>
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Создать курс' }),
    )
  submit()
  expect(
    await within(dialog).findByText(
      'Курс с таким названием уже есть. Выберите другое название.',
    ),
  ).toBeTruthy()
  expectNoEnglish('title taken')
  submit()
  expect(
    await within(dialog).findByText('Достигнут предел числа курсов.'),
  ).toBeTruthy()
  expectNoEnglish('limit')
  submit()
  expect(await screen.findByText('Курс «Письмо» добавлен.')).toBeTruthy()

  fireEvent.click(screen.getByRole('button', { name: 'Переименовать: Чтение' }))
  const rename = await screen.findByRole('dialog', {
    name: 'Переименовать курс',
  })
  expect(within(rename).getByLabelText('Название')).toBeTruthy()
  expect(within(rename).queryByLabelText('Язык обучения')).toBeNull()
  expectNoEnglish('rename dialog')
  fireEvent.click(within(rename).getByRole('button', { name: 'Переименовать' }))
  expect(await screen.findByText('Курс переименован: «Чтение 2».')).toBeTruthy()
  expectNoEnglish('renamed')
})

test('[web-client/R15-S3] Russian pages show Russian text: the admin list and its states', async () => {
  backend('ADMIN')
  const view = open('/admin')
  await heading(ru.rail.teachers)
  expect(ru.rail.teachers).toBe('Учителя')
  await screen.findByText('Борис')
  for (const text of [
    ru.adminTeachers.status.ACTIVE,
    ru.adminTeachers.status.WAITING,
    ru.adminTeachers.status.DEACTIVATED,
  ]) {
    expect(screen.getAllByText(text).length, text).toBeGreaterThan(0)
  }
  expectNoEnglish('admin list')
  view.unmount()

  // empty list
  backend('ADMIN', {
    'GET admin/teachers': () => json({ items: [], total: 0 }),
  })
  const empty = open('/admin')
  expect(await screen.findByText(ru.adminTeachers.empty)).toBeTruthy()
  expectNoEnglish('admin empty')
  empty.unmount()

  // loading
  fetchMock.mockImplementation((url: string) =>
    String(url).endsWith('/me')
      ? Promise.resolve(json(user('ADMIN')))
      : new Promise(() => undefined),
  )
  const loading = open('/admin')
  expect(await screen.findByText(ru.ui.loading)).toBeTruthy()
  expectNoEnglish('admin loading')
  loading.unmount()

  // load error, with the retry button
  backend('ADMIN', {
    'GET admin/teachers': () => problem(500, 'INTERNAL_ERROR'),
  })
  open('/admin')
  expect(await screen.findByText(ru.errors.INTERNAL_ERROR)).toBeTruthy()
  expect(screen.getByRole('button', { name: ru.ui.tryAgain })).toBeTruthy()
  expectNoEnglish('admin load error')
})

test('[web-client/R15-S3] Russian pages show Russian text: the create and deactivate dialogs and the issued-link box', async () => {
  const listed = [...teachers]
  backend('ADMIN', {
    'GET admin/teachers': () => json({ items: listed, total: listed.length }),
    'POST admin/teachers': () => {
      listed.push({
        id: '9',
        name: 'Дмитрий',
        email: 'dmitry@example.com',
        role: 'TEACHER',
        timeZone: 'UTC',
        active: true,
        hasPassword: false,
      })
      return json(
        { id: '9', setPasswordLink: 'http://localhost/x#token=t' },
        201,
      )
    },
  })
  open('/admin')
  await screen.findByText('Борис')

  // create dialog, with the client-side field errors
  fireEvent.click(screen.getByRole('button', { name: ru.adminTeachers.add }))
  const dialog = await screen.findByRole('dialog', {
    name: ru.adminTeachers.create.title,
  })
  await within(dialog).findByRole('option', { name: ru.languages.de })
  expectNoEnglish('create dialog')
  fireEvent.click(
    within(dialog).getByRole('button', {
      name: ru.adminTeachers.create.submit,
    }),
  )
  await within(dialog).findAllByText(ru.fieldErrors.REQUIRED)
  expect(within(dialog).getByText(ru.languages.required)).toBeTruthy()
  expectNoEnglish('create dialog, required errors')

  // the server-side form error and every field error code
  type(ru.adminTeachers.create.name, 'Дмитрий')
  type(ru.adminTeachers.create.email, 'dmitry@example.com')
  type(ru.adminTeachers.create.nativeLanguage, 'de')
  const submit = () =>
    fireEvent.click(
      within(dialog).getByRole('button', {
        name: ru.adminTeachers.create.submit,
      }),
    )
  fetchMock.mockImplementationOnce(() =>
    Promise.resolve(problem(400, 'VALIDATION_FAILED')),
  )
  submit()
  expect(
    await within(dialog).findByText(ru.adminTeachers.create.validationFailed),
  ).toBeTruthy()
  expectNoEnglish('create dialog, validation banner')
  for (const code of Object.keys(en.fieldErrors)) {
    fetchMock.mockImplementationOnce(() =>
      Promise.resolve(
        problem(400, 'VALIDATION_FAILED', [{ field: 'name', code }]),
      ),
    )
    submit()
    await within(dialog).findByText(
      ru.fieldErrors[code as keyof typeof ru.fieldErrors],
    )
    expectNoEnglish(`create dialog, fieldErrors.${code}`)
  }
  fetchMock.mockImplementationOnce(() =>
    Promise.resolve(problem(409, 'EMAIL_TAKEN', undefined)),
  )
  submit()
  await within(dialog).findByText(ru.errors.EMAIL_TAKEN)
  expectNoEnglish('create dialog, errors.EMAIL_TAKEN')

  // created: the issued-link box, the badge, copy by hand and copied
  submit()
  expect(await screen.findByText(ru.adminTeachers.justAdded)).toBeTruthy()
  const label = i18next.t('issuedLink.label', { name: 'Дмитрий' })
  expect(label).toBe('Ссылка для входа: Дмитрий')
  expect(await screen.findByText(label)).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: ru.issuedLink.copy }))
  expect(await screen.findByText(ru.issuedLink.copyByHand)).toBeTruthy()
  expectNoEnglish('issued link, copy by hand')
  vi.stubGlobal('navigator', {
    ...navigator,
    clipboard: { writeText: () => Promise.resolve() },
  })
  fireEvent.click(screen.getByRole('button', { name: ru.issuedLink.copy }))
  expect(await screen.findByText(ru.issuedLink.copied)).toBeTruthy()
  expectNoEnglish('issued link, copied')
  fireEvent.click(screen.getByRole('button', { name: ru.issuedLink.close }))

  // deactivate dialog
  const row = screen.getByText('Вера').closest('tr') as HTMLElement
  fireEvent.click(
    within(row).getByRole('button', {
      name: ru.adminTeachers.actions.deactivate,
    }),
  )
  const confirm = await screen.findByRole('dialog', {
    name: i18next.t('adminTeachers.deactivate.title', { name: 'Вера' }),
  })
  expect(within(confirm).getByText(/Вера больше не сможет войти/)).toBeTruthy()
  expectNoEnglish('deactivate dialog')
  fireEvent.click(
    within(confirm).getByRole('button', {
      name: ru.adminTeachers.deactivate.cancel,
    }),
  )
  // the reactivate button of the deactivated teacher
  expect(
    screen.getByRole('button', { name: ru.adminTeachers.actions.reactivate }),
  ).toBeTruthy()
})

test('[web-admin-teachers/R4-S9] The warning in Russian', async () => {
  // given
  backend('ADMIN')
  open('/admin')
  await screen.findByText('Вера')
  const row = screen.getByText('Вера').closest('tr') as HTMLElement

  // when
  fireEvent.click(
    within(row).getByRole('button', {
      name: ru.adminTeachers.actions.deactivate,
    }),
  )

  // then
  const dialog = await screen.findByRole('dialog', {
    name: 'Деактивировать: Вера?',
  })
  expect(
    within(dialog).getByText(
      'Вера больше не сможет войти в систему. Все ученики будут откреплены от учителя, поэтому их прикрепления к курсам, доступ к урокам и ответы вместе с файлами ответов будут удалены. Ссылки для общего доступа к курсам и урокам тоже будут удалены. Если позже активировать учётную запись снова, ничего из удалённого не вернётся.',
    ),
  ).toBeTruthy()
  expect(
    within(dialog).getByRole('button', { name: 'Оставить активной' }),
  ).toBeTruthy()
  expect(
    within(dialog).getByRole('button', { name: 'Деактивировать' }),
  ).toBeTruthy()
  expect(
    fetchMock.mock.calls.filter(([url]) => String(url).includes('deactivate')),
  ).toEqual([])
})

test('[web-client/R15-S3] Russian pages show Russian text: login messages', async () => {
  // every errors.* key as the message of a failed login
  backend()
  open('/login')
  await heading(ru.login.title)
  for (const code of Object.keys(en.errors)) {
    backend(undefined, {
      'POST auth/login': () =>
        problem(
          code === 'generic' ? 500 : 400,
          code === 'generic' ? 'UNKNOWN' : code,
        ),
    })
    if (code === 'generic') {
      const callsBeforeOnline = fetchMock.mock.calls.length
      fireEvent(window, new Event('online'))
      await waitFor(() => {
        expect(fetchMock.mock.calls.slice(callsBeforeOnline)).toContainEqual([
          '/api/me',
          expect.objectContaining({ method: 'GET', credentials: 'omit' }),
        ])
      })
    }
    type(ru.login.email, 'a@example.com')
    type(ru.login.password, 'secret-pass')
    fireEvent.click(screen.getByRole('button', { name: ru.login.submit }))
    await waitFor(() =>
      expect(
        screen.getAllByText(ru.errors[code as keyof typeof ru.errors]).length,
        code,
      ).toBeGreaterThan(0),
    )
    expectNoEnglish(`login error ${code}`)
  }
  cleanup()

  // the server cannot be reached: the first request (the session check) is answered,
  // the reachability check when the browser comes back online fails
  let calls = 0
  fetchMock.mockImplementation(() =>
    ++calls === 1
      ? Promise.resolve(problem(401, 'UNAUTHENTICATED'))
      : Promise.reject(new TypeError('Failed to fetch')),
  )
  open('/login')
  await screen.findByLabelText(ru.login.email)
  fireEvent(window, new Event('online'))
  expect(await screen.findByText(ru.login.unreachable)).toBeTruthy()
  expectNoEnglish('login unreachable')
  cleanup()

  // the session has ended
  let ended = false
  fetchMock.mockImplementation((url: string) => {
    if (String(url).endsWith('/me')) {
      return Promise.resolve(
        ended ? problem(401, 'UNAUTHENTICATED') : json(user('ADMIN')),
      )
    }
    ended = true
    return Promise.resolve(problem(401, 'UNAUTHENTICATED'))
  })
  open('/admin')
  expect(await screen.findByText(ru.login.sessionEnded)).toBeTruthy()
  expectNoEnglish('login session ended')
})

test('[web-client/R15-S3] Russian pages show Russian text: startup, logout and language list failures', async () => {
  // startup error with the retry button
  fetchMock.mockImplementation(() => Promise.reject(new TypeError('offline')))
  open('/login')
  expect(await screen.findByText(ru.startup.error)).toBeTruthy()
  expect(screen.getByRole('button', { name: ru.ui.tryAgain })).toBeTruthy()
  expectNoEnglish('startup error')
  cleanup()

  // logout fails
  backend('TEACHER', {
    'POST auth/logout': () => problem(500, 'INTERNAL_ERROR'),
  })
  open('/teacher')
  await heading(ru.rail.courses)
  fireEvent.click(screen.getByRole('button', { name: ru.header.profile }))
  fireEvent.click(screen.getByRole('menuitem', { name: ru.header.logout }))
  expect(await screen.findByText(ru.header.logoutError)).toBeTruthy()
  expectNoEnglish('logout error')
  cleanup()

  // the language list cannot be loaded, and the required message
  backend('TEACHER', {
    'GET languages': () => problem(500, 'INTERNAL_ERROR'),
  })
  open('/profile')
  expect(await screen.findByText(ru.languages.loadFailed)).toBeTruthy()
  expectNoEnglish('languages load failed')
  expect(ru.languages.required).toBe('Выберите родной язык.')
})

test('[web-client/R15-S3] Russian pages show Russian text: the Profile messages', async () => {
  backend('TEACHER', {
    'PATCH me': () => json(user('TEACHER')),
    'POST me/password': () => new Response(null, { status: 204 }),
  })
  open('/profile')
  await heading(ru.profile.title)
  await screen.findByRole('option', { name: ru.languages.de })

  // saved
  fireEvent.click(screen.getByRole('button', { name: ru.profile.save }))
  expect(await screen.findByText(ru.profile.saved)).toBeTruthy()
  expectNoEnglish('profile saved')

  // validation banners of the teacher
  fetchMock.mockImplementationOnce(() =>
    Promise.resolve(problem(400, 'VALIDATION_FAILED')),
  )
  fireEvent.click(screen.getByRole('button', { name: ru.profile.save }))
  expect(
    await screen.findByText(ru.profile.validationFailedTeacher),
  ).toBeTruthy()
  expectNoEnglish('profile validation (teacher)')

  // password: client hints, then every banner
  type(ru.profile.currentPassword, 'old-password')
  type(ru.profile.newPassword, 'short')
  expect(await findExact(ru.password.tooShort)).toBeTruthy()
  expectNoEnglish('password too short')
  type(ru.profile.newPassword, 'x'.repeat(80))
  expect(await findExact(ru.password.tooLong)).toBeTruthy()
  expectNoEnglish('password too long')
  type(ru.profile.newPassword, 'new-password-1')
  type(ru.profile.repeatPassword, 'different-1')
  expect(await screen.findByText(ru.password.mismatch)).toBeTruthy()
  expectNoEnglish('password mismatch')
  type(ru.profile.repeatPassword, 'new-password-1')

  const change = () =>
    fireEvent.click(
      screen.getByRole('button', { name: ru.profile.changePassword }),
    )
  fetchMock.mockImplementationOnce(() =>
    Promise.resolve(problem(403, 'WRONG_PASSWORD')),
  )
  change()
  expect(await screen.findByText(ru.profile.wrongPassword)).toBeTruthy()
  expectNoEnglish('profile wrong password')
  fetchMock.mockImplementationOnce(() =>
    Promise.resolve(problem(400, 'VALIDATION_FAILED')),
  )
  change()
  expect(
    await screen.findByText(ru.profile.passwordValidationFailed),
  ).toBeTruthy()
  expectNoEnglish('profile password validation')
  change()
  expect(await screen.findByText(ru.profile.passwordChanged)).toBeTruthy()
  expectNoEnglish('password changed')

  // the show and hide toggles, with the label in the accessible name
  const toggle = screen.getAllByRole('button', {
    name: i18next.t('ui.showPassword', { label: ru.profile.currentPassword }),
  })[0]
  expect(toggle.textContent).toBe(ru.ui.show)
  fireEvent.click(toggle)
  expect(
    screen.getByRole('button', {
      name: i18next.t('ui.hidePassword', { label: ru.profile.currentPassword }),
    }).textContent,
  ).toBe(ru.ui.hide)
  expectNoEnglish('password shown')
  cleanup()

  // the validation banner of a student-like user has no native language
  backend('ADMIN', {
    'PATCH me': () => problem(400, 'VALIDATION_FAILED'),
  })
  open('/profile')
  await heading(ru.profile.title)
  fireEvent.click(screen.getByRole('button', { name: ru.profile.save }))
  expect(await screen.findByText(ru.profile.validationFailed)).toBeTruthy()
  expectNoEnglish('profile validation (no native language)')
})

test('[web-client/R15-S3] Russian pages show Russian text: the set-password messages', async () => {
  backend(undefined, {
    'POST password-links/check': () => new Response(null, { status: 204 }),
    'POST password-links': () => problem(400, 'LINK_INVALID'),
  })
  open('/set-password#token=abc')
  await screen.findByLabelText(ru.setPassword.password)
  type(ru.setPassword.password, 'short')
  expect(await findExact(ru.password.tooShort)).toBeTruthy()
  type(ru.setPassword.password, 'long-enough-1')
  type(ru.setPassword.confirm, 'other-enough-1')
  expect(await screen.findByText(ru.password.mismatch)).toBeTruthy()
  expectNoEnglish('set-password hints')
  type(ru.setPassword.confirm, 'long-enough-1')
  fireEvent.click(screen.getByRole('button', { name: ru.setPassword.submit }))
  expect(await screen.findByText(ru.errors.LINK_INVALID)).toBeTruthy()
  expectNoEnglish('set-password link invalid')
})

test('[web-client/R15-S4] At 64rem and wider the menu head shows the name and the role on separate lines', async () => {
  backend('TEACHER')
  open('/teacher', true)
  await heading(ru.rail.courses)
  fireEvent.click(
    await screen.findByRole('button', { name: ru.header.profile }),
  )
  const menu = screen.getByRole('menu')
  const head = document.getElementById(menu.getAttribute('aria-labelledby')!)!
  expect(Array.from(head.children).map((part) => part.textContent)).toEqual([
    'Анна',
    ru.roles.TEACHER,
  ])
})

test('[web-client/R15-S4] Names and roles keep their case', async () => {
  backend('TEACHER')
  // below 64rem: the menu shows the name and role on separate lines
  const teacher = open('/teacher', false)
  await heading(ru.rail.courses)
  fireEvent.click(
    await screen.findByRole('button', { name: ru.header.profile }),
  )
  const menu = within(screen.getByRole('menu'))
  expect(menu.getByText('Анна')).toBeTruthy()
  expect(menu.getByText('учитель')).toBeTruthy()
  teacher.unmount()

  const withoutPassword = { ...teachers[0], name: 'Анна' }
  const withPassword = { ...teachers[1], name: 'Вера' }
  backend('ADMIN', {
    'GET admin/teachers': () =>
      json({ items: [withoutPassword, withPassword], total: 2 }),
    'POST admin/users/2/reset-link': () => json({ link: 'http://x/#token=t' }),
  })
  open('/admin', false)
  const table = await screen.findByRole('table', { name: ru.rail.teachers })
  const body = table.querySelector('tbody')!
  const [invited, reset] = within(body).getAllByRole('row')
  const invite = within(invited).getByRole('button', {
    name: 'Новое приглашение',
  })
  expect(
    within(reset).getByRole('button', { name: 'Ссылка для сброса пароля' }),
  ).toBeTruthy()

  fireEvent.click(invite)
  expect(await screen.findByText('Ссылка для входа: Анна')).toBeTruthy()

  fireEvent.click(
    within(invited).getByRole('button', { name: 'Деактивировать' }),
  )
  expect(
    await screen.findByRole('dialog', { name: 'Деактивировать: Анна?' }),
  ).toBeTruthy()
})

// The lesson page at 80rem and wider (tree in place) and its three dialogs in Russian.
// `matchMedia` answers the 64rem and 80rem queries like a 1280 px window.
function installWideWindow(width = 1280) {
  const real = window.matchMedia
  window.matchMedia = ((query: string) => {
    const rem = Number(/min-width: (\d+)rem/.exec(query)?.[1] ?? NaN)
    return {
      media: query,
      onchange: null,
      matches: !Number.isNaN(rem) && width >= rem * 16,
      addEventListener() {},
      removeEventListener() {},
      dispatchEvent: () => false,
      addListener() {},
      removeListener() {},
    }
  }) as unknown as typeof window.matchMedia
  Element.prototype.scrollIntoView = vi.fn()
  window.scrollTo = vi.fn()
  return () => {
    window.matchMedia = real
  }
}

type PartItem = { id: string; title: string; position: number }

function lessonBackend(
  parts: () => PartItem[],
  routes: Record<string, Route> = {},
) {
  backend('TEACHER', {
    'GET teacher/courses/c1': () =>
      json({
        id: 'c1',
        title: 'Английский B1',
        instructionLanguage: 'ru',
        targetLanguage: null,
      }),
    'GET teacher/courses/c1/lessons': () =>
      json([
        { id: 'l1', title: 'Приветствия', position: 1 },
        { id: 'l2', title: 'На рынке', position: 2 },
      ]),
    'GET teacher/courses/c1/lessons/l1/parts': () => json(parts()),
    'GET teacher/courses/c1/lessons/l2/parts': () => json([]),
    // The parts hold no items unless a test says otherwise.
    'GET teacher/courses/c1/lessons/l1/parts/p1/items': () => json([]),
    'GET teacher/courses/c1/lessons/l1/parts/p2/items': () => json([]),
    ...routes,
  })
}

const lexicon = { id: 'p1', title: 'Лексика', position: 1 }
const dialogues = { id: 'p2', title: 'Диалоги', position: 2 }
const LESSON = '/teacher/courses/c1/lessons/l1'

test('[web-content-structure/R9-S15] The lesson page reads in Russian', async () => {
  const restore = installWideWindow()
  try {
    lessonBackend(() => [lexicon, dialogues])
    let view = open(LESSON, true)
    const outline = await screen.findByRole('list', { name: 'Части' })
    expect(ru.parts.listLabel).toBe('Части')
    expect(
      screen.getByRole('button', { name: 'Добавить часть' }).textContent,
    ).toBe('Добавить часть')
    for (const [label, name, word] of [
      ['Переименовать', 'Лексика', 'Переименовать'],
      ['Вверх', 'Диалоги', 'Вверх'],
      ['Вниз', 'Лексика', 'Вниз'],
      ['Удалить', 'Диалоги', 'Удалить'],
      ['Скрыть от учеников', 'Лексика', 'Скрыть от учеников'],
    ]) {
      expect(
        within(outline).getByRole('button', { name: `${label}: ${name}` })
          .textContent,
      ).toBe(word)
    }

    // the tree: «Курс», «Скрыть», a chevron per lesson, «Загрузка…» and the empty text
    const tree = screen.getByRole('navigation', { name: 'Уроки' })
    expect(within(tree).getByText('Английский B1')).toBeTruthy()
    expect(within(tree).getByRole('button', { name: 'Скрыть' })).toBeTruthy()
    fireEvent.click(
      within(tree).getByRole('button', { name: 'Показать части: На рынке' }),
    )
    expect(await within(tree).findByText('Частей пока нет.')).toBeTruthy()
    expect(ru.tree.loading).toBe('Загрузка…')
    expect(ru.tree.course).toBe('Курс')
    // each empty part reads «0 элементов», its empty text and «Добавить элемент»
    expect(
      await screen.findAllByText('0\u00a0элементов', {
        normalizer: (value) => value.trim(),
      }),
    ).toHaveLength(2)
    expect(
      screen.getAllByText(
        'Элементов пока нет. Добавьте первый элемент кнопкой ниже.',
      ),
    ).toHaveLength(2)
    expect(
      screen.getAllByRole('button', { name: 'Добавить элемент' }),
    ).toHaveLength(2)
    expectNoEnglish('lesson page')

    // the drawer below 80rem: «Показать уроки», its name «Уроки» and «Закрыть список уроков»
    fireEvent.click(within(tree).getByRole('button', { name: 'Скрыть' }))
    expect(screen.getByRole('button', { name: 'Показать уроки' })).toBeTruthy()
    expect(ru.tree.close).toBe('Закрыть список уроков')
    expect(ru.tree.label).toBe('Уроки')
    view.unmount()
    cleanup()

    // the empty list and the failed load
    lessonBackend(() => [])
    view = open(LESSON, true)
    expect(
      await screen.findByText(
        'Частей пока нет. Добавьте первую часть кнопкой ниже.',
      ),
    ).toBeTruthy()
    expectNoEnglish('lesson page, no parts')
    view.unmount()
    cleanup()

    lessonBackend(() => [], {
      'GET teacher/courses/c1/lessons/l1/parts': () =>
        problem(500, 'INTERNAL_ERROR'),
    })
    view = open(LESSON, true)
    const alerts = await screen.findAllByRole('alert')
    expect(alerts.map((alert) => alert.textContent).join(' ')).toContain(
      'Не удалось загрузить части.',
    )
    expectNoEnglish('lesson page, load failed')
    view.unmount()
    cleanup()

    // the lesson that is not there
    lessonBackend(() => [], {
      'GET teacher/courses/c1/lessons/l1/parts': () =>
        problem(404, 'NOT_FOUND'),
    })
    open(LESSON, true)
    expect(
      await screen.findByText(
        'Урок не найден. Вернитесь к курсу и выберите другой урок.',
      ),
    ).toBeTruthy()
    expect(screen.getByRole('link', { name: 'К курсу' })).toBeTruthy()
    expectNoEnglish('lesson page, not found')
    cleanup()

    // the drawer at 1024 px: its name «Уроки», «Закрыть список уроков» and «Загрузка…»
    installWideWindow(1024)
    let release: () => void = () => undefined
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    lessonBackend(() => [lexicon], {
      'GET teacher/courses/c1/lessons/l2/parts': async () => {
        await gate
        return json([])
      },
    })
    open(LESSON, true)
    fireEvent.click(
      await screen.findByRole('button', { name: 'Показать уроки' }),
    )
    const drawer = await screen.findByRole('dialog', { name: 'Уроки' })
    expect(
      within(drawer).getByRole('button', { name: 'Закрыть список уроков' }),
    ).toBeTruthy()
    fireEvent.click(
      within(drawer).getByRole('button', { name: 'Показать части: На рынке' }),
    )
    expect(await within(drawer).findByText('Загрузка…')).toBeTruthy()
    expectNoEnglish('lesson page, drawer')
    release()
  } finally {
    restore()
  }
})

test('[web-content-structure/R10-S11] The create dialog reads in Russian', async () => {
  const restore = installWideWindow()
  try {
    lessonBackend(() => [lexicon], {
      'POST teacher/courses/c1/lessons/l1/parts': () =>
        problem(409, 'PART_LIMIT_REACHED'),
    })
    open(LESSON, true)
    fireEvent.click(
      await screen.findByRole('button', { name: 'Добавить часть' }),
    )
    const dialog = await screen.findByRole('dialog', { name: 'Новая часть' })
    expect(within(dialog).getByLabelText('Название')).toBeTruthy()
    expect(within(dialog).getByRole('button', { name: 'Отмена' })).toBeTruthy()
    expectNoEnglish('create part dialog')
    type('Название', 'Диалоги')
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Создать часть' }),
    )
    expect(
      await within(dialog).findByText('Достигнут предел числа частей.'),
    ).toBeTruthy()
    expectNoEnglish('create part dialog, limit')
    expect(ru.parts.create.submitting).toBe('Создание…')
    expect(ru.parts.created).toBe('Часть «{{title}}» добавлена.')
  } finally {
    restore()
  }
})

test('[web-content-structure/R10-S11] A created part is announced in Russian', async () => {
  const restore = installWideWindow()
  try {
    const list = [lexicon]
    lessonBackend(() => list, {
      'POST teacher/courses/c1/lessons/l1/parts': () => {
        list.push(dialogues)
        return json(dialogues, 201)
      },
    })
    open(LESSON, true)
    fireEvent.click(
      await screen.findByRole('button', { name: 'Добавить часть' }),
    )
    await screen.findByRole('dialog', { name: 'Новая часть' })
    type('Название', 'Диалоги')
    fireEvent.click(screen.getByRole('button', { name: 'Создать часть' }))
    expect(await screen.findByText('Часть «Диалоги» добавлена.')).toBeTruthy()
    expectNoEnglish('part created')
  } finally {
    restore()
  }
})

test('[web-content-structure/R11-S13] The rename dialog and the move statuses read in Russian', async () => {
  const restore = installWideWindow()
  try {
    let list = [lexicon, dialogues, { id: 'p3', title: 'Тест', position: 3 }]
    lessonBackend(() => list, {
      'PATCH teacher/courses/c1/lessons/l1/parts/p1': () =>
        json({ ...lexicon, title: 'Слова' }),
      'PATCH teacher/courses/c1/lessons/l1/parts/p2/position': () => {
        list = [list[0], list[2], list[1]]
        return json({ ...dialogues, position: 3 })
      },
    })
    open(LESSON, true)
    await screen.findByRole('list', { name: 'Части' })
    fireEvent.click(
      screen.getByRole('button', { name: 'Переименовать: Лексика' }),
    )
    const dialog = await screen.findByRole('dialog', {
      name: 'Переименовать часть',
    })
    expect(within(dialog).getByLabelText('Название')).toBeTruthy()
    expect(
      within(dialog).getByRole('button', { name: 'Переименовать' }),
    ).toBeTruthy()
    expect(ru.parts.rename.submitting).toBe('Переименование…')
    expectNoEnglish('rename part dialog')
    type('Название', 'Слова')
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Переименовать' }),
    )
    expect(
      await screen.findByText('Часть переименована: «Слова».'),
    ).toBeTruthy()
    expectNoEnglish('part renamed')

    fireEvent.click(screen.getByRole('button', { name: 'Вниз: Диалоги' }))
    expect(
      await screen.findByText('Часть «Диалоги» перемещена на позицию 3 из 3.'),
    ).toBeTruthy()
    expectNoEnglish('part moved')
    expect(ru.parts.errors.gone).toBe('Этой части больше нет. Список обновлён.')
  } finally {
    restore()
  }
})

test('[web-content-structure/R12-S9] The delete dialog reads in Russian', async () => {
  const restore = installWideWindow()
  try {
    let list = [lexicon, dialogues]
    lessonBackend(() => list, {
      'DELETE teacher/courses/c1/lessons/l1/parts/p2': () => {
        list = [lexicon]
        return new Response(null, { status: 204 })
      },
    })
    open(LESSON, true)
    await screen.findByRole('list', { name: 'Части' })
    fireEvent.click(screen.getByRole('button', { name: 'Удалить: Диалоги' }))
    const dialog = await screen.findByRole('dialog', {
      name: 'Удалить «Диалоги»?',
    })
    expect(
      within(dialog).getByText(
        'Часть и всё её содержимое будут удалены. Это действие нельзя отменить.',
      ),
    ).toBeTruthy()
    expect(
      within(dialog).getByRole('button', { name: 'Оставить часть' }),
    ).toBeTruthy()
    expect(ru.parts.delete.confirming).toBe('Удаление…')
    expectNoEnglish('delete part dialog')
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Удалить часть' }),
    )
    expect(await screen.findByText('Часть «Диалоги» удалена.')).toBeTruthy()
    expectNoEnglish('part deleted')
  } finally {
    restore()
  }
})

// The lesson page with items in Russian: «Лексика» holds three theory items, the first with a
// 200-letter text and the second a 40-letter word. The answers are rewritten by `routes`.
const longRu = 'Я'.repeat(200)
const wordRu = 'ы'.repeat(40)

function theoryItem(id: string, text: string, position: number) {
  return {
    id,
    type: 'theory',
    title: null,
    payload: { text },
    position,
    version: 1,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  }
}

function itemsBackend(
  list: () => ReturnType<typeof theoryItem>[],
  routes: Record<string, Route> = {},
) {
  lessonBackend(() => [lexicon, dialogues], {
    'GET teacher/courses/c1/lessons/l1/parts/p1/items': () => json(list()),
    ...routes,
  })
}

const threeItems = () => [
  theoryItem('i1', longRu, 1),
  theoryItem('i2', wordRu, 2),
  theoryItem('i3', 'Привет, меня зовут Анна.', 3),
]

test('[web-content-items/R1-S27] The items of a part read in Russian: the list name, the rows, the count and the editor', async () => {
  const restore = installWideWindow()
  try {
    itemsBackend(threeItems)
    open(`${LESSON}?item=i2`, true)
    const list = await screen.findByRole('list', {
      name: 'Элементы части «Лексика»',
    })
    const rows = within(list).getAllByRole('button')
    expect(rows.map((row) => row.textContent)).toEqual([
      `Теория${longRu}`,
      `Теория${wordRu}`,
      'ТеорияПривет, меня зовут Анна.',
    ])
    expect(
      screen.getByRole('button', { name: `Теория, ${wordRu}` }),
    ).toBeTruthy()
    expect(rows[1].getAttribute('aria-current')).toBe('true')

    // the count has a no-break space and the Russian plural; an empty part reads «0 элементов»
    expect(await findExact('3 элемента')).toBeTruthy()
    expect(await findExact('0 элементов')).toBeTruthy()
    expect(
      screen.getByText(
        'Элементов пока нет. Добавьте первый элемент кнопкой ниже.',
      ),
    ).toBeTruthy()
    expect(
      screen.getAllByRole('button', { name: 'Добавить элемент' }),
    ).toHaveLength(2)

    // the editor pane: the region, the heading and the position line
    const editor = screen.getByRole('region', { name: 'Элемент' })
    expect(within(editor).getByRole('heading', { level: 2 }).textContent).toBe(
      'Теория',
    )
    expect(
      within(editor).getByText('Элемент 2 из 3 в части «Лексика»'),
    ).toBeTruthy()
    expectNoEnglish('items, selected')
    cleanup()

    // the prompt with nothing selected, and the load failure of one part
    itemsBackend(threeItems, {
      'GET teacher/courses/c1/lessons/l1/parts/p2/items': () =>
        problem(500, 'INTERNAL_ERROR'),
    })
    open(LESSON, true)
    expect(
      await screen.findByText(
        'Выберите элемент в списке, чтобы открыть его здесь.',
      ),
    ).toBeTruthy()
    expect(
      await screen.findByText('Не удалось загрузить элементы.'),
    ).toBeTruthy()
    expectNoEnglish('items, prompt and load failed')
  } finally {
    restore()
  }
})

test('[web-content-items/R2-S19] The picker reads «Добавить элемент», «Тип элемента», «Теория» and its limit banner in Russian', async () => {
  const restore = installWideWindow()
  try {
    itemsBackend(threeItems, {
      'POST teacher/courses/c1/lessons/l1/parts/p1/items': () =>
        problem(409, 'ITEM_LIMIT_REACHED'),
    })
    open(LESSON, true)
    const list = await screen.findByRole('list', {
      name: 'Элементы части «Лексика»',
    })
    const add = within(list.parentElement!).getByRole('button', {
      name: 'Добавить элемент',
    })
    fireEvent.click(add)
    const picker = await screen.findByRole('list', { name: 'Тип элемента' })
    const [entry, image, audio, video, link, embed, termList, gapFill] =
      within(picker).getAllByRole('button')
    const labelPictures = within(picker).getAllByRole('button')[17]
    expect(
      within(picker)
        .getByRole('list', { name: 'Порядок и соответствие' })
        .contains(labelPictures),
    ).toBe(true)
    expect(labelPictures.textContent).toContain('Подписи к картинкам')
    expect(labelPictures.textContent).toContain(
      'Ученик подписывает каждую картинку.',
    )
    const voiceRecording = within(picker).getAllByRole('button')[18]
    expect(
      within(picker)
        .getByRole('list', { name: 'Ответ записью' })
        .contains(voiceRecording),
    ).toBe(true)
    expect(voiceRecording.textContent).toContain('Запись голоса')
    expect(voiceRecording.textContent).toContain(
      'Ученик записывает ответ голосом.',
    )
    expect(
      within(picker).getByRole('list', { name: 'Материал' }).contains(entry),
    ).toBe(true)
    expect(
      within(picker).getByRole('list', { name: 'Материал' }).contains(video),
    ).toBe(true)
    expect(
      within(picker).getByRole('list', { name: 'Материал' }).contains(image),
    ).toBe(true)
    expect(image.textContent).toContain('Изображение')
    expect(image.textContent).toContain('Картинка с подписью.')
    expect(
      within(picker).getByRole('list', { name: 'Материал' }).contains(audio),
    ).toBe(true)
    expect(audio.textContent).toContain('Аудио')
    expect(audio.textContent).toContain('Запись для прослушивания')
    expect(video.textContent).toContain('Видео')
    expect(
      within(picker).getByRole('list', { name: 'Материал' }).contains(link),
    ).toBe(true)
    expect(link.textContent).toContain('Ссылка')
    expect(link.textContent).toContain('Ссылка на страницу другого сайта.')
    expect(
      within(picker).getByRole('list', { name: 'Материал' }).contains(embed),
    ).toBe(true)
    expect(embed.textContent).toContain('Вставка')
    expect(
      within(picker).getByRole('list', { name: 'Материал' }).contains(termList),
    ).toBe(true)
    expect(termList.textContent).toBe(
      'Список терминовТермины с определениями, которые ученик может добавить в словарь.',
    )
    expect(
      within(picker).getByRole('list', { name: 'Пропуски' }).contains(gapFill),
    ).toBe(true)
    expect(entry.textContent).toContain('Теория')
    expect(entry.textContent).toContain('Объяснение или текст для чтения.')
    expect(gapFill.textContent).toContain('Пропуски')
    expect(gapFill.textContent).toContain('Ученик вписывает пропущенные слова.')
    expectNoEnglish('picker')

    fireEvent.click(entry)
    const banner = await screen.findByRole('alert')
    expect(banner.textContent).toBe(
      'Достигнут предел числа элементов в этой части.',
    )
    expectNoEnglish('picker, limit')
    expect(ru.items.adding).toBe('Добавление…')
  } finally {
    restore()
  }
})

test('[web-content-items/R3-S24] The editor head, the delete dialog and the statuses read in Russian', async () => {
  const restore = installWideWindow()
  try {
    let items = threeItems()
    itemsBackend(() => items, {
      'PATCH teacher/courses/c1/lessons/l1/parts/p1/items/i2/position': () => {
        items = [
          { ...items[0], position: 1 },
          { ...items[2], position: 2 },
          { ...items[1], position: 3 },
        ]
        return json(items[2])
      },
      'DELETE teacher/courses/c1/lessons/l1/parts/p1/items/i2': () => {
        items = [items[0], items[1]]
        return new Response(null, { status: 204 })
      },
    })
    open(`${LESSON}?item=i2`, true)
    const editor = await screen.findByRole('region', { name: 'Элемент' })
    await within(editor).findByRole('heading', { level: 2 })
    for (const [name, word] of [
      ['Вверх: Теория', 'Вверх'],
      ['Вниз: Теория', 'Вниз'],
      ['Удалить: Теория', 'Удалить'],
    ]) {
      expect(within(editor).getByRole('button', { name }).textContent).toBe(
        word,
      )
    }
    expect(
      within(editor).getByText('Элемент 2 из 3 в части «Лексика»'),
    ).toBeTruthy()
    expectNoEnglish('editor head')

    fireEvent.click(
      within(editor).getByRole('button', { name: 'Вниз: Теория' }),
    )
    expect(
      await screen.findByText('Элемент перемещён на позицию 3 из 3.'),
    ).toBeTruthy()
    expectNoEnglish('item moved')

    fireEvent.click(
      within(editor).getByRole('button', { name: 'Удалить: Теория' }),
    )
    const dialog = await screen.findByRole('dialog', {
      name: 'Удалить «Теория»?',
    })
    expect(
      within(dialog).getByText(
        'Элемент будет удалён. Это действие нельзя отменить.',
      ),
    ).toBeTruthy()
    expect(
      within(dialog).getByText(/^Элемент \d из 3 в части «Лексика»$/),
    ).toBeTruthy()
    expect(
      within(dialog).getByRole('button', { name: 'Оставить элемент' }),
    ).toBeTruthy()
    expectNoEnglish('item delete dialog')
    expect(ru.items.delete.confirming).toBe('Удаление…')
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Удалить элемент' }),
    )
    expect(await screen.findByText('Элемент удалён.')).toBeTruthy()
    expectNoEnglish('item deleted')
  } finally {
    restore()
  }
})
