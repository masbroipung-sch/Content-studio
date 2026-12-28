import React, { Suspense, lazy, useEffect, useState } from 'react';
import { Flame, Lightbulb, Loader2 } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import type { CpnsResearchSelection } from '../data/cpnsContentLibrary';
import type { CuriosityResearchSelection } from '../data/curiosityContentLibrary';
import type { EnglishResearchSelection } from '../data/englishContentLibrary';

const CpnsResearchContextPanel = lazy(() =>
  import('../components/CpnsResearchContextPanel').then((m) => ({
    default: m.CpnsResearchContextPanel,
  })),
);
const CuriosityResearchContextPanel = lazy(() =>
  import('../components/CuriosityResearchContextPanel').then((m) => ({
    default: m.CuriosityResearchContextPanel,
  })),
);
const EnglishResearchContextPanel = lazy(() =>
  import('../components/EnglishResearchContextPanel').then((m) => ({
    default: m.EnglishResearchContextPanel,
  })),
);
const AnalisisKurikulumModule = lazy(() =>
  import('./AnalisisKurikulumModule').then((m) => ({ default: m.AnalisisKurikulumModule })),
);
const BankIdeModule = lazy(() =>
  import('./BankIdeModule').then((m) => ({ default: m.BankIdeModule })),
);

export function RisetIdeModule() {
  const {
    activeModule,
    setActiveModule,
    analyses,
    ideas,
    englishLibraryEnabled,
    curiosityLibraryEnabled,
    cpnsLibraryEnabled,
  } = useWorkspace();
  const [englishResearch, setEnglishResearch] = useState<EnglishResearchSelection | null>(null);
  const [curiosityResearch, setCuriosityResearch] =
    useState<CuriosityResearchSelection | null>(null);
  const [cpnsResearch, setCpnsResearch] = useState<CpnsResearchSelection | null>(null);

  useEffect(() => {
    if (!englishLibraryEnabled && englishResearch) {
      setEnglishResearch(null);
    }
  }, [englishLibraryEnabled, englishResearch]);

  useEffect(() => {
    if (!curiosityLibraryEnabled && curiosityResearch) {
      setCuriosityResearch(null);
    }
  }, [curiosityLibraryEnabled, curiosityResearch]);

  useEffect(() => {
    if (!cpnsLibraryEnabled && cpnsResearch) {
      setCpnsResearch(null);
    }
  }, [cpnsLibraryEnabled, cpnsResearch]);

  const handleSelectEnglish = (next: EnglishResearchSelection | null) => {
    setEnglishResearch(next);
    if (next) {
      setCuriosityResearch(null);
      setCpnsResearch(null);
    }
  };

  const handleSelectCuriosity = (next: CuriosityResearchSelection | null) => {
    setCuriosityResearch(next);
    if (next) {
      setEnglishResearch(null);
      setCpnsResearch(null);
    }
  };

  const handleSelectCpns = (next: CpnsResearchSelection | null) => {
    setCpnsResearch(next);
    if (next) {
      setEnglishResearch(null);
      setCuriosityResearch(null);
    }
  };

  const currentTab: 'analisis' | 'bank-ide' =
    activeModule === 'bank-ide' ? 'bank-ide' : 'analisis';

  return (
    <div className="space-y-5">
      {/* Unified Step 1 Switcher: Cari Tren Viral -> Bank Ide */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Alur riset dan bank ide"
          className="qp-tabs self-start"
        >
          <button
            type="button"
            role="tab"
            aria-selected={currentTab === 'analisis'}
            onClick={() => setActiveModule('analisis')}
            className="qp-tab"
          >
            <Flame className="w-3.5 h-3.5 text-[#0F7682] dark:text-[#25A4B2]" />
            <span>Cari Tren Viral ({analyses.length})</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={currentTab === 'bank-ide'}
            onClick={() => setActiveModule('bank-ide')}
            className="qp-tab"
          >
            <Lightbulb className="w-3.5 h-3.5 text-[#0F7682] dark:text-[#25A4B2]" />
            <span>Bank Ide Konten ({ideas.length})</span>
          </button>
        </div>

        <p className="text-xs text-[#45606A] dark:text-[#9FB4BC]">
          {currentTab === 'analisis'
            ? 'Cari topik ramai, lalu lanjut ke Bank Ide.'
            : 'Pilih atau buat ide konten, lalu lanjut tulis naskah.'}
        </p>
      </div>

      <Suspense
        fallback={
          <div className="py-12 flex items-center justify-center gap-2 text-xs text-[#45606A] dark:text-[#9FB4BC]">
            <Loader2 className="w-4 h-4 animate-spin text-[#0F7682] dark:text-[#25A4B2]" />
            <span>Memuat panel...</span>
          </div>
        }
      >
        {cpnsLibraryEnabled && (
          <CpnsResearchContextPanel
            selection={cpnsResearch}
            onChange={handleSelectCpns}
          />
        )}
        {curiosityLibraryEnabled && (
          <CuriosityResearchContextPanel
            selection={curiosityResearch}
            onChange={handleSelectCuriosity}
          />
        )}
        {englishLibraryEnabled && (
          <EnglishResearchContextPanel
            selection={englishResearch}
            onChange={handleSelectEnglish}
          />
        )}

        {currentTab === 'analisis' ? (
          <AnalisisKurikulumModule
            englishResearch={englishLibraryEnabled ? englishResearch : null}
            curiosityResearch={curiosityLibraryEnabled ? curiosityResearch : null}
            cpnsResearch={cpnsLibraryEnabled ? cpnsResearch : null}
          />
        ) : (
          <BankIdeModule
            activeMaterialTopic={
              cpnsLibraryEnabled && cpnsResearch
                ? cpnsResearch.topicTitle
                : curiosityLibraryEnabled && curiosityResearch
                ? curiosityResearch.topicTitle
                : englishLibraryEnabled && englishResearch
                ? englishResearch.topicTitle
                : ''
            }
            englishResearch={englishLibraryEnabled ? englishResearch : null}
            curiosityResearch={curiosityLibraryEnabled ? curiosityResearch : null}
            cpnsResearch={cpnsLibraryEnabled ? cpnsResearch : null}
          />
        )}
      </Suspense>
    </div>
  );
}
