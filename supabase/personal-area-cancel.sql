-- ביטול / בקשת ביטול מהאזור האישי (אחרי personal-area-otp.sql)
-- להריץ ב־Supabase SQL Editor
--
-- כללים:
-- - רק הזמנה של הטלפון המאומת (OTP) — לפי get_my_bookings
-- - reserved  → מבוטל מיד (משחרר משבצת)
-- - paid      → לא מבטלים אוטומטית; נשמר cancel_requested_at והמנהלת מאשרת
-- - מועד בודד בלבד (סדרה: כל מועד בנפרד)

alter table public.bookings
  add column if not exists cancel_requested_at timestamptz;

-- bookings.id הוא bigint. גרסה קודמת של הפונקציה הוגדרה בטעות עם uuid ולכן נכשלה בקריאה.
drop function if exists public.request_my_booking_cancel(uuid);

create or replace function public.request_my_booking_cancel(p_booking_id bigint)
returns public.bookings
language plpgsql
security definer
set search_path = public
as $$
declare
  v_auth_phone text;
  v_norm text;
  v_row public.bookings;
begin
  if auth.uid() is null then
    raise exception using errcode = '42501', message = 'not_authenticated';
  end if;

  v_norm := public.normalize_il_phone(auth.jwt() ->> 'phone');
  if v_norm is null or length(v_norm) < 9 then
    raise exception using errcode = '42501', message = 'not_authenticated';
  end if;

  select * into v_row
  from public.bookings b
  where b.id = p_booking_id
    and public.normalize_il_phone(b.phone) = v_norm
  for update;

  if not found then
    raise exception using errcode = '42501', message = 'booking_not_found';
  end if;

  if v_row.status = 'cancelled' then
    raise exception using errcode = 'P0001', message = 'already_cancelled';
  end if;

  if v_row.status = 'reserved' then
    update public.bookings
      set status = 'cancelled'
    where id = p_booking_id
    returning * into v_row;
  elsif v_row.status = 'paid' then
    update public.bookings
      set cancel_requested_at = coalesce(cancel_requested_at, now())
    where id = p_booking_id
    returning * into v_row;
  else
    raise exception using errcode = 'P0001', message = 'cannot_cancel';
  end if;

  return v_row;
end;
$$;

revoke all on function public.request_my_booking_cancel(bigint) from public;
grant execute on function public.request_my_booking_cancel(bigint) to authenticated;
