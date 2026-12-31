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
  ChevronRight,
  Gamepad2,
  HelpCircle,
  Home,
  Menu,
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
import { PremiumPage } from './components/PremiumPage';
import { RewardsPage } from './components/RewardsPage';
import { SupportPage } from './components/SupportPage';
import { ProfilePage } from './components/ProfilePage';
import { ModeratorPanel } from './components/ModeratorPanel';
import { AdminPanel } from './components/AdminPanel';
import type {
  AdBanner,
  AppRoute,
  EsportsEvent,
  GameDoc,
  LeaderboardEntry,
  Registration,
  StreamBroadcast,
  Team,
} from './types';

const NAV_LINKS: { id: AppRoute; label: string }[] = [
  { id: 'home', label: 'Home' },
  { id: 'tournaments', label: 'Tournaments' },
  { id: 'scrims', label: 'Scrims' },
  { id: 'leaderboard', label: 'Leaderboard' },
  { id: 'teams', label: 'Teams' },
  { id: 'live', label: 'Live' },
  { id: 'rewards', label: 'Rewards' },
  { id: 'premium', label: 'Premium' },
  { id: 'collab', label: 'Collab' },
  { id: 'support', label: 'Support' },
  { id: 'profile', label: 'My Profile' },
];

const ROUTE_LABELS: Record<AppRoute, string> = {
  home: 'Home',
  tournaments: 'Tournaments',
  scrims: 'Daily Scrims',
  leaderboard: 'Leaderboard',
  teams: 'Teams & Squads',
  live: 'Live Broadcasts',
  rewards: 'Daily Tasks & Rewards',
  premium: 'NAMO Premium',
  collab: 'Collaborations',
  support: 'Support Desk',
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
    getModEntryForUser,
    notifications,
    unreadNotifCount,
    markNotificationsRead,
    activeToast,
    showLocalToast,
    dismissToast,
    openAuthModal,
  } = useAuth();

  const [route, setRoute] = useState<AppRoute>('home');
  const [routeHistory, setRouteHistory] = useState<AppRoute[]>(['home']);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [howItWorksOpen, setHowItWorksOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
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
  const [myRegistrations, setMyRegistrations] = useState<Registration[]>([]);
  const [preselectedEvent, setPreselectedEvent] = useState<EsportsEvent | null>(null);

  const triggerRefresh = useCallback(() => setRefreshTick((n) => n + 1), []);

  // Sync browser / Android hardware Back button via history.pushState & popstate
  useEffect(() => {
    const initialState = window.history.state;
    if (!initialState?.route) {
      window.history.replaceState({ route: 'home' }, '', '#home');
    }
    const onPopState = (e: PopStateEvent) => {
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

    return () => {
      unsubEvents();
      unsubGames();
      unsubTeams();
      unsubLb();
      unsubStreams();
      unsubAds();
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
    <div className="min-h-screen flex flex-col bg-[#09090d] text-white" style={{ backgroundColor: 'var(--namo-bg, #09090d)' }}>
      {/* Top Navigation */}
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#09090d]/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <button
            type="button"
            onClick={() => navigate('home')}
            className="flex items-center gap-2.5 text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            <img
              src={logoSrc}
              alt={branding.siteName}
              className="h-8 w-8 rounded-lg object-cover border border-white/15"
              referrerPolicy="no-referrer"
            />
            <span>{branding.siteName || 'NAMO ORG'}</span>
          </button>

          {/* Desktop Navigation */}
          <nav className="hidden xl:flex items-center gap-4 text-sm font-medium text-zinc-400">
            {NAV_LINKS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(item.id)}
                className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  route === item.id ? 'text-white' : 'hover:text-zinc-200'
                }`}
              >
                {item.label}
              </button>
            ))}
            {(isAuthorizedModerator || isAdmin) && (
              <button
                type="button"
                onClick={() => navigate('moderator')}
                className={`inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  route === 'moderator' ? 'text-emerald-300' : 'text-emerald-400 hover:text-emerald-200'
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                Moderator
              </button>
            )}
            {isAdmin && (
              <button
                type="button"
                onClick={() => navigate('admin')}
                className={`inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  route === 'admin' ? 'text-purple-300' : 'text-purple-400 hover:text-purple-200'
                }`}
              >
                <Shield className="w-3.5 h-3.5" />
                {isCoAdmin ? 'Co-Admin' : 'Admin'}
              </button>
            )}
          </nav>

          {/* Actions */}
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setHowItWorksOpen(true)}
              title="How NAMO ORG Works"
              className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-2.5 py-2 text-xs font-medium text-zinc-200 hover:bg-white/10 transition-colors cursor-pointer"
            >
              <HelpCircle className="w-3.5 h-3.5 text-purple-300" />
              <span className="hidden lg:inline">How It Works</span>
            </button>

            <div className="hidden sm:block">
              <PWAInstallButton compact />
            </div>

            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  const next = !notifOpen;
                  setNotifOpen(next);
                  if (next) markNotificationsRead();
                }}
                className="relative rounded-lg border border-white/10 bg-white/5 p-2 text-zinc-200 hover:bg-white/10 transition-colors cursor-pointer"
                aria-label="Open notifications"
              >
                <Bell className="w-4 h-4" />
                {unreadNotifCount > 0 && (
                  <span className="absolute -right-1 -top-1 rounded-full bg-purple-600 px-1.5 py-0.2 text-[10px] font-bold text-white leading-tight">
                    {unreadNotifCount > 9 ? '9+' : unreadNotifCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 max-w-[90vw] rounded-xl border border-white/10 bg-[#111019] p-4 shadow-2xl z-50">
                  <div className="flex items-center justify-between border-b border-white/10 pb-2.5 mb-2.5">
                    <span className="text-sm font-semibold text-white">Notifications</span>
                    <button type="button" onClick={requestPushPermission} className="text-[11px] text-purple-300 hover:text-purple-200 cursor-pointer">
                      Enable Push
                    </button>
                  </div>
                  <div className="max-h-72 overflow-y-auto space-y-2.5">
                    {notifications.length === 0 ? (
                      <p className="text-xs text-zinc-400 py-4 text-center">No announcements yet.</p>
                    ) : (
                      notifications.map((n) => (
                        <div key={n.id} className="border-b border-white/5 pb-2.5 last:border-b-0">
                          <div className="text-xs font-semibold text-white">{n.title}</div>
                          <div className="text-[11px] text-zinc-300 mt-0.5 leading-relaxed">{n.message}</div>
                          <div className="text-[10px] text-zinc-500 mt-1">{formatDateTime(n.createdAt)}</div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {user ? (
              (() => {
                const modInfo = getModEntryForUser(user.email, profile?.displayName);
                return (
                  <button
                    type="button"
                    onClick={() => navigate('profile')}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-purple-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-purple-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {isFounderAdmin && <FounderBadge compact />}
                    {modInfo && <ModeratorBadge compact symbol={modInfo.symbol} label={modInfo.symbolLabel} />}
                    {profile?.isPremium && <PremiumBadge compact />}
                    <span>My Profile</span>
                  </button>
                );
              })()
            ) : (
              <button type="button" onClick={openAuthModal} className="rounded-lg bg-purple-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-purple-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer">
                Sign In
              </button>
            )}

            <button
              type="button"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="xl:hidden rounded-lg border border-white/10 bg-white/5 p-2 text-zinc-200 hover:bg-white/10 cursor-pointer"
              aria-label="Toggle navigation menu"
            >
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Mobile / Tablet Drawer */}
        {mobileMenuOpen && (
          <div className="xl:hidden border-t border-white/10 bg-[#0d0c13] px-4 py-4 space-y-1">
            {NAV_LINKS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(item.id)}
                className={`block w-full text-left rounded-lg px-3 py-2.5 text-sm font-medium cursor-pointer ${
                  route === item.id ? 'bg-purple-600 text-white' : 'text-zinc-300 hover:bg-white/5'
                }`}
              >
                {item.label}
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
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 sm:px-6 lg:px-8 pt-6">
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
                    Back
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('home')}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#100f17] px-3 py-1.5 text-xs font-medium text-zinc-300 hover:text-white cursor-pointer"
                  >
                    <Home className="w-3.5 h-3.5" />
                    Home
                  </button>
                  <nav aria-label="Breadcrumb" className="hidden md:flex items-center gap-1.5 ml-2 text-xs text-zinc-400">
                    <button type="button" onClick={() => navigate('home')} className="hover:text-white cursor-pointer">
                      {branding.siteName}
                    </button>
                    <ChevronRight className="w-3.5 h-3.5" />
                    <span className="text-white font-medium">{ROUTE_LABELS[route]}</span>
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
                  <option value="All" className="bg-[#100f17]">All Games</option>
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
            onOpenGuide={() => setHowItWorksOpen(true)}
          />
        )}
        {route === 'tournaments' && (
          <EventsPage
            mode="tournament"
            events={filteredEvents}
            myRegistrations={myRegistrations}
            onRegisterEvent={handleSelectEventForRegister}
          />
        )}
        {route === 'scrims' && (
          <EventsPage
            mode="scrim"
            events={filteredEvents}
            myRegistrations={myRegistrations}
            onRegisterEvent={handleSelectEventForRegister}
          />
        )}
        {route === 'leaderboard' && (
          <LeaderboardPage
            entries={leaderboard}
            activeGame={activeGame}
            onOpenPremium={() => navigate('premium')}
          />
        )}
        {route === 'teams' && (
          <TeamsPage
            teams={filteredTeams}
            events={filteredEvents}
            myRegistrations={myRegistrations}
            preselectedEvent={preselectedEvent}
            onClearPreselectedEvent={() => setPreselectedEvent(null)}
            onDataChanged={triggerRefresh}
          />
        )}
        {route === 'live' && <LivePage streams={streams} />}
        {route === 'rewards' && <RewardsPage />}
        {route === 'premium' && <PremiumPage />}
        {route === 'collab' && <CollabPage />}
        {route === 'support' && <SupportPage />}
        {route === 'profile' && (
          <ProfilePage myRegistrations={myRegistrations} onDirtyChange={setHasUnsavedChanges} />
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
          />
        )}
      </main>

      {/* Bottom Ads Strip + Download App (Android / iOS / Web / Desktop) */}
      <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 pt-2">
        <AdBannerStrip ads={ads} enabled={adsConfig.enabled} placement="bottom_strip" />
      </div>
      <DownloadAppBar />

      {/* Footer */}
      <footer className="border-t border-white/10 bg-[#07070b] py-8 mt-auto">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs text-zinc-400">
          <div>
            <div className="font-semibold text-white">
              {branding.siteName || footer?.title || 'NAMO ORG'}{' '}
              <span className="ml-2 font-normal text-purple-300 uppercase tracking-wider text-[10px]">
                {branding.tagline || 'PLAY. COMPETE. DOMINATE.'}
              </span>
            </div>
            <div className="mt-1">{branding.footerBranding || footer?.body || '© 2026 NAMO ORG. Esports & Tournament Management.'}</div>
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

      {/* Real-time Notification Toast Pop-Up */}
      {activeToast && (
        <div className="fixed bottom-5 right-5 z-50 max-w-sm rounded-xl border border-purple-500/40 bg-[#14111f] p-4 shadow-2xl">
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
