import React from 'react';
import { Menu, Moon, Plus, Search, Sun } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import type { ModuleKey } from '../types';
import { PWAInstallButton } from './PWAInstallButton';

const MODULE_TITLES: Record<
  ModuleKey,
  { title: string; subtitle: string; barAccent: string; ctaClass: string }
> = {
  dashboard: {
    title: 'Beranda & Arsip',
    subtitle: 'Panduan langkah demi langkah membuat konten dari awal hingga siap upload',
    barAccent: 'bg-[#F47458]',
    ctaClass: 'bg-[#3390EC] hover:bg-sky-600 text-white shadow-sky-200/70 dark:shadow-none',
  },
  analisis: {
    title: 'Riset & Bank Ide',
    subtitle: 'Cari topik tren viral lalu ubah langsung menjadi ide konten & judul menarik',
    barAccent: 'bg-[#FCD34D]',
    ctaClass: 'bg-[#FCD34D] hover:bg-amber-400 text-slate-900 shadow-amber-200/70 dark:shadow-none',
  },
  'bank-ide': {
    title: 'Riset & Bank Ide',
    subtitle: 'Susun ide video, hook pembuka, dan judul singkat lalu lanjut ke Studio Naskah',
    barAccent: 'bg-[#F472B6]',
    ctaClass: 'bg-[#F472B6] hover:bg-pink-500 text-white shadow-pink-200/70 dark:shadow-none',
  },
  naskah: {
    title: 'Studio Naskah',
    subtitle: 'Tulis naskah siap baca yang setia mengikuti ide dari Bank Ide',
    barAccent: 'bg-[#60A5FA]',
    ctaClass: 'bg-[#60A5FA] hover:bg-blue-500 text-white shadow-sky-200/70 dark:shadow-none',
  },
  voice: {
    title: 'Buat Suara AI',
    subtitle: 'Ubah naskah menjadi rekaman suara jernih yang siap diunduh',
    barAccent: 'bg-[#8B5CF6]',
    ctaClass: 'bg-[#8B5CF6] hover:bg-violet-600 text-white shadow-violet-200/70 dark:shadow-none',
  },
  caption: {
    title: 'Caption Sosmed',
    subtitle: 'Buat caption singkat ber-hook untuk TikTok, IG, dan Shorts beserta jam upload ramai',
    barAccent: 'bg-[#38BDF8]',
    ctaClass: 'bg-[#0EA5E9] hover:bg-sky-600 text-white shadow-sky-200/70 dark:shadow-none',
  },
  planner: {
    title: 'Jadwal Upload',
    subtitle: 'Jadwalkan ide tersimpan otomatis, pantau progres produksi, dan cek jam ramai',
    barAccent: 'bg-[#A78BFA]',
    ctaClass: 'bg-[#A78BFA] hover:bg-violet-500 text-white shadow-violet-200/70 dark:shadow-none',
  },
  library: {
    title: 'Beranda & Arsip Proyek',
    subtitle: 'Temukan semua hasil riset, ide, jadwal, naskah, dan rekaman suara Anda',
    barAccent: 'bg-[#FBBF24]',
    ctaClass: 'bg-[#FBBF24] hover:bg-amber-400 text-slate-900 shadow-amber-200/70 dark:shadow-none',
  },
  pengaturan: {
    title: 'Pengaturan',
    subtitle: 'Atur profil Anda, tampilan tema, target upload, dan preferensi utama',
    barAccent: 'bg-slate-700 dark:bg-slate-400',
    ctaClass: 'bg-[#3390EC] hover:bg-sky-600 text-white shadow-sky-200/70 dark:shadow-none',
  },
};

export function TopBar({ onOpenMobileMenu }: { onOpenMobileMenu: () => void }) {
  const {
    activeModule,
    setActiveModule,
    globalSearchQuery,
    setGlobalSearchQuery,
    setQuickCreateModalOpen,
    theme,
    toggleTheme,
  } = useWorkspace();

  const meta = MODULE_TITLES[activeModule];

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && globalSearchQuery.trim().length > 0) {
      setActiveModule('library');
    }
  };

  return (
    <header className="shrink-0 mx-3 mt-3 sm:mx-5 sm:mt-3 lg:mx-5 lg:mt-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 px-4 sm:px-6 py-3.5 rounded-[22px] lg:rounded-[26px] glass-panel">
      {/* Zone 1: Menu toggle & Title */}
      <div className="flex items-center gap-3.5 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="lg:hidden p-2.5 rounded-full glass-input text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 cursor-pointer shrink-0"
          aria-label="Buka menu navigasi"
        >
          <Menu className="w-4 h-4" />
        </button>
        <div
          className={`hidden sm:block w-2 h-8 rounded-full shrink-0 ${meta.barAccent}`}
          aria-hidden="true"
        />
        <div className="min-w-0">
          <h1 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100 tracking-tight truncate">
            {meta.title}
          </h1>
          <p className="text-xs text-slate-600 dark:text-slate-400 truncate">{meta.subtitle}</p>
        </div>
      </div>

      {/* Zone 2 & 3: Pill Search + Soft Dark Toggle + Primary CTA */}
      <div className="flex items-center gap-2 shrink-0">
        <div className="relative flex-1 sm:w-52">
          <Search className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={globalSearchQuery}
            onChange={(e) => setGlobalSearchQuery(e.target.value)}
            onKeyDown={handleSearchKeyDown}
            placeholder="Cari proyek..."
            className="w-full pl-9 pr-3.5 py-2 text-xs sm:text-sm glass-input rounded-full text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:bg-white/85 dark:focus:bg-slate-800 focus:ring-2 focus:ring-sky-300/60 transition-colors duration-150"
          />
        </div>

        <PWAInstallButton variant="compact" />

        <button
          type="button"
          onClick={toggleTheme}
          title={theme === 'dark' ? 'Beralih ke Mode Terang' : 'Beralih ke Soft Dark Theme'}
          aria-label={theme === 'dark' ? 'Beralih ke Mode Terang' : 'Beralih ke Soft Dark Theme'}
          className="p-2.5 rounded-full glass-input text-slate-700 dark:text-amber-300 hover:bg-white dark:hover:bg-slate-800 transition-colors duration-150 cursor-pointer shrink-0"
        >
          {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>

        <button
          type="button"
          onClick={() => setQuickCreateModalOpen(true)}
          className={`inline-flex items-center gap-1.5 px-4 sm:px-5 py-2 rounded-full text-xs sm:text-sm font-semibold shadow-sm transition-colors cursor-pointer whitespace-nowrap shrink-0 ${meta.ctaClass}`}
        >
          <Plus className="w-4 h-4" />
          <span>Proyek Baru</span>
        </button>
      </div>
    </header>
  );
}
