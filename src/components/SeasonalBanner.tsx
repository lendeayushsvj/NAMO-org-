import React, { useEffect, useMemo, useState } from 'react';
import { Calendar, Clock, Crown, Gamepad2, Gift, Trophy } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  computeCountdown,
  formatIstClock,
  formatIstDateTime,
  formatIstTimeLabel,
  resolveActiveSeason,
} from '../lib/seasonUtils';
import { maskPublicDisplayName } from '../lib/privacy';
import type { AppRoute, SeasonWinnerRecord } from '../types';

interface SeasonalBannerProps {
  compact?: boolean;
  onNavigate?: (route: AppRoute) => void;
  winners?: SeasonWinnerRecord[];
  scrimsPlayed?: number;
}

export const SeasonalBanner: React.FC<SeasonalBannerProps> = ({
  compact = false,
  onNavigate,
  winners = [],
  scrimsPlayed,
}) => {
  const { seasonConfig, isAdmin } = useAuth();
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const activeSeason = useMemo(() => resolveActiveSeason(seasonConfig, nowMs), [seasonConfig, nowMs]);
  const countdown = useMemo(
    () => computeCountdown(activeSeason.endDateIso, nowMs),
    [activeSeason.endDateIso, nowMs]
  );

  const totalPoolMin = seasonConfig.winnerCountMin * seasonConfig.pointsPerWinner;
  const totalPoolMax = seasonConfig.winnerCountMax * seasonConfig.pointsPerWinner;
  const publishedWinners = winners.filter(
    (w) => (w.status === 'approved' || w.status === 'credited') && w.seasonKey === activeSeason.key
  );

  const required = Math.max(1, Number(seasonConfig.minScrimsRequired || 10));
  const played = scrimsPlayed ?? 0;
  const remainingScrims = Math.max(0, required - played);
  const progressPct = Math.min(100, Math.round((played / required) * 100));

  return (
    <section
      aria-label="Seasonal Event Countdown"
      className="relative overflow-hidden rounded-2xl border border-sky-400/40 bg-gradient-to-br from-[#0c1a30]/95 via-[#131226]/95 to-[#231020]/95 p-5 sm:p-6 shadow-2xl"
    >
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="space-y-2.5 max-w-2xl">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-md border border-sky-300/40 bg-sky-500/20 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-sky-100">
              <span>{activeSeason.emoji}</span>
              {activeSeason.name}
            </span>
            <span className="inline-flex items-center gap-1 rounded-md border border-amber-400/40 bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-200">
              <Clock className="w-3 h-3" />
              {formatIstClock(nowMs)}
            </span>
          </div>

          <h2 className={`${compact ? 'text-lg sm:text-xl' : 'text-xl sm:text-2xl'} font-extrabold text-white leading-tight`}>
            {activeSeason.bannerHeadline}
          </h2>
          <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed">
            {activeSeason.description}
          </p>

          <div className="flex flex-wrap items-center gap-3 text-[11px] text-zinc-300 pt-1">
            <span className="inline-flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5 text-sky-300" />
              Start: <strong className="text-white">{formatIstDateTime(activeSeason.startDateIso)}</strong>
            </span>
            <span className="inline-flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5 text-rose-300" />
              Ends: <strong className="text-white">{formatIstDateTime(activeSeason.endDateIso)}</strong>
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px]">
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/35 bg-amber-500/10 px-2.5 py-1 text-amber-200 font-semibold">
              <Gift className="w-3.5 h-3.5" />
              Grand Rewards: {formatIstTimeLabel(seasonConfig.rewardWindowStartIst)} –{' '}
              {formatIstTimeLabel(seasonConfig.rewardWindowEndIst)}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-purple-400/35 bg-purple-500/10 px-2.5 py-1 text-purple-200 font-semibold">
              <Crown className="w-3.5 h-3.5" />
              {seasonConfig.winnerCountMin}–{seasonConfig.winnerCountMax} Winners ×{' '}
              {seasonConfig.pointsPerWinner.toLocaleString('en-IN')} pts (
              {totalPoolMin.toLocaleString('en-IN')}–{totalPoolMax.toLocaleString('en-IN')} total)
            </span>
          </div>
        </div>

        {/* Live IST Countdown */}
        {seasonConfig.countdownEnabled && (
          <div className="shrink-0 space-y-2.5">
            <div className="text-[10px] font-bold uppercase tracking-widest text-sky-200 text-center">
              {countdown.ended ? 'Season Ended — Transition Pending' : 'Time Remaining (Live IST)'}
            </div>
            <div className="grid grid-cols-4 gap-2">
              {[
                { label: 'Days', val: countdown.days },
                { label: 'Hours', val: countdown.hours },
                { label: 'Min', val: countdown.minutes },
                { label: 'Sec', val: countdown.seconds },
              ].map((unit) => (
                <div
                  key={unit.label}
                  className="min-w-[60px] rounded-xl border border-white/15 bg-black/45 px-2.5 py-2.5 text-center backdrop-blur-sm"
                >
                  <div className="text-xl sm:text-2xl font-black tabular-nums text-white leading-none">
                    {String(unit.val).padStart(2, '0')}
                  </div>
                  <div className="mt-1 text-[10px] font-bold uppercase text-sky-300">{unit.label}</div>
                </div>
              ))}
            </div>
            {onNavigate && (
              <div className="flex flex-wrap justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => onNavigate('scrims')}
                  className="rounded-lg bg-sky-500 px-3 py-1.5 text-[11px] font-bold text-slate-950 hover:bg-sky-400 cursor-pointer"
                >
                  Play Scrims
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('miniGames')}
                  className="inline-flex items-center gap-1 rounded-lg border border-amber-400/40 bg-amber-500/15 px-3 py-1.5 text-[11px] font-bold text-amber-200 hover:bg-amber-500/25 cursor-pointer"
                >
                  <Gamepad2 className="w-3.5 h-3.5" /> Mini Games
                </button>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => onNavigate('admin')}
                    className="rounded-lg border border-white/15 bg-white/5 px-2.5 py-1.5 text-[11px] font-semibold text-zinc-200 hover:bg-white/10 cursor-pointer"
                  >
                    Manage Season
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Player Scrim Eligibility Progress Bar (shown on Player Dashboard) */}
      {typeof scrimsPlayed === 'number' && (
        <div className="mt-4 rounded-xl border border-white/10 bg-black/35 p-3.5 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-bold text-white inline-flex items-center gap-1.5">
              <Trophy className="w-3.5 h-3.5 text-amber-400" />
              Season Reward Eligibility: {played} / {required} Scrims
            </span>
            <span
              className={`rounded px-2 py-0.5 text-[10px] font-extrabold uppercase ${
                remainingScrims === 0
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : 'bg-amber-500/20 text-amber-200'
              }`}
            >
              {remainingScrims === 0 ? 'ELIGIBLE ✓' : `${remainingScrims} more scrims needed`}
            </span>
          </div>
          <div className="h-2.5 w-full rounded-full bg-white/10 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-sky-500 via-purple-500 to-amber-400 transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      )}

      {/* Published Winners Announcement */}
      {seasonConfig.winnersPublished && publishedWinners.length > 0 && (
        <div className="mt-4 rounded-xl border border-amber-400/40 bg-amber-500/10 p-4 space-y-2">
          <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-amber-200">
            <Crown className="w-4 h-4 text-amber-300" />
            Official {activeSeason.name} Grand Reward Winners ({publishedWinners.length})
          </div>
          <div className="flex flex-wrap gap-2">
            {publishedWinners.map((w) => (
              <span
                key={w.id}
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/35 bg-black/40 px-2.5 py-1 text-xs font-semibold text-white"
              >
                <Trophy className="w-3 h-3 text-amber-300" />
                {maskPublicDisplayName(w.userName)} · {w.pointsAwarded.toLocaleString('en-IN')} pts
              </span>
            ))}
          </div>
        </div>
      )}
    </section>
  );
};
