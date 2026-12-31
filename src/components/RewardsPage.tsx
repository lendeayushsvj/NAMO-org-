import React, { useEffect, useState } from 'react';
import {
  collection,
  doc,
  getDocs,
  limit,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  CheckCircle2,
  Copy,
  Gift,
  Share2,
  Trophy,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { DEFAULT_DAILY_TASKS } from '../lib/siteDefaults';
import { clampStr, compressImageToDataUrl, formatDateTime, makeSafeId } from '../lib/validation';
import type { DailyTask, ReferralRecord, TaskClaim } from '../types';

function makeReferralCode(uid: string): string {
  return `NAMO-${uid.replace(/[^a-zA-Z0-9]/g, '').slice(0, 6).toUpperCase()}`;
}

export const RewardsPage: React.FC = () => {
  const { user, profile, openAuthModal, refreshUserDocs } = useAuth();
  const [tasks, setTasks] = useState<DailyTask[]>([]);
  const [myClaims, setMyClaims] = useState<TaskClaim[]>([]);
  const [myReferrals, setMyReferrals] = useState<ReferralRecord[]>([]);
  const [referralInput, setReferralInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  // Proof Modal
  const [claimTask, setClaimTask] = useState<DailyTask | null>(null);
  const [ticketRef, setTicketRef] = useState('');
  const [proofNote, setProofNote] = useState('');
  const [proofUrl, setProofUrl] = useState('');
  const [createTicketAlso, setCreateTicketAlso] = useState(true);

  const todayIso = new Date().toISOString().slice(0, 10);
  const myRefCode = profile?.referralCode || (user ? makeReferralCode(user.uid) : '');
  const alreadyClaimedToday = profile?.lastDailyClaimDate === todayIso;

  useEffect(() => {
    const unsub = onSnapshot(
      query(collection(db, 'dailyTasks'), limit(30)),
      (snap) => {
        if (snap.empty) {
          setTasks(
            DEFAULT_DAILY_TASKS.map((t) => ({ ...t, createdAt: '', updatedAt: '' }))
          );
        } else {
          setTasks(
            snap.docs
              .map((d) => ({ id: d.id, ...(d.data() as Omit<DailyTask, 'id'>) }))
              .filter((t) => t.active)
          );
        }
      },
      (err) => console.warn('Daily tasks listener:', err.message)
    );
    return unsub;
  }, []);

  useEffect(() => {
    if (!user) {
      setMyClaims([]);
      setMyReferrals([]);
      return;
    }
    const u1 = onSnapshot(
      query(collection(db, 'taskClaims'), where('userId', '==', user.uid), limit(40)),
      (snap) => {
        setMyClaims(
          snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<TaskClaim, 'id'>) }))
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        );
      },
      (err) => console.warn('Task claims listener:', err.message)
    );
    const u2 = onSnapshot(
      query(collection(db, 'referrals'), where('referrerUid', '==', user.uid), limit(40)),
      (snap) => {
        setMyReferrals(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ReferralRecord, 'id'>) }))
        );
      },
      (err) => console.warn('Referrals listener:', err.message)
    );
    return () => {
      u1();
      u2();
    };
  }, [user]);

  const handleDailyClaim = async () => {
    setError('');
    setFeedback('');
    if (!user) {
      openAuthModal();
      return;
    }
    if (!user.emailVerified) {
      setError('Please verify your email address before claiming daily rewards.');
      return;
    }
    if (alreadyClaimedToday) return;
    setBusy(true);
    const nextStreak = (profile?.dailyStreak || 0) + 1;
    const rewardPts = Math.min(50, 10 + Math.min(nextStreak, 7) * 5);
    const claimId = `${user.uid}_${todayIso}`;
    const now = new Date().toISOString();
    try {
      await setDoc(doc(db, 'dailyClaims', claimId), {
        userId: user.uid,
        claimDate: todayIso,
        rewardPoints: rewardPts,
        streakDay: nextStreak,
        createdAt: now,
      });
      await updateDoc(doc(db, 'users', user.uid), {
        lastDailyClaimDate: todayIso,
        dailyStreak: nextStreak,
        referralCode: myRefCode,
        updatedAt: now,
      });
      await refreshUserDocs();
      setFeedback(`Daily Claim Box opened! Streak Day #${nextStreak} (+${rewardPts} pts logged for verification).`);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `dailyClaims/${claimId}`);
    } finally {
      setBusy(false);
    }
  };

  const handleCopyCode = async () => {
    if (!myRefCode) return;
    try {
      await navigator.clipboard.writeText(myRefCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleApplyReferral = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setFeedback('');
    if (!user) {
      openAuthModal();
      return;
    }
    if (!user.emailVerified) {
      setError('Verify your email to apply a referral code.');
      return;
    }
    const clean = referralInput.trim().toUpperCase();
    if (clean.length < 4) {
      setError('Enter a valid referral code (e.g., NAMO-XXXXXX).');
      return;
    }
    if (clean === myRefCode) {
      setError('You cannot use your own referral code.');
      return;
    }
    if (profile?.referredByCode) {
      setError('You have already redeemed a referral code.');
      return;
    }
    setBusy(true);
    const now = new Date().toISOString();
    try {
      // Check if an existing user doc matches this referralCode
      const qSnap = await getDocs(
        query(collection(db, 'users'), where('referralCode', '==', clean), limit(1))
      );
      const referrerUid = !qSnap.empty ? qSnap.docs[0].id : `code_${clean.replace(/[^A-Z0-9]/g, '')}`;
      if (referrerUid === user.uid) {
        setError('You cannot refer yourself.');
        setBusy(false);
        return;
      }
      await setDoc(doc(db, 'referrals', user.uid), {
        referrerUid,
        referrerCode: clampStr(clean, 24),
        referredUid: user.uid,
        referredName: clampStr(profile?.displayName || user.displayName || 'Player', 80),
        bonusPoints: 50,
        createdAt: now,
      });
      await updateDoc(doc(db, 'users', user.uid), {
        referredByCode: clampStr(clean, 24),
        referralCode: myRefCode,
        updatedAt: now,
      });
      await refreshUserDocs();
      setReferralInput('');
      setFeedback(`Referral code "${clean}" applied! Bonus points (+50) recorded for Admin verification.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Referral code could not be redeemed (may already be used).');
    } finally {
      setBusy(false);
    }
  };

  const handleProofUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const url = await compressImageToDataUrl(file, 640, 120000);
      setProofUrl(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Screenshot upload failed.');
    }
  };

  const handleSubmitClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!claimTask || !user) return;
    setError('');
    setFeedback('');
    if (!user.emailVerified) {
      setError('Verify your email address before submitting task proof.');
      return;
    }
    setBusy(true);
    const id = makeSafeId('claim');
    const now = new Date().toISOString();
    let createdTicketId = ticketRef.trim();
    try {
      if (createTicketAlso) {
        const tId = makeSafeId('tkt');
        createdTicketId = tId;
        await setDoc(doc(db, 'supportTickets', tId), {
          userId: user.uid,
          userName: clampStr(profile?.displayName || user.displayName || 'Player', 80),
          subject: clampStr(`Task Proof: ${claimTask.title}`, 120),
          category: 'scrims',
          status: 'open',
          lastMessage: clampStr(proofNote || 'Submitted lobby proof for reward points.', 200),
          unreadByAdmin: true,
          unreadByUser: false,
          createdAt: now,
          updatedAt: now,
        });
        await setDoc(doc(db, 'supportTickets', tId, 'messages', makeSafeId('msg')), {
          senderUid: user.uid,
          senderName: clampStr(profile?.displayName || user.displayName || 'Player', 80),
          senderRole: 'user',
          text: clampStr(
            `Task Claim: ${claimTask.title} (+${claimTask.rewardPoints} pts)\nNote: ${proofNote || 'Completed task lobbies.'}`,
            1500
          ),
          ...(proofUrl ? { screenshotUrl: proofUrl } : {}),
          createdAt: now,
        });
      }

      await setDoc(doc(db, 'taskClaims', id), {
        taskId: claimTask.id,
        taskTitle: clampStr(claimTask.title, 120),
        userId: user.uid,
        userName: clampStr(profile?.displayName || user.displayName || 'Player', 80),
        ...(profile?.primaryTeamName ? { teamName: clampStr(profile.primaryTeamName, 80) } : {}),
        ...(createdTicketId ? { ticketRef: clampStr(createdTicketId, 128) } : {}),
        ...(proofUrl ? { proofUrl } : {}),
        ...(proofNote.trim() ? { proofNote: clampStr(proofNote, 600) } : {}),
        rewardPoints: claimTask.rewardPoints,
        status: 'pending',
        createdAt: now,
        updatedAt: now,
      });

      setClaimTask(null);
      setTicketRef('');
      setProofNote('');
      setProofUrl('');
      setFeedback(
        createTicketAlso
          ? 'Proof submitted & linked Support Ticket created! Once Admin verifies, points will be added to your account.'
          : 'Proof submitted! Once Admin approves, points will be credited to your account.'
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `taskClaims/${id}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-8 pb-16 max-w-5xl">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-6">
        <div>
          <h1 className="text-3xl font-bold text-white tracking-tight">Daily Tasks, Claim Box & Referrals</h1>
          <p className="mt-1.5 text-sm text-zinc-400">
            Claim daily rewards, complete lobbies with proof, invite friends with your referral code, and climb the leaderboard.
          </p>
        </div>
        {user && (
          <div className="rounded-xl border border-purple-500/35 bg-[#130f21] px-4 py-2.5 text-right">
            <div className="text-[11px] text-zinc-400">Your Reward Points</div>
            <div className="font-mono text-2xl font-bold text-purple-300 tabular-nums">
              {profile?.rewardPoints ?? 0} pts
            </div>
          </div>
        )}
      </div>

      {error && <div className="rounded-lg border border-red-500/35 bg-red-500/10 p-3.5 text-xs text-red-200">{error}</div>}
      {feedback && (
        <div className="flex items-start gap-2 rounded-lg border border-emerald-500/35 bg-emerald-500/10 p-3.5 text-xs text-emerald-200">
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{feedback}</span>
        </div>
      )}

      {/* Top Row: Daily Claim Box + Referral Code Box */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="rounded-xl border border-amber-400/35 bg-gradient-to-br from-amber-500/10 via-[#120f1c] to-[#09090d] p-6 flex flex-col justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-300">
              <Gift className="w-4 h-4" />
              Daily Claim Box
            </div>
            <h2 className="mt-2 text-xl font-bold text-white">
              {alreadyClaimedToday ? 'Claimed for Today!' : 'Open Today’s Reward Box'}
            </h2>
            <p className="mt-1 text-xs text-zinc-300 leading-relaxed">
              Check in every day to build your streak and earn bonus points toward top leaderboard standings.
            </p>
            <div className="mt-3 font-mono text-xs text-amber-200">
              Current Streak: <span className="font-bold text-white">{profile?.dailyStreak || 0} Day(s)</span>
            </div>
          </div>

          <button
            type="button"
            disabled={busy || (Boolean(user) && alreadyClaimedToday)}
            onClick={() => void handleDailyClaim()}
            className="w-full rounded-lg bg-amber-500 py-2.5 text-xs font-bold text-[#09090d] hover:bg-amber-400 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
          >
            {!user
              ? 'Sign In to Claim'
              : alreadyClaimedToday
                ? 'Come Back Tomorrow'
                : busy
                  ? 'Claiming...'
                  : 'Claim Daily Box Now'}
          </button>
        </div>

        <div className="rounded-xl border border-purple-500/35 bg-[#100f17] p-6 space-y-4">
          <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-purple-300">
            <Share2 className="w-4 h-4" />
            Invite & Referral Code
          </div>

          {user ? (
            <>
              <div className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#09090d] px-3.5 py-2.5">
                <div>
                  <div className="text-[10px] text-zinc-400 uppercase">Your Referral Code</div>
                  <div className="font-mono text-base font-bold text-white">{myRefCode}</div>
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopyCode()}
                  className="inline-flex items-center gap-1.5 rounded-md bg-purple-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-purple-500 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  {copied ? 'Copied!' : 'Copy'}
                </button>
              </div>
              <div className="text-xs text-zinc-400 flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-purple-400" />
                Total Friends Joined: <span className="font-mono text-white font-semibold">{myReferrals.length}</span>
              </div>
            </>
          ) : (
            <p className="text-xs text-zinc-400">Sign in to get your personal referral code and track invites.</p>
          )}

          {profile?.referredByCode ? (
            <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">
              Referral applied: <span className="font-mono font-bold">{profile.referredByCode}</span>
            </div>
          ) : (
            <form onSubmit={handleApplyReferral} className="flex items-center gap-2">
              <input
                type="text"
                value={referralInput}
                onChange={(e) => setReferralInput(e.target.value.toUpperCase())}
                placeholder="Enter friend's referral code"
                className="flex-1 rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-xs font-mono text-white focus:border-purple-500 focus:outline-none"
              />
              <button
                type="submit"
                disabled={busy}
                className="rounded-lg border border-purple-500/40 bg-purple-600/20 px-3.5 py-2 text-xs font-semibold text-purple-200 hover:bg-purple-600/30 cursor-pointer"
              >
                Apply
              </button>
            </form>
          )}
        </div>
      </div>

      {/* Daily & Lobby Tasks */}
      <section className="space-y-4">
        <h2 className="text-xl font-bold text-white flex items-center gap-2">
          <Trophy className="w-5 h-5 text-purple-400" />
          Daily & Lobby Tasks
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {tasks.map((task) => {
            const existingClaim = myClaims.find((c) => c.taskId === task.id);
            return (
              <div
                key={task.id}
                className="rounded-xl border border-white/10 bg-[#100f17] p-5 flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="uppercase tracking-wider font-semibold text-purple-300">
                      {task.category} · Target {task.targetCount}
                    </span>
                    <span className="font-mono font-bold text-amber-300">+{task.rewardPoints} pts</span>
                  </div>
                  <h3 className="mt-2 text-sm font-bold text-white">{task.title}</h3>
                  <p className="mt-1.5 text-xs text-zinc-400 leading-relaxed">{task.description}</p>
                </div>

                {existingClaim && (
                  <div className="text-[11px] rounded-md bg-[#09090d] border border-white/5 px-2.5 py-1.5 text-zinc-300">
                    Last Claim: <span className="capitalize font-semibold text-white">{existingClaim.status}</span>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => {
                    if (!user) {
                      openAuthModal();
                      return;
                    }
                    setClaimTask(task);
                  }}
                  className="w-full rounded-lg bg-purple-600 py-2 text-xs font-semibold text-white hover:bg-purple-500 cursor-pointer"
                >
                  Submit Proof & Claim Points
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* My Claims History */}
      {myClaims.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-base font-semibold text-white">My Task Claim History</h2>
          <div className="overflow-x-auto rounded-xl border border-white/10 bg-[#100f17]">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-white/10 text-left text-zinc-400">
                  <th className="p-3">Task</th>
                  <th className="p-3">Ticket Ref</th>
                  <th className="p-3">Points</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">Submitted</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {myClaims.map((c) => (
                  <tr key={c.id}>
                    <td className="p-3 font-medium text-white">{c.taskTitle}</td>
                    <td className="p-3 font-mono text-zinc-400">{c.ticketRef || '—'}</td>
                    <td className="p-3 font-mono text-amber-300">+{c.rewardPoints}</td>
                    <td className="p-3 capitalize font-semibold text-purple-300">{c.status}</td>
                    <td className="p-3 text-zinc-500">{formatDateTime(c.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Submit Proof Modal */}
      {claimTask && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-purple-500/35 bg-[#11101a] p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                  +{claimTask.rewardPoints} Reward Points
                </div>
                <h3 className="text-lg font-bold text-white mt-0.5">{claimTask.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => setClaimTask(null)}
                className="p-1 text-zinc-400 hover:text-white cursor-pointer"
                aria-label="Close claim dialog"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitClaim} className="space-y-3 text-xs">
              <div>
                <label className="text-zinc-400 block mb-1">Match / Lobby Details & Proof Note</label>
                <textarea
                  rows={3}
                  required
                  value={proofNote}
                  onChange={(e) => setProofNote(e.target.value)}
                  placeholder="Share which 3 lobbies you played, dates, and your squad IGNs..."
                  className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-white focus:border-purple-500 focus:outline-none"
                />
              </div>

              {!createTicketAlso && (
                <div>
                  <label className="text-zinc-400 block mb-1">Existing Support Ticket ID (Optional)</label>
                  <input
                    value={ticketRef}
                    onChange={(e) => setTicketRef(e.target.value)}
                    placeholder="tkt_..."
                    className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 font-mono text-white"
                  />
                </div>
              )}

              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-zinc-200 hover:bg-white/10 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  Upload Screenshot Proof
                  <input type="file" accept="image/*" onChange={handleProofUpload} className="hidden" />
                </label>
                {proofUrl && <span className="text-emerald-300">Screenshot attached</span>}
              </div>

              <label className="flex items-center gap-2 text-zinc-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={createTicketAlso}
                  onChange={(e) => setCreateTicketAlso(e.target.checked)}
                  className="accent-purple-500"
                />
                Also open a Support Ticket with this proof for faster Admin review
              </label>

              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-lg bg-purple-600 py-2.5 text-xs font-bold text-white hover:bg-purple-500 disabled:opacity-50 cursor-pointer"
              >
                {busy ? 'Submitting Proof...' : 'Submit Claim'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
