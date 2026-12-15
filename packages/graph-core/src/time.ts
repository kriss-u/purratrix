/**
 * Days in a person's own time zone. Every deadline in a roadmap is a calendar date with no time of day, so a time zone decides only which day is
 * "today" for someone (and so whether a deadline is tomorrow or already past) and when in their day a reminder goes out. Plain `Intl`, no library:
 * Node and every browser carry the IANA zone database.
 *
 * @module
 */

/** Whether a name is an IANA time zone this runtime knows, such as `Europe/London` or `UTC`. */
export function isTimeZone(name: string): boolean {
  if (!name || name.length > 64) return false
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: name })
    return true
  } catch {
    return false
  }
}

// Building a formatter is slow next to using one, and the reminder job asks about the same few zones for every person.
const formatters = new Map<string, Intl.DateTimeFormat>()
const formatter = (zone: string): Intl.DateTimeFormat => {
  let f = formatters.get(zone)
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' })
    formatters.set(zone, f)
  }
  return f
}

const parts = (instant: Date, zone: string): Record<string, string> => Object.fromEntries(formatter(zone).formatToParts(instant).map((p) => [p.type, p.value]))

/** The calendar date at an instant in a time zone, as an ISO date (`2027-03-01`). */
export function localDate(instant: Date, zone: string): string {
  const p = parts(instant, zone)
  return `${p.year!.padStart(4, '0')}-${p.month}-${p.day}`
}

/** The hour of the day (0 to 23) at an instant in a time zone. */
export function localHour(instant: Date, zone: string): number {
  return Number(parts(instant, zone).hour) % 24
}

/** Whole days from one ISO date to another: 1 from today to tomorrow, negative when `to` is earlier. Dates have no time of day, so DST plays no part. */
export function daysUntil(from: string, to: string): number {
  const day = (iso: string) => {
    const [y, m, d] = iso.split('-').map(Number) as [number, number, number]
    return Date.UTC(y, m - 1, d) / 86_400_000
  }
  return Math.round(day(to) - day(from))
}
