// The answer of a request the server never answers: like `fetch`, it rejects with the
// signal's reason when the signal aborts.
export const unanswered = (signal: AbortSignal | null | undefined) =>
  new Promise<Response>((_resolve, reject) => {
    signal?.addEventListener('abort', () => reject(signal.reason))
  })
