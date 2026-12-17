import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, Loader2, RefreshCw } from 'lucide-react';
import { ConfirmDeleteModal } from './components/ConfirmDeleteModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LoginScreen } from './components/LoginScreen';
import { OfflineIndicator } from './components/OfflineIndicator';
import { QuickCreateModal } from './components/QuickCreateModal';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { useWorkspace, WorkspaceProvider } from './context/WorkspaceContext';
import { CaptionSosmedModule } from './modules/CaptionSosmedModule';
import { ContentPlannerModule } from './modules/ContentPlannerModule';
import { DashboardModule } from './modules/DashboardModule';
import { PengaturanModule } from './modules/PengaturanModule';
import { RisetIdeModule } from './modules/RisetIdeModule';
import { StudioNaskahModule } from './modules/StudioNaskahModule';
import { VoiceStudioModule } from './modules/VoiceStudioModule';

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
  } = useWorkspace();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const mainRef = useRef<HTMLElement>(null);

  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0, behavior: 'auto' });
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [activeModule]);

  if (!authReady) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3">
        <Loader2 className="w-8 h-8 animate-spin text-[#3390EC]" />
        <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
          Menyiapkan ruang kerja EDUCONTENT STUDIO...
        </p>
      </div>
    );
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
      case 'planner':
        return <ContentPlannerModule />;
      case 'pengaturan':
        return <PengaturanModule />;
      default:
        return <DashboardModule />;
    }
  };

  return (
    <div className="min-h-dvh lg:h-screen lg:overflow-hidden p-0 sm:p-4 lg:p-4 flex items-stretch justify-center">
      <div className="w-full max-w-[1440px] glass-shell sm:rounded-[30px] overflow-x-clip lg:overflow-hidden flex min-h-dvh sm:min-h-[calc(100dvh-2rem)] lg:min-h-0 lg:h-full">
        <Sidebar
          mobileOpen={mobileMenuOpen}
          onOpenMobile={() => setMobileMenuOpen(true)}
          onCloseMobile={() => setMobileMenuOpen(false)}
        />

        <div className="flex-1 flex flex-col min-w-0 lg:h-full lg:overflow-hidden">
          <TopBar onOpenMobileMenu={() => setMobileMenuOpen(true)} />

          <main
            id="workspace-main"
            ref={mainRef}
            className="flex-1 lg:min-h-0 px-3 sm:px-5 lg:px-5 pt-4 sm:pt-4 pb-28 lg:pb-6 lg:overflow-y-auto lg:overscroll-contain"
          >
            {authError && (
              <div className="mb-5 p-4 rounded-2xl glass-rose text-xs text-rose-800 dark:text-rose-200 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-300" />
                  <span>{authError}</span>
                </div>
                <button
                  type="button"
                  onClick={() => void refreshWorkspaceData()}
                  disabled={loadingData}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Hubungkan Ulang</span>
                </button>
              </div>
            )}

            {loadingData ? (
              <div className="py-16 flex flex-col items-center justify-center gap-3">
                <Loader2 className="w-6 h-6 animate-spin text-[#E55B3C]" />
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Memuat data ruang kerja Anda...
                </p>
              </div>
            ) : (
              <div key={activeModule} className="animate-panel-enter">
                {renderModule()}
              </div>
            )}
          </main>
        </div>
      </div>

      <QuickCreateModal />
      <ConfirmDeleteModal request={deleteConfirmRequest} onClose={clearDeleteConfirm} />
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
