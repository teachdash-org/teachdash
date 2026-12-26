import { useCallback, useEffect, useRef, useState } from 'react'
import { getImportLimits, type ImportLimits } from '../api/imports'

// The upload limits and the used amounts. A failed read keeps the last values; only the
// newest read counts.
export function useImportLimits() {
  const [limits, setLimits] = useState<ImportLimits>()
  const [failed, setFailed] = useState(false)
  const seq = useRef(0)
  const mounted = useRef(false)

  // Resolves with the values read, or undefined for a failed or outdated read.
  const reload = useCallback(async () => {
    // A write that answered after the page was left asks for nothing.
    if (!mounted.current) return undefined
    const own = ++seq.current
    try {
      const read = await getImportLimits()
      if (!mounted.current || own !== seq.current) return undefined
      setLimits(read)
      setFailed(false)
      return read
    } catch {
      if (mounted.current && own === seq.current) setFailed(true)
      return undefined
    }
  }, [])

  useEffect(() => {
    mounted.current = true
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial fetch
    void reload()
    return () => {
      // An answer that comes after the page was left is dropped.
      mounted.current = false
    }
  }, [reload])

  return { limits, failed: failed && limits === undefined, reload }
}
