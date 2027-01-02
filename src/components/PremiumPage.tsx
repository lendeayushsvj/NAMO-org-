import React, { useEffect, useState } from 'react';
import {
  collection,
  doc,
  getDocs,
  limit,
  onSnapshot,
  query,
  runTransaction,
  setDoc,
  where,
} from 'firebase/firestore';
import {
  CalendarPlus,
  Check,
  Clock,
  Crown,
  Flame,
  Gift,
  Mail,
  ShieldCheck,
  Sparkles,
  Tag,
  Wallet,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { clampStr, formatDateTime, makeSafeId } from '../lib/validation';
import { PREMIUM_INQUIRY_EMAIL } from '../types';
import type {
  CouponDoc,
  ExtensionRequest,
  MembershipOffer,
  PremiumRequest,
  RedemptionOffer,
  RewardTransaction,
} from '../types';

const BENEFITS = [
  'Special Verified Crown Badge next to your username across leaderboards, chat & events',
  'Direct founder & priority support access for faster issue resolution',
  'Priority scrim & tournament slot requests when lobbies are full',
  'Bonus reward points tracking & monthly free scrim slot eligibility',
  'Dedicated renewal protection — unused days are preserved on every extension',
];

function computeRemaining(expiryIso?: string, nowMs = Date.now()) {
  if (!expiryIso) return null;
  const endMs = new Date(expiryIso).getTime();
  if (Number.isNaN(endMs)) return null;
  const diff = Math.max(0, endMs - nowMs);
  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
  const minutes = Math.floor((diff / (1000 * 60)) % 60);
  return { expired: endMs <= nowMs, days, hours, minutes, endMs };
}

export const PremiumPage: React.FC = () => {
  const { user, profile, privateInfo, premiumConfig, openAuthModal } = useAuth();

  const [nowMs, setNowMs] = useState(Date.now());
  const [selectedPlanId, setSelectedPlanId] = useState('');
  const [myRequests, setMyRequests] = useState<PremiumRequest[]>([]);
  const [myExtensions, setMyExtensions] = useState<ExtensionRequest[]>([]);
  const [redemptionOffers, setRedemptionOffers] = useState<RedemptionOffer[]>([]);
  const [membershipOffers, setMembershipOffers] = useState<MembershipOffer[]>([]);
  const [walletTxs, setWalletTxs] = useState<RewardTransaction[]>([]);

  // Purchase / Inquiry form
  const [showInquiry, setShowInquiry] = useState(false);
  const [teamName, setTeamName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [inquiryType, setInquiryType] = useState<'upgrade' | 'inquiry' | 'extension' | 'coupon'>('upgrade');
  const [note, setNote] = useState('');

  // Coupon state
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<CouponDoc | null>(null);
  const [couponMsg, setCouponMsg] = useState('');
  const [checkingCoupon, setCheckingCoupon] = useState(false);

  // Extension form
  const [extDays, setExtDays] = useState(30);
  const [extReason, setExtReason] = useState('');

  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Tick live countdown every minute
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 60000);
    return () => window.clearInterval(id);
  }, []);

  const plans =
    premiumConfig.customPlans && premiumConfig.customPlans.length > 0
      ? premiumConfig.customPlans
      : [
          {
            id: 'plan_monthly',
            name: 'Monthly Premium',
            durationDays: 30,
            priceInr: premiumConfig.monthlyPrice || 199,
            badge: 'Popular',
          },
        ];

  const activePlan = plans.find((p) => p.id === selectedPlanId) || plans[0];
  const basePrice =
    activePlan.id === 'plan_monthly'
      ? premiumConfig.monthlyPrice || activePlan.priceInr
      : activePlan.priceInr;
  const discountAmount = appliedCoupon
    ? Math.round((basePrice * appliedCoupon.discountPercent) / 100)
    : 0;
  const finalPrice = Math.max(0, basePrice - discountAmount);
  const supportEmail = premiumConfig.supportEmail || PREMIUM_INQUIRY_EMAIL;

  // Live public offers
  useEffect(() => {
    const unsubRed = onSnapshot(
      query(collection(db, 'redemptionOffers'), limit(20)),
      (snap) => {
        setRedemptionOffers(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<RedemptionOffer, 'id'>) }))
        );
      },
      () => {}
    );
    const unsubMem = onSnapshot(
      query(collection(db, 'membershipOffers'), limit(20)),
      (snap) => {
        setMembershipOffers(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MembershipOffer, 'id'>) }))
        );
      },
      () => {}
    );
    return () => {
      unsubRed();
      unsubMem();
    };
  }, []);

  // User-scoped history
  useEffect(() => {
    if (!user) {
      setMyRequests([]);
      setMyExtensions([]);
      setWalletTxs([]);
      return;
    }
    setContactEmail(user.email || '');
    const unsubReq = onSnapshot(
      query(collection(db, 'premiumRequests'), where('userId', '==', user.uid), limit(20)),
      (snap) => {
        setMyRequests(
          snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<PremiumRequest, 'id'>) }))
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        );
      },
      () => {}
    );
    const unsubExt = onSnapshot(
      query(collection(db, 'extensionRequests'), where('userId', '==', user.uid), limit(15)),
      (snap) => {
        setMyExtensions(
          snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<ExtensionRequest, 'id'>) }))
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        );
      },
      () => {}
    );
    const unsubTx = onSnapshot(
      query(collection(db, 'rewardTransactions'), where('userId', '==', user.uid), limit(30)),
      (snap) => {
        setWalletTxs(
          snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<RewardTransaction, 'id'>) }))
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        );
      },
      () => {}
    );
    return () => {
      unsubReq();
      unsubExt();
      unsubTx();
    };
  }, [user]);

  const validateCoupon = async () => {
    setCouponMsg('');
    setAppliedCoupon(null);
    const code = couponInput.trim().toUpperCase();
    if (!code) return;
    if (!user) {
      openAuthModal();
      return;
    }
    setCheckingCoupon(true);
    try {
      const snap = await getDocs(
        query(collection(db, 'coupons'), where('active', '==', true), limit(50))
      );
      const foundDoc = snap.docs.find((d) => String(d.data().code).toUpperCase() === code);
      if (!foundDoc) {
        setCouponMsg('Coupon code is invalid or inactive.');
        return;
      }
      const coupon = { id: foundDoc.id, ...(foundDoc.data() as Omit<CouponDoc, 'id'>) };
      const nowIso = new Date().toISOString();
      if (coupon.startDate && coupon.startDate > nowIso) {
        setCouponMsg('This coupon is not active yet.');
        return;
      }
      if (coupon.expiryDate && new Date(coupon.expiryDate).getTime() < Date.now()) {
        setCouponMsg('This coupon has expired.');
        return;
      }
      if (coupon.usedCount >= coupon.maxUses) {
        setCouponMsg('This coupon has reached its maximum global usage limit.');
        return;
      }
      if (basePrice < coupon.minPurchaseAmount) {
        setCouponMsg(`Minimum purchase of ₹${coupon.minPurchaseAmount} required for this coupon.`);
        return;
      }
      const redSnap = await getDocs(
        query(
          collection(db, 'couponRedemptions'),
          where('userId', '==', user.uid),
          limit(50)
        )
      );
      const myUses = redSnap.docs.filter((d) => d.data().couponId === coupon.id).length;
      if (myUses >= coupon.perUserLimit) {
        setCouponMsg(`You have already reached the per-user limit (${coupon.perUserLimit}) for ${coupon.code}.`);
        return;
      }
      setAppliedCoupon(coupon);
      setCouponMsg(`Coupon ${coupon.code} applied! You save ${coupon.discountPercent}% (₹${Math.round((basePrice * coupon.discountPercent) / 100)}).`);
    } catch (err) {
      setCouponMsg('Could not verify coupon right now. Please try again.');
      console.warn(err);
    } finally {
      setCheckingCoupon(false);
    }
  };

  const handleSubmitInquiry = async (e: React.FormEvent, offerOverride?: MembershipOffer) => {
    e.preventDefault();
    if (!user) {
      openAuthModal();
      return;
    }
    if (!user.emailVerified) {
      setErrorMsg('Please verify your email address before submitting a membership inquiry.');
      return;
    }
    setBusy(true);
    setErrorMsg('');
    setStatusMsg('');
    const id = makeSafeId('prem');
    const now = new Date().toISOString();
    const usePrice = offerOverride ? offerOverride.discountedPrice : finalPrice;
    const useOriginal = offerOverride ? offerOverride.originalPrice : basePrice;
    const usePlan = offerOverride ? `${offerOverride.title} (Limited Offer)` : activePlan.name;
    const useDuration = offerOverride ? offerOverride.durationDays : activePlan.durationDays;

    try {
      await runTransaction(db, async (tx) => {
        // Atomically claim limited offer slot if applicable
        if (offerOverride) {
          const offerRef = doc(db, 'membershipOffers', offerOverride.id);
          const offerSnap = await tx.get(offerRef);
          if (!offerSnap.exists()) throw new Error('Offer no longer exists.');
          const oData = offerSnap.data() as MembershipOffer;
          if (!oData.active) throw new Error('This offer is no longer active.');
          if (oData.expiryDate && new Date(oData.expiryDate).getTime() < Date.now()) {
            throw new Error('This offer has expired.');
          }
          if (oData.claimedCount >= oData.totalStock) {
            throw new Error('Sold out! No remaining slots in this limited offer.');
          }
          tx.update(offerRef, { claimedCount: oData.claimedCount + 1, updatedAt: now });
        }

        // Atomically increment coupon usage if applied (only for standard plan)
        if (!offerOverride && appliedCoupon) {
          const cRef = doc(db, 'coupons', appliedCoupon.id);
          const cSnap = await tx.get(cRef);
          if (!cSnap.exists()) throw new Error('Coupon no longer available.');
          const cData = cSnap.data() as CouponDoc;
          if (!cData.active || cData.usedCount >= cData.maxUses) {
            throw new Error('Coupon usage limit reached just now. Please remove it and retry.');
          }
          tx.update(cRef, { usedCount: cData.usedCount + 1, updatedAt: now });
          tx.set(doc(db, 'couponRedemptions', makeSafeId('cred')), {
            couponId: appliedCoupon.id,
            couponCode: appliedCoupon.code,
            userId: user.uid,
            userName: clampStr(profile?.displayName || user.displayName || 'Player', 80),
            originalAmount: useOriginal,
            finalAmount: usePrice,
            discountPercent: appliedCoupon.discountPercent,
            createdAt: now,
          });
        }

        const payload: Omit<PremiumRequest, 'id'> = {
          userId: user.uid,
          userName: clampStr(profile?.displayName || user.displayName || 'Player', 80),
          teamName: clampStr(teamName.trim(), 80),
          contactEmail: clampStr((contactEmail || user.email || '').trim(), 160),
          planName: clampStr(usePlan, 80),
          priceInr: usePrice,
          originalPrice: useOriginal,
          discountAmount: Math.max(0, useOriginal - usePrice),
          couponCode: !offerOverride && appliedCoupon ? appliedCoupon.code : '',
          offerId: offerOverride ? offerOverride.id : '',
          planDurationDays: useDuration,
          status: 'pending_verification',
          note: clampStr(`[${inquiryType.toUpperCase()}] ${note.trim() || 'Membership inquiry'}`, 600),
          createdAt: now,
          updatedAt: now,
        };
        tx.set(doc(db, 'premiumRequests', id), payload);
      });

      setStatusMsg(
        `Inquiry submitted for ${usePlan} (₹${usePrice})! Please email ${supportEmail} if you need immediate verification.`
      );
      setNote('');
      setAppliedCoupon(null);
      setCouponInput('');
      setShowInquiry(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not submit membership inquiry.');
    } finally {
      setBusy(false);
    }
  };

  /**
   * Atomic Firestore transaction preventing two users from claiming the last limited slot simultaneously.
   */
  const handleRedeemPoints = async (offer: RedemptionOffer) => {
    if (!user || !profile) {
      openAuthModal();
      return;
    }
    if (!user.emailVerified) {
      setErrorMsg('Verify your email address before redeeming points.');
      return;
    }
    if ((profile.rewardPoints || 0) < offer.pointsRequired) {
      setErrorMsg(
        `You need ${offer.pointsRequired.toLocaleString()} points (current balance: ${(profile.rewardPoints || 0).toLocaleString()}).`
      );
      return;
    }
    setBusy(true);
    setErrorMsg('');
    setStatusMsg('');
    const now = new Date().toISOString();
    try {
      await runTransaction(db, async (tx) => {
        const offerRef = doc(db, 'redemptionOffers', offer.id);
        const snap = await tx.get(offerRef);
        if (!snap.exists()) throw new Error('Redemption offer not found.');
        const data = snap.data() as RedemptionOffer;
        if (!data.active) throw new Error('This redemption offer is inactive.');
        if (data.expiryDate && new Date(data.expiryDate).getTime() < Date.now()) {
          throw new Error('This redemption offer has expired.');
        }
        if (data.claimedCount >= data.totalStock) {
          throw new Error('All limited slots for this redemption have been claimed.');
        }
        tx.update(offerRef, { claimedCount: data.claimedCount + 1, updatedAt: now });

        // Record redemption transaction & create a pending verification premium request
        const txId = makeSafeId('rtx');
        tx.set(doc(db, 'rewardTransactions', txId), {
          userId: user.uid,
          userName: clampStr(profile.displayName || 'Player', 80),
          type: 'redeem',
          points: -data.pointsRequired,
          balanceAfter: Math.max(0, (profile.rewardPoints || 0) - data.pointsRequired),
          reason: `Claimed limited redemption: ${data.title}`,
          refId: offer.id,
          createdAt: now,
        });

        tx.set(doc(db, 'premiumRequests', makeSafeId('prem')), {
          userId: user.uid,
          userName: clampStr(profile.displayName || 'Player', 80),
          teamName: clampStr(profile.primaryTeamName || '', 80),
          contactEmail: clampStr(user.email || '', 160),
          planName: clampStr(`Points Redemption: ${data.title}`, 80),
          priceInr: 0,
          originalPrice: basePrice,
          discountAmount: basePrice,
          planDurationDays: data.durationDays,
          status: 'pending_verification',
          note: `Atomic slot reserved (${data.claimedCount + 1}/${data.totalStock}) using ${data.pointsRequired} reward points.`,
          createdAt: now,
          updatedAt: now,
        });
      });

      setStatusMsg(
        `Slot reserved for "${offer.title}"! Founder Admin will verify your points deduction and activate your membership.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Redemption failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleRequestExtension = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      openAuthModal();
      return;
    }
    if (extReason.trim().length < 2) {
      setErrorMsg('Please provide a brief reason or renewal note.');
      return;
    }
    setBusy(true);
    setErrorMsg('');
    const id = makeSafeId('ext');
    const now = new Date().toISOString();
    try {
      await setDoc(doc(db, 'extensionRequests', id), {
        userId: user.uid,
        userName: clampStr(profile?.displayName || user.displayName || 'Player', 80),
        teamName: clampStr(teamName || profile?.primaryTeamName || '', 80),
        contactEmail: clampStr(user.email || '', 160),
        requestedDays: Math.min(365, Math.max(1, Number(extDays) || 30)),
        currentExpiry: privateInfo?.membershipExpiry || '',
        reason: clampStr(extReason.trim(), 600),
        status: 'pending',
        createdAt: now,
        updatedAt: now,
      });
      setExtReason('');
      setStatusMsg('Membership extension request sent! Unused days will be preserved when approved.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `extensionRequests/${id}`);
    } finally {
      setBusy(false);
    }
  };

  const mailtoSubject = encodeURIComponent(
    `[NAMO Premium - ${inquiryType.toUpperCase()}] ${activePlan.name} — ${profile?.displayName || user?.displayName || 'Player'}`
  );
  const mailtoBody = encodeURIComponent(
    `Hello NAMO ORG Team,\n\nInquiry Type: ${inquiryType.toUpperCase()}\nUsername: ${profile?.displayName || user?.displayName || ''}\nTeam Name: ${teamName || profile?.primaryTeamName || ''}\nSelected Plan: ${activePlan.name} (${activePlan.durationDays} days)\nFinal Price: ₹${finalPrice}${appliedCoupon ? ` (Coupon: ${appliedCoupon.code})` : ''}\nCurrent Status: ${privateInfo?.membershipStatus || 'none'}\nCurrent Expiry: ${privateInfo?.membershipExpiry || 'N/A'}\nNote: ${note}\n\nThank you!`
  );

  const countdown = computeRemaining(privateInfo?.membershipExpiry, nowMs);
  const isActiveMember =
    Boolean(profile?.isPremium) || privateInfo?.membershipStatus === 'active';

  return (
    <div className="space-y-8 pb-16">
      {/* Header */}
      <div className="border-b border-white/10 pb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-purple-300 mb-2">
            <Crown className="w-4 h-4" /> NAMO Premium Membership
          </div>
          <h1 className="text-3xl font-bold text-white tracking-tight">
            Unlock Pro Badges, Priority Slots & Rewards
          </h1>
          <p className="mt-1.5 text-sm text-zinc-400">
            Official inquiries & verification handled exclusively by{' '}
            <span className="text-white font-medium">{supportEmail}</span>. No auto-charges.
          </p>
        </div>
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 flex items-center gap-2.5">
          <Wallet className="w-5 h-5 text-amber-400" />
          <div>
            <div className="text-[10px] uppercase tracking-wider text-amber-200">Reward Wallet</div>
            <div className="text-lg font-extrabold text-white tabular-nums">
              {(profile?.rewardPoints || 0).toLocaleString()} pts
            </div>
          </div>
        </div>
      </div>

      {statusMsg && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">
          {statusMsg}
        </div>
      )}
      {errorMsg && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-200">
          {errorMsg}
        </div>
      )}

      {/* Active Membership Real-Time Countdown Card */}
      {user && isActiveMember && (
        <div className="rounded-2xl border border-amber-500/40 bg-gradient-to-r from-amber-500/15 via-purple-600/15 to-[#100f17] p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-300">
                <Crown className="w-4 h-4" /> Active Membership
              </div>
              <h2 className="text-xl font-bold text-white">
                {privateInfo?.membershipType || 'NAMO Premium Member'}
              </h2>
              <div className="text-xs text-zinc-300">
                Status: <strong className="text-emerald-300 uppercase">{privateInfo?.membershipStatus || 'active'}</strong>
                {privateInfo?.renewalStatus ? ` · Renewal: ${privateInfo.renewalStatus}` : ''}
                {privateInfo?.membershipExpiry ? ` · Expiry: ${formatDateTime(privateInfo.membershipExpiry)}` : ''}
              </div>
            </div>
            {countdown ? (
              <div className="flex items-center gap-3">
                <div className="rounded-xl border border-white/15 bg-black/40 px-4 py-2.5 text-center min-w-[76px]">
                  <div className="text-2xl font-black text-amber-300 tabular-nums">{countdown.days}</div>
                  <div className="text-[10px] uppercase tracking-wider text-zinc-400">Days</div>
                </div>
                <div className="rounded-xl border border-white/15 bg-black/40 px-4 py-2.5 text-center min-w-[76px]">
                  <div className="text-2xl font-black text-white tabular-nums">{countdown.hours}</div>
                  <div className="text-[10px] uppercase tracking-wider text-zinc-400">Hours</div>
                </div>
                <div className="rounded-xl border border-white/15 bg-black/40 px-4 py-2.5 text-center min-w-[76px]">
                  <div className="text-2xl font-black text-purple-300 tabular-nums">{countdown.minutes}</div>
                  <div className="text-[10px] uppercase tracking-wider text-zinc-400">Mins</div>
                </div>
              </div>
            ) : (
              <div className="text-xs text-amber-200 inline-flex items-center gap-1.5">
                <Clock className="w-4 h-4" /> Lifetime / Admin-Managed
              </div>
            )}
          </div>
        </div>
      )}

      {/* Plans + Benefits */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-7 space-y-6">
          {/* Plan Picker */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {plans.map((p) => {
              const displayPrice =
                p.id === 'plan_monthly' ? premiumConfig.monthlyPrice || p.priceInr : p.priceInr;
              const selected = activePlan.id === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setSelectedPlanId(p.id);
                    setAppliedCoupon(null);
                    setCouponMsg('');
                  }}
                  className={`rounded-xl border p-4 text-left transition-colors cursor-pointer ${
                    selected
                      ? 'border-purple-500 bg-purple-600/20'
                      : 'border-white/10 bg-[#100f17] hover:border-white/25'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-purple-300">{p.durationDays} days</span>
                    {p.badge && (
                      <span className="text-[10px] font-bold uppercase text-amber-300">{p.badge}</span>
                    )}
                  </div>
                  <div className="mt-1 text-sm font-bold text-white">{p.name}</div>
                  <div className="mt-2 text-2xl font-extrabold text-white tabular-nums">
                    ₹{displayPrice}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Main Plan Details & Coupon Validator */}
          <div className="rounded-2xl border border-purple-500/35 bg-gradient-to-br from-[#181326] via-[#110f1a] to-[#0b0a10] p-6 space-y-5">
            <div className="flex flex-wrap items-baseline justify-between gap-3">
              <div>
                <div className="text-xs font-semibold text-purple-300 uppercase tracking-wider">
                  {activePlan.name} ({activePlan.durationDays} days)
                </div>
                <div className="mt-1 flex items-baseline gap-2.5">
                  <span className="text-4xl font-extrabold text-white tabular-nums">₹{finalPrice}</span>
                  {appliedCoupon && (
                    <span className="text-lg text-zinc-500 line-through tabular-nums">₹{basePrice}</span>
                  )}
                </div>
              </div>
              <span className="inline-flex items-center gap-1.5 text-xs text-emerald-300">
                <ShieldCheck className="w-4 h-4" /> Manual Verification
              </span>
            </div>

            {/* Coupon Code Checker */}
            <div className="rounded-xl border border-white/10 bg-[#09090d] p-4 space-y-2">
              <label className="flex items-center gap-1.5 text-xs font-semibold text-zinc-300">
                <Tag className="w-3.5 h-3.5 text-purple-400" /> Have a Coupon Code? (e.g. NAMO20)
              </label>
              <div className="flex gap-2">
                <input
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                  placeholder="Enter coupon code"
                  className="flex-1 rounded-lg border border-white/10 bg-[#100f17] px-3 py-2 text-xs font-mono text-white uppercase"
                />
                <button
                  type="button"
                  disabled={checkingCoupon || !couponInput.trim()}
                  onClick={validateCoupon}
                  className="rounded-lg bg-white/10 px-4 py-2 text-xs font-semibold text-white hover:bg-white/20 disabled:opacity-50 cursor-pointer"
                >
                  {checkingCoupon ? 'Checking...' : 'Apply'}
                </button>
              </div>
              {couponMsg && (
                <div className={`text-xs ${appliedCoupon ? 'text-emerald-300' : 'text-amber-300'}`}>
                  {couponMsg}
                </div>
              )}
            </div>

            <ul className="space-y-2.5 text-sm text-zinc-200">
              {BENEFITS.map((b) => (
                <li key={b} className="flex items-start gap-2.5">
                  <Check className="w-4 h-4 text-purple-400 shrink-0 mt-0.5" />
                  <span>{b}</span>
                </li>
              ))}
            </ul>

            <div className="flex flex-wrap gap-3 pt-2">
              <button
                type="button"
                onClick={() => (user ? setShowInquiry((v) => !v) : openAuthModal())}
                className="rounded-lg bg-purple-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-purple-500 cursor-pointer"
              >
                BUY NAMO PREMIUM
              </button>
              <a
                href={`mailto:${supportEmail}?subject=${mailtoSubject}&body=${mailtoBody}`}
                className="inline-flex items-center gap-2 rounded-lg border border-purple-500/40 bg-purple-500/10 px-4 py-2.5 text-sm font-medium text-purple-200 hover:bg-purple-500/20"
              >
                <Mail className="w-4 h-4" /> Email {supportEmail}
              </a>
            </div>
          </div>

          {/* Inquiry Modal / Panel */}
          {showInquiry && (
            <form
              onSubmit={(e) => handleSubmitInquiry(e)}
              className="rounded-2xl border border-purple-500/35 bg-[#100f17] p-6 space-y-4"
            >
              <h3 className="text-base font-bold text-white">Send Membership Inquiry</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] text-zinc-400 mb-1">Inquiry Type</label>
                  <select
                    value={inquiryType}
                    onChange={(e) => setInquiryType(e.target.value as typeof inquiryType)}
                    className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-xs text-white"
                  >
                    <option value="upgrade">Upgrade / Buy Plan</option>
                    <option value="inquiry">General Inquiry</option>
                    <option value="extension">Membership Extension</option>
                    <option value="coupon">Coupon Issue</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-zinc-400 mb-1">Team Name</label>
                  <input
                    value={teamName}
                    onChange={(e) => setTeamName(e.target.value)}
                    placeholder="Your squad name"
                    className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-xs text-white"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[11px] text-zinc-400 mb-1">Contact Email</label>
                  <input
                    type="email"
                    value={contactEmail}
                    onChange={(e) => setContactEmail(e.target.value)}
                    className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-xs text-white"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[11px] text-zinc-400 mb-1">Message / Details</label>
                  <textarea
                    rows={3}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Share your username, team info, or questions..."
                    className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-xs text-white"
                  />
                </div>
              </div>
              <div className="flex flex-wrap gap-2 justify-end">
                <button
                  type="button"
                  onClick={() => setShowInquiry(false)}
                  className="rounded-lg border border-white/15 px-3 py-2 text-xs text-zinc-300 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-lg bg-purple-600 px-5 py-2 text-xs font-semibold text-white hover:bg-purple-500 disabled:opacity-50 cursor-pointer"
                >
                  {busy ? 'Submitting...' : `Submit Inquiry (₹${finalPrice})`}
                </button>
              </div>
            </form>
          )}

          {/* Limited Membership Offers (real stock only) */}
          {membershipOffers.filter((o) => o.active).length > 0 && (
            <div className="space-y-3">
              <h2 className="text-lg font-bold text-white flex items-center gap-2">
                <Flame className="w-5 h-5 text-amber-400" /> Limited Membership Offers
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {membershipOffers
                  .filter((o) => o.active)
                  .map((offer) => {
                    const remaining = Math.max(0, offer.totalStock - offer.claimedCount);
                    const soldOut = remaining === 0;
                    const expired = Boolean(offer.expiryDate && new Date(offer.expiryDate).getTime() < nowMs);
                    return (
                      <div
                        key={offer.id}
                        className="rounded-xl border border-amber-500/35 bg-[#100f17] p-5 space-y-3"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="text-sm font-bold text-white">{offer.title}</div>
                            <div className="text-[11px] text-zinc-400">{offer.durationDays} days pass</div>
                          </div>
                          <span className="rounded bg-amber-500/15 border border-amber-500/30 px-2 py-0.5 text-[10px] font-bold text-amber-200">
                            {soldOut ? 'SOLD OUT' : `Only ${remaining} of ${offer.totalStock} remaining`}
                          </span>
                        </div>
                        {offer.description && <p className="text-xs text-zinc-300">{offer.description}</p>}
                        <div className="flex items-baseline gap-2">
                          <span className="text-2xl font-extrabold text-emerald-300 tabular-nums">
                            ₹{offer.discountedPrice}
                          </span>
                          <span className="text-sm text-zinc-500 line-through tabular-nums">
                            ₹{offer.originalPrice}
                          </span>
                        </div>
                        {offer.expiryDate && (
                          <div className="text-[11px] text-zinc-400">
                            Ends: {formatDateTime(offer.expiryDate)}
                          </div>
                        )}
                        <button
                          type="button"
                          disabled={busy || soldOut || expired}
                          onClick={(e) => handleSubmitInquiry(e, offer)}
                          className="w-full rounded-lg bg-amber-600 py-2 text-xs font-bold text-white hover:bg-amber-500 disabled:opacity-45 cursor-pointer"
                        >
                          {soldOut ? 'Sold Out' : expired ? 'Expired' : 'Claim Limited Offer'}
                        </button>
                      </div>
                    );
                  })}
              </div>
            </div>
          )}
        </div>

        {/* Right Column: Reward Redemption, Extension Request & History */}
        <div className="lg:col-span-5 space-y-6">
          {/* Reward Points to Premium Redemption */}
          <div className="rounded-2xl border border-purple-500/30 bg-[#100f17] p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Gift className="w-5 h-5 text-purple-400" />
              <h2 className="text-base font-bold text-white">Redeem Points for Premium</h2>
            </div>
            <p className="text-xs text-zinc-400">{premiumConfig.rewardRules}</p>
            {redemptionOffers.filter((r) => r.active).length === 0 ? (
              <div className="rounded-lg border border-white/10 bg-[#09090d] p-4 text-xs text-zinc-400">
                No limited point-redemption drops open right now. Keep earning points from daily claims & lobbies!
              </div>
            ) : (
              <div className="space-y-3">
                {redemptionOffers
                  .filter((r) => r.active)
                  .map((ro) => {
                    const left = Math.max(0, ro.totalStock - ro.claimedCount);
                    const enough = (profile?.rewardPoints || 0) >= ro.pointsRequired;
                    return (
                      <div
                        key={ro.id}
                        className="rounded-xl border border-white/10 bg-[#09090d] p-4 space-y-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="text-sm font-bold text-white">{ro.title}</div>
                          <span className="text-[10px] font-bold text-amber-300">
                            {left === 0 ? 'CLAIMED OUT' : `${left}/${ro.totalStock} left`}
                          </span>
                        </div>
                        <div className="text-xs text-purple-300 font-semibold tabular-nums">
                          <Sparkles className="w-3 h-3 inline mr-1" />
                          {ro.pointsRequired.toLocaleString()} pts · {ro.durationDays} days Premium
                        </div>
                        {ro.eligibility && (
                          <div className="text-[11px] text-zinc-400">{ro.eligibility}</div>
                        )}
                        <button
                          type="button"
                          disabled={busy || left === 0 || !enough}
                          onClick={() => handleRedeemPoints(ro)}
                          className="w-full rounded-lg bg-purple-600 py-2 text-xs font-semibold text-white hover:bg-purple-500 disabled:opacity-45 cursor-pointer"
                        >
                          {left === 0
                            ? 'Out of Stock'
                            : !enough
                              ? `Need ${(ro.pointsRequired - (profile?.rewardPoints || 0)).toLocaleString()} more pts`
                              : 'Redeem Atomically'}
                        </button>
                      </div>
                    );
                  })}
              </div>
            )}
          </div>

          {/* Membership Extension Request */}
          <form
            onSubmit={handleRequestExtension}
            className="rounded-2xl border border-white/10 bg-[#100f17] p-5 space-y-3"
          >
            <div className="flex items-center gap-2">
              <CalendarPlus className="w-4 h-4 text-emerald-400" />
              <h2 className="text-base font-bold text-white">Request Membership Extension</h2>
            </div>
            <p className="text-xs text-zinc-400">
              Extending before expiry always adds days onto your existing expiry date — zero wasted days.
            </p>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[11px] text-zinc-400 mb-1">Days</label>
                <input
                  type="number"
                  min={1}
                  max={365}
                  value={extDays}
                  onChange={(e) => setExtDays(Number(e.target.value))}
                  className="w-full rounded-lg border border-white/10 bg-[#09090d] px-2.5 py-2 text-xs text-white"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-[11px] text-zinc-400 mb-1">Reason / Renewal Note</label>
                <input
                  value={extReason}
                  onChange={(e) => setExtReason(e.target.value)}
                  placeholder="e.g. Renewing for next month..."
                  className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-xs text-white"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-lg border border-emerald-500/40 bg-emerald-500/15 py-2 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/25 cursor-pointer"
            >
              Submit Extension Request
            </button>
          </form>

          {/* Wallet History */}
          {walletTxs.length > 0 && (
            <div className="rounded-2xl border border-white/10 bg-[#100f17] p-5 space-y-2.5">
              <h3 className="text-sm font-bold text-white">Wallet Transaction History</h3>
              <div className="max-h-52 overflow-y-auto divide-y divide-white/5 text-xs">
                {walletTxs.map((tx) => (
                  <div key={tx.id} className="py-2 flex items-center justify-between gap-2">
                    <div>
                      <div className="text-zinc-200">{tx.reason}</div>
                      <div className="text-[10px] text-zinc-500">{formatDateTime(tx.createdAt)}</div>
                    </div>
                    <span
                      className={`font-mono font-bold ${
                        tx.points >= 0 ? 'text-emerald-400' : 'text-amber-300'
                      }`}
                    >
                      {tx.points >= 0 ? `+${tx.points}` : tx.points}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Purchase & Extension History */}
          {(myRequests.length > 0 || myExtensions.length > 0) && (
            <div className="rounded-2xl border border-white/10 bg-[#100f17] p-5 space-y-2.5">
              <h3 className="text-sm font-bold text-white">My Membership History</h3>
              <div className="space-y-2 text-xs">
                {myRequests.map((r) => (
                  <div key={r.id} className="rounded-lg border border-white/5 bg-[#09090d] p-2.5 flex justify-between gap-2">
                    <div>
                      <div className="font-semibold text-white">{r.planName}</div>
                      <div className="text-[10px] text-zinc-400">
                        ₹{r.priceInr}
                        {r.couponCode ? ` · ${r.couponCode}` : ''} · {formatDateTime(r.createdAt)}
                      </div>
                    </div>
                    <span className="capitalize text-purple-300 font-medium">{r.status.replace('_', ' ')}</span>
                  </div>
                ))}
                {myExtensions.map((ex) => (
                  <div key={ex.id} className="rounded-lg border border-white/5 bg-[#09090d] p-2.5 flex justify-between gap-2">
                    <div>
                      <div className="font-semibold text-white">Extension +{ex.requestedDays}d</div>
                      <div className="text-[10px] text-zinc-400">{ex.reason}</div>
                    </div>
                    <span className="capitalize text-emerald-300 font-medium">{ex.status}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
