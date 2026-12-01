/**
 * מוקים ל־OTP + אזור אישי (ללא SMS אמיתי).
 * state.bookings מדמה את טבלת bookings ומתעדכן ע"י ה־RPC לביטול.
 */
export async function mockPersonalAreaWithOtp(page, initialBookings) {
  const state = { bookings: initialBookings.map((b) => ({ ...b })) };

  await page.route('**/auth/v1/otp**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ messageId: 'mock-otp' }),
    }),
  );

  await page.route('**/auth/v1/verify**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        access_token: 'mock-access',
        token_type: 'bearer',
        expires_in: 3600,
        refresh_token: 'mock-refresh',
        user: {
          id: '00000000-0000-4000-8000-000000000099',
          phone: '+972501234567',
          role: 'authenticated',
          app_metadata: {},
          user_metadata: {},
          aud: 'authenticated',
        },
      }),
    }),
  );

  await page.route('**/rest/v1/rpc/get_my_bookings**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(state.bookings),
    }),
  );

  await page.route('**/rest/v1/rpc/request_my_booking_cancel**', async (route) => {
    const { p_booking_id: id } = JSON.parse(route.request().postData() || '{}');
    const row = state.bookings.find((b) => b.id === id);
    if (!row || row.status === 'cancelled') {
      return route.fulfill({
        status: 400,
        contentType: 'application/json',
        body: JSON.stringify({ message: 'already_cancelled', code: 'P0001' }),
      });
    }
    if (row.status === 'reserved') {
      row.status = 'cancelled';
    } else {
      row.cancel_requested_at = new Date().toISOString();
    }
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(row),
    });
  });

  return state;
}

/** כניסה לאזור האישי עם טלפון + קוד */
export async function signInPersonalArea(page, phone = '0501234567') {
  await page.goto('/');
  await page.getByTestId('landing-cta-personal').click();
  await page.getByTestId('personal-phone').fill(phone);
  await page.getByTestId('personal-send-otp').click();
  await page.getByTestId('personal-otp').fill('123456');
  await page.getByTestId('personal-verify-otp').click();
}
