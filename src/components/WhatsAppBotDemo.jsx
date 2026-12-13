import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { processMessage, startConversation } from '../lib/whatsappBot/conversation.js';

/**
 * דמו מקומי לבוט הוואטסאפ — אותה לוגיקת שיחה, בלי Meta.
 */
export default function WhatsAppBotDemo() {
  const [state, setState] = useState(null);
  const [choices, setChoices] = useState([]);
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState('');
  const bottomRef = useRef(null);
  const startedRef = useRef(false);

  function appendBot(result) {
    setState(result.state);
    setChoices(result.choices || []);
    setMessages((prev) => [
      ...prev,
      ...result.messages.map((m) => ({ role: 'bot', text: m.text })),
    ]);
  }

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    appendBot(startConversation());
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, choices]);

  function sendChoice(choiceId) {
    if (!state) return;
    setMessages((prev) => {
      const label = (choices || []).find((c) => c.id === choiceId)?.label || choiceId;
      return [...prev, { role: 'user', text: label }];
    });
    appendBot(processMessage(state, { choiceId }));
  }

  function sendText(e) {
    e.preventDefault();
    const text = draft.trim();
    if (!text || !state) return;
    setDraft('');
    setMessages((prev) => [...prev, { role: 'user', text }]);
    appendBot(processMessage(state, { text }));
  }

  return (
    <div dir="rtl" className="min-h-screen bg-[#f3ebe3] text-[#4a3e3d]" data-testid="whatsapp-bot-demo">
      <div className="max-w-md mx-auto min-h-screen flex flex-col shadow-sm bg-[#ece5dd]">
        <header className="bg-[#075e54] text-white px-4 py-3 flex items-center gap-3">
          <Link
            to="/"
            className="text-white/90 text-sm hover:text-white"
            data-testid="bot-demo-back"
          >
            ← חזרה
          </Link>
          <div className="flex-1 text-right">
            <p className="font-semibold leading-tight">שורשים</p>
            <p className="text-[11px] text-white/80">בוט מענה ראשוני · דמו</p>
          </div>
          <div
            className="w-10 h-10 rounded-full bg-[#128c7e] flex items-center justify-center text-lg"
            aria-hidden="true"
          >
            🌿
          </div>
        </header>

        <div className="flex-1 overflow-y-auto px-3 py-4 space-y-2">
          {messages.map((m, i) => (
            <div
              key={`${m.role}-${i}`}
              className={`flex ${m.role === 'user' ? 'justify-start' : 'justify-end'}`}
            >
              <div
                className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-wrap shadow-sm ${
                  m.role === 'user'
                    ? 'bg-[#dcf8c6] rounded-br-md'
                    : 'bg-white rounded-bl-md'
                }`}
              >
                {m.text}
              </div>
            </div>
          ))}

          {choices?.length > 0 && (
            <div className="flex flex-wrap gap-2 justify-end pt-2" data-testid="bot-choices">
              {choices.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => sendChoice(c.id)}
                  className="rounded-full border border-[#128c7e] bg-white px-3.5 py-1.5 text-sm text-[#075e54] font-medium hover:bg-[#e7f7f3] cursor-pointer"
                >
                  {c.label}
                </button>
              ))}
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        <form
          onSubmit={sendText}
          className="bg-[#f0f0f0] px-3 py-2 flex gap-2 items-center border-t border-black/5"
        >
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="כתבו הודעה..."
            className="flex-1 rounded-full bg-white px-4 py-2.5 text-sm outline-none border border-black/5"
            data-testid="bot-demo-input"
            aria-label="הודעה לבוט"
          />
          <button
            type="submit"
            className="rounded-full bg-[#128c7e] text-white px-4 py-2.5 text-sm font-semibold hover:bg-[#0e7a6e] cursor-pointer"
            data-testid="bot-demo-send"
          >
            שליחה
          </button>
        </form>
      </div>
    </div>
  );
}
