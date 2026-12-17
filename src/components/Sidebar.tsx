import React from 'react';
import {
  AudioLines,
  CalendarHeart,
  Home,
  Lightbulb,
  LogOut,
  Menu,
  MessageCircleHeart,
  NotebookPen,
  Plus,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import type { ModuleKey } from '../types';

const NAV_ITEMS: {
  key: ModuleKey;
  matchKeys: ModuleKey[];
  label: string;
  activeBadge: string;
  idleBadge: string;
  activeRow: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    key: 'dashboard',
    matchKeys: ['dashboard', 'library'],
    label: 'Beranda & Arsip',
    activeBadge: 'bg-gradient-to-br from-[#FF7E5F] to-[#F47458] text-white shadow-md shadow-rose-500/25',
    idleBadge: 'bg-rose-100/85 dark:bg-rose-500/18 text-[#E55B3C] dark:text-rose-300',
    activeRow:
      'bg-white/90 dark:bg-slate-800/85 text-slate-900 dark:text-slate-100 border-white dark:border-white/15 shadow-sm font-bold',
    icon: Home,
  },
  {
    key: 'analisis',
    matchKeys: ['analisis', 'bank-ide'],
    label: 'Riset & Bank Ide',
    activeBadge: 'bg-gradient-to-br from-[#F472B6] to-[#EC4899] text-white shadow-md shadow-pink-500/25',
    idleBadge: 'bg-pink-100/85 dark:bg-pink-500/18 text-pink-600 dark:text-pink-300',
    activeRow:
      'bg-pink-50/90 dark:bg-pink-500/18 text-pink-950 dark:text-pink-200 border-pink-200/80 dark:border-pink-400/25 shadow-sm font-bold',
    icon: Lightbulb,
  },
  {
    key: 'naskah',
    matchKeys: ['naskah'],
    label: 'Studio Naskah',
    activeBadge: 'bg-gradient-to-br from-[#60A5FA] to-[#2563EB] text-white shadow-md shadow-blue-500/25',
    idleBadge: 'bg-blue-100/85 dark:bg-sky-500/18 text-blue-600 dark:text-sky-300',
    activeRow:
      'bg-blue-50/90 dark:bg-sky-500/18 text-blue-950 dark:text-sky-200 border-blue-200/80 dark:border-sky-400/25 shadow-sm font-bold',
    icon: NotebookPen,
  },
  {
    key: 'voice',
    matchKeys: ['voice'],
    label: 'Buat Suara AI',
    activeBadge: 'bg-gradient-to-br from-[#8B5CF6] to-[#4F46E5] text-white shadow-md shadow-indigo-500/25',
    idleBadge: 'bg-indigo-100/85 dark:bg-indigo-500/18 text-indigo-600 dark:text-indigo-300',
    activeRow:
      'bg-indigo-50/90 dark:bg-indigo-500/18 text-indigo-950 dark:text-indigo-200 border-indigo-200/80 dark:border-indigo-400/25 shadow-sm font-bold',
    icon: AudioLines,
  },
  {
    key: 'caption',
    matchKeys: ['caption'],
    label: 'Caption Sosmed',
    activeBadge: 'bg-gradient-to-br from-[#38BDF8] to-[#0284C7] text-white shadow-md shadow-sky-500/25',
    idleBadge: 'bg-sky-100/85 dark:bg-cyan-500/18 text-sky-600 dark:text-cyan-300',
    activeRow:
      'bg-sky-50/90 dark:bg-cyan-500/18 text-sky-950 dark:text-cyan-200 border-sky-200/80 dark:border-cyan-400/25 shadow-sm font-bold',
    icon: MessageCircleHeart,
  },
  {
    key: 'planner',
    matchKeys: ['planner'],
    label: 'Jadwal Upload',
    activeBadge: 'bg-gradient-to-br from-[#A78BFA] to-[#7C3AED] text-white shadow-md shadow-violet-500/25',
    idleBadge: 'bg-violet-100/85 dark:bg-violet-500/18 text-violet-600 dark:text-violet-300',
    activeRow:
      'bg-violet-50/90 dark:bg-violet-500/18 text-violet-950 dark:text-violet-200 border-violet-200/80 dark:border-violet-400/25 shadow-sm font-bold',
    icon: CalendarHeart,
  },
];

const MOBILE_DOCK_ITEMS: {
  key: ModuleKey;
  matchKeys: ModuleKey[];
  label: string;
  activeColor: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    key: 'dashboard',
    matchKeys: ['dashboard', 'library'],
    label: 'Beranda',
    activeColor: 'bg-[#3390EC] text-white',
    icon: Home,
  },
  {
    key: 'bank-ide',
    matchKeys: ['analisis', 'bank-ide'],
    label: 'Riset & Ide',
    activeColor: 'bg-[#F472B6] text-white',
    icon: Lightbulb,
  },
  {
    key: 'naskah',
    matchKeys: ['naskah'],
    label: 'Naskah',
    activeColor: 'bg-[#3B82F6] text-white',
    icon: NotebookPen,
  },
  {
    key: 'planner',
    matchKeys: ['planner'],
    label: 'Jadwal',
    activeColor: 'bg-[#8B5CF6] text-white',
    icon: CalendarHeart,
  },
];

export function Sidebar({
  mobileOpen,
  onOpenMobile,
  onCloseMobile,
}: {
  mobileOpen: boolean;
  onOpenMobile: () => void;
  onCloseMobile: () => void;
}) {
  const {
    user,
    workspace,
    activeModule,
    setActiveModule,
    plannerItems,
    setQuickCreateModalOpen,
    logout,
  } = useWorkspace();

  const currentMonth = new Date().toISOString().slice(0, 7);
  const completedThisMonth = plannerItems.filter(
    (p) => p.monthKey === currentMonth && p.status === 'Selesai Dipublikasikan',
  ).length;
  const monthlyTarget = workspace?.monthlyTarget || 12;
  const progressPct = Math.min(100, Math.round((completedThisMonth / monthlyTarget) * 100));

  const handleSelect = (key: ModuleKey) => {
    setActiveModule(key);
    document.getElementById('workspace-main')?.scrollTo({ top: 0, behavior: 'auto' });
    window.scrollTo({ top: 0, behavior: 'auto' });
    onCloseMobile();
  };

  const sidebarContent = (
    <aside className="w-[264px] h-full glass-panel lg:rounded-[26px] flex flex-col py-4 px-3.5 select-none overflow-hidden">
      {/* Pinned Top: Brand, User Lockup & Compact Settings */}
      <div className="shrink-0 flex items-center justify-between gap-2 px-1.5 mb-4">
        <div className="flex items-center gap-2.5 min-w-0">
          {user?.photoURL ? (
            <img
              src={user.photoURL}
              alt={workspace?.displayName || 'Profil Pendidik'}
              referrerPolicy="no-referrer"
              className="w-10 h-10 rounded-full object-cover ring-2 ring-white dark:ring-white/20 shadow-sm shrink-0"
            />
          ) : (
            <div className="w-10 h-10 rounded-full bg-gradient-to-br from-[#38BDF8] to-[#3390EC] text-white font-bold text-sm flex items-center justify-center shrink-0 shadow-sm">
              {(workspace?.displayName || 'E').charAt(0).toUpperCase()}
            </div>
          )}
          <div className="min-w-0">
            <p className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
              {workspace?.displayName || user?.displayName || 'Pendidik'}
            </p>
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
              {workspace?.appName || 'EDUCONTENT STUDIO'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => handleSelect('pengaturan')}
            title="Pengaturan Akun & Target"
            aria-label="Pengaturan Akun & Target"
            className={`p-2 rounded-xl transition-colors duration-150 cursor-pointer ${
              activeModule === 'pengaturan'
                ? 'bg-slate-900 dark:bg-sky-500 text-white shadow-sm'
                : 'glass-input text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-white dark:hover:bg-slate-800'
            }`}
          >
            <SlidersHorizontal className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onCloseMobile}
            className="lg:hidden p-2 rounded-full bg-white/70 dark:bg-slate-800/80 text-slate-500 dark:text-slate-300 hover:text-slate-800 dark:hover:text-white cursor-pointer"
            aria-label="Tutup menu"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Scrollable Middle Navigation (never pushes footer off-screen) */}
      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain pr-0.5">
        <p className="px-2.5 mb-2 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
          Alur Kerja Konten
        </p>
        <nav className="space-y-1" aria-label="Navigasi utama">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = item.matchKeys.includes(activeModule);
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => handleSelect(item.key)}
                className={`group w-full flex items-center gap-3 px-2.5 py-2 rounded-2xl text-[13px] border transition-colors duration-150 cursor-pointer whitespace-nowrap ${
                  isActive
                    ? item.activeRow
                    : 'border-transparent text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-white/70 dark:hover:bg-slate-800/60 font-medium'
                }`}
              >
                <span
                  className={`w-8 h-8 rounded-[11px] flex items-center justify-center shrink-0 transition-transform duration-150 group-hover:scale-105 ${
                    isActive ? item.activeBadge : item.idleBadge
                  }`}
                >
                  <Icon className="w-4 h-4" />
                </span>
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Pinned Bottom Target Card & Visible Sign Out */}
      <div className="shrink-0 space-y-2.5 pt-3 mt-2 border-t border-slate-200/60 dark:border-white/10">
        <div className="rounded-[20px] glass-sky p-3">
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <p className="text-xs font-bold text-slate-800 dark:text-slate-100">Target Bulan Ini</p>
            <span className="text-[11px] font-bold text-sky-700 dark:text-sky-300 font-mono-num">
              {completedThisMonth}/{monthlyTarget}
            </span>
          </div>
          <div className="w-full h-2 rounded-full bg-white/85 dark:bg-slate-900/60 overflow-hidden mb-2.5">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#38BDF8] to-[#6366F1] transition-[width] duration-300 ease-out"
              style={{ width: `${progressPct}%` }}
            />
          </div>
          <button
            type="button"
            onClick={() => {
              setQuickCreateModalOpen(true);
              onCloseMobile();
            }}
            className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-full glass-input text-slate-800 dark:text-slate-100 text-xs font-semibold hover:bg-white dark:hover:bg-slate-800 transition-colors duration-150 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5 text-[#0284C7] dark:text-sky-400" />
            <span>Proyek Baru</span>
          </button>
        </div>

        <button
          type="button"
          onClick={logout}
          className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white/75 dark:bg-slate-800/75 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:text-rose-700 dark:hover:text-rose-300 hover:bg-rose-50/90 dark:hover:bg-rose-500/15 hover:border-rose-200/90 dark:hover:border-rose-400/30 transition-colors duration-150 cursor-pointer whitespace-nowrap"
        >
          <LogOut className="w-4 h-4 shrink-0" />
          <span>Keluar Akun</span>
        </button>
      </div>
    </aside>
  );

  return (
    <>
      {/* Desktop frozen rounded sidebar */}
      <div className="hidden lg:flex lg:flex-col shrink-0 lg:h-full lg:p-3 lg:pr-0">
        {sidebarContent}
      </div>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/25 backdrop-blur-xs"
            onClick={onCloseMobile}
          />
          <div className="relative z-10 h-full p-2.5">{sidebarContent}</div>
        </div>
      )}

      {/* Telegram-inspired Floating Mobile Glass Pill Dock */}
      <div className="fixed bottom-3 inset-x-3 z-40 lg:hidden flex justify-center pointer-events-none">
        <nav
          aria-label="Navigasi cepat"
          className="glass-dock rounded-full px-2 py-1.5 flex items-center justify-between gap-1 max-w-md w-full pointer-events-auto"
        >
          {MOBILE_DOCK_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = item.matchKeys.includes(activeModule);
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => handleSelect(item.key)}
                  className={`flex-1 flex flex-col items-center justify-center py-1.5 px-2 rounded-full transition-colors duration-150 cursor-pointer min-h-[44px] ${
                  isActive
                    ? `${item.activeColor} shadow-sm`
                    : 'text-slate-600 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-slate-800/70'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span className="text-[10px] font-semibold leading-tight mt-0.5 whitespace-nowrap">
                  {item.label}
                </span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={onOpenMobile}
            className="flex-1 flex flex-col items-center justify-center py-1.5 px-2 rounded-full text-slate-600 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-slate-800/70 transition-colors duration-150 cursor-pointer min-h-[44px]"
          >
            <Menu className="w-4 h-4" />
            <span className="text-[10px] font-semibold leading-tight mt-0.5 whitespace-nowrap">
              Lainnya
            </span>
          </button>
        </nav>
      </div>
    </>
  );
}
