-- אחרי שהוסר מסך התשלום המדומה. להריץ ב־Supabase SQL Editor.
-- אורח ולקוח OTP לא יכולים לסמן הזמנה כשולמה, ולא לעדכן orders.
-- "שולם" נשמר רק דרך הפקת קבלה בשרת (service_role) או על ידי מנהלת.

drop policy if exists "public update own reserved bookings" on public.bookings;
create policy "public update own reserved bookings"
on public.bookings for update
to anon, authenticated
using (status = 'reserved')
with check (status in ('reserved', 'cancelled'));

drop policy if exists "public update orders" on public.orders;
