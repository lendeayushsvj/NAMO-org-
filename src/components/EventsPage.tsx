import React, { useState } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { Bot, Calendar, Clock, Crown, KeyRound, Lock, Search, Trophy, Users } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { db } from '../lib/firebase';
import { SCRIMS_BANNER_URL, TOURNAMENT_BANNER_URL } from '../lib/validation';
import { EventCountdown } from './EventCountdown';
import type { EsportsEvent, EventLobby, Registration } from '../types';

interface EventsPageProps {
  mode: 'tournament' | 'scrim';
  events: EsportsEvent[];
  myRegistrations: Registration[];
  onRegisterEvent: (event: EsportsEvent) => void;
}

export const EventsPage: React.FC<EventsPageProps> = ({
  mode,
  events,
  myRegistrations,
  onRegisterEvent,
}) => {
  const { user, profile, isAdmin, automationConfig } = useAuth();
  const [statusFilter, setStatusFilter] = useState<'all' | 'open' | 'live' | 'completed'>('all');
  const [search, setSearch] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [lobbyMap, setLobbyMap] = useState<Record<string, EventLobby | null>>({});
  const [lobbyError, setLobbyError] = useState<Record<string, string>>({});

  const filtered = events.filter((ev) => {
    if (ev.eventType !== mode) return false;
    if (ev.status === 'inactive' && !isAdmin) return false;
    if (statusFilter !== 'all' && ev.status !== statusFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return ev.title.toLowerCase().includes(q) || ev.game.toLowerCase().includes(q);
    }
    return true;
  });

  const handleLoadLobby = async (eventId: string) => {
    setLobbyError((prev) => ({ ...prev, [eventId]: '' }));
    try {
      const snap = await getDoc(doc(db, 'eventLobby', eventId));
      if (!snap.exists()) {
        setLobbyError((prev) => ({
          ...prev,
          [eventId]: 'Lobby credentials have not been published yet.',
        }));
        return;
      }
      setLobbyMap((prev) => ({ ...prev, [eventId]: snap.data() as EventLobby }));
    } catch {
      setLobbyError((prev) => ({
        ...prev,
        [eventId]: 'Lobby credentials are restricted to approved squad captains and the Founder Admin.',
      }));
    }
  };

  return (
    <div className="space-y-8 pb-16">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-white/10 pb-6">
        <div>
          <h1 className="text-3xl font-bold text-white tracking-tight">
            {mode === 'tournament' ? 'Tournaments' : 'Daily Scrims'}
          </h1>
          <p className="mt-1.5 text-sm text-zinc-400">
            {mode === 'tournament'
              ? 'Official bracketed Free Fire MAX and competitive events with verified slot tracking.'
              : 'Scheduled daily practice lobbies to earn points and sharpen squad synergy.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search events..."
              className="rounded-lg border border-white/10 bg-[#100f17] pl-9 pr-3 py-2 text-sm text-white placeholder:text-zinc-500 focus:border-purple-500 focus:outline-none w-52"
            />
          </div>

          <div className="flex items-center gap-1 rounded-lg bg-[#100f17] p-1 border border-white/10">
            {(['all', 'open', 'live', 'completed'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setStatusFilter(tab)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium capitalize transition-colors cursor-pointer ${
                  statusFilter === tab ? 'bg-purple-600 text-white' : 'text-zinc-400 hover:text-white'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-white/10 bg-[#100f17] p-12 text-center">
          <Trophy className="w-8 h-8 text-zinc-600 mx-auto" />
          <h3 className="mt-3 text-base font-semibold text-white">
            No {mode === 'tournament' ? 'tournaments' : 'scrims'} found
          </h3>
          <p className="mt-1 text-sm text-zinc-400">
            Check back soon or adjust your status filter.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {filtered.map((ev) => {
            const remaining = Math.max(0, ev.totalSlots - ev.filledSlots);
            const pct = Math.min(100, Math.round((ev.filledSlots / Math.max(1, ev.totalSlots)) * 100));
            const userReg = myRegistrations.find((r) => r.eventId === ev.id);
            const isExpanded = expandedId === ev.id;
            const lobby = lobbyMap[ev.id];
            const banner = ev.bannerUrl || (mode === 'scrim' ? SCRIMS_BANNER_URL : TOURNAMENT_BANNER_URL);

            return (
              <article
                key={ev.id}
                className="flex flex-col overflow-hidden rounded-xl border border-white/10 bg-[#100f17]"
              >
                <div className="relative h-48 bg-[#0b0a10] overflow-hidden">
                  <img
                    src={banner}
                    alt={ev.title}
                    className="h-full w-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#100f17] via-[#100f17]/30 to-transparent" />
                </div>

                <div className="p-6 flex-1 flex flex-col">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-400">
                    <span>
                      {ev.game} · {ev.format}
                    </span>
                    <span
                      className={`font-medium capitalize ${
                        ev.status === 'open'
                          ? 'text-emerald-400'
                          : ev.status === 'live'
                          ? 'text-purple-300'
                          : ev.status === 'completed'
                          ? 'text-zinc-300'
                          : 'text-amber-400'
                      }`}
                    >
                      {ev.status}
                    </span>
                  </div>

                  <h2 className="mt-2 text-xl font-bold text-white">{ev.title}</h2>

                  <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-zinc-300">
                    <span className="inline-flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-purple-400" />
                      {ev.eventDate}
                    </span>
                    {ev.eventTime && (
                      <span className="inline-flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-purple-400" />
                        {ev.eventTime}
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                      <Users className="w-3.5 h-3.5 text-purple-400" />
                      {ev.filledSlots}/{ev.totalSlots} filled
                    </span>
                  </div>

                  <div className="mt-4">
                    <EventCountdown event={ev} />
                  </div>

                  <div className="mt-4">
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="text-zinc-400 inline-flex items-center gap-1.5">
                        Live slots
                        {automationConfig.autoRegisterBotEnabled &&
                          ev.autoBookEnabled !== false &&
                          ev.status === 'open' &&
                          remaining > 0 && (
                            <span className="inline-flex items-center gap-1 rounded bg-emerald-500/15 border border-emerald-500/30 px-1.5 py-0.5 text-[10px] font-medium text-emerald-300">
                              <Bot className="w-3 h-3" /> Auto-Book ON
                            </span>
                          )}
                      </span>
                      <span className="font-mono text-white tabular-nums">{remaining} remaining</span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                      <div className="h-full bg-purple-500 transition-all" style={{ width: `${pct}%` }} />
                    </div>
                  </div>

                  {ev.winnersSummary && ev.resultsPublished && (
                    <div className="mt-4 rounded-lg border border-purple-500/25 bg-purple-500/10 p-3 text-xs text-purple-100">
                      <span className="font-semibold text-white">Published Winners: </span>
                      {ev.winnersSummary}
                    </div>
                  )}

                  {userReg && (
                    <div className="mt-4 rounded-lg border border-white/10 bg-[#09090d] p-3 text-xs text-zinc-300">
                      Registered as <span className="font-semibold text-white">{userReg.teamName}</span> · Code{' '}
                      <span className="font-mono text-purple-300">{userReg.registrationCode}</span> · Status{' '}
                      <span className="capitalize font-medium text-white">{userReg.status}</span>
                    </div>
                  )}

                  <div className="mt-5 flex flex-wrap items-center gap-3 pt-4 border-t border-white/10">
                    {(() => {
                      const canPriority = remaining === 0 && ev.status === 'open' && Boolean(profile?.isPremium) && !userReg;
                      return (
                        <button
                          type="button"
                          disabled={ev.status !== 'open' || (remaining === 0 && !canPriority) || Boolean(userReg)}
                          onClick={() => onRegisterEvent(ev)}
                          className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold text-white disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer ${
                            canPriority
                              ? 'bg-gradient-to-r from-amber-600 to-purple-600 hover:from-amber-500 hover:to-purple-500'
                              : 'bg-purple-600 hover:bg-purple-500'
                          }`}
                        >
                          {canPriority && <Crown className="w-3.5 h-3.5" />}
                          {userReg
                            ? 'Already Registered'
                            : ev.status !== 'open'
                              ? 'Closed'
                              : canPriority
                                ? 'Request Priority Slot (PRO)'
                                : remaining === 0
                                  ? 'Slots Full'
                                  : 'Register Squad'}
                        </button>
                      );
                    })()}
                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? null : ev.id)}
                      className="rounded-lg border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-medium text-zinc-200 hover:bg-white/10 transition-colors cursor-pointer"
                    >
                      {isExpanded ? 'Hide Details' : 'Rules & Schedule'}
                    </button>
                    {(isAdmin || userReg?.status === 'approved') && user && (
                      <button
                        type="button"
                        onClick={() => handleLoadLobby(ev.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-purple-500/35 bg-purple-500/10 px-3.5 py-2 text-xs font-medium text-purple-200 hover:bg-purple-500/20 transition-colors cursor-pointer"
                      >
                        <KeyRound className="w-3.5 h-3.5" />
                        Lobby Room
                      </button>
                    )}
                  </div>

                  {isExpanded && (
                    <div className="mt-4 space-y-3 border-t border-white/10 pt-4 text-xs text-zinc-300 leading-relaxed">
                      {ev.registrationDeadline && (
                        <div>
                          <span className="font-semibold text-white">Deadline: </span>
                          {ev.registrationDeadline}
                        </div>
                      )}
                      {ev.scheduleText && (
                        <div>
                          <span className="font-semibold text-white">Schedule: </span>
                          <span className="whitespace-pre-line">{ev.scheduleText}</span>
                        </div>
                      )}
                      {ev.rules && (
                        <div>
                          <span className="font-semibold text-white">Rules: </span>
                          <span className="whitespace-pre-line">{ev.rules}</span>
                        </div>
                      )}
                    </div>
                  )}

                  {lobby && (
                    <div className="mt-4 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-xs text-emerald-100 space-y-1">
                      <div className="font-semibold text-white flex items-center gap-1.5">
                        <Lock className="w-3.5 h-3.5 text-emerald-400" />
                        Custom Lobby Details
                      </div>
                      <div className="font-mono">
                        Room ID: <span className="text-white font-semibold">{lobby.roomId}</span>
                        {lobby.password ? (
                          <>
                            {' · '}Password: <span className="text-white font-semibold">{lobby.password}</span>
                          </>
                        ) : null}
                      </div>
                      {lobby.mapName && <div>Map: {lobby.mapName}</div>}
                      {lobby.notes && <div className="text-emerald-200/80">{lobby.notes}</div>}
                    </div>
                  )}

                  {lobbyError[ev.id] && (
                    <div className="mt-3 text-xs text-amber-300">{lobbyError[ev.id]}</div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
