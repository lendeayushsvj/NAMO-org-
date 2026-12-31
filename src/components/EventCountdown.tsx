import React, { useEffect, useState } from 'react';
import { CalendarRange, Clock, Flame, Users } from 'lucide-react';
import type { EsportsEvent } from '../types';

export interface EventTimingInfo {
  phase: 'upcoming' | 'live' | 'ended';
  msToStart: number;
  msToEnd: number;
  durationHours: number;
  seriesDays: number;
  estimatedPlayers: number;
  startDate: Date;
  endDate: Date;
}

function parseStartDateTime(eventDate: string, eventTime?: string): Date {
  // Expected format: "2027-01-10" and optional "19:30 IST" / "21:00"
  const datePart = (eventDate || '').trim();
  let hours = 20;
  let minutes = 0;
  if (eventTime) {
    const m = eventTime.match(/(\d{1,2}):(\d{2})/);
    if (m) {
      hours = Math.min(23, Math.max(0, Number(m[1])));
      minutes = Math.min(59, Math.max(0, Number(m[2])));
    }
  }
  const hh = String(hours).padStart(2, '0');
  const mm = String(minutes).padStart(2, '0');
  // Parse as IST (+05:30) for consistent India esports timings
  const iso = `${datePart}T${hh}:${mm}:00+05:30`;
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) {
    return new Date(Date.now() + 2 * 60 * 60 * 1000);
  }
  return parsed;
}

export function getEventTiming(ev: EsportsEvent, nowMs = Date.now()): EventTimingInfo {
  const startDate = parseStartDateTime(ev.eventDate, ev.eventTime);
  const durationHours =
    ev.durationHours && ev.durationHours > 0
      ? ev.durationHours
      : ev.eventType === 'scrim'
        ? 2
        : 4;
  const seriesDays =
    ev.seriesDays && ev.seriesDays > 0
      ? ev.seriesDays
      : ev.eventType === 'scrim'
        ? 1
        : 3;

  const totalRunMs = Math.max(durationHours, seriesDays > 1 ? (seriesDays - 1) * 24 + durationHours : durationHours) * 60 * 60 * 1000;
  const endDate = new Date(startDate.getTime() + totalRunMs);

  const msToStart = startDate.getTime() - nowMs;
  const msToEnd = endDate.getTime() - nowMs;

  let phase: EventTimingInfo['phase'] = 'upcoming';
  if (ev.status === 'completed' || ev.status === 'inactive') {
    phase = 'ended';
  } else if (ev.status === 'live') {
    phase = 'live';
  } else if (msToStart <= 0 && msToEnd > 0) {
    phase = 'live';
  } else if (msToEnd <= 0) {
    phase = 'ended';
  }

  const playersPerTeam = /duo|2v2/i.test(ev.format) ? 2 : /solo|1v1/i.test(ev.format) ? 1 : 4;
  const estimatedPlayers = Math.max(ev.totalSlots, 1) * playersPerTeam;

  return {
    phase,
    msToStart,
    msToEnd,
    durationHours,
    seriesDays,
    estimatedPlayers,
    startDate,
    endDate,
  };
}

export function formatCountdown(ms: number): string {
  const safe = Math.max(0, Math.floor(ms / 1000));
  const days = Math.floor(safe / 86400);
  const hrs = Math.floor((safe % 86400) / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const hh = String(hrs).padStart(2, '0');
  const mm = String(mins).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');
  if (days > 0) return `${days}d ${hh}h ${mm}m ${ss}s`;
  return `${hh}h ${mm}m ${ss}s`;
}

interface EventCountdownProps {
  event: EsportsEvent;
  featured?: boolean;
}

export const EventCountdown: React.FC<EventCountdownProps> = ({ event, featured = false }) => {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const info = getEventTiming(event, now);
  const isLive = info.phase === 'live';
  const isEnded = info.phase === 'ended';

  const timerLabel = isLive
    ? 'Closes in'
    : isEnded
      ? 'Session Ended'
      : 'Starts in';
  const timerValue = isLive
    ? formatCountdown(info.msToEnd)
    : isEnded
      ? '00h 00m 00s'
      : formatCountdown(info.msToStart);

  return (
    <div
      className={`rounded-xl border ${
        isLive
          ? 'border-purple-500/45 bg-purple-950/25'
          : 'border-white/10 bg-[#09090d]'
      } ${featured ? 'p-4 sm:p-5' : 'p-3'}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider">
          {isLive ? (
            <>
              <span className="h-2 w-2 rounded-full bg-red-400 animate-pulse" />
              <span className="text-red-300">Live Session</span>
            </>
          ) : isEnded ? (
            <span className="text-zinc-500">Completed</span>
          ) : (
            <>
              <Flame className="w-3.5 h-3.5 text-amber-400" />
              <span className="text-amber-300">Reminder Active</span>
            </>
          )}
        </div>

        <div className="flex items-center gap-1.5 font-mono text-xs sm:text-sm font-bold text-white tabular-nums">
          <Clock className="w-3.5 h-3.5 text-purple-400" />
          <span className="text-zinc-400 font-sans font-normal text-[11px]">{timerLabel}:</span>
          <span className={isLive ? 'text-purple-200' : isEnded ? 'text-zinc-500' : 'text-emerald-300'}>
            {timerValue}
          </span>
        </div>
      </div>

      <div className="mt-2.5 grid grid-cols-3 gap-2 text-[11px] border-t border-white/5 pt-2.5">
        <div className="min-w-0">
          <div className="text-zinc-500">Duration</div>
          <div className="font-mono font-semibold text-zinc-200">{info.durationHours} hrs/day</div>
        </div>
        <div className="min-w-0">
          <div className="text-zinc-500 flex items-center gap-1">
            <CalendarRange className="w-3 h-3 text-purple-400" /> Runs For
          </div>
          <div className="font-mono font-semibold text-zinc-200">
            {info.seriesDays} {info.seriesDays === 1 ? 'Day' : 'Days'}
          </div>
        </div>
        <div className="min-w-0">
          <div className="text-zinc-500 flex items-center gap-1">
            <Users className="w-3 h-3 text-purple-400" /> Scale
          </div>
          <div className="font-mono font-semibold text-zinc-200 truncate">
            {event.totalSlots} squads · {info.estimatedPlayers}p
          </div>
        </div>
      </div>
    </div>
  );
};
