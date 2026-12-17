import React from 'react';
import { BookOpen, Lightbulb, Mic, Wand2 } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import { PWAInstallButton } from './PWAInstallButton';

export function LoginScreen() {
  const { loginWithGoogle, authError } = useWorkspace();

  return (
    <div className="min-h-screen flex items-center justify-center p-4 sm:p-8">
      <div className="max-w-5xl w-full glass-shell rounded-[32px] overflow-hidden grid grid-cols-1 lg:grid-cols-12">
        {/* Left showcase panel */}
        <div className="lg:col-span-6 p-8 sm:p-12 flex flex-col justify-between bg-white/55 dark:bg-slate-900/50">
          <div>
            <div className="flex items-center justify-between gap-3 mb-6">
              <div className="flex items-center gap-3 min-w-0">
                <img
                  src="/pwa-192x192.png"
                  alt="EDUCONTENT STUDIO"
                  className="w-10 h-10 rounded-2xl shadow-md shrink-0"
                />
                <p className="text-sm font-bold tracking-tight text-[#E55B3C] dark:text-[#FF8A70] truncate">
                  EDUCONTENT STUDIO
                </p>
              </div>
              <PWAInstallButton variant="compact" />
            </div>
            <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-slate-100 leading-tight mb-4 [text-wrap:balance]">
              Buat Konten Edukasi Menarik Lebih Mudah & Teratur
            </h1>
            <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed mb-8">
              Cari topik yang sedang ramai, simpan ide video, atur jadwal upload otomatis, tulis naskah siap baca, hingga ubah menjadi suara AI dalam satu tempat.
            </p>

            {authError && (
              <div className="mb-6 p-3.5 rounded-2xl glass-rose text-sm text-rose-700 dark:text-rose-200">
                {authError}
              </div>
            )}

            <button
              type="button"
              onClick={loginWithGoogle}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-3 px-6 py-3.5 rounded-full bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-white text-white dark:text-slate-900 text-sm font-semibold shadow-md transition-colors cursor-pointer"
            >
              <svg className="w-5 h-5" viewBox="0 0 24 24" aria-hidden="true">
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

          <p className="text-xs text-slate-500 dark:text-slate-400 mt-8">
            Semua ide, naskah, jadwal, dan suara Anda tersimpan otomatis di ruang kerja pribadi.
          </p>
        </div>

        {/* Right pastel bento preview */}
        <div className="lg:col-span-6 bg-white/30 dark:bg-slate-900/35 backdrop-blur-md p-6 sm:p-10 grid grid-cols-2 gap-4 items-center">
          <div className="rounded-3xl bg-[#FCD34D] p-5 text-slate-900 glass-card-sheen">
            <BookOpen className="w-6 h-6 mb-3 text-slate-900/80" />
            <p className="text-xs font-semibold text-slate-800/80 mb-1">Langkah 1</p>
            <p className="text-base font-bold leading-snug">Cari Tren & Ide Viral</p>
          </div>

          <div className="rounded-3xl bg-[#F472B6] p-5 text-white glass-card-sheen">
            <Lightbulb className="w-6 h-6 mb-3 text-white/90" />
            <p className="text-xs font-semibold text-white/80 mb-1">Langkah 2</p>
            <p className="text-base font-bold leading-snug">Judul Pendek & Jadwal</p>
          </div>

          <div className="rounded-3xl bg-[#A78BFA] p-5 text-white glass-card-sheen">
            <Wand2 className="w-6 h-6 mb-3 text-white/90" />
            <p className="text-xs font-semibold text-white/80 mb-1">Langkah 3</p>
            <p className="text-base font-bold leading-snug">Tulis Naskah & Caption</p>
          </div>

          <div className="rounded-3xl bg-[#60A5FA] p-5 text-white glass-card-sheen">
            <Mic className="w-6 h-6 mb-3 text-white/90" />
            <p className="text-xs font-semibold text-white/80 mb-1">Langkah 4</p>
            <p className="text-base font-bold leading-snug">Buat Suara AI Siap Pakai</p>
          </div>
        </div>
      </div>
    </div>
  );
}
