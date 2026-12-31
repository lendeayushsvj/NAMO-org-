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
  DEFAULT_BRANDING,
  DEFAULT_COLLAB_CONFIG,
  DEFAULT_MOD_PERMISSIONS,
  DEFAULT_THEME,
} from '../lib/siteDefaults';
import { emailToKey } from '../lib/validation';
import type {
  AdsConfig,
  AutomationConfig,
  BrandingConfig,
  CmsSection,
  CoAdminEntry,
  CollabConfig,
  ModeratorEntry,
  ModeratorPermissions,
  NotificationItem,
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

  // Apply active theme & branding dynamically to document (never touches user profile)
  useEffect(() => {
    const expired = Boolean(theme.expiresAt && new Date(theme.expiresAt).getTime() < Date.now());
    const activeTheme = expired ? DEFAULT_THEME : theme;
    const root = document.documentElement;
    root.style.setProperty('--namo-bg', activeTheme.bgColor || '#09090d');
    root.style.setProperty('--namo-surface', activeTheme.surfaceColor || '#100f17');
    root.style.setProperty('--namo-primary', activeTheme.primaryColor || '#7c3aed');
    root.style.setProperty('--namo-secondary', activeTheme.secondaryColor || '#a855f7');
    root.style.setProperty('--namo-text', activeTheme.textColor || '#f4f4f7');
    document.body.style.backgroundColor = activeTheme.bgColor || '#09090d';
    document.body.style.color = activeTheme.textColor || '#f4f4f7';
  }, [theme]);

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
      const snap = await getDoc(userRef);
      if (!snap.exists()) {
        const cleanUsername =
          (u.displayName || u.email?.split('@')[0] || 'player')
            .toLowerCase()
            .replace(/[^a-z0-9_]/g, '')
            .slice(0, 24) || `player${u.uid.slice(0, 5)}`;

        const newProfile: UserProfile = {
          uid: u.uid,
          displayName: (u.displayName || cleanUsername).slice(0, 80),
          username: cleanUsername.length >= 2 ? cleanUsername : `p_${cleanUsername}`,
          photoURL: u.photoURL || '',
          gameName: 'Free Fire MAX',
          inGameId: '',
          matchesPlayed: 0,
          wins: 0,
          kills: 0,
          isBanned: false,
          isPremium: false,
          createdAt: now,
          updatedAt: now,
        };
        await setDoc(userRef, newProfile);
        setProfile(newProfile);
      } else {
        setProfile(snap.data() as UserProfile);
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
      query(collection(db, 'siteSettings'), limit(10)),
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
        });
      },
      (err) => console.warn('Site settings warning:', err.message)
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
  };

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
