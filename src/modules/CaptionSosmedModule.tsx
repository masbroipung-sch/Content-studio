import React, { useEffect, useState } from 'react';
import { CalendarHeart, CheckCircle2, Lightbulb, MessageCircleHeart, NotebookPen } from 'lucide-react';
import { CaptionUploadAssistantPanel } from '../components/CaptionUploadAssistantPanel';
import { useWorkspace } from '../context/WorkspaceContext';
import {
  CONTENT_STATUS_TONES,
  getIdeaScheduleInfo,
  getScriptContentStatus,
  isFixedScheduleDate,
  type ContentStatusTone,
} from '../lib/uploadAssistantHelpers';
import type { HighDemandContentAngle } from '../types';

export function CaptionSosmedModule() {
  const {
    ideas,
    plannerItems,
    scripts,
    audios,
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
    setSelectedUploadDate(isFixedScheduleDate(plan.scheduledDate) ? plan.scheduledDate : '');
    setSelectedPlanForCaption(null);
  }, [selectedPlanForCaption, scripts, ideas, setSelectedPlanForCaption]);

  const handleScheduleFromAngle = async (
    angle: HighDemandContentAngle,
    targetDate?: string,
  ) => {
    const chosenDate = isFixedScheduleDate(targetDate)
      ? String(targetDate)
      : new Date().toISOString().slice(0, 10);
    const day = Number(chosenDate.slice(8, 10)) || 1;
    const weekNum = Math.min(4, Math.ceil(day / 7));

    await savePlannerItem(
      {
        ideaId: '',
        analysisId: '',
        title: angle.titleIdea,
        format: angle.format || 'Video edukasi singkat',
        scheduledDate: chosenDate,
        deadlineDate: chosenDate,
        weekLabel: `Minggu ${weekNum}`,
        monthKey: chosenDate.slice(0, 7),
        status: 'Terjadwal',
        notes: `[Caption · Saran Audiens Ramai] Hook: ${angle.hookAngle} — ${angle.whyHighAudience}`,
      },
      { source: 'caption' },
    );

    setScheduledMessage(
      `"${angle.titleIdea}" tercatat dengan tanggal upload fix (${chosenDate}) di Jadwal.`,
    );
    setTimeout(() => setScheduledMessage(''), 4000);
  };

  const quickSources: {
    id: string;
    kind: 'Naskah' | 'Ide';
    title: string;
    context: string;
    audience: string;
    statusShort: string;
    statusTone: ContentStatusTone;
  }[] = [
    ...scripts.slice(0, 3).map((s) => {
      const st = getScriptContentStatus(s, plannerItems, audios);
      return {
        id: `script:${s.id}`,
        kind: 'Naskah' as const,
        title: s.title,
        context: s.keyMessage || s.narrationText.slice(0, 400),
        audience: s.targetAudience || 'Siswa SD, Orang Tua, & Guru Indonesia',
        statusShort: st.shortLabel,
        statusTone: st.tone,
      };
    }),
    ...ideas.slice(0, 3).map((i) => {
      const info = getIdeaScheduleInfo(i, plannerItems, scripts, audios);
      return {
        id: `idea:${i.id}`,
        kind: 'Ide' as const,
        title: i.title,
        context: `${i.hook} — ${i.summary}`,
        audience: i.targetAudience || 'Siswa SD, Orang Tua, & Guru Indonesia',
        statusShort: info.shortLabel,
        statusTone: info.statusTone,
      };
    }),
  ].slice(0, 5);

  return (
    <div className="space-y-4">
      {/* Quiet Editorial Intro & Quick Source Bar */}
      <div className="rounded-2xl border border-[#D5E6E7] dark:border-[#253740] bg-white dark:bg-[#162126] p-4 sm:p-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg border border-[#D5E6E7] dark:border-[#253740] bg-[#F5FAFA] dark:bg-[#1B282E] text-[#0F7682] dark:text-[#25A4B2] flex items-center justify-center shrink-0">
              <MessageCircleHeart className="w-[18px] h-[18px]" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-[#1B2B31] dark:text-[#EAF2F4]">Ruang Caption Sosmed</h2>
              <p className="text-xs text-[#587078] dark:text-[#98AEB6] mt-0.5">
                Editor caption singkat ber-hook yang mudah disalin, diedit, dan dijadwalkan.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setActiveModule('planner')}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#D5E6E7] dark:border-[#253740] bg-[#F5FAFA] dark:bg-[#1B282E] hover:bg-[#E2EFF0] dark:hover:bg-[#253740] text-xs font-medium text-[#1B2B31] dark:text-[#EAF2F4] cursor-pointer whitespace-nowrap shrink-0 transition-colors"
          >
            <CalendarHeart className="w-4 h-4 text-[#0F7682] dark:text-[#25A4B2]" />
            <span>Lihat Jadwal Upload</span>
          </button>
        </div>

        {quickSources.length > 0 && (
          <div className="pt-2.5 border-t border-[#D5E6E7] dark:border-[#253740] flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-medium text-[#587078] dark:text-[#98AEB6] mr-1">Isi cepat:</span>
            {quickSources.map((src) => {
              const toneStyle = CONTENT_STATUS_TONES[src.statusTone];
              return (
                <button
                  key={src.id}
                  type="button"
                  onClick={() => {
                    setSelectedTitle(src.title);
                    setSelectedContext(src.context);
                    setSelectedAudience(src.audience);
                  }}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-[#D5E6E7] dark:border-[#253740] bg-[#F5FAFA] dark:bg-[#1B282E] hover:bg-[#E6F4F5] dark:hover:bg-[#25A4B2]/15 text-xs font-medium text-[#1B2B31] dark:text-[#EAF2F4] cursor-pointer transition-colors max-w-[290px]"
                >
                  {src.kind === 'Naskah' ? (
                    <NotebookPen className="w-3 h-3 text-[#0F7682] dark:text-[#25A4B2] shrink-0" />
                  ) : (
                    <Lightbulb className="w-3 h-3 text-[#0F7682] dark:text-[#25A4B2] shrink-0" />
                  )}
                  <span className="truncate">{src.title}</span>
                  <span className={`text-[10px] font-medium shrink-0 ${toneStyle.textClass}`}>
                    · {src.statusShort}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {scheduledMessage && (
        <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50 dark:bg-emerald-950/30 px-4 py-3 text-xs font-medium text-emerald-900 dark:text-emerald-200 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>{scheduledMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setActiveModule('planner')}
            className="text-xs font-semibold text-emerald-800 dark:text-emerald-300 hover:underline cursor-pointer"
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
