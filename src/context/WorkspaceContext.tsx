import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  isTransientOfflineError,
  OperationType,
  reconnectFirestore,
} from '../lib/firebase';
import { deleteAudioBlobLocal } from '../lib/audioCache';
import { clearYouTubeAccessToken } from '../lib/youtubeClient';
import type { DeleteConfirmPayload } from '../components/ConfirmDeleteModal';
import type { DuplicateScheduleRequest } from '../components/DuplicateScheduleModal';
import { listPublicationJobs, listPublishingPosts } from '../lib/publishingStore';
import {
  UNSCHEDULED_DATE_SENTINEL,
  UNSCHEDULED_MONTH_KEY,
  computeWeekLabelFromDate,
  findDuplicatePlannerItems,
  findLinkedPlannerItemsForScript,
  groupDuplicatePlannerItems,
  isAutoScheduleNote,
  isFixedScheduleDate,
  normalizeScheduleTitle,
  pickHigherPlannerStatus,
  resolveDuplicateScheduleGroup,
} from '../lib/uploadAssistantHelpers';
import { PUBLISHING_PLATFORMS } from '../types/publishing';
import type { EnglishTopicHandoff } from '../data/englishContentLibrary';
import type { CuriosityTopicHandoff } from '../data/curiosityContentLibrary';
import type { CpnsTopicHandoff } from '../data/cpnsContentLibrary';
import {
  IDEA_FORMATS,
  PLANNER_STATUSES,
  type AudioAsset,
  type ContentIdea,
  type CurriculumAnalysis,
  type IdeaFormat,
  type IdeaStatus,
  type ModuleKey,
  type PlannerItem,
  type PlannerStatus,
  type ScriptProject,
  type ScriptVersion,
  type UserWorkspace,
} from '../types';

export type AppThemeMode = 'light' | 'dark';
export type SocialConnectTarget = 'youtube' | 'instagram' | 'tiktok';

function makeDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`;
}

function clampStr(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function clampStrArr(val: unknown, maxItems: number, maxItemLen: number): string[] {
  if (!Array.isArray(val)) return [];
  return val
    .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    .slice(0, maxItems)
    .map((item) => item.trim().slice(0, maxItemLen));
}

function normalizeIdeaFormat(fmt: unknown): IdeaFormat {
  if (typeof fmt === 'string') {
    const cleaned = fmt.trim();
    const lower = cleaned.toLowerCase();
    const exact = IDEA_FORMATS.find((f) => f.toLowerCase() === lower);
    if (exact) return exact;
    if (lower.includes('story')) return 'Storytelling';
    if (lower.includes('fakta')) return 'Fakta menarik';
    if (lower.includes('konsep')) return 'Penjelasan konsep';
    if (lower.includes('tips')) return 'Tips pembelajaran';
    if (lower.includes('animasi')) return 'Animasi edukatif';
    if (lower.includes('panjang')) return 'Video edukasi berdurasi panjang';
  }
  return 'Video edukasi singkat';
}

function normalizeIdeaStatus(status: unknown): IdeaStatus {
  if (
    status === 'draft' ||
    status === 'planned' ||
    status === 'in_production' ||
    status === 'completed'
  ) {
    return status;
  }
  return 'draft';
}

function normalizePlannerStatus(status: unknown): PlannerStatus {
  if (typeof status === 'string') {
    const lower = status.trim().toLowerCase();
    const exact = PLANNER_STATUSES.find((s) => s.toLowerCase() === lower);
    if (exact) return exact;
  }
  return 'Terjadwal';
}

function getFriendlyAuthErrorMessage(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code || '')
      : '';
  const msg = err instanceof Error ? err.message : String(err || '');
  const combined = `${code} ${msg}`.toLowerCase();

  if (combined.includes('cancelled-popup-request')) {
    return 'Proses masuk dibatalkan. Silakan klik tombol masuk sekali saja lalu pilih akun Google Anda.';
  }
  if (combined.includes('popup-closed-by-user')) {
    return 'Jendela masuk Google ditutup sebelum selesai. Silakan coba lagi.';
  }
  if (combined.includes('popup-blocked')) {
    return 'Jendela masuk diblokir oleh browser Anda. Izinkan pop-up di browser lalu coba lagi.';
  }
  if (combined.includes('network-request-failed')) {
    return 'Koneksi internet bermasalah. Pastikan Anda terhubung ke internet lalu coba lagi.';
  }
  if (combined.includes('unauthorized-domain')) {
    return 'Alamat situs ini belum diizinkan untuk masuk dengan Google.';
  }
  if (combined.includes('user-disabled')) {
    return 'Akun Google ini sedang dinonaktifkan.';
  }
  if (combined.includes('too-many-requests')) {
    return 'Terlalu banyak percobaan masuk. Tunggu sebentar lalu coba lagi.';
  }
  return 'Tidak dapat masuk dengan Google saat ini. Silakan coba lagi beberapa saat lagi.';
}

export interface ActivityEntry {
  id: string;
  type: 'analisis' | 'ide' | 'planner' | 'naskah' | 'audio';
  title: string;
  subtitle: string;
  timestampMs: number;
  targetModule: ModuleKey;
}

function toMs(ts: unknown): number {
  if (!ts) return 0;
  if (ts instanceof Date) {
    const ms = ts.getTime();
    return Number.isNaN(ms) ? 0 : ms;
  }
  if (typeof ts === 'object' && ts !== null) {
    const maybeObj = ts as {
      toMillis?: () => number;
      seconds?: number;
      nanoseconds?: number;
      _seconds?: number;
      _nanoseconds?: number;
    };
    if (typeof maybeObj.toMillis === 'function') {
      return maybeObj.toMillis();
    }
    if (typeof maybeObj.seconds === 'number') {
      return maybeObj.seconds * 1000 + Math.floor((maybeObj.nanoseconds ?? 0) / 1e6);
    }
    if (typeof maybeObj._seconds === 'number') {
      return maybeObj._seconds * 1000 + Math.floor((maybeObj._nanoseconds ?? 0) / 1e6);
    }
  }
  if (typeof ts === 'string' || typeof ts === 'number') {
    const parsed = new Date(ts).getTime();
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  return 0;
}

interface WorkspaceContextValue {
  authReady: boolean;
  user: User | null;
  workspace: UserWorkspace | null;
  loadingData: boolean;
  authError: string;
  activeModule: ModuleKey;
  setActiveModule: (mod: ModuleKey) => void;
  globalSearchQuery: string;
  setGlobalSearchQuery: (q: string) => void;
  quickCreateModalOpen: boolean;
  setQuickCreateModalOpen: (open: boolean) => void;
  theme: AppThemeMode;
  setTheme: (mode: AppThemeMode) => void;
  toggleTheme: () => void;
  englishLibraryEnabled: boolean;
  setEnglishLibraryEnabled: (enabled: boolean) => void;
  curiosityLibraryEnabled: boolean;
  setCuriosityLibraryEnabled: (enabled: boolean) => void;
  cpnsLibraryEnabled: boolean;
  setCpnsLibraryEnabled: (enabled: boolean) => void;

  // Data collections
  analyses: CurriculumAnalysis[];
  ideas: ContentIdea[];
  plannerItems: PlannerItem[];
  scripts: ScriptProject[];
  audios: AudioAsset[];
  recentActivities: ActivityEntry[];

  // Cross-module handoffs
  selectedAnalysisForIdeas: CurriculumAnalysis | null;
  setSelectedAnalysisForIdeas: (item: CurriculumAnalysis | null) => void;
  selectedIdeaForScript: ContentIdea | null;
  setSelectedIdeaForScript: (item: ContentIdea | null) => void;
  selectedEnglishTopicForScript: EnglishTopicHandoff | null;
  setSelectedEnglishTopicForScript: (item: EnglishTopicHandoff | null) => void;
  selectedCuriosityTopicForScript: CuriosityTopicHandoff | null;
  setSelectedCuriosityTopicForScript: (item: CuriosityTopicHandoff | null) => void;
  selectedCpnsTopicForScript: CpnsTopicHandoff | null;
  setSelectedCpnsTopicForScript: (item: CpnsTopicHandoff | null) => void;
  selectedScriptForVoice: ScriptProject | null;
  setSelectedScriptForVoice: (item: ScriptProject | null) => void;
  selectedScriptToEdit: ScriptProject | null;
  setSelectedScriptToEdit: (item: ScriptProject | null) => void;
  selectedPlanForCaption: PlannerItem | null;
  setSelectedPlanForCaption: (item: PlannerItem | null) => void;
  pendingSocialConnect: SocialConnectTarget | null;
  setPendingSocialConnect: (target: SocialConnectTarget | null) => void;
  deleteConfirmRequest: DeleteConfirmPayload | null;
  clearDeleteConfirm: () => void;
  requestDeleteConfirm: (payload: DeleteConfirmPayload) => void;
  duplicateScheduleRequest: DuplicateScheduleRequest | null;

  // Auth actions
  loginWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  refreshWorkspaceData: () => Promise<void>;

  // CRUD actions
  saveAnalysis: (
    payload: Omit<CurriculumAnalysis, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
  ) => Promise<CurriculumAnalysis>;
  deleteAnalysis: (analysisId: string) => Promise<void>;

  saveIdea: (
    payload: Omit<ContentIdea, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
  ) => Promise<ContentIdea>;
  updateIdea: (
    ideaId: string,
    patch: Partial<Omit<ContentIdea, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>>,
  ) => Promise<void>;
  deleteIdea: (ideaId: string) => Promise<void>;

  savePlannerItem: (
    payload: Omit<PlannerItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
    options?: {
      skipDuplicateCheck?: boolean;
      source?: 'manual' | 'auto' | 'caption' | 'upload';
      plannerId?: string;
    },
  ) => Promise<PlannerItem>;
  updatePlannerItem: (
    plannerId: string,
    patch: Partial<Omit<PlannerItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>>,
  ) => Promise<void>;
  deletePlannerItem: (plannerId: string) => Promise<void>;

  saveScript: (
    payload: Omit<ScriptProject, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
    existingId?: string,
  ) => Promise<ScriptProject>;
  saveScriptVersion: (
    scriptId: string,
    versionData: Omit<ScriptVersion, 'id' | 'ownerId' | 'createdAt'>,
  ) => Promise<ScriptVersion>;
  loadScriptVersions: (scriptId: string) => Promise<ScriptVersion[]>;
  deleteScript: (scriptId: string) => Promise<void>;

  saveAudioAsset: (
    payload: Omit<AudioAsset, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
    fixedId?: string,
  ) => Promise<AudioAsset>;
  deleteAudioAsset: (audioId: string) => Promise<void>;

  updateSettings: (
    patch: Partial<
      Pick<
        UserWorkspace,
        | 'displayName'
        | 'appName'
        | 'languagePref'
        | 'defaultCurriculum'
        | 'academicYear'
        | 'monthlyTarget'
        | 'weeklyTarget'
        | 'aiModelText'
        | 'aiModelTts'
        | 'defaultVoice'
      >
    >,
  ) => Promise<void>;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [workspace, setWorkspace] = useState<UserWorkspace | null>(null);
  const [loadingData, setLoadingData] = useState(false);
  const [authError, setAuthError] = useState('');

  const [activeModule, setActiveModule] = useState<ModuleKey>('dashboard');
  const [globalSearchQuery, setGlobalSearchQuery] = useState('');
  const [quickCreateModalOpen, setQuickCreateModalOpen] = useState(false);
  const [theme, setThemeState] = useState<AppThemeMode>(() => {
    if (typeof window === 'undefined') return 'light';
    try {
      return window.localStorage.getItem('educontent_theme') === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });

  const setTheme = useCallback((mode: AppThemeMode) => {
    setThemeState(mode);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem('educontent_theme', mode);
      } catch {
        // Ignore storage error
      }
    }
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => {
      const next: AppThemeMode = prev === 'dark' ? 'light' : 'dark';
      if (typeof window !== 'undefined') {
        try {
          window.localStorage.setItem('educontent_theme', next);
        } catch {
          // Ignore storage error
        }
      }
      return next;
    });
  }, []);

  const [englishLibraryEnabled, setEnglishLibraryEnabledState] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.localStorage.getItem('educontent_english_library_enabled') === 'true';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const key = user?.uid
      ? `educontent_english_library_enabled_${user.uid}`
      : 'educontent_english_library_enabled';
    try {
      const stored = window.localStorage.getItem(key);
      if (stored !== null) {
        setEnglishLibraryEnabledState(stored === 'true');
      } else {
        setEnglishLibraryEnabledState(
          window.localStorage.getItem('educontent_english_library_enabled') === 'true',
        );
      }
    } catch {
      setEnglishLibraryEnabledState(false);
    }
  }, [user?.uid]);

  const setEnglishLibraryEnabled = useCallback(
    (enabled: boolean) => {
      setEnglishLibraryEnabledState(enabled);
      if (typeof window !== 'undefined') {
        try {
          window.localStorage.setItem(
            'educontent_english_library_enabled',
            enabled ? 'true' : 'false',
          );
          if (user?.uid) {
            window.localStorage.setItem(
              `educontent_english_library_enabled_${user.uid}`,
              enabled ? 'true' : 'false',
            );
          }
        } catch {
          // Ignore storage error
        }
      }
    },
    [user?.uid],
  );

  const [curiosityLibraryEnabled, setCuriosityLibraryEnabledState] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    try {
      const stored = window.localStorage.getItem('educontent_curiosity_library_enabled');
      return stored === null ? true : stored === 'true';
    } catch {
      return true;
    }
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const key = user?.uid
      ? `educontent_curiosity_library_enabled_${user.uid}`
      : 'educontent_curiosity_library_enabled';
    try {
      const stored = window.localStorage.getItem(key);
      if (stored !== null) {
        setCuriosityLibraryEnabledState(stored === 'true');
      } else {
        const globalStored = window.localStorage.getItem('educontent_curiosity_library_enabled');
        setCuriosityLibraryEnabledState(globalStored === null ? true : globalStored === 'true');
      }
    } catch {
      setCuriosityLibraryEnabledState(true);
    }
  }, [user?.uid]);

  const setCuriosityLibraryEnabled = useCallback(
    (enabled: boolean) => {
      setCuriosityLibraryEnabledState(enabled);
      if (typeof window !== 'undefined') {
        try {
          window.localStorage.setItem(
            'educontent_curiosity_library_enabled',
            enabled ? 'true' : 'false',
          );
          if (user?.uid) {
            window.localStorage.setItem(
              `educontent_curiosity_library_enabled_${user.uid}`,
              enabled ? 'true' : 'false',
            );
          }
        } catch {
          // Ignore storage error
        }
      }
    },
    [user?.uid],
  );

  const [cpnsLibraryEnabled, setCpnsLibraryEnabledState] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    try {
      const stored = window.localStorage.getItem('educontent_cpns_library_enabled');
      return stored === null ? true : stored === 'true';
    } catch {
      return true;
    }
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const key = user?.uid
      ? `educontent_cpns_library_enabled_${user.uid}`
      : 'educontent_cpns_library_enabled';
    try {
      const stored = window.localStorage.getItem(key);
      if (stored !== null) {
        setCpnsLibraryEnabledState(stored === 'true');
      } else {
        const globalStored = window.localStorage.getItem('educontent_cpns_library_enabled');
        setCpnsLibraryEnabledState(globalStored === null ? true : globalStored === 'true');
      }
    } catch {
      setCpnsLibraryEnabledState(true);
    }
  }, [user?.uid]);

  const setCpnsLibraryEnabled = useCallback(
    (enabled: boolean) => {
      setCpnsLibraryEnabledState(enabled);
      if (typeof window !== 'undefined') {
        try {
          window.localStorage.setItem(
            'educontent_cpns_library_enabled',
            enabled ? 'true' : 'false',
          );
          if (user?.uid) {
            window.localStorage.setItem(
              `educontent_cpns_library_enabled_${user.uid}`,
              enabled ? 'true' : 'false',
            );
          }
        } catch {
          // Ignore storage error
        }
      }
    },
    [user?.uid],
  );

  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  const [analyses, setAnalyses] = useState<CurriculumAnalysis[]>([]);
  const [ideas, setIdeas] = useState<ContentIdea[]>([]);
  const [plannerItems, setPlannerItems] = useState<PlannerItem[]>([]);
  const [scripts, setScripts] = useState<ScriptProject[]>([]);
  const [audios, setAudios] = useState<AudioAsset[]>([]);

  const [selectedAnalysisForIdeas, setSelectedAnalysisForIdeas] =
    useState<CurriculumAnalysis | null>(null);
  const [selectedIdeaForScript, setSelectedIdeaForScript] =
    useState<ContentIdea | null>(null);
  const [selectedEnglishTopicForScript, setSelectedEnglishTopicForScript] =
    useState<EnglishTopicHandoff | null>(null);
  const [selectedCuriosityTopicForScript, setSelectedCuriosityTopicForScript] =
    useState<CuriosityTopicHandoff | null>(null);
  const [selectedCpnsTopicForScript, setSelectedCpnsTopicForScript] =
    useState<CpnsTopicHandoff | null>(null);
  const [selectedScriptForVoice, setSelectedScriptForVoice] =
    useState<ScriptProject | null>(null);
  const [selectedScriptToEdit, setSelectedScriptToEdit] =
    useState<ScriptProject | null>(null);
  const [selectedPlanForCaption, setSelectedPlanForCaption] =
    useState<PlannerItem | null>(null);
  const [pendingSocialConnect, setPendingSocialConnect] =
    useState<SocialConnectTarget | null>(null);
  const [deleteConfirmRequest, setDeleteConfirmRequest] =
    useState<DeleteConfirmPayload | null>(null);
  const [duplicateScheduleRequest, setDuplicateScheduleRequest] =
    useState<DuplicateScheduleRequest | null>(null);
  const plannerItemsRef = useRef<PlannerItem[]>(plannerItems);
  useEffect(() => {
    plannerItemsRef.current = plannerItems;
  }, [plannerItems]);

  const requestDeleteConfirm = useCallback((payload: DeleteConfirmPayload) => {
    setDeleteConfirmRequest(payload);
  }, []);

  const clearDeleteConfirm = useCallback(() => {
    setDeleteConfirmRequest(null);
  }, []);

  const runWithOfflineRecovery = useCallback(async <T,>(fn: () => Promise<T>): Promise<T> => {
    try {
      return await fn();
    } catch (firstErr) {
      if (!isTransientOfflineError(firstErr)) {
        throw firstErr;
      }
      await reconnectFirestore();
      await new Promise((resolve) => setTimeout(resolve, 1200));
      try {
        return await fn();
      } catch (secondErr) {
        if (!isTransientOfflineError(secondErr)) {
          throw secondErr;
        }
        await reconnectFirestore();
        await new Promise((resolve) => setTimeout(resolve, 2500));
        return await fn();
      }
    }
  }, []);

  const ensureUserWorkspace = useCallback(async (firebaseUser: User): Promise<UserWorkspace> => {
    const userRef = doc(db, 'users', firebaseUser.uid);
    let snap;
    try {
      snap = await runWithOfflineRecovery(() => getDoc(userRef));
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `users/${firebaseUser.uid}`);
    }

    if (snap.exists()) {
      return snap.data() as UserWorkspace;
    }

    const defaultProfile: UserWorkspace = {
      uid: firebaseUser.uid,
      displayName: clampStr(firebaseUser.displayName || 'Pendidik Kreatif', 120) || 'Pendidik Kreatif',
      email: clampStr(firebaseUser.email || '', 254),
      appName: 'EDUCONTENT STUDIO',
      languagePref: 'id',
      defaultCurriculum: 'Kurikulum Merdeka',
      academicYear: '2026/2027',
      monthlyTarget: 12,
      weeklyTarget: 3,
      aiModelText: 'gemini-4-hydrogen',
      aiModelTts: 'gemini-3.8-flash-tts',
      defaultVoice: 'Kore',
    };

    try {
      await setDoc(userRef, {
        ...defaultProfile,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `users/${firebaseUser.uid}`);
    }

    return defaultProfile;
  }, [runWithOfflineRecovery]);

  const loadAllCollections = useCallback(async (uid: string) => {
    const loadCol = async <T extends { updatedAt?: unknown; createdAt?: unknown }>(
      subcol: string,
    ): Promise<T[]> => {
      const colPath = `users/${uid}/${subcol}`;
      try {
        const snap = await runWithOfflineRecovery(() => {
          const q = query(
            collection(db, colPath),
            where('ownerId', '==', uid),
            limit(500),
          );
          return getDocs(q);
        });
        const items = snap.docs.map((d) => ({ id: d.id, ...d.data() }) as unknown as T);
        return items.sort(
          (a, b) => toMs(b.updatedAt || b.createdAt) - toMs(a.updatedAt || a.createdAt),
        );
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, colPath);
      }
    };

    let [aList, iList, pList, sList, auList] = await Promise.all([
      loadCol<CurriculumAnalysis>('analyses'),
      loadCol<ContentIdea>('ideas'),
      loadCol<PlannerItem>('plannerItems'),
      loadCol<ScriptProject>('scripts'),
      loadCol<AudioAsset>('audios'),
    ]);

    // Enforce Rule 3: Never allow 2 schedules on 1 idea/title; consolidate & prioritize Caption/Upload dates
    const dupGroups = groupDuplicatePlannerItems(pList);
    if (dupGroups.length > 0) {
      let pubPosts: Awaited<ReturnType<typeof listPublishingPosts>> = [];
      let pubJobs: Awaited<ReturnType<typeof listPublicationJobs>> = [];
      try {
        [pubPosts, pubJobs] = await Promise.all([
          listPublishingPosts(uid),
          listPublicationJobs(uid),
        ]);
      } catch {
        // Proceed with planner-only authority if publishing workspace is empty/unavailable
      }

      const uploadDateByPlannerId = new Map<string, string>();
      const uploadDateByIdeaId = new Map<string, string>();
      const uploadDateByTitle = new Map<string, string>();
      const referencedPlannerIds = new Set<string>();

      for (const sc of sList) {
        if (sc.plannerId) referencedPlannerIds.add(sc.plannerId);
      }
      for (const au of auList) {
        if (au.plannerId) referencedPlannerIds.add(au.plannerId);
      }

      for (const post of pubPosts) {
        if (post.linkedPlannerId) referencedPlannerIds.add(post.linkedPlannerId);
        const postJobs = pubJobs.filter((j) => j.postId === post.id && j.status !== 'cancelled');
        const jobDates = postJobs
          .map((j) => j.scheduledDateWib)
          .filter((d) => isFixedScheduleDate(d))
          .sort();
        const cfgDates = PUBLISHING_PLATFORMS.map((plt) =>
          post.platformConfigs?.[plt]?.enabled ? post.platformConfigs[plt]?.scheduledDateWib || '' : '',
        )
          .filter((d) => isFixedScheduleDate(d))
          .sort();
        const uploadDate = jobDates[0] || cfgDates[0] || '';
        if (uploadDate) {
          if (post.linkedPlannerId && !uploadDateByPlannerId.has(post.linkedPlannerId)) {
            uploadDateByPlannerId.set(post.linkedPlannerId, uploadDate);
          }
          if (post.linkedIdeaId && !uploadDateByIdeaId.has(post.linkedIdeaId)) {
            uploadDateByIdeaId.set(post.linkedIdeaId, uploadDate);
          }
          const normTitle = normalizeScheduleTitle(post.title);
          if (normTitle && !uploadDateByTitle.has(normTitle)) {
            uploadDateByTitle.set(normTitle, uploadDate);
          }
        }
      }

      const removedIds = new Set<string>();
      const updatedSurvivorMap = new Map<string, PlannerItem>();
      const rewireMap = new Map<string, string>();

      for (const group of dupGroups) {
        const res = resolveDuplicateScheduleGroup(group, {
          uploadDateByPlannerId,
          uploadDateByIdeaId,
          uploadDateByTitle,
          referencedPlannerIds,
        });

        try {
          await updateDoc(doc(db, `users/${uid}/plannerItems/${res.survivor.id}`), {
            ideaId: res.resolvedIdeaId,
            analysisId: res.resolvedAnalysisId,
            scheduledDate: res.resolvedDate,
            deadlineDate: res.resolvedDeadline,
            weekLabel: res.resolvedWeekLabel,
            monthKey: res.resolvedMonthKey,
            status: res.resolvedStatus,
            notes: res.resolvedNotes,
            updatedAt: serverTimestamp(),
          });
        } catch {
          // Ignore single doc update failure during cleanup
        }

        updatedSurvivorMap.set(res.survivor.id, {
          ...res.survivor,
          ideaId: res.resolvedIdeaId,
          analysisId: res.resolvedAnalysisId,
          scheduledDate: res.resolvedDate,
          deadlineDate: res.resolvedDeadline,
          weekLabel: res.resolvedWeekLabel,
          monthKey: res.resolvedMonthKey,
          status: res.resolvedStatus,
          notes: res.resolvedNotes,
          updatedAt: new Date().toISOString(),
        });

        for (const dup of res.duplicatesToRemove) {
          removedIds.add(dup.id);
          rewireMap.set(dup.id, res.survivor.id);
          try {
            await deleteDoc(doc(db, `users/${uid}/plannerItems/${dup.id}`));
          } catch {
            // Ignore cleanup failure
          }
        }
      }

      if (rewireMap.size > 0) {
        sList = await Promise.all(
          sList.map(async (sc) => {
            const nextPid = sc.plannerId ? rewireMap.get(sc.plannerId) : undefined;
            if (!nextPid) return sc;
            try {
              await updateDoc(doc(db, `users/${uid}/scripts/${sc.id}`), {
                plannerId: nextPid,
                updatedAt: serverTimestamp(),
              });
            } catch {
              // ignore
            }
            return { ...sc, plannerId: nextPid };
          }),
        );
      }

      pList = pList
        .filter((item) => !removedIds.has(item.id))
        .map((item) => updatedSurvivorMap.get(item.id) || item);
    }

    setAnalyses(aList);
    setIdeas(iList);
    setPlannerItems(pList);
    setScripts(sList);
    setAudios(auList);
  }, [runWithOfflineRecovery]);

  const refreshWorkspaceData = useCallback(async () => {
    if (!user) return;
    setLoadingData(true);
    setAuthError('');
    try {
      const ws = await ensureUserWorkspace(user);
      setWorkspace(ws);
      await loadAllCollections(user.uid);
    } catch (err) {
      setAuthError(
        isTransientOfflineError(err)
          ? 'Koneksi ke database sedang terputus. Periksa jaringan internet Anda lalu klik Hubungkan Ulang.'
          : 'Gagal memuat data ruang kerja dari Firestore.',
      );
    } finally {
      setLoadingData(false);
    }
  }, [user, ensureUserWorkspace, loadAllCollections]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      setAuthError('');
      if (firebaseUser) {
        setLoadingData(true);
        try {
          const ws = await ensureUserWorkspace(firebaseUser);
          setWorkspace(ws);
          await loadAllCollections(firebaseUser.uid);
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          setAuthError(
            isTransientOfflineError(err)
              ? 'Koneksi ke database sedang terputus. Periksa jaringan internet Anda lalu klik Hubungkan Ulang.'
              : msg,
          );
        } finally {
          setLoadingData(false);
          setAuthReady(true);
        }
      } else {
        clearYouTubeAccessToken();
        setWorkspace(null);
        setAnalyses([]);
        setIdeas([]);
        setPlannerItems([]);
        setScripts([]);
        setAudios([]);
        setAuthReady(true);
      }
    });
    return unsub;
  }, [ensureUserWorkspace, loadAllCollections]);

  const loginRequestIdRef = useRef(0);

  const loginWithGoogle = useCallback(async () => {
    const requestId = ++loginRequestIdRef.current;
    setAuthError('');
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code || '')
          : '';
      const msg = err instanceof Error ? err.message : String(err || '');
      const isCancelledPopup =
        code.includes('cancelled-popup-request') || msg.includes('cancelled-popup-request');

      if (isCancelledPopup && requestId !== loginRequestIdRef.current) {
        return;
      }

      setAuthError(getFriendlyAuthErrorMessage(err));
    }
  }, []);

  const logout = useCallback(async () => {
    clearYouTubeAccessToken();
    await signOut(auth);
    setActiveModule('dashboard');
  }, []);

  // --- CRUD: Analyses ---
  const saveAnalysis = useCallback(
    async (
      payload: Omit<CurriculumAnalysis, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
    ): Promise<CurriculumAnalysis> => {
      if (!user) throw new Error('Pengguna belum masuk.');
      const id = makeDocId('anl');
      const path = `users/${user.uid}/analyses`;
      const docData = {
        ownerId: user.uid,
        title: clampStr(payload.title || `${payload.subject} - ${payload.topic}`, 200) || 'Analisis Materi',
        curriculum: clampStr(payload.curriculum, 100),
        academicYear: clampStr(payload.academicYear, 30),
        gradeLevel: Math.min(Math.max(Number(payload.gradeLevel) || 4, 1), 6),
        phase: payload.phase,
        subject: clampStr(payload.subject, 100),
        topic: clampStr(payload.topic, 500),
        referenceDocName: clampStr(payload.referenceDocName, 255),
        hasReferenceDoc: Boolean(payload.hasReferenceDoc),
        isVerifiedAgainstDoc: Boolean(payload.isVerifiedAgainstDoc),
        verificationNote: clampStr(payload.verificationNote, 1500),
        relevantMaterials: clampStrArr(payload.relevantMaterials, 15, 500),
        learningOutcomes: clampStr(payload.learningOutcomes, 4000),
        learningObjectives: clampStrArr(payload.learningObjectives, 15, 500),
        conceptMap: clampStrArr(payload.conceptMap, 20, 500),
        studentDifficulties: clampStrArr(payload.studentDifficulties, 15, 500),
        dailyLifeConnections: clampStrArr(payload.dailyLifeConnections, 15, 500),
        crossCurricularLinks: clampStrArr(payload.crossCurricularLinks, 15, 500),
        videoOpportunities: clampStrArr(payload.videoOpportunities, 15, 500),
      };

      try {
        await setDoc(doc(db, path, id), {
          ...docData,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `${path}/${id}`);
      }

      const created: CurriculumAnalysis = {
        id,
        ...docData,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      setAnalyses((prev) => [created, ...prev]);
      return created;
    },
    [user],
  );

  const deleteAnalysis = useCallback(
    async (analysisId: string) => {
      if (!user) return;
      const path = `users/${user.uid}/analyses/${analysisId}`;
      try {
        await deleteDoc(doc(db, path));
        setAnalyses((prev) => prev.filter((item) => item.id !== analysisId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    },
    [user],
  );

  // --- CRUD: Ideas ---
  const saveIdea = useCallback(
    async (
      payload: Omit<ContentIdea, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
    ): Promise<ContentIdea> => {
      if (!user) throw new Error('Pengguna belum masuk.');
      const id = makeDocId('ide');
      const path = `users/${user.uid}/ideas`;
      const docData = {
        ownerId: user.uid,
        analysisId: clampStr(payload.analysisId, 128),
        title: clampStr(payload.title, 200) || 'Ide Konten Edukasi',
        mainTopic: clampStr(payload.mainTopic, 200) || 'Materi SD',
        targetAudience: clampStr(payload.targetAudience, 200) || 'Siswa SD',
        hook: clampStr(payload.hook, 1000) || '-',
        angle: clampStr(payload.angle, 1000) || '-',
        summary: clampStr(payload.summary, 3000) || '-',
        keyMessage: clampStr(payload.keyMessage, 1000) || '-',
        format: normalizeIdeaFormat(payload.format),
        estimatedDuration: clampStr(payload.estimatedDuration, 60) || '2 menit',
        visualSuggestions: clampStr(payload.visualSuggestions, 2000) || '-',
        whyWorthCreating: clampStr(payload.whyWorthCreating, 1500) || '-',
        status: normalizeIdeaStatus(payload.status),
      };

      try {
        await setDoc(doc(db, path, id), {
          ...docData,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `${path}/${id}`);
      }

      const created: ContentIdea = {
        id,
        ...docData,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      setIdeas((prev) => [created, ...prev]);
      return created;
    },
    [user],
  );

  const updateIdea = useCallback(
    async (
      ideaId: string,
      patch: Partial<Omit<ContentIdea, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>>,
    ) => {
      if (!user) return;
      const path = `users/${user.uid}/ideas/${ideaId}`;
      const previousIdea = ideas.find((item) => item.id === ideaId);
      const cleanPatch: Record<string, unknown> = { updatedAt: serverTimestamp() };
      const nextTitle = patch.title !== undefined ? clampStr(patch.title, 200) : undefined;
      if (nextTitle !== undefined) cleanPatch.title = nextTitle;
      if (patch.mainTopic !== undefined) cleanPatch.mainTopic = clampStr(patch.mainTopic, 200);
      if (patch.targetAudience !== undefined) cleanPatch.targetAudience = clampStr(patch.targetAudience, 200);
      if (patch.hook !== undefined) cleanPatch.hook = clampStr(patch.hook, 1000);
      if (patch.angle !== undefined) cleanPatch.angle = clampStr(patch.angle, 1000);
      if (patch.summary !== undefined) cleanPatch.summary = clampStr(patch.summary, 3000);
      if (patch.keyMessage !== undefined) cleanPatch.keyMessage = clampStr(patch.keyMessage, 1000);
      const normalizedFormat = patch.format !== undefined ? normalizeIdeaFormat(patch.format) : undefined;
      if (normalizedFormat !== undefined) cleanPatch.format = normalizedFormat;
      if (patch.estimatedDuration !== undefined) cleanPatch.estimatedDuration = clampStr(patch.estimatedDuration, 60);
      if (patch.visualSuggestions !== undefined) cleanPatch.visualSuggestions = clampStr(patch.visualSuggestions, 2000);
      if (patch.whyWorthCreating !== undefined) cleanPatch.whyWorthCreating = clampStr(patch.whyWorthCreating, 1500);
      if (patch.status !== undefined) cleanPatch.status = normalizeIdeaStatus(patch.status);

      try {
        await updateDoc(doc(db, path), cleanPatch);
        setIdeas((prev) =>
          prev.map((item) =>
            item.id === ideaId
              ? {
                  ...item,
                  ...patch,
                  ...(nextTitle !== undefined ? { title: nextTitle } : {}),
                  ...(normalizedFormat !== undefined ? { format: normalizedFormat } : {}),
                  updatedAt: new Date().toISOString(),
                }
              : item,
          ),
        );

        // If the idea has no script yet, keep linked schedule title aligned when editing the idea title.
        // Once a script exists, saveScript owns the schedule title so script renames remain authoritative.
        const hasLinkedScript = scripts.some((s) => s.ideaId === ideaId);
        if (nextTitle && nextTitle.trim().length > 0 && !hasLinkedScript) {
          const prevIdeaTitleNorm = normalizeScheduleTitle(previousIdea?.title);
          const matchedPlans = plannerItemsRef.current.filter(
            (p) =>
              p.ideaId === ideaId ||
              (!p.ideaId &&
                prevIdeaTitleNorm.length > 0 &&
                normalizeScheduleTitle(p.title) === prevIdeaTitleNorm),
          );
          const updatedPlanEntries = new Map<string, Partial<PlannerItem>>();
          for (const plan of matchedPlans) {
            const needsTitleUpdate = plan.title.trim() !== nextTitle.trim();
            const needsIdeaLink = !plan.ideaId;
            if (!needsTitleUpdate && !needsIdeaLink) continue;
            const planPatch: Record<string, unknown> = { updatedAt: serverTimestamp() };
            const localPatch: Partial<PlannerItem> = { updatedAt: new Date().toISOString() };
            if (needsTitleUpdate) {
              planPatch.title = nextTitle;
              localPatch.title = nextTitle;
            }
            if (needsIdeaLink) {
              planPatch.ideaId = ideaId;
              localPatch.ideaId = ideaId;
            }
            try {
              await updateDoc(doc(db, `users/${user.uid}/plannerItems/${plan.id}`), planPatch);
              updatedPlanEntries.set(plan.id, localPatch);
            } catch {
              // Ignore if linked planner item no longer exists
            }
          }
          if (updatedPlanEntries.size > 0) {
            plannerItemsRef.current = plannerItemsRef.current.map((item) => {
              const pPatch = updatedPlanEntries.get(item.id);
              return pPatch ? { ...item, ...pPatch } : item;
            });
            setPlannerItems((prev) =>
              prev.map((item) => {
                const pPatch = updatedPlanEntries.get(item.id);
                return pPatch ? { ...item, ...pPatch } : item;
              }),
            );
          }
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [user, ideas, scripts],
  );

  const deleteIdea = useCallback(
    async (ideaId: string) => {
      if (!user) return;
      const path = `users/${user.uid}/ideas/${ideaId}`;
      try {
        await deleteDoc(doc(db, path));
        setIdeas((prev) => prev.filter((item) => item.id !== ideaId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    },
    [user],
  );

  // --- CRUD: Planner ---
  const plannerStatusToIdeaStatus = (status: PlannerStatus): IdeaStatus => {
    if (status === 'Selesai Dipublikasikan') return 'completed';
    if (status === 'Penulisan Naskah' || status === 'Audio Selesai' || status === 'Editing') {
      return 'in_production';
    }
    return 'planned';
  };

  const savePlannerItem = useCallback(
    async (
      payload: Omit<PlannerItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
      options?: {
        skipDuplicateCheck?: boolean;
        source?: 'manual' | 'auto' | 'caption' | 'upload';
        plannerId?: string;
      },
    ): Promise<PlannerItem> => {
      if (!user) throw new Error('Pengguna belum masuk.');
      const source = options?.source || 'manual';
      const hasFixedPayloadDate = isFixedScheduleDate(payload.scheduledDate);
      const safeScheduledDate =
        source === 'auto' && !hasFixedPayloadDate
          ? UNSCHEDULED_DATE_SENTINEL
          : hasFixedPayloadDate
          ? clampStr(payload.scheduledDate, 20)
          : UNSCHEDULED_DATE_SENTINEL;
      const safeDeadlineDate = isFixedScheduleDate(payload.deadlineDate)
        ? clampStr(payload.deadlineDate, 20)
        : safeScheduledDate;
      const safeWeekLabel = isFixedScheduleDate(safeScheduledDate)
        ? clampStr(payload.weekLabel, 40) || computeWeekLabelFromDate(safeScheduledDate)
        : 'Belum Ditanggali';
      const safeMonthKey = isFixedScheduleDate(safeScheduledDate)
        ? clampStr(payload.monthKey, 10) || safeScheduledDate.slice(0, 7)
        : UNSCHEDULED_MONTH_KEY;

      const docData = {
        ownerId: user.uid,
        ideaId: clampStr(payload.ideaId, 128),
        analysisId: clampStr(payload.analysisId, 128),
        title: clampStr(payload.title, 200) || 'Jadwal Konten',
        format: clampStr(payload.format, 80) || 'Video edukasi singkat',
        scheduledDate: safeScheduledDate,
        deadlineDate: safeDeadlineDate,
        weekLabel: safeWeekLabel,
        monthKey: safeMonthKey,
        status: normalizePlannerStatus(payload.status),
        notes: clampStr(payload.notes, 1500),
      };

      const createNewDoc = async (): Promise<PlannerItem> => {
        const id = makeDocId('pln');
        const path = `users/${user.uid}/plannerItems`;
        try {
          await setDoc(doc(db, path, id), {
            ...docData,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `${path}/${id}`);
        }

        if (docData.ideaId) {
          const nextIdeaStatus = plannerStatusToIdeaStatus(docData.status);
          try {
            await updateDoc(doc(db, `users/${user.uid}/ideas/${docData.ideaId}`), {
              status: nextIdeaStatus,
              updatedAt: serverTimestamp(),
            });
            setIdeas((prev) =>
              prev.map((item) =>
                item.id === docData.ideaId
                  ? { ...item, status: nextIdeaStatus, updatedAt: new Date().toISOString() }
                  : item,
              ),
            );
          } catch {
            // Ignore if linked idea was already deleted
          }
        }

        const created: PlannerItem = {
          id,
          ...docData,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
        plannerItemsRef.current = [created, ...plannerItemsRef.current];
        setPlannerItems((prev) => [created, ...prev]);
        return created;
      };

      const consolidateExistingMatches = async (
        matches: PlannerItem[],
        targetId: string,
        chosenDate: string,
      ): Promise<PlannerItem> => {
        const survivor = matches.find((m) => m.id === targetId) || matches[0];
        const extras = matches.filter((m) => m.id !== survivor.id);
        const resolvedDate = isFixedScheduleDate(chosenDate)
          ? clampStr(chosenDate, 20)
          : isFixedScheduleDate(survivor.scheduledDate)
          ? survivor.scheduledDate
          : UNSCHEDULED_DATE_SENTINEL;
        const resolvedDeadline = isFixedScheduleDate(resolvedDate)
          ? resolvedDate
          : UNSCHEDULED_DATE_SENTINEL;
        const resolvedWeekLabel = computeWeekLabelFromDate(resolvedDate);
        const resolvedMonthKey = isFixedScheduleDate(resolvedDate)
          ? resolvedDate.slice(0, 7)
          : UNSCHEDULED_MONTH_KEY;
        const resolvedStatus = pickHigherPlannerStatus([
          ...matches.map((m) => m.status),
          docData.status,
        ]);
        const resolvedIdeaId =
          survivor.ideaId || docData.ideaId || matches.map((m) => m.ideaId).find(Boolean) || '';
        const resolvedAnalysisId =
          survivor.analysisId ||
          docData.analysisId ||
          matches.map((m) => m.analysisId).find(Boolean) ||
          '';

        const mergedNotes = (() => {
          const allNotes = [docData.notes, ...matches.map((m) => m.notes)]
            .map((n) => (n || '').trim())
            .filter(
              (n) =>
                n.length > 0 && !(isFixedScheduleDate(resolvedDate) && isAutoScheduleNote(n)),
            );
          return Array.from(new Set(allNotes)).join('\n').slice(0, 1500);
        })();

        const patch = {
          scheduledDate: resolvedDate,
          deadlineDate: resolvedDeadline,
          weekLabel: resolvedWeekLabel,
          monthKey: resolvedMonthKey,
          status: resolvedStatus,
          ideaId: resolvedIdeaId,
          analysisId: resolvedAnalysisId,
          notes: mergedNotes,
        };

        await updateDoc(doc(db, `users/${user.uid}/plannerItems/${survivor.id}`), {
          ...patch,
          updatedAt: serverTimestamp(),
        });

        for (const extra of extras) {
          try {
            await deleteDoc(doc(db, `users/${user.uid}/plannerItems/${extra.id}`));
          } catch {
            // ignore duplicate delete error
          }
        }

        const extraIds = new Set(extras.map((e) => e.id));
        const updated: PlannerItem = {
          ...survivor,
          ...patch,
          updatedAt: new Date().toISOString(),
        };
        plannerItemsRef.current = plannerItemsRef.current
          .filter((item) => !extraIds.has(item.id))
          .map((item) => (item.id === survivor.id ? updated : item));
        setPlannerItems((prev) =>
          prev
            .filter((item) => !extraIds.has(item.id))
            .map((item) => (item.id === survivor.id ? updated : item)),
        );
        return updated;
      };

      // Find any existing schedules matching ideaId, plannerId, or normalized title
      const rawMatches = findDuplicatePlannerItems(plannerItemsRef.current, {
        ideaId: docData.ideaId,
        title: docData.title,
      });
      const plannerIdMatch = options?.plannerId
        ? plannerItemsRef.current.find((p) => p.id === options.plannerId)
        : undefined;
      const matches = plannerIdMatch
        ? [plannerIdMatch, ...rawMatches.filter((m) => m.id !== plannerIdMatch.id)]
        : rawMatches;

      if (matches.length > 0) {
        // Rule 1 & 3: Auto-schedule never creates a duplicate or overwrites an existing date
        if (source === 'auto') {
          return matches[0];
        }

        // Rule 2 & 3: Caption & Upload dates immediately fix/update the single schedule & purge duplicates
        if (source === 'caption' || source === 'upload' || options?.skipDuplicateCheck) {
          return await consolidateExistingMatches(
            matches,
            plannerIdMatch?.id || matches[0].id,
            docData.scheduledDate,
          );
        }

        // Manual save: open confirmation modal (no "Jadwalkan 2x" option)
        return await new Promise<PlannerItem>((resolve, reject) => {
          setDuplicateScheduleRequest({
            existingMatches: matches,
            proposed: {
              ideaId: docData.ideaId,
              analysisId: docData.analysisId,
              title: docData.title,
              format: docData.format,
              scheduledDate: docData.scheduledDate,
              deadlineDate: docData.deadlineDate,
              weekLabel: docData.weekLabel,
              monthKey: docData.monthKey,
              status: docData.status,
              notes: docData.notes,
            },
            onResolve: async (decision) => {
              try {
                if (decision.action === 'cancel') {
                  setDuplicateScheduleRequest(null);
                  resolve(matches[0]);
                  return;
                }
                const updated = await consolidateExistingMatches(
                  matches,
                  decision.targetId,
                  decision.scheduledDate,
                );
                setDuplicateScheduleRequest(null);
                resolve(updated);
              } catch (err) {
                setDuplicateScheduleRequest(null);
                reject(err);
              }
            },
          });
        });
      }

      return await createNewDoc();
    },
    [user],
  );

  const updatePlannerItem = useCallback(
    async (
      plannerId: string,
      patch: Partial<Omit<PlannerItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>>,
    ) => {
      if (!user) return;
      const path = `users/${user.uid}/plannerItems/${plannerId}`;
      const cleanPatch: Record<string, unknown> = { updatedAt: serverTimestamp() };
      if (patch.ideaId !== undefined) cleanPatch.ideaId = clampStr(patch.ideaId, 128);
      if (patch.analysisId !== undefined) cleanPatch.analysisId = clampStr(patch.analysisId, 128);
      if (patch.title !== undefined) cleanPatch.title = clampStr(patch.title, 200);
      if (patch.format !== undefined) cleanPatch.format = clampStr(patch.format, 80);
      if (patch.scheduledDate !== undefined) cleanPatch.scheduledDate = clampStr(patch.scheduledDate, 20);
      if (patch.deadlineDate !== undefined) cleanPatch.deadlineDate = clampStr(patch.deadlineDate, 20);
      if (patch.weekLabel !== undefined) cleanPatch.weekLabel = clampStr(patch.weekLabel, 40);
      if (patch.monthKey !== undefined) cleanPatch.monthKey = clampStr(patch.monthKey, 10);
      if (patch.status !== undefined) cleanPatch.status = patch.status;
      if (patch.notes !== undefined) cleanPatch.notes = clampStr(patch.notes, 1500);

      const existingItem = plannerItems.find((p) => p.id === plannerId);
      const targetIdeaId = patch.ideaId !== undefined ? patch.ideaId : existingItem?.ideaId;

      try {
        await updateDoc(doc(db, path), cleanPatch);
        const updatedAtIso = new Date().toISOString();
        plannerItemsRef.current = plannerItemsRef.current.map((item) =>
          item.id === plannerId ? { ...item, ...patch, updatedAt: updatedAtIso } : item,
        );
        setPlannerItems((prev) =>
          prev.map((item) =>
            item.id === plannerId
              ? { ...item, ...patch, updatedAt: updatedAtIso }
              : item,
          ),
        );

        if (patch.status !== undefined && targetIdeaId) {
          const nextIdeaStatus = plannerStatusToIdeaStatus(patch.status);
          try {
            await updateDoc(doc(db, `users/${user.uid}/ideas/${targetIdeaId}`), {
              status: nextIdeaStatus,
              updatedAt: serverTimestamp(),
            });
            setIdeas((prev) =>
              prev.map((item) =>
                item.id === targetIdeaId
                  ? { ...item, status: nextIdeaStatus, updatedAt: new Date().toISOString() }
                  : item,
              ),
            );
          } catch {
            // Ignore if linked idea was already deleted
          }
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [user, plannerItems],
  );

  const deletePlannerItem = useCallback(
    async (plannerId: string) => {
      if (!user) return;
      const path = `users/${user.uid}/plannerItems/${plannerId}`;
      const existingItem = plannerItems.find((p) => p.id === plannerId);
      try {
        await deleteDoc(doc(db, path));
        const remaining = plannerItems.filter((item) => item.id !== plannerId);
        plannerItemsRef.current = remaining;
        setPlannerItems(remaining);

        const normalizedPlanTitle = (existingItem?.title || '').trim().toLowerCase();
        const linkedIdea = existingItem?.ideaId
          ? ideas.find((i) => i.id === existingItem.ideaId)
          : normalizedPlanTitle
          ? ideas.find((i) => (i.title || '').trim().toLowerCase() === normalizedPlanTitle)
          : undefined;

        if (linkedIdea) {
          const linkedTitle = (linkedIdea.title || '').trim().toLowerCase();
          const stillReferenced = remaining.some(
            (p) =>
              p.ideaId === linkedIdea.id ||
              (!p.ideaId && linkedTitle.length > 0 && (p.title || '').trim().toLowerCase() === linkedTitle),
          );
          const hasScriptForIdea = scripts.some(
            (s) =>
              s.ideaId === linkedIdea.id ||
              (!s.ideaId && linkedTitle.length > 0 && (s.title || '').trim().toLowerCase() === linkedTitle),
          );
          if (!stillReferenced) {
            const fallbackStatus = hasScriptForIdea ? 'in_production' : 'draft';
            try {
              await updateDoc(doc(db, `users/${user.uid}/ideas/${linkedIdea.id}`), {
                status: fallbackStatus,
                updatedAt: serverTimestamp(),
              });
              setIdeas((prev) =>
                prev.map((item) =>
                  item.id === linkedIdea.id
                    ? { ...item, status: fallbackStatus, updatedAt: new Date().toISOString() }
                    : item,
                ),
              );
            } catch {
              // Ignore if linked idea no longer exists
            }
          }
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    },
    [user, ideas, plannerItems, scripts],
  );

  // --- CRUD: Scripts & Versions ---
  const saveScript = useCallback(
    async (
      payload: Omit<ScriptProject, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
      existingId?: string,
    ): Promise<ScriptProject> => {
      if (!user) throw new Error('Pengguna belum masuk.');
      const id = existingId || makeDocId('scr');
      const colPath = `users/${user.uid}/scripts`;
      const docData = {
        ownerId: user.uid,
        ideaId: clampStr(payload.ideaId, 128),
        analysisId: clampStr(payload.analysisId, 128),
        plannerId: clampStr(payload.plannerId, 128),
        title: clampStr(payload.title, 200) || 'Naskah Baru',
        targetAudience: clampStr(payload.targetAudience, 200),
        platform: clampStr(payload.platform, 80),
        duration: clampStr(payload.duration, 60),
        languageStyle: clampStr(payload.languageStyle, 80),
        narratorCharacter: clampStr(payload.narratorCharacter, 120),
        deliveryStyle: clampStr(payload.deliveryStyle, 120),
        keyMessage: clampStr(payload.keyMessage, 1000),
        generatedPrompt: clampStr(payload.generatedPrompt, 12000),
        narrationText: clampStr(payload.narrationText, 25000),
        visualDirections: clampStr(payload.visualDirections, 15000),
        latestVersionNumber: Math.min(Math.max(Number(payload.latestVersionNumber) || 1, 1), 1000),
      };

      const previousScript = existingId ? scripts.find((s) => s.id === existingId) : undefined;
      const linkedIdea = docData.ideaId ? ideas.find((i) => i.id === docData.ideaId) : undefined;

      const syncIdeaAndPlanner = async () => {
        if (docData.ideaId) {
          if (linkedIdea && linkedIdea.status !== 'completed' && linkedIdea.status !== 'in_production') {
            try {
              await updateDoc(doc(db, `users/${user.uid}/ideas/${docData.ideaId}`), {
                status: 'in_production',
                updatedAt: serverTimestamp(),
              });
              setIdeas((prev) =>
                prev.map((item) =>
                  item.id === docData.ideaId
                    ? { ...item, status: 'in_production', updatedAt: new Date().toISOString() }
                    : item,
                ),
              );
            } catch {
              // Ignore if linked idea no longer exists
            }
          }
        }

        const matchedPlans = findLinkedPlannerItemsForScript(plannerItemsRef.current, {
          plannerId: docData.plannerId,
          previousPlannerId: previousScript?.plannerId,
          ideaId: docData.ideaId,
          previousScriptTitle: previousScript?.title,
          linkedIdeaTitle: linkedIdea?.title,
        });

        const updatedPlanEntries = new Map<string, Partial<PlannerItem>>();
        for (const linkedPlan of matchedPlans) {
          const needsTitleUpdate = linkedPlan.title.trim() !== docData.title.trim();
          const needsStatusUpdate =
            docData.narrationText.trim().length > 0 &&
            (linkedPlan.status === 'Backlog' || linkedPlan.status === 'Terjadwal');
          const needsIdeaLink = !linkedPlan.ideaId && Boolean(docData.ideaId);

          if (!needsTitleUpdate && !needsStatusUpdate && !needsIdeaLink) continue;

          const planPatch: Record<string, unknown> = {
            updatedAt: serverTimestamp(),
          };
          const localPatch: Partial<PlannerItem> = {
            updatedAt: new Date().toISOString(),
          };
          if (needsTitleUpdate) {
            planPatch.title = docData.title;
            localPatch.title = docData.title;
          }
          if (needsStatusUpdate) {
            planPatch.status = 'Penulisan Naskah';
            localPatch.status = 'Penulisan Naskah';
          }
          if (needsIdeaLink) {
            planPatch.ideaId = docData.ideaId;
            localPatch.ideaId = docData.ideaId;
          }

          try {
            await updateDoc(doc(db, `users/${user.uid}/plannerItems/${linkedPlan.id}`), planPatch);
            updatedPlanEntries.set(linkedPlan.id, localPatch);
          } catch {
            // Ignore if linked planner item no longer exists
          }
        }

        if (updatedPlanEntries.size > 0) {
          plannerItemsRef.current = plannerItemsRef.current.map((item) => {
            const pPatch = updatedPlanEntries.get(item.id);
            return pPatch ? { ...item, ...pPatch } : item;
          });
          setPlannerItems((prev) =>
            prev.map((item) => {
              const pPatch = updatedPlanEntries.get(item.id);
              return pPatch ? { ...item, ...pPatch } : item;
            }),
          );
        }
      };

      if (existingId) {
        try {
          const { ownerId: _omit, ...updatable } = docData;
          await updateDoc(doc(db, colPath, existingId), {
            ...updatable,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `${colPath}/${existingId}`);
        }
        const updated: ScriptProject = {
          id: existingId,
          ...docData,
          updatedAt: new Date().toISOString(),
        };
        setScripts((prev) =>
          prev.map((s) => (s.id === existingId ? { ...s, ...updated } : s)),
        );
        await syncIdeaAndPlanner();
        return updated;
      }

      try {
        await setDoc(doc(db, colPath, id), {
          ...docData,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `${colPath}/${id}`);
      }

      const created: ScriptProject = {
        id,
        ...docData,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      setScripts((prev) => [created, ...prev]);
      await syncIdeaAndPlanner();
      return created;
    },
    [user, ideas, scripts],
  );

  const saveScriptVersion = useCallback(
    async (
      scriptId: string,
      versionData: Omit<ScriptVersion, 'id' | 'ownerId' | 'createdAt'>,
    ): Promise<ScriptVersion> => {
      if (!user) throw new Error('Pengguna belum masuk.');
      const versionId = makeDocId('ver');
      const path = `users/${user.uid}/scripts/${scriptId}/versions`;
      const docData = {
        ownerId: user.uid,
        versionNumber: Math.min(Math.max(Number(versionData.versionNumber) || 1, 1), 1000),
        label: clampStr(versionData.label, 120) || `Versi ${versionData.versionNumber}`,
        narrationText: clampStr(versionData.narrationText, 25000),
        visualDirections: clampStr(versionData.visualDirections, 15000),
        generatedPrompt: clampStr(versionData.generatedPrompt, 12000),
      };

      try {
        await setDoc(doc(db, path, versionId), {
          ...docData,
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `${path}/${versionId}`);
      }

      return {
        id: versionId,
        ...docData,
        createdAt: new Date().toISOString(),
      };
    },
    [user],
  );

  const loadScriptVersions = useCallback(
    async (scriptId: string): Promise<ScriptVersion[]> => {
      if (!user) return [];
      const path = `users/${user.uid}/scripts/${scriptId}/versions`;
      try {
        const q = query(
          collection(db, path),
          where('ownerId', '==', user.uid),
          limit(30),
        );
        const snap = await getDocs(q);
        const vers = snap.docs.map((d) => ({ id: d.id, ...d.data() }) as ScriptVersion);
        return vers.sort((a, b) => b.versionNumber - a.versionNumber);
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, path);
      }
    },
    [user],
  );

  const deleteScript = useCallback(
    async (scriptId: string) => {
      if (!user) return;
      const path = `users/${user.uid}/scripts/${scriptId}`;
      try {
        await deleteDoc(doc(db, path));
        setScripts((prev) => prev.filter((item) => item.id !== scriptId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    },
    [user],
  );

  // --- CRUD: Audios ---
  const saveAudioAsset = useCallback(
    async (
      payload: Omit<AudioAsset, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
      fixedId?: string,
    ): Promise<AudioAsset> => {
      if (!user) throw new Error('Pengguna belum masuk.');
      const id = fixedId || makeDocId('aud');
      const path = `users/${user.uid}/audios`;
      const docData = {
        ownerId: user.uid,
        scriptId: clampStr(payload.scriptId, 128),
        ideaId: clampStr(payload.ideaId, 128),
        plannerId: clampStr(payload.plannerId, 128),
        title: clampStr(payload.title, 200) || 'Audio Narasi',
        spokenText: clampStr(payload.spokenText, 25000) || '-',
        language: clampStr(payload.language, 40) || 'Bahasa Indonesia',
        model: clampStr(payload.model, 80) || 'gemini-3.8-flash-tts',
        voiceName: clampStr(payload.voiceName, 40) || 'Kore',
        speakingStyle: clampStr(payload.speakingStyle, 120),
        intonation: clampStr(payload.intonation, 80),
        speakingRate: clampStr(payload.speakingRate, 40),
        emotion: clampStr(payload.emotion, 80),
        storageUrl: clampStr(payload.storageUrl, 1000),
        storagePath: clampStr(payload.storagePath, 400),
        durationSec: Number(payload.durationSec) || 0,
        sizeBytes: Math.max(0, Math.round(Number(payload.sizeBytes) || 0)),
      };

      try {
        await setDoc(doc(db, path, id), {
          ...docData,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `${path}/${id}`);
      }

      const created: AudioAsset = {
        id,
        ...docData,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      setAudios((prev) => [created, ...prev]);
      return created;
    },
    [user],
  );

  const deleteAudioAsset = useCallback(
    async (audioId: string) => {
      if (!user) return;
      const path = `users/${user.uid}/audios/${audioId}`;
      try {
        await deleteDoc(doc(db, path));
        await deleteAudioBlobLocal(audioId);
        setAudios((prev) => prev.filter((item) => item.id !== audioId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    },
    [user],
  );

  // --- Settings ---
  const updateSettings = useCallback(
    async (
      patch: Partial<
        Pick<
          UserWorkspace,
          | 'displayName'
          | 'appName'
          | 'languagePref'
          | 'defaultCurriculum'
          | 'academicYear'
          | 'monthlyTarget'
          | 'weeklyTarget'
          | 'aiModelText'
          | 'aiModelTts'
          | 'defaultVoice'
        >
      >,
    ) => {
      if (!user || !workspace) return;
      const path = `users/${user.uid}`;
      const cleanPatch: Record<string, unknown> = { updatedAt: serverTimestamp() };
      if (patch.displayName !== undefined) cleanPatch.displayName = clampStr(patch.displayName, 120) || workspace.displayName;
      if (patch.appName !== undefined) cleanPatch.appName = clampStr(patch.appName, 80) || workspace.appName;
      if (patch.languagePref !== undefined) cleanPatch.languagePref = patch.languagePref;
      if (patch.defaultCurriculum !== undefined) cleanPatch.defaultCurriculum = clampStr(patch.defaultCurriculum, 100);
      if (patch.academicYear !== undefined) cleanPatch.academicYear = clampStr(patch.academicYear, 30);
      if (patch.monthlyTarget !== undefined) cleanPatch.monthlyTarget = Math.min(Math.max(Math.round(patch.monthlyTarget), 1), 500);
      if (patch.weeklyTarget !== undefined) cleanPatch.weeklyTarget = Math.min(Math.max(Math.round(patch.weeklyTarget), 1), 100);
      if (patch.aiModelText !== undefined) cleanPatch.aiModelText = clampStr(patch.aiModelText, 80);
      if (patch.aiModelTts !== undefined) cleanPatch.aiModelTts = clampStr(patch.aiModelTts, 80);
      if (patch.defaultVoice !== undefined) cleanPatch.defaultVoice = clampStr(patch.defaultVoice, 40);

      try {
        await updateDoc(doc(db, path), cleanPatch);
        setWorkspace((prev) => (prev ? { ...prev, ...patch } : prev));
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [user, workspace],
  );

  const recentActivities: ActivityEntry[] = React.useMemo(() => {
    const entries: ActivityEntry[] = [
      ...analyses.map((a) => ({
        id: `anl-${a.id}`,
        type: 'analisis' as const,
        title: a.title,
        subtitle: `Analisis · Kelas ${a.gradeLevel} ${a.subject}`,
        timestampMs: toMs(a.updatedAt || a.createdAt),
        targetModule: 'analisis' as ModuleKey,
      })),
      ...ideas.map((i) => ({
        id: `ide-${i.id}`,
        type: 'ide' as const,
        title: i.title,
        subtitle: `Ide Konten · ${i.format}`,
        timestampMs: toMs(i.updatedAt || i.createdAt),
        targetModule: 'bank-ide' as ModuleKey,
      })),
      ...plannerItems.map((p) => ({
        id: `pln-${p.id}`,
        type: 'planner' as const,
        title: p.title,
        subtitle: `Planner · ${p.status}`,
        timestampMs: toMs(p.updatedAt || p.createdAt),
        targetModule: 'planner' as ModuleKey,
      })),
      ...scripts.map((s) => ({
        id: `scr-${s.id}`,
        type: 'naskah' as const,
        title: s.title,
        subtitle: `Naskah · Versi ${s.latestVersionNumber}`,
        timestampMs: toMs(s.updatedAt || s.createdAt),
        targetModule: 'naskah' as ModuleKey,
      })),
      ...audios.map((au) => ({
        id: `aud-${au.id}`,
        type: 'audio' as const,
        title: au.title,
        subtitle: `Voice Studio · ${au.voiceName} (${au.durationSec}s)`,
        timestampMs: toMs(au.updatedAt || au.createdAt),
        targetModule: 'voice' as ModuleKey,
      })),
    ];

    return entries.sort((a, b) => b.timestampMs - a.timestampMs).slice(0, 8);
  }, [analyses, ideas, plannerItems, scripts, audios]);

  const value: WorkspaceContextValue = {
    authReady,
    user,
    workspace,
    loadingData,
    authError,
    activeModule,
    setActiveModule,
    globalSearchQuery,
    setGlobalSearchQuery,
    quickCreateModalOpen,
    setQuickCreateModalOpen,
    theme,
    setTheme,
    toggleTheme,
    englishLibraryEnabled,
    setEnglishLibraryEnabled,
    curiosityLibraryEnabled,
    setCuriosityLibraryEnabled,
    cpnsLibraryEnabled,
    setCpnsLibraryEnabled,
    analyses,
    ideas,
    plannerItems,
    scripts,
    audios,
    recentActivities,
    selectedAnalysisForIdeas,
    setSelectedAnalysisForIdeas,
    selectedIdeaForScript,
    setSelectedIdeaForScript,
    selectedEnglishTopicForScript,
    setSelectedEnglishTopicForScript,
    selectedCuriosityTopicForScript,
    setSelectedCuriosityTopicForScript,
    selectedCpnsTopicForScript,
    setSelectedCpnsTopicForScript,
    selectedScriptForVoice,
    setSelectedScriptForVoice,
    selectedScriptToEdit,
    setSelectedScriptToEdit,
    selectedPlanForCaption,
    setSelectedPlanForCaption,
    pendingSocialConnect,
    setPendingSocialConnect,
    deleteConfirmRequest,
    clearDeleteConfirm,
    requestDeleteConfirm,
    duplicateScheduleRequest,
    loginWithGoogle,
    logout,
    refreshWorkspaceData,
    saveAnalysis,
    deleteAnalysis,
    saveIdea,
    updateIdea,
    deleteIdea,
    savePlannerItem,
    updatePlannerItem,
    deletePlannerItem,
    saveScript,
    saveScriptVersion,
    loadScriptVersions,
    deleteScript,
    saveAudioAsset,
    deleteAudioAsset,
    updateSettings,
  };

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspace(): WorkspaceContextValue {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) {
    throw new Error('useWorkspace must be used inside WorkspaceProvider');
  }
  return ctx;
}
