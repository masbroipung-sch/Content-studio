import React, { useState } from 'react';
import { CheckCircle2, Download, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { BrandLogo, FoldedEMark } from './BrandLogo';

export function PWAInstallButton({ variant = 'compact' }: { variant?: 'compact' | 'card' }) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  const iosModal = showIOSGuide ? (
    <div role="dialog" aria-modal="true" aria-label="Pasang aplikasi" className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0E1619]/45">
      <div className="bg-white dark:bg-[#162126] border border-[#D5E6E7] dark:border-[#253740] w-full max-w-sm rounded-2xl p-6 space-y-4 shadow-lg">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <FoldedEMark className="w-11 h-11" />
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Pasang di iPhone / iPad
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                EDUCONTENT STUDIO PWA
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowIOSGuide(false)}
            className="p-1.5 rounded-xl text-slate-500 dark:text-slate-400 hover:bg-white/70 dark:hover:bg-slate-800 cursor-pointer"
            aria-label="Tutup panduan"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <ol className="space-y-2.5 text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
          <li className="glass-input rounded-2xl p-3 flex items-start gap-2.5">
            <span className="w-5 h-5 rounded-full bg-sky-600 text-white text-[11px] font-bold flex items-center justify-center shrink-0">
              1
            </span>
            <span>
              Ketuk ikon <strong className="inline-flex items-center gap-1">Share <Share className="w-3.5 h-3.5 inline text-sky-600 dark:text-sky-400" /></strong> pada bilah Safari.
            </span>
          </li>
          <li className="glass-input rounded-2xl p-3 flex items-start gap-2.5">
            <span className="w-5 h-5 rounded-full bg-sky-600 text-white text-[11px] font-bold flex items-center justify-center shrink-0">
              2
            </span>
            <span>
              Gulir ke bawah lalu pilih <strong>Add to Home Screen</strong> (<em>Tambah ke Layar Utama</em>).
            </span>
          </li>
        </ol>

        <button
          type="button"
          onClick={() => setShowIOSGuide(false)}
          className="w-full py-2.5 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold cursor-pointer"
        >
          Mengerti
        </button>
      </div>
    </div>
  ) : null;

  if (variant === 'card') {
    return (
      <>
        <div className="rounded-2xl glass-violet p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <BrandLogo variant="icon" size="xl" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-xs font-bold text-blue-950 dark:text-sky-100">
                  Aplikasi Web (PWA)
                </h3>
                {isInstalled && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500 text-white text-[10px] font-bold">
                    <CheckCircle2 className="w-3 h-3" />
                    Terpasang
                  </span>
                )}
              </div>
              <p className="text-[11px] text-blue-900/80 dark:text-slate-300 mt-1 leading-relaxed">
                {isInstalled
                  ? 'EDUCONTENT STUDIO sudah berjalan sebagai aplikasi mandiri di perangkat Anda.'
                  : isInstallable
                  ? 'Pasang ke layar utama atau desktop agar lebih cepat dibuka layaknya aplikasi asli.'
                  : isIOS
                  ? 'Pasang ke layar utama iPhone/iPad melalui menu Share Safari.'
                  : 'Dukungan offline aktif. Gunakan tombol Install di address bar browser bila ingin memasang ke desktop/perangkat.'}
              </p>
            </div>
          </div>

          {!isInstalled && isInstallable && (
            <button
              type="button"
              onClick={() => void install()}
              className="shrink-0 inline-flex items-center justify-center gap-2 px-4 py-2 min-h-[40px] rounded-lg bg-[#0F7682] hover:bg-[#0B606B] dark:bg-[#25A4B2] dark:hover:bg-[#3BB6C4] text-white dark:text-[#14171D] text-xs font-medium cursor-pointer whitespace-nowrap transition-colors"
            >
              <Download className="w-4 h-4" />
              <span>Install Aplikasi</span>
            </button>
          )}

          {!isInstalled && !isInstallable && isIOS && (
            <button
              type="button"
              onClick={() => setShowIOSGuide(true)}
              className="shrink-0 inline-flex items-center justify-center gap-2 px-4 py-2 min-h-[40px] rounded-lg glass-input text-[#1B2B31] dark:text-[#EAF2F4] text-xs font-medium hover:bg-[#EDF6F6] dark:hover:bg-[#22323A] cursor-pointer whitespace-nowrap transition-colors"
            >
              <Smartphone className="w-4 h-4" />
              <span>Cara Install iOS</span>
            </button>
          )}
        </div>
        {iosModal}
      </>
    );
  }

  // Compact header button (auto-suppressed when already running in standalone mode)
  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        title="Install EDUCONTENT STUDIO sebagai aplikasi"
        className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-lg bg-[#0F7682] hover:bg-[#0B606B] dark:bg-[#25A4B2] dark:hover:bg-[#3BB6C4] text-white dark:text-[#14171D] text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0"
      >
        <Download className="w-3.5 h-3.5" />
        <span className="hidden md:inline">Install App</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          title="Pasang ke layar utama iPhone/iPad"
          className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-lg glass-input text-[#1B2B31] dark:text-[#EAF2F4] hover:bg-[#EDF6F6] dark:hover:bg-[#22323A] text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Smartphone className="w-3.5 h-3.5 text-[#0F7682] dark:text-[#25A4B2]" />
          <span className="hidden md:inline">Install iOS</span>
        </button>
        {iosModal}
      </>
    );
  }

  return null;
}
