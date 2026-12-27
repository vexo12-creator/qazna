import { ApiError, authApi, db, errorText, rpc, setToken, getToken, type SessionPayload } from '../lib/api';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { BOOST_CATALOG } from '../lib/catalog';
import { getTelegramStartParam, getTelegramUserInfo, getTelegramWebApp, initTelegramApp, triggerHaptic } from '../lib/telegram';
import type {
  BoostLevels,
  NavTab,
  PlatformSettings,
  UserPrivateInfo,
  UserProfile,
} from '../types/domain';

export interface AppUser { uid: string; email: string }

interface ToastState {
  id: number;
  message: string;
  tone: 'success' | 'error' | 'info';
}

interface AppContextValue {
  authReady: boolean;
  user: AppUser | null;
  profile: UserProfile | null;
  privateInfo: UserPrivateInfo | null;
  isAdmin: boolean;
  settings: PlatformSettings | null;
  activeTab: NavTab;
  setActiveTab: (tab: NavTab) => void;
  authOpen: boolean;
  openAuth: () => void;
  closeAuth: () => void;
  createRecoveryCode: () => Promise<string | null>;
  recoverAccount: (code: string) => Promise<void>;
  signOutUser: () => Promise<void>;
  notify: (message: string, tone?: 'success' | 'error' | 'info') => void;
  displayCoins: number;
  displayEnergy: number;
  effectiveTapPower: number;
  effectiveMultiplier: number;
  pendingTapCount: number;
  handleTap: () => { gained: number; blocked: boolean };
  flushTaps: () => Promise<void>;
  claimDailyBonus: () => Promise<void>;
  upgradeBoost: (boostKey: keyof BoostLevels) => Promise<void>;
  claimTaskReward: (taskId: string) => Promise<void>;
  redeemPromoCode: (rawCode: string) => Promise<void>;
  applyReferralCode: (code: string) => Promise<void>;
  updateProfileMeta: (updates: { displayName?: string; username?: string; coinSkinId?: string; frameId?: string }) => Promise<void>;
  updatePrivateSettings: (updates: Partial<Pick<UserPrivateInfo, 'notificationsEnabled' | 'soundEnabled' | 'hapticsEnabled'>>) => Promise<void>;
  recordSocialVisit: (taskId: string) => void;
  socialVisits: string[];
  refreshProfile: () => Promise<void>;
  refreshSettings: () => Promise<void>;
  applyProfile: (p: UserProfile) => void;
  deepQuizId: string | null;
  setDeepQuizId: (id: string | null) => void;
  myBidCount: number;
  claimedTaskIds: string[];
  refreshClaimedTasks: () => Promise<void>;
  activeToast: ToastState | null;
  dismissToast: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<AppUser | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [privateInfo, setPrivateInfo] = useState<UserPrivateInfo | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [settings, setSettings] = useState<PlatformSettings | null>(null);
  const [activeTab, setActiveTab] = useState<NavTab>('tap');
  const [authOpen, setAuthOpen] = useState(false);
  const [activeToast, setActiveToast] = useState<ToastState | null>(null);
  const [deepQuizId, setDeepQuizId] = useState<string | null>(null);
  const [claimedTaskIds, setClaimedTaskIds] = useState<string[]>([]);
  const [socialVisits, setSocialVisits] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('qazna_social_visits') || '[]');
    } catch {
      return [];
    }
  });

  const [pendingTapCount, setPendingTapCount] = useState(0);
  const [clock, setClock] = useState(Date.now());
  const [previewCoins, setPreviewCoins] = useState(0);
  const [previewEnergy, setPreviewEnergy] = useState(1000);

  const queuedRef = useRef(0);
  const batchRef = useRef<{ p_taps: number; p_key: string } | null>(null);
  const sendingRef = useRef<Promise<void> | null>(null);
  const loadedAtRef = useRef(Date.now());
  const profileRef = useRef<UserProfile | null>(null);
  const userRef = useRef<AppUser | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const bootedRef = useRef(false);

  const applyProfile = useCallback((p: UserProfile) => {
    if (userRef.current?.uid !== p.uid) return;
    loadedAtRef.current = Date.now();
    profileRef.current = p;
    setProfile(p);
    setClock(Date.now());
  }, []);

  const notify = useCallback((message: string, tone: 'success' | 'error' | 'info' = 'info') => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    const id = Date.now();
    setActiveToast({ id, message, tone });
    toastTimerRef.current = window.setTimeout(() => {
      setActiveToast((prev) => (prev?.id === id ? null : prev));
    }, 3200);
  }, []);

  const dismissToast = useCallback(() => setActiveToast(null), []);

  const refreshClaimedTasks = useCallback(async () => {
    try {
      setClaimedTaskIds((await rpc<string[]>('claimed_tasks')) ?? []);
    } catch {
      setClaimedTaskIds([]);
    }
  }, []);

  const applySession = useCallback((session: SessionPayload, withToken = true) => {
    if (withToken && session.token) setToken(session.token);
    const u = { uid: session.profile.uid, email: '' };
    if (userRef.current?.uid !== u.uid) {
      queuedRef.current = 0;
      batchRef.current = null;
      setPendingTapCount(0);
    }
    userRef.current = u;
    setUser(u);
    loadedAtRef.current = Date.now();
    profileRef.current = session.profile;
    setProfile(session.profile);
    setPrivateInfo(session.privateInfo);
    setIsAdmin(Boolean(session.isAdmin));
    setClock(Date.now());
    setAuthOpen(false);
    void refreshClaimedTasks();
  }, [refreshClaimedTasks]);

  const startGuest = useCallback(async () => {
    const session = await authApi.guest();
    applySession(session);
  }, [applySession]);

  const refreshSettings = useCallback(async () => {
    const { data } = await db.from('settings').select('*').eq('id', 'platform').maybeSingle();
    if (data) setSettings(data as PlatformSettings);
  }, []);

  // Birinchi ochilish: Telegram (bo'lsa) -> saqlangan token -> yangi guest
  useEffect(() => {
    if (bootedRef.current) return;
    bootedRef.current = true;
    initTelegramApp();
    const params = new URLSearchParams(window.location.search);
    const qId = params.get('quiz');
    const refParam = params.get('ref') || getTelegramStartParam();
    if (qId) {
      setDeepQuizId(qId);
      setActiveTab('tasks');
    }
    if (refParam && /^QZ[A-Z0-9]{4,12}$/i.test(refParam)) {
      try {
        localStorage.setItem('qazna_pending_ref', refParam.toUpperCase());
      } catch {
        // Ignore storage errors
      }
    }
    void refreshSettings();

    (async () => {
      try {
        let session: SessionPayload | null = null;
        const tgInit = getTelegramWebApp()?.initData;
        if (tgInit) {
          try {
            session = await authApi.telegram(tgInit);
          } catch (e) {
            if (e instanceof ApiError && e.status === 0) throw e;
            // Telegram serverida tasdiqlanmadi: mehmon sifatida davom etamiz
          }
        }
        if (!session && getToken()) {
          try {
            session = await authApi.me();
          } catch (e) {
            if (e instanceof ApiError && e.status === 401) setToken(null);
            else throw e;
          }
        }
        if (!session) {
          session = await authApi.guest();
        }
        applySession(session);
      } catch (e) {
        notify(`Hisob ochilmadi: ${errorText(e)}`, 'error');
      } finally {
        setAuthReady(true);
      }
    })();
  }, [applySession, notify]);

  const refreshProfile = useCallback(async () => {
    const u = userRef.current;
    if (!u) return;
    try {
      const session = await authApi.me();
      if (userRef.current?.uid === session.profile.uid) applyProfile(session.profile);
    } catch {
      // Ignore
    }
  }, [applyProfile]);

  useEffect(() => {
    const interval = window.setInterval(() => {
      setClock(Date.now());
      setPreviewEnergy((e) => Math.min(1000, e + 2));
    }, 1000);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    if (!settings) return;
    const base = settings.backgroundType && settings.backgroundType !== 'default' ? settings.backgroundColor || '#090909' : '';
    document.documentElement.style.backgroundColor = base;
    document.body.style.backgroundColor = base;
  }, [settings]);

  const effectiveMultiplier =
    profile && profile.multiplierUntil > Date.now() && profile.multiplier > 1 ? profile.multiplier : 1;
  const effectiveTapPower = profile ? profile.tapPower * effectiveMultiplier : 1;
  const energyNow = profile
    ? Math.min(
        profile.maxEnergy,
        profile.energy +
          (Math.max(0, clock - loadedAtRef.current) / 1000) * profile.energyRate * (profile.autoRechargeUntil > clock ? 3 : 1),
      )
    : previewEnergy;
  const displayEnergy = Math.max(0, Math.floor(energyNow - (profile ? pendingTapCount : 0)));
  const displayCoins = profile ? profile.coins + pendingTapCount * effectiveTapPower : previewCoins;

  const flushTaps = useCallback((): Promise<void> => {
    if (sendingRef.current) return sendingRef.current;
    if (!userRef.current || (!batchRef.current && !queuedRef.current)) return Promise.resolve();
    batchRef.current ??= { p_taps: Math.min(queuedRef.current, 30), p_key: crypto.randomUUID() };
    const batch = batchRef.current;
    sendingRef.current = rpc<UserProfile>('tap', batch)
      .then((p) => {
        if (batchRef.current !== batch) return;
        batchRef.current = null;
        queuedRef.current = Math.max(0, queuedRef.current - batch.p_taps);
        setPendingTapCount(queuedRef.current);
        applyProfile(p);
      })
      .catch((e) => console.warn('tap:', errorText(e)))
      .finally(() => {
        sendingRef.current = null;
      });
    return sendingRef.current;
  }, [applyProfile]);

  useEffect(() => {
    const t = window.setInterval(() => void flushTaps(), 1200);
    const onHide = () => {
      if (document.visibilityState === 'hidden') void flushTaps();
    };
    document.addEventListener('visibilitychange', onHide);
    return () => {
      window.clearInterval(t);
      document.removeEventListener('visibilitychange', onHide);
    };
  }, [flushTaps]);

  const handleTap = useCallback(() => {
    const haptics = privateInfo?.hapticsEnabled ?? true;
    if (user && !profile) return { gained: 0, blocked: false };
    if (displayEnergy < 1) {
      triggerHaptic('error', haptics);
      return { gained: 0, blocked: true };
    }
    triggerHaptic('light', haptics);
    if (!profile) {
      setPreviewCoins((c) => c + 1);
      setPreviewEnergy((e) => Math.max(0, e - 1));
      return { gained: 1, blocked: false };
    }
    queuedRef.current += 1;
    setPendingTapCount(queuedRef.current);
    return { gained: effectiveTapPower, blocked: false };
  }, [displayEnergy, effectiveTapPower, privateInfo?.hapticsEnabled, profile, user]);

  const createRecoveryCode = useCallback(async (): Promise<string | null> => {
    if (!userRef.current) {
      notify('Hisob hali tayyor emas.', 'error');
      return null;
    }
    try {
      const { code } = await authApi.createRecoveryCode();
      notify('Recovery Code yaratildi. Uni xavfsiz joyga saqlang!', 'success');
      return code;
    } catch (e) {
      notify(errorText(e), 'error');
      return null;
    }
  }, [notify]);

  const recoverAccount = useCallback(async (code: string) => {
    try {
      await flushTaps();
      const session = await authApi.recover(code);
      applySession(session);
      notify('Hisob tiklandi!', 'success');
    } catch (e) {
      notify(errorText(e), 'error');
    }
  }, [applySession, flushTaps, notify]);

  const signOutUser = useCallback(async () => {
    await flushTaps();
    try {
      await authApi.logout();
    } catch {
      // Ignore
    }
    setToken(null);
    userRef.current = null;
    profileRef.current = null;
    try {
      await startGuest();
      notify('Yangi mehmon hisobi ochildi.', 'info');
    } catch (e) {
      notify(errorText(e), 'error');
    }
  }, [flushTaps, notify, startGuest]);

  const act = useCallback(async (fn: string, args: Record<string, unknown>, ok: string) => {
    if (!userRef.current) {
      setAuthOpen(true);
      return false;
    }
    try {
      await flushTaps();
      applyProfile(await rpc<UserProfile>(fn, args));
      triggerHaptic('success', privateInfo?.hapticsEnabled ?? true);
      notify(ok, 'success');
      return true;
    } catch (e) {
      notify(errorText(e), 'error');
      return false;
    }
  }, [applyProfile, flushTaps, notify, privateInfo?.hapticsEnabled]);

  const claimDailyBonus = useCallback(async () => {
    await act('claim_daily', {}, 'Kunlik bonus olindi!');
  }, [act]);

  const upgradeBoost = useCallback(async (boostKey: keyof BoostLevels) => {
    const level = profileRef.current?.boostLevels?.[boostKey] ?? 0;
    const name = BOOST_CATALOG.find((b) => b.key === boostKey)?.name ?? 'Boost';
    await act('upgrade_boost', { p_key: boostKey, p_level: level }, `${name} faollashtirildi.`);
  }, [act]);

  const claimTaskReward = useCallback(async (taskId: string) => {
    if (await act('claim_task', { p_id: taskId }, 'Mukofot olindi.')) await refreshClaimedTasks();
  }, [act, refreshClaimedTasks]);

  const redeemPromoCode = useCallback(async (code: string) => {
    await act('redeem_promo', { p_code: code }, 'Promo-kod faollashtirildi!');
  }, [act]);

  const applyReferralCode = useCallback(async (code: string) => {
    if (await act('apply_referral', { p_code: code }, 'Referral qabul qilindi.')) {
      try { localStorage.removeItem('qazna_pending_ref'); } catch { /* ignore */ }
    }
  }, [act]);

  const updateProfileMeta = useCallback(async (u: { displayName?: string; username?: string; coinSkinId?: string; frameId?: string }) => {
    await act('update_profile', { p_name: u.displayName, p_username: u.username, p_skin: u.coinSkinId, p_frame: u.frameId }, 'Profil saqlandi.');
  }, [act]);

  const updatePrivateSettings = useCallback(async (updates: Partial<Pick<UserPrivateInfo, 'notificationsEnabled' | 'soundEnabled' | 'hapticsEnabled'>>) => {
    if (!userRef.current) return;
    try {
      const updated = await authApi.updatePrivate(updates as Record<string, boolean>);
      setPrivateInfo(updated as UserPrivateInfo);
      notify('Sozlamalar yangilandi.', 'success');
    } catch (e) {
      notify(errorText(e), 'error');
    }
  }, [notify]);

  const recordSocialVisit = useCallback((taskId: string) => {
    setSocialVisits((prev) => {
      if (prev.includes(taskId)) return prev;
      const next = [...prev, taskId];
      try {
        localStorage.setItem('qazna_social_visits', JSON.stringify(next));
      } catch {
        // Ignore
      }
      return next;
    });
  }, []);

  return (
    <AppContext.Provider
      value={{
        authReady,
        user,
        profile,
        privateInfo,
        isAdmin,
        settings,
        activeTab,
        setActiveTab,
        authOpen,
        openAuth: () => setAuthOpen(true),
        closeAuth: () => setAuthOpen(false),
        createRecoveryCode,
        recoverAccount,
        signOutUser,
        notify,
        displayCoins,
        displayEnergy,
        effectiveTapPower,
        effectiveMultiplier,
        pendingTapCount,
        handleTap,
        flushTaps,
        claimDailyBonus,
        upgradeBoost,
        claimTaskReward,
        redeemPromoCode,
        applyReferralCode,
        updateProfileMeta,
        updatePrivateSettings,
        recordSocialVisit,
        socialVisits,
        refreshProfile,
        refreshSettings,
        applyProfile,
        deepQuizId,
        setDeepQuizId,
        myBidCount: profile?.bidCount ?? 0,
        claimedTaskIds,
        refreshClaimedTasks,
        activeToast,
        dismissToast,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
