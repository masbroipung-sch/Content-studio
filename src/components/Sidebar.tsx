import React from 'react';
import {
  Archive,
  AudioLines,
  BarChart3,
  CalendarHeart,
  FileBarChart2,
  Lightbulb,
  Menu,
  MessageCircleHeart,
  NotebookPen,
  Plus,
  Settings,
  X,
} from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import type { ModuleKey } from '../types';
import { BRAND_NAME, BrandLogo } from './BrandLogo';

type NavItem = {
  key: ModuleKey;
  matchKeys: ModuleKey[];
  label: string;
  icon: React.ComponentType<{ className?: string }>;
};

const NAV_GROUPS: {
  id: string;
  heading: string;
  items: NavItem[];
}[] = [
  {
    id: 'performa',
    heading: 'Performa',
    items: [
      { key: 'performa', matchKeys: ['performa', 'growth-strategist'], label: 'Analitik & Growth AI', icon: BarChart3 },
      { key: 'planner', matchKeys: ['planner', 'publishing'], label: 'Jadwal & Upload', icon: CalendarHeart },
    ],
  },
  {
    id: 'produksi',
    heading: 'Produksi',
    items: [
      { key: 'analisis', matchKeys: ['analisis', 'bank-ide'], label: 'Ide Konten', icon: Lightbulb },
      { key: 'naskah', matchKeys: ['naskah'], label: 'Naskah', icon: NotebookPen },
      { key: 'voice', matchKeys: ['voice'], label: 'Suara AI', icon: AudioLines },
      { key: 'caption', matchKeys: ['caption'], label: 'Caption', icon: MessageCircleHeart },
    ],
  },
  {
    id: 'lainnya',
    heading: 'Dashboard',
    items: [
      { key: 'dashboard', matchKeys: ['dashboard'], label: 'Laporan', icon: FileBarChart2 },
      { key: 'library', matchKeys: ['library'], label: 'Arsip Konten', icon: Archive },
      { key: 'pengaturan', matchKeys: ['pengaturan'], label: 'Pengaturan', icon: Settings },
    ],
  },
];

const MOBILE_DOCK_ITEMS: {
  key: ModuleKey;
  matchKeys: ModuleKey[];
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { key: 'performa', matchKeys: ['performa', 'planner', 'growth-strategist'], label: 'Performa', icon: BarChart3 },
  { key: 'bank-ide', matchKeys: ['analisis', 'bank-ide'], label: 'Ide', icon: Lightbulb },
  { key: 'naskah', matchKeys: ['naskah'], label: 'Naskah', icon: NotebookPen },
  { key: 'dashboard', matchKeys: ['dashboard', 'library'], label: 'Laporan', icon: FileBarChart2 },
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
    workspace,
    activeModule,
    setActiveModule,
    plannerItems,
    setQuickCreateModalOpen,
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
    <aside className="w-[258px] h-full glass-nav border-r border-white/65 dark:border-white/10 flex flex-col py-3.5 px-3 select-none overflow-hidden">
      {/* Brand Header (Desktop Sidebar & Mobile Drawer) */}
      <div className="shrink-0 flex items-center justify-between gap-2 px-2 pb-3 mb-2.5 border-b border-[#12424B]/[0.07] dark:border-white/10">
        <button
          type="button"
          onClick={() => handleSelect('dashboard')}
          className="min-w-0 text-left cursor-pointer rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F7682]"
          aria-label={`Beranda ${BRAND_NAME}`}
        >
          <BrandLogo variant="horizontal" size="md" />
        </button>

        <button
          type="button"
          onClick={onCloseMobile}
          className="lg:hidden p-2 rounded-lg text-[#587078] dark:text-[#98AEB6] hover:text-[#1B2B31] dark:hover:text-[#EAF2F4] hover:bg-white/60 dark:hover:bg-white/10 cursor-pointer shrink-0"
          aria-label="Tutup menu"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Navigation Groups */}
      <div className="flex-1 min-h-0 overflow-y-auto pr-0.5 pb-2.5">
        <nav aria-label="Navigasi utama" className="space-y-3.5">
          {NAV_GROUPS.map((group) => (
            <div key={group.id}>
              <p className="px-3 mb-1.5 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[#587078] dark:text-[#86A0A8]">
                {group.heading}
              </p>
              <div className="space-y-1">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const isActive = item.matchKeys.includes(activeModule);
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => handleSelect(item.key)}
                      aria-current={isActive ? 'page' : undefined}
                      className={`group w-full flex items-center gap-3 px-3 py-2 min-h-[38px] lg:min-h-[36px] rounded-xl text-[13px] transition-all duration-150 cursor-pointer whitespace-nowrap ${
                        isActive
                          ? 'teal-pill-active text-white font-semibold'
                          : 'text-[#425A63] dark:text-[#9BB1B9] hover:text-[#1B2B31] dark:hover:text-[#EAF2F4] hover:bg-white/60 dark:hover:bg-white/[0.06] font-medium'
                      }`}
                    >
                      <Icon
                        className={`w-[16px] h-[16px] shrink-0 transition-colors duration-150 ${
                          isActive
                            ? 'text-white'
                            : 'text-[#15818E] dark:text-[#57C2CE] group-hover:text-[#0F7682] dark:group-hover:text-[#7CD8E1]'
                        }`}
                      />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>
      </div>

      {/* Bottom Target & Quick Create Action */}
      <div className="shrink-0 space-y-2.5 pt-3 mt-1 border-t border-[#12424B]/[0.07] dark:border-white/10">
        <div className="rounded-xl bg-white/55 dark:bg-[#1B282E]/75 border border-white/75 dark:border-white/10 px-2.5 py-2 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-medium text-[#587078] dark:text-[#98AEB6]">Target Bulan Ini</p>
            <span className="text-[11px] font-semibold text-[#1B2B31] dark:text-[#EAF2F4] tabular-nums">
              {completedThisMonth}/{monthlyTarget}
            </span>
          </div>
          <div className="w-full h-1.5 rounded-full bg-[#12424B]/10 dark:bg-white/10 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#0F7682] to-[#23A3B0] dark:from-[#25A4B2] dark:to-[#5ED2DD] transition-[width] duration-300 ease-out"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setQuickCreateModalOpen(true);
            onCloseMobile();
          }}
          className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 min-h-[38px] rounded-xl qp-btn-primary text-xs font-semibold cursor-pointer whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Proyek Baru</span>
        </button>
      </div>
    </aside>
  );

  return (
    <>
      {/* Desktop Permanent Sidebar */}
      <div className="hidden lg:flex lg:flex-col shrink-0 lg:h-full">
        {sidebarContent}
      </div>

      {/* Mobile Full Navigation Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#0D1E22]/40 backdrop-blur-[2px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full shadow-xl">{sidebarContent}</div>
        </div>
      )}

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Navigasi utama mobile"
        className="fixed bottom-0 inset-x-0 z-40 lg:hidden glass-dock border-x-0 border-b-0 px-1 pt-1 pb-[max(0.25rem,env(safe-area-inset-bottom))]"
      >
        <div className="grid grid-cols-5 items-center max-w-md mx-auto">
          {MOBILE_DOCK_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = item.matchKeys.includes(activeModule);
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => handleSelect(item.key)}
                aria-current={isActive ? 'page' : undefined}
                className={`flex flex-col items-center justify-center py-1.5 min-h-[48px] rounded-lg transition-colors duration-150 cursor-pointer ${
                  isActive
                    ? 'text-[#0F7682] dark:text-[#3CC0CE]'
                    : 'text-[#587078] dark:text-[#98AEB6]'
                }`}
              >
                <Icon className="w-[18px] h-[18px]" />
                <span className={`text-[10px] leading-tight mt-1 whitespace-nowrap ${isActive ? 'font-semibold' : 'font-medium'}`}>
                  {item.label}
                </span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={onOpenMobile}
            className="flex flex-col items-center justify-center py-1.5 min-h-[48px] rounded-lg text-[#587078] dark:text-[#98AEB6] cursor-pointer transition-colors duration-150"
          >
            <Menu className="w-[18px] h-[18px]" />
            <span className="text-[10px] font-medium leading-tight mt-1 whitespace-nowrap">
              Menu
            </span>
          </button>
        </div>
      </nav>
    </>
  );
}
