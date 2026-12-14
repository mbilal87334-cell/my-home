import { useEffect, useState, useCallback, useRef } from 'react';
import { Bot, Send, Sparkles, Trash2, Database, User } from 'lucide-react';
import { api } from '../services/api';
import { formatDateDisplay } from '../utils/format';
import { useLabel } from '../i18n/translations';
import { PageHeader, SectionCard, Button } from '../components/ui';

const QUICK_PROMPTS = [
  'Give me a complete budget and spending summary',
  'Compare Ground Floor vs First Floor vs Second Floor expenses',
  'What is our budget overrun forecast and future estimate?',
  'Which bills and worker wages are pending right now?',
  'Check material inventory and low stock alerts',
  'Status of timeline tasks, overdue items, and safety inspections',
];

export default function AiAssistant({ project, lang }) {
  const L = useLabel(lang);
  const [messages, setMessages] = useState([]);
  const [llmEnabled, setLlmEnabled] = useState(false);
  const [loading, setLoading] = useState(true);
  const [input, setInput] = useState('');
  const [asking, setAsking] = useState(false);
  const [errMsg, setErrMsg] = useState('');
  const endRef = useRef(null);

  const loadHistory = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getAssistantHistory();
      setMessages(res.messages || []);
      setLlmEnabled(Boolean(res.llm_enabled));
    } catch (err) {
      setErrMsg(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const sendQuestion = async (text) => {
    const clean = String(text || '').trim();
    if (!clean || asking) return;
    setAsking(true);
    setErrMsg('');
    const tempUser = { id: `tmp-u-${Date.now()}`, role: 'user', content: clean };
    setMessages((prev) => [...prev, tempUser]);
    setInput('');
    try {
      const res = await api.askAssistant(clean);
      setMessages((prev) => [...prev, res.message]);
    } catch (err) {
      setErrMsg(err.message);
    } finally {
      setAsking(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={L('Database-Grounded Construction AI', 'தரவுத்தள அடிப்படையிலான AI உதவியாளர்')}
        title={L('AI Construction Assistant', 'AI கட்டுமான உதவியாளர்')}
        subtitle={L(
          `Ask questions about ${project?.project_name || 'your house'} — every figure comes directly from actual PostgreSQL/SQLite records.`,
          'உங்கள் வீட்டின் பட்ஜெட், தளம் வாரியான செலவு, கூலி நிலுவை & முன்னறிவிப்பு பற்றி நேரடியாகக் கேளுங்கள்.'
        )}
        actions={
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B162C] text-[#F3D88B] border border-[#C8A24D]/40 px-3 py-1.5 text-xs font-semibold">
              <Database className="h-3.5 w-3.5" />
              {llmEnabled ? 'Gemini + Live DB Grounded' : 'Live DB Analyst Engine'}
            </span>
            {messages.length > 0 && (
              <Button
                size="sm"
                variant="secondary"
                onClick={async () => {
                  await api.clearAssistantHistory();
                  setMessages([]);
                }}
              >
                <Trash2 className="h-3.5 w-3.5" /> Clear Chat
              </Button>
            )}
          </div>
        }
      />

      {/* Quick Prompts */}
      <div className="flex flex-wrap gap-2">
        {QUICK_PROMPTS.map((qp) => (
          <button
            key={qp}
            type="button"
            disabled={asking}
            onClick={() => sendQuestion(qp)}
            className="rounded-xl bg-white border border-[#C8A24D]/35 px-3 py-1.5 text-xs font-medium text-[#0B162C] hover:bg-[#FBF7EC] hover:border-[#C8A24D] transition shadow-xs"
          >
            <Sparkles className="inline h-3 w-3 text-[#C8A24D] mr-1" />
            {qp}
          </button>
        ))}
      </div>

      <SectionCard noPadding>
        <div className="h-[460px] sm:h-[520px] flex flex-col">
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4 bg-[#FAFBFD]">
            {loading ? (
              <div className="py-12 text-center text-sm text-[#5A657D]">Loading conversation...</div>
            ) : messages.length === 0 ? (
              <div className="py-12 text-center space-y-3 max-w-md mx-auto">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#0B162C] text-[#E6C574] shadow-md">
                  <Bot className="h-7 w-7" />
                </div>
                <h3 className="text-base font-bold text-[#0B162C]">
                  Ask Anything About Your Project
                </h3>
                <p className="text-xs text-[#5A657D] leading-relaxed">
                  Unlike generic chatbots, answers here are computed strictly from your verified house expenses,
                  floor allocations, material stock, worker balances, timeline tasks, and safety checklists.
                </p>
              </div>
            ) : (
              messages.map((m) => {
                const isUser = m.role === 'user';
                return (
                  <div key={m.id} className={`flex gap-3 ${isUser ? 'justify-end' : 'justify-start'}`}>
                    {!isUser && (
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#0B162C] text-[#E6C574]">
                        <Bot className="h-4 w-4" />
                      </div>
                    )}
                    <div
                      className={`max-w-[85%] sm:max-w-[75%] rounded-2xl px-4 py-3 text-xs sm:text-sm leading-relaxed space-y-2 ${
                        isUser
                          ? 'bg-[#0B162C] text-white rounded-br-xs'
                          : 'bg-white border border-[#0B162C]/10 text-[#0B162C] shadow-xs rounded-bl-xs'
                      }`}
                    >
                      <div className="whitespace-pre-wrap">{m.content}</div>
                      {!isUser && Array.isArray(m.citations) && m.citations.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-2 border-t border-[#E5E9F0]">
                          {m.citations.map((c, idx) => (
                            <span
                              key={idx}
                              className="inline-flex items-center gap-1 rounded-md bg-[#FBF7EC] border border-[#C8A24D]/35 px-2 py-0.5 text-[10.5px] font-semibold text-[#8C6D1F]"
                            >
                              {c.label}: {c.value}
                            </span>
                          ))}
                        </div>
                      )}
                      {m.created_at && (
                        <p className={`text-[10px] ${isUser ? 'text-slate-300' : 'text-[#64748B]'}`}>
                          {formatDateDisplay(m.created_at)}
                        </p>
                      )}
                    </div>
                    {isUser && (
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#C8A24D] text-[#0B162C]">
                        <User className="h-4 w-4" />
                      </div>
                    )}
                  </div>
                );
              })
            )}
            {asking && (
              <div className="flex items-center gap-2 text-xs text-[#5A657D]">
                <Bot className="h-4 w-4 text-[#C8A24D] animate-pulse" />
                Querying live project database...
              </div>
            )}
            <div ref={endRef} />
          </div>

          {errMsg && (
            <div className="px-4 py-2 bg-red-50 border-t border-red-200 text-xs text-red-700">{errMsg}</div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendQuestion(input);
            }}
            className="p-3 sm:p-4 border-t border-[#E5E9F0] bg-white flex items-center gap-2"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={L(
                'Ask about budget, floor spend, pending bills, worker dues, stock or overrun risk...',
                'பட்ஜெட், தளம் செலவு, பாக்கி பணம் அல்லது கூலி விவரங்களைக் கேளுங்கள்...'
              )}
              className="apple-input flex-1"
            />
            <Button type="submit" disabled={asking || !input.trim()} variant="primary">
              <Send className="h-4 w-4" /> Ask AI
            </Button>
          </form>
        </div>
      </SectionCard>
    </div>
  );
}
