import React, { useState } from 'react';
import { Send, Loader2, Volume2, ShieldAlert, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { useApp } from '../contexts/AppContext';
import { LANGUAGES, speakText } from '../lib/i18n';

interface ChatMessage {
  role: 'user' | 'model';
  text: string;
}

const QUICK_PROMPTS = [
  'What PPE should farmers wear when spraying organophosphates?',
  'How do I wash skin and clothes safely after accidental pesticide splashes?',
  'Explain how SHAP feature contributions work in simple terms.',
  'What are safe pesticide storage practices to protect children at home?',
  'Explain the difference between organophosphates and pyrethroids.',
];

export function AISafetyAssistantPage() {
  const { language, setLanguage, simpleMode, setSimpleMode, setActiveModule } = useApp();
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: 'model',
      text: 'Welcome to the AgroShield AI Educational Safety Assistant. Ask questions about protective equipment, safe spraying habits, pesticide categories, or how to read your SHAP risk report in English, Kannada, Malayalam, Hindi, Tamil, or Telugu. Note: I provide educational information only and cannot diagnose poisoning or prescribe medicines.',
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);

  const sendMessage = async (textToSend: string) => {
    const clean = textToSend.trim();
    if (!clean || loading) return;

    const nextHistory: ChatMessage[] = [...messages, { role: 'user', text: clean }];
    setMessages(nextHistory);
    setInput('');
    setLoading(true);

    try {
      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: clean,
          language,
          simpleMode,
          history: messages.slice(-6),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Assistant service unavailable.');
      setMessages([...nextHistory, { role: 'model', text: data.reply }]);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unable to reach AI assistant.';
      toast.error(msg);
      setMessages([
        ...nextHistory,
        {
          role: 'model',
          text: `Service notice: ${msg} For urgent medical concerns, call 108 or 112 immediately.`,
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Educational Gemini Assistant · Separate from Supervised ML Risk Engine · Zero PII Sent
          </p>
          <h2 className="text-2xl font-bold tracking-tight mt-0.5">AI Pesticide Safety Assistant</h2>
        </div>
        <div className="flex items-center gap-3 text-xs">
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={simpleMode}
              onChange={(e) => setSimpleMode(e.target.checked)}
              className="rounded border-slate-300 text-emerald-700"
            />
            <span>Simple Language</span>
          </label>
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value as typeof language)}
            className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-emerald-900 bg-white dark:bg-[#0F1E17]"
          >
            {LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>
                {l.native} ({l.label})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Strict Medical Boundary Banner */}
      <div className="p-3.5 rounded-xl border border-amber-300 dark:border-amber-900 bg-amber-50/70 dark:bg-amber-950/30 text-xs text-amber-950 dark:text-amber-200 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0" />
          <span>
            Educational guidance only — do not enter patient names or phone numbers. Cannot diagnose or prescribe.
          </span>
        </div>
        <button
          type="button"
          onClick={() => setActiveModule('emergency')}
          className="font-semibold text-red-700 dark:text-red-400 underline cursor-pointer"
        >
          Need Urgent Help? (108 / 112)
        </button>
      </div>

      {/* Quick Prompts */}
      <div className="flex flex-wrap gap-2">
        {QUICK_PROMPTS.map((q) => (
          <button
            key={q}
            type="button"
            onClick={() => sendMessage(q)}
            className="px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-emerald-900 bg-white dark:bg-[#0F1E17] hover:border-emerald-600 text-left cursor-pointer"
          >
            {q}
          </button>
        ))}
      </div>

      {/* Chat Thread */}
      <div className="rounded-2xl bg-white dark:bg-[#0F1E17] border border-slate-200 dark:border-emerald-950 flex flex-col h-[480px]">
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {messages.map((m, idx) => (
            <div
              key={idx}
              className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[82%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                  m.role === 'user'
                    ? 'bg-[#0D3B2A] text-white'
                    : 'bg-[#F8FAF9] dark:bg-[#0B1712] border border-slate-200 dark:border-emerald-950 text-slate-800 dark:text-slate-100'
                }`}
              >
                {m.text}
                {m.role === 'model' && (
                  <div className="mt-2 pt-1.5 border-t border-slate-200/60 dark:border-emerald-950 flex items-center justify-between text-[11px] text-slate-400">
                    <span className="inline-flex items-center gap-1">
                      <Sparkles className="w-3 h-3 text-emerald-600" />
                      Educational Guide
                    </span>
                    <button
                      type="button"
                      onClick={() => speakText(m.text, language)}
                      className="inline-flex items-center gap-1 hover:text-emerald-700 cursor-pointer"
                    >
                      <Volume2 className="w-3 h-3" />
                      <span>Listen</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}
          {loading && (
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <Loader2 className="w-4 h-4 animate-spin text-emerald-700" />
              <span>Drafting safety guidance...</span>
            </div>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage(input);
          }}
          className="p-3.5 border-t border-slate-200 dark:border-emerald-950 flex items-center gap-2"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about PPE, safe spraying, chemical classes, or emergency preparation..."
            className="flex-1 px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-emerald-900 bg-transparent focus:outline-none focus:ring-2 focus:ring-emerald-600"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold text-white bg-[#0D3B2A] hover:bg-[#14533C] dark:bg-emerald-600 rounded-xl disabled:opacity-50 cursor-pointer"
          >
            <Send className="w-4 h-4" />
            <span className="hidden sm:inline">Send</span>
          </button>
        </form>
      </div>
    </div>
  );
}
