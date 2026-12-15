/**
 * Sending email through the site's mail server (the SMTP_* settings, shared with Keycloak). Kept apart from the reminder rules so tests can swap in
 * a sender that records what would have gone.
 *
 * @module
 */

import nodemailer, { type Transporter } from 'nodemailer'
import { env } from '../env.ts'

/** An email ready to send. */
export type Mail = {
  /** The address it goes to. */
  to: string
  /** The subject line, already free of line breaks. */
  subject: string
  /** The plain-text body. */
  text: string
  /** The HTML body, with every piece of untrusted text escaped. */
  html: string
  /** Extra headers, such as List-Unsubscribe. */
  headers: Record<string, string>
}

/** Sends one email, or throws. */
export type SendMail = (mail: Mail) => Promise<void>

/** Whether the site can send email: SMTP_HOST and SMTP_FROM are set. Reminders are offered only then. */
export function mailEnabled(): boolean {
  return !!env.SMTP_HOST && !!env.SMTP_FROM
}

let transport: Transporter | null = null

/** Sends through the site's mail server. STARTTLS is required when SMTP_STARTTLS is on, so a server that drops it gets no plain-text mail. */
export const sendMail: SendMail = async (mail) => {
  transport ??= nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_SSL,
    requireTLS: !env.SMTP_SSL && env.SMTP_STARTTLS,
    ignoreTLS: !env.SMTP_SSL && !env.SMTP_STARTTLS,
    auth: env.SMTP_AUTH && env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASSWORD ?? '' } : undefined,
    connectionTimeout: 15_000,
    socketTimeout: 30_000,
  })
  await transport.sendMail({ from: env.SMTP_FROM, to: mail.to, subject: mail.subject, text: mail.text, html: mail.html, headers: mail.headers })
}
