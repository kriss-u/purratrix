/**
 * What the request log may say. Addresses that carry a secret (a calendar feed's token, an unsubscribe token) are logged with it taken out, so
 * reading the logs gives no one a way into someone's deadlines or reminders.
 *
 * @module
 */

/** The URL with secrets in its path or query replaced by `[redacted]`. */
export function scrubUrl(url: string): string {
  return url.replace(/^\/calendar\/[^/?#]+/, '/calendar/[redacted]').replace(/([?&](?:t|token)=)[^&#]*/g, '$1[redacted]')
}
