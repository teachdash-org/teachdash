import { useCallback, useRef, useState } from 'react'

// A yes or no that rows of a page report: `rows` holds those that say yes, `any` whether one
// does.
export function useRowFlags() {
  const rows = useRef(new Set<string>())
  const [any, setAny] = useState(false)
  const onFlag = useCallback((itemId: string, flag: boolean) => {
    if (flag) rows.current.add(itemId)
    else rows.current.delete(itemId)
    setAny(rows.current.size > 0)
  }, [])
  return { rows, any, onFlag }
}
