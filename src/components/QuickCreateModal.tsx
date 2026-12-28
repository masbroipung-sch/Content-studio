import React from 'react';
import {
  AudioLines,
  CalendarHeart,
  ChevronRight,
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
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    step: '01',
    module: 'analisis',
    title: 'Cari Tren Viral',
    desc: 'Mulai dari sini untuk mengetahui topik yang sedang ramai diminati audiens.',
    icon: Flame,
  },
  {
    step: '02',
    module: 'bank-ide',
    title: 'Buat Ide & Judul Menarik',
    desc: 'Hasilkan ide video, hook pembuka, dan judul singkat yang jelas.',
    icon: Lightbulb,
  },
  {
    step: '03',
    module: 'naskah',
    title: 'Tulis Naskah Siap Baca',
    desc: 'Buat naskah narasi sesuai ide pilihan lengkap dengan arahan tampilan visual.',
    icon: NotebookPen,
  },
  {
    step: '04',
    module: 'voice',
    title: 'Buat Suara AI',
    desc: 'Ubah naskah menjadi rekaman suara jernih yang siap diunduh.',
    icon: AudioLines,
  },
  {
    step: '05',
    module: 'caption',
    title: 'Buat Caption Sosmed Ringkas',
    desc: 'Racik caption pendek ber-hook siap upload beserta jam ramai penonton.',
    icon: MessageCircleHeart,
  },
  {
    step: '06',
    module: 'planner',
    title: 'Jadwalkan & Upload',
    desc: 'Jadwalkan ide tersimpan otomatis tanpa bentrok dengan jadwal lain.',
    icon: CalendarHeart,
  },
];

export function QuickCreateModal() {
  const { quickCreateModalOpen, setQuickCreateModalOpen, setActiveModule } = useWorkspace();

  if (!quickCreateModalOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0E1619]/45"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-create-title"
      onClick={() => setQuickCreateModalOpen(false)}
    >
      <div
        className="w-full max-w-md bg-white dark:bg-[#162126] border border-[#D5E6E7] dark:border-[#253740] rounded-2xl overflow-hidden max-h-[90vh] flex flex-col shadow-lg"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-[#D5E6E7] dark:border-[#253740]">
          <div>
            <h2 id="quick-create-title" className="text-base font-semibold text-[#1B2B31] dark:text-[#EAF2F4]">
              Mulai Proyek Baru
            </h2>
            <p className="text-xs text-[#587078] dark:text-[#98AEB6] mt-0.5">
              Pilih langkah produksi konten yang ingin dikerjakan.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setQuickCreateModalOpen(false)}
            className="p-2 rounded-lg text-[#587078] dark:text-[#98AEB6] hover:text-[#1B2B31] dark:hover:text-[#EAF2F4] hover:bg-[#EDF6F6] dark:hover:bg-[#1B282E] cursor-pointer transition-colors"
            aria-label="Tutup jendela"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="overflow-y-auto divide-y divide-[#D5E6E7] dark:divide-[#253740]">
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
                className="group w-full flex items-center gap-3.5 px-5 py-3.5 text-left hover:bg-[#F5FAFA] dark:hover:bg-[#1B282E] transition-colors cursor-pointer"
              >
                <div className="w-9 h-9 rounded-lg bg-[#EDF6F6] dark:bg-[#1B282E] border border-[#D5E6E7] dark:border-[#253740] flex items-center justify-center shrink-0 text-[#0F7682] dark:text-[#25A4B2] group-hover:bg-[#E6F4F5] dark:group-hover:bg-[#25A4B2]/15 transition-colors">
                  <Icon className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-[#1B2B31] dark:text-[#EAF2F4] flex items-center gap-2">
                    <span className="font-mono-num text-[11px] text-[#587078] dark:text-[#98AEB6]">
                      {item.step}
                    </span>
                    <span className="truncate">{item.title}</span>
                  </p>
                  <p className="text-xs text-[#587078] dark:text-[#98AEB6] mt-0.5 leading-relaxed">
                    {item.desc}
                  </p>
                </div>
                <ChevronRight className="w-4 h-4 text-[#587078] dark:text-[#98AEB6] opacity-60 group-hover:opacity-100 shrink-0" />
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
