import React, { useEffect, useMemo, useState } from 'react';
import { BookCopy, ChevronDown, RotateCcw, Wand2 } from 'lucide-react';
import { GlassSelect } from './GlassSelect';
import { useWorkspace } from '../context/WorkspaceContext';
import {
  ENGLISH_CONTEXT_PRESETS,
  ENGLISH_LIBRARY_IDENTITY,
  ENGLISH_PILLARS,
  getEnglishTopicProductionStatus,
  loadCustomEnglishTopics,
  type EnglishPillar,
  type EnglishResearchSelection,
  type EnglishTopicProductionStatus,
} from '../data/englishContentLibrary';

interface EnglishResearchContextPanelProps {
  selection: EnglishResearchSelection | null;
  onChange: (next: EnglishResearchSelection | null) => void;
}

interface TopicOptionItem {
  value: string;
  label: string;
  pillarId: EnglishPillar['id'];
  pillar: EnglishPillar;
  subSectionTitle: string;
  topicTitle: string;
  status: EnglishTopicProductionStatus;
  isUsed: boolean;
}

export function EnglishResearchContextPanel({
  selection,
  onChange,
}: EnglishResearchContextPanelProps) {
  const { user, analyses, plannerItems, scripts, ideas } = useWorkspace();
  const [expanded, setExpanded] = useState(true);
  const [selectedPillarId, setSelectedPillarId] = useState<EnglishPillar['id']>(
    selection?.pillarId || ENGLISH_PILLARS[0].id,
  );
  const [selectedContextId, setSelectedContextId] = useState<string>(
    selection?.contextId || ENGLISH_CONTEXT_PRESETS[0].id,
  );

  const customTopics = useMemo(() => loadCustomEnglishTopics(user?.uid), [user?.uid]);

  const activePillar = useMemo(
    () => ENGLISH_PILLARS.find((p) => p.id === selectedPillarId) || ENGLISH_PILLARS[0],
    [selectedPillarId],
  );

  const activeContext = useMemo(
    () =>
      ENGLISH_CONTEXT_PRESETS.find((c) => c.id === selectedContextId) ||
      ENGLISH_CONTEXT_PRESETS[0],
    [selectedContextId],
  );

  const allPillarTopics = useMemo(() => {
    const items: TopicOptionItem[] = [];
    for (const pillar of ENGLISH_PILLARS) {
      for (const sub of pillar.subSections) {
        for (const topic of sub.topics) {
          const status = getEnglishTopicProductionStatus(topic, {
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
        const status = getEnglishTopicProductionStatus(c.topic, {
          plannerItems,
          scripts,
          ideas,
          analyses,
        });
        items.push({
          value: `Topik Tambahan Saya::${c.topic}`,
          label: `${c.topic} (Topik Kustom)`,
          pillarId: pillar.id,
          pillar,
          subSectionTitle: 'Topik Tambahan Saya',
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
        item.subSectionTitle === selection.subSectionTitle,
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
        item.subSectionTitle === selection.subSectionTitle,
    );
    if (matched?.isUsed) {
      onChange(null);
    }
  }, [selection, allPillarTopics, onChange]);

  const buildSelection = (
    pillar: EnglishPillar,
    subSectionTitle: string,
    topicTitle: string,
    context: (typeof ENGLISH_CONTEXT_PRESETS)[number],
  ): EnglishResearchSelection => ({
    pillarId: pillar.id,
    pillarLabel: `${pillar.code} – ${pillar.title}`,
    subSectionTitle,
    topicTitle,
    contextId: context.id,
    contextLabel: context.label,
    contextDescription: context.description,
    audience: ENGLISH_LIBRARY_IDENTITY.audience,
    level: ENGLISH_LIBRARY_IDENTITY.level,
  });

  const handlePillarChange = (pillarId: string) => {
    const typedId = pillarId as EnglishPillar['id'];
    setSelectedPillarId(typedId);
    const nextTopic = allPillarTopics.find(
      (t) => t.pillarId === typedId && !t.isUsed,
    );
    if (nextTopic) {
      onChange(
        buildSelection(
          nextTopic.pillar,
          nextTopic.subSectionTitle,
          nextTopic.topicTitle,
          activeContext,
        ),
      );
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

    onChange(
      buildSelection(
        activePillar,
        matched.subSectionTitle,
        matched.topicTitle,
        activeContext,
      ),
    );
  };

  const handleContextClick = (ctx: (typeof ENGLISH_CONTEXT_PRESETS)[number]) => {
    setSelectedContextId(ctx.id);
    if (selection) {
      const pillar =
        ENGLISH_PILLARS.find((p) => p.id === selection.pillarId) || activePillar;
      onChange(
        buildSelection(pillar, selection.subSectionTitle, selection.topicTitle, ctx),
      );
    } else {
      const nextTopic = activePillarTopics.find((t) => !t.isUsed);
      if (nextTopic) {
        onChange(
          buildSelection(
            nextTopic.pillar,
            nextTopic.subSectionTitle,
            nextTopic.topicTitle,
            ctx,
          ),
        );
      }
    }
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
    onChange(
      buildSelection(
        nextItem.pillar,
        nextItem.subSectionTitle,
        nextItem.topicTitle,
        activeContext,
      ),
    );
  };

  return (
    <div className="glass-sky rounded-3xl overflow-hidden">
      <div className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          className="flex items-center gap-3 text-left cursor-pointer min-w-0 flex-1"
        >
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#38BDF8] via-[#3B82F6] to-[#6366F1] text-white shadow-md shadow-sky-500/25 ring-1 ring-white/40 flex items-center justify-center shrink-0">
            <BookCopy className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-bold text-sky-950 dark:text-sky-100">
                Materi &amp; Konteks English
              </h3>
              <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 text-[10px] font-bold font-mono-num">
                {coverageStats.availableLibrary} Tersedia · {coverageStats.usedLibrary}/{coverageStats.totalLibrary} Terpakai
              </span>
            </div>
            <p className="text-[11px] text-sky-900/80 dark:text-sky-300/80 truncate mt-0.5">
              {selection
                ? `${selection.topicTitle} · ${selection.contextLabel}`
                : 'Pilih materi tersedia dan konteks situasi untuk mengisi topik riset.'}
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
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0284C7] hover:bg-sky-700 text-white text-[11px] font-semibold shadow-xs cursor-pointer"
            >
              <Wand2 className="w-3 h-3" />
              <span>Ambil Topik Tersedia</span>
            </button>
          )}
          {selection && (
            <button
              type="button"
              onClick={() => onChange(null)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl glass-input text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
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
                options={ENGLISH_PILLARS.map((p) => {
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
                ariaLabel="Pilih Pilar Materi English"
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
                ariaLabel="Pilih Topik Materi English"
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

          {/* Context Presets */}
          <div>
            <label className="block text-xs font-bold text-sky-950 dark:text-sky-200 mb-2">
              3. Konteks Situasi
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {ENGLISH_CONTEXT_PRESETS.map((ctx) => {
                const isSelected =
                  (selection?.contextId || selectedContextId) === ctx.id && Boolean(selection);
                return (
                  <button
                    key={ctx.id}
                    type="button"
                    onClick={() => handleContextClick(ctx)}
                    className={`px-3 py-2 rounded-xl text-left cursor-pointer ${
                      isSelected
                        ? 'bg-sky-600 border border-sky-500 text-white shadow-xs hover:bg-sky-700 transition-colors duration-150'
                        : 'glass-input glass-option text-slate-800 dark:text-slate-200 hover:text-sky-950 dark:hover:text-white'
                    }`}
                  >
                    <p className="text-xs font-semibold leading-snug">{ctx.label}</p>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
