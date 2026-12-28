import React, { Suspense, lazy } from 'react';
import {
  Archive,
  ArrowRight,
  CalendarClock,
  FileText,
  LayoutGrid,
  Lightbulb,
  Loader2,
  Plus,
  Target,
} from 'lucide-react';
import { ContentStatusLabel } from '../components/ContentStatusLabel';
import { DashboardEditorialMotif } from '../components/ModuleIllustrations';
import { useWorkspace } from '../context/WorkspaceContext';
import {
  formatPlannerDateLabel,
  getAnalysisContentStatus,
  getAudioContentStatus,
  getIdeaScheduleInfo,
  getPlannerStatusMeta,
  getScriptContentStatus,
  isFixedScheduleDate,
  plannerStatusToTone,
  type ContentStatusTone,
} from '../lib/uploadAssistantHelpers';
import type { ModuleKey } from '../types';

const LibraryProduksiModule = lazy(() =>
  import('./LibraryProduksiModule').then((m) => ({ default: m.LibraryProduksiModule })),
);

function getIndonesianGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 11) return 'Selamat Pagi';
  if (hour < 15) return 'Selamat Siang';
  if (hour < 18) return 'Selamat Sore';
  return 'Selamat Malam';
}

export function DashboardModule() {
  const {
    workspace,
    analyses,
    ideas,
    plannerItems,
    scripts,
    audios,
    recentActivities,
    activeModule,
    setActiveModule,
    setQuickCreateModalOpen,
  } = useWorkspace();

  const totalArchiveCount =
    analyses.length + ideas.length + plannerItems.length + scripts.length + audios.length;
  const isArchiveTab = activeModule === 'library';

  const currentMonth = new Date().toISOString().slice(0, 7);
  const monthlyTarget = workspace?.monthlyTarget || 12;
  const completedThisMonth = plannerItems.filter(
    (p) => p.monthKey === currentMonth && p.status === 'Selesai Dipublikasikan',
  ).length;
  const targetPct = Math.min(100, Math.round((completedThisMonth / monthlyTarget) * 100));

  const todayStr = new Date().toISOString().slice(0, 10);
  const upcomingSchedule =
    plannerItems
      .filter((p) => p.status !== 'Selesai Dipublikasikan' && isFixedScheduleDate(p.scheduledDate))
      .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate))
      .find((p) => p.scheduledDate >= todayStr) ||
    plannerItems.find((p) => p.status !== 'Selesai Dipublikasikan');

  const stepFlow: {
    stepNumber: string;
    title: string;
    hint: string;
    countText: string;
    module: ModuleKey;
  }[] = [
    {
      stepNumber: '01',
      title: 'Riset & Bank Ide',
      hint: 'Cari topik ramai & pilih ide judul',
      countText: `${analyses.length} riset · ${ideas.length} ide`,
      module: 'analisis',
    },
    {
      stepNumber: '02',
      title: 'Studio Naskah',
      hint: 'Tulis narasi sesuai ide pilihan',
      countText: `${scripts.length} naskah`,
      module: 'naskah',
    },
    {
      stepNumber: '03',
      title: 'Buat Suara AI',
      hint: 'Ubah naskah jadi audio jernih',
      countText: `${audios.length} audio`,
      module: 'voice',
    },
    {
      stepNumber: '04',
      title: 'Caption Sosmed',
      hint: 'Racik caption singkat & pilih tanggal',
      countText: 'Siap copy-paste',
      module: 'caption',
    },
    {
      stepNumber: '05',
      title: 'Jadwal Upload',
      hint: 'Atur jadwal tayang tanpa bentrok',
      countText: `${plannerItems.length} jadwal`,
      module: 'planner',
    },
  ];

  const compactActivities = recentActivities.slice(0, 5);

  return (
    <div className="space-y-6">
      {/* Segmented View Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Tampilan laporan dan arsip"
          className="inline-flex items-center gap-1 p-1 rounded-xl bg-white/55 dark:bg-[#19252B]/75 border border-white/75 dark:border-white/10 backdrop-blur-md"
        >
          <button
            type="button"
            role="tab"
            aria-selected={!isArchiveTab}
            onClick={() => setActiveModule('dashboard')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 min-h-[34px] rounded-lg text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
              !isArchiveTab
                ? 'teal-pill-active text-white'
                : 'text-[#587078] dark:text-[#98AEB6] hover:text-[#1B2B31] dark:hover:text-[#EAF2F4]'
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            <span>Ringkasan</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={isArchiveTab}
            onClick={() => setActiveModule('library')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 min-h-[34px] rounded-lg text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
              isArchiveTab
                ? 'teal-pill-active text-white'
                : 'text-[#587078] dark:text-[#98AEB6] hover:text-[#1B2B31] dark:hover:text-[#EAF2F4]'
            }`}
          >
            <Archive className="w-3.5 h-3.5" />
            <span>Arsip Konten ({totalArchiveCount})</span>
          </button>
        </div>

        <p className="text-xs text-[#587078] dark:text-[#98AEB6] font-mono-num">
          {isArchiveTab
            ? `${totalArchiveCount} item tersimpan`
            : `Target bulan ini: ${completedThisMonth}/${monthlyTarget} (${targetPct}%)`}
        </p>
      </div>

      {isArchiveTab ? (
        <Suspense
          fallback={
            <div className="py-12 flex items-center justify-center gap-2 text-xs text-[#587078] dark:text-[#98AEB6]">
              <Loader2 className="w-4 h-4 animate-spin text-[#0F7682] dark:text-[#25A4B2]" />
              <span>Memuat arsip proyek...</span>
            </div>
          }
        >
          <LibraryProduksiModule />
        </Suspense>
      ) : (
        <div className="space-y-6">
          {/* Greeting, Abstract Editorial Motif & Primary Action Row */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[#12424B]/[0.08] dark:border-white/10">
            <div className="flex items-center gap-5 min-w-0">
              <div className="hidden md:flex items-center justify-center shrink-0">
                <DashboardEditorialMotif className="w-28 h-[72px]" />
              </div>
              <div className="min-w-0">
                <h2 className="text-xl sm:text-2xl font-bold text-[#1B2B31] dark:text-[#EAF2F4] tracking-tight [text-wrap:balance]">
                  {getIndonesianGreeting()}, {workspace?.displayName || 'Pendidik'}
                </h2>
                <p className="text-sm text-[#587078] dark:text-[#98AEB6] mt-1">
                  Pantau progres produksi dan lanjutkan konten dari langkah terakhir.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => setQuickCreateModalOpen(true)}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 min-h-[40px] rounded-xl qp-btn-primary text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>Mulai Proyek Baru</span>
              </button>
            </div>
          </div>

          {/* Clean 4-Column Summary Metrics */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <div className="glass-panel rounded-2xl p-4 space-y-1.5">
              <div className="flex items-center gap-2.5">
                <span className="w-7 h-7 rounded-full bg-violet-500/15 dark:bg-violet-400/20 text-violet-600 dark:text-violet-300 flex items-center justify-center shrink-0">
                  <Lightbulb className="w-3.5 h-3.5" />
                </span>
                <p className="text-xs font-medium text-[#587078] dark:text-[#98AEB6]">Riset &amp; Ide</p>
              </div>
              <p className="text-2xl font-bold text-[#1B2B31] dark:text-[#EAF2F4] font-mono-num">
                {ideas.length}
              </p>
              <p className="text-[11px] text-[#587078] dark:text-[#98AEB6] font-mono-num">
                {analyses.length} riset tersimpan
              </p>
            </div>

            <div className="glass-panel rounded-2xl p-4 space-y-1.5">
              <div className="flex items-center gap-2.5">
                <span className="w-7 h-7 rounded-full bg-pink-500/15 dark:bg-pink-400/20 text-pink-600 dark:text-pink-300 flex items-center justify-center shrink-0">
                  <FileText className="w-3.5 h-3.5" />
                </span>
                <p className="text-xs font-medium text-[#587078] dark:text-[#98AEB6]">Naskah &amp; Suara</p>
              </div>
              <p className="text-2xl font-bold text-[#1B2B31] dark:text-[#EAF2F4] font-mono-num">
                {scripts.length}
              </p>
              <p className="text-[11px] text-[#587078] dark:text-[#98AEB6] font-mono-num">
                {audios.length} audio AI dibuat
              </p>
            </div>

            <div className="glass-panel rounded-2xl p-4 space-y-1.5">
              <div className="flex items-center gap-2.5">
                <span className="w-7 h-7 rounded-full bg-cyan-500/15 dark:bg-cyan-400/20 text-[#0F7682] dark:text-[#57C2CE] flex items-center justify-center shrink-0">
                  <Target className="w-3.5 h-3.5" />
                </span>
                <p className="text-xs font-medium text-[#587078] dark:text-[#98AEB6]">Target Bulan Ini</p>
              </div>
              <p className="text-2xl font-bold text-[#1B2B31] dark:text-[#EAF2F4] font-mono-num">
                {completedThisMonth}/{monthlyTarget}
              </p>
              <div className="w-full h-1.5 rounded-full bg-[#12424B]/10 dark:bg-white/10 overflow-hidden mt-1">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#0F7682] to-[#23A3B0] dark:from-[#25A4B2] dark:to-[#5ED2DD] transition-[width] duration-300"
                  style={{ width: `${targetPct}%` }}
                />
              </div>
            </div>

            <button
              type="button"
              onClick={() => setActiveModule('planner')}
              className="text-left glass-panel hover:border-[#0F7682]/35 dark:hover:border-[#25A4B2]/45 rounded-2xl p-4 space-y-1.5 transition-all cursor-pointer min-w-0"
            >
              <div className="flex items-center justify-between gap-2 text-xs font-medium text-[#587078] dark:text-[#98AEB6]">
                <span className="inline-flex items-center gap-2">
                  <span className="w-7 h-7 rounded-full bg-[#0F7682]/15 dark:bg-[#25A4B2]/20 text-[#0F7682] dark:text-[#57C2CE] flex items-center justify-center shrink-0">
                    <CalendarClock className="w-3.5 h-3.5" />
                  </span>
                  <span>Jadwal Terdekat</span>
                </span>
              </div>
              <p className="text-sm font-semibold text-[#1B2B31] dark:text-[#EAF2F4] truncate pt-0.5">
                {upcomingSchedule ? upcomingSchedule.title : 'Belum ada jadwal'}
              </p>
              <p className="text-[11px] text-[#587078] dark:text-[#98AEB6] font-mono-num">
                {upcomingSchedule
                  ? formatPlannerDateLabel(upcomingSchedule.scheduledDate, 'Tersedia di Jadwal · Belum bertanggal')
                  : 'Klik untuk atur jadwal'}
              </p>
            </button>
          </div>

          {/* Simple Tonal Production Distribution Bar (only rendered when real data exists) */}
          {totalArchiveCount > 0 && (
            <div className="glass-panel rounded-2xl p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-semibold text-[#1B2B31] dark:text-[#EAF2F4]">
                  Distribusi Aset Produksi
                </h3>
                <span className="text-[11px] font-mono-num text-[#587078] dark:text-[#98AEB6]">
                  {totalArchiveCount} total entri tersimpan
                </span>
              </div>
              <div className="h-2.5 w-full rounded-full overflow-hidden bg-[#12424B]/10 dark:bg-white/10 flex">
                {[
                  { label: 'Riset', count: analyses.length, color: 'bg-[#0B5B65]' },
                  { label: 'Ide', count: ideas.length, color: 'bg-[#0F7682]' },
                  { label: 'Naskah', count: scripts.length, color: 'bg-[#229CA8]' },
                  { label: 'Suara', count: audios.length, color: 'bg-[#5EC6CF]' },
                  { label: 'Jadwal', count: plannerItems.length, color: 'bg-[#F09A9E] dark:bg-[#D9787D]' },
                ]
                  .filter((item) => item.count > 0)
                  .map((item) => (
                    <div
                      key={item.label}
                      style={{ width: `${(item.count / totalArchiveCount) * 100}%` }}
                      className={`${item.color} h-full transition-all duration-300`}
                      title={`${item.label}: ${item.count}`}
                    />
                  ))}
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-[#587078] dark:text-[#98AEB6]">
                {[
                  { label: 'Riset', count: analyses.length, dot: 'bg-[#0B5B65]' },
                  { label: 'Ide', count: ideas.length, dot: 'bg-[#0F7682]' },
                  { label: 'Naskah', count: scripts.length, dot: 'bg-[#229CA8]' },
                  { label: 'Suara AI', count: audios.length, dot: 'bg-[#5EC6CF]' },
                  { label: 'Jadwal', count: plannerItems.length, dot: 'bg-[#F09A9E] dark:bg-[#D9787D]' },
                ].map((item) => (
                  <span key={item.label} className="inline-flex items-center gap-1.5">
                    <span className={`w-2 h-2 rounded-full shrink-0 ${item.dot}`} aria-hidden="true" />
                    <span>{item.label}</span>
                    <span className="font-mono-num font-semibold text-[#1B2B31] dark:text-[#EAF2F4]">
                      {item.count}
                    </span>
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* 5-Step Production Workflow */}
          <section className="glass-panel rounded-2xl p-5">
            <div className="flex items-center justify-between gap-2 mb-4">
              <h3 className="text-sm font-bold text-[#1B2B31] dark:text-[#EAF2F4]">
                Alur Produksi Konten
              </h3>
              <button
                type="button"
                onClick={() => setActiveModule('analisis')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F7682] dark:text-[#57C2CE] hover:underline cursor-pointer whitespace-nowrap"
              >
                <span>Buka Langkah 1</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              {stepFlow.map((step) => (
                <button
                  key={step.stepNumber}
                  type="button"
                  onClick={() => setActiveModule(step.module)}
                  className="group text-left p-4 rounded-xl bg-white/55 dark:bg-[#1B282E]/70 border border-white/75 dark:border-white/10 hover:border-[#0F7682]/40 dark:hover:border-[#25A4B2]/50 hover:bg-white/85 dark:hover:bg-[#22323A] transition-all cursor-pointer flex flex-col justify-between gap-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold font-mono-num text-[#0F7682] dark:text-[#57C2CE]">
                      {step.stepNumber}
                    </span>
                    <ArrowRight className="w-3.5 h-3.5 text-[#587078] dark:text-[#98AEB6] group-hover:text-[#0F7682] dark:group-hover:text-[#57C2CE] transition-colors" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-[#1B2B31] dark:text-[#EAF2F4] leading-snug">
                      {step.title}
                    </p>
                    <p className="text-xs text-[#587078] dark:text-[#98AEB6] mt-1 leading-snug">
                      {step.hint}
                    </p>
                  </div>
                  <p className="text-[11px] font-medium text-[#587078] dark:text-[#98AEB6] font-mono-num">
                    {step.countText}
                  </p>
                </button>
              ))}
            </div>
          </section>

          {/* Recent Activities */}
          <section className="glass-panel rounded-2xl overflow-hidden">
            <div className="flex items-center justify-between gap-2 px-5 py-4 border-b border-[#12424B]/[0.07] dark:border-white/10">
              <h3 className="text-sm font-bold text-[#1B2B31] dark:text-[#EAF2F4]">
                Pekerjaan Terakhir
              </h3>
              <button
                type="button"
                onClick={() => setActiveModule('library')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F7682] dark:text-[#57C2CE] hover:underline cursor-pointer whitespace-nowrap"
              >
                <span>Lihat semua ({totalArchiveCount})</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {compactActivities.length === 0 ? (
              <div className="py-10 px-5 text-center space-y-2">
                <p className="text-sm font-semibold text-[#1B2B31] dark:text-[#EAF2F4]">
                  Belum ada konten yang dibuat
                </p>
                <p className="text-xs text-[#587078] dark:text-[#98AEB6] max-w-md mx-auto">
                  Mulai dari mencari tren topik ramai atau langsung buat ide video pertama Anda.
                </p>
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => setActiveModule('analisis')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-xl qp-btn-primary text-xs font-semibold cursor-pointer"
                  >
                    <span>Mulai Riset Topik</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ) : (
              <div className="divide-y divide-[#12424B]/[0.07] dark:divide-white/10">
                {compactActivities.map((act) => {
                  let statusInfo: { label: string; tone: ContentStatusTone } | null = null;
                  if (act.id.startsWith('anl-')) {
                    const found = analyses.find((a) => `anl-${a.id}` === act.id);
                    if (found) {
                      const st = getAnalysisContentStatus(found, ideas, plannerItems, scripts, audios);
                      statusInfo = { label: st.label, tone: st.tone };
                    }
                  } else if (act.id.startsWith('ide-')) {
                    const found = ideas.find((i) => `ide-${i.id}` === act.id);
                    if (found) {
                      const info = getIdeaScheduleInfo(found, plannerItems, scripts, audios);
                      statusInfo = { label: info.scheduleLabel, tone: info.statusTone };
                    }
                  } else if (act.id.startsWith('pln-')) {
                    const found = plannerItems.find((p) => `pln-${p.id}` === act.id);
                    if (found) {
                      const meta = getPlannerStatusMeta(found.status);
                      statusInfo = {
                        label: `${meta.label} · ${formatPlannerDateLabel(found.scheduledDate, 'Belum bertanggal')}`,
                        tone: plannerStatusToTone(found.status),
                      };
                    }
                  } else if (act.id.startsWith('scr-')) {
                    const found = scripts.find((s) => `scr-${s.id}` === act.id);
                    if (found) {
                      const st = getScriptContentStatus(found, plannerItems, audios);
                      statusInfo = { label: st.label, tone: st.tone };
                    }
                  } else if (act.id.startsWith('aud-')) {
                    const found = audios.find((au) => `aud-${au.id}` === act.id);
                    if (found) {
                      const st = getAudioContentStatus(found, plannerItems, scripts);
                      statusInfo = { label: st.label, tone: st.tone };
                    }
                  }

                  return (
                    <button
                      key={act.id}
                      type="button"
                      onClick={() => setActiveModule(act.targetModule)}
                      className="w-full px-5 py-3.5 flex items-center justify-between gap-4 hover:bg-white/55 dark:hover:bg-white/[0.04] transition-colors text-left cursor-pointer"
                    >
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                          <p className="text-sm font-semibold text-[#1B2B31] dark:text-[#EAF2F4] truncate">
                            {act.title}
                          </p>
                          {statusInfo && (
                            <ContentStatusLabel label={statusInfo.label} tone={statusInfo.tone} />
                          )}
                        </div>
                        <p className="text-xs text-[#587078] dark:text-[#98AEB6] truncate">
                          {act.subtitle}
                        </p>
                      </div>
                      <span className="text-xs font-semibold text-[#0F7682] dark:text-[#57C2CE] whitespace-nowrap shrink-0">
                        Buka
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
