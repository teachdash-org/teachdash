import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react'
import { BrowserRouter } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import '../i18n'
import { App } from '../App'
import { apiRequest } from '../api/client'
import en from '../i18n/en.json'

const fetchMock = vi.fn()

function problem(status: number, code: string) {
  return new Response(JSON.stringify({ status, code }), {
    status,
    headers: { 'Content-Type': 'application/problem+json' },
  })
}

function userResponse(role: string) {
  return new Response(
    JSON.stringify({
      id: '1',
      name: 'Anna Smith',
      email: 'a@example.com',
      role,
      timeZone: 'UTC',
    }),
    { status: 200, headers: { 'Content-Type': 'application/json' } },
  )
}

// Test-only stand-in for a cabinet page that sends a request through the API client.
function SendRequest() {
  return (
    <button onClick={() => void apiRequest('lessons').catch(() => undefined)}>
      send request
    </button>
  )
}

// Logged in as `startAs` until a request answers 401, then the login accepts `loginAs`.
function backend(startAs: string, loginAs: string) {
  let sessionEnded = false
  fetchMock.mockImplementation((url: string) => {
    if (url === '/api/me') {
      return Promise.resolve(
        sessionEnded ? problem(401, 'UNAUTHENTICATED') : userResponse(startAs),
      )
    }
    if (url === '/api/auth/login') {
      return Promise.resolve(userResponse(loginAs))
    }
    if (url === '/api/student/courses')
      return Promise.resolve(Response.json([]))
    if (url === '/api/teacher/courses?page=0&size=100')
      return Promise.resolve(Response.json({ items: [], total: 0 }))
    if (url === '/api/teacher/live-sessions/current')
      return Promise.resolve(new Response(null, { status: 204 }))
    sessionEnded = true
    return Promise.resolve(problem(401, 'UNAUTHENTICATED'))
  })
}

function open(path: string) {
  window.history.pushState({}, '', path)
  return render(
    <BrowserRouter>
      <App />
      <SendRequest />
    </BrowserRouter>,
  )
}

async function endSession() {
  fireEvent.click(await screen.findByRole('button', { name: 'send request' }))
  await screen.findByText(en.login.sessionEnded)
}

async function logIn() {
  fireEvent.change(screen.getByLabelText(en.login.email), {
    target: { value: 'a@example.com' },
  })
  fireEvent.change(screen.getByLabelText(en.login.password), {
    target: { value: 'secret-pass' },
  })
  fireEvent.click(screen.getByRole('button', { name: en.login.submit }))
}

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  cleanup()
  fetchMock.mockReset()
  vi.unstubAllGlobals()
})

test('[web-auth/R6-S1] Session end sends the user to login', async () => {
  // given
  backend('TEACHER', 'TEACHER')
  open('/teacher')
  await screen.findByRole('heading', { name: en.rail.courses })

  // when
  await endSession()

  // then
  expect(screen.getByRole('heading', { name: en.login.title })).toBeTruthy()
  expect(window.location.pathname).toBe('/login')
})

test('[web-auth/R6-S2] After logging in again the user returns to the page', async () => {
  // given
  backend('TEACHER', 'TEACHER')
  open('/teacher?x=1')
  await screen.findByRole('heading', { name: en.rail.courses })
  await endSession()

  // when
  await logIn()

  // then
  expect(
    await screen.findByRole('heading', { name: en.rail.courses }),
  ).toBeTruthy()
  expect(window.location.pathname + window.location.search).toBe('/teacher?x=1')
})

test('[web-auth/R6-S3] A page of another role is not restored', async () => {
  // given
  backend('TEACHER', 'STUDENT')
  open('/teacher')
  await screen.findByRole('heading', { name: en.rail.courses })
  await endSession()

  // when
  await logIn()

  // then
  expect(
    await screen.findByRole('heading', { name: en.cabinet.student }),
  ).toBeTruthy()
  expect(window.location.pathname).toBe('/student')
})

test('[web-auth/R6-S4] After a reload the return is not kept', async () => {
  // given
  backend('TEACHER', 'TEACHER')
  const first = open('/teacher?x=1')
  await screen.findByRole('heading', { name: en.rail.courses })
  await endSession()

  // when the page is reloaded: a fresh app on the current address
  first.unmount()
  open(window.location.pathname)
  await screen.findByLabelText(en.login.email)
  expect(screen.queryByText(en.login.sessionEnded)).toBeNull()
  await logIn()

  // then
  expect(
    await screen.findByRole('heading', { name: en.rail.courses }),
  ).toBeTruthy()
  expect(window.location.pathname + window.location.search).toBe('/teacher')
  expect(screen.queryByText(en.login.sessionEnded)).toBeNull()
})

test('[web-content-structure/R9-S7] A 401 on a request of the lesson page ends the session', async () => {
  for (const failing of ['lessons', 'parts']) {
    // given a teacher on the lesson page whose one request answers 401
    let sessionEnded = false
    fetchMock.mockImplementation((url: string) => {
      const path = url.replace('/api/', '')
      if (path === 'me') {
        return Promise.resolve(
          sessionEnded
            ? problem(401, 'UNAUTHENTICATED')
            : userResponse('TEACHER'),
        )
      }
      if (
        (failing === 'lessons' && path === 'teacher/courses/c1/lessons') ||
        (failing === 'parts' && path === 'teacher/courses/c1/lessons/l1/parts')
      ) {
        sessionEnded = true
        return Promise.resolve(problem(401, 'UNAUTHENTICATED'))
      }
      if (path === 'teacher/courses/c1/lessons') {
        return Promise.resolve(
          Response.json([{ id: 'l1', title: 'Greetings', position: 1 }]),
        )
      }
      if (path === 'teacher/courses/c1/lessons/l1/parts') {
        return Promise.resolve(Response.json([]))
      }
      return Promise.resolve(
        Response.json({
          id: 'c1',
          title: 'English B1',
          instructionLanguage: 'en',
        }),
      )
    })

    // when the page loads
    const view = open('/teacher/courses/c1/lessons/l1')

    // then the session-ended flow runs and the login page is shown
    await screen.findByText(en.login.sessionEnded)
    expect(
      screen.getByRole('heading', { name: en.login.title }),
      failing,
    ).toBeTruthy()
    expect(window.location.pathname, failing).toBe('/login')
    view.unmount()
    cleanup()
  }
})

test('[web-content-items/R1-S28] A 401 on the items request of a part ends the session', async () => {
  // given a teacher on the lesson page whose items request of one part answers 401
  let sessionEnded = false
  fetchMock.mockImplementation((url: string) => {
    const path = url.replace('/api/', '')
    if (path === 'me') {
      return Promise.resolve(
        sessionEnded
          ? problem(401, 'UNAUTHENTICATED')
          : userResponse('TEACHER'),
      )
    }
    if (path === 'teacher/courses/c1/lessons/l1/parts/p1/items') {
      sessionEnded = true
      return Promise.resolve(problem(401, 'UNAUTHENTICATED'))
    }
    if (path === 'teacher/courses/c1/lessons') {
      return Promise.resolve(
        Response.json([{ id: 'l1', title: 'Greetings', position: 1 }]),
      )
    }
    if (path === 'teacher/courses/c1/lessons/l1/parts') {
      return Promise.resolve(
        Response.json([{ id: 'p1', title: 'Vocabulary', position: 1 }]),
      )
    }
    return Promise.resolve(
      Response.json({
        id: 'c1',
        title: 'English B1',
        instructionLanguage: 'en',
      }),
    )
  })

  // when the page loads
  const view = open('/teacher/courses/c1/lessons/l1')

  // then the session-ended flow runs and the login page is shown
  await screen.findByText(en.login.sessionEnded)
  expect(screen.getByRole('heading', { name: en.login.title })).toBeTruthy()
  expect(window.location.pathname).toBe('/login')
  view.unmount()
  cleanup()
})

test('[web-content-structure/R9-S7] A 401 on a part action or the reload after it ends the session', async () => {
  const actions = [
    'create',
    'rename',
    'move',
    'delete',
    'reload',
    'reloadAfterDelete',
  ]
  for (const failing of actions) {
    // given a teacher on the lesson page whose one request answers 401
    let sessionEnded = false
    let listCalls = 0
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      const path = url.replace('/api/', '')
      const method = init?.method ?? 'GET'
      if (path === 'me') {
        return Promise.resolve(
          sessionEnded
            ? problem(401, 'UNAUTHENTICATED')
            : userResponse('TEACHER'),
        )
      }
      const part = { id: 'p1', title: 'Vocabulary', position: 1 }
      const second = { id: 'p2', title: 'Quiz', position: 2 }
      const partsPath = 'teacher/courses/c1/lessons/l1/parts'
      const key = `${method} ${path}`
      const answers401: Record<string, string> = {
        create: `POST ${partsPath}`,
        rename: `PATCH ${partsPath}/p1`,
        move: `PATCH ${partsPath}/p1/position`,
        delete: `DELETE ${partsPath}/p1`,
      }
      if (key === answers401[failing]) {
        sessionEnded = true
        return Promise.resolve(problem(401, 'UNAUTHENTICATED'))
      }
      if (key.startsWith(`GET ${partsPath}/`) && key.endsWith('/items')) {
        return Promise.resolve(Response.json([]))
      }
      if (key === `GET ${partsPath}`) {
        listCalls++
        if (
          (failing === 'reload' || failing === 'reloadAfterDelete') &&
          listCalls > 1
        ) {
          sessionEnded = true
          return Promise.resolve(problem(401, 'UNAUTHENTICATED'))
        }
        return Promise.resolve(Response.json([part, second]))
      }
      if (key === `DELETE ${partsPath}/p1`) {
        return Promise.resolve(new Response(null, { status: 204 }))
      }
      if (key === `PATCH ${partsPath}/p1/position`) {
        return Promise.resolve(Response.json({ ...part, position: 2 }))
      }
      if (path === 'teacher/courses/c1/lessons') {
        return Promise.resolve(
          Response.json([{ id: 'l1', title: 'Greetings', position: 1 }]),
        )
      }
      return Promise.resolve(
        Response.json({
          id: 'c1',
          title: 'English B1',
          instructionLanguage: 'en',
        }),
      )
    })
    const view = open('/teacher/courses/c1/lessons/l1')
    await screen.findByRole('list', { name: en.parts.listLabel })

    // when the teacher acts
    if (failing === 'create') {
      fireEvent.click(screen.getByRole('button', { name: en.parts.add }))
      fireEvent.change(screen.getByLabelText(en.parts.create.titleLabel), {
        target: { value: 'Homework' },
      })
      fireEvent.click(
        screen.getByRole('button', { name: en.parts.create.submit }),
      )
    } else if (failing === 'rename') {
      fireEvent.click(
        screen.getByRole('button', { name: 'Rename: Vocabulary' }),
      )
      fireEvent.click(
        screen.getByRole('button', { name: en.parts.rename.submit }),
      )
    } else if (failing === 'delete' || failing === 'reloadAfterDelete') {
      fireEvent.click(
        screen.getByRole('button', { name: 'Delete: Vocabulary' }),
      )
      fireEvent.click(
        screen.getByRole('button', { name: en.parts.delete.confirm }),
      )
    } else {
      fireEvent.click(screen.getByRole('button', { name: 'Down: Vocabulary' }))
    }

    // then the session-ended flow runs and the login page is shown
    await screen.findByText(en.login.sessionEnded)
    expect(window.location.pathname, failing).toBe('/login')
    view.unmount()
    cleanup()
  }
})

test('[web-content-items/R2-S18] A 401 on the create of an item ends the session', async () => {
  // given a teacher on the lesson page with the picker open, whose create answers 401
  let sessionEnded = false
  const posts: string[] = []
  fetchMock.mockImplementation((url: string, init?: RequestInit) => {
    const path = url.replace('/api/', '')
    if (path === 'me') {
      return Promise.resolve(
        sessionEnded
          ? problem(401, 'UNAUTHENTICATED')
          : userResponse('TEACHER'),
      )
    }
    if (path === 'teacher/courses/c1/lessons/l1/parts/p1/items') {
      if (init?.method === 'POST') {
        posts.push(path)
        sessionEnded = true
        return Promise.resolve(problem(401, 'UNAUTHENTICATED'))
      }
      return Promise.resolve(Response.json([]))
    }
    if (path === 'teacher/courses/c1/lessons') {
      return Promise.resolve(
        Response.json([{ id: 'l1', title: 'Greetings', position: 1 }]),
      )
    }
    if (path === 'teacher/courses/c1/lessons/l1/parts') {
      return Promise.resolve(
        Response.json([{ id: 'p1', title: 'Vocabulary', position: 1 }]),
      )
    }
    return Promise.resolve(
      Response.json({
        id: 'c1',
        title: 'English B1',
        instructionLanguage: 'en',
      }),
    )
  })
  // jsdom has no scrollIntoView
  Element.prototype.scrollIntoView = vi.fn()
  const view = open('/teacher/courses/c1/lessons/l1')
  fireEvent.click(await screen.findByRole('button', { name: en.items.add }))

  // when the teacher picks Theory
  fireEvent.click(
    within(
      screen.getByRole('list', { name: en.items.picker.label }),
    ).getAllByRole('button')[0],
  )

  // then the session-ended flow runs and the login page is shown
  await screen.findByText(en.login.sessionEnded)
  expect(posts).toHaveLength(1)
  expect(screen.getByRole('heading', { name: en.login.title })).toBeTruthy()
  expect(window.location.pathname).toBe('/login')
  view.unmount()
  cleanup()
})

test('[web-content-items/R3-S25] A 401 on a move, a delete or the list request after one ends the session', async () => {
  const runs = ['move', 'delete', 'reloadAfterMove', 'reloadAfterDelete']
  for (const failing of runs) {
    // given a teacher on the editor view of an item, whose one request answers 401
    let sessionEnded = false
    let listCalls = 0
    const itemsPath = 'teacher/courses/c1/lessons/l1/parts/p1/items'
    const row = (id: string, position: number) => ({
      id,
      type: 'theory',
      title: null,
      payload: { text: `Item ${position}` },
      position,
      version: 1,
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    })
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      const path = url.replace('/api/', '')
      const key = `${init?.method ?? 'GET'} ${path}`
      if (path === 'me') {
        return Promise.resolve(
          sessionEnded
            ? problem(401, 'UNAUTHENTICATED')
            : userResponse('TEACHER'),
        )
      }
      if (
        (failing === 'move' && key === `PATCH ${itemsPath}/i1/position`) ||
        (failing === 'delete' && key === `DELETE ${itemsPath}/i1`)
      ) {
        sessionEnded = true
        return Promise.resolve(problem(401, 'UNAUTHENTICATED'))
      }
      if (key === `PATCH ${itemsPath}/i1/position`) {
        return Promise.resolve(Response.json(row('i1', 2)))
      }
      if (key === `DELETE ${itemsPath}/i1`) {
        return Promise.resolve(new Response(null, { status: 204 }))
      }
      if (key === `GET ${itemsPath}`) {
        listCalls++
        if (listCalls > 1 && failing.startsWith('reload')) {
          sessionEnded = true
          return Promise.resolve(problem(401, 'UNAUTHENTICATED'))
        }
        return Promise.resolve(Response.json([row('i1', 1), row('i2', 2)]))
      }
      if (path === 'teacher/courses/c1/lessons') {
        return Promise.resolve(
          Response.json([{ id: 'l1', title: 'Greetings', position: 1 }]),
        )
      }
      if (path === 'teacher/courses/c1/lessons/l1/parts') {
        return Promise.resolve(
          Response.json([{ id: 'p1', title: 'Vocabulary', position: 1 }]),
        )
      }
      return Promise.resolve(
        Response.json({
          id: 'c1',
          title: 'English B1',
          instructionLanguage: 'en',
        }),
      )
    })
    Element.prototype.scrollIntoView = vi.fn()
    const view = open('/teacher/courses/c1/lessons/l1?item=i1')
    await screen.findByRole('heading', { level: 2, name: 'Theory' })

    // when the teacher moves or deletes the item
    if (failing.endsWith('Delete') || failing === 'delete') {
      fireEvent.click(screen.getByRole('button', { name: 'Delete: Theory' }))
      fireEvent.click(
        screen.getByRole('button', { name: en.items.delete.confirm }),
      )
    } else {
      fireEvent.click(screen.getByRole('button', { name: 'Down: Theory' }))
    }

    // then the session-ended flow runs and the login page is shown
    await screen.findByText(en.login.sessionEnded)
    expect(window.location.pathname, failing).toBe('/login')
    view.unmount()
    cleanup()
  }
})

test('[web-content-items/R8-S21] A 401 on a Save or on the list request after a conflict ends the session', async () => {
  for (const failing of ['save', 'listAfterConflict']) {
    // given a teacher with unsaved changes in an item, whose Save answers 401, or 409 with the
    // list request after it answering 401
    let sessionEnded = false
    let listCalls = 0
    const itemsPath = 'teacher/courses/c1/lessons/l1/parts/p1/items'
    const row = {
      id: 'i1',
      type: 'theory',
      title: null,
      payload: { text: 'Hello' },
      position: 1,
      version: 1,
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    }
    const patches: string[] = []
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      const path = url.replace('/api/', '')
      const key = `${init?.method ?? 'GET'} ${path}`
      if (path === 'me') {
        return Promise.resolve(
          sessionEnded
            ? problem(401, 'UNAUTHENTICATED')
            : userResponse('TEACHER'),
        )
      }
      if (key === `PATCH ${itemsPath}/i1`) {
        patches.push(key)
        if (failing === 'save') {
          sessionEnded = true
          return Promise.resolve(problem(401, 'UNAUTHENTICATED'))
        }
        return Promise.resolve(problem(409, 'VERSION_CONFLICT'))
      }
      if (key === `GET ${itemsPath}`) {
        listCalls++
        if (listCalls > 1) {
          sessionEnded = true
          return Promise.resolve(problem(401, 'UNAUTHENTICATED'))
        }
        return Promise.resolve(Response.json([row]))
      }
      if (path === 'teacher/courses/c1/lessons') {
        return Promise.resolve(
          Response.json([{ id: 'l1', title: 'Greetings', position: 1 }]),
        )
      }
      if (path === 'teacher/courses/c1/lessons/l1/parts') {
        return Promise.resolve(
          Response.json([{ id: 'p1', title: 'Vocabulary', position: 1 }]),
        )
      }
      return Promise.resolve(
        Response.json({
          id: 'c1',
          title: 'English B1',
          instructionLanguage: 'en',
        }),
      )
    })
    Element.prototype.scrollIntoView = vi.fn()
    const view = open('/teacher/courses/c1/lessons/l1?item=i1')
    const text = await screen.findByRole('textbox', {
      name: en.items.theory.textLabel,
    })
    fireEvent.change(text, { target: { value: 'Hello!' } })

    // when the teacher presses "Save"
    fireEvent.click(screen.getByRole('button', { name: en.items.editor.save }))

    // then the session-ended flow runs and the login page is shown
    await screen.findByText(en.login.sessionEnded)
    expect(window.location.pathname, failing).toBe('/login')
    expect(screen.getByRole('heading', { name: en.login.title })).toBeTruthy()
    expect(patches, failing).toHaveLength(1)
    expect(listCalls, failing).toBe(failing === 'save' ? 1 : 2)
    view.unmount()
    cleanup()
  }
})

// A teacher whose "send request" request is held until `answer401`; every other request
// answers normally, also after the next login. `list` is the answer of every list.
function heldBackend(list: unknown = { items: [], total: 0 }) {
  let answer: (response: Response) => void = () => undefined
  fetchMock.mockImplementation((url: string) => {
    if (url === '/api/me' || url === '/api/auth/login') {
      return Promise.resolve(userResponse('TEACHER'))
    }
    if (url === '/api/lessons') {
      return new Promise<Response>((resolve) => {
        answer = resolve
      })
    }
    return Promise.resolve(Response.json(list))
  })
  return { answer401: () => answer(problem(401, 'UNAUTHENTICATED')) }
}

test('[web-auth/R6-S6] The remembered page is the one that sent the request', async () => {
  // given a held request sent on the Students page, and the teacher on the profile page
  const backend = heldBackend()
  open('/teacher/students')
  fireEvent.click(await screen.findByRole('button', { name: 'send request' }))
  act(() => {
    window.history.pushState({}, '', '/profile')
    window.dispatchEvent(new PopStateEvent('popstate'))
  })

  // when
  backend.answer401()
  await screen.findByText(en.login.sessionEnded)
  await logIn()

  // then
  await screen.findByRole('heading', { name: en.rail.students })
  expect(window.location.pathname + window.location.search).toBe(
    '/teacher/students',
  )
})

test('[web-auth/R6-S6] A sending page whose query string changed is restored with the latest one', async () => {
  // given a held request sent on page 1, and the address then replaced by page 2, which
  // exists: a row and 21 students
  const backend = heldBackend({
    items: [
      {
        id: '10',
        name: 'Boris Ivanov',
        email: 'boris@example.com',
        timeZone: 'Europe/Berlin',
        active: true,
        nativeLanguage: 'en',
      },
    ],
    total: 21,
  })
  open('/teacher/students?page=1')
  fireEvent.click(await screen.findByRole('button', { name: 'send request' }))
  act(() => {
    window.history.replaceState({}, '', '/teacher/students?page=2')
    window.dispatchEvent(new PopStateEvent('popstate'))
  })

  // when
  backend.answer401()
  await screen.findByText(en.login.sessionEnded)
  await logIn()

  // then, once the restored page has its list
  await screen.findByRole('heading', { name: en.rail.students })
  await screen.findByText('Boris Ivanov')
  expect(window.location.pathname + window.location.search).toBe(
    '/teacher/students?page=2',
  )
})
