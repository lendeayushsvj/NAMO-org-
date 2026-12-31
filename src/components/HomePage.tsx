import React from 'react';
import { ArrowRight, Calendar, Crown, Gift, Handshake, HelpCircle, Mail, Radio, Shield, Trophy, Users } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { AdBannerStrip } from './AdBannerStrip';
import { EventCountdown } from './EventCountdown';
import {
  HERO_BANNER_URL,
  NAMO_LOGO_URL,
  SCRIMS_BANNER_URL,
  TOURNAMENT_BANNER_URL,
  sanitizeExternalUrl,
} from '../lib/validation';
import type { AdBanner, AppRoute, EsportsEvent, LeaderboardEntry, StreamBroadcast } from '../types';

interface HomePageProps {
  events: EsportsEvent[];
  leaderboard: LeaderboardEntry[];
  streams: StreamBroadcast[];
  ads?: AdBanner[];
  teamsCount: number;
  onNavigate: (route: AppRoute) => void;
  onSelectEventForRegister: (event: EsportsEvent) => void;
  onOpenGuide?: () => void;
}

export const HomePage: React.FC<HomePageProps> = ({
  events,
  leaderboard,
  streams,
  ads = [],
  teamsCount,
  onNavigate,
  onSelectEventForRegister,
  onOpenGuide,
}) => {
  const { cms, branding, theme, isAdmin, user, openAuthModal, automationConfig, adsConfig } = useAuth();
  const hero = cms.hero;
  const about = cms.about;
  const contact = cms.contact;
  const social = cms.social;
  const rules = cms.rules;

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

  const heroBanner = theme.bannerUrl || hero?.bannerUrl || HERO_BANNER_URL;
  const heroLogo = branding.logoUrl || NAMO_LOGO_URL;

  return (
    <div className="space-y-16 pb-16">
      <AdBannerStrip ads={ads} enabled={adsConfig.enabled} placement="home_top" />

      {/* Full-bleed Hero */}
      <section className="relative overflow-hidden rounded-2xl border border-white/10 bg-[#0d0b14]">
        <div className="relative min-h-[420px] lg:min-h-[480px] flex items-end">
          <img
            src={heroBanner}
            alt={`${branding.siteName} championship esports stage`}
            className="absolute inset-0 h-full w-full object-cover object-center"
            referrerPolicy="no-referrer"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#09090d] via-[#09090d]/70 to-[#09090d]/25" />

          <div className="relative z-10 w-full p-6 sm:p-10 lg:p-12">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-8">
              <div className="max-w-2xl">
                <div className="flex items-center gap-3 mb-5">
                  <img
                    src={heroLogo}
                    alt={`${branding.siteName} official emblem`}
                    className="h-12 w-12 rounded-xl object-cover border border-white/15"
                    referrerPolicy="no-referrer"
                  />
                  <div className="text-xs text-zinc-300 tracking-wide">
                    <span className="font-semibold text-white">{branding.siteName}</span>
                    <span className="mx-2 text-zinc-500">·</span>
                    <span className="uppercase tracking-widest text-purple-300">{branding.tagline || 'PLAY. COMPETE. DOMINATE.'}</span>
                  </div>
                </div>

                {theme.headerNote && (
                  <div className="mb-3 inline-flex items-center rounded-md border border-purple-500/40 bg-purple-600/20 px-3 py-1 text-xs font-medium text-purple-200">
                    {theme.headerNote}
                  </div>
                )}

                <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold text-white leading-[1.08] tracking-tight text-balance">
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
      </section>

      {/* Operational Metrics Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-white/10 border border-white/10 rounded-xl overflow-hidden">
        <div className="bg-[#0e0d14] p-5">
          <div className="text-xs text-zinc-400">Active Events</div>
          <div className="mt-1.5 font-mono text-2xl font-semibold text-white tabular-nums">
            {openEvents.length}
          </div>
        </div>
        <div className="bg-[#0e0d14] p-5">
          <div className="text-xs text-zinc-400">Available Slots</div>
          <div className="mt-1.5 font-mono text-2xl font-semibold text-white tabular-nums">
            {totalOpenSlots}
          </div>
        </div>
        <div className="bg-[#0e0d14] p-5">
          <div className="text-xs text-zinc-400">Registered Squads</div>
          <div className="mt-1.5 font-mono text-2xl font-semibold text-white tabular-nums">
            {teamsCount}
          </div>
        </div>
        <div className="bg-[#0e0d14] p-5">
          <div className="text-xs text-zinc-400">{branding.siteName} Premium</div>
          <div className="mt-1.5 font-mono text-2xl font-semibold text-purple-300 tabular-nums">
            ₹199/mo
          </div>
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

                    <div className="mt-5 pt-4 border-t border-white/10 flex items-center justify-between">
                      <span className="text-xs font-medium text-zinc-300">{ev.prizePool || ev.format}</span>
                      <button
                        type="button"
                        onClick={() => onSelectEventForRegister(ev)}
                        className="rounded-lg bg-purple-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-purple-500 transition-colors cursor-pointer"
                      >
                        Register
                      </button>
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
    </div>
  );
};
