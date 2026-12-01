-- קבלות Sumit — להריץ ב־Supabase SQL Editor אחרי admin-only.sql
--
-- עקרונות:
-- - רק השרת (service_role) כותב לטבלה receipts. מנהלת מחוברת יכולה רק לקרוא.
-- - אימייל לקוחה נשמר רק בטבלה receipts (מוגנת), לא בטבלת bookings (ציבורית לקריאה).
-- - קבלה אחת לכל הזמנה ראשית (unique על booking_id) — מונע הפקה כפולה בלחיצה כפולה.

alter table public.bookings add column if not exists paid_at timestamptz;
alter table public.bookings add column if not exists payment_method text;

create table if not exists public.receipts (
  id uuid primary key default gen_random_uuid(),
  booking_id bigint not null unique references public.bookings(id) on delete restrict,
  amount numeric(10,2) not null check (amount > 0),
  payment_method text not null check (payment_method in ('bit', 'bank', 'credit')),
  customer_email text,
  status text not null default 'pending' check (status in ('pending', 'issued', 'failed')),
  sumit_document_id text,
  document_url text,
  error_message text,
  created_at timestamptz not null default now(),
  issued_at timestamptz
);

alter table public.receipts enable row level security;

-- קריאה למנהלת בלבד. אין policy לכתיבה: רק service_role (שמדלג על RLS) כותב.
drop policy if exists "admin read receipts" on public.receipts;
create policy "admin read receipts"
on public.receipts for select
to authenticated
using (public.is_admin());

revoke insert, update, delete on public.receipts from anon, authenticated;

-- בדיקה אחרי ההרצה: select count(*) from public.receipts;  → 0
