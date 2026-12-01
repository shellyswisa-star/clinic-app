// בניית בקשת "הפקת מסמך" ל-SUMIT (POST /accounting/documents/create/).
// לפי התיעוד: Details.Type = 2 (קבלה). קבלה חייבת Payments עם פרטי התשלום.
// פרטי התשלום נשלחים כשדות שטוחים: Details_Other / Details_BankTransfer / Details_CreditCard.
// Payment Type לא נשלח (נשאר אוטומטי לפי הפרטים).

export const SUMIT_RECEIPT_TYPE = 2;
export const SUMIT_LANGUAGE_HEBREW = 0;
// SearchMode 0 = Automatic (לקוחה ופריט לפי השדות שנשלחו)
export const SUMIT_AUTOMATIC_SEARCH = 0;

export const RECEIPT_PAYMENT_METHODS = ['bit', 'bank', 'credit'];

// עוסקת פטורה: אין מע"מ על המסמך. VATRate=0 מכריח זאת גם אם ברירת המחדל בחשבון Sumit שונה.
export const VAT_EXEMPT_DEALER = true;

export const PAYMENT_METHOD_LABELS = {
  bit: 'ביט',
  bank: 'העברה בנקאית',
  credit: 'כרטיס אשראי',
};

export const RECEIPT_ERROR_MESSAGES = {
  unauthorized: 'צריך להתחבר מחדש לניהול.',
  forbidden: 'אין הרשאת ניהול לפעולה הזו.',
  booking_not_found: 'ההזמנה לא נמצאה.',
  booking_cancelled: 'ההזמנה בוטלה. לא ניתן להפיק קבלה.',
  no_amount: 'אין סכום לתשלום במועד הזה.',
  bad_payment_method: 'בחרי אמצעי תשלום.',
  bad_email: 'האימייל לא תקין. תקני או השאירי ריק.',
  bad_date: 'התאריך לא תקין.',
  in_progress: 'הקבלה כבר בתהליך הפקה. רעננו בעוד רגע.',
  sumit_failed: 'ההפקה ב-Sumit נכשלה. נסי שוב, או בדקי את הפרטים בחשבון Sumit.',
  config_missing: 'חסרים מפתחות Sumit או Supabase בשרת.',
  method_not_allowed: 'שיטת בקשה לא נתמכת.',
  internal: 'שגיאה בשרת. נסי שוב.',
};

export function isValidEmail(value) {
  if (!value) return true;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

export function isValidIsoDate(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(value || ''));
}

export function round2(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

export function buildPaymentEntry({ method, amount, paidAt, reference }) {
  if (!RECEIPT_PAYMENT_METHODS.includes(method)) {
    throw new Error('unsupported_payment_method');
  }
  const base = { Amount: round2(amount) };

  if (method === 'bit') {
    return {
      ...base,
      Details_Other: { Type: 'ביט', Description: 'תשלום בביט', DueDate: `${paidAt}T12:00:00+02:00` },
    };
  }
  if (method === 'bank') {
    return {
      ...base,
      Details_BankTransfer: {
        DueDate: `${paidAt}T12:00:00+02:00`,
        ...(reference ? { Reference: String(reference) } : {}),
      },
    };
  }
  return { ...base, Details_CreditCard: { Payments: 1 } };
}

/**
 * @param {object} p
 * @param {number} p.companyId
 * @param {string} p.apiKey
 * @param {{name: string, phone?: string}} p.customer
 * @param {string} [p.customerEmail]  — אם ריק, לא שולחים במייל
 * @param {number} p.amount           — סכום כולל בש"ח (כולל מע"מ אם vatIncluded)
 * @param {string} p.paidAt           — YYYY-MM-DD
 * @param {'bit'|'bank'|'credit'} p.paymentMethod
 * @param {string} [p.reference]
 * @param {string} p.description      — מה נמכר (תאריכים / מסלול)
 * @param {string} p.externalReference — למעקב בלבד, לא מנגנון אידמפוטנטיות
 * @param {boolean} [p.vatIncluded=true]
 * @param {number} [p.vatRate]         — 0 לעוסק פטור (ברירת מחדל לפי VAT_EXEMPT_DEALER)
 * @param {boolean} [p.isDraft=false]  — טיוטה לבדיקות (משתנה סביבה SUMIT_DRAFT_MODE)
 */
export function buildReceiptPayload({
  companyId,
  apiKey,
  customer,
  customerEmail,
  amount,
  paidAt,
  paymentMethod,
  reference,
  description,
  externalReference,
  vatIncluded = true,
  vatRate = VAT_EXEMPT_DEALER ? 0 : undefined,
  isDraft = false,
}) {
  const total = round2(amount);
  const email = customerEmail ? String(customerEmail).trim() : '';

  const details = {
    Type: SUMIT_RECEIPT_TYPE,
    Customer: {
      SearchMode: SUMIT_AUTOMATIC_SEARCH,
      Name: customer.name,
      ...(customer.phone ? { Phone: customer.phone } : {}),
      ...(email ? { EmailAddress: email } : {}),
    },
    Language: SUMIT_LANGUAGE_HEBREW,
    Date: paidAt,
    Description: description,
    ExternalReference: externalReference,
    // טיוטה לבדיקות: לא מקבלת מספר מסמך רשמי ולא נשלחת במייל
    ...(isDraft ? { IsDraft: true } : {}),
    ...(email
      ? { SendByEmail: { EmailAddress: email, Original: true, SendAsPaymentRequest: false } }
      : {}),
  };

  return {
    Credentials: { CompanyID: Number(companyId), APIKey: apiKey },
    Details: details,
    Items: [
      {
        Quantity: 1,
        UnitPrice: total,
        TotalPrice: total,
        Description: description,
        Item: { Name: 'השכרת מרחב', SearchMode: SUMIT_AUTOMATIC_SEARCH },
      },
    ],
    Payments: [buildPaymentEntry({ method: paymentMethod, amount: total, paidAt, reference })],
    VATIncluded: vatIncluded,
    ...(vatRate !== undefined ? { VATRate: vatRate } : {}),
  };
}
