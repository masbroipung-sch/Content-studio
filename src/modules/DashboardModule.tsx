import React, { useMemo } from 'react';
import {
  Archive,
  ArrowRight,
  Bot,
  CalendarClock,
  CheckCircle2,
  Clock,
  LayoutGrid,
  MessageCircleHeart,
  Plus,
} from 'lucide-react';
import {
  BrainWireframeIllustration,
  LampIllustration,
  PresentationIllustration,
  RocketIllustration,
  ScriptFolderIllustration,
  VoiceMicIllustration,
} from '../components/ModuleIllustrations';
import { useWorkspace } from '../context/WorkspaceContext';
import { buildLocalAssistantAdvice } from '../lib/uploadAssistantHelpers';
import { LibraryProduksiModule } from './LibraryProduksiModule';
import type { ModuleKey } from '../types';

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

  const todayStr = new Date().toISOString().slice(0, 10);
  const upcomingSchedule =
    plannerItems
      .filter((p) => p.status !== 'Selesai Dipublikasikan')
      .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate))
      .find((p) => p.scheduledDate >= todayStr) ||
    plannerItems.find((p) => p.status !== 'Selesai Dipublikasikan');

  const assistantSummary = useMemo(
    () =>
      buildLocalAssistantAdvice(
        workspace?.displayName || 'Pendidik',
        plannerItems,
        workspace?.weeklyTarget || 3,
      ),
    [workspace?.displayName, workspace?.weeklyTarget, plannerItems],
  );

  const beginnerSteps: {
    stepNumber: number;
    title: string;
    hint: string;
    countText: string;
    module: ModuleKey;
    cardClass: string;
    badgeClass: string;
    arrowClass: string;
  }[] = [
    {
      stepNumber: 1,
      title: 'Riset & Bank Ide',
      hint: 'Cari topik ramai & pilih ide judul',
      countText: `${analyses.length} riset · ${ideas.length} ide`,
      module: 'analisis',
      cardClass: 'glass-pink hover:-translate-y-0.5',
      badgeClass: 'bg-[#F472B6] text-white',
      arrowClass: 'text-pink-700 dark:text-pink-300 group-hover:translate-x-0.5',
    },
    {
      stepNumber: 2,
      title: 'Studio Naskah',
      hint: 'Tulis narasi sesuai ide pilihan',
      countText: `${scripts.length} naskah`,
      module: 'naskah',
      cardClass: 'glass-sky hover:-translate-y-0.5',
      badgeClass: 'bg-[#60A5FA] text-white',
      arrowClass: 'text-sky-700 dark:text-sky-300 group-hover:translate-x-0.5',
    },
    {
      stepNumber: 3,
      title: 'Buat Suara AI',
      hint: 'Ubah naskah jadi audio jernih',
      countText: `${audios.length} audio`,
      module: 'voice',
      cardClass: 'glass-indigo hover:-translate-y-0.5',
      badgeClass: 'bg-[#8B5CF6] text-white',
      arrowClass: 'text-violet-700 dark:text-violet-300 group-hover:translate-x-0.5',
    },
    {
      stepNumber: 4,
      title: 'Caption & Jadwal',
      hint: 'Buat caption ringkas lalu jadwalkan',
      countText: `${plannerItems.length} jadwal`,
      module: 'caption',
      cardClass: 'glass-violet hover:-translate-y-0.5',
      badgeClass: 'bg-[#A78BFA] text-white',
      arrowClass: 'text-violet-700 dark:text-violet-300 group-hover:translate-x-0.5',
    },
  ];

  const mainModuleCards: {
    key: ModuleKey;
    kicker: string;
    title: string;
    desc: string;
    metricText: string;
    bgClass: string;
    textClass: string;
    subTextClass: string;
    illustration: React.ReactNode;
  }[] = [
    {
      key: 'analisis',
      kicker: 'RISET TREN',
      title: 'Cari Tren Viral',
      desc: 'Lihat topik video yang sedang ramai dicari dan cocok untuk penonton Anda.',
      metricText: `${analyses.length} riset tersimpan`,
      bgClass: 'bg-[#FCD34D]',
      textClass: 'text-slate-900',
      subTextClass: 'text-slate-800/80',
      illustration: <LampIllustration />,
    },
    {
      key: 'bank-ide',
      kicker: 'BANK IDE',
      title: 'Bank Ide Konten',
      desc: 'Buat ide video, hook pembuka, dan judul singkat yang memancing klik.',
      metricText: `${ideas.length} ide tersimpan`,
      bgClass: 'bg-[#F472B6]',
      textClass: 'text-white',
      subTextClass: 'text-white/90',
      illustration: <PresentationIllustration />,
    },
    {
      key: 'naskah',
      kicker: 'NASKAH VIDEO',
      title: 'Studio Naskah',
      desc: 'Tulis naskah siap baca otomatis yang nyambung lurus dengan ide terpilih.',
      metricText: `${scripts.length} naskah tersimpan`,
      bgClass: 'bg-[#60A5FA]',
      textClass: 'text-white',
      subTextClass: 'text-white/90',
      illustration: <ScriptFolderIllustration />,
    },
    {
      key: 'voice',
      kicker: 'REKAMAN SUARA',
      title: 'Buat Suara AI',
      desc: 'Ubah naskah Anda menjadi suara narasi yang jernih dan siap diunduh.',
      metricText: `${audios.length} audio siap pakai`,
      bgClass: 'bg-[#8B5CF6]',
      textClass: 'text-white',
      subTextClass: 'text-white/90',
      illustration: <VoiceMicIllustration />,
    },
    {
      key: 'caption',
      kicker: 'CAPTION SOSMED',
      title: 'Caption Sosmed',
      desc: 'Racik caption singkat ber-hook untuk TikTok, IG Reels, dan Shorts.',
      metricText: 'Siap copy-paste upload',
      bgClass: 'bg-[#38BDF8]',
      textClass: 'text-white',
      subTextClass: 'text-white/90',
      illustration: <RocketIllustration />,
    },
    {
      key: 'planner',
      kicker: 'JADWAL UPLOAD',
      title: 'Jadwal Upload',
      desc: 'Jadwalkan ide tersimpan otomatis tanpa bentrok dan pantau jam ramai.',
      metricText: `${completedThisMonth}/${monthlyTarget} target bulan ini`,
      bgClass: 'bg-[#A78BFA]',
      textClass: 'text-white',
      subTextClass: 'text-white/90',
      illustration: <BrainWireframeIllustration />,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Beranda & Arsip Switcher */}
      <div className="glass-panel rounded-[26px] p-2 flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setActiveModule('dashboard')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-2xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
              !isArchiveTab
                ? 'bg-gradient-to-r from-[#FF7E5F] to-[#F47458] text-white shadow-sm'
                : 'text-slate-700 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-slate-800/70'
            }`}
          >
            <LayoutGrid className="w-4 h-4" />
            <span>Ringkasan Studio</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveModule('library')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-2xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
              isArchiveTab
                ? 'bg-gradient-to-r from-[#FBBF24] to-[#D97706] text-white shadow-sm'
                : 'text-slate-700 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-slate-800/70'
            }`}
          >
            <Archive className="w-4 h-4" />
            <span>Arsip Semua File ({totalArchiveCount})</span>
          </button>
        </div>

        <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 px-2 hidden sm:block">
          {isArchiveTab
            ? 'Semua riset, ide, jadwal, naskah, dan audio tersimpan rapi di sini.'
            : 'Alur berurutan dari Langkah 1 sampai siap upload.'}
        </p>
      </div>

      {isArchiveTab ? (
        <LibraryProduksiModule />
      ) : (
        <div className="space-y-8">
      {/* Greeting & Quick Actions */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-100 tracking-tight [text-wrap:balance]">
            {getIndonesianGreeting()}, {workspace?.displayName || 'Pendidik'}
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Ikuti langkah berurutan di bawah ini untuk membuat konten dari awal hingga siap upload.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setActiveModule('planner')}
            className="glass-violet flex items-center gap-3 px-4 py-2.5 rounded-2xl hover:brightness-[0.98] dark:hover:brightness-110 text-left transition-all cursor-pointer"
          >
            <CalendarClock className="w-5 h-5 text-violet-700 dark:text-violet-300 shrink-0" />
            <div>
              <p className="text-[11px] font-medium text-violet-800 dark:text-violet-300">Jadwal Terdekat</p>
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate max-w-[220px]">
                {upcomingSchedule
                  ? `${upcomingSchedule.title} · ${upcomingSchedule.scheduledDate}`
                  : 'Belum ada jadwal'}
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setQuickCreateModalOpen(true)}
            className="inline-flex items-center gap-2 px-5 py-3 rounded-full bg-slate-900 hover:bg-slate-800 dark:bg-sky-500 dark:hover:bg-sky-400 text-white dark:text-slate-950 text-sm font-semibold shadow-lg shadow-slate-900/15 dark:shadow-none transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Mulai Proyek Baru</span>
          </button>
        </div>
      </div>

      {/* 4-Step Beginner Onboarding Strip */}
      <div className="glass-panel rounded-3xl p-5">
        <div className="flex items-center justify-between gap-2 mb-3.5">
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            Alur Mudah untuk Pemula (Klik Langkah untuk Memulai)
          </h3>
          <span className="text-xs text-slate-600 dark:text-slate-400 hidden sm:inline">
            Target bulan ini:{' '}
            <strong className="text-slate-900 dark:text-slate-100 font-mono-num">
              {completedThisMonth}/{monthlyTarget}
            </strong>{' '}
            konten
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
          {beginnerSteps.map((step) => (
            <button
              key={step.stepNumber}
              type="button"
              onClick={() => setActiveModule(step.module)}
              className={`group text-left p-4 rounded-2xl transition-all cursor-pointer flex flex-col justify-between gap-2 ${step.cardClass}`}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`inline-flex items-center justify-center w-6 h-6 rounded-full text-xs font-bold font-mono-num shadow-xs ${step.badgeClass}`}
                >
                  {step.stepNumber}
                </span>
                <ArrowRight className={`w-3.5 h-3.5 transition-transform ${step.arrowClass}`} />
              </div>
              <div>
                <p className="text-sm font-bold text-slate-900 dark:text-slate-100">{step.title}</p>
                <p className="text-xs text-slate-700/85 dark:text-slate-300 mt-0.5">{step.hint}</p>
              </div>
              <p className="text-[11px] font-semibold text-slate-700/80 dark:text-slate-400 font-mono-num">
                {step.countText}
              </p>
            </button>
          ))}
        </div>
      </div>

      {/* Clean Assistant Reminder Strip */}
      <div className="glass-panel rounded-3xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5 min-w-0">
          <div className="w-10 h-10 rounded-2xl bg-[#F47458] text-white shadow-md shadow-rose-500/20 flex items-center justify-center shrink-0">
            <Bot className="w-5 h-5" />
          </div>
          <div className="min-w-0 space-y-1">
            <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Saran Asisten: Jam Ramai Upload & Caption Sosmed
            </p>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {assistantSummary.assistantGreeting}
            </p>
            <div className="flex flex-wrap gap-x-4 gap-y-1 pt-0.5 text-xs text-slate-700 dark:text-slate-300">
              {assistantSummary.platformSchedules.map((ps, idx) => {
                const iconColors = [
                  'text-pink-600 dark:text-pink-400',
                  'text-violet-600 dark:text-violet-400',
                  'text-amber-600 dark:text-amber-400',
                ];
                return (
                  <span key={ps.platform} className="inline-flex items-center gap-1">
                    <Clock className={`w-3.5 h-3.5 ${iconColors[idx % iconColors.length]}`} />
                    <strong className="text-slate-900 dark:text-slate-100">{ps.platform}:</strong>{' '}
                    {ps.bestTimes}
                  </span>
                );
              })}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setActiveModule('caption')}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full bg-gradient-to-r from-[#38BDF8] to-[#0284C7] hover:brightness-105 text-white text-xs font-semibold shadow-md shadow-sky-500/20 cursor-pointer whitespace-nowrap"
          >
            <MessageCircleHeart className="w-3.5 h-3.5" />
            <span>Buat Caption Sosmed</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveModule('planner')}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full bg-[#A78BFA] hover:bg-violet-500 text-white text-xs font-semibold shadow-md shadow-violet-500/20 cursor-pointer whitespace-nowrap"
          >
            <span>Buka Jadwal</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* 6 Main Colored Module Cards */}
      <div>
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">Semua Menu Studio</h3>
          <span className="text-xs text-slate-500 dark:text-slate-400">Pilih menu sesuai kebutuhan Anda</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {mainModuleCards.map((card) => (
            <button
              key={card.key}
              type="button"
              onClick={() => setActiveModule(card.key)}
              className={`group glass-card-sheen border border-white/50 dark:border-white/15 relative overflow-hidden rounded-[26px] p-6 text-left transition-transform duration-150 hover:-translate-y-0.5 cursor-pointer flex flex-col justify-between min-h-[200px] ${card.bgClass}`}
            >
              <div>
                <p className={`text-[11px] font-bold tracking-wider mb-2 ${card.subTextClass}`}>
                  {card.kicker}
                </p>
                <h4 className={`text-xl font-extrabold mb-1.5 ${card.textClass}`}>
                  {card.title}
                </h4>
                <p className={`text-sm leading-relaxed max-w-[235px] ${card.subTextClass}`}>
                  {card.desc}
                </p>
              </div>

              <div className="flex items-end justify-between mt-5">
                <span
                  className={`inline-flex items-center gap-1.5 text-xs font-semibold tabular-nums ${card.textClass}`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5 opacity-80" />
                  {card.metricText}
                </span>

                <div className="transition-transform duration-200 group-hover:scale-105">
                  {card.illustration}
                </div>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Recent Activities */}
      <div className="glass-panel rounded-3xl p-6">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">Aktivitas Terakhir</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Pekerjaan terakhir Anda akan muncul di sini
            </p>
          </div>
          <button
            type="button"
            onClick={() => setActiveModule('library')}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#E55B3C] dark:text-[#FF8A70] hover:underline cursor-pointer whitespace-nowrap"
          >
            <span>Lihat Semua Arsip</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {recentActivities.length === 0 ? (
          <div className="glass-amber py-9 px-4 text-center rounded-2xl">
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-1">
              Belum ada konten yang dibuat
            </p>
            <p className="text-xs text-slate-600 dark:text-slate-300 mb-4 max-w-md mx-auto">
              Mulai dari mencari tren topik yang sedang ramai atau langsung buat ide video pertama Anda.
            </p>
            <button
              type="button"
              onClick={() => setActiveModule('analisis')}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#FCD34D] hover:bg-amber-400 text-slate-900 text-xs font-semibold transition-colors cursor-pointer shadow-sm"
            >
              Mulai Langkah 1: Cari Tren Viral
            </button>
          </div>
        ) : (
          <div className="divide-y divide-white/60 dark:divide-white/10">
            {recentActivities.map((act, idx) => {
              const dotColors = [
                'bg-[#FCD34D]',
                'bg-[#F472B6]',
                'bg-[#A78BFA]',
                'bg-[#60A5FA]',
                'bg-[#8B5CF6]',
              ];
              return (
                <button
                  key={act.id}
                  type="button"
                  onClick={() => setActiveModule(act.targetModule)}
                  className="w-full py-3 flex items-center justify-between gap-4 hover:bg-white/60 dark:hover:bg-slate-800/60 px-3 rounded-xl transition-colors text-left cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`w-2.5 h-2.5 rounded-full shrink-0 ${dotColors[idx % dotColors.length]}`}
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {act.title}
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-400 truncate">
                        {act.subtitle}
                      </p>
                    </div>
                  </div>
                  <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
                    Buka →
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>
        </div>
      )}
    </div>
  );
}
