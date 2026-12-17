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
import { GlassSelect } from './GlassSelect';
import { useWorkspace } from '../context/WorkspaceContext';
import { callProtectedApi } from '../lib/apiClient';
import { getFormattedClockWib, getIndonesianDayName } from '../lib/uploadAssistantHelpers';
import type { CaptionUploadAdvice, HighDemandContentAngle } from '../types';

const INDONESIAN_MONTHS_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

function formatShortIndoDate(iso: string): string {
  const parsed = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return iso;
  const dayName = getIndonesianDayName(parsed);
  const dateNum = parsed.getDate();
  const monthShort = INDONESIAN_MONTHS_SHORT[parsed.getMonth()] || '';
  return `${dayName}, ${dateNum} ${monthShort}`;
}

function buildUpcomingDayOptions(extraIsoDate?: string) {
  const base = new Date();
  const list: { value: string; label: string; promptLabel: string }[] = [
    {
      value: '',
      label: 'Otomatis (Fleksibel / Hari Ini)',
      promptLabel: '',
    },
  ];
  for (let offset = 0; offset < 7; offset++) {
    const d = new Date(base);
    d.setDate(d.getDate() + offset);
    const iso = d.toISOString().slice(0, 10);
    const dayName = getIndonesianDayName(d);
    const dateNum = d.getDate();
    const monthShort = INDONESIAN_MONTHS_SHORT[d.getMonth()] || '';
    const suffix = offset === 0 ? ' (Hari Ini)' : offset === 1 ? ' (Besok)' : '';
    list.push({
      value: iso,
      label: `${dayName}, ${dateNum} ${monthShort}${suffix}`,
      promptLabel: `${dayName}, ${dateNum} ${monthShort}`,
    });
  }
  if (extraIsoDate && !list.some((item) => item.value === extraIsoDate)) {
    const formatted = formatShortIndoDate(extraIsoDate);
    list.push({
      value: extraIsoDate,
      label: `${formatted} (Jadwal)`,
      promptLabel: formatted,
    });
  }
  return list;
}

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

const PLATFORM_CARD_THEMES: Record<string, { box: string; accent: string; header: string }> = {
  TikTok: {
    box: 'glass-pink glass-card-sheen',
    accent: 'text-pink-700 dark:text-pink-300',
    header: 'text-pink-950 dark:text-pink-100',
  },
  'Instagram Reels': {
    box: 'glass-violet glass-card-sheen',
    accent: 'text-violet-700 dark:text-violet-300',
    header: 'text-violet-950 dark:text-violet-100',
  },
  'YouTube Shorts': {
    box: 'glass-amber glass-card-sheen',
    accent: 'text-amber-800 dark:text-amber-300',
    header: 'text-amber-950 dark:text-amber-100',
  },
  'YouTube Edukasi': {
    box: 'glass-rose glass-card-sheen',
    accent: 'text-rose-700 dark:text-rose-300',
    header: 'text-rose-950 dark:text-rose-100',
  },
  'Threads / X': {
    box: 'glass-sky glass-card-sheen',
    accent: 'text-sky-700 dark:text-sky-300',
    header: 'text-sky-950 dark:text-sky-100',
  },
  'Facebook Reels': {
    box: 'glass-indigo glass-card-sheen',
    accent: 'text-indigo-700 dark:text-indigo-300',
    header: 'text-indigo-950 dark:text-indigo-100',
  },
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
  const { workspace, ideas, scripts, savePlannerItem } = useWorkspace();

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

  const upcomingDayOptions = useMemo(
    () => buildUpcomingDayOptions(selectedUploadDate || initialUploadDate),
    [selectedUploadDate, initialUploadDate],
  );
  const selectedDayOption = useMemo(
    () => upcomingDayOptions.find((opt) => opt.value === selectedUploadDate),
    [upcomingDayOptions, selectedUploadDate],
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
    if (initialUploadDate) {
      setSelectedUploadDate(initialUploadDate);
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
          targetDayLabel: selectedDayOption?.promptLabel || '',
          currentDayName: getIndonesianDayName(now),
          currentTimeWib: getFormattedClockWib(now),
          model: workspace?.aiModelText || 'gemini-4-hydrogen',
        },
        {
          onStatus: (msg) => setRetryStatus(msg),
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
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'AI sementara tidak tersedia. Silakan coba kembali.',
      );
    } finally {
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

  const handleScheduleMainCaptionContent = async () => {
    const title = titleInput.trim();
    if (!title) return;
    const chosenDate = selectedUploadDate || new Date().toISOString().slice(0, 10);
    const day = Number(chosenDate.slice(8, 10)) || 1;
    const weekNum = Math.min(4, Math.ceil(day / 7));
    const firstCaption =
      editableCaptions[0] ?? advice?.captions?.[0]?.fullCaption ?? contextInput.trim();

    await savePlannerItem({
      ideaId: '',
      analysisId: '',
      title,
      format: 'Video edukasi singkat',
      scheduledDate: chosenDate,
      deadlineDate: chosenDate,
      weekLabel: `Minggu ${weekNum}`,
      monthKey: chosenDate.slice(0, 7),
      status: 'Terjadwal',
      notes: `[${selectedPlatforms.join(' · ')}] ${firstCaption.slice(0, 140)}`,
    });
    setScheduledMainSuccess(true);
    setTimeout(() => setScheduledMainSuccess(false), 3000);
  };

  const handleQuickScheduleAngle = async (angle: HighDemandContentAngle, idx: number) => {
    const chosenDate = selectedUploadDate || new Date().toISOString().slice(0, 10);
    if (onScheduleAngle) {
      onScheduleAngle(angle, chosenDate);
      setScheduledAngleIdx(idx);
      setTimeout(() => setScheduledAngleIdx(null), 2500);
      return;
    }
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
    setScheduledAngleIdx(idx);
    setTimeout(() => setScheduledAngleIdx(null), 2500);
  };

  return (
    <div className="glass-panel rounded-[28px] p-5 sm:p-6 space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="w-10 h-10 rounded-[14px] bg-gradient-to-br from-[#38BDF8] to-[#0284C7] text-white shadow-md shadow-sky-500/20 flex items-center justify-center shrink-0">
            <MessageSquareQuote className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
              {compactHeader
                ? 'Buat Caption Singkat & Jam Ramai Penonton'
                : 'Generator Caption Ringkas & Saran Upload'}
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 leading-relaxed">
              Hasilkan caption singkat yang langsung memikat dalam 3 detik beserta jadwal ramai audiensnya.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {(initialTitle || initialContext) && (
            <button
              type="button"
              onClick={handleSyncFromParent}
              className="glass-input px-3.5 py-2 rounded-full hover:bg-white dark:hover:bg-slate-700/70 text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer whitespace-nowrap"
            >
              Isi dari Materi
            </button>
          )}
          <button
            type="button"
            onClick={() => void handleGenerateCaptions()}
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-gradient-to-r from-[#38BDF8] to-[#0284C7] hover:brightness-105 disabled:opacity-60 text-white text-xs font-semibold shadow-lg shadow-sky-500/20 transition-all cursor-pointer whitespace-nowrap"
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
        <div className="glass-sky rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
            <span className="font-bold text-slate-900 dark:text-slate-100 truncate max-w-[320px]">
              {titleInput || 'Materi Konten'}
            </span>
            <span className="text-sky-900 dark:text-sky-300 font-medium">
              {selectedPlatforms.join(' · ')}
            </span>
            {selectedDayOption?.promptLabel && (
              <span className="px-2.5 py-0.5 rounded-full bg-white/75 dark:bg-slate-800/80 text-indigo-900 dark:text-indigo-200 font-bold text-[11px]">
                Target: {selectedDayOption.promptLabel}
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={() => setShowInputForm(true)}
            className="glass-input inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full hover:bg-white dark:hover:bg-slate-700/70 text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer shrink-0"
          >
            <Pencil className="w-3.5 h-3.5 text-sky-700 dark:text-sky-300" />
            <span>Ubah Materi & Hari</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-5 space-y-3">
            {(scripts.length > 0 || ideas.length > 0) && (
              <div className="glass-sky rounded-2xl p-3">
                <label className="block text-xs font-bold text-sky-950 dark:text-sky-200 mb-1">
                  Ambil dari Naskah / Ide Tersimpan (Opsional)
                </label>
                <GlassSelect
                  value={sourcePickerId}
                  onChange={handleSelectSavedSource}
                  options={[
                    { value: '', label: '-- Atau ketik judul di bawah --' },
                    ...scripts.map((s) => ({
                      value: `script:${s.id}`,
                      label: `[Naskah] ${s.title}`,
                    })),
                    ...ideas.map((i) => ({
                      value: `idea:${i.id}`,
                      label: `[Ide] ${i.title}`,
                    })),
                  ]}
                  ariaLabel="Ambil dari Naskah atau Ide Tersimpan"
                  className="w-full px-3 py-2 text-xs rounded-2xl"
                />
              </div>
            )}

            <div className="glass-amber rounded-2xl p-3">
              <label className="block text-xs font-bold text-amber-950 dark:text-amber-200 mb-1">
                Judul Video
              </label>
              <input
                type="text"
                value={titleInput}
                onChange={(e) => setTitleInput(e.target.value)}
                placeholder="Contoh: Ternyata Cara Hitung Pecahan Ini Lebih Cepat!"
                className="glass-input w-full px-3.5 py-2 text-sm rounded-2xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-400"
              />
            </div>

            <div className="glass-violet rounded-2xl p-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-violet-950 dark:text-violet-200 mb-1">
                  Gaya Caption
                </label>
                <GlassSelect
                  value={captionStyle}
                  onChange={setCaptionStyle}
                  options={CAPTION_STYLES}
                  ariaLabel="Gaya Caption"
                  className="w-full px-3 py-2 text-xs rounded-2xl"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-violet-950 dark:text-violet-200 mb-1">
                  Penonton Utama
                </label>
                <input
                  type="text"
                  value={audienceInput}
                  onChange={(e) => setAudienceInput(e.target.value)}
                  className="glass-input w-full px-2.5 py-2 text-xs rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-violet-400"
                />
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 space-y-3">
            <div className="glass-emerald rounded-2xl p-3">
              <label className="block text-xs font-bold text-emerald-950 dark:text-emerald-200 mb-1">
                Ringkasan Isi Video
              </label>
              <textarea
                rows={3}
                value={contextInput}
                onChange={(e) => setContextInput(e.target.value)}
                placeholder="Ceritakan singkat isi videonya agar AI bisa menulis caption yang nyambung dan memancing komentar..."
                className="glass-input w-full px-3.5 py-2 text-xs leading-relaxed rounded-xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-400"
              />
            </div>

            <div className="glass-pink rounded-2xl p-3.5">
              <p className="text-xs font-bold text-pink-950 dark:text-pink-200 mb-2">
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
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-[#F472B6] text-white shadow-sm'
                          : 'glass-input text-slate-700 dark:text-slate-300 hover:bg-pink-50 dark:hover:bg-pink-500/15'
                      }`}
                    >
                      {plt}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="glass-indigo rounded-2xl p-3.5">
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <label className="text-xs font-bold text-indigo-950 dark:text-indigo-200 flex items-center gap-1.5">
                  <CalendarClock className="w-3.5 h-3.5 text-indigo-700 dark:text-indigo-300" />
                  <span>Rencana Hari Upload (Opsional)</span>
                </label>
                <span className="text-[11px] font-medium text-indigo-700 dark:text-indigo-300">
                  Untuk jadwal ke depan
                </span>
              </div>
              <GlassSelect
                value={selectedUploadDate}
                onChange={setSelectedUploadDate}
                options={upcomingDayOptions.map((opt) => ({
                  value: opt.value,
                  label: opt.label,
                }))}
                ariaLabel="Rencana Hari Upload (Opsional)"
                className="w-full px-3.5 py-2 text-xs font-medium rounded-2xl"
              />
            </div>
          </div>
        </div>
      )}

      {loading && retryStatus && (
        <div className="glass-amber p-3 rounded-xl text-xs text-amber-950 dark:text-amber-200 flex items-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin shrink-0 text-amber-700 dark:text-amber-300" />
          <span>{retryStatus}</span>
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

      {/* Compact Tabbed Results Area (Avoids Vertical Bloat) */}
      {advice && (
        <div className="space-y-4 pt-1">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="glass-input inline-flex flex-wrap p-1 rounded-full gap-1">
              <button
                type="button"
                onClick={() => setResultTab('captions')}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold cursor-pointer whitespace-nowrap transition-all ${
                  resultTab === 'captions'
                    ? 'bg-[#3390EC] text-white shadow-xs'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-white/75 dark:hover:bg-slate-700/70'
                }`}
              >
                Caption Siap Salin ({advice.captions.length})
              </button>
              <button
                type="button"
                onClick={() => setResultTab('windows')}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold cursor-pointer whitespace-nowrap transition-all ${
                  resultTab === 'windows'
                    ? 'bg-[#0891B2] text-white shadow-xs'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-white/75 dark:hover:bg-slate-700/70'
                }`}
              >
                Jam Ramai & Checklist
              </button>
              <button
                type="button"
                onClick={() => setResultTab('angles')}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold cursor-pointer whitespace-nowrap transition-all ${
                  resultTab === 'angles'
                    ? 'bg-[#F472B6] text-white shadow-xs'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-white/75 dark:hover:bg-slate-700/70'
                }`}
              >
                Ide Lanjutan ({advice.highAudienceUploadAdvice?.highDemandContentAngles?.length || 0})
              </button>
            </div>

            {titleInput.trim() && (
              <button
                type="button"
                onClick={() => void handleScheduleMainCaptionContent()}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#8B5CF6] hover:bg-violet-600 text-white text-xs font-semibold shadow-sm cursor-pointer whitespace-nowrap"
              >
                {scheduledMainSuccess ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Masuk ke Jadwal Upload!</span>
                  </>
                ) : (
                  <>
                    <CalendarPlus className="w-3.5 h-3.5" />
                    <span>
                      {selectedDayOption?.promptLabel
                        ? `Jadwalkan (${selectedDayOption.promptLabel})`
                        : 'Masukkan ke Jadwal Upload'}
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
                    className={`rounded-[22px] p-4 space-y-2.5 flex flex-col justify-between ${theme.box}`}
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className={`text-[10px] font-bold uppercase tracking-wider truncate ${theme.accent}`}>
                            {cap.hookType}
                          </p>
                          <h5 className={`text-sm font-extrabold truncate ${theme.header}`}>
                            {cap.platform}
                          </h5>
                        </div>

                        <button
                          type="button"
                          onClick={() => void handleCopyCaption(idx, cap.fullCaption)}
                          className="glass-input inline-flex items-center gap-1 px-3 py-1.5 rounded-full hover:bg-white dark:hover:bg-slate-700/70 text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer shrink-0"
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

                      <div className="glass-input px-3 py-2 rounded-xl text-xs">
                        <p className="font-bold text-slate-900 dark:text-slate-100 leading-snug">
                          "{cap.openingHook}"
                        </p>
                      </div>

                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                            Caption (Bisa Diedit)
                          </label>
                          <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 font-mono-num">
                            {editedValue.length} kar
                          </span>
                        </div>
                        <textarea
                          rows={3}
                          value={editedValue}
                          onChange={(e) =>
                            setEditableCaptions((prev) => ({ ...prev, [idx]: e.target.value }))
                          }
                          className="glass-input w-full px-3 py-2 text-xs leading-relaxed rounded-xl text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-sky-300"
                        />
                      </div>
                    </div>

                    <p className="text-[11px] text-slate-700 dark:text-slate-300 pt-1 border-t border-white/50 dark:border-white/10 truncate">
                      <span className="font-semibold text-slate-900 dark:text-slate-100">CTA:</span> {cap.ctaPrompt}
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
                    className="glass-cyan p-4 rounded-2xl space-y-1.5 text-xs"
                  >
                    <p className="font-extrabold text-slate-900 dark:text-slate-100 text-sm">{win.platform}</p>
                    <p className="text-cyan-950 dark:text-cyan-200 font-bold flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 shrink-0 text-cyan-700 dark:text-cyan-300" />
                      <span>{win.peakHoursWib}</span>
                    </p>
                    <p className="text-slate-700 dark:text-slate-300">
                      <span className="font-semibold text-slate-900 dark:text-slate-100">Hari Ramai:</span> {win.peakDays}
                    </p>
                    <p className="text-slate-600 dark:text-slate-400 leading-relaxed">{win.audienceBehavior}</p>
                    <p className="text-[11px] font-medium text-indigo-900 dark:text-indigo-300 pt-0.5">
                      Tips: {win.expectedReachTip}
                    </p>
                  </div>
                ))}
              </div>

              {advice.highAudienceUploadAdvice?.uploadChecklist?.length > 0 && (
                <div className="glass-input p-4 rounded-2xl">
                  <p className="text-xs font-bold text-slate-900 dark:text-slate-100 mb-2">
                    Checklist Cepat Sebelum Upload:
                  </p>
                  <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-slate-700 dark:text-slate-300">
                    {advice.highAudienceUploadAdvice.uploadChecklist.map((chk, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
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
              {(advice.highAudienceUploadAdvice?.highDemandContentAngles || []).map((ang, idx) => (
                <div
                  key={idx}
                  className="glass-pink p-4 rounded-2xl flex flex-col justify-between gap-3"
                >
                  <div className="space-y-1.5 text-xs">
                    <div className="flex items-center gap-1.5 text-[11px] font-bold text-pink-800 dark:text-pink-300">
                      <Flame className="w-3.5 h-3.5 text-orange-500 shrink-0" />
                      <span>{ang.format}</span>
                    </div>
                    <p className="text-sm font-bold text-slate-900 dark:text-slate-100 leading-snug">
                      {ang.titleIdea}
                    </p>
                    <p className="text-slate-800 dark:text-slate-200 leading-relaxed">
                      <span className="font-semibold">Hook:</span> "{ang.hookAngle}"
                    </p>
                    <p className="text-slate-600 dark:text-slate-400 leading-relaxed">{ang.whyHighAudience}</p>
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleQuickScheduleAngle(ang, idx)}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white text-xs font-semibold cursor-pointer"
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
                          {selectedDayOption?.promptLabel
                            ? `Jadwalkan (${selectedDayOption.promptLabel})`
                            : 'Jadwalkan Konten Ini'}
                        </span>
                      </>
                    )}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
