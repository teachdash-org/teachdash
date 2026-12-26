import react from '@vitejs/plugin-react'
import type { Plugin } from 'vite'
import { defineConfig } from 'vitest/config'
import { readPort } from './stack-env.ts'

// Unit tests only: they read a one-letter Russian word followed by a plain space,
// while the shipped copy has U+00A0 there (web-client R15-S5, checked on the raw file).
const plainRussianSpaces: Plugin = {
  name: 'plain-russian-spaces',
  enforce: 'pre',
  transform(code, id) {
    if (!id.endsWith('/src/i18n/ru.json')) return
    const bundle: unknown = JSON.parse(code, (_key, value: unknown) =>
      typeof value === 'string'
        ? value.replace(
            /(?<![\p{L}\p{N}_-])(\p{Script=Cyrillic})\u00a0/gu,
            '$1 ',
          )
        : value,
    )
    return { code: JSON.stringify(bundle), map: null }
  },
}

export default defineConfig({
  plugins: [react(), ...(process.env.VITEST ? [plainRussianSpaces] : [])],
  build: {
    // KaTeX fonts are never inlined: the policy has no `font-src data:` (web-client R8).
    // Every other file keeps the default rule (inline under 4096 bytes).
    assetsInlineLimit: (file) =>
      /\.(woff2?|ttf)$/.test(file) ? false : undefined,
  },
  server: {
    port: 5173,
    proxy: {
      '^/api/': `http://localhost:${readPort('TEACHDASH_BACKEND_PORT', 8080)}`,
    },
  },
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}'],
    // One worker process serves many files, each in its own VM context: half the processor
    // time of a new process per file.
    pool: 'vmForks',
    // A full run loads the machine: tests near Vitest's 5 s default then fail by chance.
    testTimeout: 15_000,
    setupFiles: ['vitest-vm-setup.ts', 'src/test-setup.ts'],
    // Dates in tests must not depend on the machine's zone; CI already runs in UTC.
    env: { TZ: 'UTC' },
  },
})
