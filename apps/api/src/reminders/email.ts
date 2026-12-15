/**
 * The reminder email: one a day at most, listing every deadline due a reminder, grouped by roadmap. Step and roadmap titles are written by editors,
 * so they are untrusted: escaped in the HTML, and stripped of line breaks in the subject.
 *
 * @module
 */

import type { DueItem } from './due.ts'
import type { Mail } from './mail.ts'

/** One roadmap's part of the email. */
export type DigestRoadmap = {
  /** The roadmap's title. */
  title: string
  /** Its page. */
  url: string
  /** The link that turns off reminders for it. */
  unsubscribeUrl: string
  /** Its deadlines, soonest first. */
  items: DueItem[]
}

/** Everything the email says. */
export type Digest = {
  /** The address. */
  to: string
  /** What the person asked to be called; may be empty. */
  name: string
  /** The roadmaps with deadlines, in the order to show them. */
  roadmaps: DigestRoadmap[]
  /** The link that turns off every reminder, used for one-click unsubscribe. */
  unsubscribeAllUrl: string
  /** The one-click address mail clients POST to (RFC 8058). */
  oneClickUrl: string
  /** The profile page, where reminder days and the time zone are changed. */
  settingsUrl: string
}

const escapeHtml = (s: string): string => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
// Control characters and line breaks would end a header line, or make a plain-text line look like something else.
const oneLine = (s: string, max: number): string => {
  const flat = s.replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, ' ').replace(/\s+/g, ' ').trim()
  return flat.length > max ? `${flat.slice(0, max - 1).trimEnd()}…` : flat
}

/** A date as people read it: "Monday, 1 March 2027". Deadlines have no time of day, so the date is formatted as it is, in UTC. */
export function longDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number]
  return new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(y, m - 1, d)))
}

/** How near a deadline is: "today", "tomorrow", "in 3 days". */
export function whenText(daysLeft: number): string {
  return daysLeft === 0 ? 'today' : daysLeft === 1 ? 'tomorrow' : `in ${daysLeft} days`
}

/** The email for a digest. */
export function digestMail(d: Digest): Mail {
  const all = d.roadmaps.flatMap((r) => r.items)
  const first = all[0]
  const subject = all.length === 1 && first ? `Due ${whenText(first.daysLeft)}: ${oneLine(first.title, 100)}` : `${all.length} deadlines coming up`
  const greeting = d.name.trim() ? `Hi ${oneLine(d.name, 80)},` : 'Hi,'

  const text = [
    greeting,
    '',
    all.length === 1 ? 'A deadline is coming up:' : 'These deadlines are coming up:',
    ...d.roadmaps.flatMap((r) => ['', `${oneLine(r.title, 200)}  ${r.url}`, ...r.items.map((i) => `  - ${oneLine(i.title, 200)}: ${longDate(i.date)} (${whenText(i.daysLeft)})`)]),
    '',
    '--',
    `You get these because you asked for reminders. Change when they come: ${d.settingsUrl}`,
    ...d.roadmaps.map((r) => `Stop reminders for ${oneLine(r.title, 120)}: ${r.unsubscribeUrl}`),
    ...(d.roadmaps.length > 1 ? [`Stop all reminders: ${d.unsubscribeAllUrl}`] : []),
  ].join('\n')

  const html = `<!doctype html><html><body style="font-family:system-ui,sans-serif;color:#18181b;line-height:1.5">
<p>${escapeHtml(greeting)}</p>
<p>${all.length === 1 ? 'A deadline is coming up:' : 'These deadlines are coming up:'}</p>
${d.roadmaps
  .map(
    (r) => `<h3 style="margin:20px 0 6px"><a href="${escapeHtml(r.url)}" style="color:#18181b">${escapeHtml(oneLine(r.title, 200))}</a></h3>
<ul style="margin:0;padding-left:20px">${r.items.map((i) => `<li><strong>${escapeHtml(oneLine(i.title, 200))}</strong>: ${escapeHtml(longDate(i.date))} (${whenText(i.daysLeft)})</li>`).join('')}</ul>`,
  )
  .join('\n')}
<hr style="border:none;border-top:1px solid #e4e4e7;margin:24px 0 12px">
<p style="font-size:13px;color:#52525b">You get these because you asked for reminders. <a href="${escapeHtml(d.settingsUrl)}">Change when they come</a>.<br>
${d.roadmaps.map((r) => `<a href="${escapeHtml(r.unsubscribeUrl)}">Stop reminders for ${escapeHtml(oneLine(r.title, 120))}</a>`).join(' · ')}${d.roadmaps.length > 1 ? ` · <a href="${escapeHtml(d.unsubscribeAllUrl)}">Stop all reminders</a>` : ''}</p>
</body></html>`

  return {
    to: d.to,
    subject,
    text,
    html,
    headers: { 'List-Unsubscribe': `<${d.oneClickUrl}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click', 'Auto-Submitted': 'auto-generated' },
  }
}
