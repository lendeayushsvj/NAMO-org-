import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  where,
} from 'firebase/firestore';
import {
  Ban,
  Check,
  Copy,
  ExternalLink,
  Flag,
  Gamepad2,
  Globe,
  Image as ImageIcon,
  Link2,
  MessageSquare,
  Reply,
  Send,
  Share2,
  Trash2,
  Trophy,
  User as UserIcon,
  Users,
  Video,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { clampStr, compressImageToDataUrl, makeSafeId, sanitizeUrl } from '../lib/validation';
import { FounderBadge } from './FounderBadge';
import { ModeratorBadge } from './ModeratorBadge';
import { maskPublicDisplayName } from '../lib/privacy';
import { PremiumBadge } from './PremiumBadge';
import { DirectMessagesPanel } from './DirectMessagesPanel';
import { QuickMessagePlayerModal, type QuickDmTarget } from './QuickMessagePlayerModal';
import { scanMessageForModeration } from '../lib/seasonUtils';
import type { AppRoute, ChatChannelType, EsportsEvent, Team, WorldChatMessage } from '../types';

const BLOCKED_KEY = 'namo_world_chat_blocked_uids';
const READ_KEY = 'namo_world_chat_last_read';
const RATE_LIMIT_MS = 2500;

const GAME_ROOMS = [
  { id: 'game_ffmax', label: 'Free Fire MAX' },
  { id: 'game_bgmi', label: 'BGMI' },
  { id: 'game_codm', label: 'COD Mobile' },
  { id: 'game_valorant', label: 'Valorant' },
];

interface WorldChatPageProps {
  onOpenEventId?: (eventId: string) => void;
  onNavigate?: (route: AppRoute) => void;
}

function extractTournamentIdFromUrl(url?: string): string {
  if (!url) return '';
  const m = url.match(/\/tournament\/([^/?#]+)/);
  return m ? decodeURIComponent(m[1]) : '';
}

export const WorldChatPage: React.FC<WorldChatPageProps> = ({ onOpenEventId, onNavigate }) => {
  const {
    user,
    profile,
    isAdmin,
    isFounderAdmin,
    isAuthorizedModerator,
    getModEntryForUser,
    aiMiniModConfig,
    openAuthModal,
  } = useAuth();
  const [dmTarget, setDmTarget] = useState<QuickDmTarget | null>(null);

  const [tab, setTab] = useState<ChatChannelType>('global');
  const [selectedGameId, setSelectedGameId] = useState(GAME_ROOMS[0].id);
  const [myTeams, setMyTeams] = useState<Team[]>([]);
  const [selectedTeamId, setSelectedTeamId] = useState('');
  const [myEvents, setMyEvents] = useState<EsportsEvent[]>([]);
  const [selectedEventId, setSelectedEventId] = useState('');
  const [messages, setMessages] = useState<WorldChatMessage[]>([]);
  const [loading, setLoading] = useState(false);

  const [text, setText] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [videoUrl, setVideoUrl] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [showAttach, setShowAttach] = useState(false);
  const [replyTo, setReplyTo] = useState<WorldChatMessage | null>(null);
  const [sending, setSending] = useState(false);
  const [lastSentAt, setLastSentAt] = useState(0);
  const [notice, setNotice] = useState('');
  const [reportingMsg, setReportingMsg] = useState<WorldChatMessage | null>(null);
  const [reportReason, setReportReason] = useState('');
  const [confirmClear, setConfirmClear] = useState<'none' | 'all' | 'mine'>('none');
  const [clearing, setClearing] = useState(false);
  const [profileCardUser, setProfileCardUser] = useState<WorldChatMessage | null>(null);
  const [copiedProfileLink, setCopiedProfileLink] = useState(false);
  const [showDms, setShowDms] = useState(false);

  const [blockedUids, setBlockedUids] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(BLOCKED_KEY) || '[]');
    } catch {
      return [];
    }
  });
  const [lastReadMap, setLastReadMap] = useState<Record<string, string>>(() => {
    try {
      return JSON.parse(localStorage.getItem(READ_KEY) || '{}');
    } catch {
      return {};
    }
  });
  const bottomRef = useRef<HTMLDivElement>(null);

  // Load user's teams & registered tournaments for Team/Tournament private channels
  useEffect(() => {
    if (!user) {
      setMyTeams([]);
      setMyEvents([]);
      return;
    }
    const load = async () => {
      try {
        const teamSnap = await getDocs(
          query(collection(db, 'teams'), where('captainUid', '==', user.uid), limit(15))
        );
        const teams = teamSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Team, 'id'>) }));
        setMyTeams(teams);
        if (teams.length > 0 && !selectedTeamId) setSelectedTeamId(teams[0].id);

        const regSnap = await getDocs(
          query(collection(db, 'registrations'), where('captainUid', '==', user.uid), limit(30))
        );
        const eventIds = Array.from(new Set(regSnap.docs.map((d) => String(d.data().eventId))));
        if (eventIds.length > 0) {
          const evSnap = await getDocs(query(collection(db, 'events'), limit(60)));
          const allEvents = evSnap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<EsportsEvent, 'id'>),
          }));
          const joined = isAdmin
            ? allEvents
            : allEvents.filter((ev) => eventIds.includes(ev.id));
          setMyEvents(joined);
          if (joined.length > 0 && !selectedEventId) setSelectedEventId(joined[0].id);
        } else if (isAdmin) {
          const evSnap = await getDocs(query(collection(db, 'events'), limit(30)));
          const allEvents = evSnap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<EsportsEvent, 'id'>),
          }));
          setMyEvents(allEvents);
          if (allEvents.length > 0 && !selectedEventId) setSelectedEventId(allEvents[0].id);
        }
      } catch (err) {
        console.warn('Could not load chat channels:', err);
      }
    };
    void load();
  }, [user, isAdmin]);

  const activeChannelId = useMemo(() => {
    if (tab === 'global') return 'global_world';
    if (tab === 'game') return selectedGameId;
    if (tab === 'team') return selectedTeamId ? `team_${selectedTeamId}` : '';
    if (tab === 'tournament') return selectedEventId ? `event_${selectedEventId}` : '';
    return 'global_world';
  }, [tab, selectedGameId, selectedTeamId, selectedEventId]);

  useEffect(() => {
    if (!user || !activeChannelId) {
      setMessages([]);
      return;
    }
    setLoading(true);
    const q = query(
      collection(db, 'worldChat'),
      where('channelId', '==', activeChannelId),
      orderBy('createdAt', 'desc'),
      limit(80)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<WorldChatMessage, 'id'>) }))
          .reverse();
        setMessages(list);
        setLoading(false);
        const nowIso = new Date().toISOString();
        setLastReadMap((prev) => {
          const next = { ...prev, [activeChannelId]: nowIso };
          try {
            localStorage.setItem(READ_KEY, JSON.stringify(next));
          } catch {
            // ignore
          }
          return next;
        });
      },
      (err) => {
        // Fallback query without orderBy if composite index isn't ready yet
        console.warn('World chat index fallback:', err.message);
        const fallbackQ = query(
          collection(db, 'worldChat'),
          where('channelId', '==', activeChannelId),
          limit(80)
        );
        const unsubFallback = onSnapshot(
          fallbackQ,
          (snap2) => {
            const list = snap2.docs
              .map((d) => ({ id: d.id, ...(d.data() as Omit<WorldChatMessage, 'id'>) }))
              .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
            setMessages(list);
            setLoading(false);
          },
          () => setLoading(false)
        );
        return unsubFallback;
      }
    );
    return unsub;
  }, [user, activeChannelId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const visibleMessages = useMemo(
    () => messages.filter((m) => !blockedUids.includes(m.senderUid)),
    [messages, blockedUids]
  );

  // Active unique speakers in the last 15 minutes as lightweight online presence
  const recentActiveCount = useMemo(() => {
    const cutoff = Date.now() - 15 * 60 * 1000;
    const set = new Set<string>();
    messages.forEach((m) => {
      if (new Date(m.createdAt).getTime() >= cutoff) set.add(m.senderUid);
    });
    return Math.max(user ? 1 : 0, set.size);
  }, [messages, user]);

  const unreadBadge = (channelKey: string) => {
    const last = lastReadMap[channelKey];
    if (!last) return 0;
    return messages.filter((m) => m.channelId === channelKey && m.createdAt > last).length;
  };

  const handleImageUpload = async (file?: File) => {
    if (!file) return;
    try {
      const dataUrl = await compressImageToDataUrl(file, 720, 120000);
      setImageUrl(dataUrl);
      setShowAttach(true);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Image upload failed.');
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      openAuthModal();
      return;
    }
    if (!user.emailVerified) {
      setNotice('Please verify your email address before posting in World Chat.');
      return;
    }
    if (profile?.isBanned) {
      setNotice('Your account is currently restricted from chat.');
      return;
    }
    if (!activeChannelId) {
      setNotice('Select a channel first.');
      return;
    }
    const cleanText = text.trim();
    if (!cleanText && !imageUrl && !videoUrl.trim() && !linkUrl.trim()) return;

    // Rate limiting / spam protection
    const nowMs = Date.now();
    if (nowMs - lastSentAt < RATE_LIMIT_MS && !isAdmin) {
      setNotice('Slow down — wait 2.5 seconds between messages.');
      return;
    }

    setSending(true);
    setNotice('');
    const id = makeSafeId('msg');
    const modEntry = getModEntryForUser(user.email, profile?.displayName);
    const role: WorldChatMessage['senderRole'] = isFounderAdmin
      ? 'founder'
      : isAdmin
        ? 'admin'
        : isAuthorizedModerator
          ? 'moderator'
          : 'user';

    const safeVideo = videoUrl.trim() ? sanitizeUrl(videoUrl.trim()) : '';
    const safeLink = linkUrl.trim() ? sanitizeUrl(linkUrl.trim()) : '';

    const payload: Omit<WorldChatMessage, 'id'> = {
      channelId: activeChannelId,
      channelType: tab,
      senderUid: user.uid,
      senderName: clampStr(maskPublicDisplayName(profile?.displayName || user.displayName, user.email, 'Player'), 80),
      senderPhoto: profile?.photoURL || user.photoURL || '',
      senderRole: role,
      isPremium: Boolean(profile?.isPremium),
      modSymbol: modEntry?.symbol || profile?.modSymbol || '',
      text: clampStr(cleanText, 1000),
      ...(imageUrl ? { imageUrl } : {}),
      ...(safeVideo ? { videoUrl: clampStr(safeVideo, 500) } : {}),
      ...(safeLink ? { linkUrl: clampStr(safeLink, 500) } : {}),
      ...(replyTo
        ? {
            replyToId: replyTo.id,
            replyToName: clampStr(replyTo.senderName, 80),
            replyToText: clampStr(replyTo.text || 'Attachment', 180),
          }
        : {}),
      createdAt: new Date().toISOString(),
    };

    try {
      let modFlagNotice = '';
      if (aiMiniModConfig.enabled && cleanText && !isAdmin) {
        const scan = scanMessageForModeration(cleanText, {
          spamEnabled: aiMiniModConfig.spamDetectionEnabled,
          abuseEnabled: aiMiniModConfig.profanityFilterEnabled,
        });
        if (scan.flagged) {
          void setDoc(doc(db, 'aiModFlags', makeSafeId('flag')), {
            source: 'world_chat',
            messageText: clampStr(cleanText, 500),
            senderUid: user.uid,
            senderName: payload.senderName,
            reason: scan.reason,
            severity: scan.severity,
            status: 'open',
            createdAt: new Date().toISOString(),
          }).catch(() => undefined);
          modFlagNotice = `AI Mini Mod note: ${scan.reason} (Sent to Admin for review — no auto-ban.)`;
        }
      }
      await setDoc(doc(db, 'worldChat', id), payload);
      setText('');
      setImageUrl('');
      setVideoUrl('');
      setLinkUrl('');
      setReplyTo(null);
      setShowAttach(false);
      setLastSentAt(nowMs);
      if (modFlagNotice) setNotice(modFlagNotice);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `worldChat/${id}`);
      setNotice('Could not send message. Please check permissions.');
    } finally {
      setSending(false);
    }
  };

  const handleDeleteMessage = async (msg: WorldChatMessage) => {
    try {
      await deleteDoc(doc(db, 'worldChat', msg.id));
      setNotice('Message deleted.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `worldChat/${msg.id}`);
    }
  };

  const handleClearChat = async (mode: 'all' | 'mine') => {
    if (!user) return;
    const targets =
      mode === 'all' && (isAdmin || isAuthorizedModerator)
        ? messages
        : messages.filter((m) => m.senderUid === user.uid);
    if (targets.length === 0) {
      setNotice('No messages to delete in this channel.');
      setConfirmClear('none');
      return;
    }
    setClearing(true);
    try {
      await Promise.all(targets.map((m) => deleteDoc(doc(db, 'worldChat', m.id))));
      setNotice(
        mode === 'all'
          ? `Cleared ${targets.length} message(s) from this chat.`
          : `Deleted ${targets.length} of your message(s).`
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, 'worldChat');
      setNotice('Could not delete some messages.');
    } finally {
      setClearing(false);
      setConfirmClear('none');
    }
  };

  const buildProfileUrl = (uid: string) => `${window.location.origin}/profile/${encodeURIComponent(uid)}`;

  const copyDirectProfileLink = async (uid: string) => {
    const url = buildProfileUrl(uid);
    try {
      await navigator.clipboard.writeText(url);
      setCopiedProfileLink(true);
      setNotice('Direct profile link copied!');
      setTimeout(() => setCopiedProfileLink(false), 2000);
    } catch {
      setNotice(`Profile link: ${url}`);
    }
  };

  const toggleBlockUser = (uid: string, name: string) => {
    if (!uid || uid === user?.uid) return;
    setBlockedUids((prev) => {
      const next = prev.includes(uid) ? prev.filter((x) => x !== uid) : [...prev, uid];
      try {
        localStorage.setItem(BLOCKED_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      setNotice(prev.includes(uid) ? `Unblocked ${name}.` : `Blocked ${name} on this device.`);
      return next;
    });
  };

  const submitReport = async () => {
    if (!user || !reportingMsg || reportReason.trim().length < 2) return;
    const id = makeSafeId('creport');
    try {
      await setDoc(doc(db, 'chatReports', id), {
        messageId: reportingMsg.id,
        channelId: reportingMsg.channelId,
        reporterUid: user.uid,
        reportedUid: reportingMsg.senderUid,
        reportedName: clampStr(reportingMsg.senderName, 80),
        messagePreview: clampStr(reportingMsg.text || 'Attachment', 240),
        reason: clampStr(reportReason.trim(), 400),
        status: 'open',
        createdAt: new Date().toISOString(),
      });
      setReportingMsg(null);
      setReportReason('');
      setNotice('Report sent to moderators for review.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `chatReports/${id}`);
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <MessageSquare className="w-6 h-6 text-purple-400" />
            NAMO World & Community Chat
          </h1>
          <p className="text-xs text-zinc-400">
            Real-time global lounge, game rooms, private squad chat, and tournament participant channels.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {user && (
            <button
              type="button"
              onClick={() => setShowDms((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 font-semibold cursor-pointer ${
                showDms
                  ? 'border-purple-500 bg-purple-600 text-white'
                  : 'border-purple-500/35 bg-purple-500/15 text-purple-200 hover:bg-purple-500/25'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5" />
              {showDms ? 'Back to World Chat' : 'Direct Messages (1-on-1)'}
            </button>
          )}
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-emerald-300">
            <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
            {recentActiveCount} active recently
          </span>
          {user && visibleMessages.some((m) => m.senderUid === user.uid) && confirmClear === 'none' && (
            <button
              type="button"
              onClick={() => setConfirmClear('mine')}
              className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1.5 text-zinc-300 hover:text-white hover:border-red-400/50 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" /> Delete My Chats
            </button>
          )}
          {(isAdmin || isAuthorizedModerator) && visibleMessages.length > 0 && confirmClear === 'none' && (
            <button
              type="button"
              onClick={() => setConfirmClear('all')}
              className="inline-flex items-center gap-1 rounded-lg border border-red-500/40 bg-red-500/15 px-2.5 py-1.5 text-red-200 hover:bg-red-500/25 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" /> Clear Chat
            </button>
          )}
          {confirmClear !== 'none' && (
            <div className="inline-flex items-center gap-2 rounded-lg border border-red-500/40 bg-red-500/15 px-3 py-1.5 text-red-100">
              <span>{confirmClear === 'all' ? 'Delete ALL messages?' : 'Delete your messages?'}</span>
              <button
                type="button"
                disabled={clearing}
                onClick={() => handleClearChat(confirmClear)}
                className="font-bold text-white hover:underline cursor-pointer disabled:opacity-50"
              >
                {clearing ? 'Deleting...' : 'Yes, Delete'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmClear('none')}
                className="text-zinc-300 hover:text-white cursor-pointer"
              >
                Cancel
              </button>
            </div>
          )}
          {blockedUids.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setBlockedUids([]);
                localStorage.removeItem(BLOCKED_KEY);
                setNotice('Cleared blocked users list.');
              }}
              className="text-zinc-400 hover:text-white cursor-pointer"
            >
              Unblock all ({blockedUids.length})
            </button>
          )}
        </div>
      </div>

      {showDms && user ? (
        <DirectMessagesPanel />
      ) : (
        <>
      {/* Channel Tabs */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: 'global', label: 'Global World Chat', icon: Globe },
            { id: 'game', label: 'Game Chats', icon: Gamepad2 },
            { id: 'team', label: 'Team Chat', icon: Users },
            { id: 'tournament', label: 'Tournament Chat', icon: Trophy },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const unread = item.id === 'global' ? unreadBadge('global_world') : 0;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-semibold cursor-pointer ${
                tab === item.id
                  ? 'border-purple-500 bg-purple-600 text-white'
                  : 'border-white/10 bg-[#100f17] text-zinc-300 hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {item.label}
              {unread > 0 && (
                <span className="rounded bg-amber-400 px-1.5 py-0.5 text-[10px] font-bold text-black">
                  {unread}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Sub-channel Picker */}
      {tab === 'game' && (
        <div className="flex flex-wrap gap-2">
          {GAME_ROOMS.map((g) => (
            <button
              key={g.id}
              type="button"
              onClick={() => setSelectedGameId(g.id)}
              className={`rounded-lg border px-3 py-1.5 text-xs cursor-pointer ${
                selectedGameId === g.id
                  ? 'border-purple-400 bg-purple-500/20 text-white'
                  : 'border-white/10 bg-[#09090d] text-zinc-400 hover:text-white'
              }`}
            >
              # {g.label}
            </button>
          ))}
        </div>
      )}

      {tab === 'team' && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-zinc-400">Your Squad Channel:</span>
          {myTeams.length === 0 ? (
            <span className="text-amber-300">Create a team in Teams page to unlock private team chat.</span>
          ) : (
            myTeams.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setSelectedTeamId(t.id)}
                className={`rounded-lg border px-3 py-1.5 cursor-pointer ${
                  selectedTeamId === t.id
                    ? 'border-purple-400 bg-purple-500/20 text-white'
                    : 'border-white/10 bg-[#09090d] text-zinc-400'
                }`}
              >
                {t.teamName}
              </button>
            ))
          )}
        </div>
      )}

      {tab === 'tournament' && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-zinc-400">Registered Events:</span>
          {myEvents.length === 0 ? (
            <span className="text-amber-300">
              Register for a tournament or scrim to access its participant chat room.
            </span>
          ) : (
            <select
              value={selectedEventId}
              onChange={(e) => setSelectedEventId(e.target.value)}
              className="rounded-lg border border-white/15 bg-[#09090d] px-3 py-1.5 text-xs text-white"
            >
              {myEvents.map((ev) => (
                <option key={ev.id} value={ev.id}>
                  {ev.title} ({ev.game})
                </option>
              ))}
            </select>
          )}
        </div>
      )}

      {notice && (
        <div className="rounded-lg border border-purple-500/30 bg-purple-500/10 px-4 py-2 text-xs text-purple-200 flex items-center justify-between">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice('')} className="cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Main Chat Container */}
      {!user ? (
        <div className="rounded-2xl border border-white/10 bg-[#100f17] p-12 text-center space-y-4">
          <MessageSquare className="w-10 h-10 text-purple-400 mx-auto" />
          <h2 className="text-lg font-bold text-white">Sign In to Join World Chat</h2>
          <p className="text-sm text-zinc-400 max-w-md mx-auto">
            Connect with registered players, share highlights, coordinate scrims, and talk directly with squads & moderators.
          </p>
          <button
            type="button"
            onClick={openAuthModal}
            className="rounded-lg bg-purple-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-purple-500 cursor-pointer"
          >
            Sign In Now
          </button>
        </div>
      ) : (
        <div className="rounded-2xl border border-white/10 bg-[#100f17] flex flex-col h-[560px]">
          {/* Messages Feed */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {loading ? (
              <div className="text-center text-xs text-zinc-500 py-10">Loading messages...</div>
            ) : visibleMessages.length === 0 ? (
              <div className="text-center text-xs text-zinc-500 py-10">
                No messages in this channel yet. Start the conversation!
              </div>
            ) : (
              visibleMessages.map((m) => {
                const mine = m.senderUid === user.uid;
                const canDelete = mine || isAdmin || isAuthorizedModerator;
                return (
                  <div
                    key={m.id}
                    className={`flex gap-2.5 ${mine ? 'justify-end' : 'justify-start'}`}
                  >
                    {!mine && (
                      <button
                        type="button"
                        onClick={() => setProfileCardUser(m)}
                        title="View direct profile link"
                        className="h-8 w-8 rounded-full border border-white/10 bg-purple-900/30 flex items-center justify-center text-xs font-bold text-purple-200 overflow-hidden shrink-0 cursor-pointer hover:border-purple-400"
                      >
                        {m.senderPhoto ? (
                          <img src={m.senderPhoto} alt={m.senderName} className="h-full w-full object-cover" />
                        ) : (
                          m.senderName.charAt(0).toUpperCase()
                        )}
                      </button>
                    )}
                    <div
                      className={`max-w-[78%] rounded-xl border px-3.5 py-2.5 space-y-1 ${
                        mine
                          ? 'border-purple-500/40 bg-purple-600/20 text-white'
                          : 'border-white/10 bg-[#09090d] text-zinc-100'
                      }`}
                    >
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        <button
                          type="button"
                          onClick={() => setProfileCardUser(m)}
                          className="font-bold text-white hover:text-purple-300 hover:underline cursor-pointer"
                        >
                          {maskPublicDisplayName(m.senderName)}
                        </button>
                        {m.senderRole === 'founder' && <FounderBadge />}
                        {m.senderRole === 'moderator' && (
                          <ModeratorBadge symbol={m.modSymbol || '🛡️'} label="MOD" />
                        )}
                        {m.isPremium && <PremiumBadge />}
                        <span className="text-[10px] text-zinc-500">
                          {new Date(m.createdAt).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>

                      {m.replyToName && (
                        <div className="rounded border-l-2 border-purple-400 bg-white/5 px-2 py-1 text-[11px] text-zinc-300">
                          <span className="font-semibold text-purple-300">@{m.replyToName}:</span>{' '}
                          {m.replyToText}
                        </div>
                      )}

                      {m.text && <p className="text-sm whitespace-pre-wrap break-words">{m.text}</p>}

                      {m.imageUrl && (
                        <img
                          src={m.imageUrl}
                          alt="Chat attachment"
                          className="mt-1.5 max-h-60 rounded-lg border border-white/10 object-contain bg-black/40"
                        />
                      )}

                      {m.videoUrl && (
                        <a
                          href={sanitizeUrl(m.videoUrl)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-1 inline-flex items-center gap-1.5 rounded border border-purple-500/30 bg-purple-500/10 px-2.5 py-1 text-xs text-purple-200 hover:bg-purple-500/20"
                        >
                          <Video className="w-3.5 h-3.5" /> Open Video Clip
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}

                      {m.linkUrl && (() => {
                        const tId = extractTournamentIdFromUrl(m.linkUrl);
                        if (tId) {
                          return (
                            <div className="mt-2 rounded-xl border border-sky-400/35 bg-gradient-to-br from-sky-900/45 via-purple-900/35 to-rose-900/35 p-3 space-y-2">
                              <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-sky-200">
                                <Trophy className="w-3.5 h-3.5 text-amber-300" />
                                Tournament / Recruitment Share
                              </div>
                              <div className="flex flex-wrap gap-1.5">
                                {onOpenEventId ? (
                                  <button
                                    type="button"
                                    onClick={() => onOpenEventId(tId)}
                                    className="inline-flex items-center gap-1 rounded-lg bg-sky-500 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-sky-400 cursor-pointer"
                                  >
                                    View &amp; Join Event
                                  </button>
                                ) : (
                                  <a
                                    href={sanitizeUrl(m.linkUrl)}
                                    className="inline-flex items-center gap-1 rounded-lg bg-sky-500 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-sky-400"
                                  >
                                    View &amp; Join Event
                                  </a>
                                )}
                                {onNavigate && (
                                  <button
                                    type="button"
                                    onClick={() => onNavigate('teams')}
                                    className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/40 bg-emerald-500/20 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-100 hover:bg-emerald-500/30 cursor-pointer"
                                  >
                                    <Users className="w-3 h-3" /> Build Team
                                  </button>
                                )}
                                {!mine && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setDmTarget({
                                        uid: m.senderUid,
                                        displayName: maskPublicDisplayName(m.senderName),
                                      })
                                    }
                                    className="inline-flex items-center gap-1 rounded-lg border border-rose-400/40 bg-rose-500/20 px-2.5 py-1.5 text-[11px] font-semibold text-rose-100 hover:bg-rose-500/30 cursor-pointer"
                                  >
                                    <MessageSquare className="w-3 h-3" /> DM {maskPublicDisplayName(m.senderName).split(' ')[0]}
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        }
                        return (
                          <a
                            href={sanitizeUrl(m.linkUrl)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="mt-1 inline-flex items-center gap-1.5 rounded border border-sky-500/30 bg-sky-500/10 px-2.5 py-1 text-xs text-sky-200 hover:bg-sky-500/20"
                          >
                            <Link2 className="w-3.5 h-3.5" /> Open Shared Link
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        );
                      })()}

                      {/* Message Actions */}
                      <div className="flex flex-wrap items-center gap-3 pt-1 text-[10px] text-zinc-500">
                        <button
                          type="button"
                          onClick={() => setReplyTo(m)}
                          className="inline-flex items-center gap-1 hover:text-purple-300 cursor-pointer"
                        >
                          <Reply className="w-3 h-3" /> Reply
                        </button>
                        {!mine && (
                          <>
                            <button
                              type="button"
                              onClick={() => setDmTarget({ uid: m.senderUid, displayName: m.senderName })}
                              className="inline-flex items-center gap-1 hover:text-sky-300 cursor-pointer"
                            >
                              <MessageSquare className="w-3 h-3" /> DM
                            </button>
                            <button
                              type="button"
                              onClick={() => setReportingMsg(m)}
                              className="inline-flex items-center gap-1 hover:text-amber-300 cursor-pointer"
                            >
                              <Flag className="w-3 h-3" /> Report
                            </button>
                            <button
                              type="button"
                              onClick={() => toggleBlockUser(m.senderUid, m.senderName)}
                              className="inline-flex items-center gap-1 hover:text-red-300 cursor-pointer"
                            >
                              <Ban className="w-3 h-3" /> Block
                            </button>
                          </>
                        )}
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => handleDeleteMessage(m)}
                            className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-red-400 hover:bg-red-500/15 hover:text-red-300 cursor-pointer font-medium"
                          >
                            <Trash2 className="w-3 h-3" /> Delete
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
            <div ref={bottomRef} />
          </div>

          {/* Reply preview */}
          {replyTo && (
            <div className="flex items-center justify-between border-t border-white/10 bg-purple-500/10 px-4 py-1.5 text-xs text-purple-200">
              <span className="truncate">
                Replying to <strong>{replyTo.senderName}</strong>: {replyTo.text || 'Attachment'}
              </span>
              <button type="button" onClick={() => setReplyTo(null)} className="cursor-pointer">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Optional attachments */}
          {showAttach && (
            <div className="border-t border-white/10 bg-[#09090d] px-4 py-3 grid grid-cols-1 md:grid-cols-2 gap-2">
              <input
                value={videoUrl}
                onChange={(e) => setVideoUrl(e.target.value)}
                placeholder="Video URL (YouTube / Reel / Clip)"
                className="rounded-lg border border-white/10 bg-[#100f17] px-3 py-1.5 text-xs text-white"
              />
              <input
                value={linkUrl}
                onChange={(e) => setLinkUrl(e.target.value)}
                placeholder="Share Website Link (https://...)"
                className="rounded-lg border border-white/10 bg-[#100f17] px-3 py-1.5 text-xs text-white"
              />
              {imageUrl && (
                <div className="md:col-span-2 flex items-center gap-2 text-xs text-emerald-300">
                  <img src={imageUrl} alt="preview" className="h-10 w-10 rounded object-cover" />
                  <span>Image attached</span>
                  <button type="button" onClick={() => setImageUrl('')} className="text-red-400 cursor-pointer">
                    Remove
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Composer */}
          <form onSubmit={handleSend} className="border-t border-white/10 p-3 flex items-center gap-2">
            <label
              className="rounded-lg border border-white/10 bg-[#09090d] p-2.5 text-zinc-300 hover:text-white cursor-pointer"
              title="Upload image"
            >
              <ImageIcon className="w-4 h-4" />
              <input
                type="file"
                accept="image/*"
                onChange={(e) => handleImageUpload(e.target.files?.[0])}
                className="hidden"
              />
            </label>
            <button
              type="button"
              onClick={() => setShowAttach((s) => !s)}
              className="rounded-lg border border-white/10 bg-[#09090d] p-2.5 text-zinc-300 hover:text-white cursor-pointer"
              title="Attach video or link"
            >
              <Link2 className="w-4 h-4" />
            </button>
            <input
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={`Message #${tab}...`}
              className="flex-1 rounded-lg border border-white/10 bg-[#09090d] px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-purple-500"
            />
            <button
              type="submit"
              disabled={sending || !activeChannelId}
              className="inline-flex items-center gap-1.5 rounded-lg bg-purple-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-purple-500 disabled:opacity-50 cursor-pointer"
            >
              <Send className="w-4 h-4" /> Send
            </button>
          </form>
        </div>
      )}

      {/* Report Modal */}
      {reportingMsg && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl border border-white/15 bg-[#100f17] p-5 space-y-4">
            <h3 className="text-base font-bold text-white">Report Message</h3>
            <p className="text-xs text-zinc-400">
              Reporting message from <strong>{reportingMsg.senderName}</strong>: “{reportingMsg.text}”
            </p>
            <textarea
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              placeholder="Explain why this message violates fair play or community rules..."
              rows={3}
              className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-xs text-white"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setReportingMsg(null);
                  setReportReason('');
                }}
                className="rounded-lg border border-white/15 px-3 py-1.5 text-xs text-zinc-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={submitReport}
                className="rounded-lg bg-amber-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-amber-500 cursor-pointer"
              >
                Submit Report
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Player Profile Direct Link Modal */}
      {profileCardUser && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-2xl border border-purple-500/35 bg-[#100f17] p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="h-12 w-12 rounded-full border border-white/15 bg-purple-900/40 flex items-center justify-center overflow-hidden">
                  {profileCardUser.senderPhoto ? (
                    <img src={profileCardUser.senderPhoto} alt={profileCardUser.senderName} className="h-full w-full object-cover" />
                  ) : (
                    <UserIcon className="w-6 h-6 text-purple-300" />
                  )}
                </div>
                <div>
                  <div className="font-bold text-white flex items-center gap-1.5 flex-wrap">
                    <span>{maskPublicDisplayName(profileCardUser.senderName)}</span>
                    {profileCardUser.senderRole === 'founder' && <FounderBadge />}
                    {profileCardUser.senderRole === 'moderator' && (
                      <ModeratorBadge symbol={profileCardUser.modSymbol || '🛡️'} label="MOD" />
                    )}
                    {profileCardUser.isPremium && <PremiumBadge compact />}
                  </div>
                  <div className="text-[11px] font-semibold uppercase mt-0.5">
                    {profileCardUser.senderRole === 'founder' ? (
                      <span className="text-amber-300">👑 I&apos;m Founder Admin</span>
                    ) : profileCardUser.senderRole === 'admin' ? (
                      <span className="text-purple-300">🛡️ I&apos;m Admin</span>
                    ) : profileCardUser.senderRole === 'moderator' ? (
                      <span className="text-emerald-300">⚔️ I&apos;m Moderator</span>
                    ) : (
                      <span className="text-zinc-400">Player</span>
                    )}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setProfileCardUser(null)}
                className="text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-1.5">
              <div className="text-[11px] text-zinc-400 flex items-center gap-1">
                <Share2 className="w-3 h-3 text-purple-400" /> Direct Profile Web Link
              </div>
              <div className="flex gap-2">
                <input
                  readOnly
                  value={buildProfileUrl(profileCardUser.senderUid)}
                  className="flex-1 rounded-lg border border-white/10 bg-[#09090d] px-2.5 py-1.5 text-[11px] font-mono text-purple-200"
                />
                <button
                  type="button"
                  onClick={() => copyDirectProfileLink(profileCardUser.senderUid)}
                  className="inline-flex items-center gap-1 rounded-lg bg-purple-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-purple-500 cursor-pointer"
                >
                  {copiedProfileLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedProfileLink ? 'Copied' : 'Copy'}
                </button>
              </div>
            </div>
            <a
              href={buildProfileUrl(profileCardUser.senderUid)}
              className="block w-full text-center rounded-lg border border-white/15 bg-white/5 py-2 text-xs font-medium text-white hover:bg-white/10"
            >
              Open Direct Profile Page
            </a>
          </div>
        </div>
      )}
        </>
      )}

      <QuickMessagePlayerModal target={dmTarget} onClose={() => setDmTarget(null)} />
    </div>
  );
};
