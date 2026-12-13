import { describe, expect, it } from 'vitest';
import {
  MAIN_CHOICES,
  createInitialState,
  detectIntent,
  processMessage,
  startConversation,
} from './conversation.js';

describe('whatsapp bot conversation', () => {
  it('opens with a warm welcome and three main choices', () => {
    const out = startConversation();
    expect(out.messages[0].text).toMatch(/שורשים/);
    expect(out.choices).toEqual(MAIN_CHOICES);
    expect(out.state.step).toBe('main_menu');
  });

  it('routes booking choice to the site link', () => {
    const started = startConversation();
    const out = processMessage(started.state, { choiceId: 'booking' });
    expect(out.messages.some((m) => m.text.includes('clinic-app-fawn-ten.vercel.app'))).toBe(true);
    expect(out.state.lastIntent).toBe('booking');
  });

  it('detects Hebrew free-text intents', () => {
    expect(detectIntent('אפשר לשריין משמרת?')).toBe('booking');
    expect(detectIntent('מה יש במקום')).toBe('about');
    expect(detectIntent('אזור אישי')).toBe('personal');
    expect(detectIntent('תשלום בביט')).toBe('payment');
    expect(detectIntent('לדבר עם שלי')).toBe('human');
  });

  it('collects a short note after asking to talk to Shelly', () => {
    const human = processMessage(createInitialState(), { choiceId: 'human' });
    expect(human.state.step).toBe('awaiting_human_note');
    const note = processMessage(human.state, { text: 'שאלה על מחיר חודשי' });
    expect(note.messages[0].text).toMatch(/קיבלתי/);
    expect(note.state.step).toBe('after_help');
  });

  it('falls back kindly when confused', () => {
    const out = processMessage(createInitialState(), { text: 'בננות סגולות' });
    expect(out.messages[0].text).toMatch(/לא בטוחה/);
    expect(out.choices).toEqual(MAIN_CHOICES);
  });
});
