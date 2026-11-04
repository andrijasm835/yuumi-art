-- Production scheduler for Vercel Hobby. Provision yuumi_booking_cron_secret
-- in Supabase Vault with the same value as the Vercel CRON_SECRET first.
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

select cron.schedule(
  'yuumi-booking-reminders',
  '*/15 * * * *',
  $job$
    select net.http_get(
      url := 'https://www.yuumiart.com/api/cron/booking-reminders',
      headers := jsonb_build_object(
        'Authorization', 'Bearer ' || (
          select decrypted_secret from vault.decrypted_secrets
          where name = 'yuumi_booking_cron_secret'
        )
      ),
      timeout_milliseconds := 60000
    );
  $job$
);
