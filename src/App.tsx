import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';
import { PaperFoldLoader } from './components/BrandLogo';
import { ConfirmDeleteModal } from './components/ConfirmDeleteModal';
import { DuplicateScheduleModal } from './components/DuplicateScheduleModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LoginScreen } from './components/LoginScreen';
import { OfflineIndicator } from './components/OfflineIndicator';
import { QuickCreateModal } from './components/QuickCreateModal';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { useWorkspace, WorkspaceProvider } from './context/WorkspaceContext';

const DashboardModule = lazy(() =>
  import('./modules/DashboardModule').then((m) => ({ default: m.DashboardModule })),
);
const RisetIdeModule = lazy(() =>
  import('./modules/RisetIdeModule').then((m) => ({ default: m.RisetIdeModule })),
);
const StudioNaskahModule = lazy(() =>
  import('./modules/StudioNaskahModule').then((m) => ({ default: m.StudioNaskahModule })),
);
const VoiceStudioModule = lazy(() =>
  import('./modules/VoiceStudioModule').then((m) => ({ default: m.VoiceStudioModule })),
);
const CaptionSosmedModule = lazy(() =>
  import('./modules/CaptionSosmedModule').then((m) => ({ default: m.CaptionSosmedModule })),
);
const ContentPlannerModule = lazy(() =>
  import('./modules/ContentPlannerModule').then((m) => ({ default: m.ContentPlannerModule })),
);
const PerformaSosmedModule = lazy(() =>
  import('./modules/PerformaSosmedModule').then((m) => ({ default: m.PerformaSosmedModule })),
);
const PengaturanModule = lazy(() =>
  import('./modules/PengaturanModule').then((m) => ({ default: m.PengaturanModule })),
);

function WorkspaceShell() {
  const {
    authReady,
    user,
    activeModule,
    loadingData,
    authError,
    refreshWorkspaceData,
    deleteConfirmRequest,
    clearDeleteConfirm,
    duplicateScheduleRequest,
  } = useWorkspace();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const mainRef = useRef<HTMLElement>(null);

  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0, behavior: 'auto' });
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [activeModule]);

  if (!authReady) {
    return <PaperFoldLoader label="Menyiapkan ruang kerja..." />;
  }

  if (!user) {
    return <LoginScreen />;
  }

  const renderModule = () => {
    switch (activeModule) {
      case 'dashboard':
      case 'library':
        return <DashboardModule />;
      case 'analisis':
      case 'bank-ide':
        return <RisetIdeModule />;
      case 'naskah':
        return <StudioNaskahModule />;
      case 'voice':
        return <VoiceStudioModule />;
      case 'caption':
        return <CaptionSosmedModule />;
      case 'publishing':
      case 'planner':
        return <ContentPlannerModule />;
      case 'performa':
      case 'growth-strategist':
        return <PerformaSosmedModule />;
      case 'pengaturan':
        return <PengaturanModule />;
      default:
        return <DashboardModule />;
    }
  };

  return (
    <div className="min-h-dvh lg:h-screen lg:overflow-hidden lg:p-3.5 xl:p-5 flex text-[#1B2B31] dark:text-[#EAF2F4]">
      <div className="flex-1 flex min-w-0 lg:h-full lg:rounded-[26px] lg:glass-shell lg:overflow-hidden">
        <Sidebar
          mobileOpen={mobileMenuOpen}
          onOpenMobile={() => setMobileMenuOpen(true)}
          onCloseMobile={() => setMobileMenuOpen(false)}
        />

        <div className="flex-1 flex flex-col min-w-0 lg:h-full lg:overflow-hidden bg-[#EEF5F5]/70 dark:bg-[#0E1619]/60">
          <TopBar onOpenMobileMenu={() => setMobileMenuOpen(true)} />

          <main
            id="workspace-main"
            ref={mainRef}
            className="flex-1 lg:min-h-0 px-4 sm:px-6 lg:px-8 pt-5 pb-24 lg:pb-8 lg:overflow-y-auto lg:overscroll-contain"
          >
            <div className="max-w-[1280px] mx-auto w-full">
            {authError && (
              <div className="mb-5 p-3.5 rounded-xl bg-[#FDF3F3] dark:bg-rose-500/10 border border-[#EFD0D0] dark:border-rose-500/25 text-xs text-rose-800 dark:text-rose-200 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
                  <span>{authError}</span>
                </div>
                <button
                  type="button"
                  onClick={() => void refreshWorkspaceData()}
                  disabled={loadingData}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs font-medium cursor-pointer transition-colors"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Hubungkan Ulang</span>
                </button>
              </div>
            )}

            {loadingData ? (
              <PaperFoldLoader compact label="Memuat data ruang kerja Anda..." />
            ) : (
              <div key={activeModule} className="animate-panel-enter">
                <Suspense fallback={<PaperFoldLoader compact label="Membuka menu..." />}>
                  {renderModule()}
                </Suspense>
              </div>
            )}
            </div>
          </main>
        </div>
      </div>

      <QuickCreateModal />
      <ConfirmDeleteModal request={deleteConfirmRequest} onClose={clearDeleteConfirm} />
      <DuplicateScheduleModal request={duplicateScheduleRequest} />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <WorkspaceProvider>
        <WorkspaceShell />
        <OfflineIndicator />
      </WorkspaceProvider>
    </ErrorBoundary>
  );
}
