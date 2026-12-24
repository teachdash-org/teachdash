import { createServer, request as forward } from 'node:http'
import type { AddressInfo } from 'node:net'
import { expect, test, type Page, type Request } from '@playwright/test'
import { csrf } from './itemSetup'
import { settle } from './layout'
import { lessonUrl, seedStudent } from './studentSetup'

// TEMPORARY probe of issue #1060, to be run on Linux CI and then deleted: what the server side
// of each media request really saw, next to what Playwright reports for it.

// eslint-disable-next-line no-empty-pattern
test.beforeEach(({}, testInfo) => {
  test.skip(testInfo.project.name !== 'phone-safari', 'phone-safari only')
})

const head = Buffer.from([0x49, 0x44, 0x33, 3, 0, 0, 0, 0, 0, 0])
const frame = Buffer.alloc(417)
frame.set([0xff, 0xfb, 0x90, 0x00])
const files = {
  stub: Buffer.concat([head, Buffer.alloc(54)]),
  playable: Buffer.concat([head, ...Array<Buffer>(40).fill(frame)]),
}

// Forwards everything to the app unchanged and records the media requests.
async function startProxy(target: URL, started: () => number) {
  const seen: string[] = []
  const server = createServer((incoming, outgoing) => {
    const media = /^\/api\/media\//.test(incoming.url ?? '')
    let status: number | undefined
    let sent = 0
    const tag = `#${seen.length + 1}`
    if (media) {
      seen.push(
        `${tag} ${started()}ms ${incoming.method} range=${incoming.headers.range ?? null}`,
      )
    }
    const upstream = forward(
      {
        host: target.hostname,
        port: target.port,
        method: incoming.method,
        path: incoming.url,
        headers: incoming.headers,
      },
      (answer) => {
        status = answer.statusCode
        if (!media && incoming.url?.startsWith('/api/') && status! >= 400) {
          console.log(`proxy: ${incoming.method} ${incoming.url} -> ${status}`)
        }
        if (media) answer.on('data', (chunk: Buffer) => (sent += chunk.length))
        outgoing.writeHead(status!, answer.rawHeaders)
        answer.pipe(outgoing)
      },
    )
    upstream.on('error', () => outgoing.destroy())
    incoming.pipe(upstream)
    outgoing.on('close', () => {
      if (media) {
        seen.push(
          `${tag} ${started()}ms closed upstreamStatus=${status} bytes=${sent} clientClosedEarly=${!outgoing.writableFinished}`,
        )
      }
      upstream.destroy()
    })
  })
  await new Promise<void>((resolve) => server.listen(0, 'localhost', resolve))
  return {
    origin: `http://localhost:${(server.address() as AddressInfo).port}`,
    seen,
    close: () => {
      server.closeAllConnections()
      server.close()
    },
  }
}

// Some calls never settle for a response that has no answer behind it.
const soon = <T>(value: Promise<T>) =>
  Promise.race([
    value.catch((error: Error) => `threw ${error.message}`),
    new Promise<string>((resolve) =>
      setTimeout(() => resolve('not settled in 1s'), 1000),
    ),
  ])

async function probe(
  page: Page,
  playwright: Parameters<typeof seedStudent>[1],
  baseURL: string | undefined,
  label: string,
  buffer: Buffer,
  proxied: boolean,
) {
  let id = ''
  const seed = await seedStudent(page, playwright, baseURL, [
    {
      title: 'Greetings',
      open: true,
      parts: [
        {
          title: 'Warm-up',
          items: [
            {
              type: 'audio',
              payload: async (teacher: Page) => {
                const response = await teacher.request.post(
                  '/api/teacher/media',
                  {
                    headers: await csrf(teacher),
                    multipart: {
                      file: {
                        name: 'clip.mp3',
                        mimeType: 'audio/mpeg',
                        buffer,
                      },
                    },
                  },
                )
                expect(response.status()).toBe(201)
                id = ((await response.json()) as { id: string }).id
                return { mediaId: id }
              },
            },
          ],
        },
      ],
    },
  ])

  const begun = Date.now()
  const started = () => Date.now() - begun
  const proxy = proxied ? await startProxy(new URL(baseURL!), started) : null
  const mine = (request: Request) =>
    new URL(request.url()).pathname === `/api/media/${id}`
  const requests: Request[] = []
  const name = (request: Request) => {
    if (!requests.includes(request)) requests.push(request)
    return `R${requests.indexOf(request) + 1}`
  }
  const events: string[] = []
  const responses: Parameters<Parameters<typeof page.on<'response'>>[1]>[0][] =
    []
  page.on('request', (request) => {
    if (mine(request)) {
      events.push(`${started()}ms request ${name(request)}`)
    }
  })
  page.on('response', (response) => {
    const request = response.request()
    if (mine(request)) {
      responses.push(response)
      events.push(
        `${started()}ms response ${name(request)} status=${response.status()}`,
      )
    }
  })
  for (const event of ['requestfinished', 'requestfailed'] as const) {
    page.on(event, (request) => {
      if (mine(request)) {
        events.push(
          `${started()}ms ${event} ${name(request)} ${request.failure()?.errorText ?? ''}`,
        )
      }
    })
  }

  try {
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.goto(`${proxy?.origin ?? ''}${lessonUrl(seed)}`)
    await expect(page.locator('main audio')).toHaveAttribute(
      'src',
      `/api/media/${id}`,
    )
    await settle(page)
    await expect.poll(() => responses.length).toBeGreaterThan(0)
    // Time for a cancelled or a late range request to be reported.
    await page.waitForTimeout(2000)

    const lines = [`==== ${label}`]
    lines.push(...(proxy?.seen.map((line) => `proxy ${line}`) ?? []))
    lines.push(...events.map((line) => `event ${line}`))
    for (const response of responses) {
      const request = response.request()
      lines.push(
        `response ${name(request)} ${JSON.stringify({
          status: response.status(),
          statusText: response.statusText(),
          method: request.method(),
          requestHeaders: await soon(request.allHeaders()),
          headers: response.headers(),
          serverAddr: await soon(response.serverAddr()),
          timing: request.timing(),
          fromServiceWorker: response.fromServiceWorker(),
          resourceType: request.resourceType(),
          failure: request.failure()?.errorText ?? null,
        })}`,
      )
    }
    lines.push(
      `player ${JSON.stringify(
        await page.locator('main audio').evaluate((node: HTMLAudioElement) => ({
          readyState: node.readyState,
          networkState: node.networkState,
          error: node.error && `${node.error.code} ${node.error.message}`,
          duration: node.duration,
        })),
      )}`,
    )
    console.log(lines.join('\n'))
  } finally {
    proxy?.close()
  }
}

for (const [file, buffer] of Object.entries(files)) {
  for (const [way, proxied, runs] of [
    ['proxy', true, 5],
    ['direct', false, 3],
  ] as const) {
    for (let run = 1; run <= runs; run++) {
      const label = `probe ${file} ${way} ${run}`
      test(label, async ({ page, playwright, baseURL }) => {
        await probe(page, playwright, baseURL, label, buffer, proxied)
      })
    }
  }
}
