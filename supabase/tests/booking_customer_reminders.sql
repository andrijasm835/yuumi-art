-- Run after migrations in an isolated database; all fixtures roll back.
begin;
create function pg_temp.assert_true(value boolean, message text) returns void language plpgsql as $$
begin if value is distinct from true then raise exception '%', message; end if; end;
$$;

insert into public.bookings (id, service_id, customer_name, email, booking_date, start_time, end_time, status)
values
('11111111-1111-1111-1111-111111111111','professional-makeup','Due pending','test@example.com',current_date + 1,'10:00','11:00','pending'),
('22222222-2222-2222-2222-222222222222','professional-makeup','Due confirmed','test@example.com',current_date + 1,'12:00','13:00','confirmed'),
('33333333-3333-3333-3333-333333333333','professional-makeup','No email',null,current_date + 1,'14:00','15:00','pending'),
('44444444-4444-4444-4444-444444444444','professional-makeup','Future','test@example.com',current_date + 4,'10:00','11:00','pending'),
('55555555-5555-5555-5555-555555555555','professional-makeup','Cancelled','test@example.com',current_date + 1,'16:00','17:00','cancelled'),
('66666666-6666-6666-6666-666666666666','professional-makeup','Past','test@example.com',current_date - 1,'10:00','11:00','pending');

select pg_temp.assert_true((select count(*) = 3 from public.claim_booking_reminders()), 'Only due active bookings should be claimed');
select pg_temp.assert_true((select count(*) = 0 from public.claim_booking_reminders()), 'Concurrent run must respect leases');

select pg_temp.assert_true((select count(*) = 1 from public.respond_to_booking('11111111-1111-1111-1111-111111111111','confirmed',current_date+1,'10:00','test@example.com')), 'Pending appointment must auto-confirm');
select pg_temp.assert_true((select count(*) = 0 from public.respond_to_booking('11111111-1111-1111-1111-111111111111','cancelled',current_date+1,'10:00','test@example.com')), 'Second response must not overwrite first');
select pg_temp.assert_true((select count(*) = 0 from public.respond_to_booking('22222222-2222-2222-2222-222222222222','cancelled',current_date+1,'12:00','wrong@example.com')), 'Stale recipient must fail');
select pg_temp.assert_true((select count(*) = 1 from public.respond_to_booking('22222222-2222-2222-2222-222222222222','cancelled',current_date+1,'12:00','test@example.com')), 'Confirmed appointment must cancel');
select pg_temp.assert_true((select count(*) = 0 from public.respond_to_booking('66666666-6666-6666-6666-666666666666','confirmed',current_date-1,'10:00','test@example.com')), 'Past appointment must reject responses');
select pg_temp.assert_true((select count(*) = 0 from public.respond_to_booking('55555555-5555-5555-5555-555555555555','confirmed',current_date+1,'16:00','test@example.com')), 'Cancelled appointment cannot be revived');

-- The exclusion constraint permits a new booking in the released interval.
insert into public.bookings (service_id, customer_name, booking_date, start_time, end_time, status)
values ('professional-makeup','Replacement',current_date+1,'12:00','13:00','pending');

update public.bookings set reminder_sent_at=now(), reminder_admin_sent_at=now(), reminder_claim_until=null;
select pg_temp.assert_true((select count(*) = 2 from public.claim_booking_reminders()), 'Unsent response notifications must remain queued');
update public.bookings set response_admin_sent_at=now(), reminder_claim_until=null where customer_response is not null;
select pg_temp.assert_true((select count(*) = 0 from public.claim_booking_reminders()), 'Sent messages must not be selected again');
select pg_temp.assert_true(not has_function_privilege('anon','public.claim_booking_reminders()','execute'), 'Anonymous callers must not claim reminders');
select pg_temp.assert_true(not has_function_privilege('authenticated','public.respond_to_booking(uuid,text,date,time,text)','execute'), 'Public clients must not bypass signed links');
rollback;
