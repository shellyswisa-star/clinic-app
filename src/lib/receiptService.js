// לוגיקת הפקת קבלה — ללא תלות ב-Supabase או ב-fetch (הם מוזרקים דרך deps), כדי שתהיה ניתנת לבדיקה.
import {
  RECEIPT_PAYMENT_METHODS,
  buildReceiptPayload,
  isValidEmail,
  isValidIsoDate,
  round2,
} from './receiptPayload.js';

export class ReceiptError extends Error {
  constructor(status, code) {
    super(code);
    this.name = 'ReceiptError';
    this.status = status;
    this.code = code;
  }
}

export function todayIsoInIsrael(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' }).format(now);
}

function formatDates(members) {
  return members
    .map((m) => m.selected_date)
    .filter(Boolean)
    .sort()
    .join(', ');
}

/**
 * @param {object} input
 * @param {string} input.bookingId
 * @param {'bit'|'bank'|'credit'} input.paymentMethod
 * @param {string} [input.paidAt]      YYYY-MM-DD, ברירת מחדל: היום בישראל
 * @param {string|null} [input.customerEmail]
 * @param {string} [input.reference]   אסמכתא בנקאית (אופציונלי)
 * @param {object} deps
 *   getBooking(id) -> booking | null
 *   getSeriesMembers(seriesId) -> booking[]
 *   claimReceipt(row) -> {status:'claimed'} | {status:'issued', receipt} | {status:'in_progress'}
 *   createSumitDocument(payload) -> {DocumentID, DocumentDownloadURL}   (זורק בכישלון)
 *   finishReceipt(bookingId, {sumit_document_id, document_url}) -> receipt
 *   failReceipt(bookingId, message) -> void
 *   markPaid(bookingIds, {paidAt, paymentMethod}) -> void
 *   config {companyId, apiKey}
 */
export async function issueReceipt(input, deps) {
  const { bookingId, paymentMethod } = input;
  const customerEmail = input.customerEmail ? String(input.customerEmail).trim() : '';
  const reference = input.reference ? String(input.reference).trim() : undefined;

  if (!bookingId) throw new ReceiptError(404, 'booking_not_found');
  if (!RECEIPT_PAYMENT_METHODS.includes(paymentMethod)) throw new ReceiptError(400, 'bad_payment_method');
  if (!isValidEmail(customerEmail)) throw new ReceiptError(400, 'bad_email');

  const paidAt = input.paidAt || todayIsoInIsrael();
  if (!isValidIsoDate(paidAt)) throw new ReceiptError(400, 'bad_date');

  if (!deps.config?.companyId || !deps.config?.apiKey) throw new ReceiptError(500, 'config_missing');

  const booking = await deps.getBooking(bookingId);
  if (!booking) throw new ReceiptError(404, 'booking_not_found');
  if (booking.status === 'cancelled') throw new ReceiptError(409, 'booking_cancelled');

  // סדרה: מחיר מלא רק במועד אחד, השאר 0 — הקבלה אחת ומשלמים על כל הסדרה
  const members = booking.series_id ? await deps.getSeriesMembers(booking.series_id) : [booking];
  const active = members.filter((m) => m.status !== 'cancelled');
  const amount = round2(active.reduce((sum, m) => sum + (Number(m.total_price) || 0), 0));
  if (amount <= 0) throw new ReceiptError(400, 'no_amount');

  const primary = active.find((m) => Number(m.total_price) > 0) || booking;

  const claim = await deps.claimReceipt({
    booking_id: primary.id,
    amount,
    payment_method: paymentMethod,
    customer_email: customerEmail || null,
  });
  if (claim.status === 'issued') return { receipt: claim.receipt, alreadyIssued: true };
  if (claim.status === 'in_progress') throw new ReceiptError(409, 'in_progress');

  const payload = buildReceiptPayload({
    companyId: deps.config.companyId,
    apiKey: deps.config.apiKey,
    customer: { name: booking.full_name || 'לקוחה', phone: booking.phone || undefined },
    customerEmail,
    amount,
    paidAt,
    paymentMethod,
    reference,
    description: formatDates(active) || 'השכרת מרחב',
    externalReference: `booking:${primary.id}`,
    isDraft: Boolean(deps.config.draft),
  });

  let doc;
  try {
    doc = await deps.createSumitDocument(payload);
  } catch (err) {
    await deps.failReceipt(primary.id, String(err?.message || 'sumit_error')).catch(() => {});
    throw new ReceiptError(502, 'sumit_failed');
  }

  const receipt = await deps.finishReceipt(primary.id, {
    sumit_document_id: String(doc.DocumentID),
    document_url: doc.DocumentDownloadURL || null,
  });

  await deps.markPaid(
    active.map((m) => m.id),
    { paidAt, paymentMethod },
  );

  return { receipt, alreadyIssued: false };
}
