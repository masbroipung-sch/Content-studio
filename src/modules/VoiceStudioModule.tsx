import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  Download,
  Loader2,
  Mic,
  Pause,
  Play,
  RefreshCw,
  Trash2,
  Volume2,
} from 'lucide-react';
import { GlassSelect } from '../components/GlassSelect';
import { useWorkspace } from '../context/WorkspaceContext';
import { callProtectedApi } from '../lib/apiClient';
import {
  base64ToWavBlob,
  getAudioBlobLocal,
  saveAudioBlobLocal,
  triggerWavDownload,
  uploadAudioToStorageIfAvailable,
} from '../lib/audioCache';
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

export function VoiceStudioModule() {
  const {
    user,
    workspace,
    scripts,
    audios,
    selectedScriptForVoice,
    setSelectedScriptForVoice,
    saveScript,
    saveAudioAsset,
    deleteAudioAsset,
    requestDeleteConfirm,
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
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#8B5CF6] text-white shadow-md shadow-violet-500/20 flex items-center justify-center shrink-0">
              <Mic className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Ubah Naskah Jadi Suara AI
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Pilih naskah atau tempel kalimat yang ingin dibacakan, lalu pilih karakter suaranya.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="glass-sky rounded-2xl p-3.5">
              <label className="block text-xs font-bold text-sky-950 dark:text-sky-200 mb-1.5">
                Ambil dari Naskah Tersimpan
              </label>
              <GlassSelect
                value={selectedScriptId}
                onChange={handleSelectScript}
                options={[
                  { value: '', label: '-- Atau ketik teks manual --' },
                  ...scripts.map((sc) => ({
                    value: sc.id,
                    label: `${sc.title} (v${sc.latestVersionNumber})`,
                  })),
                ]}
                ariaLabel="Ambil dari Naskah Tersimpan"
                className="w-full px-3.5 py-2.5 text-sm rounded-2xl"
              />
            </div>

            <div className="glass-pink rounded-2xl p-3.5">
              <label className="block text-xs font-bold text-pink-950 dark:text-pink-200 mb-1.5">
                Judul Rekaman
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Contoh: Narasi Trik Pecahan"
                className="glass-input w-full px-3.5 py-2.5 text-sm rounded-xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-pink-400"
              />
            </div>
          </div>

          <div className="glass-violet rounded-2xl p-3.5">
            <label className="block text-xs font-bold text-violet-950 dark:text-violet-200 mb-1.5">
              Teks yang Akan Dibacakan
            </label>
            <textarea
              rows={7}
              value={spokenText}
              onChange={(e) => setSpokenText(e.target.value)}
              placeholder="Tempel atau tulis kalimat narasi di sini..."
              className="glass-input w-full px-4 py-3 text-sm leading-relaxed rounded-2xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-violet-400"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="glass-indigo rounded-2xl p-3.5">
              <label className="block text-xs font-bold text-indigo-950 dark:text-indigo-200 mb-1.5">
                Pilih Karakter Suara
              </label>
              <GlassSelect
                value={voiceName}
                onChange={setVoiceName}
                options={GEMINI_VOICES.map((v) => ({ value: v.name, label: v.desc }))}
                ariaLabel="Pilih Karakter Suara"
                className="w-full px-3.5 py-2.5 text-xs font-semibold rounded-2xl"
              />
            </div>

            <div className="glass-amber rounded-2xl p-3.5">
              <label className="block text-xs font-bold text-amber-950 dark:text-amber-200 mb-1.5">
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
                className="w-full px-3.5 py-2.5 text-xs font-semibold rounded-2xl"
              />
            </div>
          </div>

          {/* Collapsible Advanced Voice Options */}
          <div className="glass-emerald rounded-2xl overflow-hidden">
            <button
              type="button"
              onClick={() => setShowAdvancedVoice((prev) => !prev)}
              className="w-full px-4 py-2.5 hover:bg-white/30 dark:hover:bg-white/5 flex items-center justify-between text-xs font-bold text-emerald-950 dark:text-emerald-200 cursor-pointer"
            >
              <span>Pengaturan Suara Lanjutan (Bahasa, Gaya & Intonasi)</span>
              <ChevronDown
                className={`w-4 h-4 text-emerald-700 dark:text-emerald-300 transition-transform ${
                  showAdvancedVoice ? 'rotate-180' : ''
                }`}
              />
            </button>
            {showAdvancedVoice && (
              <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-3.5 border-t border-emerald-200/60 dark:border-emerald-400/20">
                <div>
                  <label className="block text-xs font-semibold text-emerald-950 dark:text-emerald-200 mb-1">
                    Kualitas Suara AI
                  </label>
                  <GlassSelect
                    value={model}
                    onChange={setModel}
                    options={TTS_MODELS.map((m) => ({ value: m.id, label: m.label }))}
                    ariaLabel="Kualitas Suara AI"
                    className="w-full px-3 py-2 text-xs rounded-2xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-emerald-950 dark:text-emerald-200 mb-1">
                    Bahasa Utama
                  </label>
                  <GlassSelect
                    value={language}
                    onChange={setLanguage}
                    options={LANGUAGES}
                    ariaLabel="Bahasa Utama"
                    className="w-full px-3 py-2 text-xs rounded-2xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-emerald-950 dark:text-emerald-200 mb-1">
                    Gaya Bicara
                  </label>
                  <input
                    type="text"
                    value={speakingStyle}
                    onChange={(e) => setSpeakingStyle(e.target.value)}
                    className="glass-input w-full px-3 py-2 text-xs rounded-xl text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-semibold text-emerald-950 dark:text-emerald-200 mb-1">
                      Intonasi
                    </label>
                    <input
                      type="text"
                      value={intonation}
                      onChange={(e) => setIntonation(e.target.value)}
                      className="glass-input w-full px-2.5 py-2 text-xs rounded-xl text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-emerald-950 dark:text-emerald-200 mb-1">
                      Ekspresi
                    </label>
                    <input
                      type="text"
                      value={emotion}
                      onChange={(e) => setEmotion(e.target.value)}
                      className="glass-input w-full px-2.5 py-2 text-xs rounded-xl text-slate-900 dark:text-slate-100"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          {errorMsg && (
            <div className="glass-rose p-3.5 rounded-2xl text-xs text-rose-800 dark:text-rose-200 space-y-2.5">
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
            <div className="glass-violet p-3.5 rounded-2xl text-xs text-violet-950 dark:text-violet-200 flex items-center gap-2">
              {generating ? (
                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              ) : (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-300 shrink-0" />
              )}
              <span>{processStatus}</span>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-2.5 pt-2">
            <button
              type="button"
              onClick={handleGenerateSpeech}
              disabled={generating}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-[#8B5CF6] hover:bg-violet-600 disabled:opacity-60 text-white text-sm font-semibold shadow-lg shadow-violet-500/20 cursor-pointer"
            >
              {generating ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Volume2 className="w-4 h-4 text-white" />
              )}
              <span>{generating ? 'Sedang Membuat Suara...' : 'Buat Suara AI'}</span>
            </button>

            {activeAudioUrl && (
              <>
                <button
                  type="button"
                  onClick={handleGenerateSpeech}
                  disabled={generating}
                  className="glass-input inline-flex items-center gap-1.5 px-4 py-3 rounded-2xl hover:bg-white dark:hover:bg-slate-700/70 text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Buat Ulang</span>
                </button>

                <button
                  type="button"
                  onClick={handleDownloadActive}
                  className="inline-flex items-center gap-1.5 px-4 py-3 rounded-2xl bg-[#FBBF24] hover:bg-amber-400 text-slate-900 text-xs font-bold shadow-md shadow-amber-500/20 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Unduh Audio</span>
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Right: Audio Player & Saved Audios */}
      <div className="xl:col-span-5 space-y-6">
        <div className="glass-card-sheen border border-white/40 rounded-3xl bg-gradient-to-br from-[#8B5CF6] via-[#7C3AED] to-[#6366F1] text-white p-6 space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold tracking-wider text-white/80">
                PEMUTAR SUARA AI
              </p>
              <h3 className="text-lg font-bold mt-0.5 truncate max-w-[260px]">
                {activeTitle || 'Belum ada suara aktif'}
              </h3>
            </div>
            <div className="text-right font-mono-num text-xs text-white/90">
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
                className="w-full"
                controls
              />

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={handlePlay}
                  disabled={isPlaying}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-xl bg-white text-slate-900 text-xs font-bold disabled:opacity-60 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>Putar</span>
                </button>
                <button
                  type="button"
                  onClick={handlePause}
                  disabled={!isPlaying}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-xl bg-white/20 hover:bg-white/30 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                >
                  <Pause className="w-3.5 h-3.5" />
                  <span>Jeda</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadActive}
                  className="inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-xl bg-[#FCD34D] hover:bg-amber-300 text-slate-900 text-xs font-bold cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Unduh</span>
                </button>
              </div>
              <p className="text-[11px] text-white/85 font-mono-num">
                Waktu putar: {currentTime.toFixed(1)} dtk
              </p>
            </>
          ) : (
            <div className="py-8 text-center rounded-2xl bg-white/15 border border-white/25 backdrop-blur-sm">
              <Volume2 className="w-8 h-8 mx-auto mb-2 text-white/80" />
              <p className="text-xs text-white/90 px-4">
                Klik <strong>Buat Suara AI</strong> di sebelah kiri atau pilih rekaman tersimpan di bawah untuk mendengarkan.
              </p>
            </div>
          )}
        </div>

        {/* Saved Audio History */}
        <div className="glass-panel rounded-3xl p-5">
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 mb-3">
            Riwayat Audio Tersimpan ({audios.length})
          </h3>
          {audios.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-6 text-center">
              Belum ada audio yang dihasilkan.
            </p>
          ) : (
            <div className="space-y-2.5 max-h-96 overflow-y-auto pr-1">
              {audios.map((au) => (
                <div
                  key={au.id}
                  className="glass-input p-3.5 rounded-2xl hover:bg-violet-50/70 dark:hover:bg-violet-500/15 flex items-center justify-between gap-3"
                >
                  <button
                    type="button"
                    onClick={() => void handleLoadSavedAudio(au)}
                    className="min-w-0 flex-1 text-left cursor-pointer"
                  >
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">{au.title}</p>
                    <p className="text-xs text-slate-600 dark:text-slate-400 font-mono-num">
                      {au.voiceName} · {au.durationSec}s · {au.language}
                    </p>
                  </button>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleLoadSavedAudio(au)}
                      className="glass-violet p-2 rounded-xl text-violet-800 dark:text-violet-200 hover:brightness-95 cursor-pointer"
                      title="Putar audio"
                    >
                      <Play className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDownloadSavedAudio(au)}
                      className="glass-amber p-2 rounded-xl text-amber-900 dark:text-amber-200 hover:brightness-95 cursor-pointer"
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
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
