# תכנית בדיקות — Clinic App

מטרה: רגרסיה + E2E ברמת CI שמגנים על אבטחה, פונקציונליות, משאבים/רקע, ומניעת כפילויות (דאבל בוקינג / חיוב כפול / מידע שגוי).

## שכבות

| שכבה | כלי | מתי רץ | מה בודקים |
|------|-----|--------|-----------|
| Unit / Regression logic | Vitest | כל PR + push | מחירים, חסימות, דאבל-בוקינג, ולידציה, מניעת שמירה כפולה |
| E2E UI | Playwright | כל PR אחרי unit | מסלולי הזמנה, אבמין, אבטחת גישה, שריון בודד |
| E2E Admin (auth) | Playwright | כשיש `ADMIN_EMAIL`/`ADMIN_PASSWORD` | login, יומן, רשימה, מחירים, חסימות, logout |
| Lint | ESLint | כל PR | איכות קוד בסיסית |
| CI | GitHub Actions `.github/workflows/ci.yml` | push/PR ל-main | כל הנ״ל |

## פקודות מקומיות

```bash
npm run test:unit      # לוגיקה + רגרסיה
npm run build && npm run test:e2e   # E2E מול preview
ADMIN_EMAIL='you@example.com' ADMIN_PASSWORD='***' npm run test:e2e  # כולל לוח ניהול
npm run test:ci        # כמו ב-CI
```

## מטריצת סיכונים

### 1) אבטחה
- [x] `/admin` לא נפתח בלי login
- [x] כניסה עם סיסמה שגויה נשארת במסך login
- [x] אתר הזמנות ציבורי בלי auth
- [x] אין `service_role` ב-HTML
- [x] E2E מנהלת: התחברות אמיתית → לוח ניהול/יומן (כשיש secrets)
- [x] E2E מנהלת: logout חוזר למסך כניסה
- [ ] **ידני / עתידי:** בדיקת RLS בסופבייס (anon לא מוחק paid; authenticated מנהלת בלבד)
- [ ] **עתידי:** משתמש authenticated שאינו המנהלת לא מקבל הרשאות יתר (אם יתווספו roles)

### 2) פונקציונליות
- [x] טעינת מותג + 4 מסלולים
- [x] מחירים על כרטיסים תואמים לברירת מחדל
- [x] מסלול יומי → פרטים → ולידציית שם/טלפון
- [x] מסלול חודשי מציג 3/4/5 ימים עם מחירים נכונים + סנכרון תאריכים מהיומן
- [x] שעתי: 60₪/שעה × 6 שעות = 360, משמרות 08:00–14:00 / 14:00–20:00
- [x] E2E: כיסוי כל 4 המסלולים (`e2e/plans-coverage.spec.js`)
- [x] ניווט חזרה מפרטים לא משאיר מסך תשלום
- [x] E2E מנהלת: מעבר יומן ↔ רשימה סוגר עריכה
- [x] E2E מנהלת: הזמנה אחרונה + סינון תאריך
- [x] E2E מנהלת: טאבי מחירים + חסימת משמרות
- [x] עמוד נחיתה לפני מסלולים + CTA להזמנה / וואטסאפ / אזור אישי
- [x] אזור אישי: OTP ב־SMS (Supabase Phone Auth) + קיבוץ סדרות
- [x] E2E אזור אישי: ביטול שמור מיד / בקשת ביטול לשולם / ביטול הדיאלוג (`e2e/personal-cancel.spec.js`)
- [x] Unit: `getCustomerCancelAction` (`src/lib/personalBookings.test.js`)
- [x] סדרות הזמנה (`series_id`) + פאנל סדרה באדמין + קיבוץ ברשימה
- [ ] **ידני:** עריכת תאריך למועד תפוס באדמין → שגיאה בלי הצלחה מדומה
- [ ] **ידני:** OTP אמיתי אחרי חיבור Twilio בסופבייס

### 3) משאבים / רקע / תצוגה
- [x] תמונת קליניקה מוצגת; גם בכשל העמוד נשאר שמיש
- [x] אין כפילות כרטיסי מסלול ב-DOM
- [ ] **עתידי:** בדיקת Lighthouse/bundle size ב-CI (אופציונלי)

### 4) אין מידע כפול / מידע שגוי
- [x] מזהי pricing ייחודיים
- [x] `hourly` לתצוגה ≠ `hourly_shift` לחיוב (60 מול 260)
- [x] override ממסד משנה תצוגה וחיוב יחד
- [x] E2E: אין כפילות כותרות מסלול

### 5) אין דאבל-בוקינג
- [x] Unit: paid חוסם אותה משמרת
- [x] Unit: morning לא חוסם afternoon
- [x] Unit: full-day חופף למשמרת חלקית
- [x] Unit: reserved ישן (>10 דק׳) לא חוסם
- [x] Unit: blocked_slots חוסם
- [x] Unit: `findDuplicateActiveBookings` מזהה כפילויות בנתונים
- [x] DB: `create_booking_safe` + trigger + advisory lock (`supabase/prevent-double-booking.sql`)
- [x] Unit: מיפוי שגיאות `slot_already_booked` / `slot_blocked`
- [x] Unit: מיפוי edge cases (API key / JWT / RLS / רשת / auth)
- [x] Unit: ולידציית טופס עריכת הזמנה באדמין
- [x] E2E: login עם credentials שגויים → הודעת עברית
- [x] E2E: שריון ציבורי עם `slot_already_booked` / invalid API key → באנר שגיאה
- [x] E2E מנהלת: PATCH כושל / ולידציה בטופס עריכה (כשיש secrets)

### 6) אין חיוב כפול
- [x] Unit: `canStartSave` חוסם כש-`isSaving`
- [x] E2E: כפתור השריון disabled בזמן שמירה (עם mock ל-API)
- [ ] **עתידי:** אחרי סליקה אמיתית — idempotency key / webhook חד-פעמי

## קבצי בדיקות

- `src/clinicConfig.test.js`
- `src/lib/bookingRules.test.js`
- `e2e/public-booking.spec.js`
- `e2e/admin-security.spec.js`
- `e2e/admin-dashboard.spec.js` (+ `e2e/helpers/adminAuth.js`)
- `e2e/regression-guards.spec.js`

## Secrets ל-CI (מומלץ)

ב-GitHub → Settings → Secrets:
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`
- `ADMIN_EMAIL` — משתמש מנהלת ב-Supabase Auth
- `ADMIN_PASSWORD`

בלי `VITE_*` הבילד משתמש בערכי CI דמה (מספיק לרוב בדיקות ה-UI).  
בלי `ADMIN_*` בדיקות לוח הניהול המחוברות **מדלגות** (`describe.skip`) וה-CI עדיין ירוק.

## SQL להריץ בסופבייס (סדר)

1. `supabase/prevent-double-booking.sql`
2. `supabase/booking-series.sql`
3. `supabase/admin-edit-bypass-blocks.sql`
4. `supabase/series-hold-slots.sql`
5. `supabase/personal-area-lookup.sql` — חיפוש אזור אישי לפי טלפון (legacy)
6. `supabase/personal-area-otp.sql` — `get_my_bookings()` אחרי Phone OTP
7. `supabase/revoke-phone-lookup-anon.sql` — אחרי OTP חי: ביטול `get_bookings_by_phone` ל־anon
8. `supabase/personal-area-cancel.sql` — ביטול מועד שמור (reserved) / בקשת ביטול למועד ששולם (paid) מהאזור האישי
9. `supabase/admin-only.sql` — **חובה אחרי OTP**: רק מנהלת (אימייל ב-`admin_users`) מנהלת הזמנות; לקוח מחובר ב-OTP נחשב כמו אורח. לפני ההרצה להחליף את האימייל בסקריפט. בדיקה: `select public.is_admin();` → `true` כשמחוברים כמנהלת.
10. `supabase/receipts.sql` — טבלת `receipts` (קבלות Sumit), עמודות `paid_at` / `payment_method` ב-`bookings`. לא לפרוס לפרודקשן לפני בדיקה בחשבון הבדיקה של Sumit.
11. `supabase/stop-public-mark-paid.sql` — אורח לא מסמן הזמנה כשולמה (אחרי הסרת מסך התשלום המדומה)

### קבלות Sumit — בדיקות לפני פרודקשן
- [ ] `SUMIT_COMPANY_ID`, `SUMIT_API_KEY` (Sensitive), `SUPABASE_SERVICE_ROLE_KEY` (Sensitive) ב-Vercel, Production.
- [ ] אימות שדה `Status` בתשובת Sumit (הקוד מניח `0` = הצלחה) וצורת `Payments` מול חשבון בדיקה.
- [ ] בדיקה ב-Preview: `/api/issue-receipt` מגיע לפונקציה ולא נכתב מחדש ל-`index.html` (בגלל ה-rewrite ב-`vercel.json`).
- [ ] הפקת קבלה לביט / העברה / אשראי, עם ובלי אימייל; לחיצה כפולה לא מפיקה שתי קבלות.
- [ ] סדרה של 4 תאריכים → קבלה אחת על הסכום המלא.
- [ ] כשל מול Sumit → הקבלה מסומנת `failed` וההזמנה לא מסומנת שולמה.
- [ ] לקוחה שאימתה OTP (לא מנהלת) מקבלת 403 מ-`/api/issue-receipt`.

### הפעלת OTP בסופבייס
1. Authentication → Providers → **Phone** → Enable
2. לחבר **Twilio Verify** (Account SID, Auth Token, Verify Service SID)
3. להריץ `personal-area-otp.sql`
4. לבדוק באזור האישי: טלפון → SMS → קוד → הזמנות
5. להריץ `revoke-phone-lookup-anon.sql`

## מה עדיין לא אוטומטי (backlog)

1. בדיקת RLS end-to-end מול פרויקט Supabase ייעודי ל-CI
2. E2E מקבילי: שני דפדפנים משריינים אותה משמרת (מוודא שרק אחד מצליח)
3. סליקה אמיתית + מניעת חיוב כפול ברמת ספק התשלום
4. E2E: ביטול/עריכת הזמנה ספציפית ביומן (דורש seed נתונים)
5. צמצום `public read bookings` אחרי מעבר ל־RPC לזמינות בלבד
