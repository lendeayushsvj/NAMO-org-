import React, { useEffect, useState } from 'react';
import { collection, doc, limit, onSnapshot, orderBy, query, setDoc } from 'firebase/firestore';
import { BellRing, ExternalLink, Megaphone } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { db } from '../lib/firebase';
import { clampStr, formatDateTime, makeSafeId } from '../lib/validation';
import type { UpdateAnnouncement } from '../types';

export const UpdatesAndBookings: React.FC = () => {
  const { user } = useAuth();
  const [updates, setUpdates] = useState<UpdateAnnouncement[]>([]);
  const [subType, setSubType] = useState<'email' | 'whatsapp'>('email');
  const [subVal, setSubVal] = useState('');
  const [subMsg, setSubMsg] = useState('');
  const [subErr, setSubErr] = useState('');

  useEffect(() => {
    const unsub = onSnapshot(
      query(collection(db, 'updateCenter'), orderBy('createdAt', 'desc'), limit(40)),
      (snap) => setUpdates(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<UpdateAnnouncement, 'id'>) })).filter((u) => u.published)),
      () => undefined
    );
    return unsub;
  }, []);

  const handleSubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = subVal.trim();
    if (!cleaned || cleaned.length < 5) {
      setSubErr('Enter a valid email address or WhatsApp number.');
      return;
    }
    setSubErr('');
    try {
      await setDoc(doc(db, 'notificationSubs', makeSafeId('sub')), {
        contactType: subType,
        contactValue: clampStr(cleaned, 120),
        userId: user?.uid || '',
        createdAt: new Date().toISOString(),
      });
      setSubVal('');
      setSubMsg('Subscribed! Automated external WhatsApp/email broadcasts activate once official provider API keys are connected.');
    } catch (error) {
      setSubErr(error instanceof Error ? error.message : 'Subscription failed.');
    }
  };

  return (
    <div className="pb-16 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <Megaphone className="w-6 h-6 text-purple-300" /> Announcements &amp; Update Center
          </h1>
          <p className="text-xs text-zinc-400 mt-1">Official NAMO ORG releases, tournament news, feature updates, and maintenance notices.</p>
        </div>
      </div>

      {/* Public Subscription Box */}
      <form onSubmit={handleSubscribe} className="rounded-xl border border-purple-500/30 bg-[#100f17] p-5 space-y-3">
        <div className="flex items-center gap-2 text-sm font-bold text-white">
          <BellRing className="w-4 h-4 text-purple-300" /> Get Official Updates
        </div>
        <p className="text-xs text-zinc-400">Subscribe with your email or WhatsApp number to be saved for official tournament alert lists.</p>
        <div className="flex flex-wrap gap-2 text-xs">
          <select value={subType} onChange={(e) => setSubType(e.target.value as 'email' | 'whatsapp')} className="rounded-lg border border-white/15 bg-[#0a0910] px-3 py-2 text-white">
            <option value="email">Email</option>
            <option value="whatsapp">WhatsApp</option>
          </select>
          <input
            value={subVal}
            onChange={(e) => setSubVal(e.target.value)}
            placeholder={subType === 'email' ? 'you@example.com' : '+91 9876543210'}
            className="flex-1 min-w-[200px] rounded-lg border border-white/15 bg-[#0a0910] px-3 py-2 text-white"
          />
          <button type="submit" className="rounded-lg bg-purple-600 px-4 py-2 font-semibold text-white cursor-pointer">
            Subscribe
          </button>
        </div>
        {subMsg && <p className="text-xs text-emerald-300">{subMsg}</p>}
        {subErr && <p className="text-xs text-red-300">{subErr}</p>}
      </form>

      {/* Public Updates History */}
      <div className="space-y-4">
        {updates.length === 0 ? (
          <div className="rounded-xl border border-white/10 bg-[#100f17] p-10 text-center text-xs text-zinc-400">
            No announcements published yet.
          </div>
        ) : (
          updates.map((u) => (
            <article key={u.id} className="rounded-xl border border-white/10 bg-[#100f17] overflow-hidden">
              {u.mediaUrl && (
                u.mediaType === 'video' ? (
                  <video src={u.mediaUrl} controls className="w-full max-h-72 object-cover bg-black" />
                ) : (
                  <img src={u.mediaUrl} alt={u.title} className="w-full max-h-72 object-cover bg-black" referrerPolicy="no-referrer" />
                )
              )}
              <div className="p-5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <span className="rounded bg-purple-500/20 px-2 py-0.5 font-semibold uppercase text-purple-200">{u.category}</span>
                  <span className="text-zinc-500">{formatDateTime(u.createdAt)}</span>
                </div>
                <h2 className="text-lg font-bold text-white">{u.title}</h2>
                <p className="text-xs text-zinc-300 whitespace-pre-wrap leading-relaxed">{u.description}</p>
                {u.linkUrl && (
                  <a href={u.linkUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs font-semibold text-purple-300 hover:text-purple-200 pt-1">
                    Read More <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>
            </article>
          ))
        )}
      </div>
    </div>
  );
};
