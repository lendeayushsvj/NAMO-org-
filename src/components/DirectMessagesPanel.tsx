import React, { useEffect, useState } from 'react';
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
  updateDoc,
} from 'firebase/firestore';
import { Check, Image as ImageIcon, MessageSquare, Search, Send, Trash2, UserPlus, X } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { db } from '../lib/firebase';
import { clampStr, formatDateTime, makeSafeId, sanitizeUrl } from '../lib/validation';
import type { DirectMessage, FriendRequest, UserProfile } from '../types';

function makeThreadId(a: string, b: string): string {
  return [a, b].sort().join('__');
}

export const DirectMessagesPanel: React.FC = () => {
  const { user, profile, isAdmin } = useAuth();
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [selectedPeer, setSelectedPeer] = useState<UserProfile | null>(null);
  const [messages, setMessages] = useState<DirectMessage[]>([]);
  const [requests, setRequests] = useState<FriendRequest[]>([]);
  const [text, setText] = useState('');
  const [mediaUrl, setMediaUrl] = useState('');
  const [search, setSearch] = useState('');

  useEffect(() => {
    if (!user) return;
    void getDocs(query(collection(db, 'users'), limit(80)))
      .then((s) => setUsers(s.docs.map((d) => d.data() as UserProfile).filter((u) => u.uid !== user.uid)))
      .catch(() => undefined);

    const u1 = onSnapshot(
      query(collection(db, 'directMessages'), orderBy('createdAt', 'desc'), limit(120)),
      (s) => setMessages(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<DirectMessage, 'id'>) })).reverse()),
      () => undefined
    );
    const u2 = onSnapshot(
      query(collection(db, 'friendRequests'), limit(80)),
      (s) => setRequests(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FriendRequest, 'id'>) }))),
      () => undefined
    );
    return () => {
      u1();
      u2();
    };
  }, [user]);

  if (!user) return null;

  const activeThreadId = selectedPeer ? makeThreadId(user.uid, selectedPeer.uid) : '';
  const threadMsgs = messages.filter(
    (m) =>
      m.threadId === activeThreadId &&
      (!search.trim() || m.text.toLowerCase().includes(search.trim().toLowerCase()))
  );

  const incomingReqs = requests.filter((r) => r.toUid === user.uid && r.status === 'pending');

  const handleSendDm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPeer || (!text.trim() && !mediaUrl.trim())) return;
    const cleanMedia = sanitizeUrl(mediaUrl);
    await setDoc(doc(db, 'directMessages', makeSafeId('dm')), {
      threadId: activeThreadId,
      senderUid: user.uid,
      senderName: profile?.displayName || user.displayName || 'Player',
      recipientUid: selectedPeer.uid,
      recipientName: selectedPeer.displayName,
      text: clampStr(text, 1000),
      ...(cleanMedia ? { mediaUrls: [cleanMedia], mediaType: 'image' } : {}),
      createdAt: new Date().toISOString(),
    });
    setText('');
    setMediaUrl('');
  };

  const handleFriendReq = async (peer: UserProfile) => {
    const now = new Date().toISOString();
    await setDoc(doc(db, 'friendRequests', makeSafeId('freq')), {
      fromUid: user.uid,
      fromName: profile?.displayName || user.displayName || 'Player',
      toUid: peer.uid,
      toName: peer.displayName,
      kind: 'friend',
      status: 'pending',
      createdAt: now,
      updatedAt: now,
    });
  };

  const handleRespondReq = async (req: FriendRequest, status: FriendRequest['status']) => {
    await updateDoc(doc(db, 'friendRequests', req.id), { status, updatedAt: new Date().toISOString() });
  };

  return (
    <div className="grid grid-cols-1 md:grid-cols-12 gap-4 text-xs">
      <div className="md:col-span-4 rounded-xl border border-white/10 bg-[#0b0a12] p-3 space-y-3">
        <div className="font-bold text-white flex items-center gap-1.5">
          <MessageSquare className="w-4 h-4 text-purple-300" /> Direct Messages
        </div>
        {incomingReqs.length > 0 && (
          <div className="space-y-1.5 border-b border-white/10 pb-2.5">
            <div className="text-[10px] font-semibold uppercase text-amber-300">Pending Requests ({incomingReqs.length})</div>
            {incomingReqs.map((r) => (
              <div key={r.id} className="flex items-center justify-between gap-2 rounded-lg bg-amber-500/10 p-2">
                <span className="text-white truncate">{r.fromName}</span>
                <div className="flex gap-1">
                  <button type="button" onClick={() => void handleRespondReq(r, 'accepted')} className="rounded bg-emerald-600 p-1 text-white cursor-pointer"><Check className="w-3 h-3" /></button>
                  <button type="button" onClick={() => void handleRespondReq(r, 'rejected')} className="rounded bg-red-600 p-1 text-white cursor-pointer"><X className="w-3 h-3" /></button>
                </div>
              </div>
            ))}
          </div>
        )}
        <div className="max-h-72 overflow-y-auto space-y-1">
          {users.map((u) => (
            <div key={u.uid} className={`flex items-center justify-between rounded-lg px-2.5 py-2 ${selectedPeer?.uid === u.uid ? 'bg-purple-600/25 border border-purple-500/40' : 'hover:bg-white/5'}`}>
              <button type="button" onClick={() => setSelectedPeer(u)} className="text-left flex-1 min-w-0 cursor-pointer">
                <div className="font-semibold text-white truncate">{u.displayName}</div>
                <div className="text-[10px] text-zinc-400">@{u.username}</div>
              </button>
              <button type="button" title="Send Friend Request" onClick={() => void handleFriendReq(u)} className="p-1 text-purple-300 hover:text-purple-100 cursor-pointer">
                <UserPlus className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      </div>

      <div className="md:col-span-8 rounded-xl border border-white/10 bg-[#0b0a12] p-4 flex flex-col justify-between min-h-[360px]">
        {!selectedPeer ? (
          <p className="m-auto text-zinc-400">Select a player on the left to start a 1-on-1 conversation.</p>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2.5">
              <div>
                <div className="font-bold text-white">{selectedPeer.displayName}</div>
                <div className="text-[10px] text-zinc-400">@{selectedPeer.username} · {selectedPeer.playerCode || 'NAMO Player'}</div>
              </div>
              <div className="relative">
                <Search className="w-3 h-3 text-zinc-400 absolute left-2 top-2" />
                <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search chat..." className="rounded-lg border border-white/10 bg-[#12101d] pl-7 pr-2 py-1 text-[11px] text-white" />
              </div>
            </div>

            <div className="flex-1 max-h-64 overflow-y-auto py-3 space-y-2">
              {threadMsgs.map((m) => (
                <div key={m.id} className={`flex ${m.senderUid === user.uid ? 'justify-end' : 'justify-start'}`}>
                  <div className={`max-w-[80%] rounded-xl px-3 py-2 ${m.senderUid === user.uid ? 'bg-purple-600/30 border border-purple-500/40' : 'bg-white/5 border border-white/10'}`}>
                    <div className="flex items-center justify-between gap-3 text-[10px] text-zinc-400">
                      <span>{m.senderName}</span>
                      <div className="flex items-center gap-1.5">
                        <span>{formatDateTime(m.createdAt)}</span>
                        {(isAdmin || m.senderUid === user.uid) && (
                          <button type="button" onClick={() => void deleteDoc(doc(db, 'directMessages', m.id))} className="text-red-400 cursor-pointer"><Trash2 className="w-3 h-3" /></button>
                        )}
                      </div>
                    </div>
                    {m.text && <p className="mt-1 text-white whitespace-pre-wrap">{m.text}</p>}
                    {m.mediaUrls?.map((url, idx) => (
                      <img key={idx} src={url} alt="attachment" className="mt-2 max-h-40 rounded-lg border border-white/10" referrerPolicy="no-referrer" />
                    ))}
                  </div>
                </div>
              ))}
            </div>

            <form onSubmit={handleSendDm} className="space-y-2 border-t border-white/10 pt-2.5">
              <div className="flex items-center gap-2">
                <ImageIcon className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                <input value={mediaUrl} onChange={(e) => setMediaUrl(e.target.value)} placeholder="Optional image URL preview..." className="flex-1 rounded-lg border border-white/10 bg-[#12101d] px-2.5 py-1.5 text-[11px] text-white" />
              </div>
              <div className="flex gap-2">
                <input value={text} onChange={(e) => setText(e.target.value)} placeholder={`Message ${selectedPeer.displayName}...`} className="flex-1 rounded-lg border border-white/15 bg-[#12101d] px-3 py-2 text-white" />
                <button type="submit" className="inline-flex items-center gap-1 rounded-lg bg-purple-600 px-3.5 py-2 font-semibold text-white cursor-pointer">
                  <Send className="w-3.5 h-3.5" /> Send
                </button>
              </div>
            </form>
          </>
        )}
      </div>
    </div>
  );
};
