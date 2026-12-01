import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// bookings.id הוא bigint (ראו prevent-double-booking.sql). בדיקת E2E עם mock לא תופסת אי-התאמה כזו,
// ולכן בודקים כאן שקבצי SQL שמתייחסים להזמנה לא מגדירים אותה כ-uuid.
const read = (path) => readFileSync(new URL(`../../supabase/${path}`, import.meta.url), 'utf8');

describe('SQL scripts reference bookings.id as bigint', () => {
  it('receipts.sql foreign key matches bookings.id type', () => {
    const sql = read('receipts.sql');
    expect(sql).toMatch(/booking_id\s+bigint\s+not null/);
    expect(sql).not.toMatch(/booking_id\s+uuid/);
  });

  it('personal-area-cancel.sql takes a bigint booking id', () => {
    const sql = read('personal-area-cancel.sql');
    expect(sql).toMatch(/request_my_booking_cancel\(p_booking_id bigint\)/);
    expect(sql).not.toMatch(/create or replace function public\.request_my_booking_cancel\(p_booking_id uuid\)/);
  });
});
