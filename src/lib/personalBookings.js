/**
 * פעולת ביטול שזמינה ללקוחה באזור האישי, לפי מצב ההזמנה.
 * - cancel:  שריון זמני (reserved) — מבוטל מיד ומשחרר את המשבצת
 * - request: שולם (paid) — נשלחת בקשה למנהלת, והיא מחזירה כסף ידנית
 * - pending: כבר נשלחה בקשת ביטול ממתינה
 * - null:    אין פעולה (בוטל / לא רלוונטי)
 */
export function getCustomerCancelAction(booking) {
  if (!booking || booking.status === 'cancelled') return null;
  if (booking.cancel_requested_at) return 'pending';
  if (booking.status === 'reserved') return 'cancel';
  if (booking.status === 'paid') return 'request';
  return null;
}

export const CANCEL_REQUEST_NOTE =
  'בקשת הביטול נשלחה למנהלת. היא תאשר ותחזור אלייך.';
