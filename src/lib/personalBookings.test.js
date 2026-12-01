import { describe, expect, it } from 'vitest';
import { getCustomerCancelAction } from './personalBookings';

describe('getCustomerCancelAction', () => {
  it('reserved booking can be cancelled directly', () => {
    expect(getCustomerCancelAction({ status: 'reserved' })).toBe('cancel');
  });

  it('paid booking only sends a request to the admin', () => {
    expect(getCustomerCancelAction({ status: 'paid' })).toBe('request');
  });

  it('shows pending when a cancel request already exists', () => {
    expect(
      getCustomerCancelAction({ status: 'paid', cancel_requested_at: '2026-11-23T10:00:00Z' }),
    ).toBe('pending');
  });

  it('cancelled bookings have no action', () => {
    expect(getCustomerCancelAction({ status: 'cancelled' })).toBeNull();
    expect(getCustomerCancelAction(null)).toBeNull();
  });
});
