import React, { useEffect, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  setDoc,
  where,
} from 'firebase/firestore';
import {
  ArrowLeft,
  BellRing,
  Calendar,
  Check,
  Clock,
  Copy,
  Globe,
  Image as ImageIcon,
  Layers,
  Mail,
  MessageSquare,
  Pin,
  PinOff,
  Send,
  Share2,
  Shield,
  Trash2,
  Trophy,
  Users,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { db } from '../lib/firebase';
import { DEFAULT_TOURNAMENT_STAGES } from '../lib/siteDefaults';
import { clampStr, formatDateTime, makeSafeId } from '../lib/validation';
import { EventCountdown } from './EventCountdown';
import { FounderBadge } from './FounderBadge';
import { ModeratorBadge } from './ModeratorBadge';
import { PremiumBadge } from './PremiumBadge';
import { PostEventToChatModal } from './PostEventToChatModal';
import { MatchResultModal } from './MatchResultModal';
import { maskPublicDisplayName } from '../lib/privacy';
import { getPublicShareUrl } from '../lib/validation';
import { QrShareCard } from './QrShareCard';
import type { EsportsEvent, EventComment } from '../types';

interface Props {
  eventId: string;
  onBack: () => void;
  onRegisterEvent: (ev: EsportsEvent) => void;
  onOpenPoster: (ev: EsportsEvent) => void;
  onGoToWorldChat?: () => void;
}

export function buildTournamentShareUrl(eventId: string): string {
  return getPublicShareUrl(`/tournament/${encodeURIComponent(eventId)}`);
}

export const TournamentDetailPage: React.FC<Props> = ({
  eventId,
  onBack,
  onRegisterEvent,
  onOpenPoster,
  onGoToWorldChat,
}) => {
  const { user, profile, isAdmin, isFounderAdmin, isAuthorizedModerator, getModEntryForUser, pinnedItems, openAuthModal } = useAuth();
  const [event, setEvent] = useState<EsportsEvent | null>(null);
  const [loading, setLoading] = useState(true);
  const [shareOpen, setShareOpen] = useState(false);
  const [postToChatOpen, setPostToChatOpen] = useState(false);
  const [resultModalOpen, setResultModalOpen] = useState(false);
  const [matchEndBusy, setMatchEndBusy] = useState(false);
  const [matchEndMsg, setMatchEndMsg] = useState('');
  const [copied, setCopied] = useState(false);
  const [shareMsg, setShareMsg] = useState('');

  // Comments / Recruitment state
  const [comments, setComments] = useState<EventComment[]>([]);
  const [commentText, setCommentText] = useState('');
  const [commentTag, setCommentTag] = useState<EventComment['tag']>('comment');
  const [commentBusy, setCommentBusy] = useState(false);
  const [commentErr, setCommentErr] = useState('');

  useEffect(() => {
    setLoading(true);
    const unsub = onSnapshot(
      doc(db, 'events', eventId),
      (snap) => {
        if (snap.exists()) {
          setEvent({ id: snap.id, ...(snap.data() as Omit<EsportsEvent, 'id'>) });
        } else {
          setEvent(null);
        }
        setLoading(false);
      },
      () => {
        setLoading(false);
      }
    );
    return unsub;
  }, [eventId]);

  useEffect(() => {
    const q = query(
      collection(db, 'eventComments'),
      where('eventId', '==', eventId),
      limit(80)
    );
    return onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<EventComment, 'id'>) }))
          .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
        setComments(list);
      },
      () => undefined
    );
  }, [eventId]);

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      openAuthModal();
      return;
    }
    if (!user.emailVerified) {
      setCommentErr('Please verify your email before posting a comment.');
      return;
    }
    if (profile?.isBanned) {
      setCommentErr('Your account is currently restricted from commenting.');
      return;
    }
    const clean = commentText.trim();
    if (!clean) return;
    setCommentBusy(true);
    setCommentErr('');
    const id = makeSafeId('ecm');
    const modEntry = getModEntryForUser(user.email, profile?.displayName);
    const role: EventComment['authorRole'] = isFounderAdmin
      ? 'founder'
      : isAdmin
        ? 'admin'
        : isAuthorizedModerator
          ? 'moderator'
          : 'user';

    try {
      await setDoc(doc(db, 'eventComments', id), {
        eventId,
        authorUid: user.uid,
        authorName: clampStr(maskPublicDisplayName(profile?.displayName || user.displayName, user.email, 'Player'), 80),
        authorPhoto: profile?.photoURL || user.photoURL || '',
        authorRole: role,
        isPremium: Boolean(profile?.isPremium),
        modSymbol: modEntry?.symbol || profile?.modSymbol || '',
        tag: (isAdmin || isAuthorizedModerator) && commentTag === 'staff' ? 'staff' : commentTag,
        text: clampStr(clean, 800),
        createdAt: new Date().toISOString(),
      });
      setCommentText('');
    } catch (error) {
      setCommentErr(error instanceof Error ? error.message : 'Could not post comment.');
    } finally {
      setCommentBusy(false);
    }
  };

  const handleDeleteComment = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'eventComments', id));
    } catch {
      setCommentErr('Could not delete comment.');
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-16 text-center text-zinc-400 text-sm">
        Loading event details...
      </div>
    );
  }

  if (!event) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-20 text-center space-y-4">
        <h2 className="text-2xl font-bold text-white">Event Not Found</h2>
        <p className="text-sm text-zinc-400">
          This tournament or scrim link may have been removed or changed.
        </p>
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 rounded-lg bg-purple-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-purple-500 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" /> Browse All Events
        </button>
      </div>
    );
  }

  const shareUrl = buildTournamentShareUrl(event.id);
  const shareText = `${event.title} (${event.game}) — Prize Pool: ${event.prizePool || 'TBD'} | Register on NAMO ORG: ${shareUrl}`;
  const availableSlots = Math.max(0, event.totalSlots - event.filledSlots);
  const stages = event.stages && event.stages.length > 0 ? event.stages : DEFAULT_TOURNAMENT_STAGES;
  const qConfig = event.qualifierConfig;

  const copyShareLink = async (label = 'Tournament link copied!') => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setShareMsg(label);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setShareMsg(`Copy this URL: ${shareUrl}`);
    }
  };

  const handleNativeShare = async () => {
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: event.title,
          text: shareText,
          url: shareUrl,
        });
        setShareMsg('Shared via device share sheet!');
        return;
      } catch {
        // User cancelled or unsupported
      }
    }
    setShareOpen((o) => !o);
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 space-y-6">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#100f17] px-3 py-2 text-xs text-zinc-300 hover:text-white cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Back to {event.eventType === 'scrim' ? 'Scrims' : 'Tournaments'}
        </button>
        <div className="flex flex-wrap gap-2">
          {isAdmin && (() => {
            const existingPin = pinnedItems.find((p) => p.targetId === event.id && p.active);
            const togglePin = async () => {
              if (existingPin) {
                await deleteDoc(doc(db, 'pinnedItems', existingPin.id));
              } else {
                const now = new Date().toISOString();
                await setDoc(doc(db, 'pinnedItems', `pin_${event.id}`), {
                  title: clampStr(event.title, 160),
                  subtitle: clampStr(`${event.game} · ${event.eventDate} · Prize: ${event.prizePool || 'TBD'}`, 280),
                  kind: event.eventType === 'scrim' ? 'scrim' : 'tournament',
                  targetId: event.id,
                  badgeLabel: event.eventType === 'scrim' ? 'SCRIM PIN' : 'FEATURED',
                  accentColor: event.eventType === 'scrim' ? 'amber' : 'sky',
                  order: 0,
                  active: true,
                  pinnedBy: user?.email || 'Admin',
                  createdAt: now,
                  updatedAt: now,
                });
              }
            };
            return (
              <button
                type="button"
                onClick={togglePin}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold cursor-pointer ${
                  existingPin
                    ? 'border-amber-400/50 bg-amber-500/20 text-amber-200 hover:bg-amber-500/30'
                    : 'border-white/15 bg-white/5 text-zinc-200 hover:border-amber-400/40 hover:text-amber-200'
                }`}
              >
                {existingPin ? <PinOff className="w-3.5 h-3.5" /> : <Pin className="w-3.5 h-3.5" />}
                {existingPin ? 'Unpin Top' : 'Pin to Top'}
              </button>
            );
          })()}
          <button
            type="button"
            onClick={() => setResultModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/50 bg-amber-500/20 px-3 py-2 text-xs font-bold text-amber-200 hover:bg-amber-500/30 cursor-pointer"
          >
            <Trophy className="w-3.5 h-3.5" /> Submit Point Table SS
          </button>
          {(isAdmin || isAuthorizedModerator) && (
            <button
              type="button"
              disabled={matchEndBusy}
              onClick={async () => {
                setMatchEndBusy(true);
                setMatchEndMsg('');
                try {
                  const now = new Date().toISOString();
                  const nid = makeSafeId('matchend');
                  await setDoc(doc(db, 'notifications', nid), {
                    title: clampStr(`Match Ended: ${event.title}`, 120),
                    message: clampStr(
                      `Your match "${event.title}" has ended! Please upload your final Point Table screenshot inside the Score Box (Floating Mini Bar or Event Page) with your full Team Name, all members' Names, UIDs & @tags.`,
                      580
                    ),
                    category: 'results',
                    targetAudience: 'all',
                    targetRoute: 'communityHub',
                    targetEventId: event.id,
                    createdBy: clampStr(user?.email || 'NAMO Staff', 120),
                    createdAt: now,
                  });
                  setMatchEndMsg('Bell notification sent to all players requesting Point Table SS + Team UIDs & @tags!');
                } catch {
                  setMatchEndMsg('Could not send alert — ensure your staff account has notification permission.');
                } finally {
                  setMatchEndBusy(false);
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/50 bg-emerald-500/20 px-3 py-2 text-xs font-bold text-emerald-200 hover:bg-emerald-500/30 disabled:opacity-60 cursor-pointer"
            >
              <BellRing className="w-3.5 h-3.5" />
              {matchEndBusy ? 'Sending...' : 'Match Ended: Alert Squads'}
            </button>
          )}
          <button
            type="button"
            onClick={() => setPostToChatOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-sky-400/40 bg-sky-500/15 px-3 py-2 text-xs font-semibold text-sky-100 hover:bg-sky-500/25 cursor-pointer"
          >
            <Globe className="w-3.5 h-3.5" /> Post to World Chat
          </button>
          <button
            type="button"
            onClick={() => onOpenPoster(event)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs font-medium text-amber-200 hover:bg-amber-500/20 cursor-pointer"
          >
            <ImageIcon className="w-3.5 h-3.5" /> Edit Poster (IMG)
          </button>
          <button
            type="button"
            onClick={() => setShareOpen((o) => !o)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-purple-500/40 bg-purple-500/15 px-3.5 py-2 text-xs font-semibold text-purple-100 hover:bg-purple-500/25 cursor-pointer"
          >
            <Share2 className="w-3.5 h-3.5" /> SHARE TOURNAMENT
          </button>
        </div>
      </div>

      {matchEndMsg && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-400/40 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-100">
          <span>{matchEndMsg}</span>
          <a
            href={`mailto:?subject=${encodeURIComponent(`NAMO ORG — Upload Point Table Screenshot: ${event.title}`)}&body=${encodeURIComponent(
              `Hi Squad,\n\nYour match "${event.title}" has ended!\nPlease open NAMO ORG and submit your final Point Table screenshot inside the Score SS Box with:\n- Full Team Name\n- All Squad Members' Names\n- In-Game UIDs & @tags\n\nDirect Link: ${shareUrl}\n\n— NAMO ORG Staff`
            )}`}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 font-extrabold text-slate-950 hover:bg-emerald-400"
          >
            <Mail className="w-3.5 h-3.5" /> Send Email Reminder
          </a>
        </div>
      )}

      {/* Share Panel */}
      {shareOpen && (
        <div className="rounded-xl border border-purple-500/30 bg-[#130f22] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-sm font-bold text-white">Share Public Tournament Link</div>
              <div className="text-xs text-zinc-400">
                Anyone opening this direct link lands right on this event with live slots & registration.
              </div>
            </div>
            <button
              type="button"
              onClick={handleNativeShare}
              className="inline-flex items-center gap-1.5 rounded-lg bg-purple-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-purple-500 cursor-pointer"
            >
              <Share2 className="w-3.5 h-3.5" /> Android / Device Share
            </button>
          </div>
          <div className="flex flex-wrap gap-2 items-center">
            <input
              readOnly
              value={shareUrl}
              className="flex-1 min-w-[220px] rounded-lg border border-white/15 bg-[#09090d] px-3 py-2 text-xs font-mono text-purple-200"
            />
            <button
              type="button"
              onClick={() => copyShareLink('Link copied to clipboard!')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/10 px-3 py-2 text-xs font-medium text-white hover:bg-white/20 cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copied' : 'Copy Link'}
            </button>
          </div>
          <div className="max-w-xs pt-1">
            <QrShareCard
              compact
              kind={event.eventType === 'scrim' ? 'scrim' : 'tournament'}
              title={event.title}
              subtitle={`${event.game} · ${event.eventDate}${event.prizePool ? ` · Prize: ${event.prizePool}` : ''}`}
              path={`/tournament/${encodeURIComponent(event.id)}`}
              uniqueKey={event.id}
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <a
              href={`https://wa.me/?text=${encodeURIComponent(shareText)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600/20 border border-emerald-500/40 px-3 py-1.5 text-xs font-medium text-emerald-200 hover:bg-emerald-600/30"
            >
              <Send className="w-3 h-3" /> WhatsApp
            </a>
            <a
              href={`https://t.me/share/url?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent(event.title)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600/20 border border-sky-500/40 px-3 py-1.5 text-xs font-medium text-sky-200 hover:bg-sky-600/30"
            >
              <Send className="w-3 h-3" /> Telegram
            </a>
            <button
              type="button"
              onClick={() => copyShareLink('Link copied! Paste it into your Instagram Story, Bio, or DM.')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-pink-600/20 border border-pink-500/40 px-3 py-1.5 text-xs font-medium text-pink-200 hover:bg-pink-600/30 cursor-pointer"
            >
              <Copy className="w-3 h-3" /> Instagram (Copy Link)
            </button>
          </div>
          {shareMsg && <div className="text-xs text-purple-200">{shareMsg}</div>}
        </div>
      )}

      {/* Hero Banner */}
      <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#100f17]">
        <div className="relative h-64 md:h-80 bg-[#09090d]">
          {event.bannerUrl ? (
            <img src={event.bannerUrl} alt={event.title} className="h-full w-full object-cover" />
          ) : (
            <div className="h-full w-full bg-gradient-to-br from-purple-900/50 via-[#100f17] to-[#09090d]" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[#100f17] via-[#100f17]/40 to-transparent" />
          <div className="absolute bottom-5 left-5 right-5 flex flex-wrap items-end justify-between gap-4">
            <div className="flex items-center gap-4">
              {event.gameLogoUrl && (
                <img
                  src={event.gameLogoUrl}
                  alt={event.game}
                  className="h-14 w-14 rounded-xl border border-white/20 object-cover bg-black/50"
                />
              )}
              <div>
                <div className="flex flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-wider text-purple-300 mb-1">
                  <span>{event.game}</span>
                  <span>·</span>
                  <span>{event.eventType === 'scrim' ? `${event.scrimType || 'daily'} scrim` : event.formatType || event.format}</span>
                  {event.roundLabel && (
                    <>
                      <span>·</span>
                      <span>{event.roundLabel}</span>
                    </>
                  )}
                </div>
                <h1 className="text-2xl md:text-4xl font-extrabold text-white">{event.title}</h1>
              </div>
            </div>
            <div className="flex flex-col items-end gap-2">
              <span
                className={`px-3 py-1 rounded text-xs font-bold uppercase tracking-wider ${
                  event.status === 'open'
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                    : event.status === 'live'
                      ? 'bg-red-500/20 text-red-300 border border-red-500/40'
                      : 'bg-white/10 text-zinc-300 border border-white/15'
                }`}
              >
                {event.status === 'open' ? 'Registration Open' : event.status}
              </span>
              <button
                type="button"
                disabled={event.status !== 'open' && event.status !== 'live'}
                onClick={() => onRegisterEvent(event)}
                className="rounded-lg bg-purple-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-purple-500 disabled:opacity-50 cursor-pointer"
              >
                {availableSlots > 0 ? 'Register Your Team' : 'Join Premium / Waitlist'}
              </button>
            </div>
          </div>
        </div>

        {/* Key Stats Bar */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-px bg-white/10 border-t border-white/10">
          <div className="bg-[#100f17] p-4">
            <div className="flex items-center gap-1 text-[11px] text-zinc-400">
              <Trophy className="w-3.5 h-3.5 text-amber-400" /> Prize Pool
            </div>
            <div className="mt-1 text-base font-bold text-amber-300">{event.prizePool || 'TBD'}</div>
          </div>
          <div className="bg-[#100f17] p-4">
            <div className="flex items-center gap-1 text-[11px] text-zinc-400">
              <Users className="w-3.5 h-3.5 text-purple-400" /> Available Slots
            </div>
            <div className="mt-1 text-base font-bold text-white tabular-nums">
              {availableSlots} / {event.totalSlots}
            </div>
          </div>
          <div className="bg-[#100f17] p-4">
            <div className="flex items-center gap-1 text-[11px] text-zinc-400">
              <Calendar className="w-3.5 h-3.5 text-purple-400" /> Event Dates
            </div>
            <div className="mt-1 text-sm font-semibold text-white">
              {event.eventDate}
              {event.endDate ? ` – ${event.endDate}` : ''}
            </div>
          </div>
          <div className="bg-[#100f17] p-4">
            <div className="flex items-center gap-1 text-[11px] text-zinc-400">
              <Clock className="w-3.5 h-3.5 text-purple-400" /> Match Time
            </div>
            <div className="mt-1 text-sm font-semibold text-white">{event.eventTime || 'TBD'}</div>
          </div>
          <div className="bg-[#100f17] p-4">
            <div className="text-[11px] text-zinc-400">Entry Fee</div>
            <div className="mt-1 text-sm font-bold text-emerald-300">{event.registrationFee || 'Free'}</div>
          </div>
          <div className="bg-[#100f17] p-4">
            <div className="text-[11px] text-zinc-400">Reg. Deadline</div>
            <div className="mt-1 text-sm font-semibold text-white">
              {event.registrationDeadline || 'Before Start'}
            </div>
          </div>
        </div>
      </div>

      {/* Live Countdown */}
      <EventCountdown event={event} />

      {/* Description & Tournament Journey */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          {event.description && (
            <div className="rounded-xl border border-white/10 bg-[#100f17] p-5 space-y-2">
              <h2 className="text-base font-bold text-white">About This Event</h2>
              <p className="text-sm text-zinc-300 whitespace-pre-line">{event.description}</p>
            </div>
          )}

          {/* Visual Tournament Journey */}
          <div className="rounded-xl border border-white/10 bg-[#100f17] p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-purple-400" />
              <h2 className="text-base font-bold text-white">Tournament Journey</h2>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {stages.map((st, idx) => (
                <React.Fragment key={st.id || idx}>
                  <div className="rounded-lg border border-purple-500/30 bg-[#09090d] px-3.5 py-2.5 min-w-[130px]">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-purple-400">
                      Stage {idx + 1}
                    </div>
                    <div className="text-sm font-bold text-white">{st.name}</div>
                    {st.description && <div className="text-[11px] text-zinc-400 mt-0.5">{st.description}</div>}
                    {(st.rounds || st.advancingCount) ? (
                      <div className="text-[10px] text-amber-300 mt-1">
                        {st.rounds ? `${st.rounds} rounds` : ''}
                        {st.rounds && st.advancingCount ? ' · ' : ''}
                        {st.advancingCount ? `${st.advancingCount} advance` : ''}
                      </div>
                    ) : null}
                  </div>
                  {idx < stages.length - 1 && (
                    <span className="text-purple-400 font-bold text-lg">→</span>
                  )}
                </React.Fragment>
              ))}
            </div>
          </div>

          {/* Rules & Point System */}
          <div className="rounded-xl border border-white/10 bg-[#100f17] p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Shield className="w-4 h-4 text-purple-400" />
              <h2 className="text-base font-bold text-white">Rules & Point System</h2>
            </div>
            <div className="text-xs text-purple-300 font-medium">
              Scoring: {event.scoringSystem || 'Official game scoring system'}
            </div>
            {event.pointSystemSummary && (
              <p className="text-xs text-zinc-300 whitespace-pre-line">{event.pointSystemSummary}</p>
            )}
            <p className="text-sm text-zinc-300 whitespace-pre-line">
              {event.rules || 'Follow fair play guidelines. Emulator/hacks strictly prohibited. Squad captains must join the room 10 minutes before match time.'}
            </p>
          </div>
        </div>

        {/* Side Column: Format & Qualifier Info */}
        <div className="space-y-6">
          <div className="rounded-xl border border-white/10 bg-[#100f17] p-5 space-y-3">
            <h2 className="text-base font-bold text-white">Format & Qualifier Info</h2>
            <div className="space-y-2 text-xs">
              <div className="flex justify-between border-b border-white/5 pb-1.5">
                <span className="text-zinc-400">Format</span>
                <span className="text-white font-medium">{event.formatType || event.format}</span>
              </div>
              {qConfig?.durationDays && (
                <div className="flex justify-between border-b border-white/5 pb-1.5">
                  <span className="text-zinc-400">Duration</span>
                  <span className="text-white">{qConfig.durationDays} days</span>
                </div>
              )}
              {qConfig?.matchDays && (
                <div className="flex justify-between border-b border-white/5 pb-1.5">
                  <span className="text-zinc-400">Match Days</span>
                  <span className="text-white">{qConfig.matchDays}</span>
                </div>
              )}
              {qConfig?.groups && (
                <div className="flex justify-between border-b border-white/5 pb-1.5">
                  <span className="text-zinc-400">Groups</span>
                  <span className="text-white">{qConfig.groups} ({qConfig.teamsPerGroup || 12} teams/group)</span>
                </div>
              )}
              {qConfig?.matchesPerRound && (
                <div className="flex justify-between border-b border-white/5 pb-1.5">
                  <span className="text-zinc-400">Matches / Round</span>
                  <span className="text-white">{qConfig.matchesPerRound}</span>
                </div>
              )}
              {qConfig?.teamsQualifyingPerGroup && (
                <div className="flex justify-between border-b border-white/5 pb-1.5">
                  <span className="text-zinc-400">Qualifying / Group</span>
                  <span className="text-emerald-300 font-semibold">Top {qConfig.teamsQualifyingPerGroup}</span>
                </div>
              )}
            </div>
            {qConfig?.criteria && (
              <div className="pt-2">
                <div className="text-[11px] font-semibold text-purple-300 mb-1">Qualification Criteria</div>
                <p className="text-xs text-zinc-300">{qConfig.criteria}</p>
              </div>
            )}
            {qConfig?.tieBreakerRules && (
              <div className="pt-2">
                <div className="text-[11px] font-semibold text-purple-300 mb-1">Tie-Breaker Rules</div>
                <p className="text-xs text-zinc-300">{qConfig.tieBreakerRules}</p>
              </div>
            )}
          </div>

          {event.scheduleText && (
            <div className="rounded-xl border border-white/10 bg-[#100f17] p-5 space-y-2">
              <h2 className="text-base font-bold text-white">Match Schedule</h2>
              <p className="text-xs text-zinc-300 whitespace-pre-line">{event.scheduleText}</p>
            </div>
          )}

          {event.winnersSummary && event.resultsPublished && (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-5 space-y-2">
              <h2 className="text-base font-bold text-amber-200">Published Results</h2>
              <p className="text-xs text-amber-100 whitespace-pre-line">{event.winnersSummary}</p>
            </div>
          )}
        </div>
      </div>

      {/* Comments & Squad Recruitment Thread */}
      <section className="rounded-2xl border border-sky-400/25 bg-[#0e1b30]/80 p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <MessageSquare className="w-5 h-5 text-sky-300" />
              Comments &amp; Squad Recruitment ({comments.length})
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              Ask questions, share updates, find teammates (LFG), or recruit players for this {event.eventType}.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setPostToChatOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-sky-500 via-purple-500 to-rose-500 px-3.5 py-2 text-xs font-semibold text-white hover:opacity-95 cursor-pointer"
          >
            <Globe className="w-3.5 h-3.5" /> Share / Recruit in World Chat
          </button>
        </div>

        <form onSubmit={handleAddComment} className="space-y-3 rounded-xl border border-white/10 bg-[#07111f] p-4">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'comment', label: '💬 Comment' },
                { id: 'lfg', label: '👀 Looking for Team' },
                { id: 'recruit', label: '🛡️ Recruiting Squad' },
                ...(isAdmin || isAuthorizedModerator ? [{ id: 'staff', label: '📢 Staff Update' }] : []),
              ] as { id: EventComment['tag']; label: string }[]
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setCommentTag(opt.id)}
                className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                  commentTag === opt.id
                    ? 'border-sky-400 bg-sky-500/25 text-white'
                    : 'border-white/10 bg-white/5 text-zinc-300 hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <input
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              maxLength={800}
              placeholder={
                user
                  ? commentTag === 'lfg'
                    ? 'Share your IGN, role & availability to join a squad...'
                    : commentTag === 'recruit'
                      ? 'Tell players what role your squad needs...'
                      : `Post a comment on ${event.title}...`
                  : 'Sign in to comment or recruit teammates...'
              }
              className="flex-1 rounded-lg border border-white/15 bg-[#0e1b30] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-sky-400 focus:outline-none"
            />
            <button
              type="submit"
              disabled={commentBusy}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-sky-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-sky-500 disabled:opacity-50 cursor-pointer shrink-0"
            >
              <Send className="w-3.5 h-3.5" />
              {user ? (commentBusy ? 'Posting...' : 'Post') : 'Sign In to Post'}
            </button>
          </div>
          {commentErr && <div className="text-xs text-rose-300">{commentErr}</div>}
        </form>

        <div className="space-y-2.5 max-h-96 overflow-y-auto pr-1">
          {comments.length === 0 ? (
            <p className="text-center text-xs text-zinc-400 py-8">
              No comments yet. Be the first to ask a question or recruit a squad for this event!
            </p>
          ) : (
            comments.map((cm) => {
              const canDel = Boolean(user && (cm.authorUid === user.uid || isAdmin || isAuthorizedModerator));
              const tagBadge =
                cm.tag === 'lfg'
                  ? 'border-amber-400/40 bg-amber-500/15 text-amber-200'
                  : cm.tag === 'recruit'
                    ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
                    : cm.tag === 'staff'
                      ? 'border-rose-400/40 bg-rose-500/15 text-rose-200'
                      : 'border-white/15 bg-white/5 text-zinc-300';
              const tagLabel =
                cm.tag === 'lfg'
                  ? 'LFG'
                  : cm.tag === 'recruit'
                    ? 'Recruiting'
                    : cm.tag === 'staff'
                      ? 'Staff Note'
                      : 'Comment';
              return (
                <div key={cm.id} className="rounded-xl border border-white/10 bg-[#07111f] p-3.5 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      <span className="font-bold text-white">{maskPublicDisplayName(cm.authorName)}</span>
                      {cm.authorRole === 'founder' && <FounderBadge compact />}
                      {cm.authorRole === 'moderator' && <ModeratorBadge compact symbol={cm.modSymbol || '🛡️'} label="MOD" />}
                      {cm.isPremium && <PremiumBadge compact />}
                      <span className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold uppercase ${tagBadge}`}>
                        {tagLabel}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-[10px] text-zinc-500">
                      <span>{formatDateTime(cm.createdAt)}</span>
                      {canDel && (
                        <button
                          type="button"
                          onClick={() => handleDeleteComment(cm.id)}
                          className="text-rose-400 hover:text-rose-300 cursor-pointer"
                          title="Delete comment"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                  <p className="text-sm text-zinc-200 whitespace-pre-wrap break-words">{cm.text}</p>
                </div>
              );
            })
          )}
        </div>
      </section>

      <PostEventToChatModal
        event={postToChatOpen ? event : null}
        onClose={() => setPostToChatOpen(false)}
        onGoToWorldChat={onGoToWorldChat}
      />
      <MatchResultModal
        open={resultModalOpen}
        onClose={() => setResultModalOpen(false)}
        events={[event]}
        defaultEventTitle={event.title}
      />
    </div>
  );
};
