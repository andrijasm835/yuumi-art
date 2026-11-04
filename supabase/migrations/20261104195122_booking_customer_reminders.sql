alter table public.bookings
  add column reminder_sent_at timestamptz,
  add column reminder_admin_sent_at timestamptz,
  add column reminder_claim_until timestamptz,
  add column customer_response text check (customer_response in ('confirmed', 'cancelled')),
  add column customer_responded_at timestamptz,
  add column response_admin_sent_at timestamptz;

-- A lease survives HTTP requests; concurrent scheduler runs cannot claim the same work.
create function public.claim_booking_reminders()
returns setof public.bookings
language sql
security invoker
set search_path = ''
as $$
  with due as (
    select id from public.bookings
    where (reminder_claim_until is null or reminder_claim_until < now())
      and (
        (customer_response is not null and response_admin_sent_at is null)
        or (
          status in ('pending', 'confirmed') and customer_response is null
          and booking_date + start_time > now() at time zone 'Europe/Belgrade'
          and booking_date + start_time <= (now() at time zone 'Europe/Belgrade') + interval '2 days'
          and ((email is not null and reminder_sent_at is null) or reminder_admin_sent_at is null)
        )
      )
    order by booking_date, start_time
    limit 25
    for update skip locked
  )
  update public.bookings b set reminder_claim_until = now() + interval '10 minutes'
  from due where b.id = due.id returning b.*;
$$;

-- One atomic choice: competing clicks cannot overwrite each other or revive a released slot.
create function public.respond_to_booking(p_id uuid, p_action text, p_date date, p_time time, p_email text)
returns setof public.bookings
language sql
security invoker
set search_path = ''
as $$
  update public.bookings set status = p_action, customer_response = p_action, customer_responded_at = now()
  where id = p_id and p_action in ('confirmed', 'cancelled')
    and status in ('pending', 'confirmed') and customer_response is null
    and booking_date = p_date and start_time = p_time and email = p_email
    and booking_date + start_time > now() at time zone 'Europe/Belgrade'
  returning *;
$$;

revoke all on function public.claim_booking_reminders() from public, anon, authenticated;
revoke all on function public.respond_to_booking(uuid, text, date, time, text) from public, anon, authenticated;
grant execute on function public.claim_booking_reminders() to service_role;
grant execute on function public.respond_to_booking(uuid, text, date, time, text) to service_role;
