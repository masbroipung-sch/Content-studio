import React, { useEffect, useMemo, useState } from 'react';
import { ChevronDown, Compass, RotateCcw, Wand2 } from 'lucide-react';
import { GlassSelect } from './GlassSelect';
import { useWorkspace } from '../context/WorkspaceContext';
import {
  CURIOSITY_LIBRARY_IDENTITY,
  CURIOSITY_PILLARS,
  getCuriosityTopicProductionStatus,
  loadCustomCuriosityTopics,
  type CuriosityPillar,
  type CuriosityPillarId,
  type CuriosityResearchSelection,
  type CuriosityTopicProductionStatus,
} from '../data/curiosityContentLibrary';

interface CuriosityResearchContextPanelProps {
  selection: CuriosityResearchSelection | null;
  onChange: (next: CuriosityResearchSelection | null) => void;
}

interface CuriosityTopicOption {
  value: string;
  label: string;
  pillarId: CuriosityPillarId;
  pillar: CuriosityPillar;
  subSectionTitle: string;
  topicTitle: string;
  status: CuriosityTopicProductionStatus;
  isUsed: boolean;
}

export function CuriosityResearchContextPanel({
  selection,
  onChange,
}: CuriosityResearchContextPanelProps) {
  const { user, analyses, plannerItems, scripts, ideas } = useWorkspace();
  const [expanded, setExpanded] = useState(true);
  const [selectedPillarId, setSelectedPillarId] = useState<CuriosityPillarId>(
    selection?.pillarId || CURIOSITY_PILLARS[0].id,
  );

  const customTopics = useMemo(() => loadCustomCuriosityTopics(user?.uid), [user?.uid]);

  const activePillar = useMemo(
    () => CURIOSITY_PILLARS.find((p) => p.id === selectedPillarId) || CURIOSITY_PILLARS[0],
    [selectedPillarId],
  );

  const allPillarTopics = useMemo(() => {
    const items: CuriosityTopicOption[] = [];
    for (const pillar of CURIOSITY_PILLARS) {
      for (const sub of pillar.subSections) {
        for (const topic of sub.topics) {
          const status = getCuriosityTopicProductionStatus(topic, {
            plannerItems,
            scripts,
            ideas,
            analyses,
          });
          items.push({
            value: `${sub.title}::${topic}`,
            label: `${topic} (${sub.title})`,
            pillarId: pillar.id,
            pillar,
            subSectionTitle: sub.title,
            topicTitle: topic,
            status,
            isUsed: status.isProduced,
          });
        }
      }

      const customForPillar = customTopics.filter((c) => c.pillarId === pillar.id);
      for (const c of customForPillar) {
        const subTitle = c.subSectionTitle || 'Topik Tambahan Saya';
        const status = getCuriosityTopicProductionStatus(c.topic, {
          plannerItems,
          scripts,
          ideas,
          analyses,
        });
        items.push({
          value: `${subTitle}::${c.topic}`,
          label: `${c.topic} (Topik Kustom)`,
          pillarId: pillar.id,
          pillar,
          subSectionTitle: subTitle,
          topicTitle: c.topic,
          status,
          isUsed: status.isProduced,
        });
      }
    }
    return items;
  }, [customTopics, plannerItems, scripts, ideas, analyses]);

  const activePillarTopics = useMemo(
    () => allPillarTopics.filter((item) => item.pillarId === activePillar.id),
    [allPillarTopics, activePillar.id],
  );

  const coverageStats = useMemo(() => {
    const totalLibrary = allPillarTopics.length;
    const usedLibrary = allPillarTopics.filter((t) => t.isUsed).length;
    const totalPillar = activePillarTopics.length;
    const usedPillar = activePillarTopics.filter((t) => t.isUsed).length;
    return {
      totalLibrary,
      usedLibrary,
      availableLibrary: totalLibrary - usedLibrary,
      totalPillar,
      usedPillar,
      availablePillar: totalPillar - usedPillar,
    };
  }, [allPillarTopics, activePillarTopics]);

  const currentTopicValue = useMemo(() => {
    if (!selection || selection.pillarId !== activePillar.id) return '';
    const found = activePillarTopics.find(
      (item) =>
        item.topicTitle === selection.topicTitle &&
        (!selection.subSectionTitle || item.subSectionTitle === selection.subSectionTitle),
    );
    return found?.value || '';
  }, [selection, activePillar.id, activePillarTopics]);

  // Clear selection automatically once the chosen topic is marked used/scheduled/published
  useEffect(() => {
    if (!selection) return;
    const matched = allPillarTopics.find(
      (item) =>
        item.pillarId === selection.pillarId &&
        item.topicTitle === selection.topicTitle &&
        (!selection.subSectionTitle || item.subSectionTitle === selection.subSectionTitle),
    );
    if (matched?.isUsed) {
      onChange(null);
    }
  }, [selection, allPillarTopics, onChange]);

  const buildSelection = (
    pillar: CuriosityPillar,
    subSectionTitle: string,
    topicTitle: string,
  ): CuriosityResearchSelection => ({
    pillarId: pillar.id,
    pillarLabel: `${pillar.code} – ${pillar.title}`,
    subSectionTitle,
    topicTitle,
    audience: CURIOSITY_LIBRARY_IDENTITY.audience,
    visualStyle: 'Visual edukatif / ilustrasi menarik (fleksibel sesuai format konten)',
    contentFormat: CURIOSITY_LIBRARY_IDENTITY.formatFocus,
  });

  const handlePillarChange = (pillarId: string) => {
    const typedId = pillarId as CuriosityPillarId;
    setSelectedPillarId(typedId);
    const nextTopic = allPillarTopics.find((t) => t.pillarId === typedId && !t.isUsed);
    if (nextTopic) {
      onChange(buildSelection(nextTopic.pillar, nextTopic.subSectionTitle, nextTopic.topicTitle));
    } else {
      onChange(null);
    }
  };

  const handleTopicChange = (val: string) => {
    if (!val) {
      onChange(null);
      return;
    }
    const matched = activePillarTopics.find((item) => item.value === val);
    if (!matched || matched.isUsed) return;
    onChange(buildSelection(activePillar, matched.subSectionTitle, matched.topicTitle));
  };

  const handlePickNextAvailable = () => {
    const inActivePillar = activePillarTopics.filter(
      (t) => !t.isUsed && t.topicTitle !== selection?.topicTitle,
    );
    const nextItem =
      inActivePillar[0] ||
      allPillarTopics.find((t) => !t.isUsed && t.topicTitle !== selection?.topicTitle) ||
      allPillarTopics.find((t) => !t.isUsed);

    if (!nextItem) {
      onChange(null);
      return;
    }
    setSelectedPillarId(nextItem.pillarId);
    onChange(buildSelection(nextItem.pillar, nextItem.subSectionTitle, nextItem.topicTitle));
  };

  return (
    <div className="glass-sky rounded-3xl overflow-hidden">
      <div className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          className="flex items-center gap-3 text-left cursor-pointer min-w-0 flex-1"
        >
          <div className="w-10 h-10 rounded-2xl bg-[#0F7682] hover:bg-[#0B606B] dark:bg-[#25A4B2] dark:hover:bg-[#3BB6C4] text-white ring-1 ring-white/40 flex items-center justify-center shrink-0">
            <Compass className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-bold text-sky-950 dark:text-sky-100">
                Materi &amp; Topik Curiosity
              </h3>
              <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 text-[10px] font-bold font-mono-num">
                {coverageStats.availableLibrary} Tersedia · {coverageStats.usedLibrary}/{coverageStats.totalLibrary} Terpakai
              </span>
            </div>
            <p className="text-[11px] text-sky-900/80 dark:text-sky-300/80 truncate mt-0.5">
              {selection
                ? `${selection.topicTitle} · Topik umum siap dieksplorasi bebas ke judul & ide konten`
                : 'Pilih topik materi umum yang menarik; bebas dieksplorasi menjadi berbagai judul & ide konten.'}
            </p>
          </div>
          <ChevronDown
            className={`w-4 h-4 text-sky-700 dark:text-sky-300 shrink-0 transition-transform ${
              expanded ? 'rotate-180' : ''
            }`}
          />
        </button>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {coverageStats.availableLibrary > 0 && (
            <button
              type="button"
              onClick={handlePickNextAvailable}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[34px] rounded-xl bg-[#0F7682] hover:bg-[#0B606B] text-white text-xs font-semibold shadow-xs cursor-pointer whitespace-nowrap"
            >
              <Wand2 className="w-3.5 h-3.5" />
              <span>Ambil Topik Tersedia</span>
            </button>
          )}
          {selection && (
            <button
              type="button"
              onClick={() => onChange(null)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[34px] rounded-xl glass-input text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Lepas</span>
            </button>
          )}
        </div>
      </div>

      {expanded && (
        <div className="px-5 pb-5 pt-3 border-t border-sky-200/60 dark:border-sky-800/50 space-y-4">
          {/* Material Selection (Pillar + Topic) */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-bold text-sky-950 dark:text-sky-200 mb-1.5">
                1. Pilar Materi
              </label>
              <GlassSelect
                value={selectedPillarId}
                onChange={handlePillarChange}
                options={CURIOSITY_PILLARS.map((p) => {
                  const pItems = allPillarTopics.filter((t) => t.pillarId === p.id);
                  const pAvail = pItems.filter((t) => !t.isUsed).length;
                  return {
                    value: p.id,
                    label: `${p.code} – ${p.title}`,
                    badgeText: `${pAvail}/${pItems.length} tersedia`,
                    badgeClass:
                      pAvail > 0
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        : 'bg-slate-200/80 dark:bg-slate-700/80 text-slate-600 dark:text-slate-300',
                  };
                })}
                ariaLabel="Pilih Pilar Materi Curiosity"
                menuMinWidth={320}
                className="w-full px-3.5 py-2.5 text-sm rounded-2xl"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-sky-950 dark:text-sky-200 mb-1.5">
                2. Topik Materi
              </label>
              <GlassSelect
                value={currentTopicValue}
                onChange={handleTopicChange}
                options={[
                  {
                    value: '',
                    label:
                      coverageStats.availablePillar === 0
                        ? 'Semua topik di pilar ini sudah tercover'
                        : 'Pilih topik materi...',
                  },
                  ...activePillarTopics.map((item) => ({
                    value: item.value,
                    label: item.label,
                    dotClass: item.isUsed
                      ? 'bg-slate-400 dark:bg-slate-500'
                      : 'bg-emerald-500',
                    badgeText: item.isUsed
                      ? `Tidak Tersedia · ${item.status.label}`
                      : 'Tersedia',
                    badgeClass: item.isUsed
                      ? 'bg-slate-200/85 dark:bg-slate-700/85 text-slate-600 dark:text-slate-300'
                      : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
                    disabled: item.isUsed,
                  })),
                ]}
                ariaLabel="Pilih Topik Materi Curiosity"
                menuMinWidth={360}
                className="w-full px-3.5 py-2.5 text-sm rounded-2xl"
              />
              <div className="flex flex-wrap items-center gap-3 mt-1.5 text-[11px] text-slate-600 dark:text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-500" />
                  <span>Tersedia ({coverageStats.availablePillar})</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-slate-400 dark:bg-slate-500" />
                  <span>Tidak Tersedia / sudah dipakai, terjadwal, terpublish ({coverageStats.usedPillar})</span>
                </span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
