import React, { useCallback, useEffect, useState } from 'react';
import {
  collection,
  limit,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import {
  ArrowLeft,
  Bell,
  ChevronLeft,
  ChevronRight,
  Gamepad2,
  Gift,
  HelpCircle,
  Home,
  Menu,
  Search,
  Settings,
  Share2,
  Shield,
  ShieldCheck,
  X,
} from 'lucide-react';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { db } from './lib/firebase';
import { DEFAULT_GAMES } from './lib/siteDefaults';
import { NAMO_LOGO_URL, formatDateTime } from './lib/validation';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthModal } from './components/AuthModal';
import { AdBannerStrip } from './components/AdBannerStrip';
import { CollabPage } from './components/CollabPage';
import { DownloadAppBar } from './components/DownloadAppBar';
import { getEventTiming } from './components/EventCountdown';
import { FounderBadge } from './components/FounderBadge';
import { HowItWorksModal } from './components/HowItWorksModal';
import { ModeratorBadge } from './components/ModeratorBadge';
import { PremiumBadge } from './components/PremiumBadge';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { HomePage } from './components/HomePage';
import { EventsPage } from './components/EventsPage';
import { TeamsPage } from './components/TeamsPage';
import { LeaderboardPage } from './components/LeaderboardPage';
import { LivePage } from './components/LivePage';
import { LineupShowcasePage } from './components/LineupShowcasePage';
import { PosterEditor } from './components/PosterEditor';
import { PremiumPage } from './components/PremiumPage';
import { RewardsPage } from './components/RewardsPage';
import { SupportPage } from './components/SupportPage';
import { TournamentDetailPage } from './components/TournamentDetailPage';
import { WorldChatPage } from './components/WorldChatPage';
import { ProfilePage } from './components/ProfilePage';
import { ModeratorPanel } from './components/ModeratorPanel';
import { AdminPanel, type AdminTab } from './components/AdminPanel';
import { AdminQuickPopup } from './components/AdminQuickPopup';
import { MaintenanceGate } from './components/MaintenanceGate';
import { GlobalSearchModal } from './components/GlobalSearchModal';
import { FloatingMiniWidget } from './components/FloatingMiniWidget';
import { UpdatesAndBookings } from './components/UpdatesAndBookings';
import { CoachingPage } from './components/CoachingPage';
import { CommunityHubPage } from './components/CommunityHubPage';
import { WebsiteShareModal } from './components/WebsiteShareModal';
import { ManagementWorkspacePage } from './components/ManagementWorkspacePage';
import { SnowfallOverlay } from './components/SnowfallOverlay';
import { AiChatAndSettingsHub } from './components/AiChatAndSettingsHub';
import { AiMiniModWidget } from './components/AiMiniModWidget';
import { PixelAnimeMascot } from './components/PixelAnimeMascot';
import { Esports3DBackdrop } from './components/Esports3DBackdrop';
import { MiniGamesPage } from './components/MiniGamesPage';
import { UpdateAnnouncementPopup, shouldAutoOpenWhatsNew } from './components/UpdateAnnouncementPopup';
import {
  loadNormalSettings,
  saveNormalSettings,
  type NormalSettingsPrefs,
} from './lib/aiAccess';
import { LANGUAGE_OPTIONS, type LanguageCode } from './lib/i18n';
import type {
  AdBanner,
  AppRoute,
  EsportsEvent,
  GameDoc,
  LeaderboardEntry,
  Registration,
  SeasonWinnerRecord,
  StreamBroadcast,
  Team,
} from './types';

const NAV_LINKS: { id: AppRoute; label: string }[] = [
  { id: 'home', label: 'Home' },
  { id: 'tournaments', label: 'Tournaments' },
  { id: 'scrims', label: 'Scrims' },
  { id: 'leaderboard', label: 'Leaderboard' },
  { id: 'lineup', label: 'Lineups' },
  { id: 'worldChat', label: 'World Chat' },
  { id: 'poster', label: 'Poster' },
  { id: 'teams', label: 'Teams' },
  { id: 'live', label: 'Live' },
  { id: 'rewards', label: 'Rewards' },
  { id: 'miniGames', label: 'Mini Games' },
  { id: 'premium', label: 'Premium' },
  { id: 'updates', label: 'Updates' },
  { id: 'coaching', label: 'Coaching' },
  { id: 'communityHub', label: 'Polls & Hub' },
  { id: 'aiChat', label: 'AI Chat' },
  { id: 'support', label: 'Support' },
];

const ROUTE_LABELS: Record<AppRoute, string> = {
  home: 'Home',
  tournaments: 'Tournaments',
  scrims: 'Scrims Arena',
  tournamentDetail: 'Tournament Details',
  leaderboard: 'Leaderboard',
  teams: 'Teams & Squads',
  lineup: 'Team Lineups',
  worldChat: 'World Chat',
  poster: 'Poster Editor',
  live: 'Live Broadcasts',
  rewards: 'Daily Tasks & Rewards',
  miniGames: 'Mini Games',
  premium: 'NAMO Premium',
  collab: 'Collaborations',
  support: 'Support Desk',
  updates: 'Updates & Announcements',
  coaching: 'Coaching Channels',
  communityHub: 'Community Hub & Polls',
  workspace: 'Private HQ Workspace',
  aiChat: 'AI Chat & Settings',
  profile: 'My Profile',
  moderator: 'Moderator Panel',
  admin: 'Founder Admin Panel',
};

const VALID_ROUTES = new Set<AppRoute>(Object.keys(ROUTE_LABELS) as AppRoute[]);

const AppShell: React.FC = () => {
  const {
    user,
    profile,
    isAdmin,
    isFounderAdmin,
    isCoAdmin,
    isAuthorizedModerator,
    cms,
    branding,
    theme,
    automationConfig,
    adsConfig,
    aiAccessConfig,
    getModEntryForUser,
    notifications,
    unreadNotifCount,
    markNotificationsRead,
    activeToast,
    showLocalToast,
    dismissToast,
    openAuthModal,
    language,
    setLanguage,
    t,
  } = useAuth();

  const [route, setRoute] = useState<AppRoute>('home');
  const [routeHistory, setRouteHistory] = useState<AppRoute[]>(['home']);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [howItWorksOpen, setHowItWorksOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [refreshTick, setRefreshTick] = useState(0);
  const [activeGame, setActiveGame] = useState<string>('All');
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [pendingNav, setPendingNav] = useState<AppRoute | null>(null);

  const [events, setEvents] = useState<EsportsEvent[]>([]);
  const [games, setGames] = useState<GameDoc[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [streams, setStreams] = useState<StreamBroadcast[]>([]);
  const [ads, setAds] = useState<AdBanner[]>([]);
  const [seasonWinners, setSeasonWinners] = useState<SeasonWinnerRecord[]>([]);
  const [myRegistrations, setMyRegistrations] = useState<Registration[]>([]);
  const [preselectedEvent, setPreselectedEvent] = useState<EsportsEvent | null>(null);
  const [detailEventId, setDetailEventId] = useState<string>('');
  const [posterEvent, setPosterEvent] = useState<EsportsEvent | null>(null);
  const [viewedProfileUid, setViewedProfileUid] = useState<string>('');
  const [snowEnabled, setSnowEnabled] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('namo_winter_snow_enabled');
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });
  const [normalSettings, setNormalSettings] = useState<NormalSettingsPrefs>(() => loadNormalSettings());
  const [aiInitialMode, setAiInitialMode] = useState<'chat' | 'live_mod' | 'settings'>('chat');
  const [hasHighTierPremium, setHasHighTierPremium] = useState(false);
  const [adminPopupOpen, setAdminPopupOpen] = useState(false);
  const [adminInitialTab, setAdminInitialTab] = useState<AdminTab>('overview');
  const [whatsNewOpen, setWhatsNewOpen] = useState<boolean>(() => shouldAutoOpenWhatsNew());
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const topNavRef = React.useRef<HTMLElement>(null);

  const slideTopNav = (delta: number) => {
    topNavRef.current?.scrollBy({ left: delta, behavior: 'smooth' });
  };

  const handleUpdateNormalSettings = useCallback((patch: Partial<NormalSettingsPrefs>) => {
    setNormalSettings((prev) => {
      const next = { ...prev, ...patch };
      saveNormalSettings(next);
      return next;
    });
  }, []);

  const handleToggleSnow = useCallback(() => {
    setSnowEnabled((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('namo_winter_snow_enabled', String(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const triggerRefresh = useCallback(() => setRefreshTick((n) => n + 1), []);

  // Global Ctrl+K / Cmd+K search shortcut
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Parse direct /tournament/<eventId> or /profile/<uid> share URLs on load & back/forward
  useEffect(() => {
    const parseUrlEvent = (): string => {
      const pathMatch = window.location.pathname.match(/^\/tournament\/([^/?#]+)/);
      if (pathMatch) return decodeURIComponent(pathMatch[1]);
      const hashMatch = window.location.hash.match(/^#tournament\/([^/?#]+)/);
      if (hashMatch) return decodeURIComponent(hashMatch[1]);
      return '';
    };
    const parseUrlProfile = (): string => {
      const pathMatch = window.location.pathname.match(/^\/profile\/([^/?#]+)/);
      if (pathMatch) return decodeURIComponent(pathMatch[1]);
      const hashMatch = window.location.hash.match(/^#profile\/([^/?#]+)/);
      if (hashMatch) return decodeURIComponent(hashMatch[1]);
      return '';
    };

    const initialEventId = parseUrlEvent();
    const initialProfileUid = parseUrlProfile();
    if (initialEventId) {
      setDetailEventId(initialEventId);
      setRoute('tournamentDetail');
      setRouteHistory(['home', 'tournamentDetail']);
      window.history.replaceState({ route: 'tournamentDetail', eventId: initialEventId }, '', `/tournament/${encodeURIComponent(initialEventId)}`);
    } else if (initialProfileUid) {
      setViewedProfileUid(initialProfileUid);
      setRoute('profile');
      setRouteHistory(['home', 'profile']);
      window.history.replaceState({ route: 'profile', profileUid: initialProfileUid }, '', `/profile/${encodeURIComponent(initialProfileUid)}`);
    } else if (!window.history.state?.route) {
      const hashRoute = window.location.hash.replace('#', '') as AppRoute;
      if (VALID_ROUTES.has(hashRoute)) {
        setRoute(hashRoute);
        window.history.replaceState({ route: hashRoute }, '', `#${hashRoute}`);
      } else {
        window.history.replaceState({ route: 'home' }, '', '#home');
      }
    }

    const onPopState = (e: PopStateEvent) => {
      const sharedId = parseUrlEvent();
      if (sharedId || e.state?.eventId) {
        setDetailEventId(sharedId || e.state.eventId);
        setRoute('tournamentDetail');
        return;
      }
      const sharedUid = parseUrlProfile();
      if (sharedUid || e.state?.profileUid) {
        setViewedProfileUid(sharedUid || e.state.profileUid);
        setRoute('profile');
        return;
      }
      setViewedProfileUid('');
      const next = e.state?.route as AppRoute | undefined;
      if (next && VALID_ROUTES.has(next)) {
        setRoute(next);
        setRouteHistory((prev) => (prev.length > 1 ? prev.slice(0, -1) : ['home']));
        setMobileMenuOpen(false);
        setNotifOpen(false);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Real-time public collections (bounded with limit)
  useEffect(() => {
    const unsubEvents = onSnapshot(
      query(collection(db, 'events'), limit(40)),
      (snap) => {
        setEvents(
          snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<EsportsEvent, 'id'>) }))
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        );
      },
      (err) => console.warn('Events snapshot:', err.message)
    );

    const unsubGames = onSnapshot(
      query(collection(db, 'games'), limit(30)),
      (snap) => {
        setGames(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<GameDoc, 'id'>) })));
      },
      (err) => console.warn('Games snapshot:', err.message)
    );

    const unsubTeams = onSnapshot(
      query(collection(db, 'teams'), limit(60)),
      (snap) => {
        setTeams(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Team, 'id'>) })));
      },
      (err) => console.warn('Teams snapshot:', err.message)
    );

    const unsubLb = onSnapshot(
      query(collection(db, 'leaderboard'), limit(120)),
      (snap) => {
        setLeaderboard(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<LeaderboardEntry, 'id'>) })));
      },
      (err) => console.warn('Leaderboard snapshot:', err.message)
    );

    const unsubStreams = onSnapshot(
      query(collection(db, 'streams'), limit(25)),
      (snap) => {
        setStreams(
          snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<StreamBroadcast, 'id'>) }))
            .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        );
      },
      (err) => console.warn('Streams snapshot:', err.message)
    );

    const unsubAds = onSnapshot(
      query(collection(db, 'ads'), limit(30)),
      (snap) => {
        setAds(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AdBanner, 'id'>) })));
      },
      (err) => console.warn('Ads snapshot:', err.message)
    );

    const unsubSeasonWinners = onSnapshot(
      query(collection(db, 'seasonWinners'), limit(30)),
      (snap) => {
        setSeasonWinners(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SeasonWinnerRecord, 'id'>) }))
        );
      },
      (err) => console.warn('Season winners snapshot:', err.message)
    );

    return () => {
      unsubEvents();
      unsubGames();
      unsubTeams();
      unsubLb();
      unsubStreams();
      unsubAds();
      unsubSeasonWinners();
    };
  }, [refreshTick]);

  // Real-time user registrations (scoped strictly to captainUid)
  useEffect(() => {
    if (!user) {
      setMyRegistrations([]);
      return;
    }
    const unsub = onSnapshot(
      query(collection(db, 'registrations'), where('captainUid', '==', user.uid), limit(50)),
      (snap) => {
        setMyRegistrations(
          snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<Registration, 'id'>) }))
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        );
      },
      (err) => console.warn('Registrations snapshot:', err.message)
    );
    return unsub;
  }, [user, refreshTick]);

  // Detect active ₹1000+ Premium membership for Phase 3 OG Live AI Mod eligibility
  useEffect(() => {
    if (!user) {
      setHasHighTierPremium(false);
      return;
    }
    const threshold = Math.max(1, Number(aiAccessConfig.ogMinPremiumPriceInr || 1000));
    const unsub = onSnapshot(
      query(collection(db, 'premiumRequests'), where('userId', '==', user.uid), limit(15)),
      (snap) => {
        const eligible = snap.docs.some((d) => {
          const data = d.data() as { status?: string; priceInr?: number };
          return data.status === 'active' && Number(data.priceInr || 0) >= threshold;
        });
        setHasHighTierPremium(eligible);
      },
      () => setHasHighTierPremium(false)
    );
    return unsub;
  }, [user, aiAccessConfig.ogMinPremiumPriceInr]);

  // Auto-Notification Bot: deduplicated live scrim/tournament reminders
  useEffect(() => {
    if (!automationConfig.autoNotifyBotEnabled || events.length === 0) return;
    const BOT_STORE_KEY = 'namo_auto_bot_sent_v1';

    const readSent = (): Record<string, number> => {
      try {
        return JSON.parse(localStorage.getItem(BOT_STORE_KEY) || '{}') as Record<string, number>;
      } catch {
        return {};
      }
    };

    const writeSent = (map: Record<string, number>) => {
      try {
        localStorage.setItem(BOT_STORE_KEY, JSON.stringify(map));
      } catch {
        // ignore storage quota errors
      }
    };

    const checkReminders = () => {
      const now = Date.now();
      const sent = readSent();
      let changed = false;

      events.forEach((ev) => {
        if (ev.status !== 'open' && ev.status !== 'live') return;
        const timing = getEventTiming(ev, now);
        const startMins = timing.msToStart / 60000;
        const endMins = timing.msToEnd / 60000;

        let key = '';
        let title = '';
        let message = '';

        if (timing.phase === 'upcoming' && startMins > 0) {
          if (startMins <= 5) {
            key = `${ev.id}_start_5m`;
            title = `Starting in 5 Minutes: ${ev.title}`;
            message = `${ev.game} (${ev.format}) lobby is about to begin. Ready your squad!`;
          } else if (startMins <= 15) {
            key = `${ev.id}_start_15m`;
            title = `Starting Soon (15 min): ${ev.title}`;
            message = `Check lobby room credentials and confirm all 4 players are online.`;
          } else if (startMins <= Math.max(30, automationConfig.remindMinutesBefore || 60)) {
            key = `${ev.id}_start_60m`;
            title = `Upcoming Match Reminder: ${ev.title}`;
            message = `Starts in about ${Math.ceil(startMins)} min · Runs ${timing.seriesDays} day(s), ${timing.durationHours}h/day.`;
          }
        } else if (timing.phase === 'live' && endMins > 0 && endMins <= 30) {
          key = `${ev.id}_end_30m`;
          title = `Closing Soon: ${ev.title}`;
          message = `This session closes in about ${Math.ceil(endMins)} min. Submit any final squad queries now.`;
        }

        if (key && !sent[key]) {
          sent[key] = now;
          changed = true;
          showLocalToast({
            id: `bot_${key}`,
            title,
            message,
            category: 'announcement',
            targetAudience: 'all',
            createdBy: 'NAMO Auto-Reminder Bot',
            createdAt: new Date(now).toISOString(),
          });
        }
      });

      if (changed) writeSent(sent);
    };

    checkReminders();
    const timer = window.setInterval(checkReminders, 30000);
    return () => window.clearInterval(timer);
  }, [events, automationConfig.autoNotifyBotEnabled, automationConfig.remindMinutesBefore, showLocalToast]);

  const commitNavigate = (next: AppRoute) => {
    setHasUnsavedChanges(false);
    setPendingNav(null);
    setRoute(next);
    setRouteHistory((prev) => (prev[prev.length - 1] === next ? prev : [...prev.slice(-15), next]));
    window.history.pushState({ route: next }, '', `#${next}`);
    setMobileMenuOpen(false);
    setNotifOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const navigate = (next: AppRoute) => {
    if (next === route) {
      setMobileMenuOpen(false);
      return;
    }
    if (hasUnsavedChanges) {
      setPendingNav(next);
      return;
    }
    commitNavigate(next);
  };

  const handleBack = () => {
    if (route === 'home') return;
    const prev = routeHistory.length > 1 ? routeHistory[routeHistory.length - 2] : 'home';
    navigate(prev);
  };

  const handleSelectEventForRegister = (ev: EsportsEvent) => {
    if (!user) {
      openAuthModal();
      return;
    }
    setPreselectedEvent(ev);
    navigate('teams');
  };

  const handleOpenTournamentDetail = (ev: EsportsEvent) => {
    setDetailEventId(ev.id);
    setRoute('tournamentDetail');
    setRouteHistory((prev) => [...prev.slice(-15), 'tournamentDetail']);
    window.history.pushState({ route: 'tournamentDetail', eventId: ev.id }, '', `/tournament/${encodeURIComponent(ev.id)}`);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenTournamentById = (eventId: string) => {
    setDetailEventId(eventId);
    setRoute('tournamentDetail');
    setRouteHistory((prev) => [...prev.slice(-15), 'tournamentDetail']);
    window.history.pushState({ route: 'tournamentDetail', eventId }, '', `/tournament/${encodeURIComponent(eventId)}`);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenPosterEditor = (ev: EsportsEvent) => {
    setPosterEvent(ev);
    navigate('poster');
  };

  const handleOpenProfileByUid = (uid: string) => {
    setViewedProfileUid(uid);
    setRoute('profile');
    setRouteHistory((prev) => [...prev.slice(-15), 'profile']);
    window.history.pushState({ route: 'profile', profileUid: uid }, '', `/profile/${encodeURIComponent(uid)}`);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const requestPushPermission = async () => {
    if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
      try {
        await Notification.requestPermission();
      } catch {
        // ignore
      }
    }
  };

  const activeGameList = games.length > 0
    ? games.filter((g) => g.active).map((g) => g.name)
    : DEFAULT_GAMES.map((g) => g.name);

  const filteredEvents =
    activeGame === 'All'
      ? events
      : events.filter((e) => e.game.toLowerCase() === activeGame.toLowerCase());

  const filteredTeams =
    activeGame === 'All'
      ? teams
      : teams.filter((t) => t.game.toLowerCase() === activeGame.toLowerCase());

  const showGameFilter = ['home', 'tournaments', 'scrims', 'leaderboard', 'teams'].includes(route);
  const logoSrc = branding.logoUrl || NAMO_LOGO_URL;
  const footer = cms.footer;

  return (
    <div
      className={`relative min-h-screen flex flex-col bg-[#070914] text-white ${normalSettings.compactMode ? 'text-[14px]' : ''}`}
      style={{ backgroundColor: 'var(--namo-bg, #070914)' }}
    >
      <Esports3DBackdrop
        active={!normalSettings.reducedMotion}
        primaryColor={theme.primaryColor || '#38bdf8'}
        secondaryColor={theme.secondaryColor || '#a855f7'}
      />
      <SnowfallOverlay
        active={
          (theme.presetId === 'winter_wonderland' || theme.presetId === 'default') &&
          theme.animationsEnabled &&
          snowEnabled &&
          !normalSettings.reducedMotion
        }
      />

      {/* Clean 2-Row Esports Header: Row 1 = ONLY {NAMO} ORG, Row 2 = Slidable Profile / Settings / Features */}
      <header className="sticky top-0 z-40 border-b border-sky-400/20 bg-[#080a16]/88 backdrop-blur-lg">
        {/* ROW 1: Clean Top Brand Bar — ONLY {NAMO} ORG */}
        <div className="mx-auto flex h-12 max-w-7xl items-center justify-center relative px-4 border-b border-white/5">
          <button
            type="button"
            onClick={() => navigate('home')}
            className="inline-flex items-center gap-2.5 cursor-pointer group"
          >
            <img
              src={logoSrc}
              alt={branding.siteName}
              className="h-7 w-7 rounded-lg object-cover border border-sky-400/40 shadow-[0_0_12px_rgba(56,189,248,0.35)]"
              referrerPolicy="no-referrer"
            />
            <span className="namo-brand-3d font-display text-lg sm:text-xl font-black tracking-[0.22em] bg-gradient-to-r from-sky-200 via-white to-purple-300 bg-clip-text text-transparent">
              {'{NAMO} ORG'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="xl:hidden absolute right-3 rounded-lg border border-white/10 bg-white/5 p-1.5 text-zinc-200 hover:bg-white/10 cursor-pointer"
            aria-label="Toggle navigation menu"
          >
            {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
        </div>

        {/* ROW 2: Slidable Profile, Settings, Admin Popup, Language, Notifications & Features Bar */}
        <div className="mx-auto flex h-11 max-w-7xl items-center gap-1.5 px-3 sm:px-6 lg:px-8">
          <button
            type="button"
            onClick={() => slideTopNav(-220)}
            aria-label="Scroll bar left"
            className="hidden xl:inline-flex shrink-0 rounded-md border border-white/10 bg-white/5 p-1 text-zinc-300 hover:border-sky-400/50 hover:text-white cursor-pointer"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>

          <nav
            ref={topNavRef}
            onWheel={(e) => {
              if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && topNavRef.current) {
                topNavRef.current.scrollLeft += e.deltaY;
              }
            }}
            className="flex min-w-0 flex-1 items-center gap-2 overflow-x-auto scroll-smooth [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {/* Primary Actions First (Always easy to reach on Android!) */}
            {user ? (
              (() => {
                const modInfo = getModEntryForUser(user.email, profile?.displayName);
                return (
                  <button
                    type="button"
                    onClick={() => navigate('profile')}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-purple-600 to-sky-600 px-2.5 py-1 text-[11px] font-bold text-white hover:opacity-95 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {isFounderAdmin && <FounderBadge compact />}
                    {modInfo && <ModeratorBadge compact symbol={modInfo.symbol} label={modInfo.symbolLabel} />}
                    {profile?.isPremium && <PremiumBadge compact />}
                    <span>{t('nav.profile', 'Profile')}</span>
                  </button>
                );
              })()
            ) : (
              <button
                type="button"
                onClick={openAuthModal}
                className="rounded-lg bg-gradient-to-r from-purple-600 to-sky-600 px-3 py-1 text-[11px] font-bold text-white hover:opacity-95 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {t('nav.signIn', 'Sign In')}
              </button>
            )}

            <button
              type="button"
              onClick={() => setWhatsNewOpen(true)}
              title="What's New & Claim 500 Pts"
              className="inline-flex items-center gap-1 rounded-lg border border-amber-400/55 bg-amber-500/20 px-2.5 py-1 text-[11px] font-black text-amber-200 hover:bg-amber-500/30 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Gift className="w-3.5 h-3.5 text-amber-300" />
              <span>+500 New</span>
            </button>

            {(isAdmin || isAuthorizedModerator) && (
              <button
                type="button"
                onClick={() => setAdminPopupOpen(true)}
                title="Open Admin & Sub-Admin Quick Popup"
                className="inline-flex items-center gap-1 rounded-lg border border-purple-400/50 bg-purple-600/25 px-2.5 py-1 text-[11px] font-bold text-purple-100 hover:bg-purple-600/40 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Shield className="w-3.5 h-3.5 text-purple-300" />
                <span>{isAdmin ? 'Admin' : 'Mod'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setAiInitialMode('settings');
                navigate('aiChat');
              }}
              title="Settings"
              aria-label="Settings"
              className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2 py-1 text-[11px] font-medium text-zinc-200 hover:border-sky-400/40 hover:text-sky-200 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Settings className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Settings</span>
            </button>

            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              title="Search (Ctrl+K)"
              aria-label="Global Search"
              className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2 py-1 text-[11px] text-zinc-200 hover:bg-white/10 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Search className="w-3.5 h-3.5" />
            </button>

            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value as LanguageCode)}
              aria-label={t('lang.select')}
              className="rounded-lg border border-white/10 bg-[#12101d] px-2 py-1 text-[11px] font-medium text-zinc-200 focus:outline-none cursor-pointer shrink-0 max-w-[105px]"
            >
              {LANGUAGE_OPTIONS.map((opt) => (
                <option key={opt.code} value={opt.code} className="bg-[#12101d]">
                  {opt.priority ? `★ ${opt.label}` : opt.label}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => {
                const next = !notifOpen;
                setNotifOpen(next);
                if (next) markNotificationsRead();
              }}
              className="relative rounded-lg border border-white/10 bg-white/5 px-2 py-1 text-zinc-200 hover:bg-white/10 shrink-0 cursor-pointer"
              aria-label="Open notifications"
            >
              <Bell className="w-3.5 h-3.5" />
              {unreadNotifCount > 0 && (
                <span className="absolute -right-1 -top-1 rounded-full bg-purple-600 px-1 text-[9px] font-bold text-white leading-tight">
                  {unreadNotifCount > 9 ? '9+' : unreadNotifCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setHowItWorksOpen(true)}
              title="How NAMO ORG Works"
              className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2 py-1 text-[11px] font-medium text-zinc-200 hover:bg-white/10 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <HelpCircle className="w-3.5 h-3.5 text-purple-300" />
              <span className="hidden sm:inline">{t('nav.howItWorks', 'Guide')}</span>
            </button>

            <button
              type="button"
              onClick={() => setShareModalOpen(true)}
              title="Share namo.org.in"
              aria-label="Share website"
              className="inline-flex items-center gap-1 rounded-lg border border-sky-400/40 bg-sky-500/15 px-2.5 py-1 text-[11px] font-bold text-sky-200 hover:bg-sky-500/25 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>Share</span>
            </button>

            <div className="shrink-0">
              <PWAInstallButton compact />
            </div>

            <span className="h-4 w-px bg-white/15 shrink-0 mx-0.5" aria-hidden="true" />

            {/* Slidable Feature Links (All visible in one sleek line on both Mobile & Desktop!) */}
            {NAV_LINKS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(item.id)}
                className={`whitespace-nowrap shrink-0 rounded-md px-2 py-1 text-xs font-medium transition-colors cursor-pointer ${
                  route === item.id
                    ? 'bg-sky-500/20 text-sky-200 font-bold'
                    : 'text-zinc-300 hover:text-white hover:bg-white/5'
                }`}
              >
                {t(`nav.${item.id}`, item.label)}
              </button>
            ))}
            {(isAuthorizedModerator || isAdmin) && (
              <button
                type="button"
                onClick={() => navigate('workspace')}
                className={`whitespace-nowrap shrink-0 rounded-md px-2 py-1 text-xs font-semibold cursor-pointer ${
                  route === 'workspace' ? 'bg-cyan-500/20 text-cyan-200' : 'text-cyan-400 hover:text-cyan-200'
                }`}
              >
                {t('nav.workspace')}
              </button>
            )}
            {(isAuthorizedModerator || isAdmin) && (
              <button
                type="button"
                onClick={() => navigate('moderator')}
                className={`inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded-md px-2 py-1 text-xs font-semibold cursor-pointer ${
                  route === 'moderator' ? 'bg-emerald-500/20 text-emerald-200' : 'text-emerald-400 hover:text-emerald-200'
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                {t('nav.moderator')}
              </button>
            )}
            {isAdmin && (
              <button
                type="button"
                onClick={() => navigate('admin')}
                className={`inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded-md px-2 py-1 text-xs font-semibold cursor-pointer ${
                  route === 'admin' ? 'bg-purple-500/20 text-purple-200' : 'text-purple-400 hover:text-purple-200'
                }`}
              >
                <Shield className="w-3.5 h-3.5" />
                {isCoAdmin ? t('nav.coAdmin', 'Co-Admin') : t('nav.admin', 'Admin')}
              </button>
            )}
          </nav>

          <button
            type="button"
            onClick={() => slideTopNav(220)}
            aria-label="Scroll bar right"
            className="hidden xl:inline-flex shrink-0 rounded-md border border-white/10 bg-white/5 p-1 text-zinc-300 hover:border-sky-400/50 hover:text-white cursor-pointer"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Fixed Notification Popover (never clipped by horizontal scroll bar!) */}
        {notifOpen && (
          <div className="fixed top-24 right-3 z-50 w-80 max-w-[calc(100vw-1.5rem)] rounded-xl border border-purple-400/35 bg-[#111019] p-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 pb-2.5 mb-2.5">
              <span className="text-sm font-semibold text-white">Notifications</span>
              <div className="flex items-center gap-2">
                <button type="button" onClick={requestPushPermission} className="text-[11px] text-purple-300 hover:text-purple-200 cursor-pointer">
                  Enable Push
                </button>
                <button type="button" onClick={() => setNotifOpen(false)} className="text-zinc-400 hover:text-white cursor-pointer" aria-label="Close notifications">
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
            <div className="max-h-72 overflow-y-auto space-y-2.5">
              {notifications.length === 0 ? (
                <p className="text-xs text-zinc-400 py-4 text-center">No announcements yet.</p>
              ) : (
                notifications.map((n) => (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => {
                      if (n.targetEventId) {
                        setDetailEventId(n.targetEventId);
                        navigate('tournamentDetail');
                      } else if (n.targetRoute && VALID_ROUTES.has(n.targetRoute)) {
                        navigate(n.targetRoute);
                      }
                      setNotifOpen(false);
                    }}
                    className="block w-full text-left border-b border-white/5 pb-2.5 last:border-b-0 hover:bg-white/5 rounded px-1 -mx-1 cursor-pointer"
                  >
                    <div className="text-xs font-semibold text-white">{n.title}</div>
                    <div className="text-[11px] text-zinc-300 mt-0.5 leading-relaxed">{n.message}</div>
                    <div className="text-[10px] text-zinc-500 mt-1">{formatDateTime(n.createdAt)}</div>
                  </button>
                ))
              )}
            </div>
          </div>
        )}

        {/* Mobile / Tablet Drawer */}
        {mobileMenuOpen && (
          <div className="xl:hidden border-t border-white/10 bg-[#0d0c13] px-4 py-4 space-y-1 max-h-[calc(100dvh-5.5rem)] overflow-y-auto overscroll-contain pb-24">
            {NAV_LINKS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(item.id)}
                className={`block w-full text-left rounded-lg px-3 py-2.5 text-sm font-medium cursor-pointer ${
                  route === item.id ? 'bg-purple-600 text-white' : 'text-zinc-300 hover:bg-white/5'
                }`}
              >
                {t(`nav.${item.id}`, item.label)}
              </button>
            ))}
            {(isAuthorizedModerator || isAdmin) && (
              <button
                type="button"
                onClick={() => navigate('moderator')}
                className={`block w-full text-left rounded-lg px-3 py-2.5 text-sm font-medium cursor-pointer ${
                  route === 'moderator' ? 'bg-emerald-600 text-white' : 'text-emerald-300 hover:bg-white/5'
                }`}
              >
                Moderator Panel
              </button>
            )}
            {isAdmin && (
              <button
                type="button"
                onClick={() => navigate('admin')}
                className={`block w-full text-left rounded-lg px-3 py-2.5 text-sm font-medium cursor-pointer ${
                  route === 'admin' ? 'bg-purple-600 text-white' : 'text-purple-300 hover:bg-white/5'
                }`}
              >
                {isCoAdmin ? 'Co-Admin Panel' : 'Founder Admin Panel'}
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                setHowItWorksOpen(true);
              }}
              className="flex w-full items-center gap-2 text-left rounded-lg px-3 py-2.5 text-sm font-medium text-purple-200 hover:bg-white/5 cursor-pointer"
            >
              <HelpCircle className="w-4 h-4 text-purple-400" />
              How It Works (Guide)
            </button>
            <div className="pt-2 sm:hidden">
              <PWAInstallButton />
            </div>
          </div>
        )}
      </header>

      {/* Main Content */}
      <main className="relative z-10 mx-auto w-full max-w-7xl flex-1 px-4 sm:px-6 lg:px-8 pt-6">
        {/* Back / Home / Desktop Breadcrumbs + Global Game Filter */}
        {(route !== 'home' || showGameFilter) && (
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {route !== 'home' && (
                <>
                  <button
                    type="button"
                    onClick={handleBack}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#100f17] px-3 py-1.5 text-xs font-medium text-zinc-200 hover:border-purple-500/40 hover:text-white cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    {t('nav.back', 'Back')}
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('home')}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#100f17] px-3 py-1.5 text-xs font-medium text-zinc-300 hover:text-white cursor-pointer"
                  >
                    <Home className="w-3.5 h-3.5" />
                    {t('nav.home', 'Home')}
                  </button>
                  <nav aria-label="Breadcrumb" className="hidden md:flex items-center gap-1.5 ml-2 text-xs text-zinc-400">
                    <button type="button" onClick={() => navigate('home')} className="hover:text-white cursor-pointer">
                      {branding.siteName}
                    </button>
                    <ChevronRight className="w-3.5 h-3.5" />
                    <span className="text-white font-medium">{t(`nav.${route}`, ROUTE_LABELS[route])}</span>
                  </nav>
                </>
              )}
            </div>

            {showGameFilter && (
              <div className="flex items-center gap-2 rounded-lg border border-white/10 bg-[#100f17] px-2.5 py-1.5 text-xs">
                <Gamepad2 className="w-3.5 h-3.5 text-purple-400 shrink-0" />
                <select
                  value={activeGame}
                  onChange={(e) => setActiveGame(e.target.value)}
                  aria-label="Filter by game"
                  className="bg-transparent text-white focus:outline-none cursor-pointer"
                >
                  <option value="All" className="bg-[#100f17]">{t('nav.allGames', 'All Games')}</option>
                  {activeGameList.map((g) => (
                    <option key={g} value={g} className="bg-[#100f17]">{g}</option>
                  ))}
                </select>
              </div>
            )}
          </div>
        )}

        {route === 'home' && (
          <HomePage
            events={filteredEvents}
            leaderboard={leaderboard}
            streams={streams}
            ads={ads}
            teamsCount={filteredTeams.length}
            onNavigate={navigate}
            onSelectEventForRegister={handleSelectEventForRegister}
            onViewDetails={handleOpenTournamentDetail}
            onOpenEventId={handleOpenTournamentById}
            onOpenGuide={() => setHowItWorksOpen(true)}
            snowEnabled={snowEnabled}
            onToggleSnow={handleToggleSnow}
            seasonWinners={seasonWinners}
            onOpenAdminPopup={() => setAdminPopupOpen(true)}
            onOpenWhatsNew={() => setWhatsNewOpen(true)}
          />
        )}
        {route === 'tournaments' && (
          <MaintenanceGate moduleKey="tournaments">
            <EventsPage
              mode="tournament"
              events={filteredEvents.filter((e) => !e.isDraft && e.status !== 'draft')}
              myRegistrations={myRegistrations}
              onRegisterEvent={handleSelectEventForRegister}
              onViewDetails={handleOpenTournamentDetail}
              onOpenPoster={handleOpenPosterEditor}
              onGoToWorldChat={() => navigate('worldChat')}
            />
          </MaintenanceGate>
        )}
        {route === 'scrims' && (
          <MaintenanceGate moduleKey="scrims">
            <EventsPage
              mode="scrim"
              events={filteredEvents.filter((e) => !e.isDraft && e.status !== 'draft')}
              myRegistrations={myRegistrations}
              onRegisterEvent={handleSelectEventForRegister}
              onViewDetails={handleOpenTournamentDetail}
              onOpenPoster={handleOpenPosterEditor}
              onGoToWorldChat={() => navigate('worldChat')}
            />
          </MaintenanceGate>
        )}
        {route === 'tournamentDetail' && detailEventId && (
          <MaintenanceGate moduleKey="tournaments">
            <TournamentDetailPage
              eventId={detailEventId}
              onBack={() => navigate('tournaments')}
              onRegisterEvent={handleSelectEventForRegister}
              onOpenPoster={handleOpenPosterEditor}
              onGoToWorldChat={() => navigate('worldChat')}
            />
          </MaintenanceGate>
        )}
        {route === 'leaderboard' && (
          <LeaderboardPage
            entries={leaderboard}
            activeGame={activeGame}
            onOpenPremium={() => navigate('premium')}
          />
        )}
        {route === 'lineup' && <LineupShowcasePage />}
        {route === 'worldChat' && (
          <MaintenanceGate moduleKey="chat">
            <WorldChatPage
              onOpenEventId={handleOpenTournamentById}
              onNavigate={navigate}
            />
          </MaintenanceGate>
        )}
        {route === 'poster' && (
          <PosterEditor
            events={events}
            initialEvent={posterEvent}
            onBack={() => navigate('tournaments')}
          />
        )}
        {route === 'teams' && (
          <MaintenanceGate moduleKey="registration">
            <TeamsPage
              teams={filteredTeams}
              events={filteredEvents.filter((e) => !e.isDraft && e.status !== 'draft')}
              myRegistrations={myRegistrations}
              preselectedEvent={preselectedEvent}
              onClearPreselectedEvent={() => setPreselectedEvent(null)}
              onDataChanged={triggerRefresh}
            />
          </MaintenanceGate>
        )}
        {route === 'live' && <LivePage streams={streams} />}
        {route === 'rewards' && <RewardsPage />}
        {route === 'miniGames' && <MiniGamesPage />}
        {route === 'premium' && (
          <MaintenanceGate moduleKey="premium">
            <PremiumPage />
          </MaintenanceGate>
        )}
        {route === 'updates' && (
          <MaintenanceGate moduleKey="updates">
            <UpdatesAndBookings />
          </MaintenanceGate>
        )}
        {route === 'coaching' && (
          <MaintenanceGate moduleKey="coaching">
            <CoachingPage />
          </MaintenanceGate>
        )}
        {route === 'communityHub' && (
          <CommunityHubPage events={events} teams={teams} />
        )}
        {route === 'workspace' && <ManagementWorkspacePage />}
        {route === 'aiChat' && (
          <AiChatAndSettingsHub
            events={events}
            leaderboard={leaderboard}
            teamsCount={teams.length}
            hasHighTierPremium={hasHighTierPremium}
            snowEnabled={snowEnabled}
            onToggleSnow={handleToggleSnow}
            normalSettings={normalSettings}
            onUpdateNormalSettings={handleUpdateNormalSettings}
            onNavigate={navigate}
            initialMode={aiInitialMode}
          />
        )}
        {route === 'collab' && <CollabPage />}
        {route === 'support' && <SupportPage />}
        {route === 'profile' && (
          <ProfilePage
            myRegistrations={myRegistrations}
            onDirtyChange={setHasUnsavedChanges}
            viewedProfileUid={viewedProfileUid}
            seasonWinners={seasonWinners}
            onNavigate={navigate}
          />
        )}
        {route === 'moderator' && (
          <ModeratorPanel events={events} onRefreshPublic={triggerRefresh} />
        )}
        {route === 'admin' && (
          <AdminPanel
            events={events}
            games={games}
            teams={teams}
            leaderboard={leaderboard}
            streams={streams}
            onRefreshPublic={triggerRefresh}
            onOpenProfile={handleOpenProfileByUid}
            initialTab={adminInitialTab}
            onOpenQuickPopup={() => setAdminPopupOpen(true)}
          />
        )}
      </main>

      {/* Bottom Ads Strip + Download App (Android / iOS / Web / Desktop) */}
      <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 pt-2">
        <AdBannerStrip ads={ads} enabled={adsConfig.enabled} placement="bottom_strip" />
      </div>
      <DownloadAppBar />

      {/* Footer */}
      <footer className="relative z-10 border-t border-white/10 bg-[#07070b]/90 py-8 mt-auto backdrop-blur-sm">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs text-zinc-400">
          <div>
            <div className="font-semibold text-white">
              {branding.siteName || footer?.title || 'NAMO ORG'}{' '}
              <span className="ml-2 font-normal text-purple-300 uppercase tracking-wider text-[10px]">
                {branding.tagline || 'PLAY. COMPETE. DOMINATE.'}
              </span>
            </div>
            <div className="mt-1">
              {branding.footerBranding || footer?.body || '© 2027 NAMO ORG. Esports & Tournament Management.'}{' '}
              <span className="ml-1.5 font-semibold text-purple-300">Created by {'{NAMO}SVJ'}</span>
            </div>
            {theme.footerNote && <div className="mt-1 text-purple-300/90">{theme.footerNote}</div>}
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <span>{branding.contactEmail || cms.contact?.email || 'namoesports01@gmail.com'}</span>
            <span>Contact: {branding.contactPhone || cms.contact?.contactPhone || 'Coming soon'}</span>
          </div>
        </div>
      </footer>

      {/* Unsaved Form Leave Confirmation */}
      {pendingNav && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-sm rounded-2xl border border-amber-500/35 bg-[#12101a] p-6 space-y-4">
            <h3 className="text-base font-bold text-white">Leave without saving?</h3>
            <p className="text-xs text-zinc-300 leading-relaxed">
              You have unsaved changes on this page. Leaving now will discard your edits.
            </p>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setPendingNav(null)} className="rounded-lg border border-white/15 px-3.5 py-2 text-xs text-zinc-200 cursor-pointer">
                Stay on Page
              </button>
              <button type="button" onClick={() => commitNavigate(pendingNav)} className="rounded-lg bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white cursor-pointer">
                Discard & Leave
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Real-time Notification Toast Pop-Up (clears AI Chat button!) */}
      {activeToast && normalSettings.notificationToasts && (
        <div className="fixed bottom-20 right-4 z-50 max-w-sm rounded-xl border border-purple-500/40 bg-[#14111f] p-4 shadow-2xl">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-xs font-semibold text-purple-300 uppercase tracking-wide">
                {activeToast.category}
              </div>
              <div className="mt-0.5 text-sm font-bold text-white">{activeToast.title}</div>
              <p className="mt-1 text-xs text-zinc-300 leading-relaxed">{activeToast.message}</p>
            </div>
            <button type="button" onClick={dismissToast} className="p-1 text-zinc-400 hover:text-white cursor-pointer" aria-label="Dismiss notification">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      <HowItWorksModal
        open={howItWorksOpen}
        onClose={() => setHowItWorksOpen(false)}
        onNavigate={navigate}
      />
      <GlobalSearchModal
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        events={events}
        teams={teams}
        onNavigate={navigate}
        onOpenEvent={handleOpenTournamentDetail}
        onOpenProfile={handleOpenProfileByUid}
      />
      {!mobileMenuOpen && (
        <FloatingMiniWidget
          events={events}
          leaderboard={leaderboard}
          onNavigate={navigate}
          onOpenEvent={handleOpenTournamentDetail}
        />
      )}
      {!mobileMenuOpen && normalSettings.showFloatingAiButton && route !== 'aiChat' && (
        <button
          type="button"
          onClick={() => {
            setAiInitialMode('chat');
            navigate('aiChat');
          }}
          title="Open NAMO AI Chat & Live Mod"
          className="fixed bottom-4 right-4 z-40 inline-flex items-center gap-2 rounded-full border border-sky-400/55 bg-gradient-to-r from-sky-600/95 to-purple-600/95 pl-1.5 pr-3.5 py-1.5 text-xs font-extrabold text-white shadow-[0_0_24px_rgba(56,189,248,0.45)] hover:opacity-95 cursor-pointer"
        >
          <PixelAnimeMascot size="sm" />
          <span>AI Chat</span>
        </button>
      )}
      <AdminQuickPopup
        open={adminPopupOpen}
        onClose={() => setAdminPopupOpen(false)}
        onOpenAdminTab={(nextTab) => {
          setAdminInitialTab(nextTab);
          navigate('admin');
        }}
        onOpenModerator={() => navigate('moderator')}
        onOpenWorkspace={() => navigate('workspace')}
      />
      <UpdateAnnouncementPopup
        open={whatsNewOpen}
        onClose={() => setWhatsNewOpen(false)}
        onNavigate={navigate}
        onOpenAdminPopup={() => setAdminPopupOpen(true)}
      />
      <WebsiteShareModal
        open={shareModalOpen}
        onClose={() => setShareModalOpen(false)}
      />
      {!mobileMenuOpen && <AiMiniModWidget events={events} onNavigate={navigate} />}
      <OfflineIndicator />
      <AuthModal />
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <AppShell />
      </AuthProvider>
    </ErrorBoundary>
  );
}
