import React, { useEffect, useState } from 'react';
import { collection, doc, limit, onSnapshot, query, setDoc, where } from 'firebase/firestore';
import { Check, CheckCircle2, Crown, Mail, Shield, X } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { ADMIN_EMAIL, db, handleFirestoreError, OperationType } from '../lib/firebase';
import { clampStr, formatDateTime, makeSafeId } from '../lib/validation';
import { PremiumBadge } from './PremiumBadge';
import { PREMIUM_INQUIRY_EMAIL, type PremiumRequest } from '../types';

export const PremiumPage: React.FC = () => {
  const { user, profile, privateInfo, branding, openAuthModal } = useAuth();
  const [modalOpen, setModalOpen] = useState(false);
  const [teamName, setTeamName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [note, setNote] = useState('');
  const [myRequests, setMyRequests] = useState<PremiumRequest[]>([]);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    setTeamName((prev) => prev || profile?.primaryTeamName || '');
    setContactEmail((prev) => prev || user?.email || '');
  }, [profile?.primaryTeamName, user?.email]);

  useEffect(() => {
    if (!user) {
      setMyRequests([]);
      return;
    }
    const q = query(
      collection(db, 'premiumRequests'),
      where('userId', '==', user.uid),
      limit(10)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        setMyRequests(
          snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<PremiumRequest, 'id'>) }))
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        );
      },
      (err) => console.warn('Premium requests listener:', err.message)
    );
    return unsub;
  }, [user]);

  const handleRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setFeedback('');
    if (!user) {
      openAuthModal();
      return;
    }
    if (!user.emailVerified) {
      setError('Please verify your email address before submitting a membership inquiry.');
      return;
    }
    setBusy(true);
    const id = makeSafeId('prem');
    const now = new Date().toISOString();
    try {
      await setDoc(doc(db, 'premiumRequests', id), {
        userId: user.uid,
        userName: clampStr(profile?.displayName || user.displayName || 'Player', 80),
        ...(teamName.trim() ? { teamName: clampStr(teamName, 80) } : {}),
        ...(contactEmail.trim() ? { contactEmail: clampStr(contactEmail, 160) } : {}),
        planName: 'NAMO Premium',
        priceInr: 199,
        status: 'pending_verification',
        note: clampStr(note, 400),
        createdAt: now,
        updatedAt: now,
      });
      setNote('');
      setFeedback(`Inquiry sent! You can also email ${PREMIUM_INQUIRY_EMAIL} directly for faster coordination.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `premiumRequests/${id}`);
    } finally {
      setBusy(false);
    }
  };

  const mailtoHref = `mailto:${PREMIUM_INQUIRY_EMAIL}?subject=${encodeURIComponent(
    'NAMO Premium Membership Inquiry (₹199/month)'
  )}&body=${encodeURIComponent(
    `Hello NAMO ORG Premium Team,\n\nPlayer Name: ${profile?.displayName || user?.displayName || ''}\nTeam Name: ${teamName}\nAccount Email: ${contactEmail || user?.email || ''}\nMessage: ${note || 'I would like to activate NAMO Premium (₹199/month).'}\n`
  )}`;

  return (
    <div className="space-y-8 pb-16 max-w-4xl">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-6">
        <div>
          <h1 className="text-3xl font-bold text-white tracking-tight">NAMO Premium</h1>
          <p className="mt-1.5 text-sm text-zinc-400">
            Membership benefits structured transparently alongside official tournament standings.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-2 rounded-lg bg-purple-600 px-5 py-2.5 text-sm font-bold tracking-wide text-white hover:bg-purple-500 transition-colors cursor-pointer"
        >
          <Crown className="w-4 h-4" />
          BUY NAMO PREMIUM
        </button>
      </div>

      {/* Membership Plan Overview */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-stretch">
        <div className="md:col-span-7 rounded-xl border border-purple-500/35 bg-[#120f1c] p-6 sm:p-8 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2.5 text-purple-300 text-sm font-medium">
              <Crown className="w-5 h-5" />
              <span>Monthly Membership</span>
            </div>
            <div className="mt-4 flex items-baseline gap-2">
              <span className="font-mono text-4xl font-bold text-white tabular-nums">₹199</span>
              <span className="text-sm text-zinc-400">/ month</span>
            </div>

            <ul className="mt-6 space-y-3 text-sm text-zinc-200">
              <li className="flex items-start gap-2.5">
                <Check className="w-4 h-4 text-purple-400 shrink-0 mt-0.5" />
                <span>+3 separate leaderboard bonus points per eligible match.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Check className="w-4 h-4 text-purple-400 shrink-0 mt-0.5" />
                <span>1 free daily scrim slot for the following month.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Check className="w-4 h-4 text-purple-400 shrink-0 mt-0.5" />
                <span>Official competitive points remain strictly separate for fair rankings.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Check className="w-4 h-4 text-purple-400 shrink-0 mt-0.5" />
                <span className="inline-flex items-center gap-1.5 flex-wrap">
                  Special verified <PremiumBadge /> Crown badge beside your username across chat, teams & profile.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <Check className="w-4 h-4 text-purple-400 shrink-0 mt-0.5" />
                <span>Priority slot requests on full events + direct Founder & Premium contact access.</span>
              </li>
            </ul>
          </div>

          <div className="mt-7 space-y-3">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => setModalOpen(true)}
                className="rounded-lg bg-purple-600 px-5 py-2.5 text-xs font-bold tracking-wide text-white hover:bg-purple-500 cursor-pointer"
              >
                BUY NAMO PREMIUM
              </button>
              <a
                href={mailtoHref}
                className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-white/5 px-4 py-2.5 text-xs font-medium text-white hover:bg-white/10"
              >
                <Mail className="w-3.5 h-3.5 text-purple-300" />
                Email {PREMIUM_INQUIRY_EMAIL}
              </a>
            </div>
            <div className="rounded-lg border border-white/10 bg-[#09090d] p-4 flex items-start gap-2.5 text-xs text-zinc-300">
              <Shield className="w-4 h-4 text-purple-400 shrink-0 mt-0.5" />
              <span>
                No payment QR code or automated payment checkout is active. Contact our designated email (<span className="font-mono text-purple-300">{PREMIUM_INQUIRY_EMAIL}</span>) or send your team details below for manual activation.
              </span>
            </div>
          </div>
        </div>

        {/* Status + Quick Contact Card */}
        <div className="md:col-span-5 space-y-5">
          <div className="rounded-xl border border-white/10 bg-[#100f17] p-6">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-white">Your Membership Status</h2>
              {profile?.isPremium && <PremiumBadge />}
            </div>
            {user && (
              <div className="mt-2 inline-flex items-center gap-1.5 text-xs text-zinc-300">
                <span>@{profile?.username || user.displayName || 'player'}</span>
                {profile?.isPremium && <PremiumBadge compact />}
              </div>
            )}
            <div className="mt-3 space-y-2 text-xs text-zinc-300">
              <div className="flex justify-between">
                <span className="text-zinc-400">Status</span>
                <span className="font-medium capitalize text-white">
                  {(privateInfo?.membershipStatus || 'none').replace(/_/g, ' ')}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-400">Verified</span>
                <span className="text-white">{privateInfo?.paymentVerified ? 'Yes' : 'No'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-400">Free Scrim Slot</span>
                <span className="text-white">{privateInfo?.freeScrimSlotAvailable ? 'Available' : 'None'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-400">Expiry Date</span>
                <span className="font-mono text-white">
                  {privateInfo?.membershipExpiry || '—'}
                </span>
              </div>
            </div>
          </div>

          {profile?.isPremium && (
            <div className="rounded-xl border border-amber-400/45 bg-gradient-to-br from-amber-500/15 via-purple-950/35 to-[#100f17] p-6 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-300">
                <Crown className="w-4 h-4" />
                Direct Founder & Premium Contact
              </div>
              <p className="text-xs text-zinc-200 leading-relaxed">
                As a verified NAMO Premium Family member, you have direct contact access to our Founder & Premium team:
              </p>
              <div className="space-y-1.5 text-xs font-mono">
                <a href={`mailto:${ADMIN_EMAIL}`} className="block rounded-lg border border-amber-400/30 bg-black/35 px-3 py-2 text-amber-200 hover:bg-black/50 break-all">
                  Founder: {ADMIN_EMAIL}
                </a>
                <a href={`mailto:${PREMIUM_INQUIRY_EMAIL}`} className="block rounded-lg border border-purple-400/30 bg-black/35 px-3 py-2 text-purple-200 hover:bg-black/50 break-all">
                  Premium: {PREMIUM_INQUIRY_EMAIL}
                </a>
                {branding.contactPhone && branding.contactPhone.toLowerCase() !== 'coming soon' && (
                  <div className="rounded-lg border border-white/10 bg-black/35 px-3 py-2 text-zinc-200">
                    Phone / WhatsApp: {branding.contactPhone}
                  </div>
                )}
              </div>
            </div>
          )}

          <div className="rounded-xl border border-white/10 bg-[#100f17] p-6 space-y-3">
            <h2 className="text-sm font-semibold text-white">Designated Premium Contact</h2>
            <p className="text-xs text-zinc-400 leading-relaxed">
              Send your team name, registered email, and membership inquiry to our premium coordinator:
            </p>
            <div className="rounded-lg border border-purple-500/30 bg-[#09090d] px-3 py-2 text-xs font-mono text-purple-200 break-all">
              {PREMIUM_INQUIRY_EMAIL}
            </div>
            <a
              href={mailtoHref}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-purple-500/40 bg-purple-600/20 py-2 text-xs font-semibold text-purple-200 hover:bg-purple-600/30"
            >
              <Mail className="w-3.5 h-3.5" />
              Contact Premium Email
            </a>
          </div>
        </div>
      </div>

      {myRequests.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-base font-semibold text-white">Your Membership Inquiries</h2>
          <div className="overflow-x-auto rounded-xl border border-white/10 bg-[#100f17]">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-white/10 text-left text-xs text-zinc-400">
                  <th className="px-4 py-3 font-medium">Team</th>
                  <th className="px-4 py-3 font-medium">Plan</th>
                  <th className="px-4 py-3 font-medium">Price</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Submitted</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {myRequests.map((r) => (
                  <tr key={r.id}>
                    <td className="px-4 py-3 text-zinc-200">{r.teamName || '—'}</td>
                    <td className="px-4 py-3 text-white">{r.planName}</td>
                    <td className="px-4 py-3 font-mono tabular-nums text-zinc-300">₹{r.priceInr}</td>
                    <td className="px-4 py-3 capitalize text-purple-300">{r.status.replace(/_/g, ' ')}</td>
                    <td className="px-4 py-3 text-xs text-zinc-400">{formatDateTime(r.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* BUY NAMO PREMIUM Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-purple-500/35 bg-[#110e1a] p-6 sm:p-7 space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="inline-flex items-center gap-1.5 text-xs font-medium text-purple-300">
                  <Crown className="w-4 h-4" />
                  Monthly Plan — ₹199 / month
                </div>
                <h2 className="mt-1 text-xl font-bold text-white">BUY NAMO PREMIUM</h2>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1.5 text-zinc-400 hover:bg-white/10 hover:text-white cursor-pointer"
                aria-label="Close premium inquiry dialog"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="rounded-xl border border-white/10 bg-[#09090d] p-4 space-y-2 text-xs text-zinc-200">
              <div className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-purple-400" /> +3 separate leaderboard bonus points per eligible match</div>
              <div className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-purple-400" /> 1 free daily scrim slot for the following month</div>
              <div className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-purple-400" /> Transparent verification & expiry tracking</div>
            </div>

            <form onSubmit={handleRequest} className="space-y-3.5">
              <div>
                <label className="block text-xs text-zinc-400 mb-1">Team / Squad Name</label>
                <input
                  type="text"
                  maxLength={80}
                  value={teamName}
                  onChange={(e) => setTeamName(e.target.value)}
                  placeholder="Enter your squad name"
                  className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white focus:border-purple-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs text-zinc-400 mb-1">Contact Email</label>
                <input
                  type="email"
                  maxLength={160}
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white focus:border-purple-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs text-zinc-400 mb-1">Membership Inquiry Details</label>
                <textarea
                  rows={3}
                  maxLength={400}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Share your game, squad IDs, or preferred start month..."
                  className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-xs text-white focus:border-purple-500 focus:outline-none"
                />
              </div>

              {error && <div className="text-xs text-red-300">{error}</div>}
              {feedback && (
                <div className="flex items-start gap-2 text-xs text-emerald-300">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{feedback}</span>
                </div>
              )}

              <div className="flex flex-wrap gap-2.5 pt-1">
                <button
                  type="submit"
                  disabled={busy}
                  className="flex-1 rounded-lg bg-purple-600 py-2.5 text-xs font-semibold text-white hover:bg-purple-500 disabled:opacity-50 cursor-pointer"
                >
                  {busy ? 'Sending Inquiry...' : 'Submit Inquiry'}
                </button>
                <a
                  href={mailtoHref}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-4 py-2.5 text-xs font-semibold text-white hover:bg-white/10"
                >
                  <Mail className="w-3.5 h-3.5" />
                  Contact Email
                </a>
              </div>
            </form>

            <p className="text-[11px] text-zinc-500 text-center">
              Inquiries go to <span className="font-mono text-zinc-300">{PREMIUM_INQUIRY_EMAIL}</span>. Manual verification only — no QR or auto payment.
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
