import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  GoogleAuthProvider,
  User,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc,
} from 'firebase/firestore';
import { ADMIN_EMAIL, auth, db } from '../lib/firebase';
import { DEFAULT_CMS } from '../lib/firestoreService';
import {
  DEFAULT_ADS_CONFIG,
  DEFAULT_AI_ACCESS_CONFIG,
  DEFAULT_BRANDING,
  DEFAULT_COLLAB_CONFIG,
  DEFAULT_MAINTENANCE_CONFIG,
  DEFAULT_MOD_PERMISSIONS,
  DEFAULT_PREMIUM_CONFIG,
  DEFAULT_SOCIAL_LINKS,
  DEFAULT_THEME,
} from '../lib/siteDefaults';
import {
  getSavedLanguage,
  hasSavedLanguagePreference,
  isRtlLanguage,
  saveLanguage,
  translate,
  type LanguageCode,
} from '../lib/i18n';
import {
  DEFAULT_AI_MINI_MOD_CONFIG,
  DEFAULT_FESTIVAL_THEMES_CONFIG,
  DEFAULT_MINI_GAMES_CONFIG,
  DEFAULT_SEASON_CONFIG,
} from '../lib/seasonDefaults';
import { resolveActiveFestivalTheme } from '../lib/seasonUtils';
import { FOUNDER_PUBLIC_ALIAS, isFounderRealName } from '../lib/privacy';
import { emailToKey } from '../lib/validation';
import type {
  AdsConfig,
  AiAccessConfig,
  AiMiniModConfig,
  AutomationConfig,
  BrandingConfig,
  CmsSection,
  CoAdminEntry,
  CollabConfig,
  FestivalThemesConfig,
  MaintenanceConfig,
  MiniGamesConfig,
  ModeratorEntry,
  ModeratorPermissions,
  NotificationItem,
  PinnedItem,
  PremiumConfig,
  SeasonConfig,
  SocialLinksConfig,
  ThemeConfig,
  UserPrivate,
  UserProfile,
} from '../types';
import { MODERATOR_EMAIL } from '../types';

export const DEFAULT_AUTOMATION: AutomationConfig = {
  autoNotifyBotEnabled: true,
  autoRegisterBotEnabled: true,
  remindMinutesBefore: 60,
};

interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  privateInfo: UserPrivate | null;
  authReady: boolean;
  isAdmin: boolean;
  isFounderAdmin: boolean;
  isCoAdmin: boolean;
  coAdminEntry: CoAdminEntry | null;
  isAuthorizedModerator: boolean;
  moderatorPerms: ModeratorPermissions;
  cms: Record<string, CmsSection>;
  theme: ThemeConfig;
  branding: BrandingConfig;
  automationConfig: AutomationConfig;
  adsConfig: AdsConfig;
  collabConfig: CollabConfig;
  premiumConfig: PremiumConfig;
  maintenanceConfig: MaintenanceConfig;
  socialLinks: SocialLinksConfig;
  aiAccessConfig: AiAccessConfig;
  pinnedItems: PinnedItem[];
  seasonConfig: SeasonConfig;
  festivalThemesConfig: FestivalThemesConfig;
  aiMiniModConfig: AiMiniModConfig;
  miniGamesConfig: MiniGamesConfig;
  language: LanguageCode;
  setLanguage: (lang: LanguageCode) => void;
  t: (key: string, fallback?: string) => string;
  sessionMinutes: number;
  moderatorsList: ModeratorEntry[];
  getModEntryForUser: (email?: string | null, displayName?: string | null) => ModeratorEntry | null;
  notifications: NotificationItem[];
  unreadNotifCount: number;
  markNotificationsRead: () => void;
  activeToast: NotificationItem | null;
  showLocalToast: (item: NotificationItem) => void;
  dismissToast: () => void;
  signInWithGoogle: () => Promise<void>;
  signInEmail: (email: string, password: string) => Promise<void>;
  signUpEmail: (fullName: string, email: string, password: string) => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  resendVerification: () => Promise<void>;
  logout: () => Promise<void>;
  refreshUserDocs: () => Promise<void>;
  authModalOpen: boolean;
  openAuthModal: () => void;
  closeAuthModal: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);
const NOTIF_READ_KEY = 'namo_last_notif_read_iso';

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [privateInfo, setPrivateInfo] = useState<UserPrivate | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [cms, setCms] = useState<Record<string, CmsSection>>(DEFAULT_CMS);
  const [theme, setTheme] = useState<ThemeConfig>(DEFAULT_THEME);
  const [branding, setBranding] = useState<BrandingConfig>(DEFAULT_BRANDING);
  const [automationConfig, setAutomationConfig] = useState<AutomationConfig>(DEFAULT_AUTOMATION);
  const [adsConfig, setAdsConfig] = useState<AdsConfig>(DEFAULT_ADS_CONFIG);
  const [collabConfig, setCollabConfig] = useState<CollabConfig>(DEFAULT_COLLAB_CONFIG);
  const [premiumConfig, setPremiumConfig] = useState<PremiumConfig>(DEFAULT_PREMIUM_CONFIG);
  const [maintenanceConfig, setMaintenanceConfig] = useState<MaintenanceConfig>(DEFAULT_MAINTENANCE_CONFIG);
  const [socialLinks, setSocialLinks] = useState<SocialLinksConfig>(DEFAULT_SOCIAL_LINKS);
  const [aiAccessConfig, setAiAccessConfig] = useState<AiAccessConfig>(DEFAULT_AI_ACCESS_CONFIG);
  const [pinnedItems, setPinnedItems] = useState<PinnedItem[]>([]);
  const [seasonConfig, setSeasonConfig] = useState<SeasonConfig>(DEFAULT_SEASON_CONFIG);
  const [festivalThemesConfig, setFestivalThemesConfig] = useState<FestivalThemesConfig>(DEFAULT_FESTIVAL_THEMES_CONFIG);
  const [aiMiniModConfig, setAiMiniModConfig] = useState<AiMiniModConfig>(DEFAULT_AI_MINI_MOD_CONFIG);
  const [miniGamesConfig, setMiniGamesConfig] = useState<MiniGamesConfig>(DEFAULT_MINI_GAMES_CONFIG);
  const [language, setLanguageState] = useState<LanguageCode>(() => getSavedLanguage());
  const [sessionMinutes, setSessionMinutes] = useState(0);
  const [moderatorsList, setModeratorsList] = useState<ModeratorEntry[]>([]);
  const [moderatorPerms, setModeratorPerms] = useState<ModeratorPermissions>(DEFAULT_MOD_PERMISSIONS);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [lastReadIso, setLastReadIso] = useState<string>(() => {
    try {
      return localStorage.getItem(NOTIF_READ_KEY) || '';
    } catch {
      return '';
    }
  });
  const [activeToast, setActiveToast] = useState<NotificationItem | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const seenNotifIdsRef = React.useRef<Set<string> | null>(null);

  const [coAdminEntry, setCoAdminEntry] = useState<CoAdminEntry | null>(null);

  const isFounderAdmin = Boolean(
    user &&
      user.emailVerified &&
      user.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase()
  );

  const isCoAdmin = Boolean(
    user &&
      user.emailVerified &&
      coAdminEntry &&
      coAdminEntry.active &&
      coAdminEntry.email.toLowerCase() === user.email?.toLowerCase()
  );

  const isAdmin = isFounderAdmin || isCoAdmin;

  const isAuthorizedModerator = Boolean(
    user &&
      user.emailVerified &&
      (user.email?.toLowerCase() === MODERATOR_EMAIL.toLowerCase() ||
        moderatorsList.some(
          (m) => m.active && m.email.toLowerCase() === user.email?.toLowerCase()
        ))
  );

  // Apply active theme & festival override dynamically to document (never touches user profile)
  useEffect(() => {
    const expired = Boolean(theme.expiresAt && new Date(theme.expiresAt).getTime() < Date.now());
    const baseTheme = expired ? DEFAULT_THEME : theme;
    const activeFestival = resolveActiveFestivalTheme(festivalThemesConfig);
    const activeColors = activeFestival
      ? {
          bgColor: activeFestival.bgColor,
          surfaceColor: activeFestival.surfaceColor,
          primaryColor: activeFestival.primaryColor,
          secondaryColor: activeFestival.secondaryColor,
          textColor: activeFestival.textColor,
        }
      : {
          bgColor: baseTheme.bgColor,
          surfaceColor: baseTheme.surfaceColor,
          primaryColor: baseTheme.primaryColor,
          secondaryColor: baseTheme.secondaryColor,
          textColor: baseTheme.textColor,
        };
    const root = document.documentElement;
    root.style.setProperty('--namo-bg', activeColors.bgColor || '#09090d');
    root.style.setProperty('--namo-surface', activeColors.surfaceColor || '#100f17');
    root.style.setProperty('--namo-primary', activeColors.primaryColor || '#7c3aed');
    root.style.setProperty('--namo-secondary', activeColors.secondaryColor || '#a855f7');
    root.style.setProperty('--namo-text', activeColors.textColor || '#f4f4f7');
    document.body.style.backgroundColor = activeColors.bgColor || '#09090d';
    document.body.style.color = activeColors.textColor || '#f4f4f7';
  }, [theme, festivalThemesConfig]);

  useEffect(() => {
    const titleText = branding.browserTitle || branding.appName || branding.siteName;
    if (titleText) {
      document.title = titleText;
      const ogTitle = document.querySelector<HTMLMetaElement>("meta[property='og:title']");
      if (ogTitle) ogTitle.content = titleText;
    }
    if (branding.siteDescription) {
      const desc = document.querySelector<HTMLMetaElement>("meta[name='description']");
      if (desc) desc.content = branding.siteDescription;
      const ogDesc = document.querySelector<HTMLMetaElement>("meta[property='og:description']");
      if (ogDesc) ogDesc.content = branding.siteDescription;
    }
    if (branding.faviconUrl) {
      let link = document.querySelector<HTMLLinkElement>("link[rel='icon']");
      if (!link) {
        link = document.createElement('link');
        link.rel = 'icon';
        document.head.appendChild(link);
      }
      link.href = branding.faviconUrl;
    }
  }, [branding.browserTitle, branding.appName, branding.siteName, branding.siteDescription, branding.faviconUrl]);

  const ensureUserDocs = useCallback(async (u: User) => {
    if (!u.emailVerified) return;
    const now = new Date().toISOString();
    const userRef = doc(db, 'users', u.uid);
    const privRef = doc(db, 'usersPrivate', u.uid);

    try {
      const isFounderAccount = u.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase();
      const snap = await getDoc(userRef);
      if (!snap.exists()) {
        const cleanUsername = isFounderAccount
          ? 'svj'
          : (u.displayName || u.email?.split('@')[0] || 'player')
              .toLowerCase()
              .replace(/[^a-z0-9_]/g, '')
              .slice(0, 24) || `player${u.uid.slice(0, 5)}`;

        const playerCode = `NAMO-${u.uid.slice(0, 4).toUpperCase()}${Math.floor(100 + Math.random() * 900)}`;
        const newProfile: UserProfile = {
          uid: u.uid,
          displayName: isFounderAccount
            ? FOUNDER_PUBLIC_ALIAS
            : (u.displayName || cleanUsername).slice(0, 80),
          username: cleanUsername.length >= 2 ? cleanUsername : `p_${cleanUsername}`,
          photoURL: u.photoURL || '',
          gameName: 'Free Fire MAX',
          inGameId: '',
          matchesPlayed: 0,
          wins: 0,
          kills: 0,
          isBanned: false,
          isPremium: false,
          playerCode,
          roles: isFounderAccount ? ['founder', 'main_admin', 'player'] : ['player'],
          lastLoginAt: now,
          lastActiveAt: now,
          totalOnlineMinutes: 0,
          loginCount: 1,
          createdAt: now,
          updatedAt: now,
        };
        await setDoc(userRef, newProfile);
        setProfile(newProfile);
      } else {
        const existing = snap.data() as UserProfile;
        const patch: Partial<UserProfile> = {
          lastLoginAt: now,
          lastActiveAt: now,
          loginCount: (existing.loginCount || 0) + 1,
          updatedAt: now,
        };
        if (!existing.playerCode) {
          patch.playerCode = `NAMO-${u.uid.slice(0, 6).toUpperCase()}`;
        }
        if (isFounderAccount) {
          if (!existing.displayName || isFounderRealName(existing.displayName)) {
            patch.displayName = FOUNDER_PUBLIC_ALIAS;
          }
          if (isFounderRealName(existing.username)) {
            patch.username = 'svj';
          }
          const existingRoles = existing.roles || ['player'];
          const nextRoles = Array.from(
            new Set([...existingRoles, 'founder', 'main_admin'])
          ) as UserProfile['roles'];
          if (nextRoles && nextRoles.length !== existingRoles.length) {
            patch.roles = nextRoles;
          }
        }
        if (!hasSavedLanguagePreference() && existing.preferredLanguage) {
          const pref = existing.preferredLanguage as LanguageCode;
          setLanguageState(pref);
          saveLanguage(pref);
        }
        setProfile({ ...existing, ...patch });
        void setDoc(userRef, patch, { merge: true }).catch(() => undefined);
      }

      const privSnap = await getDoc(privRef);
      if (!privSnap.exists()) {
        const newPriv: UserPrivate = {
          uid: u.uid,
          email: (u.email || '').slice(0, 160),
          whatsapp: '',
          instagram: '',
          membershipStatus: 'none',
          membershipExpiry: '',
          paymentVerified: false,
          freeScrimSlotAvailable: false,
          updatedAt: now,
        };
        await setDoc(privRef, newPriv);
        setPrivateInfo(newPriv);
      } else {
        setPrivateInfo(privSnap.data() as UserPrivate);
      }
    } catch (error) {
      console.warn('Could not sync user profile docs:', error);
    }
  }, []);

  const refreshUserDocs = useCallback(async () => {
    if (!auth.currentUser) return;
    await auth.currentUser.reload();
    setUser(auth.currentUser);
    if (auth.currentUser.emailVerified) {
      await ensureUserDocs(auth.currentUser);
    }
  }, [ensureUserDocs]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      if (u) {
        await ensureUserDocs(u);
      } else {
        setProfile(null);
        setPrivateInfo(null);
      }
      setAuthReady(true);
    });
    return unsub;
  }, [ensureUserDocs]);

  // Live CMS subscription
  useEffect(() => {
    const unsub = onSnapshot(
      query(collection(db, 'cmsContent'), limit(20)),
      (snap) => {
        if (snap.empty) return;
        const merged: Record<string, CmsSection> = { ...DEFAULT_CMS };
        snap.docs.forEach((d) => {
          const data = d.data() as Omit<CmsSection, 'id'>;
          merged[data.sectionKey || d.id] = { id: d.id, ...data };
        });
        setCms(merged);
      },
      (err) => console.warn('CMS snapshot warning:', err.message)
    );
    return unsub;
  }, []);

  // Live Global Theme & Branding subscription
  useEffect(() => {
    const unsub = onSnapshot(
      query(collection(db, 'siteSettings'), limit(20)),
      (snap) => {
        snap.docs.forEach((d) => {
          const data = d.data();
          if (data.key === 'theme' && data.config) {
            setTheme({ ...DEFAULT_THEME, ...(data.config as Partial<ThemeConfig>) });
          }
          if (data.key === 'branding' && data.config) {
            setBranding({ ...DEFAULT_BRANDING, ...(data.config as Partial<BrandingConfig>) });
          }
          if (data.key === 'automation' && data.config) {
            setAutomationConfig({
              ...DEFAULT_AUTOMATION,
              ...(data.config as Partial<AutomationConfig>),
            });
          }
          if (data.key === 'ads' && data.config) {
            setAdsConfig({ ...DEFAULT_ADS_CONFIG, ...(data.config as Partial<AdsConfig>) });
          }
          if (data.key === 'collab' && data.config) {
            setCollabConfig({ ...DEFAULT_COLLAB_CONFIG, ...(data.config as Partial<CollabConfig>) });
          }
          if (data.key === 'premium' && data.config) {
            setPremiumConfig({ ...DEFAULT_PREMIUM_CONFIG, ...(data.config as Partial<PremiumConfig>) });
          }
          if (data.key === 'maintenance' && data.config) {
            const incoming = data.config as Partial<MaintenanceConfig>;
            setMaintenanceConfig({
              ...DEFAULT_MAINTENANCE_CONFIG,
              ...incoming,
              modules: { ...DEFAULT_MAINTENANCE_CONFIG.modules, ...(incoming.modules || {}) },
            });
          }
          if (data.key === 'social' && data.config) {
            setSocialLinks({ ...DEFAULT_SOCIAL_LINKS, ...(data.config as Partial<SocialLinksConfig>) });
          }
          if (data.key === 'aiAccess' && data.config) {
            setAiAccessConfig({ ...DEFAULT_AI_ACCESS_CONFIG, ...(data.config as Partial<AiAccessConfig>) });
          }
          if (data.key === 'seasonConfig' && data.config) {
            setSeasonConfig({ ...DEFAULT_SEASON_CONFIG, ...(data.config as Partial<SeasonConfig>) });
          }
          if (data.key === 'festivalThemes' && data.config) {
            setFestivalThemesConfig({
              ...DEFAULT_FESTIVAL_THEMES_CONFIG,
              ...(data.config as Partial<FestivalThemesConfig>),
            });
          }
          if (data.key === 'aiMiniMod' && data.config) {
            setAiMiniModConfig({
              ...DEFAULT_AI_MINI_MOD_CONFIG,
              ...(data.config as Partial<AiMiniModConfig>),
            });
          }
          if (data.key === 'miniGamesConfig' && data.config) {
            const incoming = data.config as Partial<MiniGamesConfig>;
            setMiniGamesConfig({
              ...DEFAULT_MINI_GAMES_CONFIG,
              ...incoming,
              gamePoints: { ...DEFAULT_MINI_GAMES_CONFIG.gamePoints, ...(incoming.gamePoints || {}) },
            });
          }
        });
      },
      (err) => console.warn('Site settings warning:', err.message)
    );
    return unsub;
  }, []);

  // Live Admin Pinned Items (front page top)
  useEffect(() => {
    const unsub = onSnapshot(
      query(collection(db, 'pinnedItems'), limit(12)),
      (snap) => {
        setPinnedItems(
          snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<PinnedItem, 'id'>) }))
            .sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || b.createdAt.localeCompare(a.createdAt))
        );
      },
      (err) => console.warn('Pinned items warning:', err.message)
    );
    return unsub;
  }, []);

  // Check current user's own Co-Admin status in real time
  useEffect(() => {
    if (!user || !user.email || !user.emailVerified || isFounderAdmin) {
      setCoAdminEntry(null);
      return;
    }
    const key = emailToKey(user.email);
    const unsub = onSnapshot(
      doc(db, 'coAdmins', key),
      (snap) => {
        if (snap.exists()) {
          const data = { id: snap.id, ...(snap.data() as Omit<CoAdminEntry, 'id'>) };
          setCoAdminEntry(data.active ? data : null);
        } else {
          setCoAdminEntry(null);
        }
      },
      () => {
        setCoAdminEntry(null);
      }
    );
    return unsub;
  }, [user, isFounderAdmin]);

  // Public moderator badge registry (so everyone sees assigned mod symbols)
  useEffect(() => {
    const unsub = onSnapshot(
      query(collection(db, 'moderators'), limit(40)),
      (snap) => {
        setModeratorsList(
          snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<ModeratorEntry, 'id'>) }))
            .filter((m) => m.active)
        );
      },
      (err) => console.warn('Moderators snapshot warning:', err.message)
    );
    return unsub;
  }, []);

  const getModEntryForUser = useCallback(
    (email?: string | null, displayName?: string | null): ModeratorEntry | null => {
      if (email) {
        const lower = email.toLowerCase();
        const found = moderatorsList.find((m) => m.email.toLowerCase() === lower);
        if (found) return found;
        if (lower === MODERATOR_EMAIL.toLowerCase()) {
          return {
            id: 'primary_mod',
            email: MODERATOR_EMAIL,
            displayName: 'NAMO Moderator',
            symbol: '🛡️',
            symbolLabel: 'MOD',
            active: true,
            createdAt: '',
            updatedAt: '',
          };
        }
      }
      if (displayName) {
        const lowerName = displayName.toLowerCase();
        const foundByName = moderatorsList.find((m) => m.displayName.toLowerCase() === lowerName);
        if (foundByName) return foundByName;
      }
      return null;
    },
    [moderatorsList]
  );

  // Moderator permissions subscription (for Founder Admin & authorized moderator only)
  useEffect(() => {
    if (!isAdmin && !isAuthorizedModerator) return;
    const unsub = onSnapshot(
      doc(db, 'moderatorPermissions', 'namoesports01'),
      (snap) => {
        if (snap.exists()) {
          setModeratorPerms({ ...DEFAULT_MOD_PERMISSIONS, ...(snap.data() as ModeratorPermissions) });
        }
      },
      (err) => console.warn('Moderator perms warning:', err.message)
    );
    return unsub;
  }, [isAdmin, isAuthorizedModerator]);

  // Live Notifications subscription
  useEffect(() => {
    const q = query(collection(db, 'notifications'), orderBy('createdAt', 'desc'), limit(25));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const items = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<NotificationItem, 'id'>) }))
          .filter((item) => {
            if (item.targetAudience === 'all') return true;
            if (!user) return false;
            if (item.targetAudience === 'user') return item.targetId === user.uid;
            if (item.targetAudience === 'team')
              return Boolean(profile?.primaryTeamId && item.targetId === profile.primaryTeamId);
            if (item.targetAudience === 'game') return item.targetId === (profile?.gameName || 'Free Fire MAX');
            return true;
          });

        if (seenNotifIdsRef.current === null) {
          seenNotifIdsRef.current = new Set(items.map((i) => i.id));
        } else {
          const fresh = items.find((i) => !seenNotifIdsRef.current!.has(i.id));
          items.forEach((i) => seenNotifIdsRef.current!.add(i.id));
          if (fresh) {
            setActiveToast(fresh);
            if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
              try {
                new Notification(fresh.title, { body: fresh.message, icon: '/pwa-192x192.png' });
              } catch {
                // ignore in sandbox
              }
            }
          }
        }
        setNotifications(items);
      },
      (err) => console.warn('Notifications snapshot warning:', err.message)
    );
    return unsub;
  }, [user, profile?.primaryTeamId, profile?.gameName]);

  const unreadNotifCount = notifications.filter((n) => !lastReadIso || n.createdAt > lastReadIso).length;

  const markNotificationsRead = useCallback(() => {
    const now = new Date().toISOString();
    setLastReadIso(now);
    try {
      localStorage.setItem(NOTIF_READ_KEY, now);
    } catch {
      // ignore
    }
  }, []);

  const showLocalToast = useCallback((item: NotificationItem) => {
    setActiveToast(item);
    setNotifications((prev) => {
      if (prev.some((p) => p.id === item.id)) return prev;
      return [item, ...prev].slice(0, 30);
    });
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      try {
        new Notification(item.title, { body: item.message, icon: '/pwa-192x192.png' });
      } catch {
        // ignore in sandbox
      }
    }
  }, []);

  const signInWithGoogle = async () => {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    const cred = await signInWithPopup(auth, provider);
    await ensureUserDocs(cred.user);
    setAuthModalOpen(false);
  };

  const signInEmail = async (email: string, password: string) => {
    const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
    await ensureUserDocs(cred.user);
    setAuthModalOpen(false);
  };

  const signUpEmail = async (fullName: string, email: string, password: string) => {
    const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
    await updateProfile(cred.user, { displayName: fullName.trim().slice(0, 80) });
    await sendEmailVerification(cred.user);
  };

  const resetPassword = async (email: string) => {
    await sendPasswordResetEmail(auth, email.trim());
  };

  const resendVerification = async () => {
    if (!auth.currentUser) return;
    await sendEmailVerification(auth.currentUser);
  };

  const logout = async () => {
    await signOut(auth);
    setProfile(null);
    setPrivateInfo(null);
    setSessionMinutes(0);
  };

  // Sync document lang & RTL direction whenever language changes
  useEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.dir = isRtlLanguage(language) ? 'rtl' : 'ltr';
  }, [language]);

  // Language switcher
  const setLanguage = useCallback(
    (lang: LanguageCode) => {
      setLanguageState(lang);
      saveLanguage(lang);
      document.documentElement.lang = lang;
      document.documentElement.dir = isRtlLanguage(lang) ? 'rtl' : 'ltr';
      if (user && user.emailVerified) {
        void setDoc(
          doc(db, 'users', user.uid),
          { preferredLanguage: lang, updatedAt: new Date().toISOString() },
          { merge: true }
        ).catch(() => undefined);
      }
    },
    [user]
  );

  const t = useCallback((key: string, fallback?: string) => translate(language, key, fallback), [language]);

  // Conservative live online timer + Firestore session heartbeat (every 2 minutes)
  useEffect(() => {
    const start = Date.now();
    const uiTick = window.setInterval(() => {
      setSessionMinutes(Math.floor((Date.now() - start) / 60000));
    }, 30000);

    if (!user || !user.emailVerified) {
      return () => window.clearInterval(uiTick);
    }

    const sessionId = `sess_${user.uid.slice(0, 8)}_${Date.now()}`;
    void setDoc(doc(db, 'userSessions', sessionId), {
      userId: user.uid,
      userName: profile?.displayName || user.displayName || 'Player',
      event: 'login',
      durationMinutes: 0,
      createdAt: new Date().toISOString(),
    }).catch(() => undefined);

    const heartbeat = window.setInterval(() => {
      const now = new Date().toISOString();
      setProfile((prev) => {
        const nextTotal = (prev?.totalOnlineMinutes || 0) + 2;
        void setDoc(
          doc(db, 'users', user.uid),
          { lastActiveAt: now, totalOnlineMinutes: nextTotal, updatedAt: now },
          { merge: true }
        ).catch(() => undefined);
        return prev ? { ...prev, lastActiveAt: now, totalOnlineMinutes: nextTotal } : prev;
      });
    }, 120000);

    return () => {
      window.clearInterval(uiTick);
      window.clearInterval(heartbeat);
    };
  }, [user?.uid, user?.emailVerified]);

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        privateInfo,
        authReady,
        isAdmin,
        isFounderAdmin,
        isCoAdmin,
        coAdminEntry,
        isAuthorizedModerator,
        moderatorPerms,
        cms,
        theme,
        branding,
        automationConfig,
        adsConfig,
        collabConfig,
        premiumConfig,
        maintenanceConfig,
        socialLinks,
        aiAccessConfig,
        pinnedItems,
        seasonConfig,
        festivalThemesConfig,
        aiMiniModConfig,
        miniGamesConfig,
        language,
        setLanguage,
        t,
        sessionMinutes,
        moderatorsList,
        getModEntryForUser,
        notifications,
        unreadNotifCount,
        markNotificationsRead,
        activeToast,
        showLocalToast,
        dismissToast: () => setActiveToast(null),
        signInWithGoogle,
        signInEmail,
        signUpEmail,
        resetPassword,
        resendVerification,
        logout,
        refreshUserDocs,
        authModalOpen,
        openAuthModal: () => setAuthModalOpen(true),
        closeAuthModal: () => setAuthModalOpen(false),
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
