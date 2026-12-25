import { ReadableStream } from 'node:stream/web'

// The pool `vmForks` gives a test file only the globals of jsdom, which has no ReadableStream.
Object.assign(globalThis, { ReadableStream })
