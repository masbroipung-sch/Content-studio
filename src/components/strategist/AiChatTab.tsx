import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Loader2,
  MessageSquareText,
  Send,
  Trash2,
} from 'lucide-react';
import {
  PERIOD_LABELS,
  type GrowthAnalyticsBundle,
} from '../../lib/growthStrategistData';
import type { GrowthChatMessage } from '../../types';

interface AiChatTabProps {
  bundle: GrowthAnalyticsBundle;
  messages: GrowthChatMessage[];
  sending: boolean;
  statusMsg: string;
  errorMsg: string;
  onSendQuestion: (question: string) => Promise<void>;
  onClearChat: () => void;
}

const STARTER_PROMPTS: string[] = [
  'Mengapa trafik konten saya menurun?',
  'Apa kesalahan dari konten dengan views rendah?',
  'Konten apa yang sebaiknya saya produksi minggu ini?',
  'Bagaimana meningkatkan engagement?',
  'Platform mana yang paling potensial?',
  'Analisis performa konten terbaik saya.',
  'Buatkan strategi pertumbuhan akun selama 30 hari.',
];

export function AiChatTab({
  bundle,
  messages,
  sending,
  statusMsg,
  errorMsg,
  onSendQuestion,
  onClearChat,
}: AiChatTabProps) {
  const [draft, setDraft] = useState('');
  const listEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    listEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, sending]);

  const submitQuestion = async (q: string) => {
    const clean = q.trim();
    if (!clean || sending) return;
    setDraft('');
    await onSendQuestion(clean);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void submitQuestion(draft);
    }
  };

  return (
    <div className="bg-white dark:bg-[#162126] border border-[#D5E6E7] dark:border-[#253740] rounded-xl flex flex-col min-h-[540px] max-h-[760px]">
      {/* Chat Top Bar */}
      <div className="px-5 py-3.5 border-b border-[#D5E6E7] dark:border-[#253740] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-[#E6F4F5] dark:bg-[#25A4B2]/14 border border-[#B4DCE0] dark:border-[#25A4B2]/30 text-[#0F7682] dark:text-[#25A4B2] flex items-center justify-center shrink-0">
            <MessageSquareText className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-[#1B2B31] dark:text-[#EAF2F4]">
              AI Growth Strategist Chat
            </h3>
            <p className="text-[11px] text-[#587078] dark:text-[#98AEB6] truncate">
              Konteks aktif: {bundle.connectedPlatformCount} platform · {bundle.totals.contentCount} konten ({PERIOD_LABELS[bundle.period]})
            </p>
          </div>
        </div>

        {messages.length > 0 && (
          <button
            type="button"
            onClick={onClearChat}
            disabled={sending}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#D5E6E7] dark:border-[#253740] text-[11px] font-medium text-[#587078] dark:text-[#98AEB6] hover:text-rose-600 dark:hover:text-rose-400 hover:bg-[#EDF6F6] dark:hover:bg-[#1B282E] disabled:opacity-50 cursor-pointer transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Bersihkan Riwayat</span>
          </button>
        )}
      </div>

      {/* Chat Messages Area */}
      <div className="flex-1 overflow-y-auto p-5 space-y-5">
        {messages.length === 0 ? (
          <div className="space-y-4 my-auto py-4">
            <div className="space-y-1">
              <p className="text-sm font-semibold text-[#1B2B31] dark:text-[#EAF2F4]">
                Tanyakan apa saja tentang performa &amp; strategi pertumbuhan akun Anda
              </p>
              <p className="text-xs text-[#587078] dark:text-[#98AEB6] max-w-2xl leading-relaxed">
                Setiap jawaban disusun berbasis data analitik aktual Anda (temuan data, interpretasi, faktor pendorong, rekomendasi konkret, prioritas tindakan, dan indikator yang dipantau) tanpa mencampur data tidak tersedia dengan nol.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {STARTER_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  disabled={sending || !bundle.hasAnyData}
                  onClick={() => void submitQuestion(prompt)}
                  className="text-left px-3.5 py-2.5 rounded-xl border border-[#D5E6E7] dark:border-[#253740] bg-[#F5FAFA] dark:bg-[#1B282E] hover:border-[#0F7682] dark:hover:border-[#25A4B2] text-xs font-medium text-[#1B2B31] dark:text-[#EAF2F4] disabled:opacity-50 cursor-pointer transition-colors"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg) =>
            msg.role === 'user' ? (
              <div key={msg.id} className="flex justify-end">
                <div className="max-w-[82%] rounded-xl rounded-tr-xs bg-[#0F7682] dark:bg-[#25A4B2] text-white dark:text-[#14171D] px-4 py-2.5 text-xs sm:text-[13px] leading-relaxed">
                  {msg.text}
                </div>
              </div>
            ) : (
              <div
                key={msg.id}
                className="rounded-xl border border-[#D5E6E7] dark:border-[#253740] bg-[#F5FAFA] dark:bg-[#1B282E] p-4 space-y-3.5"
              >
                {msg.text && (
                  <p className="text-xs sm:text-[13px] font-medium text-[#1B2B31] dark:text-[#EAF2F4] leading-relaxed">
                    {msg.text}
                  </p>
                )}

                {msg.structured && (
                  <div className="space-y-3 text-xs">
                    {/* 1. Temuan berdasarkan data */}
                    {msg.structured.dataFindings.length > 0 && (
                      <div className="space-y-1">
                        <p className="font-semibold text-[#1B2B31] dark:text-[#EAF2F4]">
                          1. Temuan Berdasarkan Data
                        </p>
                        <ul className="space-y-1 text-[#5A6475] dark:text-[#C5CCD6]">
                          {msg.structured.dataFindings.map((item, i) => (
                            <li key={i} className="flex items-start gap-2">
                              <span className="text-[#0F7682] dark:text-[#25A4B2] font-bold">•</span>
                              <span>{item}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {/* 2. Interpretasi */}
                    {msg.structured.interpretation && (
                      <div className="space-y-1">
                        <p className="font-semibold text-[#1B2B31] dark:text-[#EAF2F4]">
                          2. Interpretasi
                        </p>
                        <p className="text-[#5A6475] dark:text-[#C5CCD6] leading-relaxed">
                          {msg.structured.interpretation}
                        </p>
                      </div>
                    )}

                    {/* 3. Faktor yang mungkin memengaruhi performa */}
                    {msg.structured.possibleFactors.length > 0 && (
                      <div className="space-y-1">
                        <p className="font-semibold text-[#1B2B31] dark:text-[#EAF2F4]">
                          3. Faktor yang Mungkin Memengaruhi Performa
                        </p>
                        <ul className="space-y-1 text-[#5A6475] dark:text-[#C5CCD6]">
                          {msg.structured.possibleFactors.map((item, i) => (
                            <li key={i} className="flex items-start gap-2">
                              <span className="text-[#0F7682] dark:text-[#25A4B2] font-bold">•</span>
                              <span>{item}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {/* 4. Rekomendasi konkret & 5. Prioritas & 6. Indikator */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1">
                      <div className="rounded-lg border border-[#D5E6E7] dark:border-[#253740] bg-white dark:bg-[#162126] p-3 space-y-1.5">
                        <p className="font-semibold text-[#1B2B31] dark:text-[#EAF2F4]">
                          4. Rekomendasi Konkret
                        </p>
                        <ul className="space-y-1 text-[#5A6475] dark:text-[#C5CCD6]">
                          {msg.structured.concreteRecommendations.map((item, i) => (
                            <li key={i} className="flex items-start gap-1.5">
                              <span className="text-[#0F7682] dark:text-[#25A4B2] font-bold">•</span>
                              <span>{item}</span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      <div className="rounded-lg border border-[#D5E6E7] dark:border-[#253740] bg-white dark:bg-[#162126] p-3 space-y-1.5">
                        <p className="font-semibold text-[#1B2B31] dark:text-[#EAF2F4]">
                          5. Prioritas Tindakan
                        </p>
                        <ul className="space-y-1 text-[#5A6475] dark:text-[#C5CCD6]">
                          {msg.structured.actionPriorities.map((item, i) => (
                            <li key={i} className="flex items-start gap-1.5">
                              <span className="font-semibold text-[#0F7682] dark:text-[#25A4B2] tabular-nums">
                                {i + 1}.
                              </span>
                              <span>{item}</span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      <div className="rounded-lg border border-[#D5E6E7] dark:border-[#253740] bg-white dark:bg-[#162126] p-3 space-y-1.5">
                        <p className="font-semibold text-[#1B2B31] dark:text-[#EAF2F4]">
                          6. Indikator Keberhasilan
                        </p>
                        <ul className="space-y-1 text-[#5A6475] dark:text-[#C5CCD6]">
                          {msg.structured.successIndicators.map((item, i) => (
                            <li key={i} className="flex items-start gap-1.5">
                              <span className="text-emerald-600 dark:text-emerald-400 font-bold">•</span>
                              <span>{item}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>

                    {msg.structured.correlationNote && (
                      <p className="text-[11px] text-[#587078] dark:text-[#98AEB6] pt-2 border-t border-[#D5E6E7] dark:border-[#253740]">
                        Catatan Analitik: {msg.structured.correlationNote}
                      </p>
                    )}
                  </div>
                )}
              </div>
            ),
          )
        )}

        {sending && (
          <div className="flex items-center gap-2 text-xs text-[#587078] dark:text-[#98AEB6] py-2">
            <Loader2 className="w-4 h-4 animate-spin text-[#0F7682] dark:text-[#25A4B2]" />
            <span>{statusMsg || 'Menyiapkan jawaban berbasis data akun...'}</span>
          </div>
        )}

        {errorMsg && (
          <div className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-[#FDF3F3] dark:bg-rose-500/10 p-3 text-xs text-rose-800 dark:text-rose-200 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        <div ref={listEndRef} />
      </div>

      {/* Input Composer */}
      <div className="p-4 border-t border-[#D5E6E7] dark:border-[#253740] space-y-2">
        {messages.length > 0 && (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {STARTER_PROMPTS.slice(0, 4).map((prompt) => (
              <button
                key={prompt}
                type="button"
                disabled={sending || !bundle.hasAnyData}
                onClick={() => void submitQuestion(prompt)}
                className="px-2.5 py-1 rounded-lg border border-[#D5E6E7] dark:border-[#253740] bg-[#F5FAFA] dark:bg-[#1B282E] hover:border-[#0F7682] dark:hover:border-[#25A4B2] text-[11px] text-[#5A6475] dark:text-[#C5CCD6] whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 transition-colors"
              >
                {prompt}
              </button>
            ))}
          </div>
        )}

        <div className="flex items-end gap-2">
          <textarea
            rows={2}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={handleKeyDown}
            disabled={sending || !bundle.hasAnyData}
            placeholder={
              bundle.hasAnyData
                ? 'Tulis pertanyaan tentang trafik, hook, platform terbaik, atau strategi 30 hari...'
                : 'Hubungkan minimal 1 akun sosmed atau catat hasil tayang terlebih dahulu.'
            }
            className="flex-1 resize-none rounded-xl border border-[#D5E6E7] dark:border-[#253740] bg-[#F5FAFA] dark:bg-[#1B282E] px-3.5 py-2.5 text-xs sm:text-[13px] text-[#1B2B31] dark:text-[#EAF2F4] placeholder:text-[#587078] dark:placeholder:text-[#98AEB6] focus:outline-none focus:border-[#0F7682] dark:focus:border-[#25A4B2] disabled:opacity-60"
          />
          <button
            type="button"
            disabled={sending || !draft.trim() || !bundle.hasAnyData}
            onClick={() => void submitQuestion(draft)}
            className="inline-flex items-center justify-center gap-1.5 px-4 h-[42px] rounded-xl bg-[#0F7682] hover:bg-[#0B606B] dark:bg-[#25A4B2] dark:hover:bg-[#3BB6C4] disabled:opacity-50 text-white dark:text-[#14171D] text-xs font-medium cursor-pointer shrink-0 transition-colors"
          >
            {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            <span>Kirim</span>
          </button>
        </div>
      </div>
    </div>
  );
}
