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
} from 'firebase/firestore';
import { Link2, Send, UserCheck } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { logAdminAction } from '../lib/firestoreService';
import { clampStr, formatDateTime, makeSafeId } from '../lib/validation';
import { MODERATOR_EMAIL, type CmsSection, type SupportMessage, type SupportTicket } from '../types';

interface Props {
  mode: 'support' | 'cms';
  cms: Record<string, CmsSection>;
  adminEmail: string;
  adminUid: string;
  onFlash: (msg: string, isErr?: boolean) => void;
}

export const AdminCmsAndSupport: React.FC<Props> = ({
  mode,
  cms,
  adminEmail,
  adminUid,
  onFlash,
}) => {
  // Support tickets state
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const [reply, setReply] = useState('');

  // CMS state
  const [sectionKey, setSectionKey] = useState('hero');
  const current = cms[sectionKey];
  const [title, setTitle] = useState(current?.title || '');
  const [subtitle, setSubtitle] = useState(current?.subtitle || '');
  const [body, setBody] = useState(current?.body || '');
  const [bannerUrl, setBannerUrl] = useState(current?.bannerUrl || '');
  const [email, setEmail] = useState(current?.email || '');
  const [contactPhone, setContactPhone] = useState(current?.contactPhone || '');
  const [instagramUrl, setInstagramUrl] = useState(current?.instagramUrl || '');
  const [youtubeUrl, setYoutubeUrl] = useState(current?.youtubeUrl || '');
  const [discordUrl, setDiscordUrl] = useState(current?.discordUrl || '');
  const [twitterUrl, setTwitterUrl] = useState(current?.twitterUrl || '');

  useEffect(() => {
    const s = cms[sectionKey];
    setTitle(s?.title || '');
    setSubtitle(s?.subtitle || '');
    setBody(s?.body || '');
    setBannerUrl(s?.bannerUrl || '');
    setEmail(s?.email || '');
    setContactPhone(s?.contactPhone || '');
    setInstagramUrl(s?.instagramUrl || '');
    setYoutubeUrl(s?.youtubeUrl || '');
    setDiscordUrl(s?.discordUrl || '');
    setTwitterUrl(s?.twitterUrl || '');
  }, [sectionKey, cms]);

  useEffect(() => {
    if (mode !== 'support') return;
    const q = query(collection(db, 'supportTickets'), orderBy('updatedAt', 'desc'), limit(60));
    return onSnapshot(q, (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SupportTicket, 'id'>) }));
      setTickets(list);
      if (!selectedId && list[0]) setSelectedId(list[0].id);
    });
  }, [mode, selectedId]);

  useEffect(() => {
    if (mode !== 'support' || !selectedId) return;
    const q = query(
      collection(db, 'supportTickets', selectedId, 'messages'),
      orderBy('createdAt', 'asc'),
      limit(80)
    );
    return onSnapshot(q, (snap) => {
      setMessages(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SupportMessage, 'id'>) })));
    });
  }, [mode, selectedId]);

  if (mode === 'cms') {
    const handleSaveCms = async (e: React.FormEvent) => {
      e.preventDefault();
      const now = new Date().toISOString();
      try {
        await setDoc(doc(db, 'cmsContent', sectionKey), {
          sectionKey,
          title: clampStr(title, 160),
          subtitle: clampStr(subtitle, 400),
          body: clampStr(body, 5000),
          bannerUrl: clampStr(bannerUrl, 500),
          email: clampStr(email, 160),
          contactPhone: clampStr(contactPhone, 60),
          instagramUrl: clampStr(instagramUrl, 300),
          youtubeUrl: clampStr(youtubeUrl, 300),
          discordUrl: clampStr(discordUrl, 300),
          twitterUrl: clampStr(twitterUrl, 300),
          active: true,
          updatedAt: now,
        });
        await logAdminAction({
          action: 'Update CMS Section',
          module: 'CMS',
          targetId: sectionKey,
          details: `Updated website content block "${sectionKey}".`,
          adminEmail,
        });
        onFlash(`Saved CMS section "${sectionKey}". Live site updated instantly.`);
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `cmsContent/${sectionKey}`);
      }
    };

    return (
      <form onSubmit={handleSaveCms} className="rounded-xl border border-white/10 bg-[#100f17] p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-white">Website Content Management (CMS)</h2>
          <select
            value={sectionKey}
            onChange={(e) => setSectionKey(e.target.value)}
            className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white"
          >
            <option value="hero">Homepage Hero & Banner</option>
            <option value="about">About Us</option>
            <option value="contact">Contact Information</option>
            <option value="social">Social Media Links</option>
            <option value="rules">Rules & Guidelines</option>
            <option value="footer">Footer Content</option>
          </select>
        </div>

        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Title / Headline" className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white" />
        <input value={subtitle} onChange={(e) => setSubtitle(e.target.value)} placeholder="Subtitle" className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white" />
        <textarea rows={4} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Body text / rules / guidelines" className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white" />

        {sectionKey === 'hero' && (
          <input value={bannerUrl} onChange={(e) => setBannerUrl(e.target.value)} placeholder="Hero Banner Image URL" className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white" />
        )}

        {sectionKey === 'contact' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Public Email" className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white" />
            <input value={contactPhone} onChange={(e) => setContactPhone(e.target.value)} placeholder="Contact / Phone (Coming soon)" className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white" />
          </div>
        )}

        {sectionKey === 'social' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <input value={instagramUrl} onChange={(e) => setInstagramUrl(e.target.value)} placeholder="Instagram URL (leave blank until ready)" className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white" />
            <input value={youtubeUrl} onChange={(e) => setYoutubeUrl(e.target.value)} placeholder="YouTube URL" className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white" />
            <input value={discordUrl} onChange={(e) => setDiscordUrl(e.target.value)} placeholder="Discord URL" className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white" />
            <input value={twitterUrl} onChange={(e) => setTwitterUrl(e.target.value)} placeholder="Twitter / X URL" className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white" />
          </div>
        )}

        <button type="submit" className="rounded-lg bg-purple-600 px-5 py-2 text-xs font-semibold text-white hover:bg-purple-500 cursor-pointer">
          Publish CMS Changes
        </button>
      </form>
    );
  }

  // Support Management
  const activeTicket = tickets.find((t) => t.id === selectedId) || null;

  const handleReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTicket || !reply.trim()) return;
    const msgId = makeSafeId('msg');
    const now = new Date().toISOString();
    try {
      await setDoc(doc(db, 'supportTickets', activeTicket.id, 'messages', msgId), {
        senderUid: adminUid,
        senderName: 'NAMO Support Admin',
        senderRole: 'admin',
        text: clampStr(reply, 1500),
        createdAt: now,
      });
      await updateDoc(doc(db, 'supportTickets', activeTicket.id), {
        status: activeTicket.status === 'open' ? 'active' : activeTicket.status,
        lastMessage: clampStr(reply, 200),
        unreadByAdmin: false,
        unreadByUser: true,
        updatedAt: now,
      });
      setReply('');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `supportTickets/${activeTicket.id}/messages/${msgId}`);
    }
  };

  const handleStatus = async (status: SupportTicket['status']) => {
    if (!activeTicket) return;
    try {
      await updateDoc(doc(db, 'supportTickets', activeTicket.id), {
        status,
        unreadByAdmin: false,
        updatedAt: new Date().toISOString(),
      });
      onFlash(`Ticket marked ${status}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `supportTickets/${activeTicket.id}`);
    }
  };

  const handleAssignModerator = async () => {
    if (!activeTicket) return;
    const nextMod = activeTicket.assignedModerator ? '' : MODERATOR_EMAIL;
    try {
      await updateDoc(doc(db, 'supportTickets', activeTicket.id), {
        assignedModerator: nextMod,
        updatedAt: new Date().toISOString(),
      });
      onFlash(nextMod ? `Assigned ticket to ${nextMod}.` : 'Cleared moderator assignment.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `supportTickets/${activeTicket.id}`);
    }
  };

  return (
    <div className="grid grid-cols-1 md:grid-cols-12 gap-5 min-h-[420px]">
      <div className="md:col-span-5 rounded-xl border border-white/10 bg-[#100f17] divide-y divide-white/10 overflow-hidden">
        {tickets.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSelectedId(t.id)}
            className={`w-full text-left p-4 cursor-pointer ${t.id === selectedId ? 'bg-purple-600/15' : 'hover:bg-white/[0.03]'}`}
          >
            <div className="flex justify-between gap-2 text-xs">
              <span className="font-semibold text-white truncate">{t.subject}</span>
              <span className="text-purple-300 capitalize">{t.status}</span>
            </div>
            <div className="text-[11px] text-zinc-400 mt-1">
              {t.userName} {t.unreadByAdmin ? '· Unread' : ''} {t.assignedModerator ? '· Assigned' : ''} · {formatDateTime(t.updatedAt)}
            </div>
          </button>
        ))}
        {tickets.length === 0 && <div className="p-6 text-xs text-zinc-500">No support tickets yet.</div>}
      </div>

      <div className="md:col-span-7 flex flex-col rounded-xl border border-white/10 bg-[#100f17] overflow-hidden">
        {!activeTicket ? (
          <div className="flex-1 flex items-center justify-center p-8 text-xs text-zinc-500">Select a ticket to reply.</div>
        ) : (
          <>
            <div className="border-b border-white/10 p-3 flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-semibold text-white">
                {activeTicket.subject} ({activeTicket.userName})
                {activeTicket.assignedModerator && (
                  <span className="block text-[10px] font-normal text-purple-300">
                    Assigned: {activeTicket.assignedModerator}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={handleAssignModerator}
                  className="inline-flex items-center gap-1 rounded border border-purple-500/35 bg-purple-600/15 px-2 py-1 text-[11px] text-purple-200 hover:bg-purple-600/25 cursor-pointer"
                >
                  <UserCheck className="w-3 h-3" />
                  {activeTicket.assignedModerator ? 'Unassign' : 'Assign Mod'}
                </button>
                {(['pending', 'active', 'resolved', 'closed'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => handleStatus(st)}
                    className={`rounded px-2 py-1 text-[11px] capitalize cursor-pointer ${activeTicket.status === st ? 'bg-purple-600 text-white' : 'bg-white/5 text-zinc-300'}`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-3 max-h-[320px]">
              {messages.map((m) => (
                <div
                  key={m.id}
                  className={`rounded-lg p-3 text-xs ${
                    m.senderRole === 'user'
                      ? 'max-w-[85%] bg-[#09090d] text-zinc-200'
                      : 'ml-auto max-w-[85%] bg-purple-600/20 border border-purple-500/30 text-white'
                  }`}
                >
                  <div className="text-[10px] text-zinc-400 mb-1 flex justify-between gap-2">
                    <span>{m.senderName} ({m.senderRole})</span>
                    <span>{formatDateTime(m.createdAt)}</span>
                  </div>
                  <p className="whitespace-pre-line">{m.text}</p>
                  {m.screenshotUrl && <img src={m.screenshotUrl} alt="User screenshot" className="mt-2 max-h-40 rounded border border-white/10" />}
                  {m.videoUrl && <video src={m.videoUrl} controls className="mt-2 max-h-44 rounded border border-white/10" />}
                  {m.linkUrl && (
                    <a href={m.linkUrl} target="_blank" rel="noopener noreferrer" className="mt-1.5 inline-flex items-center gap-1 text-purple-300 underline break-all">
                      <Link2 className="w-3 h-3" /> {m.linkUrl}
                    </a>
                  )}
                </div>
              ))}
            </div>
            <form onSubmit={handleReply} className="border-t border-white/10 p-3 flex gap-2">
              <input value={reply} onChange={(e) => setReply(e.target.value)} placeholder="Reply as Support Admin..." className="flex-1 rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-xs text-white" />
              <button type="submit" className="rounded-lg bg-purple-600 p-2 text-white hover:bg-purple-500 cursor-pointer" aria-label="Send reply">
                <Send className="w-4 h-4" />
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
};
