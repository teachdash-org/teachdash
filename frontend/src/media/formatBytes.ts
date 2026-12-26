const KB = 1024
const MB = 1048576
const GB = 1073741824

// A byte count as binary KB, MB or GB (the backend limits are binary), through
// `Intl.NumberFormat` so the unit follows the language, with a no-break space before it: at most one
// decimal, MB from 1 MB and GB from 1 GB.
export function formatBytes(bytes: number, language: string): string {
  // A small file is never "0 kB"; nothing used is.
  let value = bytes === 0 ? 0 : Math.max(1, Math.round(bytes / KB))
  let unit = 'kilobyte'
  if (bytes >= GB) {
    value = bytes / GB
    unit = 'gigabyte'
  } else if (bytes >= MB) {
    value = bytes / MB
    unit = 'megabyte'
  }
  // ICU separates the number and the unit with a plain space in `ru`; the design code wants U+00A0.
  return new Intl.NumberFormat(language, {
    style: 'unit',
    unit,
    maximumFractionDigits: unit === 'kilobyte' ? 0 : 1,
    useGrouping: false,
  })
    .format(value)
    .replace(/\s/g, '\u00a0')
}
