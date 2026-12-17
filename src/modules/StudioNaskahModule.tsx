import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronDown,
  Copy,
  FileText,
  History,
  Loader2,
  Mic,
  RefreshCw,
  Save,
  Trash2,
  Wand2,
} from 'lucide-react';
import { GlassCombobox, GlassSelect } from '../components/GlassSelect';
import { useWorkspace } from '../context/WorkspaceContext';
import { callProtectedApi } from '../lib/apiClient';
import { getIdeaScheduleInfo } from '../lib/uploadAssistantHelpers';
import type { ScriptProject, ScriptVersion, ShortTitleSuggestion } from '../types';

type EditorTab = 'narration' | 'prompt';

const DURATION_PRESETS = [
  '15 detik',
  '30 detik',
  '45 detik',
  '60 detik',
  '90 detik',
  '1 menit',
  '2 menit',
  '3 menit',
  '5 menit',
  '10 menit',
];

export function StudioNaskahModule() {
  const {
    workspace,
    ideas,
    plannerItems,
    scripts,
    selectedIdeaForScript,
    setSelectedIdeaForScript,
    selectedEnglishTopicForScript,
    setSelectedEnglishTopicForScript,
    selectedScriptToEdit,
    setSelectedScriptToEdit,
    setSelectedScriptForVoice,
    setActiveModule,
    saveScript,
    saveScriptVersion,
    loadScriptVersions,
    deleteScript,
    updateIdea,
    requestDeleteConfirm,
  } = useWorkspace();

  const [editingScriptId, setEditingScriptId] = useState<string | null>(null);
  const [ideaId, setIdeaId] = useState('');
  const [analysisId, setAnalysisId] = useState('');
  const [plannerId, setPlannerId] = useState('');

  const [title, setTitle] = useState('');
  const [ideaMainTopic, setIdeaMainTopic] = useState('');
  const [ideaFormat, setIdeaFormat] = useState('');
  const [ideaHook, setIdeaHook] = useState('');
  const [ideaAngle, setIdeaAngle] = useState('');
  const [ideaSummary, setIdeaSummary] = useState('');
  const [targetAudience, setTargetAudience] = useState('Penonton Edukasi & Pelajar Indonesia');
  const [platform, setPlatform] = useState('YouTube Shorts / Reels / TikTok');
  const [duration, setDuration] = useState('1 menit');
  const [languageStyle, setLanguageStyle] = useState('Ramah, santai, ceria, dan mudah dipahami');
  const [narratorCharacter, setNarratorCharacter] = useState('Pendidik yang hangat dan komunikatif');
  const [deliveryStyle, setDeliveryStyle] = useState('Bercerita interaktif dengan pertanyaan pemantik');
  const [keyMessage, setKeyMessage] = useState('');

  const [showStyleOptions, setShowStyleOptions] = useState(false);
  const [activeTab, setActiveTab] = useState<EditorTab>('narration');

  const [generatedPrompt, setGeneratedPrompt] = useState('');
  const [narrationText, setNarrationText] = useState('');
  const [visualDirections, setVisualDirections] = useState('');
  const [latestVersionNumber, setLatestVersionNumber] = useState(1);
  const [versions, setVersions] = useState<ScriptVersion[]>([]);

  const [loadingPrompt, setLoadingPrompt] = useState(false);
  const [loadingNarration, setLoadingNarration] = useState(false);
  const [loadingShortTitles, setLoadingShortTitles] = useState(false);
  const [hookStyle, setHookStyle] = useState('Semua Variasi Hook');
  const [shortTitleSuggestions, setShortTitleSuggestions] = useState<ShortTitleSuggestion[]>([]);
  const [retryStatus, setRetryStatus] = useState('');
  const [lastFailedAction, setLastFailedAction] = useState<'prompt' | 'narration' | null>(null);
  const [saving, setSaving] = useState(false);
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  const aiLockRef = useRef(false);
  const titleLockRef = useRef(false);

  const loadIntoEditor = async (script: ScriptProject) => {
    setEditingScriptId(script.id);
    setIdeaId(script.ideaId);
    setAnalysisId(script.analysisId);
    setPlannerId(script.plannerId);
    setTitle(script.title);
    const linkedIdea = ideas.find((i) => i.id === script.ideaId);
    setIdeaMainTopic(linkedIdea?.mainTopic || '');
    setIdeaFormat(linkedIdea?.format || '');
    setIdeaHook(linkedIdea?.hook || '');
    setIdeaAngle(linkedIdea?.angle || '');
    setIdeaSummary(linkedIdea?.summary || '');
    setTargetAudience(script.targetAudience);
    setPlatform(script.platform);
    setDuration(script.duration || '1 menit');
    setLanguageStyle(script.languageStyle);
    setNarratorCharacter(script.narratorCharacter);
    setDeliveryStyle(script.deliveryStyle);
    setKeyMessage(script.keyMessage);
    setGeneratedPrompt(script.generatedPrompt);
    setNarrationText(script.narrationText);
    setVisualDirections(script.visualDirections);
    setLatestVersionNumber(script.latestVersionNumber || 1);
    setShortTitleSuggestions([]);
    setStatusMessage('');
    setErrorMessage('');
    try {
      const vers = await loadScriptVersions(script.id);
      setVersions(vers);
    } catch {
      setVersions([]);
    }
  };

  useEffect(() => {
    if (selectedIdeaForScript) {
      const existingScript = scripts.find((s) => s.ideaId === selectedIdeaForScript.id);
      if (existingScript) {
        void loadIntoEditor(existingScript);
        setStatusMessage(
          `Naskah untuk ide "${selectedIdeaForScript.title}" sudah ada dan dimuat ke editor.`,
        );
      } else {
        setEditingScriptId(null);
        setIdeaId(selectedIdeaForScript.id);
        setAnalysisId(selectedIdeaForScript.analysisId);
        const linkedPlan = plannerItems.find((p) => p.ideaId === selectedIdeaForScript.id);
        setPlannerId(linkedPlan?.id || '');
        setTitle(selectedIdeaForScript.title);
        setIdeaMainTopic(selectedIdeaForScript.mainTopic || '');
        setIdeaFormat(selectedIdeaForScript.format || '');
        setIdeaHook(selectedIdeaForScript.hook || '');
        setIdeaAngle(selectedIdeaForScript.angle || '');
        setIdeaSummary(selectedIdeaForScript.summary || '');
        setTargetAudience(selectedIdeaForScript.targetAudience);
        setDuration(selectedIdeaForScript.estimatedDuration || '1 menit');
        setKeyMessage(selectedIdeaForScript.keyMessage);
        setVisualDirections(selectedIdeaForScript.visualSuggestions);
        setGeneratedPrompt('');
        setNarrationText('');
        setVersions([]);
        setShortTitleSuggestions([]);
        if (selectedIdeaForScript.status === 'draft') {
          void updateIdea(selectedIdeaForScript.id, { status: 'in_production' });
        }
        setStatusMessage(
          `Ide "${selectedIdeaForScript.title}" masuk ke Studio Naskah. Klik Buat Naskah Otomatis untuk menulis sesuai ide ini.`,
        );
      }
      setErrorMessage('');
      setSelectedIdeaForScript(null);
    }
  }, [selectedIdeaForScript, plannerItems, scripts, setSelectedIdeaForScript, updateIdea]);

  useEffect(() => {
    if (selectedEnglishTopicForScript) {
      const handoff = selectedEnglishTopicForScript;
      setEditingScriptId(null);
      setIdeaId('');
      setAnalysisId('');
      const linkedPlan = plannerItems.find(
        (p) => p.title.trim().toLowerCase() === handoff.topicTitle.trim().toLowerCase(),
      );
      setPlannerId(linkedPlan?.id || '');
      setTitle(handoff.topicTitle);
      setIdeaMainTopic(handoff.topicTitle);
      setIdeaFormat('Percakapan Praktis & Edukasi Anak');
      setIdeaHook('');
      setIdeaAngle('');
      setIdeaSummary('');
      setTargetAudience('Anak Indonesia usia 8–12 tahun (Kelas 3–6 SD, Beginner–Elementary)');
      setLanguageStyle('Bilingual Indonesia–Inggris, kalimat pendek, natural, komunikatif');
      setNarratorCharacter('Kakak / Pendidik Bahasa Inggris yang ramah dan ceria');
      setDeliveryStyle('Situasi nyata sehari-hari + arti bahasa Indonesia + percakapan + ajak ulang & kuis singkat');
      setKeyMessage(
        `Membantu anak memahami, mengucapkan, dan memakai topik "${handoff.topicTitle}" (${handoff.pillarLabel} · ${handoff.subSectionTitle}) dalam kehidupan sehari-hari.`,
      );
      setDuration('1 menit');
      setGeneratedPrompt('');
      setNarrationText('');
      setVisualDirections('');
      setVersions([]);
      setShortTitleSuggestions([]);
      setErrorMessage('');
      setStatusMessage(
        `Topik "${handoff.topicTitle}" masuk ke Studio Naskah. Klik Buat Naskah Otomatis untuk menulis naskah.`,
      );
      setSelectedEnglishTopicForScript(null);
    }
  }, [selectedEnglishTopicForScript, plannerItems, setSelectedEnglishTopicForScript]);

  useEffect(() => {
    if (selectedScriptToEdit) {
      void loadIntoEditor(selectedScriptToEdit);
      setSelectedScriptToEdit(null);
    }
  }, [selectedScriptToEdit, setSelectedScriptToEdit]);

  const handleSelectIdea = (id: string) => {
    setIdeaId(id);
    const found = ideas.find((i) => i.id === id);
    if (found) {
      const existingScript = scripts.find((s) => s.ideaId === found.id);
      if (existingScript) {
        void loadIntoEditor(existingScript);
        setStatusMessage(`Naskah yang tersimpan untuk ide "${found.title}" dimuat ke editor.`);
        return;
      }
      setEditingScriptId(null);
      setAnalysisId(found.analysisId);
      const linkedPlan = plannerItems.find((p) => p.ideaId === found.id);
      setPlannerId(linkedPlan?.id || '');
      setTitle(found.title);
      setIdeaMainTopic(found.mainTopic || '');
      setIdeaFormat(found.format || '');
      setIdeaHook(found.hook || '');
      setIdeaAngle(found.angle || '');
      setIdeaSummary(found.summary || '');
      setTargetAudience(found.targetAudience);
      setDuration(found.estimatedDuration || '1 menit');
      setKeyMessage(found.keyMessage);
      setVisualDirections(found.visualSuggestions);
      if (found.status === 'draft') {
        void updateIdea(found.id, { status: 'in_production' });
      }
      setShortTitleSuggestions([]);
      setStatusMessage(`Konteks ide "${found.title}" siap digunakan untuk menulis naskah.`);
    } else {
      setIdeaMainTopic('');
      setIdeaFormat('');
      setIdeaHook('');
      setIdeaAngle('');
      setIdeaSummary('');
      setShortTitleSuggestions([]);
    }
  };

  const handleSuggestShortTitles = async () => {
    if (titleLockRef.current || loadingShortTitles) return;
    const topicSource = ideaMainTopic.trim() || title.trim() || keyMessage.trim();
    if (!topicSource) {
      setErrorMessage('Isi judul atau pesan utama dulu agar AI bisa membuatkan pilihan judul menarik.');
      return;
    }
    titleLockRef.current = true;
    setLoadingShortTitles(true);
    setErrorMessage('');
    try {
      const res = await callProtectedApi<{ titles: ShortTitleSuggestion[] }>(
        '/api/ai/short-titles',
        {
          topic: ideaMainTopic.trim() || title.trim() || keyMessage.trim(),
          currentTitle: title.trim(),
          keyMessage: keyMessage.trim(),
          hook: ideaHook.trim(),
          angle: ideaAngle.trim(),
          summary: ideaSummary.trim(),
          targetAudience: targetAudience.trim(),
          platform,
          hookStyle,
          model: workspace?.aiModelText || 'gemini-4-hydrogen',
        },
        {
          onStatus: (msg) => setRetryStatus(msg),
        },
      );
      setShortTitleSuggestions(res.titles || []);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Gagal membuat saran judul singkat.',
      );
    } finally {
      titleLockRef.current = false;
      setLoadingShortTitles(false);
      setRetryStatus('');
    }
  };

  const handleGeneratePrompt = async () => {
    if (aiLockRef.current || loadingPrompt || loadingNarration) return;
    if (!title.trim()) {
      setErrorMessage('Isi judul video terlebih dahulu.');
      setLastFailedAction(null);
      return;
    }
    aiLockRef.current = true;
    setErrorMessage('');
    setStatusMessage('');
    setLastFailedAction(null);
    setRetryStatus('Sedang membuat prompt AI...');
    setLoadingPrompt(true);
    const linkedIdea = ideas.find((i) => i.id === ideaId);
    const resolvedTopic = ideaMainTopic.trim() || linkedIdea?.mainTopic || '';
    const resolvedFormat = ideaFormat.trim() || linkedIdea?.format || '';
    const resolvedHook = ideaHook.trim() || linkedIdea?.hook || '';
    const resolvedAngle = ideaAngle.trim() || linkedIdea?.angle || '';
    const resolvedSummary = ideaSummary.trim() || linkedIdea?.summary || '';

    try {
      const res = await callProtectedApi<{ generatedPrompt: string }>(
        '/api/ai/generate-script',
        {
          mode: 'prompt',
          title: title.trim(),
          ideaMainTopic: resolvedTopic,
          ideaFormat: resolvedFormat,
          ideaHook: resolvedHook,
          ideaAngle: resolvedAngle,
          ideaSummary: resolvedSummary,
          targetAudience,
          platform,
          duration,
          languageStyle,
          narratorCharacter,
          deliveryStyle,
          keyMessage,
          model: workspace?.aiModelText || 'gemini-4-hydrogen',
        },
        {
          onStatus: (msg) => setRetryStatus(msg),
        },
      );
      setGeneratedPrompt(res.generatedPrompt || '');
      setActiveTab('prompt');
      setStatusMessage('Prompt AI selesai dibuat sesuai ide terpilih. Anda bisa mengedit atau menyalinnya.');
    } catch (err) {
      setLastFailedAction('prompt');
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'AI sementara tidak tersedia. Silakan coba kembali.',
      );
    } finally {
      aiLockRef.current = false;
      setLoadingPrompt(false);
      setRetryStatus('');
    }
  };

  const handleGenerateNarration = async () => {
    if (aiLockRef.current || loadingPrompt || loadingNarration) return;
    if (!title.trim()) {
      setErrorMessage('Isi judul video terlebih dahulu.');
      setLastFailedAction(null);
      return;
    }
    aiLockRef.current = true;
    setErrorMessage('');
    setStatusMessage('');
    setLastFailedAction(null);
    setRetryStatus('Sedang menulis naskah video sesuai ide Anda...');
    setLoadingNarration(true);
    const linkedIdea = ideas.find((i) => i.id === ideaId);
    const resolvedTopic = ideaMainTopic.trim() || linkedIdea?.mainTopic || '';
    const resolvedFormat = ideaFormat.trim() || linkedIdea?.format || '';
    const resolvedHook = ideaHook.trim() || linkedIdea?.hook || '';
    const resolvedAngle = ideaAngle.trim() || linkedIdea?.angle || '';
    const resolvedSummary = ideaSummary.trim() || linkedIdea?.summary || '';

    try {
      const res = await callProtectedApi<{
        narrationText: string;
        visualDirections: string;
      }>(
        '/api/ai/generate-script',
        {
          mode: 'narration',
          title: title.trim(),
          ideaMainTopic: resolvedTopic,
          ideaFormat: resolvedFormat,
          ideaHook: resolvedHook,
          ideaAngle: resolvedAngle,
          ideaSummary: resolvedSummary,
          targetAudience,
          platform,
          duration,
          languageStyle,
          narratorCharacter,
          deliveryStyle,
          keyMessage,
          model: workspace?.aiModelText || 'gemini-4-hydrogen',
        },
        {
          onStatus: (msg) => setRetryStatus(msg),
        },
      );
      setNarrationText(res.narrationText || '');
      setVisualDirections(res.visualDirections || '');
      setActiveTab('narration');
      setStatusMessage('Naskah siap baca berhasil dibuat sesuai ide Anda!');
    } catch (err) {
      setLastFailedAction('narration');
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'AI sementara tidak tersedia. Silakan coba kembali.',
      );
    } finally {
      aiLockRef.current = false;
      setLoadingNarration(false);
      setRetryStatus('');
    }
  };

  const handleSaveProjectAndVersion = async (asNewVersion = false) => {
    if (!title.trim()) {
      setErrorMessage('Judul video tidak boleh kosong sebelum disimpan.');
      return null;
    }
    setSaving(true);
    setErrorMessage('');
    try {
      const nextVersion = editingScriptId
        ? asNewVersion
          ? latestVersionNumber + 1
          : latestVersionNumber
        : 1;

      const saved = await saveScript(
        {
          ideaId,
          analysisId,
          plannerId,
          title: title.trim(),
          targetAudience,
          platform,
          duration,
          languageStyle,
          narratorCharacter,
          deliveryStyle,
          keyMessage,
          generatedPrompt,
          narrationText,
          visualDirections,
          latestVersionNumber: nextVersion,
        },
        editingScriptId || undefined,
      );

      if (!editingScriptId || asNewVersion) {
        const ver = await saveScriptVersion(saved.id, {
          versionNumber: nextVersion,
          label: `Versi ${nextVersion} (${new Date().toLocaleDateString('id-ID')})`,
          narrationText,
          visualDirections,
          generatedPrompt,
        });
        setVersions((prev) => [ver, ...prev]);
      }

      setEditingScriptId(saved.id);
      setLatestVersionNumber(nextVersion);
      setStatusMessage(
        asNewVersion
          ? `Versi baru (v${nextVersion}) berhasil disimpan.`
          : 'Naskah berhasil disimpan.',
      );
      return saved;
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Gagal menyimpan naskah.');
      return null;
    } finally {
      setSaving(false);
    }
  };

  const handleSendToVoiceStudio = async () => {
    let targetScript: ScriptProject | null = null;
    if (editingScriptId) {
      targetScript = await handleSaveProjectAndVersion(false);
    } else if (title.trim() && narrationText.trim()) {
      targetScript = await handleSaveProjectAndVersion(true);
    }

    const payload: ScriptProject = targetScript || {
      id: editingScriptId || '',
      ownerId: '',
      ideaId,
      analysisId,
      plannerId,
      title: title || 'Narasi Baru',
      targetAudience,
      platform,
      duration,
      languageStyle,
      narratorCharacter,
      deliveryStyle,
      keyMessage,
      generatedPrompt,
      narrationText,
      visualDirections,
      latestVersionNumber,
    };

    setSelectedScriptForVoice(payload);
    setActiveModule('voice');
  };

  const handleCopyPrompt = async () => {
    if (!generatedPrompt) return;
    await navigator.clipboard.writeText(generatedPrompt);
    setCopiedPrompt(true);
    setTimeout(() => setCopiedPrompt(false), 1800);
  };

  const handleResetNew = () => {
    setEditingScriptId(null);
    setIdeaId('');
    setAnalysisId('');
    setPlannerId('');
    setTitle('');
    setIdeaMainTopic('');
    setIdeaFormat('');
    setIdeaHook('');
    setIdeaAngle('');
    setIdeaSummary('');
    setDuration('1 menit');
    setKeyMessage('');
    setTargetAudience('Penonton Edukasi & Pelajar Indonesia');
    setLanguageStyle('Ramah, santai, ceria, dan mudah dipahami');
    setNarratorCharacter('Pendidik yang hangat dan komunikatif');
    setDeliveryStyle('Bercerita interaktif dengan pertanyaan pemantik');
    setGeneratedPrompt('');
    setNarrationText('');
    setVisualDirections('');
    setLatestVersionNumber(1);
    setVersions([]);
    setShortTitleSuggestions([]);
    setStatusMessage('');
    setErrorMessage('');
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      {/* Left Form & Saved Scripts */}
      <div className="xl:col-span-5 space-y-6">
        <div className="glass-panel rounded-3xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-2xl bg-[#60A5FA] text-white shadow-md shadow-sky-500/20 flex items-center justify-center shrink-0">
                <FileText className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">Siapkan Info Video</h2>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  {editingScriptId ? `Mengedit Versi v${latestVersionNumber}` : 'Naskah Baru'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleResetNew}
              className="glass-sky px-3 py-1.5 rounded-xl text-xs font-semibold text-sky-900 dark:text-sky-200 hover:brightness-95 cursor-pointer"
            >
              + Naskah Baru
            </button>
          </div>

          <div className="glass-pink rounded-2xl p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <label className="block text-xs font-bold text-pink-950 dark:text-pink-200">
                Ambil dari Bank Ide
              </label>
              {ideaId && (
                <span className="text-[11px] font-bold text-pink-700 dark:text-pink-300">
                  {(() => {
                    const currentIdea = ideas.find((i) => i.id === ideaId);
                    return currentIdea
                      ? getIdeaScheduleInfo(currentIdea, plannerItems, scripts).scheduleLabel
                      : 'Belum Terjadwal';
                  })()}
                </span>
              )}
            </div>
            <GlassSelect
              value={ideaId}
              onChange={handleSelectIdea}
              options={[
                { value: '', label: '-- Atau ketik judul sendiri di bawah --' },
                ...ideas.map((idea) => {
                  const info = getIdeaScheduleInfo(idea, plannerItems, scripts);
                  return {
                    value: idea.id,
                    label: `${idea.title} · ${info.scheduleLabel}`,
                  };
                }),
              ]}
              ariaLabel="Ambil dari Bank Ide"
              className="w-full px-3.5 py-2.5 text-sm rounded-2xl"
            />
            {(ideaId || ideaHook || ideaAngle || ideaSummary) && (
              <div className="glass-input rounded-xl p-3 space-y-2 text-xs">
                <div>
                  <label className="block text-[11px] font-bold text-pink-900 dark:text-pink-200 mb-0.5">
                    Hook Pembuka (Wajib Masuk Awal Naskah)
                  </label>
                  <input
                    type="text"
                    value={ideaHook}
                    onChange={(e) => setIdeaHook(e.target.value)}
                    placeholder="Hook pembuka dari Bank Ide..."
                    className="w-full px-2.5 py-1.5 rounded-lg bg-white/80 dark:bg-slate-800/80 text-slate-900 dark:text-slate-100 text-xs focus:outline-none focus:ring-2 focus:ring-pink-300"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-pink-900 dark:text-pink-200 mb-0.5">
                    Sudut Pandang / Angle
                  </label>
                  <input
                    type="text"
                    value={ideaAngle}
                    onChange={(e) => setIdeaAngle(e.target.value)}
                    placeholder="Sudut pandang unik dari ide..."
                    className="w-full px-2.5 py-1.5 rounded-lg bg-white/80 dark:bg-slate-800/80 text-slate-900 dark:text-slate-100 text-xs focus:outline-none focus:ring-2 focus:ring-pink-300"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-pink-900 dark:text-pink-200 mb-0.5">
                    Ringkasan Alur Ide (Panduan Utama AI)
                  </label>
                  <textarea
                    rows={2}
                    value={ideaSummary}
                    onChange={(e) => setIdeaSummary(e.target.value)}
                    placeholder="Ringkasan alur cerita yang harus diikuti naskah..."
                    className="w-full px-2.5 py-1.5 rounded-lg bg-white/80 dark:bg-slate-800/80 text-slate-900 dark:text-slate-100 text-xs focus:outline-none focus:ring-2 focus:ring-pink-300"
                  />
                </div>
              </div>
            )}
          </div>

          <div className="glass-amber rounded-2xl p-3.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="block text-xs font-bold text-amber-950 dark:text-amber-200">
                Judul Video
              </label>
              <div className="flex items-center gap-1.5">
                <GlassSelect
                  value={hookStyle}
                  onChange={setHookStyle}
                  options={[
                    { value: 'Semua Variasi Hook', label: 'Semua Gaya Hook' },
                    { value: 'Curiosity Gap & Misteri', label: 'Bikin Penasaran' },
                    { value: 'Plot Twist & Kontra-Intuitif', label: 'Plot Twist' },
                    { value: 'Trik & Hack Cepat', label: 'Trik Cepat' },
                    { value: 'Mitos vs Fakta', label: 'Mitos vs Fakta' },
                    { value: 'POV & Tantangan Penonton', label: 'Tantangan' },
                  ]}
                  ariaLabel="Pilih gaya hook judul"
                  menuMinWidth={190}
                  className="px-2.5 py-1 rounded-xl text-[11px] font-semibold text-amber-950 dark:text-amber-200"
                />
                <button
                  type="button"
                  onClick={() => void handleSuggestShortTitles()}
                  disabled={loadingShortTitles}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#FCD34D] hover:bg-amber-400 disabled:opacity-60 text-slate-900 text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                >
                  {loadingShortTitles ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <Wand2 className="w-3 h-3" />
                  )}
                  <span>{shortTitleSuggestions.length > 0 ? 'Cari Judul Lain' : 'Bantu Cari Judul'}</span>
                </button>
              </div>
            </div>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Contoh: Kok Bisa Hujan Naik ke Langit?"
              className="glass-input w-full px-3.5 py-2.5 text-sm rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-400"
            />
            {shortTitleSuggestions.length > 0 && (
              <div className="pt-1 space-y-2">
                <p className="text-[11px] font-bold text-amber-950 dark:text-amber-200">
                  Klik salah satu pilihan judul menarik di bawah ini:
                </p>
                <div className="space-y-1.5 max-h-56 overflow-y-auto pr-0.5">
                  {shortTitleSuggestions.map((s, idx) => {
                    const isSelected = title === s.title;
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setTitle(s.title)}
                        className={`w-full p-2.5 rounded-xl text-left transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-slate-900 dark:bg-sky-600 text-white shadow-sm'
                            : 'glass-input text-slate-800 dark:text-slate-200 hover:bg-amber-50 dark:hover:bg-amber-950/40'
                        }`}
                      >
                        {s.hookType && (
                          <span
                            className={`inline-block text-[10px] font-bold uppercase tracking-wider mb-0.5 ${
                              isSelected ? 'text-amber-300' : 'text-amber-700 dark:text-amber-300'
                            }`}
                          >
                            {s.hookType}
                          </span>
                        )}
                        <p className="text-xs font-bold leading-snug">{s.title}</p>
                        <p
                          className={`text-[11px] mt-0.5 leading-snug ${
                            isSelected ? 'text-slate-300 dark:text-sky-100' : 'text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          {s.reason}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <div className="glass-violet rounded-2xl p-3.5 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-violet-950 dark:text-violet-200 mb-1">
                Mau Upload di Mana?
              </label>
              <GlassSelect
                value={platform}
                onChange={setPlatform}
                options={[
                  { value: 'YouTube Shorts / Reels / TikTok', label: 'TikTok / IG Reels / Shorts' },
                  { value: 'YouTube Edukasi', label: 'YouTube Panjang' },
                  { value: 'Video Pembelajaran Kelas / LMS', label: 'Video Materi Kelas' },
                ]}
                ariaLabel="Mau Upload di Mana"
                className="w-full px-3 py-2 text-sm rounded-2xl"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-violet-950 dark:text-violet-200 mb-1">
                Perkiraan Durasi
              </label>
              <GlassCombobox
                value={duration}
                onChange={setDuration}
                options={DURATION_PRESETS}
                placeholder="Contoh: 1 menit"
                ariaLabel="Perkiraan Durasi"
              />
            </div>
          </div>

          <div className="glass-emerald rounded-2xl p-3.5">
            <label className="block text-xs font-bold text-emerald-950 dark:text-emerald-200 mb-1">
              Pesan Utama yang Ingin Disampaikan
            </label>
            <textarea
              rows={2}
              value={keyMessage}
              onChange={(e) => setKeyMessage(e.target.value)}
              placeholder="Tulis singkat poin penting yang harus dipahami penonton..."
              className="glass-input w-full px-3.5 py-2 text-sm rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-400"
            />
          </div>

          {/* Collapsible Optional Style Settings */}
          <div className="glass-indigo rounded-2xl overflow-hidden">
            <button
              type="button"
              onClick={() => setShowStyleOptions((prev) => !prev)}
              className="w-full px-3.5 py-2.5 hover:bg-white/30 dark:hover:bg-slate-800/40 flex items-center justify-between text-xs font-bold text-indigo-950 dark:text-indigo-200 cursor-pointer"
            >
              <span>Atur Gaya Bicara & Penonton (Opsional)</span>
              <ChevronDown
                className={`w-4 h-4 text-indigo-700 dark:text-indigo-300 transition-transform ${
                  showStyleOptions ? 'rotate-180' : ''
                }`}
              />
            </button>
            {showStyleOptions && (
              <div className="p-3.5 grid grid-cols-1 sm:grid-cols-2 gap-3 border-t border-indigo-200/60 dark:border-indigo-800/50">
                <div>
                  <label className="block text-xs font-semibold text-indigo-950 dark:text-indigo-200 mb-1">
                    Penonton Utama
                  </label>
                  <input
                    type="text"
                    value={targetAudience}
                    onChange={(e) => setTargetAudience(e.target.value)}
                    className="glass-input w-full px-3 py-2 text-xs rounded-xl text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-indigo-950 dark:text-indigo-200 mb-1">
                    Gaya Bahasa
                  </label>
                  <input
                    type="text"
                    value={languageStyle}
                    onChange={(e) => setLanguageStyle(e.target.value)}
                    className="glass-input w-full px-3 py-2 text-xs rounded-xl text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-indigo-950 dark:text-indigo-200 mb-1">
                    Pembawa Acara / Narator
                  </label>
                  <input
                    type="text"
                    value={narratorCharacter}
                    onChange={(e) => setNarratorCharacter(e.target.value)}
                    className="glass-input w-full px-3 py-2 text-xs rounded-xl text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-indigo-950 dark:text-indigo-200 mb-1">
                    Cara Penyampaian
                  </label>
                  <input
                    type="text"
                    value={deliveryStyle}
                    onChange={(e) => setDeliveryStyle(e.target.value)}
                    className="glass-input w-full px-3 py-2 text-xs rounded-xl text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>
            )}
          </div>

          {(loadingPrompt || loadingNarration) && retryStatus && (
            <div className="glass-amber p-3 rounded-xl text-xs text-amber-950 dark:text-amber-200 flex items-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin shrink-0 text-amber-700 dark:text-amber-300" />
              <span>{retryStatus}</span>
            </div>
          )}

          {errorMessage && (
            <div className="glass-rose p-3.5 rounded-xl text-xs text-rose-800 dark:text-rose-300 space-y-2.5">
              <div className="flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{errorMessage}</span>
              </div>
              {lastFailedAction && (
                <button
                  type="button"
                  onClick={() =>
                    void (lastFailedAction === 'prompt'
                      ? handleGeneratePrompt()
                      : handleGenerateNarration())
                  }
                  disabled={loadingPrompt || loadingNarration}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Coba Lagi</span>
                </button>
              )}
            </div>
          )}
          {statusMessage && (
            <div className="glass-emerald p-3 rounded-xl text-xs text-emerald-900 dark:text-emerald-200">
              {statusMessage}
            </div>
          )}

          {/* Dual AI Action Buttons */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
            <button
              type="button"
              onClick={handleGenerateNarration}
              disabled={loadingPrompt || loadingNarration}
              className="inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[#60A5FA] hover:bg-sky-500 disabled:opacity-60 text-white text-xs font-semibold shadow-lg shadow-sky-500/20 cursor-pointer"
            >
              {loadingNarration ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Wand2 className="w-4 h-4 text-white" />
              )}
              <span>Buat Naskah Otomatis</span>
            </button>

            <button
              type="button"
              onClick={handleGeneratePrompt}
              disabled={loadingPrompt || loadingNarration}
              className="glass-violet inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl hover:brightness-95 disabled:opacity-60 text-xs font-semibold text-violet-950 dark:text-violet-200 cursor-pointer"
            >
              {loadingPrompt ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Wand2 className="w-4 h-4 text-violet-700 dark:text-violet-300" />
              )}
              <span>Buat Prompt AI</span>
            </button>
          </div>
        </div>

        {/* Saved Scripts List */}
        <div className="glass-panel rounded-3xl p-5">
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 mb-3">
            Naskah Tersimpan ({scripts.length})
          </h3>
          {scripts.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
              Belum ada naskah tersimpan.
            </p>
          ) : (
            <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
              {scripts.map((sc) => (
                <div
                  key={sc.id}
                  className={`p-3 rounded-2xl flex items-center justify-between gap-2 transition-all ${
                    editingScriptId === sc.id
                      ? 'glass-sky'
                      : 'glass-input hover:bg-sky-50/70 dark:hover:bg-sky-950/40'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => void loadIntoEditor(sc)}
                    className="min-w-0 flex-1 text-left cursor-pointer"
                  >
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">{sc.title}</p>
                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      {sc.platform} · v{sc.latestVersionNumber}
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      requestDeleteConfirm({
                        title: 'Hapus Naskah Konten?',
                        itemName: sc.title,
                        onConfirm: async () => {
                          await deleteScript(sc.id);
                          if (editingScriptId === sc.id) handleResetNew();
                        },
                      })
                    }
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                    aria-label="Hapus naskah"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Right Clean Tabbed Editor Workspace */}
      <div className="xl:col-span-7 space-y-5">
        <div className="glass-panel rounded-2xl p-2 flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex flex-wrap gap-1">
            <button
              type="button"
              onClick={() => setActiveTab('narration')}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap transition-all ${
                activeTab === 'narration'
                  ? 'bg-[#60A5FA] text-white shadow-sm'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-slate-800/70'
              }`}
            >
              Naskah &amp; Visual
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('prompt')}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap transition-all ${
                activeTab === 'prompt'
                  ? 'bg-[#A78BFA] text-white shadow-sm'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-slate-800/70'
              }`}
            >
              Prompt AI
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleSaveProjectAndVersion(true)}
              disabled={saving}
              className="glass-input inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl hover:bg-white dark:hover:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer whitespace-nowrap"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? 'Menyimpan...' : 'Simpan Naskah'}</span>
            </button>

            <button
              type="button"
              onClick={() => void handleSendToVoiceStudio()}
              disabled={!narrationText.trim()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#8B5CF6] hover:bg-violet-600 disabled:opacity-50 text-white text-xs font-semibold shadow-md shadow-violet-500/20 cursor-pointer whitespace-nowrap"
            >
              <Mic className="w-3.5 h-3.5" />
              <span>Lanjut: Buat Suara AI</span>
            </button>
          </div>
        </div>

        {activeTab === 'narration' && (
          <div className="glass-panel rounded-3xl p-6 space-y-5">
            <div className="glass-sky rounded-2xl p-4">
              <div className="flex items-center justify-between mb-2">
                <label className="text-xs font-bold text-sky-950 dark:text-sky-200">
                  Naskah Siap Baca (Khusus Untuk Diucapkan / Jadi Suara AI)
                </label>
                <span className="text-[11px] font-semibold text-sky-900 dark:text-sky-300 font-mono-num">
                  {narrationText.trim() ? narrationText.trim().split(/\s+/).length : 0} kata
                </span>
              </div>
              <textarea
                rows={11}
                value={narrationText}
                onChange={(e) => setNarrationText(e.target.value)}
                placeholder="Klik 'Buat Naskah Otomatis' di sebelah kiri untuk menghasilkan naskah lengkap yang siap dibaca..."
                className="glass-input w-full px-4 py-3 text-sm leading-relaxed rounded-2xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-400"
              />
            </div>

            <div className="glass-amber rounded-2xl p-4">
              <label className="block text-xs font-bold text-amber-950 dark:text-amber-200 mb-2">
                Saran Tampilan Gambar / Video (Catatan Pendukung)
              </label>
              <textarea
                rows={5}
                value={visualDirections}
                onChange={(e) => setVisualDirections(e.target.value)}
                placeholder="Ide gambar, teks di layar, atau adegan video akan muncul terpisah di sini..."
                className="glass-input w-full px-4 py-3 text-xs leading-relaxed rounded-2xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-400"
              />
            </div>

            {versions.length > 0 && (
              <div className="pt-4 border-t border-white/60 dark:border-white/10">
                <div className="flex items-center gap-2 mb-2.5">
                  <History className="w-4 h-4 text-sky-700 dark:text-sky-300" />
                  <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200">Riwayat Versi Tersimpan</h4>
                </div>
                <div className="flex flex-wrap gap-2">
                  {versions.map((ver) => (
                    <button
                      key={ver.id}
                      type="button"
                      onClick={() => {
                        setNarrationText(ver.narrationText);
                        setVisualDirections(ver.visualDirections);
                        setGeneratedPrompt(ver.generatedPrompt);
                        setStatusMessage(`Memulihkan ${ver.label}.`);
                      }}
                      className="glass-input px-3 py-1.5 rounded-xl hover:bg-sky-50 dark:hover:bg-sky-950/50 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      v{ver.versionNumber} · {ver.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === 'prompt' && (
          <div className="glass-panel rounded-3xl p-6 space-y-3">
            <div className="glass-violet rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-violet-950 dark:text-violet-200">
                    Prompt AI Siap Salin
                  </h3>
                  <p className="text-xs text-violet-900/80 dark:text-violet-300/80">
                    Bisa Anda edit atau salin untuk dipakai di aplikasi AI lainnya.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleCopyPrompt}
                  disabled={!generatedPrompt}
                  className="glass-input inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl hover:bg-white dark:hover:bg-slate-800 disabled:opacity-50 text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer"
                >
                  {copiedPrompt ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      <span>Tersalin</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Salin</span>
                    </>
                  )}
                </button>
              </div>
              <textarea
                rows={10}
                value={generatedPrompt}
                onChange={(e) => setGeneratedPrompt(e.target.value)}
                placeholder="Klik 'Buat Prompt AI' di sebelah kiri untuk membuat prompt otomatis..."
                className="glass-input w-full px-4 py-3 text-xs leading-relaxed rounded-2xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-violet-400"
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
