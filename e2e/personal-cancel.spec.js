import { test, expect } from '@playwright/test';
import { mockPersonalAreaWithOtp, signInPersonalArea } from './helpers/personalFlow.js';

const baseBooking = {
  plan_id: 'hourly',
  full_name: 'בדיקת ביטול',
  phone: '0501234567',
  profession: null,
  selected_date: '2027-01-10',
  selected_shift: 'morning',
  total_price: 360,
  series_id: null,
  series_label: null,
  created_at: '2026-11-23T08:00:00.000Z',
};

test.describe('Personal area — cancel from account', () => {
  test('reserved booking is cancelled directly', async ({ page }) => {
    await mockPersonalAreaWithOtp(page, [
      { ...baseBooking, id: 'r-1', status: 'reserved', cancel_requested_at: null },
    ]);
    page.once('dialog', (d) => d.accept());

    await signInPersonalArea(page);
    await expect(page.getByTestId('personal-results')).toBeVisible({ timeout: 15_000 });
    await page.getByRole('button', { name: 'ביטול מועד' }).click();

    await expect(page.getByTestId('personal-notice')).toContainText('המועד בוטל');
    await expect(page.getByRole('button', { name: 'ביטול מועד' })).toHaveCount(0);
    await expect(page.getByTestId('personal-results')).toContainText('בוטל');
  });

  test('paid booking sends a cancel request, not a direct cancel', async ({ page }) => {
    await mockPersonalAreaWithOtp(page, [
      { ...baseBooking, id: 'p-1', status: 'paid', cancel_requested_at: null },
    ]);
    page.once('dialog', (d) => d.accept());

    await signInPersonalArea(page);
    await expect(page.getByTestId('personal-results')).toBeVisible({ timeout: 15_000 });
    await page.getByRole('button', { name: 'בקשת ביטול' }).click();

    await expect(page.getByTestId('personal-notice')).toContainText('בקשת הביטול נשלחה');
    await expect(page.getByTestId('personal-results')).toContainText('בקשת ביטול ממתינה');
    await expect(page.getByTestId('personal-results')).toContainText('שולם');
    await expect(page.getByRole('button', { name: 'בקשת ביטול' })).toHaveCount(0);
  });

  test('cancel is declined when the confirm dialog is dismissed', async ({ page }) => {
    const state = await mockPersonalAreaWithOtp(page, [
      { ...baseBooking, id: 'r-2', status: 'reserved', cancel_requested_at: null },
    ]);
    page.once('dialog', (d) => d.dismiss());

    await signInPersonalArea(page);
    await expect(page.getByTestId('personal-results')).toBeVisible({ timeout: 15_000 });
    await page.getByRole('button', { name: 'ביטול מועד' }).click();

    await expect(page.getByRole('button', { name: 'ביטול מועד' })).toBeVisible();
    expect(state.bookings[0].status).toBe('reserved');
  });
});
