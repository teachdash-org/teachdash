import { ReadableStream } from 'node:stream/web'

// The pool `vmForks` runs each test file in a VM context, which differs from a page in two ways.

// 1. It has only the globals of jsdom, and jsdom has no ReadableStream.
Object.assign(globalThis, { ReadableStream })

// 2. It has its own Error, SyntaxError and so on, while Node's fetch classes throw those of the
// outer context: without this, `instanceof SyntaxError` is false for a body that is not JSON.
const OuterFunction = Response.constructor as FunctionConstructor
const outer = OuterFunction('return globalThis')() as typeof globalThis
const shared = [
  'Error',
  'TypeError',
  'SyntaxError',
  'RangeError',
  'ArrayBuffer',
  'Uint8Array',
] as const
for (const name of shared) {
  const inner = globalThis[name]
  const outerType = outer[name]
  if (inner === outerType) continue
  Object.defineProperty(inner, Symbol.hasInstance, {
    configurable: true,
    value(this: unknown, value: unknown) {
      const own = Function.prototype[Symbol.hasInstance].call(this, value)
      // A subclass inherits this method; only the type itself also accepts the outer one.
      return own || (this === inner && value instanceof outerType)
    },
  })
}
