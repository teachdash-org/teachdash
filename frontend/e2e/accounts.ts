import { resolve } from 'node:path'
import {
  expect,
  test,
  type APIRequestContext,
  type Locator,
  type Page,
  type PlaywrightWorkerArgs,
} from '@playwright/test'
import en from '../src/i18n/en.json' with { type: 'json' }
import ru from '../src/i18n/ru.json' with { type: 'json' }
import { ACCEPT } from '../src/api/headers'
import { parseEnvFile, repoRoot } from '../stack-env.ts'

const REQUIRED = ['ADMIN_EMAIL', 'ADMIN_PASSWORD', 'ADMIN_NAME'] as const

/**
 * Admin credentials the way compose resolves them: the environment first, then a root
 * `.env`, then `infra/dev.env`.
 */
export function adminCredentials() {
  const sources = [
    process.env,
    parseEnvFile(resolve(repoRoot, '.env')),
    parseEnvFile(resolve(repoRoot, 'infra/dev.env')),
  ]
  const value = (name: string) =>
    sources.map((source) => source[name]).find((v) => v) ?? ''
  const missing = REQUIRED.filter((name) => !value(name))
  if (missing.length > 0) {
    throw new Error(
      `E2E needs the admin account the stack was started with, but ${missing.join(', ')} ` +
        'is not set. Set it in the environment, in a root .env or in infra/dev.env.',
    )
  }
  return {
    email: value('ADMIN_EMAIL'),
    password: value('ADMIN_PASSWORD'),
    name: value('ADMIN_NAME'),
  }
}

export async function csrfHeaders(request: APIRequestContext) {
  await request.get('/api/me')
  const token = (await request.storageState()).cookies.find(
    (cookie) => cookie.name === 'XSRF-TOKEN',
  )?.value
  expect(token, 'the backend sets the XSRF-TOKEN cookie').toBeTruthy()
  return { Accept: ACCEPT, 'X-XSRF-TOKEN': token! }
}

let counter = 0

/** Logs the request context in as the admin; a page's `request` shares its cookies. */
export async function loginAsAdmin(request: APIRequestContext) {
  const admin = adminCredentials()
  const headers = await csrfHeaders(request)
  const login = await request.post('/api/auth/login', {
    headers,
    data: { email: admin.email, password: admin.password },
  })
  expect(
    login.status(),
    'the admin login (check ADMIN_EMAIL/ADMIN_PASSWORD)',
  ).toBe(200)
}

/** Logs in as the admin and creates a teacher with an email no earlier run used. */
export async function createTeacher(
  request: APIRequestContext,
  name = 'E2E Teacher',
  timeZone = 'UTC',
) {
  await loginAsAdmin(request)
  // The session id changes at login, so the CSRF token may too.
  const afterLogin = await csrfHeaders(request)
  const email = `e2e-${Date.now()}-${counter++}-${Math.random().toString(36).slice(2, 8)}@example.com`
  const created = await request.post('/api/admin/teachers', {
    headers: afterLogin,
    data: { name, email, timeZone, nativeLanguage: 'en' },
  })
  expect(created.status(), 'creating a teacher').toBe(201)
  const { setPasswordLink } = (await created.json()) as {
    setPasswordLink: string
  }
  expect(
    setPasswordLink.includes('token='),
    'the set-password link has a token',
  ).toBe(true)
  return { name, email, setPasswordLink }
}

/** The link has the application's base URL; tests open it on the stack under test. */
/**
 * Answers the set-password page's link check as usable, so that a made-up token shows the
 * form. The submit still goes to the backend.
 */
export async function usableLink(page: Page) {
  await page.route('**/api/password-links/check', (route) =>
    route.fulfill({ status: 204 }),
  )
}

// The body of a paged list route: every item on one page.
export function pageOf(items: unknown[]) {
  return { items, total: items.length }
}

export function linkPath(setPasswordLink: string) {
  const url = new URL(setPasswordLink)
  return url.pathname + url.search + url.hash
}

/**
 * Fills a field and checks that it holds exactly `value`, filling it again while it does
 * not. On phone-safari a fill is sometimes lost (the field stays empty; the cause is
 * unproven). Bounded at 10 s; each re-fill (each attempt after the first) is recorded as a
 * test annotation and one stdout line naming the project, the test and the field, so no
 * re-fill is silent. Call it only while a test runs (test body, `beforeEach` or a
 * test-scoped fixture): it reads `test.info()`.
 */
export async function fillChecked(locator: Locator, value: string) {
  const info = test.info()
  const field = locator.toString()
  let attempt = 0
  await expect(async () => {
    attempt += 1
    if (attempt > 1) {
      info.annotations.push({ type: 'fillChecked re-fill', description: field })
      console.log(
        `[fillChecked] re-fill: ${info.project.name} | ${info.title} | ${field}`,
      )
    }
    await locator.fill(value)
    await expect(locator).toHaveValue(value, { timeout: 1000 })
  }).toPass({ timeout: 10_000 })
}

/**
 * Fills the login form. On phone-safari a fill is sometimes lost and the submit then goes
 * nowhere (the cause is unproven), so each value goes through `fillChecked`.
 */
export async function fillLoginForm(
  page: Page,
  email: string,
  password: string,
  labels: { email: string; password: string } = en.login,
) {
  const emailField = page.getByLabel(labels.email)
  await expect(emailField).toBeVisible()
  await fillChecked(emailField, email)
  await expect(emailField).toHaveValue(email)
  const passwordField = page.getByLabel(labels.password, { exact: true })
  await fillChecked(passwordField, password)
  await expect(passwordField).toHaveValue(password)
}

/** The key that moves focus to the next control: plain Tab moves none in WebKit on macOS. */
export function tabKey(browserName: string) {
  return browserName === 'webkit' && process.platform === 'darwin'
    ? 'Alt+Tab'
    : 'Tab'
}

/** Logs in through the login page with an account's credentials and waits for `cabinet`. */
export async function loginInUi(
  page: Page,
  account: { email: string; password: string },
  cabinet: RegExp,
) {
  await page.goto('/login')
  await fillLoginForm(page, account.email, account.password)
  await page.getByRole('button', { name: en.login.submit }).click()
  await expect(page).toHaveURL(cabinet)
}

/** Logs in as the admin through the login page and waits for the admin cabinet. */
export async function loginAsAdminInUi(page: Page) {
  const admin = adminCredentials()
  await page.goto('/login')
  await fillLoginForm(page, admin.email, admin.password)
  await page.getByRole('button', { name: en.login.submit }).click()
  await expect(page).toHaveURL(/\/admin$/)
}

/**
 * Creates a teacher with the given name, gives them a password through the API (the
 * token of the set-password link) and logs in through the login page, ending on the
 * Courses page. Returns the teacher's email and the password for later steps.
 */
export async function createTeacherAndLoginInUi(
  page: Page,
  playwright: PlaywrightWorkerArgs['playwright'],
  baseURL: string | undefined,
  name: string,
  password = 'teacher-pass-1',
  timeZone = 'UTC',
) {
  const admin = await playwright.request.newContext({ baseURL })
  const teacher = await createTeacher(admin, name, timeZone)
  await admin.dispose()
  const token = new URLSearchParams(
    new URL(teacher.setPasswordLink).hash.slice(1),
  ).get('token')
  expect(token, 'the set-password link has a token').toBeTruthy()
  // A separate anonymous context, so the page's own cookies stay clean.
  const anonymous = await playwright.request.newContext({ baseURL })
  const set = await anonymous.post('/api/password-links', {
    headers: await csrfHeaders(anonymous),
    data: { token, password },
  })
  expect(set.status(), 'setting the password with the link').toBe(200)
  await anonymous.dispose()

  await page.goto('/login')
  await fillLoginForm(page, teacher.email, password)
  await page.getByRole('button', { name: en.login.submit }).click()
  await expect(page).toHaveURL(/\/teacher$/)
  return { email: teacher.email, password }
}

type Playwright = PlaywrightWorkerArgs['playwright']

function tokenOf(link: string) {
  const token = new URLSearchParams(new URL(link).hash.slice(1)).get('token')
  expect(token, 'the link has a token').toBeTruthy()
  return token!
}

/** Sets the password of an account with the token of its set-password link. */
async function setPasswordWithLink(
  playwright: Playwright,
  baseURL: string | undefined,
  setPasswordLink: string,
  password: string,
) {
  const anonymous = await playwright.request.newContext({ baseURL })
  const set = await anonymous.post('/api/password-links', {
    headers: await csrfHeaders(anonymous),
    data: { token: tokenOf(setPasswordLink), password },
  })
  expect(set.status(), 'setting the password with the link').toBe(200)
  await anonymous.dispose()
}

/** A request context logged in as the given teacher or student; the caller disposes it. */
export async function loginContext(
  playwright: Playwright,
  baseURL: string | undefined,
  email: string,
  password: string,
) {
  const context = await playwright.request.newContext({ baseURL })
  const login = await context.post('/api/auth/login', {
    headers: await csrfHeaders(context),
    data: { email, password },
  })
  expect(login.status(), 'the login').toBe(200)
  return context
}

/**
 * A teacher with a password and an active join link, made through the API. Returns the
 * credentials, the link (a full URL; open `joinLinkPath`) and its token.
 */
export async function createTeacherWithJoinLink(
  playwright: Playwright,
  baseURL: string | undefined,
  name = 'E2E Teacher',
  password = 'teacher-pass-1',
) {
  const admin = await playwright.request.newContext({ baseURL })
  const teacher = await createTeacher(admin, name)
  await admin.dispose()
  await setPasswordWithLink(
    playwright,
    baseURL,
    teacher.setPasswordLink,
    password,
  )
  const context = await loginContext(
    playwright,
    baseURL,
    teacher.email,
    password,
  )
  const created = await context.post('/api/teacher/join-link', {
    headers: await csrfHeaders(context),
  })
  expect(created.status(), 'creating the join link').toBe(200)
  const { link } = (await created.json()) as { link: string }
  await context.dispose()
  return {
    name,
    email: teacher.email,
    password,
    link,
    token: tokenOf(link),
    joinLinkPath: linkPath(link),
  }
}

/**
 * A student with a password. By default the student is in the teacher's list; with
 * `withTeacher: false` the teacher removes them, so the account has no teacher.
 */
export async function createStudent(
  playwright: Playwright,
  baseURL: string | undefined,
  teacher: { email: string; password: string },
  options: { name?: string; password?: string; withTeacher?: boolean } = {},
) {
  const { name = 'E2E Student', password = 'student-pass-1' } = options
  const context = await loginContext(
    playwright,
    baseURL,
    teacher.email,
    teacher.password,
  )
  const email = `e2e-student-${Date.now()}-${counter++}-${Math.random().toString(36).slice(2, 8)}@example.com`
  const created = await context.post('/api/teacher/students', {
    headers: await csrfHeaders(context),
    data: { name, email, timeZone: 'UTC', nativeLanguage: 'en' },
  })
  expect(created.status(), 'adding a student').toBe(201)
  const { id, setPasswordLink } = (await created.json()) as {
    id: string
    setPasswordLink: string
  }
  await setPasswordWithLink(playwright, baseURL, setPasswordLink, password)
  if (options.withTeacher === false) {
    const removed = await context.delete(`/api/teacher/students/${id}`, {
      headers: await csrfHeaders(context),
    })
    expect(removed.status(), 'removing the student').toBe(204)
  }
  await context.dispose()
  return { name, email, password }
}

async function openProfileMenu(page: Page) {
  await page
    .getByRole('button', {
      name: new RegExp(`^(${en.header.profile}|${ru.header.profile})$`),
    })
    .click()
  return page.getByRole('menu')
}

export async function goToProfile(page: Page) {
  const menu = await openProfileMenu(page)
  await menu
    .getByRole('menuitem', {
      name: new RegExp(`^(${en.header.profile}|${ru.header.profile})$`),
    })
    .click()
  // the startup "Loading" page has its own <main>; the heading proves the real page
  const heading = page.getByRole('heading', {
    name: new RegExp(`^(${en.profile.title}|${ru.profile.title})$`),
  })
  await expect(heading).toBeVisible()
  // the page focuses its h1 after it is visible: wait, or that lands during the next action
  await expect(heading).toBeFocused()
}

export async function logOut(page: Page) {
  const menu = await openProfileMenu(page)
  await menu.getByRole('menuitem', { name: en.header.logout }).click()
}

export async function chooseLanguage(page: Page, code: 'en' | 'ru') {
  const menu = await openProfileMenu(page)
  await menu
    .getByRole('menuitemradio', {
      name: code === 'ru' ? 'Русский' : 'English',
    })
    .click()
}

export async function expectUserName(page: Page, name: string | RegExp) {
  const menu = await openProfileMenu(page)
  await expect(menu.getByText(name)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(menu).toBeHidden()
}
