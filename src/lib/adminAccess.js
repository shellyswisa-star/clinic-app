/**
 * האם המשתמש המחובר מורשה כמנהלת (RPC is_admin מ-supabase/admin-only.sql).
 * ההגנה האמיתית היא RLS בשרת; כאן רק מונעים מלקוח מחובר ב-OTP לראות מסך ניהול.
 *
 * עד שהסקריפט רץ ב-Supabase הפונקציה לא קיימת — אז לא נועלים את המנהלת בחוץ
 * (נכשלים פתוח רק על "פונקציה לא קיימת", לא על שום שגיאה אחרת).
 */
export async function checkIsAdmin(client) {
  const { data, error } = await client.rpc('is_admin');
  if (!error) return data === true;

  const code = error.code || '';
  const message = String(error.message || '');
  const missing =
    code === 'PGRST202' ||
    code === '42883' ||
    /could not find the function|function .* does not exist/i.test(message);

  return missing;
}
