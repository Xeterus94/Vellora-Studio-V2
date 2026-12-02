const currency = new Intl.NumberFormat('ro-RO', { style: 'currency', currency: 'RON', maximumFractionDigits: 0 })
const compact = new Intl.NumberFormat('ro-RO', {
  style: 'currency',
  currency: 'RON',
  notation: 'compact',
  maximumFractionDigits: 1,
})

export const money = (value: number) => currency.format(value)
export const moneyCompact = (value: number) => compact.format(value)

/** SQLite stores UTC timestamps without a zone suffix. */
export function parseTs(value: string | number | null | undefined): number | null {
  if (value === null || value === undefined || value === '') return null
  if (typeof value === 'number') return value
  const normalized = value.includes('T') ? value : value.replace(' ', 'T')
  const ms = Date.parse(normalized.endsWith('Z') ? normalized : `${normalized}Z`)
  return Number.isFinite(ms) ? ms : null
}

export function relativeTime(value: string | number | null | undefined, now = Date.now()): string {
  const ts = parseTs(value)
  if (ts === null) return 'niciodată'
  const diff = now - ts
  const minutes = Math.round(diff / 60_000)
  if (Math.abs(minutes) < 1) return 'acum'
  if (Math.abs(minutes) < 60) return minutes > 0 ? `acum ${minutes} min` : `peste ${-minutes} min`
  const hours = Math.round(minutes / 60)
  if (Math.abs(hours) < 24) return hours > 0 ? `acum ${hours} h` : `peste ${-hours} h`
  const days = Math.round(hours / 24)
  if (Math.abs(days) < 7) return days > 0 ? `acum ${days} z` : `peste ${-days} z`
  return new Date(ts).toLocaleDateString('ro-RO', { day: 'numeric', month: 'short' })
}

export function shortDate(value: string | number | null | undefined): string {
  const ts = parseTs(value)
  if (ts === null) return '—'
  return new Date(ts).toLocaleDateString('ro-RO', { day: 'numeric', month: 'short' })
}

export function longDate(value: string | number | null | undefined): string {
  const ts = parseTs(value)
  if (ts === null) return '—'
  return new Date(ts).toLocaleDateString('ro-RO', { day: 'numeric', month: 'short', year: 'numeric' })
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('')
}

export function projectLabel(value: string | null | undefined): string {
  if (!value) return '—'
  return value
}
