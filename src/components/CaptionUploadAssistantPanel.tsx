import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CalendarClock,
  CalendarPlus,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Flame,
  Loader2,
  MessageSquareQuote,
  Pencil,
  RefreshCw,
  Wand2,
} from 'lucide-react';
import { ContentStatusLabel } from './ContentStatusLabel';
import { GlassSelect } from './GlassSelect';
import { formatIndoDisplayDate, MonthDatePopupPicker } from './MonthDatePopupPicker';
import { useWorkspace } from '../context/WorkspaceContext';
import { ApiError, callProtectedApi } from '../lib/apiClient';
import {
  CONTENT_STATUS_TONES,
  findDuplicatePlannerItems,
  formatPlannerDateLabel,
  getFormattedClockWib,
  getIdeaScheduleInfo,
  getIndonesianDayName,
  getScriptContentStatus,
  getTitleQuickStatus,
  isFixedScheduleDate,
  normalizeScheduleTitle,
} from '../lib/uploadAssistantHelpers';
import type { CaptionUploadAdvice, HighDemandContentAngle } from '../types';

type ResultTab = 'captions' | 'windows' | 'angles';

const SOCIAL_PLATFORMS = [
  'TikTok',
  'Instagram Reels',
  'YouTube Shorts',
  'YouTube Edukasi',
  'Threads / X',
  'Facebook Reels',
];

const CAPTION_STYLES = [
  'Variasi Hook Lengkap',
  'Curiosity & Misteri',
  'Plot Twist & Unik',
  'Storytelling Hangat',
  'Tantangan & Pancing Komentar',
  'Edukasi Save-Worthy',
];

const DEFAULT_CARD_THEME = {
  box: 'bg-[#F5FAFA] dark:bg-[#1B282E] border border-[#D5E6E7] dark:border-[#253740]',
  accent: 'text-[#0F7682] dark:text-[#25A4B2]',
  header: 'text-[#1B2B31] dark:text-[#EAF2F4]',
};

const PLATFORM_CARD_THEMES: Record<string, { box: string; accent: string; header: string }> = {
  TikTok: DEFAULT_CARD_THEME,
  'Instagram Reels': DEFAULT_CARD_THEME,
  'YouTube Shorts': DEFAULT_CARD_THEME,
  'YouTube Edukasi': DEFAULT_CARD_THEME,
  'Threads / X': DEFAULT_CARD_THEME,
  'Facebook Reels': DEFAULT_CARD_THEME,
};

export function CaptionUploadAssistantPanel({
  initialTitle = '',
  initialContext = '',
  initialAudience = 'Siswa SD, Orang Tua, & Guru Indonesia',
  initialUploadDate = '',
  onScheduleAngle,
  compactHeader = false,
}: {
  initialTitle?: string;
  initialContext?: string;
  initialAudience?: string;
  initialUploadDate?: string;
  onScheduleAngle?: (angle: HighDemandContentAngle, targetDate?: string) => void;
  compactHeader?: boolean;
}) {
  const { workspace, ideas, plannerItems, scripts, audios, savePlannerItem } = useWorkspace();

  const [sourcePickerId, setSourcePickerId] = useState('');
  const [titleInput, setTitleInput] = useState(initialTitle);
  const [contextInput, setContextInput] = useState(initialContext);
  const [audienceInput, setAudienceInput] = useState(initialAudience);
  const [selectedPlatforms, setSelectedPlatforms] = useState<string[]>([
    'TikTok',
    'Instagram Reels',
    'YouTube Shorts',
  ]);
  const [captionStyle, setCaptionStyle] = useState(CAPTION_STYLES[0]);
  const [selectedUploadDate, setSelectedUploadDate] = useState(initialUploadDate);
  const [showInputForm, setShowInputForm] = useState(true);
  const [resultTab, setResultTab] = useState<ResultTab>('captions');

  const selectedDateLabel = useMemo(
    () => (selectedUploadDate ? formatIndoDisplayDate(selectedUploadDate, false) : ''),
    [selectedUploadDate],
  );

  const [loading, setLoading] = useState(false);
  const [retryStatus, setRetryStatus] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [advice, setAdvice] = useState<CaptionUploadAdvice | null>(null);
  const [editableCaptions, setEditableCaptions] = useState<Record<number, string>>({});
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const [scheduledAngleIdx, setScheduledAngleIdx] = useState<number | null>(null);
  const [scheduledMainSuccess, setScheduledMainSuccess] = useState(false);

  const lockRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (initialTitle) {
      setTitleInput(initialTitle);
      setShowInputForm(true);
    }
  }, [initialTitle]);

  useEffect(() => {
    if (initialContext) {
      setContextInput(initialContext);
    }
  }, [initialContext]);

  useEffect(() => {
    if (initialAudience) {
      setAudienceInput(initialAudience);
    }
  }, [initialAudience]);

  useEffect(() => {
    if (isFixedScheduleDate(initialUploadDate)) {
      setSelectedUploadDate(initialUploadDate);
    } else if (initialUploadDate === '') {
      setSelectedUploadDate('');
    }
  }, [initialUploadDate]);

  const handleSyncFromParent = () => {
    if (initialTitle) setTitleInput(initialTitle);
    if (initialContext) setContextInput(initialContext);
    if (initialAudience) setAudienceInput(initialAudience);
  };

  const handleSelectSavedSource = (val: string) => {
    setSourcePickerId(val);
    if (!val) return;
    if (val.startsWith('script:')) {
      const sc = scripts.find((s) => s.id === val.replace('script:', ''));
      if (sc) {
        setTitleInput(sc.title);
        setContextInput(sc.keyMessage || sc.narrationText.slice(0, 800));
        setAudienceInput(sc.targetAudience || audienceInput);
      }
    } else if (val.startsWith('idea:')) {
      const idObj = ideas.find((i) => i.id === val.replace('idea:', ''));
      if (idObj) {
        setTitleInput(idObj.title);
        setContextInput(`${idObj.hook} — ${idObj.summary} (${idObj.keyMessage})`);
        setAudienceInput(idObj.targetAudience || audienceInput);
      }
    }
  };

  const togglePlatform = (plt: string) => {
    setSelectedPlatforms((prev) => {
      if (prev.includes(plt)) {
        return prev.length > 1 ? prev.filter((item) => item !== plt) : prev;
      }
      return [...prev, plt];
    });
  };

  const handleGenerateCaptions = async () => {
    if (lockRef.current || loading) return;
    if (!titleInput.trim() && !contextInput.trim()) {
      setErrorMsg('Isi judul atau ringkasan konten terlebih dahulu agar asisten dapat meracik caption.');
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    lockRef.current = true;
    setLoading(true);
    setErrorMsg('');
    setRetryStatus('Meracik caption ber-hook & menganalisa waktu ramai audiens...');

    try {
      const now = new Date();
      const res = await callProtectedApi<{ captionAdvice: CaptionUploadAdvice }>(
        '/api/ai/caption-assistant',
        {
          title: titleInput.trim(),
          contentContext: contextInput.trim(),
          targetAudience: audienceInput.trim(),
          platforms: selectedPlatforms,
          captionStyle,
          targetDayLabel: selectedDateLabel,
          currentDayName: getIndonesianDayName(now),
          currentTimeWib: getFormattedClockWib(now),
          model: workspace?.aiModelText || 'gemini-4-hydrogen',
        },
        {
          onStatus: (msg) => setRetryStatus(msg),
          signal: controller.signal,
        },
      );

      if (res.captionAdvice) {
        setAdvice(res.captionAdvice);
        const map: Record<number, string> = {};
        (res.captionAdvice.captions || []).forEach((c, idx) => {
          map[idx] = c.fullCaption;
        });
        setEditableCaptions(map);
        setScheduledAngleIdx(null);
        setScheduledMainSuccess(false);
        setShowInputForm(false);
        setResultTab('captions');
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 499) {
        return;
      }
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'AI sementara tidak tersedia. Silakan coba kembali.',
      );
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
      lockRef.current = false;
      setLoading(false);
      setRetryStatus('');
    }
  };

  const handleCopyCaption = async (idx: number, fallbackText: string) => {
    const textToCopy = editableCaptions[idx] ?? fallbackText;
    await navigator.clipboard.writeText(textToCopy);
    setCopiedIdx(idx);
    setTimeout(() => setCopiedIdx(null), 1600);
  };

  const matchedIdeaForTitle = useMemo(() => {
    const norm = normalizeScheduleTitle(titleInput);
    if (!norm) return null;
    return ideas.find((i) => normalizeScheduleTitle(i.title) === norm) || null;
  }, [ideas, titleInput]);

  const existingMainSchedules = useMemo(
    () =>
      findDuplicatePlannerItems(plannerItems, {
        ideaId: matchedIdeaForTitle?.id,
        title: titleInput,
      }),
    [plannerItems, matchedIdeaForTitle, titleInput],
  );

  const handleScheduleMainCaptionContent = async () => {
    const title = titleInput.trim();
    if (!title) return;
    const chosenDate = isFixedScheduleDate(selectedUploadDate)
      ? selectedUploadDate
      : new Date().toISOString().slice(0, 10);
    setSelectedUploadDate(chosenDate);
    const day = Number(chosenDate.slice(8, 10)) || 1;
    const weekNum = Math.min(4, Math.ceil(day / 7));
    const firstCaption =
      editableCaptions[0] ?? advice?.captions?.[0]?.fullCaption ?? contextInput.trim();

    await savePlannerItem(
      {
        ideaId: matchedIdeaForTitle?.id || '',
        analysisId: matchedIdeaForTitle?.analysisId || '',
        title,
        format: matchedIdeaForTitle?.format || 'Video edukasi singkat',
        scheduledDate: chosenDate,
        deadlineDate: chosenDate,
        weekLabel: `Minggu ${weekNum}`,
        monthKey: chosenDate.slice(0, 7),
        status: 'Terjadwal',
        notes: `[Caption · ${selectedPlatforms.join(' · ')}] ${firstCaption.slice(0, 130)}`,
      },
      { source: 'caption' },
    );
    setScheduledMainSuccess(true);
    setTimeout(() => setScheduledMainSuccess(false), 3000);
  };

  const handleQuickScheduleAngle = async (angle: HighDemandContentAngle, idx: number) => {
    const chosenDate = isFixedScheduleDate(selectedUploadDate)
      ? selectedUploadDate
      : new Date().toISOString().slice(0, 10);
    if (onScheduleAngle) {
      onScheduleAngle(angle, chosenDate);
      setScheduledAngleIdx(idx);
      setTimeout(() => setScheduledAngleIdx(null), 2500);
      return;
    }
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
    setScheduledAngleIdx(idx);
    setTimeout(() => setScheduledAngleIdx(null), 2500);
  };

  return (
    <div className="rounded-2xl border border-[#D5E6E7] dark:border-[#253740] bg-white dark:bg-[#162126] p-5 sm:p-6 space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-lg border border-[#D5E6E7] dark:border-[#253740] bg-[#F5FAFA] dark:bg-[#1B282E] text-[#0F7682] dark:text-[#25A4B2] flex items-center justify-center shrink-0">
            <MessageSquareQuote className="w-[18px] h-[18px]" />
          </div>
          <div>
            <h3 className="text-base font-semibold text-[#1B2B31] dark:text-[#EAF2F4]">
              {compactHeader
                ? 'Buat Caption Singkat & Jam Ramai Penonton'
                : 'Generator Caption Ringkas & Saran Upload'}
            </h3>
            <p className="text-xs text-[#45606A] dark:text-[#9FB4BC] mt-0.5 leading-relaxed">
              Hasilkan caption singkat yang langsung memikat dalam 3 detik beserta jadwal ramai audiensnya.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {(initialTitle || initialContext) && (
            <button
              type="button"
              onClick={handleSyncFromParent}
              className="px-3.5 py-2 rounded-lg border border-[#D5E6E7] dark:border-[#253740] bg-[#F5FAFA] dark:bg-[#1B282E] hover:bg-[#E2EFF0] dark:hover:bg-[#253740] text-xs font-medium text-[#1B2B31] dark:text-[#EAF2F4] cursor-pointer whitespace-nowrap transition-colors"
            >
              Isi dari Materi
            </button>
          )}
          <button
            type="button"
            onClick={() => void handleGenerateCaptions()}
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[#0F7682] hover:bg-[#0B606B] dark:bg-[#25A4B2] dark:hover:bg-[#3BB6C4] disabled:opacity-60 text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Meracik Caption...</span>
              </>
            ) : (
              <>
                <Wand2 className="w-4 h-4 text-white" />
                <span>Buat Caption Singkat</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Collapsible Input Area: Compact Summary Bar when Captions are Ready */}
      {advice && !showInputForm ? (
        <div className="rounded-xl border border-[#D5E6E7] dark:border-[#253740] bg-[#F5FAFA] dark:bg-[#1B282E] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
            <span className="font-semibold text-[#1B2B31] dark:text-[#EAF2F4] truncate max-w-[320px]">
              {titleInput || 'Materi Konten'}
            </span>
            <span className="text-[#45606A] dark:text-[#9FB4BC]">
              {selectedPlatforms.join(' · ')}
            </span>
            {selectedDateLabel && (
              <span className="text-[#0F7682] dark:text-[#25A4B2] font-medium text-xs">
                · Target: {selectedDateLabel}
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={() => setShowInputForm(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#D5E6E7] dark:border-[#253740] bg-white dark:bg-[#162126] hover:bg-[#E2EFF0] dark:hover:bg-[#253740] text-xs font-medium text-[#1B2B31] dark:text-[#EAF2F4] cursor-pointer shrink-0 transition-colors"
          >
            <Pencil className="w-3.5 h-3.5 text-[#0F7682] dark:text-[#25A4B2]" />
            <span>Ubah Materi & Hari</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-5 space-y-3">
            {(scripts.length > 0 || ideas.length > 0) && (
              <div className="rounded-xl border border-[#D5E6E7] dark:border-[#253740] bg-[#F5FAFA] dark:bg-[#1B282E] p-3">
                <label className="block text-xs font-medium text-[#1B2B31] dark:text-[#EAF2F4] mb-1.5">
                  Ambil dari Naskah / Ide Tersimpan (Opsional)
                </label>
                <GlassSelect
                  value={sourcePickerId}
                  onChange={handleSelectSavedSource}
                  options={[
                    { value: '', label: '-- Atau ketik judul di bawah --' },
                    ...scripts.map((s) => {
                      const st = getScriptContentStatus(s, plannerItems, audios);
                      const toneStyle = CONTENT_STATUS_TONES[st.tone];
                      return {
                        value: `script:${s.id}`,
                        label: `[Naskah] ${s.title}`,
                        badgeText: st.shortLabel,
                        badgeClass: toneStyle.badgeClass,
                        dotClass: toneStyle.dotClass,
                      };
                    }),
                    ...ideas.map((i) => {
                      const info = getIdeaScheduleInfo(i, plannerItems, scripts, audios);
                      const toneStyle = CONTENT_STATUS_TONES[info.statusTone];
                      return {
                        value: `idea:${i.id}`,
                        label: `[Ide] ${i.title}`,
                        badgeText: info.shortLabel,
                        badgeClass: toneStyle.badgeClass,
                        dotClass: toneStyle.dotClass,
                      };
                    }),
                  ]}
                  ariaLabel="Ambil dari Naskah atau Ide Tersimpan"
                  className="w-full px-3 py-2 text-xs rounded-lg"
                />
              </div>
            )}

            <div className="rounded-xl border border-[#D5E6E7] dark:border-[#253740] bg-[#F5FAFA] dark:bg-[#1B282E] p-3">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                <label className="block text-xs font-medium text-[#1B2B31] dark:text-[#EAF2F4]">
                  Judul Video
                </label>
                {(() => {
                  const st = getTitleQuickStatus(titleInput, plannerItems, scripts, audios, ideas);
                  return st ? <ContentStatusLabel label={st.label} tone={st.tone} /> : null;
                })()}
              </div>
              <input
                type="text"
                value={titleInput}
                onChange={(e) => setTitleInput(e.target.value)}
                placeholder="Contoh: Ternyata Cara Hitung Pecahan Ini Lebih Cepat!"
                className="glass-input w-full px-3 py-2 text-sm rounded-lg text-[#1B2B31] dark:text-[#EAF2F4] placeholder:text-[#45606A] dark:placeholder:text-[#98AEB6] focus:outline-none focus:ring-2 focus:ring-[#0F7682]/35 focus:border-[#0F7682]"
              />
            </div>

            <div className="rounded-xl border border-[#D5E6E7] dark:border-[#253740] bg-[#F5FAFA] dark:bg-[#1B282E] p-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 2xl:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#1B2B31] dark:text-[#EAF2F4] mb-1.5">
                  Gaya Caption
                </label>
                <GlassSelect
                  value={captionStyle}
                  onChange={setCaptionStyle}
                  options={CAPTION_STYLES}
                  ariaLabel="Gaya Caption"
                  className="w-full px-3 py-2 text-xs rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1B2B31] dark:text-[#EAF2F4] mb-1.5">
                  Penonton Utama
                </label>
                <input
                  type="text"
                  value={audienceInput}
                  onChange={(e) => setAudienceInput(e.target.value)}
                  className="glass-input w-full px-2.5 py-2 text-xs rounded-lg text-[#1B2B31] dark:text-[#EAF2F4] focus:outline-none focus:ring-2 focus:ring-[#0F7682]/35 focus:border-[#0F7682]"
                />
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 space-y-3">
            <div className="rounded-xl border border-[#D5E6E7] dark:border-[#253740] bg-[#F5FAFA] dark:bg-[#1B282E] p-3">
              <label className="block text-xs font-medium text-[#1B2B31] dark:text-[#EAF2F4] mb-1.5">
                Ringkasan Isi Video
              </label>
              <textarea
                rows={3}
                value={contextInput}
                onChange={(e) => setContextInput(e.target.value)}
                placeholder="Ceritakan singkat isi videonya agar AI bisa menulis caption yang nyambung dan memancing komentar..."
                className="editorial-prose glass-input w-full px-3.5 py-2.5 rounded-lg text-[#1B2B31] dark:text-[#EAF2F4] placeholder:text-[#45606A] dark:placeholder:text-[#98AEB6] focus:outline-none focus:ring-2 focus:ring-[#0F7682]/35 focus:border-[#0F7682]"
              />
            </div>

            <div className="rounded-xl border border-[#D5E6E7] dark:border-[#253740] bg-[#F5FAFA] dark:bg-[#1B282E] p-3.5">
              <p className="text-xs font-medium text-[#1B2B31] dark:text-[#EAF2F4] mb-2">
                Pilih Media Sosial ({selectedPlatforms.length} dipilih):
              </p>
              <div className="flex flex-wrap gap-1.5">
                {SOCIAL_PLATFORMS.map((plt) => {
                  const active = selectedPlatforms.includes(plt);
                  return (
                    <button
                      key={plt}
                      type="button"
                      onClick={() => togglePlatform(plt)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap border ${
                        active
                          ? 'bg-[#0F7682] dark:bg-[#25A4B2] text-white border-[#0F7682] dark:border-[#25A4B2]'
                          : 'bg-white dark:bg-[#162126] text-[#45606A] dark:text-[#9FB4BC] border-[#D5E6E7] dark:border-[#253740] hover:text-[#1B2B31] dark:hover:text-[#EAF2F4]'
                      }`}
                    >
                      {plt}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="rounded-xl border border-[#D5E6E7] dark:border-[#253740] bg-[#F5FAFA] dark:bg-[#1B282E] p-3.5">
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <label className="text-xs font-medium text-[#1B2B31] dark:text-[#EAF2F4] flex items-center gap-1.5">
                  <CalendarClock className="w-3.5 h-3.5 text-[#0F7682] dark:text-[#25A4B2]" />
                  <span>Tanggal Upload (Fix ke Jadwal)</span>
                </label>
                <span className="text-xs text-[#45606A] dark:text-[#9FB4BC]">
                  Tercatat sebagai tanggal upload tetap
                </span>
              </div>
              <MonthDatePopupPicker
                value={selectedUploadDate}
                onChange={setSelectedUploadDate}
                placeholder="Pilih Tanggal Upload Fix (Default Hari Ini)"
                allowClear
                clearLabel="Pakai Tanggal Hari Ini"
                ariaLabel="Tanggal Upload (Fix ke Jadwal)"
                className="py-2 text-xs"
              />
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => void handleGenerateCaptions()}
                disabled={loading}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#0F7682] hover:bg-[#0B606B] dark:bg-[#25A4B2] dark:hover:bg-[#3BB6C4] disabled:opacity-60 text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Meracik Caption...</span>
                  </>
                ) : (
                  <>
                    <Wand2 className="w-4 h-4 text-white" />
                    <span>Buat Caption Singkat</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {loading && retryStatus && (
        <div className="glass-sky p-3 rounded-xl text-xs text-[#0B5C66] dark:text-[#9BE2E8] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Loader2 className="w-4 h-4 animate-spin shrink-0 text-[#0F7682] dark:text-[#57C2CE]" />
            <span className="truncate">{retryStatus}</span>
          </div>
          <button
            type="button"
            onClick={() => abortRef.current?.abort()}
            className="px-2.5 py-1 rounded-lg bg-[#0F7682]/10 hover:bg-[#0F7682]/20 dark:bg-[#25A4B2]/15 dark:hover:bg-[#25A4B2]/25 text-xs font-semibold cursor-pointer shrink-0"
          >
            Batalkan
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="glass-rose p-3.5 rounded-xl text-xs text-rose-800 dark:text-rose-200 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => void handleGenerateCaptions()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Coba Lagi</span>
          </button>
        </div>
      )}

      {/* Compact Tabbed Results Area */}
      {advice && (
        <div className="space-y-4 pt-1">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="inline-flex flex-wrap p-1 rounded-lg bg-[#E2EFF0] dark:bg-[#1E2229] gap-1">
              <button
                type="button"
                onClick={() => setResultTab('captions')}
                className={`px-3 py-1.5 min-h-[44px] lg:min-h-[34px] rounded-md text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors border ${
                  resultTab === 'captions'
                    ? 'bg-white dark:bg-[#162126] text-[#1B2B31] dark:text-[#EAF2F4] border-[#D5E6E7] dark:border-[#253740]'
                    : 'border-transparent text-[#45606A] dark:text-[#9FB4BC] hover:text-[#1B2B31] dark:hover:text-[#EAF2F4]'
                }`}
              >
                Caption Siap Salin ({advice.captions.length})
              </button>
              <button
                type="button"
                onClick={() => setResultTab('windows')}
                className={`px-3 py-1.5 min-h-[44px] lg:min-h-[34px] rounded-md text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors border ${
                  resultTab === 'windows'
                    ? 'bg-white dark:bg-[#162126] text-[#1B2B31] dark:text-[#EAF2F4] border-[#D5E6E7] dark:border-[#253740]'
                    : 'border-transparent text-[#45606A] dark:text-[#9FB4BC] hover:text-[#1B2B31] dark:hover:text-[#EAF2F4]'
                }`}
              >
                Jam Ramai & Checklist
              </button>
              <button
                type="button"
                onClick={() => setResultTab('angles')}
                className={`px-3 py-1.5 min-h-[44px] lg:min-h-[34px] rounded-md text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors border ${
                  resultTab === 'angles'
                    ? 'bg-white dark:bg-[#162126] text-[#1B2B31] dark:text-[#EAF2F4] border-[#D5E6E7] dark:border-[#253740]'
                    : 'border-transparent text-[#45606A] dark:text-[#9FB4BC] hover:text-[#1B2B31] dark:hover:text-[#EAF2F4]'
                }`}
              >
                Ide Lanjutan ({advice.highAudienceUploadAdvice?.highDemandContentAngles?.length || 0})
              </button>
            </div>

            {titleInput.trim() && (
              <button
                type="button"
                onClick={() => void handleScheduleMainCaptionContent()}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#0F7682] hover:bg-[#0B606B] dark:bg-[#25A4B2] dark:hover:bg-[#3BB6C4] text-white text-xs font-medium cursor-pointer whitespace-nowrap transition-colors"
              >
                {scheduledMainSuccess ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Tanggal Upload Fix Tercatat!</span>
                  </>
                ) : existingMainSchedules.length > 0 ? (
                  <>
                    <CalendarClock className="w-3.5 h-3.5" />
                    <span>
                      {isFixedScheduleDate(existingMainSchedules[0].scheduledDate)
                        ? `Terjadwal Fix (${existingMainSchedules[0].scheduledDate}) · Perbarui`
                        : `Tersedia di Jadwal (${formatPlannerDateLabel(
                            existingMainSchedules[0].scheduledDate,
                            'Belum bertanggal',
                          )}) · Tetapkan Tanggal Fix`}
                    </span>
                  </>
                ) : (
                  <>
                    <CalendarPlus className="w-3.5 h-3.5" />
                    <span>
                      {selectedDateLabel
                        ? `Tetapkan Tanggal Upload (${selectedDateLabel})`
                        : 'Tetapkan Tanggal Upload Fix'}
                    </span>
                  </>
                )}
              </button>
            )}
          </div>

          {/* TAB 1: CAPTION SIAP SALIN */}
          {resultTab === 'captions' && (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
              {advice.captions.map((cap, idx) => {
                const theme = PLATFORM_CARD_THEMES[cap.platform] || {
                  box: 'glass-panel',
                  accent: 'text-slate-700 dark:text-slate-300',
                  header: 'text-slate-900 dark:text-slate-100',
                };
                const editedValue = editableCaptions[idx] ?? cap.fullCaption;

                return (
                  <div
                    key={idx}
                    className={`rounded-xl p-4 space-y-3 flex flex-col justify-between ${theme.box}`}
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className={`text-xs font-semibold uppercase tracking-wider truncate ${theme.accent}`}>
                            {cap.hookType}
                          </p>
                          <h5 className={`text-sm font-semibold truncate ${theme.header}`}>
                            {cap.platform}
                          </h5>
                        </div>

                        <button
                          type="button"
                          onClick={() => void handleCopyCaption(idx, cap.fullCaption)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#D5E6E7] dark:border-[#253740] bg-white dark:bg-[#162126] hover:bg-[#E2EFF0] dark:hover:bg-[#253740] text-xs font-medium text-[#1B2B31] dark:text-[#EAF2F4] cursor-pointer shrink-0 transition-colors"
                        >
                          {copiedIdx === idx ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                              <span>Tersalin</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              <span>Salin</span>
                            </>
                          )}
                        </button>
                      </div>

                      <div className="bg-white dark:bg-[#162126] border border-[#D5E6E7] dark:border-[#253740] px-3 py-2 rounded-lg text-xs">
                        <p className="font-medium text-[#1B2B31] dark:text-[#EAF2F4] leading-snug">
                          "{cap.openingHook}"
                        </p>
                      </div>

                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className="text-xs font-medium text-[#45606A] dark:text-[#9FB4BC]">
                            Caption (Bisa Diedit)
                          </label>
                          <span className="text-xs font-medium text-[#45606A] dark:text-[#9FB4BC] font-mono-num">
                            {editedValue.length} kar
                          </span>
                        </div>
                        <textarea
                          rows={4}
                          value={editedValue}
                          onChange={(e) =>
                            setEditableCaptions((prev) => ({ ...prev, [idx]: e.target.value }))
                          }
                          className="w-full px-3 py-2.5 text-[13px] leading-relaxed rounded-lg border border-[#D5E6E7] dark:border-[#253740] bg-white dark:bg-[#162126] text-[#1B2B31] dark:text-[#EAF2F4] focus:outline-none focus:ring-2 focus:ring-[#0F7682]/35 focus:border-[#0F7682]"
                        />
                      </div>
                    </div>

                    <p className="text-xs text-[#45606A] dark:text-[#9FB4BC] pt-2 border-t border-[#D5E6E7] dark:border-[#253740] truncate">
                      <span className="font-semibold text-[#1B2B31] dark:text-[#EAF2F4]">CTA:</span> {cap.ctaPrompt}
                    </p>
                  </div>
                );
              })}
            </div>
          )}

          {/* TAB 2: JAM RAMAI & CHECKLIST */}
          {resultTab === 'windows' && (
            <div className="space-y-3.5">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {(advice.highAudienceUploadAdvice?.bestAudienceWindows || []).map((win, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl border border-[#D5E6E7] dark:border-[#253740] bg-[#F5FAFA] dark:bg-[#1B282E] p-4 space-y-1.5 text-xs"
                  >
                    <p className="font-semibold text-[#1B2B31] dark:text-[#EAF2F4] text-sm">{win.platform}</p>
                    <p className="text-[#0F7682] dark:text-[#25A4B2] font-semibold flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 shrink-0" />
                      <span>{win.peakHoursWib}</span>
                    </p>
                    <p className="text-[#1B2B31] dark:text-[#EAF2F4]">
                      <span className="font-medium text-[#45606A] dark:text-[#9FB4BC]">Hari Ramai:</span> {win.peakDays}
                    </p>
                    <p className="text-[#45606A] dark:text-[#9FB4BC] leading-relaxed">{win.audienceBehavior}</p>
                    <p className="text-xs font-medium text-[#1B2B31] dark:text-[#EAF2F4] pt-1 border-t border-[#D5E6E7] dark:border-[#253740]">
                      Tips: {win.expectedReachTip}
                    </p>
                  </div>
                ))}
              </div>

              {advice.highAudienceUploadAdvice?.uploadChecklist?.length > 0 && (
                <div className="rounded-xl border border-[#D5E6E7] dark:border-[#253740] bg-[#F5FAFA] dark:bg-[#1B282E] p-4">
                  <p className="text-xs font-semibold text-[#1B2B31] dark:text-[#EAF2F4] mb-2">
                    Checklist Cepat Sebelum Upload:
                  </p>
                  <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-[#45606A] dark:text-[#9FB4BC]">
                    {advice.highAudienceUploadAdvice.uploadChecklist.map((chk, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#0F7682] dark:text-[#25A4B2] shrink-0 mt-0.5" />
                        <span>{chk}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: IDE LANJUTAN */}
          {resultTab === 'angles' && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {(advice.highAudienceUploadAdvice?.highDemandContentAngles || []).map((ang, idx) => {
                const existing = getTitleQuickStatus(
                  ang.titleIdea,
                  plannerItems,
                  scripts,
                  audios,
                  ideas,
                );
                return (
                  <div
                    key={idx}
                    className="rounded-xl border border-[#D5E6E7] dark:border-[#253740] bg-[#F5FAFA] dark:bg-[#1B282E] p-4 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-1.5 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-1.5 text-xs font-medium text-[#0F7682] dark:text-[#25A4B2]">
                        <span className="inline-flex items-center gap-1.5">
                          <Flame className="w-3.5 h-3.5 shrink-0" />
                          <span>{ang.format}</span>
                        </span>
                        {existing && <ContentStatusLabel label={existing.shortLabel} tone={existing.tone} />}
                      </div>
                      <p className="text-sm font-semibold text-[#1B2B31] dark:text-[#EAF2F4] leading-snug">
                        {ang.titleIdea}
                      </p>
                      <p className="text-[#1B2B31] dark:text-[#EAF2F4] leading-relaxed">
                        <span className="font-medium text-[#45606A] dark:text-[#9FB4BC]">Hook:</span> "{ang.hookAngle}"
                      </p>
                      <p className="text-[#45606A] dark:text-[#9FB4BC] leading-relaxed">{ang.whyHighAudience}</p>
                    </div>

                    <button
                      type="button"
                      onClick={() => void handleQuickScheduleAngle(ang, idx)}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#0F7682] hover:bg-[#0B606B] dark:bg-[#25A4B2] dark:hover:bg-[#3BB6C4] text-white text-xs font-medium cursor-pointer transition-colors"
                    >
                      {scheduledAngleIdx === idx ? (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Masuk ke Jadwal!</span>
                        </>
                      ) : (
                        <>
                          <CalendarPlus className="w-3.5 h-3.5" />
                          <span>
                            {selectedDateLabel
                              ? `Jadwalkan (${selectedDateLabel})`
                              : 'Jadwalkan Konten Ini'}
                          </span>
                        </>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
