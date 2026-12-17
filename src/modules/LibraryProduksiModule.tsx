import React, { useMemo, useState } from 'react';
import {
  Archive,
  BookOpen,
  CalendarClock,
  Download,
  ExternalLink,
  FileText,
  Lightbulb,
  Mic,
  Search,
  Trash2,
} from 'lucide-react';
import { GlassSelect } from '../components/GlassSelect';
import { useWorkspace } from '../context/WorkspaceContext';
import { getAudioBlobLocal, triggerWavDownload } from '../lib/audioCache';
import { getIdeaScheduleInfo } from '../lib/uploadAssistantHelpers';

type LibraryTab = 'proyek' | 'analisis' | 'ide' | 'planner' | 'naskah' | 'audio';

export function LibraryProduksiModule() {
  const {
    analyses,
    ideas,
    plannerItems,
    scripts,
    audios,
    globalSearchQuery,
    setGlobalSearchQuery,
    setSelectedAnalysisForIdeas,
    setSelectedIdeaForScript,
    setSelectedScriptToEdit,
    setSelectedScriptForVoice,
    setActiveModule,
    deleteAnalysis,
    deleteIdea,
    updateIdea,
    deletePlannerItem,
    deleteScript,
    deleteAudioAsset,
    requestDeleteConfirm,
  } = useWorkspace();

  const [activeTab, setActiveTab] = useState<LibraryTab>('proyek');
  const [sortOrder, setSortOrder] = useState<'terbaru' | 'judul'>('terbaru');

  const q = globalSearchQuery.trim().toLowerCase();

  const filteredAnalyses = useMemo(() => {
    const list = analyses.filter(
      (a) =>
        !q ||
        a.title.toLowerCase().includes(q) ||
        a.subject.toLowerCase().includes(q) ||
        a.topic.toLowerCase().includes(q),
    );
    return sortOrder === 'judul'
      ? [...list].sort((a, b) => a.title.localeCompare(b.title))
      : list;
  }, [analyses, q, sortOrder]);

  const filteredIdeas = useMemo(() => {
    const list = ideas.filter(
      (i) =>
        !q ||
        i.title.toLowerCase().includes(q) ||
        i.mainTopic.toLowerCase().includes(q) ||
        i.format.toLowerCase().includes(q),
    );
    return sortOrder === 'judul'
      ? [...list].sort((a, b) => a.title.localeCompare(b.title))
      : list;
  }, [ideas, q, sortOrder]);

  const filteredPlanner = useMemo(() => {
    const list = plannerItems.filter(
      (p) =>
        !q ||
        p.title.toLowerCase().includes(q) ||
        p.status.toLowerCase().includes(q),
    );
    return sortOrder === 'judul'
      ? [...list].sort((a, b) => a.title.localeCompare(b.title))
      : list;
  }, [plannerItems, q, sortOrder]);

  const filteredScripts = useMemo(() => {
    const list = scripts.filter(
      (s) =>
        !q ||
        s.title.toLowerCase().includes(q) ||
        s.platform.toLowerCase().includes(q),
    );
    return sortOrder === 'judul'
      ? [...list].sort((a, b) => a.title.localeCompare(b.title))
      : list;
  }, [scripts, q, sortOrder]);

  const filteredAudios = useMemo(() => {
    const list = audios.filter(
      (au) =>
        !q ||
        au.title.toLowerCase().includes(q) ||
        au.voiceName.toLowerCase().includes(q),
    );
    return sortOrder === 'judul'
      ? [...list].sort((a, b) => a.title.localeCompare(b.title))
      : list;
  }, [audios, q, sortOrder]);

  const tabs: { key: LibraryTab; label: string; count: number; activeClass: string }[] = [
    { key: 'proyek', label: 'Semua Proyek', count: analyses.length + ideas.length, activeClass: 'bg-[#FBBF24] text-slate-900 shadow-sm' },
    { key: 'analisis', label: 'Riset Tren', count: filteredAnalyses.length, activeClass: 'bg-[#FCD34D] text-slate-900 shadow-sm' },
    { key: 'ide', label: 'Ide Video', count: filteredIdeas.length, activeClass: 'bg-[#F472B6] text-white shadow-sm' },
    { key: 'planner', label: 'Jadwal', count: filteredPlanner.length, activeClass: 'bg-[#A78BFA] text-white shadow-sm' },
    { key: 'naskah', label: 'Naskah', count: filteredScripts.length, activeClass: 'bg-[#60A5FA] text-white shadow-sm' },
    { key: 'audio', label: 'Suara AI', count: filteredAudios.length, activeClass: 'bg-[#8B5CF6] text-white shadow-sm' },
  ];

  const handleDownloadAudio = async (audioId: string, title: string, storageUrl: string) => {
    const localBlob = await getAudioBlobLocal(audioId);
    if (localBlob) {
      triggerWavDownload(localBlob, title);
      return;
    }
    if (storageUrl) {
      const resp = await fetch(storageUrl);
      if (resp.ok) {
        const blob = await resp.blob();
        triggerWavDownload(blob, title);
        return;
      }
    }
    setActiveModule('voice');
  };

  return (
    <div className="space-y-6">
      {/* Search, Tabs, Sort Bar */}
      <div className="glass-panel rounded-3xl p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-500 dark:text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={globalSearchQuery}
              onChange={(e) => setGlobalSearchQuery(e.target.value)}
              placeholder="Cari judul analisis, ide, naskah, atau audio..."
              className="glass-input w-full pl-9 pr-4 py-2.5 text-sm rounded-xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-400"
            />
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Urutkan:</span>
            <GlassSelect
              value={sortOrder}
              onChange={(v) => setSortOrder(v as 'terbaru' | 'judul')}
              options={[
                { value: 'terbaru', label: 'Terbaru Diperbarui' },
                { value: 'judul', label: 'Judul A–Z' },
              ]}
              ariaLabel="Urutkan arsip"
              menuMinWidth={190}
              className="px-3.5 py-2 text-xs font-semibold rounded-2xl"
            />
          </div>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {tabs.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                activeTab === tab.key
                  ? tab.activeClass
                  : 'glass-input text-slate-700 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800'
              }`}
            >
              {tab.label} ({tab.count})
            </button>
          ))}
        </div>
      </div>

      {/* Tab Content */}
      {activeTab === 'proyek' && (
        <div className="space-y-4">
          {filteredAnalyses.length === 0 && filteredIdeas.length === 0 ? (
            <EmptyLibrary />
          ) : (
            <div className="space-y-4">
              {filteredAnalyses.map((anl) => {
                const linkedIdeas = ideas.filter((i) => i.analysisId === anl.id);
                const linkedPlans = plannerItems.filter((p) => p.analysisId === anl.id);
                const linkedScripts = scripts.filter((s) => s.analysisId === anl.id);
                const linkedAudios = audios.filter((au) =>
                  linkedScripts.some((sc) => sc.id === au.scriptId),
                );

                return (
                  <div
                    key={anl.id}
                    className="glass-panel rounded-3xl p-6 space-y-4"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <p className="text-xs font-bold text-amber-800 dark:text-amber-300">
                          {anl.curriculum} · Kelas {anl.gradeLevel} SD · {anl.subject}
                        </p>
                        <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">{anl.title}</h3>
                      </div>

                      <div className="glass-amber px-3.5 py-1.5 rounded-xl flex items-center gap-2 text-xs font-mono-num font-semibold text-amber-950 dark:text-amber-200">
                        <span>{linkedIdeas.length} Ide</span>
                        <span>·</span>
                        <span>{linkedPlans.length} Jadwal</span>
                        <span>·</span>
                        <span>{linkedScripts.length} Naskah</span>
                        <span>·</span>
                        <span>{linkedAudios.length} Audio</span>
                      </div>
                    </div>

                    {linkedIdeas.length > 0 ? (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-white/60 dark:border-white/10">
                        {linkedIdeas.map((idea) => {
                          const sc = scripts.find((s) => s.ideaId === idea.id);
                          const au = sc ? audios.find((a) => a.scriptId === sc.id) : undefined;
                          const info = getIdeaScheduleInfo(idea, plannerItems, scripts);
                          return (
                            <div
                              key={idea.id}
                              className="glass-pink p-4 rounded-2xl space-y-2"
                            >
                              <p className="text-sm font-bold text-slate-900 dark:text-slate-100">{idea.title}</p>
                              <p className="text-xs text-pink-950/80 dark:text-pink-200/85">
                                Format: {idea.format} · Jadwal: {info.scheduleLabel}
                              </p>
                              <div className="flex flex-wrap gap-2 pt-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (idea.status === 'draft') {
                                      void updateIdea(idea.id, { status: 'in_production' });
                                    }
                                    if (sc) setSelectedScriptToEdit(sc);
                                    else setSelectedIdeaForScript(idea);
                                    setActiveModule('naskah');
                                  }}
                                  className="text-xs font-bold text-sky-700 dark:text-sky-300 hover:underline cursor-pointer"
                                >
                                  {sc ? `Buka Naskah (v${sc.latestVersionNumber})` : 'Buat Naskah'}
                                </button>
                                {au && (
                                  <button
                                    type="button"
                                    onClick={() => setActiveModule('voice')}
                                    className="text-xs font-bold text-violet-700 dark:text-violet-300 hover:underline cursor-pointer"
                                  >
                                    · Audio ({au.voiceName})
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="pt-2 border-t border-white/60 dark:border-white/10 flex items-center justify-between">
                        <p className="text-xs text-slate-600 dark:text-slate-400">
                          Belum ada ide yang diturunkan dari analisis ini.
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedAnalysisForIdeas(anl);
                            setActiveModule('bank-ide');
                          }}
                          className="text-xs font-bold text-pink-700 dark:text-pink-300 hover:underline cursor-pointer"
                        >
                          Generate Ide Sekarang →
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {activeTab === 'analisis' && (
        <AssetList
          empty={filteredAnalyses.length === 0}
          items={filteredAnalyses.map((a) => ({
            id: a.id,
            icon: <BookOpen className="w-4 h-4 text-amber-800" />,
            iconBg: 'glass-amber',
            title: a.title,
            meta: `${a.curriculum} · Kelas ${a.gradeLevel} · ${a.subject}`,
            onOpen: () => {
              setSelectedAnalysisForIdeas(a);
              setActiveModule('bank-ide');
            },
            openLabel: 'Buat Ide',
            openBtnClass: 'bg-[#FCD34D] hover:bg-amber-400 text-slate-900',
            onDelete: () =>
              requestDeleteConfirm({
                title: 'Hapus Hasil Riset?',
                itemName: a.title,
                onConfirm: () => deleteAnalysis(a.id),
              }),
          }))}
        />
      )}

      {activeTab === 'ide' && (
        <AssetList
          empty={filteredIdeas.length === 0}
          items={filteredIdeas.map((i) => {
            const info = getIdeaScheduleInfo(i, plannerItems, scripts);
            return {
              id: i.id,
              icon: <Lightbulb className="w-4 h-4 text-pink-700" />,
              iconBg: 'glass-pink',
              title: i.title,
              meta: `${info.scheduleLabel} · ${i.format} · ${i.estimatedDuration} · ${i.mainTopic}`,
              onOpen: () => {
                if (i.status === 'draft') {
                  void updateIdea(i.id, { status: 'in_production' });
                }
                setSelectedIdeaForScript(i);
                setActiveModule('naskah');
              },
              openLabel: info.hasScript ? 'Buka Naskah' : 'Tulis Naskah',
              openBtnClass: 'bg-[#60A5FA] hover:bg-sky-500 text-white',
              onDelete: () =>
                requestDeleteConfirm({
                  title: 'Hapus Ide Konten?',
                  itemName: i.title,
                  onConfirm: () => deleteIdea(i.id),
                }),
            };
          })}
        />
      )}

      {activeTab === 'planner' && (
        <AssetList
          empty={filteredPlanner.length === 0}
          items={filteredPlanner.map((p) => ({
            id: p.id,
            icon: <CalendarClock className="w-4 h-4 text-violet-700" />,
            iconBg: 'glass-violet',
            title: p.title,
            meta: `${p.status} · Produksi: ${p.scheduledDate} · Batas: ${p.deadlineDate}`,
            onOpen: () => setActiveModule('planner'),
            openLabel: 'Buka Planner',
            openBtnClass: 'bg-[#A78BFA] hover:bg-violet-500 text-white',
            onDelete: () =>
              requestDeleteConfirm({
                title: 'Hapus Jadwal Upload?',
                itemName: p.title,
                onConfirm: () => deletePlannerItem(p.id),
              }),
          }))}
        />
      )}

      {activeTab === 'naskah' && (
        <AssetList
          empty={filteredScripts.length === 0}
          items={filteredScripts.map((s) => ({
            id: s.id,
            icon: <FileText className="w-4 h-4 text-sky-700" />,
            iconBg: 'glass-sky',
            title: s.title,
            meta: `${s.platform} · Versi ${s.latestVersionNumber} · ${s.duration}`,
            onOpen: () => {
              setSelectedScriptToEdit(s);
              setActiveModule('naskah');
            },
            openLabel: 'Edit Naskah',
            openBtnClass: 'bg-[#60A5FA] hover:bg-sky-500 text-white',
            secondaryAction: () => {
              setSelectedScriptForVoice(s);
              setActiveModule('voice');
            },
            secondaryLabel: 'Ke Voice Studio',
            onDelete: () =>
              requestDeleteConfirm({
                title: 'Hapus Naskah Konten?',
                itemName: s.title,
                onConfirm: () => deleteScript(s.id),
              }),
          }))}
        />
      )}

      {activeTab === 'audio' && (
        <AssetList
          empty={filteredAudios.length === 0}
          items={filteredAudios.map((au) => ({
            id: au.id,
            icon: <Mic className="w-4 h-4 text-indigo-700" />,
            iconBg: 'glass-indigo',
            title: au.title,
            meta: `${au.voiceName} · ${au.durationSec} detik · ${au.language}`,
            onOpen: () => void handleDownloadAudio(au.id, au.title, au.storageUrl),
            openLabel: 'Unduh WAV',
            openIcon: <Download className="w-3.5 h-3.5" />,
            openBtnClass: 'bg-[#8B5CF6] hover:bg-violet-600 text-white',
            onDelete: () =>
              requestDeleteConfirm({
                title: 'Hapus Rekaman Suara?',
                itemName: au.title,
                onConfirm: () => deleteAudioAsset(au.id),
              }),
          }))}
        />
      )}
    </div>
  );
}

function EmptyLibrary() {
  return (
    <div className="glass-amber rounded-3xl p-12 text-center">
      <Archive className="w-10 h-10 text-amber-700 dark:text-amber-300 mx-auto mb-3" />
      <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 mb-1">
        Belum ada aset yang sesuai
      </h3>
      <p className="text-xs text-slate-700 dark:text-slate-300">
        Mulai membuat analisis, ide konten, naskah, atau audio agar terarsip otomatis di sini.
      </p>
    </div>
  );
}

function AssetList({
  empty,
  items,
}: {
  empty: boolean;
  items: {
    id: string;
    icon: React.ReactNode;
    iconBg: string;
    title: string;
    meta: string;
    onOpen: () => void;
    openLabel: string;
    openIcon?: React.ReactNode;
    openBtnClass: string;
    secondaryAction?: () => void;
    secondaryLabel?: string;
    onDelete: () => void;
  }[];
}) {
  if (empty) return <EmptyLibrary />;

  return (
    <div className="glass-panel rounded-3xl divide-y divide-white/60 dark:divide-white/10">
      {items.map((item) => (
        <div
          key={item.id}
          className="p-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-white/60 dark:hover:bg-slate-800/55 transition-colors first:rounded-t-3xl last:rounded-b-3xl"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <div className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${item.iconBg}`}>
              {item.icon}
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">{item.title}</p>
              <p className="text-xs text-slate-600 dark:text-slate-400 truncate">{item.meta}</p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {item.secondaryAction && (
              <button
                type="button"
                onClick={item.secondaryAction}
                className="glass-violet px-3 py-1.5 rounded-xl text-violet-900 dark:text-violet-200 hover:brightness-95 text-xs font-semibold cursor-pointer"
              >
                {item.secondaryLabel}
              </button>
            )}
            <button
              type="button"
              onClick={item.onOpen}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold shadow-xs cursor-pointer ${item.openBtnClass}`}
            >
              {item.openIcon || <ExternalLink className="w-3.5 h-3.5" />}
              <span>{item.openLabel}</span>
            </button>
            <button
              type="button"
              onClick={item.onDelete}
              className="p-2 rounded-xl text-slate-400 dark:text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/15 cursor-pointer"
              aria-label="Hapus item"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}
