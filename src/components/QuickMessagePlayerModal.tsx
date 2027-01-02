import React, { useState } from 'react';
import { doc, setDoc } from 'firebase/firestore';
import { Bell, CheckCircle2, MessageSquare, Send, X } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { db } from '../lib/firebase';
import { pushNotification } from '../lib/firestoreService';
import { clampStr, makeSafeId } from '../lib/validation';

export interface QuickDmTarget {
  uid: string;
  displayName: string;
  username?: string;
}

interface Props {
  target: QuickDmTarget | null;
  onClose: () => void;
}

export const QuickMessagePlayerModal: React.FC<Props> = ({ target, onClose }) => {
  const { user, profile, isAdmin, isFounderAdmin, isAuthorizedModerator, moderatorPerms } = useAuth();
  const [text, setText] = useState('');
  const [sendAlert, setSendAlert] = useState(true);
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState(false);
  const [err, setErr] = useState('');

  if (!target || !user) return null;

  const canPing = isAdmin || (isAuthorizedModerator && moderatorPerms.canSendNotifications);
  const roleTag = isFounderAdmin ? 'Founder Admin' : isAdmin ? 'Admin' : isAuthorizedModerator ? 'Moderator' : 'Player';

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = text.trim();
    if (!clean) return;
    if (!user.emailVerified) {
      setErr('Please verify your email before sending messages.');
      return;
    }
    setSending(true);
    setErr('');
    try {
      const threadId = [user.uid, target.uid].sort().join('__');
      const now = new Date().toISOString();
      const senderLabel = profile?.displayName || user.displayName || roleTag;
      await setDoc(doc(db, 'directMessages', makeSafeId('dm')), {
        threadId,
        senderUid: user.uid,
        senderName: clampStr(`${senderLabel} (${roleTag})`, 80),
        recipientUid: target.uid,
        recipientName: clampStr(target.displayName, 80),
        text: clampStr(clean, 1000),
        createdAt: now,
      });

      if (sendAlert && canPing) {
        await pushNotification({
          title: `Message from ${roleTag}: ${senderLabel}`,
          message: clampStr(clean, 240),
          category: 'announcement',
          targetAudience: 'user',
          targetId: target.uid,
          targetRoute: 'worldChat',
          createdBy: user.email || senderLabel,
        }).catch(() => undefined);
      }

      setDone(true);
      setText('');
      setTimeout(() => {
        setDone(false);
        onClose();
      }, 1100);
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Could not send direct message.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-md rounded-2xl border border-sky-400/35 bg-[#0e1b30] p-5 shadow-2xl space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-sky-300" />
              Message {target.displayName}
            </h3>
            <p className="text-xs text-sky-200/75 mt-0.5">
              {target.username ? `@${target.username} · ` : ''}Direct private message ({roleTag})
            </p>
          </div>
          <button type="button" onClick={onClose} className="text-zinc-400 hover:text-white cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        {done ? (
          <div className="rounded-xl border border-emerald-400/40 bg-emerald-500/15 p-4 text-center text-sm text-emerald-100 flex items-center justify-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-emerald-300" />
            Direct message sent to {target.displayName}!
          </div>
        ) : (
          <form onSubmit={handleSend} className="space-y-3">
            <textarea
              required
              rows={4}
              maxLength={900}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={`Write a direct message to ${target.displayName} (lobby info, warning, slot update, team invite)...`}
              className="w-full rounded-xl border border-white/15 bg-[#07111f] px-3 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-sky-400 focus:outline-none"
            />
            {canPing && (
              <label className="flex items-center gap-2 text-xs text-sky-100 cursor-pointer">
                <input
                  type="checkbox"
                  checked={sendAlert}
                  onChange={(e) => setSendAlert(e.target.checked)}
                  className="accent-sky-400"
                />
                <Bell className="w-3.5 h-3.5 text-sky-300" />
                Also send instant notification bell alert
              </label>
            )}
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
                disabled={sending || !text.trim()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-sky-500 to-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:from-sky-400 hover:to-indigo-500 disabled:opacity-50 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                {sending ? 'Sending...' : 'Send DM'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
