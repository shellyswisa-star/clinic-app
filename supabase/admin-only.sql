-- סגירת הרשאות מנהלת — להריץ ב־Supabase SQL Editor (אחרי personal-area-otp.sql)
--
-- למה: אחרי SMS OTP גם לקוח מאומת הוא role = authenticated, ומדיניות "auth ..."
-- נתנה לו קריאה/עדכון/מחיקה על כל ההזמנות, וגם עקיפת חסימות יומן.
-- כאן: "מנהלת" = אימייל ברשימת admin_users. הלקוחות (גם מחוברים ב-OTP) מקבלים
-- אותן הרשאות כמו אורח ציבורי.
--
-- ⚠️ לפני ההרצה: שנו את האימייל בשורה המסומנת  >>> כאן <<<  לאימייל של חשבון המנהלת
-- ב־Authentication → Users. אם האימייל לא קיים שם, הסקריפט נעצר ולא משנה כלום.

begin;

-- 1) רשימת מנהלות
create table if not exists public.admin_users (
  email text primary key
);
alter table public.admin_users enable row level security;
-- בכוונה בלי policies: רק הפונקציה is_admin() (security definer) קוראת מהטבלה.

insert into public.admin_users (email)
values (lower('>>> כאן <<<'))
on conflict do nothing;

-- בטיחות: אם לא הוגדרה מנהלת עם משתמש קיים — עוצרים לפני שננעלים בחוץ
do $$
begin
  if not exists (
    select 1
    from public.admin_users a
    join auth.users u on lower(u.email) = lower(a.email)
  ) then
    raise exception 'admin_users: no email matches an existing Auth user. Edit the email in this script and run again.';
  end if;
end $$;

-- 2) is_admin(): האם המשתמש המחובר הוא מנהלת
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.admin_users a
    where lower(a.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;

-- 3) bookings
drop policy if exists "public insert bookings" on public.bookings;
drop policy if exists "public read bookings" on public.bookings;
drop policy if exists "public update own reserved bookings" on public.bookings;
drop policy if exists "public delete reserved bookings" on public.bookings;
drop policy if exists "auth manage bookings" on public.bookings;
drop policy if exists "auth read bookings" on public.bookings;
drop policy if exists "auth update bookings" on public.bookings;
drop policy if exists "auth delete bookings" on public.bookings;
drop policy if exists "admin manage bookings" on public.bookings;

-- ציבור + לקוחות מחוברים ב-OTP (אותן הרשאות כמו אורח)
create policy "public insert bookings"
on public.bookings for insert
to anon, authenticated
with check (true);

create policy "public read bookings"
on public.bookings for select
to anon, authenticated
using (true);

create policy "public update own reserved bookings"
on public.bookings for update
to anon, authenticated
using (status = 'reserved')
-- TODO: להסיר 'paid' כשמסך התשלום המדומה יוחלף בסליקה אמיתית (היום האתר מסמן paid מהדפדפן)
with check (status in ('reserved', 'cancelled', 'paid'));

create policy "public delete reserved bookings"
on public.bookings for delete
to anon, authenticated
using (status = 'reserved');

-- מנהלת בלבד: ניהול מלא
create policy "admin manage bookings"
on public.bookings for all
to authenticated
using (public.is_admin())
with check (public.is_admin());

-- 4) orders
drop policy if exists "public insert orders" on public.orders;
drop policy if exists "public update orders" on public.orders;
drop policy if exists "auth manage orders" on public.orders;
drop policy if exists "admin manage orders" on public.orders;

create policy "public insert orders"
on public.orders for insert
to anon, authenticated
with check (true);

-- TODO: להסיר כשמסך התשלום המדומה יוחלף (היום handlePaymentSuccess מעדכן orders מהדפדפן)
create policy "public update orders"
on public.orders for update
to anon, authenticated
using (true)
with check (true);

create policy "admin manage orders"
on public.orders for all
to authenticated
using (public.is_admin())
with check (public.is_admin());

-- 5) pricing + blocked_slots: קריאה לכולם, כתיבה למנהלת בלבד
drop policy if exists "auth manage pricing" on public.pricing;
drop policy if exists "admin manage pricing" on public.pricing;
create policy "admin manage pricing"
on public.pricing for all
to authenticated
using (public.is_admin())
with check (public.is_admin());

drop policy if exists "auth manage blocked_slots" on public.blocked_slots;
drop policy if exists "admin manage blocked_slots" on public.blocked_slots;
create policy "admin manage blocked_slots"
on public.blocked_slots for all
to authenticated
using (public.is_admin())
with check (public.is_admin());

-- 6) עקיפת חסימות יומן — מנהלת בלבד (לא כל משתמש מחובר)
create or replace function public.prevent_double_booking_trigger()
returns trigger
language plpgsql
as $$
begin
  if new.selected_date is null or new.selected_shift is null then
    return new;
  end if;

  if new.status = 'cancelled' then
    return new;
  end if;

  if tg_op = 'UPDATE'
     and old.selected_date is not distinct from new.selected_date
     and old.selected_shift is not distinct from new.selected_shift then
    return new;
  end if;

  perform public.lock_booking_slot(new.selected_date, new.selected_shift);

  if not public.is_admin()
     and public.booking_slot_is_blocked(new.selected_date, new.selected_shift) then
    raise exception using
      errcode = 'P0001',
      message = 'slot_blocked',
      hint = 'choose_another_slot';
  end if;

  if public.booking_slot_conflicts(new.selected_date, new.selected_shift, new.id) then
    raise exception using
      errcode = 'P0001',
      message = 'slot_already_booked',
      hint = 'choose_another_slot';
  end if;

  return new;
end;
$$;

commit;

-- בדיקה אחרי ההרצה (כמנהלת מחוברת באתר): select public.is_admin();  → true
