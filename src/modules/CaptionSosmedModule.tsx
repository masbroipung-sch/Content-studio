import React, { useEffect, useState } from 'react';
import { CalendarHeart, CheckCircle2, Lightbulb, MessageCircleHeart, NotebookPen } from 'lucide-react';
import { CaptionUploadAssistantPanel } from '../components/CaptionUploadAssistantPanel';
import { useWorkspace } from '../context/WorkspaceContext';
import type { HighDemandContentAngle } from '../types';

export function CaptionSosmedModule() {
  const {
    ideas,
    scripts,
    savePlannerItem,
    setActiveModule,
    selectedPlanForCaption,
    setSelectedPlanForCaption,
  } = useWorkspace();
  const [selectedTitle, setSelectedTitle] = useState('');
  const [selectedContext, setSelectedContext] = useState('');
  const [selectedAudience, setSelectedAudience] = useState('Siswa SD, Orang Tua, & Guru Indonesia');
  const [selectedUploadDate, setSelectedUploadDate] = useState('');
  const [scheduledMessage, setScheduledMessage] = useState('');

  useEffect(() => {
    if (!selectedPlanForCaption) return;
    const plan = selectedPlanForCaption;
    const linkedScript = scripts.find(
      (s) =>
        s.plannerId === plan.id ||
        (plan.ideaId && s.ideaId === plan.ideaId) ||
        s.title.trim().toLowerCase() === plan.title.trim().toLowerCase(),
    );
    const linkedIdea = ideas.find(
      (i) =>
        i.id === plan.ideaId ||
        i.title.trim().toLowerCase() === plan.title.trim().toLowerCase(),
    );

    setSelectedTitle(plan.title);
    if (linkedScript) {
      setSelectedContext(linkedScript.keyMessage || linkedScript.narrationText.slice(0, 600));
      setSelectedAudience(
        linkedScript.targetAudience || linkedIdea?.targetAudience || 'Siswa SD, Orang Tua, & Guru Indonesia',
      );
    } else if (linkedIdea) {
      setSelectedContext(`${linkedIdea.hook} — ${linkedIdea.summary}`);
      setSelectedAudience(linkedIdea.targetAudience || 'Siswa SD, Orang Tua, & Guru Indonesia');
    } else {
      setSelectedContext(plan.notes || `${plan.format} — ${plan.title}`);
    }
    setSelectedUploadDate(plan.scheduledDate || '');
    setSelectedPlanForCaption(null);
  }, [selectedPlanForCaption, scripts, ideas, setSelectedPlanForCaption]);

  const handleScheduleFromAngle = async (
    angle: HighDemandContentAngle,
    targetDate?: string,
  ) => {
    const chosenDate = targetDate || new Date().toISOString().slice(0, 10);
    const day = Number(chosenDate.slice(8, 10)) || 1;
    const weekNum = Math.min(4, Math.ceil(day / 7));

    await savePlannerItem({
      ideaId: '',
      analysisId: '',
      title: angle.titleIdea,
      format: angle.format || 'Video edukasi singkat',
      scheduledDate: chosenDate,
      deadlineDate: chosenDate,
      weekLabel: `Minggu ${weekNum}`,
      monthKey: chosenDate.slice(0, 7),
      status: 'Terjadwal',
      notes: `[Saran Audiens Ramai] Hook: ${angle.hookAngle} — ${angle.whyHighAudience}`,
    });

    setScheduledMessage(
      `"${angle.titleIdea}" berhasil masuk ke Jadwal Upload (${chosenDate}).`,
    );
    setTimeout(() => setScheduledMessage(''), 4000);
  };

  const quickSources = [
    ...scripts.slice(0, 3).map((s) => ({
      id: `script:${s.id}`,
      kind: 'Naskah',
      title: s.title,
      context: s.keyMessage || s.narrationText.slice(0, 400),
      audience: s.targetAudience || 'Siswa SD, Orang Tua, & Guru Indonesia',
    })),
    ...ideas.slice(0, 3).map((i) => ({
      id: `idea:${i.id}`,
      kind: 'Ide',
      title: i.title,
      context: `${i.hook} — ${i.summary}`,
      audience: i.targetAudience || 'Siswa SD, Orang Tua, & Guru Indonesia',
    })),
  ].slice(0, 5);

  return (
    <div className="space-y-4">
      {/* Compact Telegram-inspired Intro & Quick Source Bar */}
      <div className="glass-panel rounded-[26px] p-4 sm:p-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-[14px] bg-gradient-to-br from-[#38BDF8] to-[#0284C7] text-white shadow-md shadow-sky-500/25 flex items-center justify-center shrink-0">
              <MessageCircleHeart className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">Ruang Caption Sosmed</h2>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                Caption singkat ber-hook yang mudah dibaca, disalin, dan dijadwalkan.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setActiveModule('planner')}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full glass-violet hover:brightness-98 text-xs font-semibold text-violet-950 dark:text-violet-200 cursor-pointer whitespace-nowrap shrink-0"
          >
            <CalendarHeart className="w-4 h-4 text-violet-700 dark:text-violet-300" />
            <span>Lihat Jadwal Upload</span>
          </button>
        </div>

        {quickSources.length > 0 && (
          <div className="pt-2 border-t border-white/60 dark:border-white/10 flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 mr-1">Isi cepat:</span>
            {quickSources.map((src) => (
              <button
                key={src.id}
                type="button"
                onClick={() => {
                  setSelectedTitle(src.title);
                  setSelectedContext(src.context);
                  setSelectedAudience(src.audience);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full glass-input hover:bg-white dark:hover:bg-slate-700/70 text-xs font-medium text-slate-800 dark:text-slate-200 cursor-pointer transition-all max-w-[230px]"
              >
                {src.kind === 'Naskah' ? (
                  <NotebookPen className="w-3 h-3 text-sky-600 dark:text-sky-400 shrink-0" />
                ) : (
                  <Lightbulb className="w-3 h-3 text-pink-600 dark:text-pink-400 shrink-0" />
                )}
                <span className="truncate">{src.title}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {scheduledMessage && (
        <div className="glass-emerald rounded-2xl px-4 py-3 text-xs font-medium text-emerald-950 dark:text-emerald-200 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-300 shrink-0" />
            <span>{scheduledMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setActiveModule('planner')}
            className="text-xs font-bold text-emerald-800 dark:text-emerald-300 hover:underline cursor-pointer"
          >
            Buka Jadwal Upload →
          </button>
        </div>
      )}

      <CaptionUploadAssistantPanel
        initialTitle={selectedTitle}
        initialContext={selectedContext}
        initialAudience={selectedAudience}
        initialUploadDate={selectedUploadDate}
        onScheduleAngle={handleScheduleFromAngle}
      />
    </div>
  );
}
