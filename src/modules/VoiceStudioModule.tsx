import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  Download,
  History,
  Loader2,
  MessageCircleHeart,
  Mic,
  Pause,
  Play,
  RefreshCw,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import { ContentStatusLabel } from '../components/ContentStatusLabel';
import { GlassSelect } from '../components/GlassSelect';
import { VoiceMicIllustration } from '../components/ModuleIllustrations';
import { useWorkspace } from '../context/WorkspaceContext';
import { callProtectedApi } from '../lib/apiClient';
import {
  base64ToWavBlob,
  getAudioBlobLocal,
  saveAudioBlobLocal,
  triggerWavDownload,
  uploadAudioToStorageIfAvailable,
} from '../lib/audioCache';
import {
  CONTENT_STATUS_TONES,
  getAudioContentStatus,
  getScriptContentStatus,
} from '../lib/uploadAssistantHelpers';
import type { AudioAsset } from '../types';

const GEMINI_VOICES = [
  { name: 'Kore', desc: 'Kore · Hangat, jelas, ramah untuk narasi pendidik' },
  { name: 'Puck', desc: 'Puck · Ceria, ekspresif, cocok untuk cerita anak' },
  { name: 'Zephyr', desc: 'Zephyr · Lembut, tenang, nyaman didengar' },
  { name: 'Charon', desc: 'Charon · Berwibawa, mantap untuk penjelasan' },
  { name: 'Fenrir', desc: 'Fenrir · Antusias, dinamis untuk fakta menarik' },
];

const LANGUAGES = [
  'Bahasa Indonesia',
  'Bahasa Inggris',
  'Bahasa Arab Dasar',
  'Campuran Indonesia - Inggris (Bilingual)',
];

const TTS_MODELS = [
  { id: 'gemini-3.8-flash-tts', label: 'Suara Ekspresif (Standar Terbaik)' },
  { id: 'gemini-3.8-flash-lite-tts', label: 'Suara Cepat & Ringan' },
];

const WAVEFORM_BARS = [
  24, 38, 56, 34, 68, 86, 52, 74, 92, 62, 44, 78, 96, 66, 48, 82, 58, 72,
  90, 54, 40, 76, 88, 60, 46, 80, 64, 94, 56, 42, 70, 50, 62, 36, 48, 28,
];

function formatClockSec(sec: number): string {
  const safe = Math.max(0, Math.floor(sec || 0));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function VoiceStudioModule() {
  const {
    user,
    workspace,
    plannerItems,
    scripts,
    audios,
    selectedScriptForVoice,
    setSelectedScriptForVoice,
    saveScript,
    saveAudioAsset,
    deleteAudioAsset,
    requestDeleteConfirm,
    setActiveModule,
  } = useWorkspace();

  const [selectedScriptId, setSelectedScriptId] = useState('');
  const [title, setTitle] = useState('');
  const [spokenText, setSpokenText] = useState('');

  const [model, setModel] = useState(workspace?.aiModelTts || 'gemini-3.8-flash-tts');
  const [language, setLanguage] = useState('Bahasa Indonesia');
  const [voiceName, setVoiceName] = useState(workspace?.defaultVoice || 'Kore');
  const [speakingStyle, setSpeakingStyle] = useState('Ramah, komunikatif, seperti guru SD yang sabar');
  const [intonation, setIntonation] = useState('Ekspresif dengan jeda alami antar kalimat');
  const [speakingRate, setSpeakingRate] = useState('Sedang (Normal)');
  const [emotion, setEmotion] = useState('Hangat dan antusias');
  const [showAdvancedVoice, setShowAdvancedVoice] = useState(false);
  const [showHistoryModal, setShowHistoryModal] = useState(false);

  const [generating, setGenerating] = useState(false);
  const [processStatus, setProcessStatus] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Active audio playback state
  const [activeBlob, setActiveBlob] = useState<Blob | null>(null);
  const [activeAudioUrl, setActiveAudioUrl] = useState<string>('');
  const [activeTitle, setActiveTitle] = useState('');
  const [activeDuration, setActiveDuration] = useState(0);
  const [activeSizeBytes, setActiveSizeBytes] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const speechLockRef = useRef(false);

  useEffect(() => {
    if (selectedScriptForVoice) {
      setSelectedScriptId(selectedScriptForVoice.id || '');
      setTitle(selectedScriptForVoice.title || 'Rekaman Suara Baru');
      setSpokenText(selectedScriptForVoice.narrationText || '');
      setSelectedScriptForVoice(null);
    }
  }, [selectedScriptForVoice, setSelectedScriptForVoice]);

  useEffect(() => {
    return () => {
      if (activeAudioUrl && activeAudioUrl.startsWith('blob:')) {
        URL.revokeObjectURL(activeAudioUrl);
      }
    };
  }, [activeAudioUrl]);

  const handleSelectScript = (id: string) => {
    setSelectedScriptId(id);
    const sc = scripts.find((s) => s.id === id);
    if (sc) {
      setTitle(sc.title);
      setSpokenText(sc.narrationText);
    }
  };

  const setPlayableBlob = (blob: Blob, itemTitle: string, duration: number, size: number) => {
    if (activeAudioUrl && activeAudioUrl.startsWith('blob:')) {
      URL.revokeObjectURL(activeAudioUrl);
    }
    const url = URL.createObjectURL(blob);
    setActiveBlob(blob);
    setActiveAudioUrl(url);
    setActiveTitle(itemTitle);
    setActiveDuration(duration);
    setActiveSizeBytes(size);
    setIsPlaying(false);
    setCurrentTime(0);
  };

  const handleGenerateSpeech = async () => {
    if (speechLockRef.current || generating) return;
    if (!spokenText.trim()) {
      setErrorMsg('Tulis atau pilih naskah terlebih dahulu sebelum membuat suara.');
      return;
    }

    speechLockRef.current = true;
    setErrorMsg('');
    setGenerating(true);

    try {
      // Perlindungan data: simpan perubahan naskah terkait sebelum proses Generate Speech
      const linkedScript = scripts.find((s) => s.id === selectedScriptId);
      if (linkedScript) {
        const nextTitle = title.trim() || linkedScript.title;
        const nextText = spokenText.trim();
        if (nextTitle !== linkedScript.title || nextText !== linkedScript.narrationText) {
          setProcessStatus('Menyimpan perubahan naskah terlebih dahulu...');
          await saveScript(
            {
              ideaId: linkedScript.ideaId,
              analysisId: linkedScript.analysisId,
              plannerId: linkedScript.plannerId,
              title: nextTitle,
              targetAudience: linkedScript.targetAudience,
              platform: linkedScript.platform,
              duration: linkedScript.duration,
              languageStyle: linkedScript.languageStyle,
              narratorCharacter: linkedScript.narratorCharacter,
              deliveryStyle: linkedScript.deliveryStyle,
              keyMessage: linkedScript.keyMessage,
              generatedPrompt: linkedScript.generatedPrompt,
              narrationText: nextText,
              visualDirections: linkedScript.visualDirections,
              latestVersionNumber: linkedScript.latestVersionNumber || 1,
            },
            linkedScript.id,
          );
        }
      }

      setProcessStatus('Sedang membuat rekaman suara AI...');

      const res = await callProtectedApi<{
        audioBase64: string;
        mimeType: string;
        durationSec: number;
        sizeBytes: number;
        modelUsed: string;
        voiceUsed: string;
      }>(
        '/api/ai/generate-speech',
        {
          text: spokenText,
          model,
          voiceName,
          language,
          speakingStyle,
          intonation,
          speakingRate,
          emotion,
        },
        {
          onStatus: (msg) => setProcessStatus(msg),
        },
      );

      const wavBlob = base64ToWavBlob(res.audioBase64, res.mimeType || 'audio/wav');
      const finalTitle = title.trim() || 'Rekaman Suara EduContent';
      setPlayableBlob(wavBlob, finalTitle, res.durationSec, res.sizeBytes);

      setProcessStatus('Menyimpan rekaman suara...');

      const tempId = `aud_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      await saveAudioBlobLocal(tempId, wavBlob);

      let storageUrl = '';
      let storagePath = '';
      if (user?.uid) {
        const uploaded = await uploadAudioToStorageIfAvailable(user.uid, tempId, wavBlob);
        storageUrl = uploaded.storageUrl;
        storagePath = uploaded.storagePath;
      }

      await saveAudioAsset(
        {
          scriptId: selectedScriptId || '',
          ideaId: linkedScript?.ideaId || '',
          plannerId: linkedScript?.plannerId || '',
          title: finalTitle,
          spokenText: spokenText.trim(),
          language,
          model: res.modelUsed || model,
          voiceName: res.voiceUsed || voiceName,
          speakingStyle,
          intonation,
          speakingRate,
          emotion,
          storageUrl,
          storagePath,
          durationSec: res.durationSec,
          sizeBytes: res.sizeBytes,
        },
        tempId,
      );

      setProcessStatus('Suara berhasil dibuat! Anda bisa langsung memutar atau mengunduhnya.');
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'AI sementara tidak tersedia. Silakan coba kembali.',
      );
      setProcessStatus('');
    } finally {
      speechLockRef.current = false;
      setGenerating(false);
    }
  };

  const handlePlay = async () => {
    if (!audioRef.current || !activeAudioUrl) return;
    try {
      await audioRef.current.play();
      setIsPlaying(true);
    } catch (err) {
      setErrorMsg('Browser menahan pemutaran otomatis. Silakan klik tombol Putar kembali.');
      console.error(err);
    }
  };

  const handlePause = () => {
    if (!audioRef.current) return;
    audioRef.current.pause();
    setIsPlaying(false);
  };

  const handleDownloadActive = () => {
    if (!activeBlob) return;
    triggerWavDownload(activeBlob, activeTitle || 'narasi-educontent');
  };

  const handleLoadSavedAudio = async (asset: AudioAsset) => {
    setErrorMsg('');
    const localBlob = await getAudioBlobLocal(asset.id);
    if (localBlob) {
      setPlayableBlob(localBlob, asset.title, asset.durationSec, asset.sizeBytes);
      setProcessStatus(`Memuat rekaman "${asset.title}".`);
      return;
    }

    if (asset.storageUrl) {
      try {
        const resp = await fetch(asset.storageUrl);
        if (resp.ok) {
          const blob = await resp.blob();
          await saveAudioBlobLocal(asset.id, blob);
          setPlayableBlob(blob, asset.title, asset.durationSec, asset.sizeBytes);
          setProcessStatus(`Memuat rekaman "${asset.title}".`);
          return;
        }
      } catch {
        // Fallback below
      }
    }

    setTitle(asset.title);
    setSpokenText(asset.spokenText);
    setVoiceName(asset.voiceName);
    setLanguage(asset.language);
    setSpeakingStyle(asset.speakingStyle);
    setIntonation(asset.intonation);
    setSpeakingRate(asset.speakingRate);
    setEmotion(asset.emotion);
    setErrorMsg(
      'File audio tidak ditemukan di browser ini. Naskah sudah dimuat—klik Buat Ulang untuk menghasilkan audio lagi.',
    );
  };

  const handleDownloadSavedAudio = async (asset: AudioAsset) => {
    const localBlob = await getAudioBlobLocal(asset.id);
    if (localBlob) {
      triggerWavDownload(localBlob, asset.title);
      return;
    }
    if (asset.storageUrl) {
      try {
        const resp = await fetch(asset.storageUrl);
        if (resp.ok) {
          const blob = await resp.blob();
          triggerWavDownload(blob, asset.title);
          return;
        }
      } catch {
        // Fallback error
      }
    }
    await handleLoadSavedAudio(asset);
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      {/* Left: Voice Controls & Script Input */}
      <div className="xl:col-span-7 space-y-5">
        <div className="glass-panel rounded-3xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-[#0F7682] text-white flex items-center justify-center shrink-0">
                <Mic className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  Ubah Naskah Jadi Suara AI
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Pilih naskah atau tulis kalimat narasi, lalu buat suaranya.
                </p>
              </div>
            </div>

            {audios.length > 0 && (
              <button
                type="button"
                onClick={() => setShowHistoryModal(true)}
                className="glass-input inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
              >
                <History className="w-3.5 h-3.5 text-blue-600 dark:text-sky-300" />
                <span>Riwayat ({audios.length})</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="glass-sky rounded-2xl p-3.5">
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <label className="block text-xs font-bold text-sky-950 dark:text-sky-200">
                  Ambil dari Naskah Tersimpan
                </label>
                {selectedScriptId && (() => {
                  const chosen = scripts.find((s) => s.id === selectedScriptId);
                  if (!chosen) return null;
                  const st = getScriptContentStatus(chosen, plannerItems, audios);
                  return <ContentStatusLabel label={st.shortLabel} tone={st.tone} />;
                })()}
              </div>
              <GlassSelect
                value={selectedScriptId}
                onChange={handleSelectScript}
                options={[
                  { value: '', label: '-- Atau ketik teks manual --' },
                  ...scripts.map((sc) => {
                    const st = getScriptContentStatus(sc, plannerItems, audios);
                    const toneStyle = CONTENT_STATUS_TONES[st.tone];
                    return {
                      value: sc.id,
                      label: `${sc.title} (v${sc.latestVersionNumber})`,
                      badgeText: st.shortLabel,
                      badgeClass: toneStyle.badgeClass,
                      dotClass: toneStyle.dotClass,
                    };
                  }),
                ]}
                ariaLabel="Ambil dari Naskah Tersimpan"
                className="w-full px-3.5 py-2.5 text-sm rounded-2xl"
              />
              {selectedScriptId && (() => {
                const chosen = scripts.find((s) => s.id === selectedScriptId);
                if (!chosen) return null;
                const st = getScriptContentStatus(chosen, plannerItems, audios);
                if (!st.hasAudio) return null;
                return (
                  <p className="text-xs font-semibold text-blue-800 dark:text-sky-200 mt-1.5">
                    Info: Naskah ini sudah punya {st.audioCount} rekaman suara tersimpan.
                  </p>
                );
              })()}
            </div>

            <div className="glass-pink rounded-2xl p-3.5">
              <label className="block text-xs font-bold text-slate-900 dark:text-sky-200 mb-1.5">
                Judul Rekaman
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Contoh: Narasi Trik Pecahan"
                className="glass-input w-full px-3.5 py-2.5 text-sm rounded-xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#0F7682]/35"
              />
            </div>
          </div>

          <div className="glass-violet rounded-2xl p-3.5">
            <label className="block text-xs font-bold text-blue-950 dark:text-sky-200 mb-1.5">
              Teks yang Akan Dibacakan
            </label>
            <textarea
              rows={12}
              value={spokenText}
              onChange={(e) => setSpokenText(e.target.value)}
              placeholder="Tempel atau tulis kalimat narasi di sini..."
              className="glass-input w-full min-h-[260px] px-4 py-3 text-sm leading-relaxed rounded-2xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#0F7682]/35"
            />
          </div>
        </div>
      </div>

      {/* Right: Voice Controls & Audio Player */}
      <div className="xl:col-span-5 space-y-4">
        <div className="glass-panel rounded-3xl p-5 space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 2xl:grid-cols-2 gap-3">
            <div className="glass-indigo rounded-2xl p-3">
              <label className="block text-xs font-bold text-blue-950 dark:text-sky-200 mb-1.5">
                Pilih Karakter Suara
              </label>
              <GlassSelect
                value={voiceName}
                onChange={setVoiceName}
                options={GEMINI_VOICES.map((v) => ({ value: v.name, label: v.desc }))}
                ariaLabel="Pilih Karakter Suara"
                className="w-full px-3 py-2 text-xs font-semibold rounded-2xl"
              />
            </div>

            <div className="glass-sky rounded-2xl p-3">
              <label className="block text-xs font-bold text-[#0B5C66] dark:text-[#7CD8E1] mb-1.5">
                Kecepatan Bicara
              </label>
              <GlassSelect
                value={speakingRate}
                onChange={setSpeakingRate}
                options={[
                  { value: 'Pelan dan jelas untuk kelas rendah', label: 'Pelan & Jelas (Anak-anak)' },
                  { value: 'Sedang (Normal)', label: 'Sedang (Normal)' },
                  { value: 'Sedikit cepat dan energik', label: 'Agak Cepat & Energik' },
                ]}
                ariaLabel="Kecepatan Bicara"
                className="w-full px-3 py-2 text-xs font-semibold rounded-2xl"
              />
            </div>
          </div>

          {/* Collapsible Advanced Voice Options */}
          <div className="rounded-xl border border-[#D5E6E7] dark:border-[#253740] bg-[#F5FAFA] dark:bg-[#1B282E] overflow-hidden">
            <button
              type="button"
              onClick={() => setShowAdvancedVoice((prev) => !prev)}
              className="w-full px-3.5 py-2.5 hover:bg-[#E2EFF0]/60 dark:hover:bg-[#253740]/60 flex items-center justify-between text-xs font-medium text-[#1B2B31] dark:text-[#EAF2F4] cursor-pointer transition-colors"
            >
              <span>Pengaturan Suara Lanjutan (Bahasa, Gaya & Intonasi)</span>
              <ChevronDown
                className={`w-4 h-4 shrink-0 text-[#45606A] dark:text-[#9FB4BC] transition-transform ${
                  showAdvancedVoice ? 'rotate-180' : ''
                }`}
              />
            </button>
            {showAdvancedVoice && (
              <div className="p-3.5 grid grid-cols-1 sm:grid-cols-2 gap-3 border-t border-[#D5E6E7] dark:border-[#253740]">
                <div>
                  <label className="block text-xs font-medium text-[#1B2B31] dark:text-[#EAF2F4] mb-1">
                    Kualitas Suara AI
                  </label>
                  <GlassSelect
                    value={model}
                    onChange={setModel}
                    options={TTS_MODELS.map((m) => ({ value: m.id, label: m.label }))}
                    ariaLabel="Kualitas Suara AI"
                    className="w-full px-3 py-2 text-xs rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1B2B31] dark:text-[#EAF2F4] mb-1">
                    Bahasa Utama
                  </label>
                  <GlassSelect
                    value={language}
                    onChange={setLanguage}
                    options={LANGUAGES}
                    ariaLabel="Bahasa Utama"
                    className="w-full px-3 py-2 text-xs rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1B2B31] dark:text-[#EAF2F4] mb-1">
                    Gaya Bicara
                  </label>
                  <input
                    type="text"
                    value={speakingStyle}
                    onChange={(e) => setSpeakingStyle(e.target.value)}
                    className="glass-input w-full px-3 py-2 text-xs rounded-xl text-[#1B2B31] dark:text-[#EAF2F4]"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-medium text-[#1B2B31] dark:text-[#EAF2F4] mb-1">
                      Intonasi
                    </label>
                    <input
                      type="text"
                      value={intonation}
                      onChange={(e) => setIntonation(e.target.value)}
                      className="glass-input w-full px-2.5 py-2 text-xs rounded-xl text-[#1B2B31] dark:text-[#EAF2F4]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#1B2B31] dark:text-[#EAF2F4] mb-1">
                      Ekspresi
                    </label>
                    <input
                      type="text"
                      value={emotion}
                      onChange={(e) => setEmotion(e.target.value)}
                      className="glass-input w-full px-2.5 py-2 text-xs rounded-xl text-[#1B2B31] dark:text-[#EAF2F4]"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          {errorMsg && (
            <div className="glass-rose p-3 rounded-2xl text-xs text-rose-800 dark:text-rose-200 space-y-2">
              <div className="flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
              <button
                type="button"
                onClick={() => void handleGenerateSpeech()}
                disabled={generating}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Coba Lagi</span>
              </button>
            </div>
          )}

          {processStatus && !errorMsg && (
            <div className="glass-violet p-3 rounded-2xl text-xs text-blue-950 dark:text-sky-200 flex items-center gap-2">
              {generating ? (
                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              ) : (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-300 shrink-0" />
              )}
              <span>{processStatus}</span>
            </div>
          )}

          {/* Action Buttons */}
          <div className="space-y-2 pt-1">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleGenerateSpeech}
                disabled={generating}
                className="flex-1 min-w-[160px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#0F7682] hover:bg-[#0B606B] dark:bg-[#25A4B2] dark:hover:bg-[#3BB6C4] disabled:opacity-60 text-white text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors"
              >
                {generating ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Volume2 className="w-4 h-4 text-white" />
                )}
                <span>{generating ? 'Sedang Membuat...' : 'Buat Suara AI'}</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveModule('caption')}
                className="flex-1 min-w-[170px] inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-[#D5E6E7] dark:border-[#253740] bg-white dark:bg-[#162126] hover:bg-[#EDF6F6] dark:hover:bg-[#1B282E] text-[#1B2B31] dark:text-[#EAF2F4] text-xs font-medium cursor-pointer whitespace-nowrap transition-colors"
              >
                <MessageCircleHeart className="w-3.5 h-3.5 text-[#0F7682] dark:text-[#25A4B2]" />
                <span>Lanjut: Buat Caption →</span>
              </button>
            </div>

            {activeAudioUrl && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleGenerateSpeech}
                  disabled={generating}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#D5E6E7] dark:border-[#253740] bg-[#F5FAFA] dark:bg-[#1B282E] hover:bg-[#E2EFF0] dark:hover:bg-[#253740] text-xs font-medium text-[#1B2B31] dark:text-[#EAF2F4] cursor-pointer whitespace-nowrap transition-colors"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Buat Ulang</span>
                </button>

                <button
                  type="button"
                  onClick={handleDownloadActive}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#D5E6E7] dark:border-[#253740] bg-white dark:bg-[#162126] hover:bg-[#EDF6F6] dark:hover:bg-[#1B282E] text-[#1B2B31] dark:text-[#EAF2F4] text-xs font-medium cursor-pointer whitespace-nowrap transition-colors"
                >
                  <Download className="w-3.5 h-3.5 text-[#0F7682] dark:text-[#25A4B2]" />
                  <span>Unduh Audio</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Quiet Professional Audio Player & Interactive Waveform Scrubber */}
        <div className="rounded-2xl border border-[#D5E6E7] dark:border-[#253740] bg-white dark:bg-[#162126] p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-medium tracking-wider text-[#45606A] dark:text-[#9FB4BC]">
                Pemutar Suara AI
              </p>
              <h3 className="text-base font-semibold text-[#1B2B31] dark:text-[#EAF2F4] mt-0.5 truncate">
                {activeTitle || 'Belum ada suara aktif'}
              </h3>
            </div>
            <div className="text-right font-mono-num text-xs text-[#45606A] dark:text-[#9FB4BC] shrink-0">
              <p>{activeDuration ? `${activeDuration} dtk` : '-- dtk'}</p>
              <p>
                {activeSizeBytes
                  ? `${Math.max(1, Math.round(activeSizeBytes / 1024))} KB`
                  : 'Audio WAV'}
              </p>
            </div>
          </div>

          {activeAudioUrl ? (
            <>
              <audio
                ref={audioRef}
                src={activeAudioUrl}
                onTimeUpdate={() => {
                  if (audioRef.current) setCurrentTime(audioRef.current.currentTime);
                }}
                onEnded={() => setIsPlaying(false)}
                className="hidden"
              />

              {/* Single-hue Editorial Waveform Scrubber */}
              <div className="rounded-xl border border-[#D5E6E7] dark:border-[#253740] bg-[#F5FAFA] dark:bg-[#1B282E] p-4 space-y-2.5">
                <div
                  role="slider"
                  aria-label="Posisi putar audio"
                  aria-valuemin={0}
                  aria-valuemax={Math.max(1, Math.round(audioRef.current?.duration || activeDuration || 1))}
                  aria-valuenow={Math.round(currentTime)}
                  tabIndex={0}
                  onClick={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
                    const dur = audioRef.current?.duration || activeDuration || 0;
                    if (audioRef.current && dur > 0) {
                      audioRef.current.currentTime = ratio * dur;
                      setCurrentTime(ratio * dur);
                    }
                  }}
                  onKeyDown={(e) => {
                    const dur = audioRef.current?.duration || activeDuration || 0;
                    if (!audioRef.current || dur <= 0) return;
                    if (e.key === 'ArrowRight') {
                      const next = Math.min(dur, currentTime + 2);
                      audioRef.current.currentTime = next;
                      setCurrentTime(next);
                    } else if (e.key === 'ArrowLeft') {
                      const next = Math.max(0, currentTime - 2);
                      audioRef.current.currentTime = next;
                      setCurrentTime(next);
                    }
                  }}
                  className="h-16 flex items-center gap-[3px] cursor-pointer select-none focus:outline-none focus:ring-2 focus:ring-[#0F7682]/40 rounded-lg"
                >
                  {WAVEFORM_BARS.map((heightPct, idx) => {
                    const dur = audioRef.current?.duration || activeDuration || 1;
                    const progressRatio = dur > 0 ? currentTime / dur : 0;
                    const barRatio = (idx + 0.5) / WAVEFORM_BARS.length;
                    const isPlayed = barRatio <= progressRatio;
                    return (
                      <span
                        key={idx}
                        style={{ height: `${heightPct}%` }}
                        className={`flex-1 rounded-full transition-colors duration-150 ${
                          isPlayed
                            ? 'bg-[#0F7682] dark:bg-[#25A4B2]'
                            : 'bg-[#DCE2EC] dark:bg-[#353C49]'
                        }`}
                      />
                    );
                  })}
                </div>
                <div className="flex items-center justify-between text-xs font-mono-num text-[#45606A] dark:text-[#9FB4BC]">
                  <span>{formatClockSec(currentTime)}</span>
                  <span>{formatClockSec(audioRef.current?.duration || activeDuration || 0)}</span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handlePlay}
                  disabled={isPlaying}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-[#0F7682] hover:bg-[#0B606B] dark:bg-[#25A4B2] dark:hover:bg-[#3BB6C4] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer transition-colors"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>Putar</span>
                </button>
                <button
                  type="button"
                  onClick={handlePause}
                  disabled={!isPlaying}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl border border-[#D5E6E7] dark:border-[#253740] bg-white dark:bg-[#162126] hover:bg-[#EDF6F6] dark:hover:bg-[#1B282E] text-[#1B2B31] dark:text-[#EAF2F4] text-xs font-medium disabled:opacity-45 cursor-pointer transition-colors"
                >
                  <Pause className="w-3.5 h-3.5" />
                  <span>Jeda</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadActive}
                  className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3.5 rounded-xl border border-[#D5E6E7] dark:border-[#253740] bg-white dark:bg-[#162126] hover:bg-[#EDF6F6] dark:hover:bg-[#1B282E] text-[#1B2B31] dark:text-[#EAF2F4] text-xs font-medium cursor-pointer transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Unduh</span>
                </button>
              </div>
            </>
          ) : (
            <div className="py-7 px-4 text-center rounded-xl bg-[#F5FAFA] dark:bg-[#1B282E] border border-[#D5E6E7] dark:border-[#253740] flex flex-col items-center gap-2.5">
              <VoiceMicIllustration className="w-16 h-16" />
              <p className="text-xs text-[#45606A] dark:text-[#9FB4BC] max-w-[260px] leading-relaxed">
                Klik <strong className="text-[#1B2B31] dark:text-[#EAF2F4] font-semibold">Buat Suara AI</strong> di atas atau pilih rekaman dari tombol Riwayat.
              </p>
              {audios.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowHistoryModal(true)}
                  className="mt-1 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-[#D5E6E7] dark:border-[#253740] bg-white dark:bg-[#162126] hover:bg-[#EDF6F6] dark:hover:bg-[#253740] text-[#1B2B31] dark:text-[#EAF2F4] text-xs font-medium cursor-pointer transition-colors"
                >
                  <History className="w-3.5 h-3.5 text-[#0F7682] dark:text-[#25A4B2]" />
                  <span>Buka Riwayat Audio ({audios.length})</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Saved Audio History Modal */}
      {showHistoryModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Riwayat audio"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0E1619]/45"
          onClick={() => setShowHistoryModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="glass-shell w-full max-w-lg rounded-3xl p-6 space-y-4 max-h-[80vh] flex flex-col"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Riwayat Audio Tersimpan ({audios.length})
              </h3>
              <button
                type="button"
                onClick={() => setShowHistoryModal(false)}
                className="p-2 rounded-xl glass-input text-slate-500 dark:text-slate-300 hover:text-slate-900 cursor-pointer"
                aria-label="Tutup riwayat audio"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {audios.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-6 text-center">
                Belum ada audio yang dihasilkan.
              </p>
            ) : (
              <div className="space-y-2.5 overflow-y-auto pr-1">
                {audios.map((au) => {
                  const st = getAudioContentStatus(au, plannerItems, scripts);
                  return (
                    <div
                      key={au.id}
                      className="glass-input p-3.5 rounded-2xl hover:bg-blue-50/70 dark:hover:bg-[#0F7682]/15 flex items-center justify-between gap-3"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          void handleLoadSavedAudio(au);
                          setShowHistoryModal(false);
                        }}
                        className="min-w-0 flex-1 text-left cursor-pointer space-y-0.5"
                      >
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                            {au.title}
                          </p>
                          <ContentStatusLabel label={st.label} tone={st.tone} />
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-400 font-mono-num">
                          {au.voiceName} · {au.durationSec}s · {au.language}
                        </p>
                      </button>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          void handleLoadSavedAudio(au);
                          setShowHistoryModal(false);
                        }}
                        className="p-2 rounded-lg border border-[#D5E6E7] dark:border-[#253740] bg-white dark:bg-[#162126] text-[#0F7682] dark:text-[#25A4B2] hover:bg-[#E6F4F5] dark:hover:bg-[#25A4B2]/15 cursor-pointer transition-colors"
                        title="Putar audio"
                      >
                        <Play className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDownloadSavedAudio(au)}
                        className="p-2 rounded-lg border border-[#D5E6E7] dark:border-[#253740] bg-white dark:bg-[#162126] text-[#1B2B31] dark:text-[#EAF2F4] hover:bg-[#EDF6F6] dark:hover:bg-[#1B282E] cursor-pointer transition-colors"
                        title="Unduh WAV"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          requestDeleteConfirm({
                            title: 'Hapus Rekaman Suara?',
                            itemName: au.title,
                            onConfirm: () => deleteAudioAsset(au.id),
                          })
                        }
                        className="p-2 rounded-xl text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/15 cursor-pointer"
                        title="Hapus audio"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
