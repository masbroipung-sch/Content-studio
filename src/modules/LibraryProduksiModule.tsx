import React, { useMemo, useState } from 'react';
import {
  Download,
  ExternalLink,
  Search,
  Trash2,
} from 'lucide-react';
import { ContentStatusLabel } from '../components/ContentStatusLabel';
import { GlassSelect } from '../components/GlassSelect';
import {
  EditorialThumbnail,
  ScriptFolderIllustration,
  type EditorialThumbnailKind,
} from '../components/ModuleIllustrations';
import { useWorkspace } from '../context/WorkspaceContext';
import { getAudioBlobLocal, triggerWavDownload } from '../lib/audioCache';
import {
  formatPlannerDateLabel,
  getAnalysisContentStatus,
  getAudioContentStatus,
  getIdeaScheduleInfo,
  getPlannerProductionSummary,
  getPlannerStatusMeta,
  getScriptContentStatus,
  plannerStatusToTone,
  type ContentStatusTone,
} from '../lib/uploadAssistantHelpers';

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

  const tabs: { key: LibraryTab; label: string; count: number }[] = [
    { key: 'proyek', label: 'Semua Proyek', count: analyses.length + ideas.length },
    { key: 'analisis', label: 'Riset Tren', count: filteredAnalyses.length },
    { key: 'ide', label: 'Ide Video', count: filteredIdeas.length },
    { key: 'planner', label: 'Jadwal', count: filteredPlanner.length },
    { key: 'naskah', label: 'Naskah', count: filteredScripts.length },
    { key: 'audio', label: 'Suara AI', count: filteredAudios.length },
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
      <div className="rounded-2xl border border-[#D5E6E7] dark:border-[#253740] bg-white dark:bg-[#162126] p-4 sm:p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-[#45606A] dark:text-[#9FB4BC] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={globalSearchQuery}
              onChange={(e) => setGlobalSearchQuery(e.target.value)}
              placeholder="Cari judul analisis, ide, naskah, atau audio..."
              className="w-full pl-9 pr-4 py-2 text-sm rounded-lg border border-[#D5E6E7] dark:border-[#253740] bg-[#F5FAFA] dark:bg-[#1B282E] text-[#1B2B31] dark:text-[#EAF2F4] placeholder:text-[#45606A] dark:placeholder:text-[#98AEB6] focus:outline-none focus:ring-2 focus:ring-[#0F7682]/35 focus:border-[#0F7682]"
            />
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-[#45606A] dark:text-[#9FB4BC]">Urutkan:</span>
            <GlassSelect
              value={sortOrder}
              onChange={(v) => setSortOrder(v as 'terbaru' | 'judul')}
              options={[
                { value: 'terbaru', label: 'Terbaru Diperbarui' },
                { value: 'judul', label: 'Judul A–Z' },
              ]}
              ariaLabel="Urutkan arsip"
              menuMinWidth={190}
              className="px-3 py-1.5 text-xs font-medium rounded-lg"
            />
          </div>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 border-t border-[#D5E6E7] dark:border-[#253740] pt-3">
          {tabs.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`px-3 py-1.5 min-h-[34px] rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer border ${
                activeTab === tab.key
                  ? 'bg-[#0F7682] dark:bg-[#25A4B2] text-white border-[#0F7682] dark:border-[#25A4B2]'
                  : 'bg-[#F5FAFA] dark:bg-[#1B282E] text-[#45606A] dark:text-[#9FB4BC] border-[#D5E6E7] dark:border-[#253740] hover:text-[#1B2B31] dark:hover:text-[#EAF2F4]'
              }`}
            >
              {tab.label} <span className="font-mono-num opacity-80">({tab.count})</span>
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
                const anlStatus = getAnalysisContentStatus(
                  anl,
                  ideas,
                  plannerItems,
                  scripts,
                  audios,
                );

                return (
                  <div
                    key={anl.id}
                    className="rounded-2xl border border-[#D5E6E7] dark:border-[#253740] bg-white dark:bg-[#162126] p-5 space-y-4"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-start gap-3.5 min-w-0">
                        <EditorialThumbnail kind="riset" size="md" />
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                            <p className="text-xs font-medium text-[#45606A] dark:text-[#9FB4BC]">
                              {anl.curriculum} · Kelas {anl.gradeLevel} SD · {anl.subject}
                            </p>
                            <ContentStatusLabel label={anlStatus.label} tone={anlStatus.tone} />
                          </div>
                          <h3 className="text-base font-semibold text-[#1B2B31] dark:text-[#EAF2F4] leading-snug">{anl.title}</h3>
                        </div>
                      </div>

                      <div className="px-3 py-1.5 rounded-lg border border-[#D5E6E7] dark:border-[#253740] bg-[#F5FAFA] dark:bg-[#1B282E] flex items-center gap-2 text-xs font-mono-num text-[#45606A] dark:text-[#9FB4BC] shrink-0">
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
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-3 border-t border-[#D5E6E7] dark:border-[#253740]">
                        {linkedIdeas.map((idea) => {
                          const sc = scripts.find((s) => s.ideaId === idea.id);
                          const au = sc ? audios.find((a) => a.scriptId === sc.id) : undefined;
                          const info = getIdeaScheduleInfo(idea, plannerItems, scripts, audios);
                          return (
                            <div
                              key={idea.id}
                              className="rounded-xl border border-[#D5E6E7] dark:border-[#253740] bg-[#F5FAFA] dark:bg-[#1B282E] p-4 space-y-2"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <p className="text-sm font-semibold text-[#1B2B31] dark:text-[#EAF2F4]">
                                  {idea.title}
                                </p>
                                <ContentStatusLabel
                                  label={info.scheduleLabel}
                                  tone={info.statusTone}
                                  className="shrink-0"
                                />
                              </div>
                              <p className="text-xs text-[#45606A] dark:text-[#9FB4BC]">
                                {idea.format} · {info.hasScript ? 'Naskah siap' : 'Belum ada naskah'} ·{' '}
                                {info.hasAudio ? 'Suara AI siap' : 'Belum ada suara'}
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
                                  className="text-xs font-medium text-[#0F7682] dark:text-[#25A4B2] hover:underline cursor-pointer"
                                >
                                  {sc ? `Buka Naskah (v${sc.latestVersionNumber})` : 'Buat Naskah'}
                                </button>
                                {au && (
                                  <button
                                    type="button"
                                    onClick={() => setActiveModule('voice')}
                                    className="text-xs font-medium text-[#45606A] dark:text-[#9FB4BC] hover:text-[#1B2B31] dark:hover:text-[#EAF2F4] hover:underline cursor-pointer"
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
                      <div className="pt-3 border-t border-[#D5E6E7] dark:border-[#253740] flex items-center justify-between gap-3">
                        <p className="text-xs text-[#45606A] dark:text-[#9FB4BC]">
                          Belum ada ide yang diturunkan dari riset ini.
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedAnalysisForIdeas(anl);
                            setActiveModule('bank-ide');
                          }}
                          className="text-xs font-medium text-[#0F7682] dark:text-[#25A4B2] hover:underline cursor-pointer whitespace-nowrap"
                        >
                          Buat Ide Sekarang →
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
          items={filteredAnalyses.map((a) => {
            const st = getAnalysisContentStatus(a, ideas, plannerItems, scripts, audios);
            return {
              id: a.id,
              thumbKind: 'riset',
              title: a.title,
              statusLabel: st.label,
              statusTone: st.tone,
              meta: `${a.curriculum} · ${a.subject} · ${st.detail}`,
              onOpen: () => {
                setSelectedAnalysisForIdeas(a);
                setActiveModule('bank-ide');
              },
              openLabel: st.ideaCount > 0 ? 'Lihat / Tambah Ide' : 'Buat Ide',
              onDelete: () =>
                requestDeleteConfirm({
                  title: 'Hapus Hasil Riset?',
                  itemName: a.title,
                  onConfirm: () => deleteAnalysis(a.id),
                }),
            };
          })}
        />
      )}

      {activeTab === 'ide' && (
        <AssetList
          empty={filteredIdeas.length === 0}
          items={filteredIdeas.map((i) => {
            const info = getIdeaScheduleInfo(i, plannerItems, scripts, audios);
            return {
              id: i.id,
              thumbKind: 'ide',
              title: i.title,
              statusLabel: info.scheduleLabel,
              statusTone: info.statusTone,
              meta: `${i.format} · ${i.estimatedDuration} · ${i.mainTopic}`,
              onOpen: () => {
                if (i.status === 'draft') {
                  void updateIdea(i.id, { status: 'in_production' });
                }
                setSelectedIdeaForScript(i);
                setActiveModule('naskah');
              },
              openLabel: info.hasScript ? 'Buka Naskah' : 'Tulis Naskah',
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
          items={filteredPlanner.map((p) => {
            const meta = getPlannerStatusMeta(p.status);
            const prod = getPlannerProductionSummary(p, scripts, audios);
            return {
              id: p.id,
              thumbKind: 'jadwal',
              title: p.title,
              statusLabel: `${meta.label} · ${formatPlannerDateLabel(p.scheduledDate, 'Belum bertanggal')}`,
              statusTone: plannerStatusToTone(p.status),
              meta: `${p.format} · ${prod.label} · Batas: ${formatPlannerDateLabel(p.deadlineDate, 'Belum ada batas')}`,
              onOpen: () => setActiveModule('planner'),
              openLabel: 'Buka Planner',
              onDelete: () =>
                requestDeleteConfirm({
                  title: 'Hapus Jadwal Upload?',
                  itemName: p.title,
                  onConfirm: () => deletePlannerItem(p.id),
                }),
            };
          })}
        />
      )}

      {activeTab === 'naskah' && (
        <AssetList
          empty={filteredScripts.length === 0}
          items={filteredScripts.map((s) => {
            const st = getScriptContentStatus(s, plannerItems, audios);
            return {
              id: s.id,
              thumbKind: 'naskah',
              title: s.title,
              statusLabel: st.label,
              statusTone: st.tone,
              meta: `${s.platform} · Versi ${s.latestVersionNumber} · ${s.duration}`,
              onOpen: () => {
                setSelectedScriptToEdit(s);
                setActiveModule('naskah');
              },
              openLabel: 'Edit Naskah',
              secondaryAction: () => {
                setSelectedScriptForVoice(s);
                setActiveModule('voice');
              },
              secondaryLabel: st.hasAudio ? 'Suara AI siap' : 'Buat Suara AI',
              onDelete: () =>
                requestDeleteConfirm({
                  title: 'Hapus Naskah Konten?',
                  itemName: s.title,
                  onConfirm: () => deleteScript(s.id),
                }),
            };
          })}
        />
      )}

      {activeTab === 'audio' && (
        <AssetList
          empty={filteredAudios.length === 0}
          items={filteredAudios.map((au) => {
            const st = getAudioContentStatus(au, plannerItems, scripts);
            return {
              id: au.id,
              thumbKind: 'audio',
              title: au.title,
              statusLabel: st.label,
              statusTone: st.tone,
              meta: `${au.voiceName} · ${au.durationSec} detik · ${au.language}`,
              onOpen: () => void handleDownloadAudio(au.id, au.title, au.storageUrl),
              openLabel: 'Unduh WAV',
              openIcon: <Download className="w-3.5 h-3.5" />,
              onDelete: () =>
                requestDeleteConfirm({
                  title: 'Hapus Rekaman Suara?',
                  itemName: au.title,
                  onConfirm: () => deleteAudioAsset(au.id),
                }),
            };
          })}
        />
      )}
    </div>
  );
}

function EmptyLibrary() {
  return (
    <div className="rounded-2xl border border-[#D5E6E7] dark:border-[#253740] bg-white dark:bg-[#162126] p-12 text-center flex flex-col items-center">
      <ScriptFolderIllustration className="w-16 h-16 mb-3" />
      <h3 className="text-base font-semibold text-[#1B2B31] dark:text-[#EAF2F4] mb-1">
        Belum ada aset yang sesuai
      </h3>
      <p className="text-xs text-[#45606A] dark:text-[#9FB4BC] max-w-sm">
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
    thumbKind: EditorialThumbnailKind;
    title: string;
    statusLabel: string;
    statusTone: ContentStatusTone;
    meta: string;
    onOpen: () => void;
    openLabel: string;
    openIcon?: React.ReactNode;
    secondaryAction?: () => void;
    secondaryLabel?: string;
    onDelete: () => void;
  }[];
}) {
  if (empty) return <EmptyLibrary />;

  return (
    <div className="rounded-2xl border border-[#D5E6E7] dark:border-[#253740] bg-white dark:bg-[#162126] divide-y divide-[#D5E6E7] dark:divide-[#253740] overflow-hidden">
      {items.map((item) => (
        <div
          key={item.id}
          className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#F5FAFA] dark:hover:bg-[#1B282E] transition-colors"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <EditorialThumbnail kind={item.thumbKind} size="sm" />
            <div className="min-w-0 space-y-0.5">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                <p className="text-sm font-semibold text-[#1B2B31] dark:text-[#EAF2F4] truncate">{item.title}</p>
                <ContentStatusLabel label={item.statusLabel} tone={item.statusTone} />
              </div>
              <p className="text-xs text-[#45606A] dark:text-[#9FB4BC] truncate">{item.meta}</p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {item.secondaryAction && (
              <button
                type="button"
                onClick={item.secondaryAction}
                className="px-3 py-1.5 rounded-lg border border-[#D5E6E7] dark:border-[#253740] bg-[#F5FAFA] dark:bg-[#1B282E] text-[#1B2B31] dark:text-[#EAF2F4] hover:bg-[#E2EFF0] dark:hover:bg-[#253740] text-xs font-medium cursor-pointer whitespace-nowrap transition-colors"
              >
                {item.secondaryLabel}
              </button>
            )}
            <button
              type="button"
              onClick={item.onOpen}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0F7682] hover:bg-[#0B606B] dark:bg-[#25A4B2] dark:hover:bg-[#3BB6C4] text-white text-xs font-medium cursor-pointer whitespace-nowrap transition-colors"
            >
              {item.openIcon || <ExternalLink className="w-3.5 h-3.5" />}
              <span>{item.openLabel}</span>
            </button>
            <button
              type="button"
              onClick={item.onDelete}
              className="p-2 rounded-lg text-[#45606A] dark:text-[#9FB4BC] hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/15 cursor-pointer transition-colors"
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
