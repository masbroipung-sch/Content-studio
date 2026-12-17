import React from 'react';
import {
  AudioLines,
  CalendarHeart,
  Flame,
  Lightbulb,
  MessageCircleHeart,
  NotebookPen,
  X,
} from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import type { ModuleKey } from '../types';

const QUICK_ACTIONS: {
  step: string;
  module: ModuleKey;
  title: string;
  desc: string;
  rowGlass: string;
  iconBg: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    step: 'Langkah 1',
    module: 'analisis',
    title: 'Cari Tren Viral',
    desc: 'Mulai dari sini untuk mengetahui topik yang sedang ramai diminati audiens.',
    rowGlass: 'glass-amber hover:brightness-98',
    iconBg: 'bg-gradient-to-br from-[#FCD34D] to-[#F59E0B] text-slate-900',
    icon: Flame,
  },
  {
    step: 'Langkah 2',
    module: 'bank-ide',
    title: 'Buat Ide & Judul Menarik',
    desc: 'Hasilkan ide video, hook pembuka, dan judul singkat yang memancing klik.',
    rowGlass: 'glass-pink hover:brightness-98',
    iconBg: 'bg-gradient-to-br from-[#F472B6] to-[#EC4899] text-white',
    icon: Lightbulb,
  },
  {
    step: 'Langkah 3',
    module: 'naskah',
    title: 'Tulis Naskah Siap Baca',
    desc: 'Buat naskah narasi sesuai ide pilihan lengkap dengan arahan tampilan visual.',
    rowGlass: 'glass-sky hover:brightness-98',
    iconBg: 'bg-gradient-to-br from-[#60A5FA] to-[#2563EB] text-white',
    icon: NotebookPen,
  },
  {
    step: 'Langkah 4',
    module: 'voice',
    title: 'Buat Suara AI',
    desc: 'Ubah naskah menjadi rekaman suara jernih yang siap diunduh.',
    rowGlass: 'glass-indigo hover:brightness-98',
    iconBg: 'bg-gradient-to-br from-[#8B5CF6] to-[#4F46E5] text-white',
    icon: AudioLines,
  },
  {
    step: 'Langkah 5',
    module: 'caption',
    title: 'Buat Caption Sosmed Ringkas',
    desc: 'Racik caption pendek ber-hook siap upload beserta jam ramai penonton.',
    rowGlass: 'glass-cyan hover:brightness-98',
    iconBg: 'bg-gradient-to-br from-[#38BDF8] to-[#0284C7] text-white',
    icon: MessageCircleHeart,
  },
  {
    step: 'Langkah 6',
    module: 'planner',
    title: 'Jadwalkan Otomatis',
    desc: 'Jadwalkan ide tersimpan otomatis tanpa bentrok dengan jadwal lain.',
    rowGlass: 'glass-violet hover:brightness-98',
    iconBg: 'bg-gradient-to-br from-[#A78BFA] to-[#7C3AED] text-white',
    icon: CalendarHeart,
  },
];

export function QuickCreateModal() {
  const { quickCreateModalOpen, setQuickCreateModalOpen, setActiveModule } = useWorkspace();

  if (!quickCreateModalOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/30 backdrop-blur-sm">
      <div className="w-full max-w-lg glass-shell rounded-[30px] p-6 sm:p-7 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-5">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">Mau Mulai dari Langkah Mana?</h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
              Baru pertama kali? Mulai saja dari Langkah 1 di bawah ini.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setQuickCreateModalOpen(false)}
            className="p-2 rounded-full bg-white/70 dark:bg-slate-800 text-slate-500 dark:text-slate-300 hover:text-slate-800 dark:hover:text-white hover:bg-white dark:hover:bg-slate-700 cursor-pointer"
            aria-label="Tutup jendela"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-2.5">
          {QUICK_ACTIONS.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.module}
                type="button"
                onClick={() => {
                  setActiveModule(item.module);
                  setQuickCreateModalOpen(false);
                }}
                className={`w-full flex items-center gap-3.5 p-3.5 rounded-[22px] text-left transition-all cursor-pointer ${item.rowGlass}`}
              >
                <div
                  className={`w-10 h-10 rounded-[14px] flex items-center justify-center shrink-0 shadow-xs ${item.iconBg}`}
                >
                  <Icon className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] font-bold text-slate-600 dark:text-slate-300">{item.step}</p>
                  <p className="text-sm font-bold text-slate-900 dark:text-slate-100">{item.title}</p>
                  <p className="text-xs text-slate-700 dark:text-slate-300 mt-0.5">{item.desc}</p>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
