import React from 'react';
import { BookOpen, Lightbulb, Mic, Wand2 } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import { PWAInstallButton } from './PWAInstallButton';
import { BrandLogo } from './BrandLogo';

const WORKFLOW_STEPS = [
  {
    index: '01',
    title: 'Cari Tren & Ide Viral',
    desc: 'Temukan topik edukasi yang relevan dan berpotensi menjangkau lebih banyak penonton.',
    icon: BookOpen,
  },
  {
    index: '02',
    title: 'Judul Pendek & Jadwal',
    desc: 'Susun judul yang jelas, hook pembuka, dan jadwalkan waktu tayang tanpa bentrok.',
    icon: Lightbulb,
  },
  {
    index: '03',
    title: 'Tulis Naskah & Caption',
    desc: 'Kembangkan naskah siap baca beserta caption ringkas untuk berbagai platform.',
    icon: Wand2,
  },
  {
    index: '04',
    title: 'Buat Suara AI Siap Pakai',
    desc: 'Konversi naskah menjadi audio narasi jernih yang langsung bisa diunduh.',
    icon: Mic,
  },
];

export function LoginScreen() {
  const { loginWithGoogle, authError } = useWorkspace();

  return (
    <div className="min-h-screen flex items-center justify-center p-4 sm:p-8">
      <div className="max-w-4xl w-full glass-shell rounded-3xl overflow-hidden grid grid-cols-1 lg:grid-cols-12">
        {/* Left auth panel */}
        <div className="lg:col-span-6 p-7 sm:p-10 flex flex-col justify-between bg-white/55 dark:bg-[#162126]/70">
          <div>
            <div className="flex items-center justify-between gap-3 mb-10">
              <BrandLogo variant="horizontal" size="lg" />
              <PWAInstallButton variant="compact" />
            </div>

            <h1 className="text-2xl sm:text-3xl font-bold text-[#1B2B31] dark:text-[#EAF2F4] leading-tight tracking-tight mb-3 [text-wrap:balance]">
              Ruang kerja tenang untuk produksi konten edukasi
            </h1>
            <p className="text-sm text-[#45606A] dark:text-[#9FB4BC] leading-relaxed mb-7">
              Kelola riset topik, ide video, jadwal tayang, naskah, caption, hingga rekaman suara AI dalam satu alur kerja yang rapi.
            </p>

            {authError && (
              <div className="mb-5 p-3 rounded-xl glass-rose text-xs text-rose-800 dark:text-rose-200">
                {authError}
              </div>
            )}

            <button
              type="button"
              onClick={loginWithGoogle}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2.5 px-5 py-2.5 min-h-[44px] rounded-xl qp-btn-primary text-sm font-semibold cursor-pointer"
            >
              <svg className="w-4 h-4 bg-white rounded-full p-0.5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#EA4335"
                  d="M12 5.04c1.64 0 3.12.56 4.28 1.66l3.2-3.2C17.52 1.68 14.96.64 12 .64 7.32.64 3.28 3.32 1.32 7.24l3.72 2.88C5.92 7.16 8.72 5.04 12 5.04z"
                />
                <path
                  fill="#4285F4"
                  d="M23.48 12.28c0-.84-.08-1.64-.22-2.4H12v4.56h6.44c-.28 1.48-1.12 2.74-2.38 3.58l3.68 2.86c2.16-1.98 3.74-4.92 3.74-8.6z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.04 14.12c-.22-.66-.34-1.38-.34-2.12s.12-1.46.34-2.12L1.32 7.24C.48 8.92 0 10.8 0 12.8s.48 3.88 1.32 5.56l3.72-2.88z"
                />
                <path
                  fill="#34A853"
                  d="M12 23.36c3.24 0 5.96-1.08 7.94-2.92l-3.68-2.86c-1.08.72-2.46 1.14-4.26 1.14-3.28 0-6.08-2.22-7.08-5.2L1.32 16.4c1.96 3.92 6 6.96 10.68 6.96z"
                />
              </svg>
              <span>Masuk dengan Akun Google</span>
            </button>
          </div>

          <p className="text-xs text-[#45606A] dark:text-[#9FB4BC] mt-8 pt-5 border-t border-[#12424B]/[0.08] dark:border-white/10">
            Seluruh ide, naskah, jadwal, dan audio tersimpan otomatis di ruang kerja pribadi Anda.
          </p>
        </div>

        {/* Right calm workflow overview */}
        <div className="lg:col-span-6 bg-white/35 dark:bg-[#101A1E]/55 border-t lg:border-t-0 lg:border-l border-white/60 dark:border-white/10 p-7 sm:p-10 flex flex-col justify-center">
          <p className="text-xs font-semibold text-[#0F7682] dark:text-[#57C2CE] mb-4">
            Alur produksi terintegrasi
          </p>
          <div className="divide-y divide-[#12424B]/[0.07] dark:divide-white/10">
            {WORKFLOW_STEPS.map((step) => {
              const Icon = step.icon;
              return (
                <div key={step.index} className="flex items-start gap-3.5 py-4 first:pt-0 last:pb-0">
                  <div className="w-9 h-9 rounded-full bg-white/80 dark:bg-[#1C2A30] border border-white/80 dark:border-white/10 shadow-xs flex items-center justify-center shrink-0 mt-0.5">
                    <Icon className="w-4 h-4 text-[#0F7682] dark:text-[#3CC0CE]" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#1B2B31] dark:text-[#EAF2F4] leading-snug">
                      <span className="tabular-nums text-xs font-semibold text-[#0F7682] dark:text-[#57C2CE] mr-2">
                        {step.index}
                      </span>
                      {step.title}
                    </p>
                    <p className="text-xs text-[#45606A] dark:text-[#9FB4BC] mt-1 leading-relaxed">
                      {step.desc}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
