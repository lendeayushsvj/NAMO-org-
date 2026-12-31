import React, { useEffect, useState } from 'react';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  Film,
  ImagePlus,
  Link2,
  MessageSquare,
  Plus,
  Send,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  clampStr,
  compressImageToDataUrl,
  formatDateTime,
  makeSafeId,
  sanitizeExternalUrl,
} from '../lib/validation';
import type { SupportMessage, SupportTicket } from '../types';

const QUICK_TOPICS: { label: string; category: SupportTicket['category']; subject: string; prompt: string }[] = [
  { label: 'Registration Query', category: 'registration', subject: 'Squad Registration Query', prompt: 'Hi team, I need help with our squad registration ID: ' },
  { label: 'Scrim Timings', category: 'scrims', subject: 'Daily Scrim Timings Question', prompt: 'Please confirm today’s lobby opening and match start timings for ' },
  { label: 'Request Cancellation', category: 'cancellation', subject: 'Slot Cancellation Request', prompt: 'We would like to cancel our registered slot for event: ' },
  { label: 'Available Slots', category: 'slots', subject: 'Available Slots Inquiry', prompt: 'Are there open slots remaining for ' },
  { label: 'Tournament Details', category: 'tournament', subject: 'Tournament Rules & Details', prompt: 'I have a question about rules / prize / scoring for ' },
];

const MAX_VIDEO_BYTES = 280 * 1024; // keeps base64 safely under 400KB Firestore rule limit

export const SupportPage: React.FC = () => {
  const { user, profile, openAuthModal } = useAuth();
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [selectedId, setSelectedId] = useState<string>('');
  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const [creating, setCreating] = useState(false);

  const [subject, setSubject] = useState('');
  const [category, setCategory] = useState<SupportTicket['category']>('registration');
  const [firstMsg, setFirstMsg] = useState('');
  const [replyText, setReplyText] = useState('');
  const [screenshotUrl, setScreenshotUrl] = useState('');
  const [videoUrl, setVideoUrl] = useState('');
  const [fileName, setFileName] = useState('');
  const [linkInput, setLinkInput] = useState('');
  const [showLinkBox, setShowLinkBox] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!user) {
      setTickets([]);
      return;
    }
    const q = query(
      collection(db, 'supportTickets'),
      where('userId', '==', user.uid),
      limit(30)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<SupportTicket, 'id'>) }))
          .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
        setTickets(list);
        if (!selectedId && list[0]) setSelectedId(list[0].id);
      },
      (err) => console.warn('Support tickets warning:', err.message)
    );
    return unsub;
  }, [user, selectedId]);

  useEffect(() => {
    if (!selectedId || !user) {
      setMessages([]);
      return;
    }
    const q = query(
      collection(db, 'supportTickets', selectedId, 'messages'),
      orderBy('createdAt', 'asc'),
      limit(80)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        setMessages(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SupportMessage, 'id'>) }))
        );
      },
      (err) => console.warn('Ticket messages warning:', err.message)
    );
    return unsub;
  }, [selectedId, user]);

  const activeTicket = tickets.find((t) => t.id === selectedId) || null;

  useEffect(() => {
    if (activeTicket && activeTicket.unreadByUser && user?.emailVerified) {
      updateDoc(doc(db, 'supportTickets', activeTicket.id), {
        unreadByUser: false,
        updatedAt: activeTicket.updatedAt,
      }).catch(() => undefined);
    }
  }, [activeTicket?.id, activeTicket?.unreadByUser, user?.emailVerified]);

  const handleAttachImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    try {
      const compressed = await compressImageToDataUrl(file, 480, 120000);
      setScreenshotUrl(compressed);
      setFileName(file.name.slice(0, 100));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Screenshot upload failed.');
    }
  };

  const handleAttachVideo = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    if (!['video/mp4', 'video/webm', 'video/quicktime'].includes(file.type)) {
      setError('Unsupported video format. Please upload MP4, WebM, or MOV.');
      return;
    }
    if (file.size > MAX_VIDEO_BYTES) {
      setError('Direct video uploads must be 280 KB or smaller. For longer clips, attach an https:// video link using the link button.');
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => setError('Could not read video file.');
    reader.onload = () => {
      const res = String(reader.result || '');
      if (res.length > 395000) {
        setError('Encoded video exceeds size limit. Please share an https:// link instead.');
        return;
      }
      setVideoUrl(res);
      setFileName(file.name.slice(0, 100));
    };
    reader.readAsDataURL(file);
  };

  const buildSafeLink = () => {
    if (!linkInput.trim()) return undefined;
    const safe = sanitizeExternalUrl(linkInput);
    if (!safe) {
      throw new Error('Website links must start with https:// or http://');
    }
    return clampStr(safe, 500);
  };

  const resetAttachments = () => {
    setScreenshotUrl('');
    setVideoUrl('');
    setFileName('');
    setLinkInput('');
    setShowLinkBox(false);
  };

  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!user) {
      openAuthModal();
      return;
    }
    if (!user.emailVerified) {
      setError('Verify your email to open a support ticket.');
      return;
    }
    if (!subject.trim() || !firstMsg.trim()) {
      setError('Please enter both a subject and message.');
      return;
    }
    let safeLink: string | undefined;
    try {
      safeLink = buildSafeLink();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid link URL.');
      return;
    }
    const ticketId = makeSafeId('tkt');
    const msgId = makeSafeId('msg');
    const now = new Date().toISOString();
    try {
      await setDoc(doc(db, 'supportTickets', ticketId), {
        userId: user.uid,
        userName: clampStr(profile?.displayName || user.displayName || 'Player', 80),
        subject: clampStr(subject, 120),
        category,
        status: 'open',
        lastMessage: clampStr(firstMsg, 200),
        unreadByAdmin: true,
        unreadByUser: false,
        createdAt: now,
        updatedAt: now,
      });
      await setDoc(doc(db, 'supportTickets', ticketId, 'messages', msgId), {
        senderUid: user.uid,
        senderName: clampStr(profile?.displayName || user.displayName || 'Player', 80),
        senderRole: 'user',
        text: clampStr(firstMsg, 1500),
        ...(screenshotUrl ? { screenshotUrl } : {}),
        ...(videoUrl ? { videoUrl } : {}),
        ...(safeLink ? { linkUrl: safeLink } : {}),
        ...(fileName ? { fileName } : {}),
        createdAt: now,
      });
      setSubject('');
      setFirstMsg('');
      resetAttachments();
      setCreating(false);
      setSelectedId(ticketId);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `supportTickets/${ticketId}`);
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !activeTicket) return;
    if (!replyText.trim() && !screenshotUrl && !videoUrl && !linkInput.trim()) return;
    setError('');
    let safeLink: string | undefined;
    try {
      safeLink = buildSafeLink();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid link URL.');
      return;
    }
    const msgId = makeSafeId('msg');
    const now = new Date().toISOString();
    const summaryText =
      replyText.trim() ||
      (videoUrl ? 'Shared a video clip.' : screenshotUrl ? 'Shared an image.' : 'Shared a link.');
    try {
      await setDoc(doc(db, 'supportTickets', activeTicket.id, 'messages', msgId), {
        senderUid: user.uid,
        senderName: clampStr(profile?.displayName || user.displayName || 'Player', 80),
        senderRole: 'user',
        text: clampStr(summaryText, 1500),
        ...(screenshotUrl ? { screenshotUrl } : {}),
        ...(videoUrl ? { videoUrl } : {}),
        ...(safeLink ? { linkUrl: safeLink } : {}),
        ...(fileName ? { fileName } : {}),
        createdAt: now,
      });
      await updateDoc(doc(db, 'supportTickets', activeTicket.id), {
        lastMessage: clampStr(summaryText, 200),
        unreadByAdmin: true,
        unreadByUser: false,
        updatedAt: now,
      });
      setReplyText('');
      resetAttachments();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `supportTickets/${activeTicket.id}/messages/${msgId}`);
    }
  };

  return (
    <div className="space-y-6 pb-16">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-6">
        <div>
          <h1 className="text-3xl font-bold text-white tracking-tight">Support Desk</h1>
          <p className="mt-1.5 text-sm text-zinc-400">
            Real-time chat with NAMO ORG admins and moderators — attach screenshots, short clips, or safe links.
          </p>
        </div>
        {user && (
          <button
            type="button"
            onClick={() => { setCreating(!creating); setError(''); }}
            className="inline-flex items-center gap-2 rounded-lg bg-purple-600 px-4 py-2 text-sm font-semibold text-white hover:bg-purple-500 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            New Ticket
          </button>
        )}
      </div>

      {!user ? (
        <div className="rounded-xl border border-white/10 bg-[#100f17] p-12 text-center">
          <MessageSquare className="w-8 h-8 text-zinc-600 mx-auto" />
          <p className="mt-3 text-sm text-zinc-300">Sign in to start a private support conversation.</p>
          <button
            type="button"
            onClick={openAuthModal}
            className="mt-4 rounded-lg bg-purple-600 px-5 py-2 text-sm font-semibold text-white hover:bg-purple-500 cursor-pointer"
          >
            Sign In
          </button>
        </div>
      ) : creating ? (
        <form onSubmit={handleCreateTicket} className="max-w-2xl rounded-xl border border-white/10 bg-[#100f17] p-6 space-y-4">
          <h2 className="text-lg font-semibold text-white">Start a Support Conversation</h2>

          {/* Quick Query Presets */}
          <div className="flex flex-wrap gap-2">
            {QUICK_TOPICS.map((qt) => (
              <button
                key={qt.label}
                type="button"
                onClick={() => {
                  setCategory(qt.category);
                  setSubject(qt.subject);
                  setFirstMsg(qt.prompt);
                }}
                className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-[11px] text-zinc-200 hover:border-purple-500/40 hover:bg-purple-600/15 cursor-pointer"
              >
                {qt.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs text-zinc-400 mb-1">Subject *</label>
              <input
                type="text"
                required
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Question about squad slot approval"
                className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white focus:border-purple-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs text-zinc-400 mb-1">Topic</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as SupportTicket['category'])}
                className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white focus:border-purple-500 focus:outline-none"
              >
                <option value="registration">Registration</option>
                <option value="scrims">Scrim Timings</option>
                <option value="cancellation">Cancellation Request</option>
                <option value="slots">Available Slots</option>
                <option value="tournament">Tournament Details</option>
                <option value="premium">NAMO Premium</option>
                <option value="report">Report Issue/Player</option>
                <option value="technical">Technical</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs text-zinc-400 mb-1">Message *</label>
            <textarea
              rows={4}
              required
              value={firstMsg}
              onChange={(e) => setFirstMsg(e.target.value)}
              placeholder="Explain your issue or share registration ID details..."
              className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white focus:border-purple-500 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <label className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-xs text-zinc-200 hover:bg-white/10 cursor-pointer">
              <ImagePlus className="w-4 h-4" />
              {screenshotUrl ? 'Image Attached' : 'Image / Screenshot'}
              <input type="file" accept="image/*" onChange={handleAttachImage} className="hidden" />
            </label>
            <label className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-xs text-zinc-200 hover:bg-white/10 cursor-pointer">
              <Film className="w-4 h-4" />
              {videoUrl ? 'Clip Attached' : 'Video (≤280 KB)'}
              <input type="file" accept="video/mp4,video/webm,video/quicktime" onChange={handleAttachVideo} className="hidden" />
            </label>
            <button
              type="button"
              onClick={() => setShowLinkBox((v) => !v)}
              className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-xs text-zinc-200 hover:bg-white/10 cursor-pointer"
            >
              <Link2 className="w-4 h-4" />
              {linkInput ? 'Link Ready' : 'Share Link'}
            </button>
          </div>

          {showLinkBox && (
            <input
              type="url"
              value={linkInput}
              onChange={(e) => setLinkInput(e.target.value)}
              placeholder="https://example.com/clip-or-proof"
              className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-xs text-white"
            />
          )}

          {error && <div className="text-xs text-red-300">{error}</div>}

          <div className="flex items-center gap-3 justify-end">
            <button
              type="button"
              onClick={() => { setCreating(false); resetAttachments(); }}
              className="rounded-lg border border-white/15 px-4 py-2 text-xs text-zinc-300 hover:text-white cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-purple-600 px-5 py-2 text-xs font-semibold text-white hover:bg-purple-500 cursor-pointer"
            >
              Open Ticket
            </button>
          </div>
        </form>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 min-h-[460px]">
          {/* Tickets Sidebar */}
          <div className="lg:col-span-4 rounded-xl border border-white/10 bg-[#100f17] divide-y divide-white/10 overflow-hidden">
            {tickets.length === 0 ? (
              <div className="p-8 text-center text-xs text-zinc-400">
                No conversations yet. Click "New Ticket" to reach the support team.
              </div>
            ) : (
              tickets.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSelectedId(t.id)}
                  className={`w-full text-left p-4 transition-colors cursor-pointer ${
                    t.id === selectedId ? 'bg-purple-600/15' : 'hover:bg-white/[0.03]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-white truncate">{t.subject}</span>
                    <span className="text-[11px] capitalize text-purple-300 shrink-0">{t.status}</span>
                  </div>
                  <div className="mt-1 text-xs text-zinc-400 truncate">{t.lastMessage}</div>
                  <div className="mt-1 text-[11px] text-zinc-500 flex items-center justify-between gap-2">
                    <span className="capitalize">{t.category} · {formatDateTime(t.updatedAt)}</span>
                    {t.unreadByUser && <span className="text-emerald-400 font-medium">New reply</span>}
                  </div>
                </button>
              ))
            )}
          </div>

          {/* Active Conversation */}
          <div className="lg:col-span-8 flex flex-col rounded-xl border border-white/10 bg-[#100f17] overflow-hidden">
            {!activeTicket ? (
              <div className="flex-1 flex items-center justify-center p-10 text-sm text-zinc-500">
                Select a conversation to view replies.
              </div>
            ) : (
              <>
                <div className="border-b border-white/10 px-5 py-3.5 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold text-white">{activeTicket.subject}</div>
                    <div className="text-xs text-zinc-400 capitalize">
                      {activeTicket.category} · Status: <span className="text-purple-300">{activeTicket.status}</span>
                      {activeTicket.assignedModerator ? ` · Assigned: ${activeTicket.assignedModerator}` : ''}
                    </div>
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto p-5 space-y-4 max-h-[380px]">
                  {messages.map((m) => (
                    <div
                      key={m.id}
                      className={`max-w-[82%] rounded-xl p-3.5 text-sm ${
                        m.senderRole === 'user'
                          ? 'ml-auto bg-[#09090d] border border-white/10 text-zinc-100'
                          : 'bg-purple-600/20 border border-purple-500/30 text-white'
                      }`}
                    >
                      <div className="text-[11px] text-zinc-400 mb-1 flex items-center justify-between gap-3">
                        <span>
                          {m.senderName}
                          {m.senderRole === 'admin'
                            ? ' · Admin'
                            : m.senderRole === 'moderator'
                              ? ' · Moderator'
                              : ''}
                        </span>
                        <span className="text-[10px] text-zinc-500">{formatDateTime(m.createdAt)}</span>
                      </div>
                      <p className="whitespace-pre-line break-words text-xs leading-relaxed">{m.text}</p>
                      {m.screenshotUrl && (
                        <img
                          src={m.screenshotUrl}
                          alt={m.fileName || 'Support attachment'}
                          className="mt-2.5 max-h-56 rounded-lg border border-white/10 object-contain"
                        />
                      )}
                      {m.videoUrl && (
                        <video
                          src={m.videoUrl}
                          controls
                          className="mt-2.5 max-h-56 rounded-lg border border-white/10"
                        />
                      )}
                      {m.linkUrl && (
                        <a
                          href={m.linkUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-2 inline-flex items-center gap-1.5 text-xs text-purple-300 underline break-all"
                        >
                          <Link2 className="w-3.5 h-3.5 shrink-0" />
                          {m.linkUrl}
                        </a>
                      )}
                    </div>
                  ))}
                </div>

                {error && <div className="px-4 py-1.5 text-xs text-red-300 border-t border-white/5">{error}</div>}
                {showLinkBox && (
                  <div className="px-3 py-2 border-t border-white/10 bg-[#0c0b12]">
                    <input
                      type="url"
                      value={linkInput}
                      onChange={(e) => setLinkInput(e.target.value)}
                      placeholder="https://example.com/link-to-share"
                      className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-1.5 text-xs text-white"
                    />
                  </div>
                )}

                <form onSubmit={handleSendReply} className="border-t border-white/10 p-3 flex items-center gap-2">
                  <label className="p-2 text-zinc-400 hover:text-white cursor-pointer" title="Attach image">
                    <ImagePlus className="w-4 h-4" />
                    <input type="file" accept="image/*" onChange={handleAttachImage} className="hidden" />
                  </label>
                  <label className="p-2 text-zinc-400 hover:text-white cursor-pointer" title="Attach video (≤280 KB)">
                    <Film className="w-4 h-4" />
                    <input type="file" accept="video/mp4,video/webm,video/quicktime" onChange={handleAttachVideo} className="hidden" />
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowLinkBox((v) => !v)}
                    className={`p-2 cursor-pointer ${showLinkBox || linkInput ? 'text-purple-300' : 'text-zinc-400 hover:text-white'}`}
                    title="Attach link"
                  >
                    <Link2 className="w-4 h-4" />
                  </button>
                  <input
                    type="text"
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder={
                      videoUrl
                        ? `Video attached (${fileName})`
                        : screenshotUrl
                          ? `Image attached (${fileName})`
                          : 'Type your reply...'
                    }
                    className="flex-1 rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-xs text-white focus:border-purple-500 focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="rounded-lg bg-purple-600 p-2 text-white hover:bg-purple-500 cursor-pointer"
                    aria-label="Send reply"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </form>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
