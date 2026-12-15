/**
 * A minimal iCalendar (RFC 5545) writer for the calendar feed: all-day events only, since deadlines have no time of day, which also keeps time zones
 * out of the file. Text is escaped and long lines folded as the RFC asks; titles are editors' untrusted text, so nothing in them can end a line or
 * start a property of its own.
 *
 * @module
 */

/** One all-day event. */
export type CalendarEvent = {
  /** Stays the same for the same deadline, so a calendar updates the event when its date moves instead of adding another. */
  uid: string
  /** The day, as an ISO date. */
  date: string
  /** The event's title. */
  summary: string
  /** Longer text. */
  description: string
  /** A page to open. */
  url: string
}

/** What the calendar is called, and when it was made. */
export type CalendarMeta = {
  /** The calendar's name in the person's calendar app. */
  name: string
  /** The time the file was made, for each event's DTSTAMP. */
  now: Date
}

/** Escapes a TEXT value (RFC 5545 3.3.11): backslashes, semicolons, commas and line breaks; other control characters are dropped. */
export function escapeText(s: string): string {
  return s
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r\n|\r|\n|\u2028|\u2029/g, '\\n')
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '')
}

/** Folds a content line at 75 octets (RFC 5545 3.1), never inside a UTF-8 character. */
export function fold(line: string): string {
  const out: string[] = []
  let cur = ''
  let bytes = 0
  for (const ch of line) {
    const n = Buffer.byteLength(ch)
    // Continuation lines start with a space, which counts towards their 75.
    if (bytes + n > 75) {
      out.push(cur)
      cur = ' '
      bytes = 1
    }
    cur += ch
    bytes += n
  }
  out.push(cur)
  return out.join('\r\n')
}

const day = (iso: string) => iso.replaceAll('-', '')
const nextDay = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number]
  return new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10).replaceAll('-', '')
}
const stamp = (t: Date) => t.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')

/** The whole calendar file, with CRLF line ends. */
export function calendarFile(meta: CalendarMeta, events: CalendarEvent[]): string {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Purratrix//Deadlines//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeText(meta.name)}`,
    // Calendar apps poll a subscribed feed; asking for every few hours keeps moved dates current without hammering the server.
    'REFRESH-INTERVAL;VALUE=DURATION:PT6H',
    'X-PUBLISHED-TTL:PT6H',
    ...events.flatMap((e) => [
      'BEGIN:VEVENT',
      `UID:${escapeText(e.uid)}`,
      `DTSTAMP:${stamp(meta.now)}`,
      `DTSTART;VALUE=DATE:${day(e.date)}`,
      `DTEND;VALUE=DATE:${nextDay(e.date)}`,
      `SUMMARY:${escapeText(e.summary)}`,
      `DESCRIPTION:${escapeText(e.description)}`,
      `URL:${e.url}`,
      'TRANSP:TRANSPARENT',
      'END:VEVENT',
    ]),
    'END:VCALENDAR',
  ]
  return lines.map(fold).join('\r\n') + '\r\n'
}
