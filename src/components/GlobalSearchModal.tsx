import React, { useEffect, useMemo, useState } from 'react';
import { collection, getDocs, limit, orderBy, query } from 'firebase/firestore';
import {
  Bell,
  Hash,
  MessageSquare,
  Search,
  Ticket,
  Trophy,
  User,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { db } from '../lib/firebase';
import { maskPublicDisplayName } from '../lib/privacy';
import type {
  AppRoute,
  EsportsEvent,
  SlotBookingRecord,
  Team,
  UpdateAnnouncement,
  UserProfile,
  WorldChatMessage,
} from '../types';

interface GlobalSearchModalProps {
  open: boolean;
  onClose: () => void;
  events: EsportsEvent[];
  teams: Team[];
  onNavigate: (route: AppRoute) => void;
  onOpenEvent: (ev: EsportsEvent) => void;
  onOpenProfile: (uid: string) => void;
}

export const GlobalSearchModal: React.FC<GlobalSearchModalProps> = ({
  open,
  onClose,
  events,
  teams,
  onNavigate,
  onOpenEvent,
  onOpenProfile,
}) => {
  const { user, t } = useAuth();
  const [term, setTerm] = useState('');
  const [loading, setLoading] = useState(false);
  const [players, setPlayers] = useState<UserProfile[]>([]);
  const [messages, setMessages] = useState<WorldChatMessage[]>([]);
  const [updates, setUpdates] = useState<UpdateAnnouncement[]>([]);
  const [bookings, setBookings] = useState<SlotBookingRecord[]>([]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const tasks: Promise<unknown>[] = [
          getDocs(query(collection(db, 'updateCenter'), orderBy('createdAt', 'desc'), limit(25)))
            .then((s) => active && setUpdates(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<UpdateAnnouncement, 'id'>) }))))
            .catch(() => undefined),
        ];
        if (user) {
          tasks.push(
            getDocs(query(collection(db, 'users'), limit(100)))
              .then((s) => active && setPlayers(s.docs.map((d) => d.data() as UserProfile)))
              .catch(() => undefined),
            getDocs(query(collection(db, 'worldChat'), orderBy('createdAt', 'desc'), limit(40)))
              .then((s) => active && setMessages(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<WorldChatMessage, 'id'>) }))))
              .catch(() => undefined),
            getDocs(query(collection(db, 'bookings'), limit(40)))
              .then((s) => active && setBookings(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SlotBookingRecord, 'id'>) }))))
              .catch(() => undefined)
          );
        }
        await Promise.all(tasks);
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [open, user]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const q = term.trim().toLowerCase();

  const results = useMemo(() => {
    const matchPlayers = players
      .filter(
        (p) =>
          !q ||
          p.displayName.toLowerCase().includes(q) ||
          p.username.toLowerCase().includes(q) ||
          (p.playerCode || '').toLowerCase().includes(q) ||
          (p.inGameId || '').toLowerCase().includes(q)
      )
      .slice(0, 6);

    const matchEvents = events
      .filter(
        (ev) =>
          !ev.isDraft &&
          (!q ||
            ev.title.toLowerCase().includes(q) ||
            ev.game.toLowerCase().includes(q) ||
            (ev.city || '').toLowerCase().includes(q) ||
            ev.id.toLowerCase().includes(q))
      )
      .slice(0, 6);

    const matchTeams = teams
      .filter(
        (tm) =>
          !q ||
          tm.teamName.toLowerCase().includes(q) ||
          (tm.tag || '').toLowerCase().includes(q) ||
          tm.captainName.toLowerCase().includes(q)
      )
      .slice(0, 5);

    const matchUpdates = updates
      .filter((u) => !q || u.title.toLowerCase().includes(q) || u.description.toLowerCase().includes(q))
      .slice(0, 4);

    const matchMessages = messages
      .filter((m) => q && (m.text.toLowerCase().includes(q) || m.senderName.toLowerCase().includes(q)))
      .slice(0, 5);

    const matchBookings = bookings
      .filter(
        (b) =>
          q &&
          (b.bookingCode.toLowerCase().includes(q) ||
            b.eventTitle.toLowerCase().includes(q) ||
            b.userName.toLowerCase().includes(q))
      )
      .slice(0, 5);

    return { matchPlayers, matchEvents, matchTeams, matchUpdates, matchMessages, matchBookings };
  }, [q, players, events, teams, updates, messages, bookings]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/75 p-4 pt-16 backdrop-blur-sm">
      <div className="w-full max-w-2xl rounded-2xl border border-purple-500/35 bg-[#111019] shadow-2xl overflow-hidden">
        <div className="flex items-center gap-3 border-b border-white/10 px-4 py-3.5">
          <Search className="w-4 h-4 text-purple-300 shrink-0" />
          <input
            autoFocus
            type="text"
            value={term}
            onChange={(e) => setTerm(e.target.value)}
            placeholder={t('action.searchPlaceholder')}
            className="w-full bg-transparent text-sm text-white placeholder-zinc-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-white/10 p-1.5 text-zinc-400 hover:text-white cursor-pointer"
            aria-label="Close search"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[68vh] overflow-y-auto p-4 space-y-4 text-xs">
          {loading && <p className="text-zinc-400">Indexing live NAMO ORG records...</p>}

          {!user && (
            <div className="rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-zinc-300">
              Sign in to search player profiles, chat messages, and booking IDs. Public events and announcements are searchable now.
            </div>
          )}

          {results.matchPlayers.length > 0 && (
            <div>
              <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-purple-300">
                <User className="w-3.5 h-3.5" /> Players
              </div>
              <div className="space-y-1">
                {results.matchPlayers.map((p) => (
                  <button
                    key={p.uid}
                    type="button"
                    onClick={() => {
                      onOpenProfile(p.uid);
                      onClose();
                    }}
                    className="flex w-full items-center justify-between rounded-lg border border-white/5 bg-white/[0.03] px-3 py-2 text-left hover:border-purple-500/40 hover:bg-purple-500/10 cursor-pointer"
                  >
                    <div>
                      <div className="font-semibold text-white">{maskPublicDisplayName(p.displayName)}</div>
                      <div className="text-[11px] text-zinc-400">@{p.username} · {p.gameName || 'Player'}</div>
                    </div>
                    <span className="font-mono text-[10px] text-purple-300">{p.playerCode || p.uid.slice(0, 8)}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {results.matchEvents.length > 0 && (
            <div>
              <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-amber-300">
                <Trophy className="w-3.5 h-3.5" /> Tournaments & Scrims
              </div>
              <div className="space-y-1">
                {results.matchEvents.map((ev) => (
                  <button
                    key={ev.id}
                    type="button"
                    onClick={() => {
                      onOpenEvent(ev);
                      onClose();
                    }}
                    className="flex w-full items-center justify-between rounded-lg border border-white/5 bg-white/[0.03] px-3 py-2 text-left hover:border-amber-500/40 hover:bg-amber-500/10 cursor-pointer"
                  >
                    <div>
                      <div className="font-semibold text-white">{ev.title}</div>
                      <div className="text-[11px] text-zinc-400">
                        {ev.game} · {ev.eventType} {ev.city ? `· ${ev.city}` : ''}
                      </div>
                    </div>
                    <span className="uppercase text-[10px] text-emerald-300">{ev.status}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {results.matchTeams.length > 0 && (
            <div>
              <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-cyan-300">
                <Users className="w-3.5 h-3.5" /> Teams
              </div>
              <div className="space-y-1">
                {results.matchTeams.map((tm) => (
                  <button
                    key={tm.id}
                    type="button"
                    onClick={() => {
                      onNavigate('teams');
                      onClose();
                    }}
                    className="flex w-full items-center justify-between rounded-lg border border-white/5 bg-white/[0.03] px-3 py-2 text-left hover:border-cyan-500/40 cursor-pointer"
                  >
                    <span className="font-semibold text-white">{tm.teamName} {tm.tag ? `[${tm.tag}]` : ''}</span>
                    <span className="text-[11px] text-zinc-400">Captain: {tm.captainName}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {results.matchBookings.length > 0 && (
            <div>
              <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-emerald-300">
                <Ticket className="w-3.5 h-3.5" /> Bookings
              </div>
              <div className="space-y-1">
                {results.matchBookings.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => {
                      onOpenProfile(b.userId);
                      onClose();
                    }}
                    className="flex w-full items-center justify-between rounded-lg border border-white/5 bg-white/[0.03] px-3 py-2 text-left hover:border-emerald-500/40 cursor-pointer"
                  >
                    <div>
                      <span className="font-mono text-emerald-300">{b.bookingCode}</span>
                      <span className="ml-2 text-white">{b.eventTitle}</span>
                    </div>
                    <span className="text-[11px] text-zinc-400">{b.status}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {results.matchUpdates.length > 0 && (
            <div>
              <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-pink-300">
                <Bell className="w-3.5 h-3.5" /> Announcements
              </div>
              <div className="space-y-1">
                {results.matchUpdates.map((u) => (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => {
                      onNavigate('updates');
                      onClose();
                    }}
                    className="flex w-full items-center justify-between rounded-lg border border-white/5 bg-white/[0.03] px-3 py-2 text-left hover:border-pink-500/40 cursor-pointer"
                  >
                    <span className="font-semibold text-white">{u.title}</span>
                    <span className="text-[10px] uppercase text-zinc-400">{u.category}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {results.matchMessages.length > 0 && (
            <div>
              <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-indigo-300">
                <MessageSquare className="w-3.5 h-3.5" /> World Chat Messages
              </div>
              <div className="space-y-1">
                {results.matchMessages.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      onNavigate('worldChat');
                      onClose();
                    }}
                    className="block w-full rounded-lg border border-white/5 bg-white/[0.03] px-3 py-2 text-left hover:border-indigo-500/40 cursor-pointer"
                  >
                    <div className="flex items-center gap-1.5 text-[11px] text-indigo-300">
                      <Hash className="w-3 h-3" /> {m.channelId} · {m.senderName}
                    </div>
                    <div className="mt-0.5 truncate text-zinc-200">{m.text}</div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {q &&
            results.matchPlayers.length === 0 &&
            results.matchEvents.length === 0 &&
            results.matchTeams.length === 0 &&
            results.matchBookings.length === 0 &&
            results.matchUpdates.length === 0 &&
            results.matchMessages.length === 0 && (
              <p className="py-6 text-center text-zinc-400">No matches found for &ldquo;{term}&rdquo;.</p>
            )}
        </div>
      </div>
    </div>
  );
};
