# Yuumi Art

Premium one-page website with Supabase-backed booking.

## Supabase env

Create `.env.local` and keep secrets out of git:

```bash
NEXT_PUBLIC_SUPABASE_URL=...
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=...
SUPABASE_SECRET_KEY=...
ADMIN_EMAIL_ALLOWLIST=adriana@example.com
RESEND_API_KEY=...
BOOKING_ADMIN_EMAIL=adriana@example.com
BOOKING_FROM_EMAIL=Yuumi Art <booking@yourdomain.com>
NEXT_PUBLIC_SITE_URL=https://yourdomain.com
```

Legacy fallback names still work during migration:

```bash
NEXT_PUBLIC_SUPABASE_ANON_KEY=...
SUPABASE_SERVICE_ROLE_KEY=...
```

`SUPABASE_SECRET_KEY` is server-only. Never expose it to browser code or prefix it with `NEXT_PUBLIC_`.

Run all SQL migrations in `supabase/migrations/`, including:

- booking system
- `replace_weekly_availability` RPC
- restricted RPC permissions
- `booking_inquiries`
- `booking_inquiries` `service_role` grant
- required customer email / optional phone adjustment

Create Adriana's admin user in Supabase Auth. Mark the account as admin in Supabase Auth user metadata:

```json
{
  "app_metadata": {
    "role": "admin"
  }
}
```

Alternatively set `ADMIN_EMAIL_ALLOWLIST` as a comma-separated fallback. A valid Supabase login is not enough for admin access.

## Booking

Public booking flow:

Professional makeup:

`USLUGA → DATUM → VREME → PODACI → POTVRDA`

Professional makeup creates a real timed booking in `bookings`. Pending and confirmed bookings reserve their interval. Rejected and cancelled bookings release it. Server routes recompute duration and availability before insert; PostgreSQL exclusion constraint prevents overlapping active bookings.

Education services:

`USLUGA → PODACI → POTVRDA`

Education services create `booking_inquiries`. Inquiries do not block appointment availability and do not participate in overlap logic. Course scheduling is agreed with Adriana afterwards.

Booking email notifications are sent server-side with Resend. `RESEND_API_KEY`, `BOOKING_ADMIN_EMAIL` and `BOOKING_FROM_EMAIL` must stay server-only and must not use the `NEXT_PUBLIC_` prefix.

Transactional emails:

- new pending request to Adriana
- optional request-received email to the customer when email is provided
- confirmation email for `pending -> confirmed`
- rejection email for `pending -> rejected`
- cancellation email for `confirmed -> cancelled`

Email failures are logged server-side and do not roll back booking persistence or admin status updates.

For production, `BOOKING_FROM_EMAIL` should use a Resend-verified sending domain. `NEXT_PUBLIC_SITE_URL` is used for canonical metadata, sitemap, robots and admin links inside emails, so it must be the final HTTPS domain.

## Production checklist

1. Configure production env vars:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
   - `SUPABASE_SECRET_KEY`
   - `ADMIN_EMAIL_ALLOWLIST`
   - `RESEND_API_KEY`
   - `BOOKING_ADMIN_EMAIL`
   - `BOOKING_FROM_EMAIL`
   - `NEXT_PUBLIC_SITE_URL`
2. Keep `SUPABASE_SECRET_KEY` and `RESEND_API_KEY` server-only. Never prefix them with `NEXT_PUBLIC_`.
3. Set `NEXT_PUBLIC_SITE_URL` to the final HTTPS domain.
4. Confirm the Supabase production project is active.
5. Apply the latest migrations.
6. Configure Adriana's admin account via `app_metadata.role = "admin"` or `ADMIN_EMAIL_ALLOWLIST`.
7. Verify the Resend sending domain.
8. Ensure `BOOKING_FROM_EMAIL` uses that verified domain.
9. Confirm `BOOKING_ADMIN_EMAIL` is correct.
10. Configure DNS/domain and HTTPS.
11. Perform one real test booking.
12. Test admin confirm/reject/cancel.
13. Confirm customer email delivery.
14. Confirm blocked, pending and confirmed slots disappear from public availability.
15. Verify `/robots.txt` and `/sitemap.xml`.
16. Verify `/admin` is noindex.

Recommended production abuse protection: add an edge/CDN rate limit or Turnstile in front of `/api/booking` if traffic increases. The server currently rejects oversized requests, validates all booking fields, and keeps Supabase as the source of truth, but it does not claim production-grade IP rate limiting without an external service.

## Automatic appointment reminders

Apply `20261104195122_booking_customer_reminders.sql` before deploying this feature.
Set two additional **server-only** secrets on the app:

```bash
CRON_SECRET=<random secret, at least 32 characters>
BOOKING_RESPONSE_SECRET=<different random secret, at least 32 characters>
```

Generate each value with `openssl rand -hex 32`. Also configure the existing
`RESEND_API_KEY`, `BOOKING_FROM_EMAIL`, `BOOKING_ADMIN_EMAIL` and final HTTPS
`NEXT_PUBLIC_SITE_URL`. Missing mail configuration leaves reminders pending.
Never use a localhost URL for production emails.

Enable **one** scheduler:

- Production (Vercel Hobby): Supabase Cron calls the endpoint every 15 minutes.
  Store the same `CRON_SECRET` in Supabase Vault as `yuumi_booking_cron_secret`,
  then apply `20261104202455_schedule_booking_reminders.sql`. The job is named
  `yuumi-booking-reminders`. Its bearer credential stays in Vault.
- Vercel Pro: alternatively add an hourly cron to `vercel.json` and disable the
  Supabase job. Vercel sends `CRON_SECRET` as a bearer token. Hobby supports daily
  Vercel cron jobs only, so `vercel.json` deliberately has no cron configuration.
- Docker: `docker compose --profile automation up -d` starts the optional worker,
  which calls the app every 15 minutes. The current compose file is for local
  development; use production app configuration and the real public site URL for deployment.
- Other hosts: run `node scripts/booking-reminder-worker.mjs` with `CRON_SECRET`
  and `BOOKING_REMINDER_URL=https://yourdomain.com/api/cron/booking-reminders`,
  or schedule an authenticated GET to that endpoint every 15–60 minutes.

The first scheduler run at or after two local calendar days before the appointment
(Europe/Belgrade, same local time) sends the client a confirmation/cancellation
email and Adriana an admin reminder. Bookings made with less notice receive it
on the next run. Pending **and** admin-confirmed appointments are included.
Appointments without email still generate Adriana's reminder. Education inquiries
are excluded. No reply does not cancel the appointment.

Links open a page with a final confirmation button; simply opening/scanning a link
never changes a booking. The first submitted response is final. A client confirmation
sets the booking to `confirmed`; cancellation sets it to `cancelled`, immediately
releasing its interval. Links stop allowing changes at the appointment start and
are invalidated if the date, time or recipient changes. Adriana receives a response
email with an admin link, and the dashboard identifies the client's response.

A database lease prevents overlapping job runs from claiming the same batch.
Each run processes up to 25 bookings. Successful sends are recorded individually;
failed sends and admin response notifications retry on subsequent runs using Resend
idempotency keys. An outage longer than Resend's idempotency retention can produce
a duplicate if delivery succeeded but recording it in the database failed.

Before production activation, test a pending and confirmed appointment, repeated
clicks, cancellation and slot release, an expired link, a missing-email booking,
and a failed email retry. Local automated tests do not send real emails.
