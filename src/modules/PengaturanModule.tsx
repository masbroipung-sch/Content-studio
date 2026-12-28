import React, { useEffect, useState } from 'react';
import { Award, BarChart3, BookOpen, CheckCircle2, ChevronDown, Compass, Moon, Save, Settings, Sun } from 'lucide-react';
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
    curiosityLibraryEnabled,
    setCuriosityLibraryEnabled,
    cpnsLibraryEnabled,
    setCpnsLibraryEnabled,
    setActiveModule,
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
      className="w-full glass-panel rounded-3xl p-5 sm:p-6 lg:p-8 space-y-6"
    >
      <div className="flex items-center gap-3 border-b border-[#D5E6E7] dark:border-[#253740] pb-5">
        <div className="w-9 h-9 rounded-lg bg-[#E6F4F5] dark:bg-[#25A4B2]/14 border border-[#B4DCE0] dark:border-[#25A4B2]/30 text-[#0F7682] dark:text-[#25A4B2] flex items-center justify-center shrink-0">
          <Settings className="w-4 h-4" />
        </div>
        <div>
          <h2 className="text-base font-semibold text-[#1B2B31] dark:text-[#EAF2F4]">
            Pengaturan Akun &amp; Tampilan
          </h2>
          <p className="text-xs text-[#587078] dark:text-[#98AEB6]">
            Atur tema tampilan, nama panggilan, target jumlah video, dan pilihan suara favorit Anda.
          </p>
        </div>
      </div>

      {/* Theme Appearance Card */}
      <div className="rounded-xl bg-[#F5FAFA] dark:bg-[#1B282E] border border-[#D5E6E7] dark:border-[#253740] p-4 space-y-3">
        <div>
          <h3 className="text-xs font-semibold text-[#1B2B31] dark:text-[#EAF2F4]">
            Tema Tampilan Studio
          </h3>
          <p className="text-xs text-[#587078] dark:text-[#98AEB6] mt-0.5">
            Pilih Mode Terang atau Mode Gelap (soft charcoal) agar nyaman untuk penggunaan jangka panjang.
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => setTheme('light')}
            className={`flex items-center gap-3 p-3 min-h-[56px] rounded-lg border text-left transition-colors cursor-pointer ${
              theme === 'light'
                ? 'bg-white border-[#0F7682] text-[#1B2B31] ring-1 ring-[#0F7682]/30'
                : 'bg-white dark:bg-[#162126] border-[#D5E6E7] dark:border-[#253740] text-[#587078] dark:text-[#98AEB6] hover:border-[#BBD2D5] dark:hover:border-[#314854]'
            }`}
          >
            <div className="w-8 h-8 rounded-lg bg-[#EDF6F6] dark:bg-[#1B282E] border border-[#D5E6E7] dark:border-[#253740] text-[#0F7682] flex items-center justify-center shrink-0">
              <Sun className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium text-[#1B2B31] dark:text-[#EAF2F4]">Mode Terang</p>
              <p className="text-[11px] text-[#587078] dark:text-[#98AEB6]">
                Netral, tenang, dan mudah dipindai
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setTheme('dark')}
            className={`flex items-center gap-3 p-3 min-h-[56px] rounded-lg border text-left transition-colors cursor-pointer ${
              theme === 'dark'
                ? 'bg-[#162126] border-[#25A4B2] text-[#EAF2F4] ring-1 ring-[#25A4B2]/30'
                : 'bg-white dark:bg-[#162126] border-[#D5E6E7] dark:border-[#253740] text-[#587078] dark:text-[#98AEB6] hover:border-[#BBD2D5] dark:hover:border-[#314854]'
            }`}
          >
            <div className="w-8 h-8 rounded-lg bg-[#22323A] border border-[#314854] text-[#25A4B2] flex items-center justify-center shrink-0">
              <Moon className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium text-[#1B2B31] dark:text-[#EAF2F4]">Mode Gelap</p>
              <p className="text-[11px] text-[#587078] dark:text-[#98AEB6]">
                Soft charcoal, nyaman untuk mata
              </p>
            </div>
          </button>
        </div>
      </div>

      {/* Feature Toggle & Social Connections Row */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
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
                ? 'bg-[#0F7682] hover:bg-[#0B606B] text-white shadow-sm'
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

        {/* Curiosity & Fun Facts Feature Toggle Card */}
        <div className="rounded-2xl glass-emerald p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#0F7682]/15 text-[#0F7682] dark:text-[#57C2CE] flex items-center justify-center shrink-0">
              <Compass className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100">
                  Curiosity &amp; Fun Facts (Library 5 Pilar)
                </h3>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                    curiosityLibraryEnabled
                      ? 'bg-emerald-500 text-white'
                      : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {curiosityLibraryEnabled ? 'Aktif' : 'Nonaktif'}
                </span>
              </div>
              <p className="text-[11px] text-slate-700 dark:text-slate-300 mt-1 leading-relaxed">
                Menyediakan library 5 pilar Curiosity &amp; Asisten Ideasi 6 Mode (Brainstorming, Viral Potential, Kalender, Anti-Repetisi) untuk konten edukasi umum (video pendek maupun panjang) di <strong>Jadwal &amp; Upload</strong> serta <strong>Ide Konten</strong>.
              </p>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={curiosityLibraryEnabled}
            onClick={() => setCuriosityLibraryEnabled(!curiosityLibraryEnabled)}
            className={`shrink-0 inline-flex items-center gap-2.5 px-4 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              curiosityLibraryEnabled
                ? 'bg-[#0F7682] hover:bg-[#0B606B] text-white shadow-sm'
                : 'glass-input text-slate-700 dark:text-slate-200 hover:bg-white/80 dark:hover:bg-slate-800'
            }`}
          >
            <span
              className={`w-8 h-4.5 rounded-full relative transition-colors inline-flex items-center p-0.5 ${
                curiosityLibraryEnabled ? 'bg-white/30' : 'bg-slate-300 dark:bg-slate-600'
              }`}
            >
              <span
                className={`w-3.5 h-3.5 rounded-full bg-white shadow-xs transition-transform ${
                  curiosityLibraryEnabled ? 'translate-x-3.5' : 'translate-x-0'
                }`}
              />
            </span>
            <span>{curiosityLibraryEnabled ? 'Nonaktifkan' : 'Aktifkan'}</span>
          </button>
        </div>

        {/* CPNS & ASN Strategy Toggle Card */}
        <div className="rounded-2xl glass-violet p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-blue-500/15 text-blue-700 dark:text-sky-300 flex items-center justify-center shrink-0">
              <Award className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100">
                  Strategi Konten CPNS &amp; ASN (Library 6 Pilar)
                </h3>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                    cpnsLibraryEnabled
                      ? 'bg-emerald-500 text-white'
                      : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {cpnsLibraryEnabled ? 'Aktif' : 'Nonaktif'}
                </span>
              </div>
              <p className="text-[11px] text-slate-700 dark:text-slate-300 mt-1 leading-relaxed">
                Library 6 Pilar seleksi CPNS (TIU 30%, TWK 20%, TKP 20%, Trik 15%, Persiapan 10%, Wawasan ASN 5%), 4 Format Video (A–D), dan Asisten Strategi di <strong>Jadwal &amp; Upload</strong> serta <strong>Ide Konten</strong>.
              </p>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={cpnsLibraryEnabled}
            onClick={() => setCpnsLibraryEnabled(!cpnsLibraryEnabled)}
            className={`shrink-0 inline-flex items-center gap-2.5 px-4 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              cpnsLibraryEnabled
                ? 'bg-[#0F7682] hover:bg-[#0B606B] text-white shadow-sm'
                : 'glass-input text-slate-700 dark:text-slate-200 hover:bg-white/80 dark:hover:bg-slate-800'
            }`}
          >
            <span
              className={`w-8 h-4.5 rounded-full relative transition-colors inline-flex items-center p-0.5 ${
                cpnsLibraryEnabled ? 'bg-white/30' : 'bg-slate-300 dark:bg-slate-600'
              }`}
            >
              <span
                className={`w-3.5 h-3.5 rounded-full bg-white shadow-xs transition-transform ${
                  cpnsLibraryEnabled ? 'translate-x-3.5' : 'translate-x-0'
                }`}
              />
            </span>
            <span>{cpnsLibraryEnabled ? 'Nonaktifkan' : 'Aktifkan'}</span>
          </button>
        </div>

        {/* Social Platform Connections Info Card */}
        <div className="rounded-2xl glass-sky p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-blue-500/15 text-blue-700 dark:text-sky-300 flex items-center justify-center shrink-0">
              <BarChart3 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-xs font-bold text-blue-950 dark:text-sky-200">
                Koneksi Akun Sosmed (YouTube Shorts, IG Reels, TikTok)
              </h3>
              <p className="text-[11px] text-blue-900/80 dark:text-slate-300 mt-1 leading-relaxed">
                <strong>YouTube Shorts</strong>, <strong>Instagram Reels</strong>, dan <strong>TikTok</strong> sudah memiliki tombol koneksi langsung di <strong>Performa → Analitik &amp; Growth AI</strong>.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setActiveModule('performa')}
            className="shrink-0 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#0F7682] hover:bg-[#0B606B] text-white text-xs font-bold cursor-pointer whitespace-nowrap"
          >
            <span>Buka Analitik</span>
          </button>
        </div>
      </div>

      {/* PWA Install Card */}
      <PWAInstallButton variant="card" />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl glass-sky p-4">
          <label className="block text-xs font-bold text-sky-900 dark:text-sky-200 mb-1.5">
            Nama Panggilan Anda
          </label>
          <input
            type="text"
            required
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            className="w-full px-3.5 py-2.5 text-sm rounded-2xl glass-input text-slate-900 dark:text-slate-100 focus:bg-white/65 dark:focus:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-400/50"
          />
        </div>

        <div className="rounded-2xl glass-violet p-4">
          <label className="block text-xs font-bold text-blue-900 dark:text-sky-200 mb-1.5">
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

        <div className="rounded-2xl glass-sky p-4">
          <label className="block text-xs font-bold text-[#0B5C66] dark:text-[#7CD8E1] mb-1.5">
            Target Video per Bulan
          </label>
          <input
            type="number"
            min={1}
            max={500}
            value={monthlyTarget}
            onChange={(e) => setMonthlyTarget(Number(e.target.value))}
            className="w-full px-3.5 py-2.5 text-sm font-mono-num rounded-2xl glass-input text-slate-900 dark:text-slate-100 focus:bg-white/65 dark:focus:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-400/50"
          />
        </div>

        <div className="rounded-2xl glass-pink p-4">
          <label className="block text-xs font-bold text-sky-900 dark:text-sky-200 mb-1.5">
            Target Video per Minggu
          </label>
          <input
            type="number"
            min={1}
            max={100}
            value={weeklyTarget}
            onChange={(e) => setWeeklyTarget(Number(e.target.value))}
            className="w-full px-3.5 py-2.5 text-sm font-mono-num rounded-2xl glass-input text-slate-900 dark:text-slate-100 focus:bg-white/65 dark:focus:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-400/50"
          />
        </div>
      </div>

      {/* Collapsible Advanced Settings */}
      <div className="glass-indigo rounded-2xl overflow-hidden">
        <button
          type="button"
          onClick={() => setShowAdvanced((prev) => !prev)}
          className="w-full px-4 py-3.5 bg-white/35 dark:bg-slate-800/45 hover:bg-white/55 dark:hover:bg-slate-800/75 flex items-center justify-between text-xs font-bold text-blue-950 dark:text-sky-200 cursor-pointer transition-colors"
        >
          <span>Pengaturan Mesin AI (Opsional)</span>
          <ChevronDown
            className={`w-4 h-4 text-blue-700 dark:text-sky-300 transition-transform ${
              showAdvanced ? 'rotate-180' : ''
            }`}
          />
        </button>

        {showAdvanced && (
          <div className="p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 gap-4 bg-white/25 dark:bg-slate-900/35 border-t border-white/50 dark:border-white/10">
            <div>
              <label className="block text-xs font-bold text-blue-950 dark:text-sky-200 mb-1.5">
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
              <label className="block text-xs font-bold text-blue-950 dark:text-sky-200 mb-1.5">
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
          Build 1.0.0
        </p>
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-2xl bg-[#0F7682] hover:bg-[#0B606B] disabled:opacity-60 text-white text-sm font-semibold cursor-pointer transition-colors"
        >
          <Save className="w-4 h-4" />
          <span>{saving ? 'Menyimpan...' : 'Simpan Pengaturan'}</span>
        </button>
      </div>
    </form>
  );
}
