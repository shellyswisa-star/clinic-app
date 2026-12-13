/* global process */
/**
 * Webhook ל-WhatsApp Business Cloud.
 * אותה לוגיקת שיחה כמו בדמו — מוכנה לחיבור Meta כשיהיו המפתחות.
 *
 * משתני סביבה ב-Vercel:
 * - WHATSAPP_VERIFY_TOKEN
 * - WHATSAPP_ACCESS_TOKEN
 * - WHATSAPP_PHONE_NUMBER_ID
 * - WHATSAPP_APP_SECRET (מומלץ לאימות חתימה בהמשך)
 */
import { processMessage, startConversation } from '../../src/lib/whatsappBot/conversation.js';

/** זיכרון שיחה פשוט לתהליך השרת (להתנסות). בפרודקשן עדיף Redis/DB. */
const sessions = new Map();

function getSession(userId) {
  if (!sessions.has(userId)) {
    sessions.set(userId, { state: null });
  }
  return sessions.get(userId);
}

async function sendWhatsAppText(to, text) {
  const token = process.env.WHATSAPP_ACCESS_TOKEN;
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  if (!token || !phoneNumberId) {
    throw new Error('whatsapp_config_missing');
  }

  const res = await fetch(`https://graph.facebook.com/v21.0/${phoneNumberId}/messages`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      to,
      type: 'text',
      text: { body: text },
    }),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`whatsapp_send_failed_${res.status}:${body.slice(0, 200)}`);
  }
}

async function sendWhatsAppButtons(to, bodyText, choices) {
  const token = process.env.WHATSAPP_ACCESS_TOKEN;
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  if (!token || !phoneNumberId) {
    throw new Error('whatsapp_config_missing');
  }

  const buttons = (choices || []).slice(0, 3).map((c) => ({
    type: 'reply',
    reply: {
      id: c.id,
      title: String(c.label).slice(0, 20),
    },
  }));

  const res = await fetch(`https://graph.facebook.com/v21.0/${phoneNumberId}/messages`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      to,
      type: 'interactive',
      interactive: {
        type: 'button',
        body: { text: bodyText },
        action: { buttons },
      },
    }),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`whatsapp_send_failed_${res.status}:${body.slice(0, 200)}`);
  }
}

async function replyToUser(to, result) {
  const msgs = result.messages || [];
  const choices = result.choices || [];

  for (let i = 0; i < msgs.length; i += 1) {
    const isLast = i === msgs.length - 1;
    if (isLast && choices.length > 0 && choices.length <= 3) {
      await sendWhatsAppButtons(to, msgs[i].text, choices);
    } else {
      await sendWhatsAppText(to, msgs[i].text);
    }
  }

  if (choices.length > 3) {
    const lines = choices.map((c, idx) => `${idx + 1}. ${c.label}`).join('\n');
    await sendWhatsAppText(to, `אפשר גם לבחור:\n${lines}`);
  }
}

function extractIncoming(body) {
  const change = body?.entry?.[0]?.changes?.[0]?.value;
  const message = change?.messages?.[0];
  if (!message) return null;

  const from = message.from;
  if (message.type === 'interactive' && message.interactive?.button_reply) {
    return { from, choiceId: message.interactive.button_reply.id, text: '' };
  }
  if (message.type === 'text') {
    return { from, text: message.text?.body || '', choiceId: null };
  }
  return { from, text: '', choiceId: null };
}

export default async function handler(req, res) {
  if (req.method === 'GET') {
    const mode = String(req.query['hub.mode'] || '').trim();
    const token = String(req.query['hub.verify_token'] || '').trim();
    const challenge = req.query['hub.challenge'];
    const expected = String(process.env.WHATSAPP_VERIFY_TOKEN || '').trim();
    if (!expected) {
      console.error('[whatsapp-webhook] WHATSAPP_VERIFY_TOKEN missing');
      res.status(500).send('verify_token_not_configured');
      return;
    }
    if (mode === 'subscribe' && token && token === expected) {
      res.status(200).send(challenge);
      return;
    }
    console.error('[whatsapp-webhook] verify mismatch', {
      mode,
      tokenLen: token.length,
      expectedLen: expected.length,
    });
    res.status(403).send('Forbidden');
    return;
  }

  if (req.method !== 'POST') {
    res.status(405).json({ error: 'method_not_allowed' });
    return;
  }

  try {
    const incoming = extractIncoming(req.body);
    // תמיד 200 מהר ל-Meta, גם אם אין הודעה (סטטוסים וכו')
    if (!incoming) {
      res.status(200).json({ ok: true });
      return;
    }

    const session = getSession(incoming.from);
    let result;
    if (!session.state) {
      result = startConversation();
      // אם כבר כתבו משהו בפתיחה — מטפלים מיד אחרי הברכה
      if (incoming.text || incoming.choiceId) {
        session.state = result.state;
        result = processMessage(session.state, incoming);
      }
    } else {
      result = processMessage(session.state, incoming);
    }
    session.state = result.state;

    await replyToUser(incoming.from, result);
    res.status(200).json({ ok: true });
  } catch (err) {
    console.error('[whatsapp-webhook]', err?.message || err);
    res.status(200).json({ ok: true, deferred_error: true });
  }
}
