import React, { useEffect, useState } from 'react';
import { BookOpen, CheckCircle2, ChevronDown, Moon, Save, Settings, Sun } from 'lucide-react';
import { GlassSelect } from '../components/GlassSelect';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { useWorkspace } from '../context/WorkspaceContext';

export function PengaturanModule() {
  const {
    workspace,
    updateSettings,
    theme,
    setTheme,
    englishLibraryEnabled,
    setEnglishLibraryEnabled,
  } = useWorkspace();

  const [displayName, setDisplayName] = useState('');
  const [appName, setAppName] = useState('EDUCONTENT STUDIO');
  const [languagePref, setLanguagePref] = useState<'id' | 'en'>('id');
  const [defaultCurriculum, setDefaultCurriculum] = useState('Kurikulum Merdeka');
  const [academicYear, setAcademicYear] = useState('2026/2027');
  const [monthlyTarget, setMonthlyTarget] = useState(12);
  const [weeklyTarget, setWeeklyTarget] = useState(3);
  const [aiModelText, setAiModelText] = useState('gemini-4-hydrogen');
  const [aiModelTts, setAiModelTts] = useState('gemini-3.8-flash-tts');
  const [defaultVoice, setDefaultVoice] = useState('Kore');
  const [showAdvanced, setShowAdvanced] = useState(false);

  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    if (workspace) {
      setDisplayName(workspace.displayName);
      setAppName(workspace.appName);
      setLanguagePref(workspace.languagePref);
      setDefaultCurriculum(workspace.defaultCurriculum);
      setAcademicYear(workspace.academicYear);
      setMonthlyTarget(workspace.monthlyTarget);
      setWeeklyTarget(workspace.weeklyTarget);
      setAiModelText(workspace.aiModelText);
      setAiModelTts(workspace.aiModelTts);
      setDefaultVoice(workspace.defaultVoice);
    }
  }, [workspace]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedNotice(false);
    try {
      await updateSettings({
        displayName,
        appName,
        languagePref,
        defaultCurriculum,
        academicYear,
        monthlyTarget,
        weeklyTarget,
        aiModelText,
        aiModelTts,
        defaultVoice,
      });
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 2500);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="max-w-3xl glass-panel rounded-3xl p-6 sm:p-8 space-y-6"
    >
      <div className="flex items-center gap-3 border-b border-white/60 dark:border-white/10 pb-5">
        <div className="w-10 h-10 rounded-2xl bg-[#F47458] text-white shadow-md shadow-rose-500/20 flex items-center justify-center shrink-0">
          <Settings className="w-5 h-5" />
        </div>
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
            Pengaturan Akun & Tampilan
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Atur tema tampilan, nama panggilan, target jumlah video, dan pilihan suara favorit Anda.
          </p>
        </div>
      </div>

      {/* Theme Appearance Card */}
      <div className="rounded-2xl glass-indigo p-4 space-y-3">
        <div>
          <h3 className="text-xs font-bold text-indigo-950 dark:text-indigo-200">
            Tema Tampilan Studio
          </h3>
          <p className="text-[11px] text-indigo-900/75 dark:text-slate-400 mt-0.5">
            Pilih Mode Terang atau Soft Dark Theme (kontras lembut, nyaman untuk mata saat menulis lama).
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => setTheme('light')}
            className={`flex items-center gap-3 p-3 rounded-2xl border text-left transition-all cursor-pointer ${
              theme === 'light'
                ? 'bg-white border-sky-400 text-slate-900 shadow-sm ring-2 ring-sky-300/60'
                : 'glass-input border-transparent text-slate-700 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-slate-800/70'
            }`}
          >
            <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-600 flex items-center justify-center shrink-0">
              <Sun className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold">Mode Terang (Pastel Glass)</p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Cerah, bersih, dan segar
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setTheme('dark')}
            className={`flex items-center gap-3 p-3 rounded-2xl border text-left transition-all cursor-pointer ${
              theme === 'dark'
                ? 'bg-slate-800/95 border-sky-400/50 text-slate-100 shadow-sm ring-2 ring-sky-400/35'
                : 'glass-input border-transparent text-slate-700 hover:bg-white/60'
            }`}
          >
            <div className="w-9 h-9 rounded-xl bg-slate-700 text-sky-300 flex items-center justify-center shrink-0">
              <Moon className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold">Soft Dark Theme</p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Gelap lembut kontras rendah, nyaman di mata
              </p>
            </div>
          </button>
        </div>
      </div>

      {/* English Content Library Feature Toggle Card */}
      <div className="rounded-2xl glass-sky p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-sky-500/20 text-sky-700 dark:text-sky-300 flex items-center justify-center shrink-0">
            <BookOpen className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-xs font-bold text-sky-950 dark:text-sky-200">
                English Content Library (English Made Easy)
              </h3>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                  englishLibraryEnabled
                    ? 'bg-emerald-500 text-white'
                    : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                {englishLibraryEnabled ? 'Aktif' : 'Nonaktif'}
              </span>
            </div>
            <p className="text-[11px] text-sky-900/80 dark:text-slate-300 mt-1 leading-relaxed">
              Jika diaktifkan, pilihan materi &amp; konteks English Made Easy (4 Pilar anak SD 8–12 tahun) akan tersedia di menu <strong>Cari Tren Viral (Riset)</strong> dan <strong>Jadwal Upload</strong>.
            </p>
          </div>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={englishLibraryEnabled}
          onClick={() => setEnglishLibraryEnabled(!englishLibraryEnabled)}
          className={`shrink-0 inline-flex items-center gap-2.5 px-4 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            englishLibraryEnabled
              ? 'bg-sky-600 hover:bg-sky-700 text-white shadow-sm'
              : 'glass-input text-slate-700 dark:text-slate-200 hover:bg-white/80 dark:hover:bg-slate-800'
          }`}
        >
          <span
            className={`w-8 h-4.5 rounded-full relative transition-colors inline-flex items-center p-0.5 ${
              englishLibraryEnabled ? 'bg-white/30' : 'bg-slate-300 dark:bg-slate-600'
            }`}
          >
            <span
              className={`w-3.5 h-3.5 rounded-full bg-white shadow-xs transition-transform ${
                englishLibraryEnabled ? 'translate-x-3.5' : 'translate-x-0'
              }`}
            />
          </span>
          <span>{englishLibraryEnabled ? 'Nonaktifkan' : 'Aktifkan'}</span>
        </button>
      </div>

      {/* PWA Install Card */}
      <PWAInstallButton variant="card" />

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="rounded-2xl glass-sky p-4">
          <label className="block text-xs font-bold text-sky-900 dark:text-sky-200 mb-1.5">
            Nama Panggilan Anda
          </label>
          <input
            type="text"
            required
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            className="w-full px-3.5 py-2.5 text-sm rounded-2xl glass-input text-slate-900 dark:text-slate-100 focus:bg-white/65 dark:focus:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-sky-300/60"
          />
        </div>

        <div className="rounded-2xl glass-violet p-4">
          <label className="block text-xs font-bold text-violet-900 dark:text-violet-200 mb-1.5">
            Suara AI Pilihan
          </label>
          <GlassSelect
            value={defaultVoice}
            onChange={setDefaultVoice}
            options={[
              { value: 'Kore', label: 'Kore (Hangat & Jelas)' },
              { value: 'Puck', label: 'Puck (Ceria & Energik)' },
              { value: 'Zephyr', label: 'Zephyr (Lembut & Ramah)' },
              { value: 'Charon', label: 'Charon (Tenang & Berwibawa)' },
              { value: 'Fenrir', label: 'Fenrir (Antusias & Tegas)' },
            ]}
            ariaLabel="Suara AI Pilihan"
            className="w-full px-3.5 py-2.5 text-sm rounded-2xl"
          />
        </div>

        <div className="rounded-2xl glass-amber p-4">
          <label className="block text-xs font-bold text-amber-900 dark:text-amber-200 mb-1.5">
            Target Video per Bulan
          </label>
          <input
            type="number"
            min={1}
            max={500}
            value={monthlyTarget}
            onChange={(e) => setMonthlyTarget(Number(e.target.value))}
            className="w-full px-3.5 py-2.5 text-sm font-mono-num rounded-2xl glass-input text-slate-900 dark:text-slate-100 focus:bg-white/65 dark:focus:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-300/60"
          />
        </div>

        <div className="rounded-2xl glass-pink p-4">
          <label className="block text-xs font-bold text-pink-900 dark:text-pink-200 mb-1.5">
            Target Video per Minggu
          </label>
          <input
            type="number"
            min={1}
            max={100}
            value={weeklyTarget}
            onChange={(e) => setWeeklyTarget(Number(e.target.value))}
            className="w-full px-3.5 py-2.5 text-sm font-mono-num rounded-2xl glass-input text-slate-900 dark:text-slate-100 focus:bg-white/65 dark:focus:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-pink-300/60"
          />
        </div>
      </div>

      {/* Collapsible Advanced Settings */}
      <div className="glass-indigo rounded-2xl overflow-hidden">
        <button
          type="button"
          onClick={() => setShowAdvanced((prev) => !prev)}
          className="w-full px-4 py-3.5 bg-white/35 dark:bg-slate-800/45 hover:bg-white/55 dark:hover:bg-slate-800/75 flex items-center justify-between text-xs font-bold text-indigo-950 dark:text-indigo-200 cursor-pointer transition-colors"
        >
          <span>Pengaturan Lanjutan (Kurikulum & Mesin AI)</span>
          <ChevronDown
            className={`w-4 h-4 text-indigo-700 dark:text-indigo-300 transition-transform ${
              showAdvanced ? 'rotate-180' : ''
            }`}
          />
        </button>

        {showAdvanced && (
          <div className="p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 gap-4 bg-white/25 dark:bg-slate-900/35 border-t border-white/50 dark:border-white/10">
            <div>
              <label className="block text-xs font-bold text-indigo-950 dark:text-indigo-200 mb-1.5">
                Nama Ruang Kerja
              </label>
              <input
                type="text"
                required
                value={appName}
                onChange={(e) => setAppName(e.target.value)}
                className="w-full px-3.5 py-2 text-xs rounded-2xl glass-input text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-300/60"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-indigo-950 dark:text-indigo-200 mb-1.5">
                Bahasa Utama
              </label>
              <GlassSelect
                value={languagePref}
                onChange={(v) => setLanguagePref(v as 'id' | 'en')}
                options={[
                  { value: 'id', label: 'Bahasa Indonesia' },
                  { value: 'en', label: 'English (Bilingual)' },
                ]}
                ariaLabel="Bahasa Utama"
                className="w-full px-3.5 py-2 text-xs rounded-2xl"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-indigo-950 dark:text-indigo-200 mb-1.5">
                Kurikulum Default
              </label>
              <GlassSelect
                value={defaultCurriculum}
                onChange={setDefaultCurriculum}
                options={[
                  'Kurikulum Merdeka',
                  'Kurikulum 2013 (K-13)',
                  'Kurikulum Satuan Pendidikan (KSP)',
                ]}
                ariaLabel="Kurikulum Default"
                className="w-full px-3.5 py-2 text-xs rounded-2xl"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-indigo-950 dark:text-indigo-200 mb-1.5">
                Tahun Ajaran
              </label>
              <input
                type="text"
                required
                value={academicYear}
                onChange={(e) => setAcademicYear(e.target.value)}
                className="w-full px-3.5 py-2 text-xs rounded-2xl glass-input text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-300/60"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-indigo-950 dark:text-indigo-200 mb-1.5">
                Mesin AI Penulis
              </label>
              <GlassSelect
                value={aiModelText}
                onChange={setAiModelText}
                options={[
                  { value: 'gemini-4-hydrogen', label: 'Cepat & Pintar (Standar)' },
                  { value: 'gemini-3.5-flash-lite', label: 'Hemat Kuota' },
                ]}
                ariaLabel="Mesin AI Penulis"
                className="w-full px-3.5 py-2 text-xs rounded-2xl"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-indigo-950 dark:text-indigo-200 mb-1.5">
                Mesin Suara AI
              </label>
              <GlassSelect
                value={aiModelTts}
                onChange={setAiModelTts}
                options={[
                  { value: 'gemini-3.8-flash-tts', label: 'Suara Ekspresif (Standar)' },
                  { value: 'gemini-3.8-flash-lite-tts', label: 'Suara Cepat & Ringan' },
                ]}
                ariaLabel="Mesin Suara AI"
                className="w-full px-3.5 py-2 text-xs rounded-2xl"
              />
            </div>
          </div>
        )}
      </div>

      {savedNotice && (
        <div className="p-3.5 rounded-2xl glass-emerald text-xs text-emerald-800 dark:text-emerald-200 font-medium flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-300" />
          <span>Pengaturan berhasil disimpan.</span>
        </div>
      )}

      <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3 pt-1">
        <p className="text-xs font-medium text-slate-500 dark:text-slate-400 font-mono-num">
          Versi 1.0.0 · Build 2026.12.11
        </p>
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-2xl bg-[#F47458] hover:bg-[#E55B3C] disabled:opacity-60 text-white text-sm font-semibold shadow-lg shadow-rose-500/20 cursor-pointer transition-colors"
        >
          <Save className="w-4 h-4" />
          <span>{saving ? 'Menyimpan...' : 'Simpan Pengaturan'}</span>
        </button>
      </div>
    </form>
  );
}
