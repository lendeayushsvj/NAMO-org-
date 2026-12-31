import React, { useEffect, useState } from 'react';
import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { Eye, KeyRound, Play, Radio, Send, Video } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  LIVE_THUMB_URL,
  clampStr,
  formatDateTime,
  makeSafeId,
  toSafeEmbedUrl,
} from '../lib/validation';
import { FounderBadge } from './FounderBadge';
import { ModeratorBadge } from './ModeratorBadge';
import { PremiumBadge } from './PremiumBadge';
import type { StreamBroadcast, StreamChatMessage, StreamSecret } from '../types';

interface LivePageProps {
  streams: StreamBroadcast[];
}

export const LivePage: React.FC<LivePageProps> = ({ streams }) => {
  const { user, profile, isAdmin, getModEntryForUser, openAuthModal } = useAuth();
  const [selectedId, setSelectedId] = useState<string>('');
  const [chatMessages, setChatMessages] = useState<StreamChatMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [secret, setSecret] = useState<StreamSecret | null>(null);
  const [showSecret, setShowSecret] = useState(false);
  const [chatError, setChatError] = useState('');

  const activeStream =
    streams.find((s) => s.id === selectedId) ||
    streams.find((s) => s.status === 'live') ||
    streams[0] ||
    null;

  const canBroadcastControl = Boolean(
    activeStream && (isAdmin || (user && activeStream.streamerUid === user.uid))
  );

  // Live chat listener for selected broadcast
  useEffect(() => {
    if (!activeStream) {
      setChatMessages([]);
      return;
    }
    const q = query(
      collection(db, 'streams', activeStream.id, 'messages'),
      orderBy('createdAt', 'asc'),
      limit(60)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        setChatMessages(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StreamChatMessage, 'id'>) }))
        );
      },
      (error) => {
        console.warn('Stream chat warning:', error.message);
      }
    );
    return unsub;
  }, [activeStream?.id]);

  // Reset secret viewer when switching streams
  useEffect(() => {
    setSecret(null);
    setShowSecret(false);
  }, [activeStream?.id]);

  const handleLoadSecret = async () => {
    if (!activeStream || !canBroadcastControl) return;
    if (showSecret) {
      setShowSecret(false);
      return;
    }
    try {
      const snap = await getDoc(doc(db, 'streamSecrets', activeStream.id));
      if (snap.exists()) {
        setSecret(snap.data() as StreamSecret);
      } else {
        setSecret(null);
      }
      setShowSecret(true);
    } catch (err) {
      console.warn('Stream secret read blocked:', err);
    }
  };

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    setChatError('');
    if (!user) {
      openAuthModal();
      return;
    }
    if (!user.emailVerified) {
      setChatError('Verify your email to post in live chat.');
      return;
    }
    if (!activeStream || !chatInput.trim()) return;
    const msgId = makeSafeId('msg');
    try {
      await setDoc(doc(db, 'streams', activeStream.id, 'messages', msgId), {
        senderUid: user.uid,
        senderName: clampStr(profile?.displayName || user.displayName || 'Player', 80),
        text: clampStr(chatInput, 400),
        isAdmin,
        isPremium: Boolean(profile?.isPremium),
        createdAt: new Date().toISOString(),
      });
      setChatInput('');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `streams/${activeStream.id}/messages/${msgId}`);
    }
  };

  const handleUpdateStatus = async (status: StreamBroadcast['status']) => {
    if (!activeStream || !canBroadcastControl) return;
    try {
      await updateDoc(doc(db, 'streams', activeStream.id), {
        status,
        updatedAt: new Date().toISOString(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `streams/${activeStream.id}`);
    }
  };

  const safeEmbed = toSafeEmbedUrl(activeStream?.embedUrl);
  const highlights = streams.filter((s) => s.isHighlight || (s.status === 'ended' && s.allowReplay));

  return (
    <div className="space-y-8 pb-16">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-white/10 pb-6">
        <div>
          <h1 className="text-3xl font-bold text-white tracking-tight">Live Broadcasts</h1>
          <p className="mt-1.5 text-sm text-zinc-400">
            Watch official Free Fire MAX tournament finals, daily scrim broadcasts, and saved match replays.
          </p>
        </div>
        <div className="text-xs text-zinc-400">
          OBS / RTMP ingest supported via YouTube Live, Twitch, Kick, or Vimeo embeds.
        </div>
      </div>

      {!activeStream ? (
        <div className="rounded-xl border border-white/10 bg-[#100f17] p-12 text-center">
          <Video className="w-8 h-8 text-zinc-600 mx-auto" />
          <h3 className="mt-3 text-base font-semibold text-white">No broadcasts scheduled yet</h3>
          <p className="mt-1 text-sm text-zinc-400">
            The Founder Admin can configure live OBS/YouTube/Twitch broadcasts inside the Admin Panel.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Player + Broadcast Controls */}
          <div className="lg:col-span-8 flex flex-col gap-5">
            <div className="overflow-hidden rounded-xl border border-white/10 bg-[#0c0b12]">
              <div className="relative aspect-video bg-black">
                {safeEmbed && (activeStream.status === 'live' || activeStream.allowReplay) ? (
                  <iframe
                    src={safeEmbed}
                    title={activeStream.title}
                    className="h-full w-full"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                    allowFullScreen
                  />
                ) : (
                  <div className="relative h-full w-full flex items-center justify-center">
                    <img
                      src={activeStream.thumbnailUrl || LIVE_THUMB_URL}
                      alt={activeStream.title}
                      className="absolute inset-0 h-full w-full object-cover opacity-55"
                      referrerPolicy="no-referrer"
                    />
                    <div className="relative z-10 text-center p-6 max-w-md">
                      <Radio className="w-8 h-8 text-purple-300 mx-auto mb-3" />
                      <div className="text-lg font-semibold text-white">
                        {activeStream.status === 'live'
                          ? 'Embed URL Not Configured Yet'
                          : activeStream.status === 'upcoming'
                          ? 'Broadcast Upcoming'
                          : 'Broadcast Ended'}
                      </div>
                      <p className="mt-1.5 text-xs text-zinc-300 leading-relaxed">
                        {activeStream.status === 'live'
                          ? 'Connect an HTTPS YouTube Live, Twitch, Kick, or Vimeo embed URL in the Admin Panel to stream video here.'
                          : 'Live video will appear automatically when the streamer connects OBS and starts the broadcast.'}
                      </p>
                    </div>
                  </div>
                )}
              </div>

              <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400">
                    <span
                      className={`font-semibold uppercase tracking-wide ${
                        activeStream.status === 'live'
                          ? 'text-red-400'
                          : activeStream.status === 'upcoming'
                          ? 'text-purple-300'
                          : 'text-zinc-400'
                      }`}
                    >
                      {activeStream.status}
                    </span>
                    <span>·</span>
                    <span>{activeStream.streamerName}</span>
                    <span>·</span>
                    <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                      <Eye className="w-3.5 h-3.5" />
                      {activeStream.viewerCount}
                    </span>
                  </div>
                  <h2 className="mt-1.5 text-xl font-bold text-white truncate">{activeStream.title}</h2>
                  {activeStream.description && (
                    <p className="mt-1 text-xs text-zinc-400">{activeStream.description}</p>
                  )}
                </div>

                {canBroadcastControl && (
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {activeStream.status !== 'live' && (
                      <button
                        type="button"
                        onClick={() => handleUpdateStatus('live')}
                        className="rounded-lg bg-purple-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-purple-500 cursor-pointer"
                      >
                        Go Live
                      </button>
                    )}
                    {activeStream.status === 'live' && (
                      <button
                        type="button"
                        onClick={() => handleUpdateStatus('ended')}
                        className="rounded-lg border border-red-500/40 bg-red-500/15 px-3.5 py-2 text-xs font-semibold text-red-200 hover:bg-red-500/25 cursor-pointer"
                      >
                        End Broadcast
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleLoadSecret}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-xs font-medium text-zinc-200 hover:bg-white/10 cursor-pointer"
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                      OBS Config
                    </button>
                  </div>
                )}
              </div>

              {showSecret && canBroadcastControl && (
                <div className="border-t border-white/10 bg-[#09090d] p-4 text-xs space-y-1.5">
                  <div className="font-semibold text-purple-300">Private OBS / RTMP Ingest Credentials</div>
                  {secret ? (
                    <>
                      <div className="font-mono text-zinc-300 break-all">
                        Server: <span className="text-white">{secret.rtmpUrl}</span>
                      </div>
                      <div className="font-mono text-zinc-300 break-all">
                        Stream Key: <span className="text-white">{secret.streamKey}</span>
                      </div>
                    </>
                  ) : (
                    <div className="text-zinc-400">
                      No RTMP stream key saved for this broadcast yet. Add it in Admin Panel → Live Streams.
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Recording & Replay Notice */}
            <div className="text-xs text-zinc-400 flex flex-wrap items-center gap-4">
              <span>Recording: {activeStream.recordingEnabled ? 'Enabled (with streamer permission)' : 'Disabled'}</span>
              <span>·</span>
              <span>Replay access: {activeStream.allowReplay ? 'Available after broadcast' : 'Live only'}</span>
            </div>
          </div>

          {/* Live Chat Panel */}
          <div className="lg:col-span-4 flex flex-col rounded-xl border border-white/10 bg-[#100f17] overflow-hidden min-h-[420px]">
            <div className="border-b border-white/10 px-4 py-3 flex items-center justify-between">
              <span className="text-sm font-semibold text-white">Live Chat</span>
              <span className="text-xs font-mono text-zinc-400 tabular-nums">{chatMessages.length} msgs</span>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3 max-h-[380px]">
              {chatMessages.length === 0 ? (
                <p className="text-xs text-zinc-500 text-center py-8">
                  No messages yet. Say hello to the squad watching!
                </p>
              ) : (
                chatMessages.map((m) => {
                  const modInfo = getModEntryForUser(null, m.senderName);
                  return (
                    <div key={m.id} className="text-xs leading-relaxed">
                      <span className={`inline-flex items-center gap-1 font-semibold ${m.isAdmin ? 'text-amber-200' : modInfo ? 'text-emerald-300' : m.isPremium ? 'text-amber-300' : 'text-white'}`}>
                        {m.senderName}
                        {m.isAdmin && <FounderBadge compact />}
                        {modInfo && <ModeratorBadge compact symbol={modInfo.symbol} label={modInfo.symbolLabel} />}
                        {m.isPremium && <PremiumBadge compact />}
                        {m.isAdmin ? ' (Admin)' : ''}
                      </span>
                      <span className="text-zinc-500">: </span>
                      <span className="text-zinc-300 break-words">{m.text}</span>
                    </div>
                  );
                })
              )}
            </div>

            {chatError && <div className="px-4 py-1.5 text-xs text-amber-300">{chatError}</div>}

            <form onSubmit={handleSendChat} className="border-t border-white/10 p-3 flex items-center gap-2">
              <input
                type="text"
                maxLength={400}
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder={user ? 'Send a live message...' : 'Sign in to chat'}
                className="flex-1 rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-xs text-white focus:border-purple-500 focus:outline-none"
              />
              <button
                type="submit"
                className="rounded-lg bg-purple-600 p-2 text-white hover:bg-purple-500 transition-colors cursor-pointer"
                aria-label="Send message"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Replays & Highlights */}
      {streams.length > 0 && (
        <section className="space-y-4">
          <h2 className="text-xl font-bold text-white">All Broadcasts, Replays & Highlights</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {(highlights.length > 0 ? highlights : streams).map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setSelectedId(s.id)}
                className={`text-left overflow-hidden rounded-xl border transition-colors cursor-pointer ${
                  activeStream?.id === s.id
                    ? 'border-purple-500 bg-[#151221]'
                    : 'border-white/10 bg-[#100f17] hover:border-white/25'
                }`}
              >
                <div className="relative aspect-video bg-[#09090d]">
                  <img
                    src={s.thumbnailUrl || LIVE_THUMB_URL}
                    alt={s.title}
                    className="h-full w-full object-cover opacity-80"
                    referrerPolicy="no-referrer"
                  />
                  <div className="absolute inset-0 flex items-center justify-center bg-black/30">
                    <Play className="w-8 h-8 text-white/90" />
                  </div>
                </div>
                <div className="p-4">
                  <div className="text-xs text-zinc-400">
                    <span className="capitalize">{s.status}</span> · {s.streamerName}
                  </div>
                  <div className="mt-1 font-semibold text-white truncate">{s.title}</div>
                  <div className="mt-1 text-xs text-zinc-500">{formatDateTime(s.updatedAt)}</div>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
