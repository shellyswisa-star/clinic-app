/* global process */
// POST /api/issue-receipt — הפקת קבלה ב-SUMIT לאחר תשלום (רק מנהלת).
// מפתחות סודיים נקראים מ-process.env בשרת בלבד. לא להשתמש ב-VITE_ לשם.
import { createClient } from '@supabase/supabase-js';
import { issueReceipt, ReceiptError } from '../src/lib/receiptService.js';
import { RECEIPT_ERROR_MESSAGES } from '../src/lib/receiptPayload.js';

const SUMIT_CREATE_DOCUMENT_URL = 'https://api.sumit.co.il/accounting/documents/create/';

function bearerToken(req) {
  const header = req.headers?.authorization || '';
  const match = /^Bearer\s+(.+)$/i.exec(header);
  return match ? match[1] : null;
}

function clientOptions(extra = {}) {
  return { auth: { persistSession: false, autoRefreshToken: false }, ...extra };
}

async function createSumitDocument(payload) {
  const res = await fetch(SUMIT_CREATE_DOCUMENT_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const json = await res.json().catch(() => ({}));
  // Status 0 = הצלחה לפי הנחה, לאמת מול חשבון הבדיקה של Sumit לפני פרודקשן
  if (!res.ok || json.Status !== 0 || !json.Data?.DocumentID) {
    throw new Error(json.UserErrorMessage || json.TechnicalErrorDetails || `sumit_http_${res.status}`);
  }
  return json.Data;
}

function makeDeps(admin, config) {
  return {
    config,
    async getBooking(id) {
      const { data, error } = await admin.from('bookings').select('*').eq('id', id).maybeSingle();
      if (error) throw error;
      return data;
    },
    async getSeriesMembers(seriesId) {
      const { data, error } = await admin.from('bookings').select('*').eq('series_id', seriesId);
      if (error) throw error;
      return data || [];
    },
    async claimReceipt(row) {
      const insert = await admin.from('receipts').insert({ ...row, status: 'pending' }).select().maybeSingle();
      if (!insert.error) return { status: 'claimed' };
      if (insert.error.code !== '23505') throw insert.error; // 23505 = כבר קיימת קבלה להזמנה

      const { data: existing, error: readError } = await admin
        .from('receipts')
        .select('*')
        .eq('booking_id', row.booking_id)
        .single();
      if (readError) throw readError;

      if (existing.status === 'issued') return { status: 'issued', receipt: existing };

      if (existing.status === 'failed') {
        // ניסיון חוזר: מעדכנים רק אם הסטטוס עדיין failed (מונע שני ניסיונות במקביל)
        const retry = await admin
          .from('receipts')
          .update({
            status: 'pending',
            amount: row.amount,
            payment_method: row.payment_method,
            customer_email: row.customer_email,
            error_message: null,
          })
          .eq('booking_id', row.booking_id)
          .eq('status', 'failed')
          .select();
        if (!retry.error && retry.data?.length) return { status: 'claimed' };
      }
      return { status: 'in_progress' };
    },
    createSumitDocument,
    async finishReceipt(bookingId, { sumit_document_id, document_url }) {
      const { data, error } = await admin
        .from('receipts')
        .update({
          status: 'issued',
          sumit_document_id,
          document_url,
          error_message: null,
          issued_at: new Date().toISOString(),
        })
        .eq('booking_id', bookingId)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    async failReceipt(bookingId, message) {
      const { error } = await admin
        .from('receipts')
        .update({ status: 'failed', error_message: message.slice(0, 500) })
        .eq('booking_id', bookingId);
      if (error) throw error;
    },
    async markPaid(bookingIds, { paidAt, paymentMethod }) {
      if (!bookingIds.length) return;
      const { error } = await admin
        .from('bookings')
        .update({
          status: 'paid',
          paid_at: `${paidAt}T12:00:00+02:00`,
          payment_method: paymentMethod,
        })
        .in('id', bookingIds)
        .neq('status', 'cancelled');
      if (error) throw error;
    },
  };
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'method_not_allowed' });
  }

  const token = bearerToken(req);
  if (!token) return res.status(401).json({ error: 'unauthorized' });

  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const anonKey = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const companyId = process.env.SUMIT_COMPANY_ID;
  const apiKey = process.env.SUMIT_API_KEY;
  if (!url || !anonKey || !serviceKey || !companyId || !apiKey) {
    return res.status(500).json({ error: 'config_missing' });
  }

  // בודקים את המשתמשת עם הטוקן שלה — is_admin() קורא את האימייל מה-JWT
  const asUser = createClient(url, anonKey, {
    ...clientOptions(),
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const { data: isAdmin, error: adminError } = await asUser.rpc('is_admin');
  if (adminError || isAdmin !== true) {
    return res.status(403).json({ error: 'forbidden' });
  }

  const admin = createClient(url, serviceKey, clientOptions());

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    const result = await issueReceipt(
      {
        bookingId: body.bookingId,
        paymentMethod: body.paymentMethod,
        paidAt: body.paidAt,
        customerEmail: body.customerEmail || null,
        reference: body.reference || null,
      },
      // SUMIT_DRAFT_MODE=true — הפקת טיוטות בלבד (לבדיקות, בלי מסמך רשמי)
      makeDeps(admin, { companyId, apiKey, draft: process.env.SUMIT_DRAFT_MODE === 'true' }),
    );
    return res.status(200).json({
      ok: true,
      alreadyIssued: result.alreadyIssued,
      paymentMethod: result.receipt.payment_method,
      documentId: result.receipt.sumit_document_id,
      documentUrl: result.receipt.document_url,
    });
  } catch (err) {
    if (err instanceof ReceiptError) {
      return res.status(err.status).json({ error: err.code, message: RECEIPT_ERROR_MESSAGES[err.code] });
    }
    // לא מדפיסים גוף בקשה או מפתחות ללוג
    console.error('issue-receipt: unexpected error', err?.code || err?.name || 'error');
    return res.status(500).json({ error: 'internal', message: RECEIPT_ERROR_MESSAGES.internal });
  }
}
