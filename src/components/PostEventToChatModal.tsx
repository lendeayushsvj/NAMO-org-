import React, { useState } from 'react';
import { doc, setDoc } from 'firebase/firestore';
import { CheckCircle2, Globe, Send, Users, X } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { db } from '../lib/firebase';
import { clampStr, makeSafeId } from '../lib/validation';
import type { EsportsEvent, WorldChatMessage } from '../types';

interface Props {
  event: EsportsEvent | null;
  onClose: () => void;
  onGoToWorldChat?: () => void;
}

const PRESET_MODES = [
  {
    id: 'join',
    label: '🏆 Join This Event',
    buildText: (ev: EsportsEvent) =>
      `🔥 Join "${ev.title}" (${ev.game} · ${ev.format})! Date: ${ev.eventDate}${ev.eventTime ? ` ${ev.eventTime}` : ''} · Prize: ${ev.prizePool || 'TBD'}. Open link below to register your squad!`,
  },
  {
    id: 'lfg',
    label: '🧑‍🤝‍🧑 Need Teammates (LFG)',
    buildText: (ev: EsportsEvent) =>
      `👀 Looking for teammates (LFG) for "${ev.title}" (${ev.game}). Drop a reply or DM me to play together!`,
  },
  {
    id: 'recruit',
    label: '🛡️ Recruiting for Squad',
    buildText: (ev: EsportsEvent) =>
      `⚡ Our squad is recruiting active players for "${ev.title}" (${ev.game} · ${ev.format}). Reply with your IGN & Role to try out!`,
  },
  {
    id: 'build',
    label: '🤝 Build New Team',
    buildText: (ev: EsportsEvent) =>
      `❄️ Let's build a fresh squad for "${ev.title}"! Comment or DM me if you're free at ${ev.eventTime || ev.eventDate}.`,
  },
] as const;

export const PostEventToChatModal: React.FC<Props> = ({ event, onClose, onGoToWorldChat }) => {
  const { user, profile, isAdmin, isFounderAdmin, isAuthorizedModerator, getModEntryForUser, openAuthModal } = useAuth();
  const [selectedPreset, setSelectedPreset] = useState<string>('join');
  const [message, setMessage] = useState(() => (event ? PRESET_MODES[0].buildText(event) : ''));
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState('');

  if (!event) return null;

  const shareUrl = `${window.location.origin}/tournament/${encodeURIComponent(event.id)}`;

  const handleSelectPreset = (id: string) => {
    setSelectedPreset(id);
    const found = PRESET_MODES.find((m) => m.id === id);
    if (found) setMessage(found.buildText(event));
  };

  const handlePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      openAuthModal();
      return;
    }
    if (!user.emailVerified) {
      setErr('Please verify your email address before posting to World Chat.');
      return;
    }
    if (profile?.isBanned) {
      setErr('Your account is currently restricted from posting in World Chat.');
      return;
    }
    if (!message.trim()) return;

    setSending(true);
    setErr('');
    const id = makeSafeId('msg');
    const modEntry = getModEntryForUser(user.email, profile?.displayName);
    const role: WorldChatMessage['senderRole'] = isFounderAdmin
      ? 'founder'
      : isAdmin
        ? 'admin'
        : isAuthorizedModerator
          ? 'moderator'
          : 'user';

    try {
      await setDoc(doc(db, 'worldChat', id), {
        channelId: 'global_world',
        channelType: 'global',
        senderUid: user.uid,
        senderName: clampStr(profile?.displayName || user.displayName || 'Player', 80),
        senderPhoto: profile?.photoURL || user.photoURL || '',
        senderRole: role,
        isPremium: Boolean(profile?.isPremium),
        modSymbol: modEntry?.symbol || profile?.modSymbol || '',
        text: clampStr(message.trim(), 1000),
        linkUrl: clampStr(shareUrl, 500),
        createdAt: new Date().toISOString(),
      });
      setSent(true);
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Could not post to World Chat.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-lg rounded-2xl border border-sky-400/35 bg-[#0e1b30] p-5 shadow-2xl space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <Globe className="w-4 h-4 text-sky-300" />
              Post Event to World Chat
            </h3>
            <p className="text-xs text-sky-200/80 mt-0.5">
              Share <strong>{event.title}</strong> as an interactive join / recruit card in Global Chat.
            </p>
          </div>
          <button type="button" onClick={onClose} className="text-zinc-400 hover:text-white cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        {sent ? (
          <div className="space-y-4 py-2 text-center">
            <div className="inline-flex items-center gap-2 rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-4 py-3 text-sm text-emerald-100">
              <CheckCircle2 className="w-5 h-5 text-emerald-300" />
              Posted to Global World Chat!
            </div>
            <div className="flex justify-center gap-2">
              {onGoToWorldChat && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onGoToWorldChat();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-sky-500 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-400 cursor-pointer"
                >
                  <Users className="w-3.5 h-3.5" /> Open World Chat
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-white/15 px-4 py-2 text-xs text-zinc-200 hover:bg-white/5 cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handlePost} className="space-y-3">
            <div className="flex flex-wrap gap-1.5">
              {PRESET_MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => handleSelectPreset(m.id)}
                  className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer ${
                    selectedPreset === m.id
                      ? 'border-sky-400 bg-sky-500/25 text-white'
                      : 'border-white/10 bg-[#07111f] text-zinc-300 hover:text-white'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <textarea
              required
              rows={4}
              maxLength={950}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="w-full rounded-xl border border-white/15 bg-[#07111f] px-3 py-2.5 text-sm text-white focus:border-sky-400 focus:outline-none"
            />

            <div className="rounded-lg border border-white/10 bg-[#07111f] px-3 py-2 text-[11px] text-sky-300 font-mono truncate">
              Attached Link: {shareUrl}
            </div>

            {err && <div className="text-xs text-rose-300">{err}</div>}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-white/15 px-3.5 py-2 text-xs text-zinc-200 hover:bg-white/5 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={sending || !message.trim()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-sky-500 via-purple-500 to-rose-500 px-4 py-2 text-xs font-semibold text-white hover:opacity-95 disabled:opacity-50 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                {sending ? 'Posting...' : 'Post to World Chat'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
