/**
 * בוט שיחה ראשונית לקליניקת «שורשים» — נעים, קצר, ומכוון לעזרה אמיתית.
 * הלוגיקה טהורה (בלי תלות ב-WhatsApp) כדי שאפשר לבדוק בדמו ובבדיקות יחידה.
 */

export const SITE_URL =
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_PUBLIC_SITE_URL) ||
  'https://clinic-app-fawn-ten.vercel.app';

export const BOT_NAME = 'שורשים';

/** כפתורי תפריט ראשי (עד 3 בוואטסאפ) */
export const MAIN_CHOICES = [
  { id: 'booking', label: 'לשריין משמרת' },
  { id: 'about', label: 'לשמוע על המקום' },
  { id: 'more', label: 'משהו אחר' },
];

export const MORE_CHOICES = [
  { id: 'personal', label: 'האזור האישי' },
  { id: 'payment', label: 'תשלום / קבלה' },
  { id: 'human', label: 'לדבר עם שלי' },
];

export function createInitialState() {
  return {
    step: 'welcome',
    lastIntent: null,
  };
}

function normalize(text) {
  return String(text || '')
    .trim()
    .toLowerCase()
    .replace(/[׳']/g, '')
    .replace(/\s+/g, ' ');
}

/** זיהוי כוונה מטקסט חופשי בעברית פשוטה */
export function detectIntent(raw) {
  const t = normalize(raw);
  if (!t) return null;

  if (
    /^(1|שריון|לשריין|הזמנה|להזמין|מסלול|משמרת|תאריך|booking)/.test(t) ||
    t.includes('לשריין') ||
    t.includes('שריון') ||
    t.includes('הזמנ')
  ) {
    return 'booking';
  }
  if (
    /^(2|פרטים|מידע|על המקום|מרחב|קליניקה|מה יש)/.test(t) ||
    t.includes('מה כולל') ||
    t.includes('איפה') ||
    t.includes('שעות') ||
    t.includes('חניה')
  ) {
    return 'about';
  }
  if (t.includes('אזור אישי') || t.includes('ביטול') || t.includes('לשנות מועד') || t.includes('otp')) {
    return 'personal';
  }
  if (t.includes('תשלום') || t.includes('ביט') || t.includes('קבלה') || t.includes('העברה') || t.includes('אשראי')) {
    return 'payment';
  }
  if (
    t.includes('שלי') ||
    t.includes('אנושי') ||
    t.includes('מישהו') ||
    t.includes('נציג') ||
    t.includes('לדבר עם')
  ) {
    return 'human';
  }
  if (t.includes('משהו אחר') || t === '3' || t === 'אחר') {
    return 'more';
  }
  if (t.includes('תודה') || t.includes('ביי') || t.includes('להתראות') || t === 'יציאה') {
    return 'bye';
  }
  if (t.includes('תפריט') || t.includes('התחלה') || t === 'hi' || t === 'היי' || t === 'שלום') {
    return 'menu';
  }
  return null;
}

function reply(texts, { choices = null, state }) {
  return {
    state,
    messages: texts.map((text) => ({ text })),
    choices,
  };
}

function welcomeMessages() {
  return [
    `היי, כאן ${BOT_NAME} 🌿\nשמחה שפנית — אנחנו מרחב טיפולי שקט במושב אביאל.`,
    'איך אפשר לעזור היום?\nאפשר לבחור מהכפתורים, או פשוט לכתוב במילים שלך.',
  ];
}

function bookingReply(state) {
  return reply(
    [
      'מעולה, בוא נשריין לך מקום בנחת.',
      `כאן בוחרים מסלול ומועד ביומן:\n${SITE_URL}\n\nאם תיתקעי באמצע — כתבי «לדבר עם שלי» ואחבר אותך.`,
    ],
    {
      state: { ...state, step: 'after_help', lastIntent: 'booking' },
      choices: [
        { id: 'menu', label: 'חזרה לתפריט' },
        { id: 'human', label: 'לדבר עם שלי' },
      ],
    },
  );
}

function aboutReply(state) {
  return reply(
    [
      'המרחב שלנו כולל מטבח וסלון משותפים, חדר טיפולים נפרד עם מיטת טיפולים ושולחן עבודה, וחדר רחצה עם מקלחת.',
      "האווירה שקטה ונעימה — מתאימה לעבודה רצופה לאורך היום.\nא'–ה' 08:00–20:00 · מושב אביאל, אלונה · חניה במקום.",
      `רוצה לראות תמונות ולשריין?\n${SITE_URL}`,
    ],
    {
      state: { ...state, step: 'after_help', lastIntent: 'about' },
      choices: [
        { id: 'booking', label: 'לשריין משמרת' },
        { id: 'menu', label: 'חזרה לתפריט' },
        { id: 'human', label: 'לדבר עם שלי' },
      ],
    },
  );
}

function personalReply(state) {
  return reply(
    [
      'באזור האישי אפשר לראות הזמנות, לבטל מועד שמור, או לבקש ביטול למועד ששולם.',
      `נכנסים מהאתר עם מספר טלפון וקוד חד־פעמי ב־SMS:\n${SITE_URL}`,
    ],
    {
      state: { ...state, step: 'after_help', lastIntent: 'personal' },
      choices: [
        { id: 'menu', label: 'חזרה לתפריט' },
        { id: 'human', label: 'לדבר עם שלי' },
      ],
    },
  );
}

function paymentReply(state) {
  return reply(
    [
      'אחרי שריון באתר מקבלים הוראות תשלום (ביט / העברה / אשראי) ואפשר לכתוב לנו כאן כשהתשלום בוצע.',
      'קבלה מופקת אחרי אישור התשלום. אם משהו לא ברור — שלי תשמח לעזור.',
    ],
    {
      state: { ...state, step: 'after_help', lastIntent: 'payment' },
      choices: [
        { id: 'booking', label: 'לשריין משמרת' },
        { id: 'menu', label: 'חזרה לתפריט' },
        { id: 'human', label: 'לדבר עם שלי' },
      ],
    },
  );
}

function humanReply(state) {
  return reply(
    [
      'בשמחה אחבר אותך לשלי 💛\nכתבי כאן בקצרה במה מדובר, והיא תחזור אליך בהקדם האפשרי.',
      'בינתיים אפשר גם להמשיך באתר אם זה עוזר:\n' + SITE_URL,
    ],
    {
      state: { ...state, step: 'awaiting_human_note', lastIntent: 'human' },
      choices: [{ id: 'menu', label: 'חזרה לתפריט' }],
    },
  );
}

function moreMenu(state) {
  return reply(['בטח. מה עוד אפשר לעזור?'], {
    state: { ...state, step: 'more_menu', lastIntent: 'more' },
    choices: MORE_CHOICES,
  });
}

function mainMenu(state) {
  return reply(welcomeMessages(), {
    state: { ...state, step: 'main_menu', lastIntent: null },
    choices: MAIN_CHOICES,
  });
}

function byeReply(state) {
  return reply(['תודה שפנית 🌿\nשיהיה לך יום רגוע. אנחנו כאן כשתרצי.'], {
    state: { ...state, step: 'ended', lastIntent: 'bye' },
    choices: [{ id: 'menu', label: 'לפתוח שוב' }],
  });
}

function fallbackReply(state) {
  return reply(
    [
      'לא בטוחה שהבנתי לגמרי — וזה בסדר לגמרי.',
      'אפשר לבחור מהכפתורים, או לכתוב למשל: «לשריין», «על המקום», או «לדבר עם שלי».',
    ],
    {
      state: { ...state, step: 'main_menu' },
      choices: MAIN_CHOICES,
    },
  );
}

/**
 * @param {{ step?: string, lastIntent?: string|null }} state
 * @param {{ text?: string, choiceId?: string }} input
 */
export function processMessage(state, input = {}) {
  const current = state?.step ? state : createInitialState();
  const choiceId = input.choiceId || null;
  const text = input.text || '';

  if (current.step === 'welcome' && !choiceId && !text.trim()) {
    return mainMenu(current);
  }

  const intent = choiceId || detectIntent(text);

  if (current.step === 'awaiting_human_note' && !choiceId && text.trim()) {
    return reply(
      [
        'קיבלתי, תודה 🌿\nהעברתי את הפרטים לשלי — היא תחזור אליך בהקדם.',
        'אם תרצי בינתיים לחזור לתפריט, לחצי למטה.',
      ],
      {
        state: { ...current, step: 'after_help', lastIntent: 'human' },
        choices: [
          { id: 'menu', label: 'חזרה לתפריט' },
          { id: 'booking', label: 'לשריין משמרת' },
        ],
      },
    );
  }

  switch (intent) {
    case 'booking':
      return bookingReply(current);
    case 'about':
      return aboutReply(current);
    case 'personal':
      return personalReply(current);
    case 'payment':
      return paymentReply(current);
    case 'human':
      return humanReply(current);
    case 'more':
      return moreMenu(current);
    case 'menu':
      return mainMenu(current);
    case 'bye':
      return byeReply(current);
    default:
      if (!text.trim() && !choiceId) return mainMenu(current);
      return fallbackReply(current);
  }
}

/** הודעת פתיחה לשיחה חדשה */
export function startConversation() {
  return processMessage(createInitialState(), {});
}
