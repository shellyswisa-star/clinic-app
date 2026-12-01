import { describe, expect, it, vi } from 'vitest';
import { ReceiptError, issueReceipt } from './receiptService';

const SERIES = 'series-1';

function makeDeps(overrides = {}) {
  const bookings = overrides.bookings || {
    'b1': { id: 'b1', status: 'reserved', total_price: 300, selected_date: '2026-12-08', full_name: 'שרה', phone: '0501234567', series_id: null },
  };
  const deps = {
    config: { companyId: 123, apiKey: 'k' },
    getBooking: vi.fn(async (id) => bookings[id] || null),
    getSeriesMembers: vi.fn(async () => overrides.members || []),
    claimReceipt: vi.fn(async () => ({ status: 'claimed' })),
    createSumitDocument: vi.fn(async () => ({ DocumentID: 555, DocumentDownloadURL: 'https://sumit/doc.pdf' })),
    finishReceipt: vi.fn(async (id, data) => ({ booking_id: id, sumit_document_id: String(data.sumit_document_id), document_url: data.document_url })),
    failReceipt: vi.fn(async () => {}),
    markPaid: vi.fn(async () => {}),
    ...overrides.deps,
  };
  return deps;
}

describe('issueReceipt — single booking', () => {
  it('issues a receipt, stores the document and marks the booking paid', async () => {
    const deps = makeDeps();
    const result = await issueReceipt({ bookingId: 'b1', paymentMethod: 'bit', paidAt: '2026-12-01' }, deps);

    expect(result.alreadyIssued).toBe(false);
    expect(result.receipt.sumit_document_id).toBe('555');
    expect(deps.createSumitDocument).toHaveBeenCalledTimes(1);
    expect(deps.markPaid).toHaveBeenCalledWith(['b1'], { paidAt: '2026-12-01', paymentMethod: 'bit' });
  });

  it('sends a draft to Sumit when draft mode is on, and a final document otherwise', async () => {
    const live = makeDeps();
    await issueReceipt({ bookingId: 'b1', paymentMethod: 'bit', paidAt: '2026-12-01' }, live);
    expect(live.createSumitDocument.mock.calls[0][0].Details.IsDraft).toBeUndefined();

    const draftDeps = makeDeps();
    draftDeps.config = { ...draftDeps.config, draft: true };
    await issueReceipt({ bookingId: 'b1', paymentMethod: 'bit', paidAt: '2026-12-01' }, draftDeps);
    expect(draftDeps.createSumitDocument.mock.calls[0][0].Details.IsDraft).toBe(true);
  });

  it('returns the existing receipt without calling Sumit when already issued', async () => {
    const existing = { sumit_document_id: '111', document_url: 'x' };
    const deps = makeDeps({ deps: { claimReceipt: vi.fn(async () => ({ status: 'issued', receipt: existing })) } });
    const result = await issueReceipt({ bookingId: 'b1', paymentMethod: 'bit', paidAt: '2026-12-01' }, deps);

    expect(result).toEqual({ receipt: existing, alreadyIssued: true });
    expect(deps.createSumitDocument).not.toHaveBeenCalled();
    expect(deps.markPaid).not.toHaveBeenCalled();
  });

  it('refuses when another request is already issuing the same receipt', async () => {
    const deps = makeDeps({ deps: { claimReceipt: vi.fn(async () => ({ status: 'in_progress' })) } });
    await expect(issueReceipt({ bookingId: 'b1', paymentMethod: 'bit', paidAt: '2026-12-01' }, deps)).rejects.toMatchObject({
      status: 409,
      code: 'in_progress',
    });
    expect(deps.createSumitDocument).not.toHaveBeenCalled();
  });

  it('does not mark paid and records failure when Sumit fails', async () => {
    const deps = makeDeps({
      deps: { createSumitDocument: vi.fn(async () => { throw new Error('quota exceeded'); }) },
    });
    await expect(issueReceipt({ bookingId: 'b1', paymentMethod: 'bit', paidAt: '2026-12-01' }, deps)).rejects.toMatchObject({
      status: 502,
      code: 'sumit_failed',
    });
    expect(deps.failReceipt).toHaveBeenCalledWith('b1', 'quota exceeded');
    expect(deps.markPaid).not.toHaveBeenCalled();
    expect(deps.finishReceipt).not.toHaveBeenCalled();
  });

  it('refuses cancelled bookings', async () => {
    const deps = makeDeps({ bookings: { b1: { id: 'b1', status: 'cancelled', total_price: 300 } } });
    await expect(issueReceipt({ bookingId: 'b1', paymentMethod: 'bit', paidAt: '2026-12-01' }, deps)).rejects.toMatchObject({
      status: 409,
      code: 'booking_cancelled',
    });
    expect(deps.createSumitDocument).not.toHaveBeenCalled();
  });

  it('refuses a booking without an amount', async () => {
    const deps = makeDeps({ bookings: { b1: { id: 'b1', status: 'reserved', total_price: 0 } } });
    await expect(issueReceipt({ bookingId: 'b1', paymentMethod: 'bit', paidAt: '2026-12-01' }, deps)).rejects.toMatchObject({
      code: 'no_amount',
    });
  });

  it('rejects unknown payment method and bad email before touching the DB', async () => {
    const deps = makeDeps();
    await expect(issueReceipt({ bookingId: 'b1', paymentMethod: 'cash' }, deps)).rejects.toBeInstanceOf(ReceiptError);
    await expect(
      issueReceipt({ bookingId: 'b1', paymentMethod: 'bit', customerEmail: 'nope' }, deps),
    ).rejects.toMatchObject({ code: 'bad_email' });
    expect(deps.getBooking).not.toHaveBeenCalled();
  });

  it('fails when Sumit config is missing', async () => {
    const deps = makeDeps();
    deps.config = { companyId: '', apiKey: '' };
    await expect(issueReceipt({ bookingId: 'b1', paymentMethod: 'bit', paidAt: '2026-12-01' }, deps)).rejects.toMatchObject({
      status: 500,
      code: 'config_missing',
    });
  });
});

describe('issueReceipt — weekly series', () => {
  it('issues ONE receipt for the whole series total and marks all active members paid', async () => {
    const members = [
      { id: 'm1', status: 'reserved', total_price: 1200, selected_date: '2026-12-08', series_id: SERIES },
      { id: 'm2', status: 'reserved', total_price: 0, selected_date: '2026-12-15', series_id: SERIES },
      { id: 'm3', status: 'reserved', total_price: 0, selected_date: '2026-12-22', series_id: SERIES },
      { id: 'm4', status: 'cancelled', total_price: 0, selected_date: '2026-12-29', series_id: SERIES },
    ];
    const deps = makeDeps({
      bookings: { m2: { ...members[1] } },
      members,
    });
    const result = await issueReceipt({ bookingId: 'm2', paymentMethod: 'bank', paidAt: '2026-12-01' }, deps);

    expect(result.alreadyIssued).toBe(false);
    expect(deps.claimReceipt).toHaveBeenCalledWith(expect.objectContaining({ booking_id: 'm1', amount: 1200 }));
    expect(deps.markPaid).toHaveBeenCalledWith(['m1', 'm2', 'm3'], { paidAt: '2026-12-01', paymentMethod: 'bank' });
  });
});
