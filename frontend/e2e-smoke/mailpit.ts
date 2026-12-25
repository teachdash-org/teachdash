import { expect, type APIRequestContext } from '@playwright/test'
import { readPort } from '../stack-env.ts'

const api = () =>
  `http://localhost:${readPort('TEACHDASH_MAIL_UI_PORT', 8025)}/api/v1`

/** Waits for the mail to `to` with this subject in Mailpit and returns its plain text. */
export async function waitForMail(
  request: APIRequestContext,
  { to, subject }: { to: string; subject: string },
) {
  let id: string | undefined
  await expect
    .poll(
      async () => {
        const search = await request.get(`${api()}/search`, {
          params: { query: `to:${to}` },
        })
        expect(search.status(), 'the Mailpit search').toBe(200)
        const { messages } = (await search.json()) as {
          messages: { ID: string; Subject: string }[]
        }
        id = messages.find((message) => message.Subject === subject)?.ID
        return id
      },
      {
        message: `the mail "${subject}" to ${to}`,
        intervals: [500],
        timeout: 30_000,
      },
    )
    .toBeTruthy()
  const message = await request.get(`${api()}/message/${id}`)
  expect(message.status(), 'reading the mail').toBe(200)
  return ((await message.json()) as { Text: string }).Text
}

/**
 * The one link of a mail text: on the application's origin, at `path`, alone on its line.
 * The braces come first, so that a broken placeholder fails with that reason.
 */
export function linkIn(
  text: string,
  baseURL: string | undefined,
  path: string,
) {
  expect(text, 'no placeholder is left in the mail').not.toMatch(/[{}]/)
  const links = text.match(/https?:\/\/\S+/g) ?? []
  expect(links, 'the mail holds exactly one link').toHaveLength(1)
  const link = links[0]!
  expect(text.split(/\r?\n/), 'the link is alone on its line').toContain(link)
  const url = new URL(link)
  expect(url.origin, "the link's origin").toBe(new URL(baseURL!).origin)
  expect(url.pathname, "the link's path").toBe(path)
  return link
}
