// The first id after `goneId` in `order` that is still there, else the nearest one before it.
export function nextSurviving(
  order: readonly string[],
  goneId: string,
  isPresent: (id: string) => boolean,
): string | undefined {
  const at = order.indexOf(goneId)
  if (at < 0) return undefined
  return (
    order.slice(at + 1).find(isPresent) ??
    order.slice(0, at).reverse().find(isPresent)
  )
}
