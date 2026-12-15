---
title: Deadline reminders
---

# Deadline reminders

Readers can ask to be emailed before the deadlines on a roadmap, and can subscribe to their deadlines in their own calendar. Reminders cover the same deadlines the reader's own page shows:
- **Term dates:** dates that come from the roadmap's term.
- **A step's own date.**
- **Dates that depend on the person:** for example "within two years of starting", once they have said when they started, or six months after a step they finished.

Steps that aren't for them are left out, and so are steps they marked done or skipped.

## How it works for a reader

- **Turning it on.** On a roadmap's page, a signed-in reader turns on **Email me before deadlines**. It is off until they do, and it is per roadmap.
- **When emails go out.** Under **Settings → Dates** they choose how far ahead reminders come. The default is two weeks, three days and one day before; they can also pick a month, a week, or the day itself.
  - The email goes out once their own day reaches `REMINDER_HOUR` (8:00 by default) in their time zone.
  - Their time zone comes from their browser the first time they open the site, and they can change it in Settings.
- **What an email holds.** It lists every deadline that is due a reminder that day, across all their roadmaps. There is at most one email a day.
- **No repeats.** Each deadline is reminded once at each reminder day. If a deadline moves to another date, its reminders start again for the new date.
- **Catching up.** If the job didn't run for a few days, a deadline gets one line for the nearest reminder day, not one for each day it missed.
- **Stopping.** Every email has a link that stops reminders for each roadmap, and one for all of them. The link opens a page that asks first, because mail scanners open links. Mail apps with an **Unsubscribe** button use one-click unsubscribe (RFC 8058), which needs no page at all.

## Calendar feed

Under **Settings → Dates → Calendar**, a signed-in person can get a private calendar address. Google Calendar, Outlook and Apple Calendar can subscribe to it ("from URL" or "by subscription").

- **What it holds:** every deadline the person is to meet on every roadmap they follow, as all-day events. These are the same deadlines their pages show:
  - steps that aren't for them, and steps they marked done or skipped, are left out;
  - dates that depend on the person appear once they've given them.
- **Staying current:** each step keeps the same event, so when a date moves, the event moves. Calendar apps check every few hours.
- **No setup:** the feed needs no mail server.

The address is the only key to the feed, because calendar apps can't sign in:
- It holds 32 random bytes, and only their SHA-256 is stored, so it is shown once, when made.
- **Make a new address** retires the old one, and **Turn off** removes it.
- The API takes the token out of its request logs, and allows 60 requests a minute per client.

## Setting it up

Reminders use the mail server that Keycloak already sends sign-in emails through. Production requires one anyway. Reminders are offered as soon as `SMTP_HOST` and `SMTP_FROM` are set for the API. `docker-compose.prod.yml` passes the same `SMTP_*` settings to the API and to Keycloak, so there is nothing more to do.

| Setting | Default | What it does |
| --- | --- | --- |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_FROM` | none, `587`, none | The mail server, and the From address. |
| `SMTP_AUTH`, `SMTP_USER`, `SMTP_PASSWORD` | `true`, none, none | Sign in to the mail server. |
| `SMTP_STARTTLS`, `SMTP_SSL` | `true`, `false` | STARTTLS is required when on, so mail is never sent in the clear by accident. Use `SMTP_SSL=true` for port 465. |
| `REMINDER_HOUR` | `8` | The hour of each person's own day from which their email goes out. |
| `SITE_TIME_ZONE` | `UTC` | The time zone of anyone who hasn't chosen one. |

The job runs every hour, a few minutes past, inside the API process. If several API processes run, one job an hour still runs, in only one of them.

### In development

Mailpit catches every email. Its SMTP port is published on `127.0.0.1:1025`; recreate it once with `docker compose up -d mailpit` if your container is older. In `.env`:

```sh
SMTP_HOST=localhost
SMTP_PORT=1025
SMTP_FROM=purratrix@localhost
SMTP_AUTH=false
SMTP_STARTTLS=false
```

Read the emails at http://localhost:8025. To send today's reminders without waiting for the hour, run this from `apps/api`:

```sh
node --input-type=module -e "const { runReminders } = await import('./src/reminders/job.ts'); const { sendMail } = await import('./src/reminders/mail.ts'); console.log(await runReminders(sendMail)); process.exit(0)"
```

## Security and privacy

- **Unsubscribe links.**
  - Every email gets new random tokens (32 bytes), and only their SHA-256 is stored. A copy of the database turns off no one's reminders, and links in older emails keep working for 180 days.
  - A link can only turn reminders off, so it needs no sign-in. It gives the same answer whether its token is known or not.
  - The page sends no referrer, so the token isn't passed on to another site.
- **Rate limit.** The one-click address allows 30 requests a minute.
- **Untrusted text.** Step and roadmap titles are written by editors and treated as untrusted. They are escaped in the HTML, and line breaks are taken out of the subject and the text.
- **Recipients.** Emails go only to the address the identity provider gave for the account. A disabled account gets none, and neither does someone who can no longer open the roadmap.
- **Delivery.** Nothing is recorded as sent until the mail server accepts the email. If it refuses, the next hour tries again. Records of what was sent are removed 60 days after the deadline's date.
- **Logs.** Addresses that carry a secret, the calendar feed and the unsubscribe links, are logged with the secret taken out.
- **Personal data.** Nothing about the person is stored beyond their time zone, their reminder days and which roadmaps they want reminders for.
