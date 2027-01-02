import React, { useState } from 'react';
import { doc, setDoc } from 'firebase/firestore';
import {
  ArrowRight,
  Bell,
  Calendar,
  CheckCircle2,
  Crown,
  Gift,
  Globe,
  GraduationCap,
  Handshake,
  HelpCircle,
  Image as ImageIcon,
  KeyRound,
  Mail,
  MessageSquare,
  Radio,
  Shield,
  Snowflake,
  Sparkles,
  Trophy,
  Users,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { db } from '../lib/firebase';
import { THEME_PRESETS, WINTER_THEME_BANNER_URL } from '../lib/siteDefaults';
import { AdBannerStrip } from './AdBannerStrip';
import { EventCountdown } from './EventCountdown';
import { PinnedTopStrip } from './PinnedTopStrip';
import { PostEventToChatModal } from './PostEventToChatModal';
import { SeasonalBanner } from './SeasonalBanner';
import { AllFeaturesLine } from './AllFeaturesLine';
import { WhatsNewInlineStrip } from './UpdateAnnouncementPopup';
import {
  HERO_BANNER_URL,
  NAMO_LOGO_URL,
  SCRIMS_BANNER_URL,
  TOURNAMENT_BANNER_URL,
  sanitizeExternalUrl,
} from '../lib/validation';
import type {
  AdBanner,
  AppRoute,
  EsportsEvent,
  LeaderboardEntry,
  SeasonWinnerRecord,
  StreamBroadcast,
} from '../types';

interface HomePageProps {
  events: EsportsEvent[];
  leaderboard: LeaderboardEntry[];
  streams: StreamBroadcast[];
  ads?: AdBanner[];
  teamsCount: number;
  onNavigate: (route: AppRoute) => void;
  onSelectEventForRegister: (event: EsportsEvent) => void;
  onViewDetails?: (event: EsportsEvent) => void;
  onOpenEventId?: (eventId: string) => void;
  onOpenGuide?: () => void;
  snowEnabled?: boolean;
  onToggleSnow?: () => void;
  seasonWinners?: SeasonWinnerRecord[];
  onOpenAdminPopup?: () => void;
  onOpenWhatsNew?: () => void;
}

const UPDATE_LOG_ITEMS: {
  id: string;
  badge: string;
  title: string;
  desc: string;
  route: AppRoute;
  accent: string;
}[] = [
  {
    id: 'winter',
    badge: 'NEW THEME 🎄',
    title: 'Winter Wonderland Sketch Edition ❄️☃️',
    desc: 'Colorful twilight sketch hero banner, falling snow toggle, frosted aurora cards, and festive Winter vibes 🎄🥶☃️❄️🌬️🍷.',
    route: 'home',
    accent: 'from-sky-500/20 via-purple-500/15 to-rose-500/20 border-sky-400/35',
  },
  {
    id: 'comments',
    badge: 'NEW SOCIAL',
    title: 'Tournament & Scrim Comments + LFG',
    desc: 'Comment directly on any tournament or scrim page, ask questions, post LFG requests, or recruit squadmates live.',
    route: 'tournaments',
    accent: 'from-emerald-500/20 to-teal-500/15 border-emerald-400/35',
  },
  {
    id: 'chat_share',
    badge: 'NEW CHAT',
    title: 'Post Events to World Chat & Build Teams',
    desc: 'Share any tournament straight into Global World Chat as an interactive join, LFG, or team recruitment card.',
    route: 'worldChat',
    accent: 'from-cyan-500/20 to-blue-500/15 border-cyan-400/35',
  },
  {
    id: 'staff_dm',
    badge: 'NEW ADMIN/MOD',
    title: 'Admin & Mod Direct Player Messages',
    desc: 'Admins and Mods can DM any player directly with optional instant notification bell alerts from profiles and panels.',
    route: 'worldChat',
    accent: 'from-rose-500/20 to-pink-500/15 border-rose-400/35',
  },
  {
    id: 'ai_mgr',
    badge: 'NAMO 2.0',
    title: 'AI Manager, IDP & DAU Analytics',
    desc: 'Multi-language AI command preview, dedicated Room ID/Password IDP center, and real-time player analytics.',
    route: 'admin',
    accent: 'from-amber-500/20 to-orange-500/15 border-amber-400/35',
  },
  {
    id: 'hubs',
    badge: 'NAMO 2.0',
    title: 'Coaching, Updates, HQ & Poster Studio',
    desc: 'Training channels, public update alerts, private staff workspace, Discord-style search (Ctrl+K), and poster editor.',
    route: 'updates',
    accent: 'from-violet-500/20 to-fuchsia-500/15 border-violet-400/35',
  },
];

const HOW_TO_USE_STEPS: { step: string; title: string; desc: string; route: AppRoute; emoji: string }[] = [
  {
    step: '01',
    title: 'Sign In & Get Player ID',
    desc: 'Verify your account to unlock your unique NAMO Player ID, profile web link, roles, and match stats.',
    route: 'profile',
    emoji: '🎮',
  },
  {
    step: '02',
    title: 'Create or Build Your Squad',
    desc: 'Register a 4-player team with substitute, IGNs, and logos — or find teammates in World Chat first.',
    route: 'teams',
    emoji: '🛡️',
  },
  {
    step: '03',
    title: 'Join Tournaments & Scrims',
    desc: 'Pick Daily Scrims (3/5/9 PM), Sunday Weekly Scrims, or official tournaments and reserve your slot live.',
    route: 'tournaments',
    emoji: '🏆',
  },
  {
    step: '04',
    title: 'Comment & Recruit in Chat',
    desc: 'Open any event to comment or post LFG/Recruitment. Tap "Post to Chat" to invite players from World Chat.',
    route: 'worldChat',
    emoji: '💬',
  },
  {
    step: '05',
    title: 'Get Lobby IDP & Track Points',
    desc: 'Approved captains unlock Room ID & Password. Live match points update the official & bonus leaderboards.',
    route: 'leaderboard',
    emoji: '📊',
  },
  {
    step: '06',
    title: 'Claim Rewards & Go Premium',
    desc: 'Complete daily tasks for points, unlock Premium perks, download certificates, or chat with Support anytime.',
    route: 'rewards',
    emoji: '🎁',
  },
];

export const HomePage: React.FC<HomePageProps> = ({
  events,
  leaderboard,
  streams,
  ads = [],
  teamsCount,
  onNavigate,
  onSelectEventForRegister,
  onViewDetails,
  onOpenEventId,
  onOpenGuide,
  snowEnabled = true,
  onToggleSnow,
  seasonWinners = [],
  onOpenAdminPopup,
  onOpenWhatsNew,
}) => {
  const { cms, branding, theme, isAdmin, user, openAuthModal, automationConfig, adsConfig, t } = useAuth();
  const [chatShareEvent, setChatShareEvent] = useState<EsportsEvent | null>(null);
  const [applyingWinter, setApplyingWinter] = useState(false);
  const [winterMsg, setWinterMsg] = useState('');

  const hero = cms.hero;
  const about = cms.about;
  const contact = cms.contact;
  const social = cms.social;
  const rules = cms.rules;

  const isWinterTheme = theme.presetId === 'winter_wonderland';
  const showWinterHero = isWinterTheme || theme.presetId === 'default';
  const winterPreset = THEME_PRESETS.find((p) => p.presetId === 'winter_wonderland');

  const handleApplyWinterLive = async () => {
    if (!isAdmin || !winterPreset) return;
    setApplyingWinter(true);
    try {
      await setDoc(doc(db, 'siteSettings', 'theme'), {
        key: 'theme',
        config: { ...winterPreset, expiresAt: '' },
        updatedAt: new Date().toISOString(),
      });
      setWinterMsg('Winter Wonderland theme applied live for everyone!');
    } catch {
      setWinterMsg('Could not persist theme right now.');
    } finally {
      setApplyingWinter(false);
    }
  };

  const openEvents = events.filter((e) => e.status === 'open' || e.status === 'live').slice(0, 3);
  const topFive = [...leaderboard]
    .filter((l) => l.period === 'overall')
    .sort((a, b) => b.officialTotal - a.officialTotal)
    .slice(0, 5);
  const liveStream = streams.find((s) => s.status === 'live');

  const socialLinks = [
    { label: 'Instagram', url: sanitizeExternalUrl(branding.instagramUrl || social?.instagramUrl) },
    { label: 'YouTube', url: sanitizeExternalUrl(branding.youtubeUrl || social?.youtubeUrl) },
    { label: 'Discord', url: sanitizeExternalUrl(branding.discordUrl || social?.discordUrl) },
    { label: 'Twitter / X', url: sanitizeExternalUrl(branding.twitterUrl || social?.twitterUrl) },
  ].filter((item) => Boolean(item.url));

  const totalOpenSlots = events
    .filter((e) => e.status === 'open')
    .reduce((acc, ev) => acc + Math.max(0, ev.totalSlots - ev.filledSlots), 0);

  const heroBanner = showWinterHero
    ? WINTER_THEME_BANNER_URL
    : theme.bannerUrl || hero?.bannerUrl || HERO_BANNER_URL;
  const heroLogo = branding.logoUrl || NAMO_LOGO_URL;

  return (
    <div className="space-y-12 pb-16 namo-3d-enter">
      <PinnedTopStrip onNavigate={onNavigate} onOpenEventId={onOpenEventId} />

      {onOpenWhatsNew && <WhatsNewInlineStrip onOpen={onOpenWhatsNew} />}

      <SeasonalBanner onNavigate={onNavigate} winners={seasonWinners} />

      <AllFeaturesLine onNavigate={onNavigate} onOpenAdminPopup={onOpenAdminPopup} />

      <AdBannerStrip ads={ads} enabled={adsConfig.enabled} placement="home_top" />

      {/* Festive Winter Wonderland Hero Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-sky-400/35 bg-gradient-to-r from-sky-900/55 via-purple-900/50 to-rose-900/55 px-4 py-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-2 font-semibold text-sky-100">
          <span className="text-base leading-none">🎄🥶☃️❄️🌬️🍷</span>
          <span>{t('home.winterBanner', 'NAMO ORG Winter Wonderland Edition — Colorful Sketch UI & NAMO 2.0 Features Live!')}</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('aiChat')}
            className="inline-flex items-center gap-1 rounded-lg border border-amber-300/40 bg-amber-500/20 px-2.5 py-1 text-[11px] font-bold text-amber-100 hover:bg-amber-500/30 cursor-pointer"
          >
            <Sparkles className="w-3 h-3" />
            {t('home.aiBtn', 'AI Chat & Live Mod')}
          </button>
          {onToggleSnow && (
            <button
              type="button"
              onClick={onToggleSnow}
              className="inline-flex items-center gap-1 rounded-lg border border-sky-300/35 bg-sky-500/20 px-2.5 py-1 text-[11px] font-semibold text-sky-100 hover:bg-sky-500/30 cursor-pointer"
            >
              <Snowflake className="w-3 h-3" />
              {snowEnabled ? 'Snow: ON' : 'Snow: OFF'}
            </button>
          )}
          {isAdmin && !isWinterTheme && (
            <button
              type="button"
              disabled={applyingWinter}
              onClick={handleApplyWinterLive}
              className="rounded-lg bg-gradient-to-r from-sky-500 to-rose-500 px-3 py-1 text-[11px] font-semibold text-white hover:opacity-95 cursor-pointer disabled:opacity-50"
            >
              {applyingWinter ? 'Applying...' : 'Apply Winter Theme Live 🎄'}
            </button>
          )}
        </div>
      </div>
      {winterMsg && (
        <div className="rounded-lg border border-emerald-400/35 bg-emerald-500/15 px-4 py-2 text-xs text-emerald-100 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-300" /> {winterMsg}
        </div>
      )}

      {/* Full-bleed Hero with Winter Aurora Frame */}
      <section className="winter-aurora-border p-[1.5px] rounded-2xl shadow-2xl shadow-sky-950/40">
        <div className="relative overflow-hidden rounded-[15px] bg-[#07111f]">
        <div className="relative min-h-[430px] lg:min-h-[490px] flex items-end">
          <img
            src={heroBanner}
            alt={`${branding.siteName} winter festival esports stage`}
            className="absolute inset-0 h-full w-full object-cover object-center"
            referrerPolicy="no-referrer"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#07111f] via-[#07111f]/65 to-[#07111f]/15" />

          <div className="relative z-10 w-full p-6 sm:p-10 lg:p-12">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-8">
              <div className="max-w-2xl">
                <div className="flex items-center gap-3 mb-5">
                  <img
                    src={heroLogo}
                    alt={`${branding.siteName} official emblem`}
                    className="h-12 w-12 rounded-xl object-cover border border-sky-300/40 shadow-lg"
                    referrerPolicy="no-referrer"
                  />
                  <div className="text-xs text-sky-100 tracking-wide">
                    <span className="font-semibold text-white">{branding.siteName}</span>
                    <span className="mx-2 text-sky-300/70">·</span>
                    <span className="uppercase tracking-widest text-amber-300">{branding.tagline || 'PLAY. COMPETE. DOMINATE.'}</span>
                  </div>
                </div>

                {theme.headerNote && (
                  <div className="mb-3 inline-flex items-center rounded-md border border-sky-400/45 bg-gradient-to-r from-sky-500/25 via-purple-500/25 to-rose-500/25 px-3 py-1 text-xs font-semibold text-white">
                    {theme.headerNote}
                  </div>
                )}

                <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold text-white leading-[1.08] tracking-tight text-balance drop-shadow-md">
                  {branding.homepageHeading || hero?.title || 'PLAY. COMPETE. DOMINATE.'}
                </h1>

                <p className="mt-4 text-sm sm:text-base text-zinc-300 leading-relaxed max-w-xl">
                  {branding.siteDescription ||
                    hero?.subtitle ||
                    'Register your squad for official tournaments, daily competitive scrims, live leaderboard rankings, and in-app broadcasts.'}
                </p>

                <div className="mt-7 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => onNavigate('tournaments')}
                    className="inline-flex items-center gap-2 rounded-lg bg-purple-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-purple-500 transition-colors cursor-pointer"
                  >
                    Browse Tournaments
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (!user) openAuthModal();
                      else onNavigate('teams');
                    }}
                    className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-black/50 px-5 py-2.5 text-sm font-medium text-white hover:bg-white/10 transition-colors cursor-pointer"
                  >
                    Register Squad
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('premium')}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-purple-500/45 bg-purple-950/50 px-4 py-2.5 text-sm font-semibold text-purple-200 hover:bg-purple-900/50 transition-colors cursor-pointer"
                  >
                    <Crown className="w-4 h-4" />
                    BUY NAMO PREMIUM
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('rewards')}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/40 bg-amber-500/10 px-4 py-2.5 text-sm font-semibold text-amber-200 hover:bg-amber-500/20 transition-colors cursor-pointer"
                  >
                    <Gift className="w-4 h-4" />
                    Daily Tasks
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('collab')}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-4 py-2.5 text-sm font-medium text-zinc-200 hover:bg-white/10 transition-colors cursor-pointer"
                  >
                    <Handshake className="w-4 h-4 text-purple-300" />
                    Collaborate
                  </button>
                  {onOpenGuide && (
                    <button
                      type="button"
                      onClick={onOpenGuide}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-4 py-2.5 text-sm font-medium text-zinc-200 hover:bg-white/10 transition-colors cursor-pointer"
                    >
                      <HelpCircle className="w-4 h-4 text-purple-300" />
                      How It Works
                    </button>
                  )}
                </div>
              </div>

              {liveStream && (
                <button
                  type="button"
                  onClick={() => onNavigate('live')}
                  className="flex items-center gap-3 rounded-xl border border-purple-500/40 bg-black/65 px-4 py-3 text-left hover:bg-black/80 transition-colors cursor-pointer shrink-0 max-w-xs"
                >
                  <Radio className="w-5 h-5 text-purple-400 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-purple-300">Live Broadcast</div>
                    <div className="text-sm font-semibold text-white truncate">{liveStream.title}</div>
                  </div>
                </button>
              )}
            </div>
          </div>
        </div>
        </div>
      </section>

      {/* Operational Metrics Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-sky-400/20 border border-sky-400/25 rounded-xl overflow-hidden">
        <div className="winter-glass p-5">
          <div className="text-xs text-sky-200/80">Active Events ❄️</div>
          <div className="mt-1.5 font-mono text-2xl font-semibold text-white tabular-nums">
            {openEvents.length}
          </div>
        </div>
        <div className="winter-glass p-5">
          <div className="text-xs text-emerald-200/80">Available Slots 🎄</div>
          <div className="mt-1.5 font-mono text-2xl font-semibold text-emerald-200 tabular-nums">
            {totalOpenSlots}
          </div>
        </div>
        <div className="winter-glass p-5">
          <div className="text-xs text-amber-200/80">Registered Squads ☃️</div>
          <div className="mt-1.5 font-mono text-2xl font-semibold text-amber-200 tabular-nums">
            {teamsCount}
          </div>
        </div>
        <div className="winter-glass p-5">
          <div className="text-xs text-rose-200/80">{branding.siteName} Premium 🍷</div>
          <div className="mt-1.5 font-mono text-2xl font-semibold text-rose-200 tabular-nums">
            ₹199/mo
          </div>
        </div>
      </section>

      {/* Quick Community & Team Building Hub */}
      <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          { label: 'World Chat & LFG', route: 'worldChat' as AppRoute, icon: Globe, color: 'border-sky-400/35 bg-sky-500/15 text-sky-100' },
          { label: 'Direct Messages', route: 'worldChat' as AppRoute, icon: MessageSquare, color: 'border-rose-400/35 bg-rose-500/15 text-rose-100' },
          { label: 'Build Your Team', route: 'teams' as AppRoute, icon: Users, color: 'border-emerald-400/35 bg-emerald-500/15 text-emerald-100' },
          { label: 'Updates & Alerts', route: 'updates' as AppRoute, icon: Bell, color: 'border-amber-400/35 bg-amber-500/15 text-amber-100' },
          { label: 'Coaching Hub', route: 'coaching' as AppRoute, icon: GraduationCap, color: 'border-purple-400/35 bg-purple-500/15 text-purple-100' },
          { label: 'Poster Editor', route: 'poster' as AppRoute, icon: ImageIcon, color: 'border-cyan-400/35 bg-cyan-500/15 text-cyan-100' },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.label}
              type="button"
              onClick={() => onNavigate(item.route)}
              className={`flex items-center gap-2 rounded-xl border px-3 py-3 text-left text-xs font-semibold hover:brightness-110 transition-all cursor-pointer ${item.color}`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </section>

      {/* Front-Page Update Log — What's New */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-sky-300">
              <Sparkles className="w-4 h-4" /> Update Log — NAMO ORG 2.0 Winter Release
            </div>
            <h2 className="mt-1 text-2xl font-bold text-white">What&apos;s New on the Platform 🎄❄️</h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('updates')}
            className="inline-flex items-center gap-1 text-xs font-semibold text-sky-300 hover:text-sky-200 cursor-pointer"
          >
            View All Announcements <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {UPDATE_LOG_ITEMS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.route)}
              className={`text-left rounded-2xl border bg-gradient-to-br p-5 hover:-translate-y-0.5 transition-all cursor-pointer ${item.accent}`}
            >
              <div className="inline-flex rounded-md bg-black/35 border border-white/15 px-2 py-0.5 text-[10px] font-bold tracking-wider text-white">
                {item.badge}
              </div>
              <h3 className="mt-3 text-base font-bold text-white">{item.title}</h3>
              <p className="mt-1.5 text-xs text-zinc-200/90 leading-relaxed">{item.desc}</p>
              <div className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-sky-200">
                Open Feature <ArrowRight className="w-3.5 h-3.5" />
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Visible Front-Page How to Use Guide */}
      <section className="rounded-2xl border border-emerald-400/25 winter-glass p-6 sm:p-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-300">
              <KeyRound className="w-4 h-4" /> Step-by-Step Guide
            </div>
            <h2 className="mt-1 text-2xl font-bold text-white">How to Use NAMO ORG ☃️</h2>
            <p className="mt-1 text-xs text-zinc-300">
              Everything you need from signup to winning prizes — no guesswork required.
            </p>
          </div>
          {onOpenGuide && (
            <button
              type="button"
              onClick={onOpenGuide}
              className="inline-flex items-center gap-1.5 rounded-lg border border-sky-300/40 bg-sky-500/20 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-500/30 cursor-pointer"
            >
              <HelpCircle className="w-4 h-4" /> Open Full Interactive Guide
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {HOW_TO_USE_STEPS.map((st) => (
            <button
              key={st.step}
              type="button"
              onClick={() => onNavigate(st.route)}
              className="text-left rounded-xl border border-white/10 bg-[#07111f]/75 p-4 hover:border-sky-400/45 transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-bold text-sky-300">STEP {st.step}</span>
                <span className="text-xl leading-none">{st.emoji}</span>
              </div>
              <h3 className="mt-2 text-sm font-bold text-white">{st.title}</h3>
              <p className="mt-1 text-xs text-zinc-300 leading-relaxed">{st.desc}</p>
            </button>
          ))}
        </div>
      </section>

      {/* Live Session Timer + New User How It Works Box */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {openEvents[0] && (
          <div className="lg:col-span-7 rounded-xl border border-purple-500/30 bg-[#100f17] p-5 flex flex-col justify-between gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-purple-300">
                  {openEvents[0].status === 'live' ? 'Active Live Session' : 'Next Scrim / Event Reminder'}
                  {automationConfig.autoNotifyBotEnabled ? ' · Auto-Bot ON' : ''}
                </div>
                <h2 className="mt-1 text-lg font-bold text-white">{openEvents[0].title}</h2>
              </div>
              <button
                type="button"
                onClick={() => onSelectEventForRegister(openEvents[0])}
                className="rounded-lg bg-purple-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-purple-500 cursor-pointer"
              >
                Quick Register
              </button>
            </div>
            <EventCountdown event={openEvents[0]} featured />
          </div>
        )}

        <button
          type="button"
          onClick={() => onOpenGuide?.()}
          className={`${openEvents[0] ? 'lg:col-span-5' : 'lg:col-span-12'} text-left rounded-xl border border-white/10 bg-[#100f17] hover:border-purple-500/45 p-5 flex flex-col justify-between gap-3 transition-colors cursor-pointer`}
        >
          <div>
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-purple-300 uppercase tracking-wider">
              <HelpCircle className="w-4 h-4" />
              New Here? How It Works
            </div>
            <h3 className="mt-2 text-base font-bold text-white">
              Tap to see how tournaments, auto-booking & Premium work
            </h3>
            <p className="mt-1.5 text-xs text-zinc-400 leading-relaxed">
              Step-by-step guide covering squad creation, live timers, auto-registration bot, Premium Crown badges, priority slots, and certificates.
            </p>
          </div>
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-purple-300">
            Open Interactive Guide <ArrowRight className="w-3.5 h-3.5" />
          </span>
        </button>
      </section>

      <AdBannerStrip ads={ads} enabled={adsConfig.enabled} placement="home_mid" />

      {/* Featured Events */}
      <section>
        <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
          <div>
            <h2 className="text-2xl font-bold text-white tracking-tight">Featured Tournaments & Scrims</h2>
            <p className="mt-1 text-sm text-zinc-400">
              Live slot availability updated directly from confirmed registrations.
            </p>
          </div>
          <div className="flex items-center gap-4 text-sm">
            <button type="button" onClick={() => onNavigate('tournaments')} className="text-purple-300 hover:text-purple-200 transition-colors cursor-pointer">
              All Tournaments
            </button>
            <button type="button" onClick={() => onNavigate('scrims')} className="text-zinc-300 hover:text-white transition-colors cursor-pointer">
              Daily Scrims
            </button>
          </div>
        </div>

        {openEvents.length === 0 ? (
          <div className="rounded-xl border border-white/10 bg-[#100f17] p-10 text-center">
            <Trophy className="w-8 h-8 text-zinc-600 mx-auto" />
            <p className="mt-3 text-sm text-zinc-300">No live tournaments or scrims have been published yet.</p>
            {isAdmin && (
              <button
                type="button"
                onClick={() => onNavigate('admin')}
                className="mt-4 rounded-lg bg-purple-600 px-4 py-2 text-sm font-medium text-white hover:bg-purple-500 transition-colors cursor-pointer"
              >
                Open Admin Panel to Launch Events
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {openEvents.map((ev) => {
              const remaining = Math.max(0, ev.totalSlots - ev.filledSlots);
              const pct = Math.min(100, Math.round((ev.filledSlots / Math.max(1, ev.totalSlots)) * 100));
              const fallbackBanner = ev.eventType === 'scrim' ? SCRIMS_BANNER_URL : TOURNAMENT_BANNER_URL;
              return (
                <article
                  key={ev.id}
                  className="flex flex-col overflow-hidden rounded-xl border border-white/10 bg-[#100f17] hover:border-purple-500/40 transition-colors"
                >
                  <div className="relative aspect-video bg-[#0b0a10] overflow-hidden">
                    <img src={ev.bannerUrl || fallbackBanner} alt={ev.title} className="h-full w-full object-cover" referrerPolicy="no-referrer" />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#100f17] via-transparent to-transparent" />
                  </div>
                  <div className="flex flex-1 flex-col p-5">
                    <div className="text-xs text-zinc-400">
                      <span>{ev.eventType === 'scrim' ? 'Daily Scrim' : 'Tournament'}</span>
                      <span className="mx-2">·</span>
                      <span>{ev.game}</span>
                      <span className="mx-2">·</span>
                      <span className={ev.status === 'live' ? 'text-purple-300 font-medium' : 'text-emerald-400 font-medium'}>
                        {ev.status === 'live' ? 'Live' : 'Open'}
                      </span>
                    </div>
                    <h3 className="mt-2 text-lg font-semibold text-white">{ev.title}</h3>
                    <div className="mt-3 flex items-center gap-4 text-xs text-zinc-400">
                      <span className="inline-flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5" />
                        {ev.eventDate} {ev.eventTime ? `· ${ev.eventTime}` : ''}
                      </span>
                    </div>

                    <div className="mt-3">
                      <EventCountdown event={ev} />
                    </div>

                    <div className="mt-4">
                      <div className="flex items-center justify-between text-xs mb-1.5">
                        <span className="text-zinc-400">Slot availability</span>
                        <span className="font-mono text-white tabular-nums">{remaining} open / {ev.totalSlots} total</span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                        <div className="h-full bg-purple-500" style={{ width: `${pct}%` }} />
                      </div>
                    </div>

                    <div className="mt-5 pt-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-medium text-zinc-300">{ev.prizePool || ev.format}</span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {onViewDetails && (
                          <button
                            type="button"
                            onClick={() => onViewDetails(ev)}
                            className="rounded-lg border border-white/15 bg-white/5 px-2.5 py-1.5 text-[11px] font-medium text-zinc-200 hover:bg-white/10 cursor-pointer"
                          >
                            Comments
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setChatShareEvent(ev)}
                          className="rounded-lg border border-sky-400/35 bg-sky-500/15 px-2.5 py-1.5 text-[11px] font-medium text-sky-200 hover:bg-sky-500/25 cursor-pointer"
                        >
                          Post to Chat
                        </button>
                        <button
                          type="button"
                          onClick={() => onSelectEventForRegister(ev)}
                          className="rounded-lg bg-purple-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-purple-500 transition-colors cursor-pointer"
                        >
                          Register
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Split Standings Preview + About/Rules */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-7 rounded-xl border border-white/10 bg-[#100f17] p-6">
          <div className="flex items-center justify-between gap-4 mb-5">
            <div>
              <h2 className="text-xl font-bold text-white">Overall Standings</h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                Official points strictly separated from NAMO Premium bonus points.
              </p>
            </div>
            <button type="button" onClick={() => onNavigate('leaderboard')} className="text-xs font-medium text-purple-300 hover:text-purple-200 transition-colors whitespace-nowrap cursor-pointer">
              Full Leaderboard
            </button>
          </div>

          {topFive.length === 0 ? (
            <p className="text-sm text-zinc-400 py-8 text-center">
              Standings will appear here as soon as the Founder Admin publishes match results.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-white/10 text-left text-xs text-zinc-400">
                    <th className="pb-2.5 pr-3 font-medium">Rank</th>
                    <th className="pb-2.5 pr-3 font-medium">Team</th>
                    <th className="pb-2.5 pr-3 text-right font-medium">Kills</th>
                    <th className="pb-2.5 pr-3 text-right font-medium">Official</th>
                    <th className="pb-2.5 text-right font-medium text-purple-300">Bonus</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {topFive.map((row, i) => (
                    <tr key={row.id} className="hover:bg-white/[0.02]">
                      <td className="py-3 pr-3 font-mono tabular-nums text-zinc-300">#{i + 1}</td>
                      <td className="py-3 pr-3 font-medium text-white">{row.teamName}</td>
                      <td className="py-3 pr-3 text-right font-mono tabular-nums text-zinc-300">{row.kills}</td>
                      <td className="py-3 pr-3 text-right font-mono tabular-nums font-semibold text-white">{row.officialTotal}</td>
                      <td className="py-3 text-right font-mono tabular-nums text-purple-300">+{row.premiumBonus}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="lg:col-span-5 space-y-6">
          <div className="rounded-xl border border-white/10 bg-[#100f17] p-6">
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <Shield className="w-4 h-4 text-purple-400" />
              {about?.title || `About ${branding.siteName}`}
            </h2>
            <p className="mt-3 text-sm text-zinc-300 leading-relaxed">{about?.body}</p>
          </div>

          <div className="rounded-xl border border-white/10 bg-[#100f17] p-6">
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <Users className="w-4 h-4 text-purple-400" />
              Fair Play Summary
            </h2>
            <p className="mt-3 text-xs text-zinc-300 leading-relaxed whitespace-pre-line">{rules?.body}</p>
          </div>
        </div>
      </section>

      {/* Contact & Social Band */}
      <section className="rounded-xl border border-white/10 bg-[#100f17] p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
          <h2 className="text-xl font-bold text-white">{contact?.title || 'Contact & Operations'}</h2>
          <p className="mt-1.5 text-sm text-zinc-400 max-w-lg">{contact?.body}</p>
          <div className="mt-4 flex flex-wrap items-center gap-6 text-sm text-zinc-200">
            <span className="inline-flex items-center gap-2">
              <Mail className="w-4 h-4 text-purple-400" />
              {branding.contactEmail || contact?.email || 'namoesports01@gmail.com'}
            </span>
            <span className="text-zinc-400">
              Contact: <span className="text-zinc-200">{branding.contactPhone || contact?.contactPhone || 'Coming soon'}</span>
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {socialLinks.length > 0 ? (
            socialLinks.map((s) => (
              <a
                key={s.label}
                href={s.url!}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-lg border border-white/15 bg-white/5 px-4 py-2 text-xs font-medium text-white hover:bg-white/10 transition-colors"
              >
                {s.label}
              </a>
            ))
          ) : (
            <button
              type="button"
              onClick={() => onNavigate('support')}
              className="rounded-lg bg-purple-600 px-4 py-2 text-sm font-medium text-white hover:bg-purple-500 transition-colors cursor-pointer"
            >
              Contact Support Desk
            </button>
          )}
        </div>
      </section>

      <PostEventToChatModal
        event={chatShareEvent}
        onClose={() => setChatShareEvent(null)}
        onGoToWorldChat={() => onNavigate('worldChat')}
      />
    </div>
  );
};
