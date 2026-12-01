import { describe, expect, it } from 'vitest';
import { buildPaymentEntry, buildReceiptPayload, isValidEmail } from './receiptPayload';

const base = {
  companyId: 123,
  apiKey: 'secret-key',
  customer: { name: 'שרה לוי', phone: '0501234567' },
  amount: 300,
  paidAt: '2026-12-01',
  description: '2026-12-08, 2026-12-15',
  externalReference: 'booking:abc',
};

describe('buildPaymentEntry', () => {
  it('bit goes to Details_Other with Hebrew type', () => {
    const entry = buildPaymentEntry({ method: 'bit', amount: 300, paidAt: '2026-12-01' });
    expect(entry.Amount).toBe(300);
    expect(entry.Details_Other.Type).toBe('ביט');
    expect(entry.Details_Other.DueDate).toBe('2026-12-01T12:00:00+02:00');
  });

  it('bank transfer includes reference only when given', () => {
    const without = buildPaymentEntry({ method: 'bank', amount: 300, paidAt: '2026-12-01' });
    expect(without.Details_BankTransfer).toEqual({ DueDate: '2026-12-01T12:00:00+02:00' });

    const withRef = buildPaymentEntry({ method: 'bank', amount: 300, paidAt: '2026-12-01', reference: '778899' });
    expect(withRef.Details_BankTransfer.Reference).toBe('778899');
  });

  it('credit card uses Details_CreditCard', () => {
    const entry = buildPaymentEntry({ method: 'credit', amount: 300, paidAt: '2026-12-01' });
    expect(entry.Details_CreditCard).toEqual({ Payments: 1 });
  });

  it('rejects unknown method', () => {
    expect(() => buildPaymentEntry({ method: 'cash', amount: 1, paidAt: '2026-12-01' })).toThrow(
      'unsupported_payment_method',
    );
  });
});

describe('buildReceiptPayload', () => {
  it('builds a receipt (Type 2) with one payment equal to the total', () => {
    const p = buildReceiptPayload({ ...base, paymentMethod: 'bit' });
    expect(p.Credentials).toEqual({ CompanyID: 123, APIKey: 'secret-key' });
    expect(p.Details.Type).toBe(2);
    expect(p.Details.Date).toBe('2026-12-01');
    expect(p.Payments).toHaveLength(1);
    expect(p.Payments[0].Amount).toBe(300);
    expect(p.Items[0]).toMatchObject({ Quantity: 1, UnitPrice: 300, TotalPrice: 300 });
    expect(p.VATIncluded).toBe(true);
    expect(p.VATRate).toBe(0);
  });

  it('omits SendByEmail when no email was given', () => {
    const p = buildReceiptPayload({ ...base, paymentMethod: 'bit', customerEmail: '' });
    expect(p.Details.SendByEmail).toBeUndefined();
    expect(p.Details.Customer.EmailAddress).toBeUndefined();
  });

  it('sends the receipt by email when an email was given', () => {
    const p = buildReceiptPayload({ ...base, paymentMethod: 'bit', customerEmail: 'sara@example.com' });
    expect(p.Details.SendByEmail).toEqual({
      EmailAddress: 'sara@example.com',
      Original: true,
      SendAsPaymentRequest: false,
    });
    expect(p.Details.Customer.EmailAddress).toBe('sara@example.com');
  });

  it('marks the document as draft only when requested', () => {
    const live = buildReceiptPayload({ ...base, paymentMethod: 'bit' });
    expect(live.Details.IsDraft).toBeUndefined();

    const draft = buildReceiptPayload({ ...base, paymentMethod: 'bit', isDraft: true });
    expect(draft.Details.IsDraft).toBe(true);
  });

  it('rounds amounts to 2 decimals', () => {
    const p = buildReceiptPayload({ ...base, amount: 299.999, paymentMethod: 'bit' });
    expect(p.Items[0].TotalPrice).toBe(300);
    expect(p.Payments[0].Amount).toBe(300);
  });
});

describe('isValidEmail', () => {
  it('accepts empty (optional) and well-formed addresses', () => {
    expect(isValidEmail('')).toBe(true);
    expect(isValidEmail('sara@example.com')).toBe(true);
  });

  it('rejects malformed addresses', () => {
    expect(isValidEmail('sara@')).toBe(false);
    expect(isValidEmail('sara example.com')).toBe(false);
  });
});
