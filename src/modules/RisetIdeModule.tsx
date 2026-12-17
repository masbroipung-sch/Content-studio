import React, { useEffect, useState } from 'react';
import { Flame, Lightbulb } from 'lucide-react';
import { EnglishResearchContextPanel } from '../components/EnglishResearchContextPanel';
import { useWorkspace } from '../context/WorkspaceContext';
import type { EnglishResearchSelection } from '../data/englishContentLibrary';
import { AnalisisKurikulumModule } from './AnalisisKurikulumModule';
import { BankIdeModule } from './BankIdeModule';

export function RisetIdeModule() {
  const { activeModule, setActiveModule, analyses, ideas, englishLibraryEnabled } =
    useWorkspace();
  const [englishResearch, setEnglishResearch] = useState<EnglishResearchSelection | null>(null);

  useEffect(() => {
    if (!englishLibraryEnabled && englishResearch) {
      setEnglishResearch(null);
    }
  }, [englishLibraryEnabled, englishResearch]);

  const currentTab: 'analisis' | 'bank-ide' =
    activeModule === 'bank-ide' ? 'bank-ide' : 'analisis';

  return (
    <div className="space-y-5">
      {/* Unified Step 1 Switcher: Cari Tren Viral -> Bank Ide */}
      <div className="glass-panel rounded-[26px] p-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setActiveModule('analisis')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-2xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
              currentTab === 'analisis'
                ? 'bg-gradient-to-r from-[#FCD34D] to-[#F59E0B] text-slate-900 shadow-sm'
                : 'text-slate-700 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-slate-800/70'
            }`}
          >
            <Flame className="w-4 h-4" />
            <span>Cari Tren Viral ({analyses.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveModule('bank-ide')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-2xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
              currentTab === 'bank-ide'
                ? 'bg-gradient-to-r from-[#F472B6] to-[#EC4899] text-white shadow-sm'
                : 'text-slate-700 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-slate-800/70'
            }`}
          >
            <Lightbulb className="w-4 h-4" />
            <span>Bank Ide Konten ({ideas.length})</span>
          </button>
        </div>

        <p className="text-[11px] font-medium text-slate-600 dark:text-slate-400 px-2">
          {currentTab === 'analisis'
            ? 'Mulai dari cari topik ramai, lalu lanjutkan ke Bank Ide untuk membuat konsep video.'
            : 'Pilih atau buat ide konten, lalu klik Tulis Naskah untuk langsung masuk ke Studio Naskah.'}
        </p>
      </div>

      {currentTab === 'analisis' ? (
        <>
          {englishLibraryEnabled && (
            <EnglishResearchContextPanel
              selection={englishResearch}
              onChange={setEnglishResearch}
            />
          )}
          <AnalisisKurikulumModule
            englishResearch={englishLibraryEnabled ? englishResearch : null}
          />
        </>
      ) : (
        <BankIdeModule />
      )}
    </div>
  );
}
