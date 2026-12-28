import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Bell,
  CalendarClock,
  CheckCheck,
  ChevronDown,
  Clock,
  LogOut,
  Menu,
  Moon,
  Search,
  Settings,
  Sun,
} from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import { formatPlannerDateLabel, isFixedScheduleDate } from '../lib/uploadAssistantHelpers';
import type { ModuleKey } from '../types';
import { BRAND_USER_NAME, BrandLogo, UserProfileAvatar } from './BrandLogo';
import { PWAInstallButton } from './PWAInstallButton';

const MODULE_TITLES: Record<ModuleKey, { title: string; group: string }> = {
  dashboard: { title: 'Laporan', group: 'Dashboard' },
  analisis: { title: 'Ide Konten', group: 'Produksi' },
  'bank-ide': { title: 'Ide Konten', group: 'Produksi' },
  naskah: { title: 'Naskah', group: 'Produksi' },
  voice: { title: 'Suara AI', group: 'Produksi' },
  caption: { title: 'Caption', group: 'Produksi' },
  publishing: { title: 'Jadwal & Upload', group: 'Performa' },
  planner: { title: 'Jadwal & Upload', group: 'Performa' },
  performa: { title: 'Analitik & Growth AI', group: 'Performa' },
  'growth-strategist': { title: 'Analitik & Growth AI', group: 'Performa' },
  library: { title: 'Arsip Konten', group: 'Dashboard' },
  pengaturan: { title: 'Pengaturan', group: 'Dashboard' },
};

interface WorkspaceNotification {
  id: string;
  title: string;
  detail: string;
  targetModule: ModuleKey;
  tone: 'info' | 'warning' | 'alert';
}

export function TopBar({ onOpenMobileMenu }: { onOpenMobileMenu: () => void }) {
  const {
    user,
    workspace,
    authError,
    plannerItems,
    recentActivities,
    activeModule,
    setActiveModule,
    globalSearchQuery,
    setGlobalSearchQuery,
    theme,
    toggleTheme,
    logout,
  } = useWorkspace();

  const [notifOpen, setNotifOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [readIds, setReadIds] = useState<string[]>([]);

  const notifRef = useRef<HTMLDivElement | null>(null);
  const accountRef = useRef<HTMLDivElement | null>(null);

  const storageKey = `educontent_notif_read_${user?.uid || 'default'}`;

  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          setReadIds(parsed.filter((item): item is string => typeof item === 'string'));
          return;
        }
      }
    } catch {
      // Ignore invalid localStorage payload
    }
    setReadIds([]);
  }, [storageKey]);

  const notifications = useMemo<WorkspaceNotification[]>(() => {
    const items: WorkspaceNotification[] = [];
    const todayStr = new Date().toISOString().slice(0, 10);

    if (authError) {
      items.push({
        id: `auth-${authError.slice(0, 24)}`,
        title: 'Koneksi ruang kerja perlu diperiksa',
        detail: authError,
        targetModule: 'dashboard',
        tone: 'alert',
      });
    }

    const activeSchedules = plannerItems
      .filter((p) => p.status !== 'Selesai Dipublikasikan' && isFixedScheduleDate(p.scheduledDate))
      .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate));

    const overdueCount = activeSchedules.filter((p) => p.scheduledDate < todayStr).length;
    if (overdueCount > 0) {
      items.push({
        id: `overdue-${todayStr}-${overdueCount}`,
        title: `${overdueCount} jadwal melewati tanggal tayang`,
        detail: 'Periksa daftar Jadwal & Upload untuk memperbarui tanggal atau status.',
        targetModule: 'planner',
        tone: 'warning',
      });
    }

    const dueToday = activeSchedules.find((p) => p.scheduledDate === todayStr);
    if (dueToday) {
      items.push({
        id: `today-${dueToday.id}-${dueToday.scheduledDate}`,
        title: `Jadwal tayang hari ini: ${dueToday.title}`,
        detail: `${dueToday.format} · ${dueToday.status}`,
        targetModule: 'planner',
        tone: 'warning',
      });
    } else {
      const nextUpcoming = activeSchedules.find((p) => p.scheduledDate > todayStr);
      if (nextUpcoming) {
        items.push({
          id: `upcoming-${nextUpcoming.id}-${nextUpcoming.scheduledDate}`,
          title: `Jadwal terdekat: ${nextUpcoming.title}`,
          detail: `${formatPlannerDateLabel(nextUpcoming.scheduledDate, 'Segera')} · ${nextUpcoming.format}`,
          targetModule: 'planner',
          tone: 'info',
        });
      }
    }

    for (const act of recentActivities.slice(0, 3)) {
      items.push({
        id: `act-${act.id}`,
        title: act.title,
        detail: act.subtitle,
        targetModule: act.targetModule,
        tone: 'info',
      });
    }

    return items;
  }, [authError, plannerItems, recentActivities]);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !readIds.includes(n.id)).length,
    [notifications, readIds],
  );

  const persistReadIds = (next: string[]) => {
    setReadIds(next);
    try {
      localStorage.setItem(storageKey, JSON.stringify(next.slice(-80)));
    } catch {
      // Ignore storage quota errors
    }
  };

  const markAllRead = () => {
    const merged = Array.from(new Set([...readIds, ...notifications.map((n) => n.id)]));
    persistReadIds(merged);
  };

  const handleOpenNotificationItem = (item: WorkspaceNotification) => {
    if (!readIds.includes(item.id)) {
      persistReadIds([...readIds, item.id]);
    }
    setNotifOpen(false);
    setActiveModule(item.targetModule);
  };

  useEffect(() => {
    if (!notifOpen && !accountOpen) return;

    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target;
      if (!(target instanceof Node)) return;
      if (notifOpen && !notifRef.current?.contains(target)) {
        setNotifOpen(false);
      }
      if (accountOpen && !accountRef.current?.contains(target)) {
        setAccountOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setNotifOpen(false);
        setAccountOpen(false);
      }
    };

    window.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [notifOpen, accountOpen]);

  const meta = MODULE_TITLES[activeModule];
  const accountLabel = workspace?.displayName?.trim() || BRAND_USER_NAME;

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && globalSearchQuery.trim().length > 0) {
      setActiveModule('library');
    }
  };

  return (
    <header className="shrink-0 sticky top-0 z-30 h-14 px-4 sm:px-6 lg:px-8 bg-white/45 dark:bg-[#152025]/65 backdrop-blur-lg border-b border-white/60 dark:border-white/10 flex items-center justify-between gap-4">
      <div className="flex items-center gap-2.5 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="lg:hidden p-2 -ml-2 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-[#45606A] dark:text-[#9FB4BC] hover:text-[#1B2B31] dark:hover:text-[#EAF2F4] hover:bg-white/60 dark:hover:bg-white/10 cursor-pointer shrink-0 transition-colors"
          aria-label="Buka menu navigasi"
        >
          <Menu className="w-4 h-4" />
        </button>

        <span className="hidden sm:block lg:hidden">
          <BrandLogo variant="compact" size="sm" />
        </span>

        <div className="flex items-center gap-2 min-w-0 text-sm">
          <span className="hidden sm:inline text-[#0F7682] dark:text-[#57C2CE] font-medium whitespace-nowrap shrink-0">
            {meta.group}
          </span>
          <span className="hidden sm:inline text-[#12424B]/25 dark:text-white/25 shrink-0" aria-hidden="true">
            /
          </span>
          <h1 className="text-[15px] sm:text-base font-bold text-[#1B2B31] dark:text-[#EAF2F4] truncate">
            {meta.title}
          </h1>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <div className="relative hidden md:block md:w-48 lg:w-56">
          <Search className="w-3.5 h-3.5 text-[#0F7682] dark:text-[#57C2CE] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={globalSearchQuery}
            onChange={(e) => setGlobalSearchQuery(e.target.value)}
            onKeyDown={handleSearchKeyDown}
            placeholder="Cari arsip..."
            aria-label="Cari arsip"
            className="w-full h-9 pl-8.5 pr-3 text-xs glass-input rounded-xl text-[#1B2B31] dark:text-[#EAF2F4] placeholder:text-[#45606A] dark:placeholder:text-[#9FB4BC] focus:border-[#0F7682] dark:focus:border-[#25A4B2] focus:bg-white/95 dark:focus:bg-[#19262C] focus:outline-none transition-colors duration-150"
          />
        </div>

        <button
          type="button"
          onClick={() => setMobileSearchOpen((prev) => !prev)}
          aria-label={mobileSearchOpen ? 'Tutup pencarian' : 'Cari arsip'}
          aria-expanded={mobileSearchOpen}
          className="md:hidden h-11 w-11 flex items-center justify-center rounded-xl glass-input text-[#425A63] dark:text-[#9FB4BC] cursor-pointer shrink-0"
        >
          <Search className="w-4 h-4" />
        </button>

        <PWAInstallButton variant="compact" />

        <button
          type="button"
          onClick={toggleTheme}
          title={theme === 'dark' ? 'Beralih ke Mode Terang' : 'Beralih ke Mode Gelap'}
          aria-label={theme === 'dark' ? 'Beralih ke Mode Terang' : 'Beralih ke Mode Gelap'}
          className="h-11 w-11 lg:h-9 lg:w-9 flex items-center justify-center rounded-xl glass-input text-[#425A63] dark:text-[#9FB4BC] hover:text-[#0F7682] dark:hover:text-[#57C2CE] hover:bg-white/90 dark:hover:bg-[#1E2D33] transition-colors duration-150 cursor-pointer shrink-0"
        >
          {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>

        {/* Notification Bell */}
        <div ref={notifRef} className="relative">
          <button
            type="button"
            onClick={() => {
              setAccountOpen(false);
              setNotifOpen((prev) => !prev);
            }}
            aria-label="Notifikasi"
            aria-expanded={notifOpen}
            title="Notifikasi"
            className={`relative h-11 w-11 lg:h-9 lg:w-9 flex items-center justify-center rounded-xl glass-input transition-colors duration-150 cursor-pointer shrink-0 ${
              notifOpen
                ? 'text-[#0F7682] dark:text-[#57C2CE] border-[#0F7682]/40 dark:border-[#25A4B2]/50 bg-white/95 dark:bg-[#1E2D33]'
                : 'text-[#425A63] dark:text-[#9FB4BC] hover:text-[#0F7682] dark:hover:text-[#57C2CE] hover:bg-white/90 dark:hover:bg-[#1E2D33]'
            }`}
          >
            <Bell className="w-4 h-4" />
            {unreadCount > 0 && (
              <span
                aria-label={`${unreadCount} notifikasi belum dibaca`}
                className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#0F7682] dark:bg-[#25A4B2] text-white dark:text-[#0E1619] text-xs font-bold leading-4 text-center tabular-nums shadow-xs"
              >
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </button>

          {notifOpen && (
            <div
              role="dialog"
              aria-label="Daftar notifikasi"
              className="absolute right-0 mt-2 w-[310px] sm:w-[340px] max-w-[calc(100vw-1.5rem)] rounded-2xl glass-menu overflow-hidden z-50"
            >
              <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-[#12424B]/[0.08] dark:border-white/10">
                <div>
                  <p className="text-xs font-bold text-[#1B2B31] dark:text-[#EAF2F4]">Notifikasi</p>
                  <p className="text-xs text-[#45606A] dark:text-[#9FB4BC]">
                    {unreadCount > 0 ? `${unreadCount} pembaruan terbaru` : 'Semua sudah dibaca'}
                  </p>
                </div>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={markAllRead}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F7682] dark:text-[#57C2CE] hover:underline cursor-pointer"
                  >
                    <CheckCheck className="w-3.5 h-3.5" />
                    <span>Tandai dibaca</span>
                  </button>
                )}
              </div>

              {notifications.length === 0 ? (
                <div className="px-4 py-7 text-center text-xs text-[#45606A] dark:text-[#9FB4BC]">
                  Belum ada pengingat jadwal atau aktivitas terbaru.
                </div>
              ) : (
                <div className="max-h-80 overflow-y-auto divide-y divide-[#12424B]/[0.07] dark:divide-white/10">
                  {notifications.map((item) => {
                    const isRead = readIds.includes(item.id);
                    const Icon =
                      item.tone === 'alert'
                        ? AlertCircle
                        : item.tone === 'warning'
                        ? CalendarClock
                        : Clock;
                    const iconStyle =
                      item.tone === 'alert'
                        ? 'bg-rose-500/12 text-rose-600 dark:text-rose-300'
                        : item.tone === 'warning'
                        ? 'bg-indigo-500/12 text-indigo-600 dark:text-indigo-300'
                        : 'bg-[#0F7682]/12 text-[#0F7682] dark:text-[#57C2CE]';
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleOpenNotificationItem(item)}
                        className={`w-full px-4 py-3 flex items-start gap-3 text-left transition-colors cursor-pointer hover:bg-[#0F7682]/[0.06] dark:hover:bg-white/[0.05] ${
                          isRead ? 'opacity-75' : ''
                        }`}
                      >
                        <span className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 mt-0.5 ${iconStyle}`}>
                          <Icon className="w-3.5 h-3.5" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-semibold text-[#1B2B31] dark:text-[#EAF2F4] line-clamp-1">
                            {item.title}
                          </p>
                          <p className="text-xs text-[#45606A] dark:text-[#9FB4BC] mt-0.5 line-clamp-2">
                            {item.detail}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Account Menu + Logout */}
        <div ref={accountRef} className="relative">
          <button
            type="button"
            onClick={() => {
              setNotifOpen(false);
              setAccountOpen((prev) => !prev);
            }}
            aria-label="Menu akun"
            aria-expanded={accountOpen}
            className="inline-flex items-center gap-2 pl-1 pr-2 sm:pr-2.5 h-11 lg:h-9 rounded-full glass-input hover:bg-white/95 dark:hover:bg-[#1E2D33] transition-colors duration-150 cursor-pointer shrink-0"
          >
            <UserProfileAvatar photoURL={user?.photoURL} alt={accountLabel} size="sm" />
            <span className="hidden sm:inline text-xs font-semibold text-[#1B2B31] dark:text-[#EAF2F4] max-w-[120px] truncate">
              {accountLabel}
            </span>
            <ChevronDown
              className={`w-3.5 h-3.5 text-[#45606A] dark:text-[#9FB4BC] transition-transform duration-150 ${
                accountOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          {accountOpen && (
            <div
              role="menu"
              aria-label="Menu akun dan keluar"
              className="absolute right-0 mt-2 w-60 rounded-2xl glass-menu overflow-hidden z-50"
            >
              <div className="px-4 py-3 border-b border-[#12424B]/[0.08] dark:border-white/10 flex items-center gap-2.5">
                <UserProfileAvatar photoURL={user?.photoURL} alt={accountLabel} size="sm" />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-[#1B2B31] dark:text-[#EAF2F4] truncate">
                    {accountLabel}
                  </p>
                  <p className="text-xs text-[#45606A] dark:text-[#9FB4BC] truncate">
                    {user?.email || 'Ruang Kerja Kreator'}
                  </p>
                </div>
              </div>

              <div className="p-1.5 space-y-0.5">
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setAccountOpen(false);
                    setActiveModule('pengaturan');
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-[#1B2B31] dark:text-[#EAF2F4] hover:bg-[#0F7682]/[0.08] dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
                >
                  <Settings className="w-3.5 h-3.5 text-[#0F7682] dark:text-[#57C2CE]" />
                  <span>Pengaturan Akun</span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setAccountOpen(false);
                    void logout();
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Keluar Akun</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {mobileSearchOpen && (
        <div className="md:hidden absolute top-full inset-x-0 p-3 bg-white dark:bg-[#162126] border-b border-[#D5E5E6] dark:border-[#2A3C43]">
          <input
            type="search"
            autoFocus
            value={globalSearchQuery}
            onChange={(e) => setGlobalSearchQuery(e.target.value)}
            onKeyDown={(e) => {
              handleSearchKeyDown(e);
              if (e.key === 'Enter' || e.key === 'Escape') setMobileSearchOpen(false);
            }}
            placeholder="Cari arsip, lalu tekan Enter"
            aria-label="Cari arsip"
            className="w-full h-11 px-3 text-base glass-input rounded-xl text-[#1B2B31] dark:text-[#EAF2F4]"
          />
        </div>
      )}
    </header>
  );
}
