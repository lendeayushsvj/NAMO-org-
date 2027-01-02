import React, { useEffect, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  CalendarPlus,
  Crown,
  Flame,
  Gift,
  Tag,
  Trash2,
  Wallet,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { clampStr, formatDateTime, makeSafeId } from '../lib/validation';
import type {
  CouponDoc,
  ExtensionRequest,
  MembershipOffer,
  PremiumConfig,
  RedemptionOffer,
  UserPrivate,
  UserProfile,
} from '../types';

interface Props {
  usersList: UserProfile[];
  adminEmail: string;
  onFlash: (msg: string, isErr?: boolean) => void;
  onRefresh: () => void;
}

export const AdminPhase3Economy: React.FC<Props> = ({ usersList, adminEmail, onFlash, onRefresh }) => {
  const { premiumConfig } = useAuth();

  // ---- 1. Premium Price Config ----
  const [priceDraft, setPriceDraft] = useState<PremiumConfig>(premiumConfig);

  // ---- 2. Coupons ----
  const [coupons, setCoupons] = useState<CouponDoc[]>([]);
  const [cCode, setCCode] = useState('');
  const [cPercent, setCPercent] = useState(20);
  const [cMaxUses, setCMaxUses] = useState(50);
  const [cPerUser, setCPerUser] = useState(1);
  const [cMinAmount, setCMinAmount] = useState(0);
  const [cExpiry, setCExpiry] = useState('');

  // ---- 3. Reward Wallet Admin ----
  const [wUserId, setWUserId] = useState('');
  const [wPoints, setWPoints] = useState(500);
  const [wMode, setWMode] = useState<'award' | 'deduct'>('award');
  const [wReason, setWReason] = useState('Tournament performance bonus');

  // ---- 4. Redemption Offers (50k pts stock 10/20) ----
  const [redOffers, setRedOffers] = useState<RedemptionOffer[]>([]);
  const [rTitle, setRTitle] = useState('1 Month Free NAMO Premium');
  const [rPts, setRPts] = useState(50000);
  const [rDays, setRDays] = useState(30);
  const [rStock, setRStock] = useState(10);
  const [rEligibility, setREligibility] = useState('Verified users with 50,000+ reward points');

  // ---- 5. Limited Membership Offers ----
  const [memOffers, setMemOffers] = useState<MembershipOffer[]>([]);
  const [oTitle, setOTitle] = useState('');
  const [oOrig, setOOrig] = useState(199);
  const [oDisc, setODisc] = useState(149);
  const [oDays, setODays] = useState(30);
  const [oStock, setOStock] = useState(20);
  const [oExpiry, setOExpiry] = useState('');

  // ---- 6. Extension Requests ----
  const [extReqs, setExtReqs] = useState<ExtensionRequest[]>([]);

  useEffect(() => {
    setPriceDraft(premiumConfig);
  }, [premiumConfig]);

  const loadAll = async () => {
    try {
      const [cS, rS, mS, eS] = await Promise.all([
        getDocs(query(collection(db, 'coupons'), limit(40))),
        getDocs(query(collection(db, 'redemptionOffers'), limit(20))),
        getDocs(query(collection(db, 'membershipOffers'), limit(20))),
        getDocs(query(collection(db, 'extensionRequests'), limit(40))),
      ]);
      setCoupons(cS.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CouponDoc, 'id'>) })));
      setRedOffers(rS.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<RedemptionOffer, 'id'>) })));
      setMemOffers(mS.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MembershipOffer, 'id'>) })));
      setExtReqs(
        eS.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<ExtensionRequest, 'id'>) }))
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      );
    } catch (err) {
      console.warn('Economy load error:', err);
    }
  };

  useEffect(() => {
    void loadAll();
  }, []);

  // Save Premium Price & Rules
  const handleSavePremiumConfig = async () => {
    const now = new Date().toISOString();
    try {
      await setDoc(doc(db, 'siteSettings', 'premium'), {
        key: 'premium',
        config: {
          ...priceDraft,
          monthlyPrice: Math.max(0, Number(priceDraft.monthlyPrice) || 199),
          updatedAt: now,
        },
        updatedAt: now,
      });
      onFlash(`Premium price updated live to ₹${priceDraft.monthlyPrice}/month!`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'siteSettings/premium');
    }
  };

  // Coupons CRUD
  const handleCreateCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cCode.trim()) return;
    const id = makeSafeId('coupon');
    const now = new Date().toISOString();
    try {
      await setDoc(doc(db, 'coupons', id), {
        code: clampStr(cCode.trim().toUpperCase(), 32),
        discountPercent: Math.min(100, Math.max(1, Number(cPercent) || 10)),
        active: true,
        expiryDate: cExpiry ? new Date(cExpiry).toISOString() : '',
        maxUses: Math.max(1, Number(cMaxUses) || 50),
        usedCount: 0,
        perUserLimit: Math.max(1, Number(cPerUser) || 1),
        minPurchaseAmount: Math.max(0, Number(cMinAmount) || 0),
        createdAt: now,
        updatedAt: now,
      });
      setCCode('');
      onFlash(`Coupon ${cCode.toUpperCase()} created!`);
      await loadAll();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `coupons/${id}`);
    }
  };

  // Wallet award/deduct
  const handleWalletAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!wUserId || wPoints <= 0) return;
    const targetUser = usersList.find((u) => u.uid === wUserId);
    if (!targetUser) return;
    const delta = wMode === 'award' ? Math.abs(wPoints) : -Math.abs(wPoints);
    const nextBalance = Math.max(0, (targetUser.rewardPoints || 0) + delta);
    const now = new Date().toISOString();
    try {
      await updateDoc(doc(db, 'users', targetUser.uid), {
        rewardPoints: nextBalance,
        updatedAt: now,
      });
      await setDoc(doc(db, 'rewardTransactions', makeSafeId('rtx')), {
        userId: targetUser.uid,
        userName: targetUser.displayName,
        type: wMode,
        points: delta,
        balanceAfter: nextBalance,
        reason: clampStr(wReason.trim() || 'Admin adjustment', 240),
        createdBy: adminEmail,
        createdAt: now,
      });
      onFlash(`${wMode === 'award' ? 'Awarded' : 'Deducted'} ${Math.abs(delta)} pts for ${targetUser.displayName}. New balance: ${nextBalance}.`);
      onRefresh();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${targetUser.uid}`);
    }
  };

  // Redemption Offer CRUD
  const handleCreateRedemption = async (e: React.FormEvent) => {
    e.preventDefault();
    const id = makeSafeId('redoffer');
    const now = new Date().toISOString();
    try {
      await setDoc(doc(db, 'redemptionOffers', id), {
        title: clampStr(rTitle, 120),
        pointsRequired: Math.max(100, Number(rPts) || 50000),
        durationDays: Math.max(1, Number(rDays) || 30),
        totalStock: Math.max(1, Number(rStock) || 10),
        claimedCount: 0,
        eligibility: clampStr(rEligibility, 240),
        active: true,
        createdAt: now,
        updatedAt: now,
      });
      onFlash('Limited Reward Redemption offer published!');
      await loadAll();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `redemptionOffers/${id}`);
    }
  };

  // Limited Membership Offer CRUD
  const handleCreateOffer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!oTitle.trim()) return;
    const id = makeSafeId('memoffer');
    const now = new Date().toISOString();
    try {
      await setDoc(doc(db, 'membershipOffers', id), {
        title: clampStr(oTitle.trim(), 120),
        originalPrice: Math.max(0, Number(oOrig) || 199),
        discountedPrice: Math.max(0, Number(oDisc) || 149),
        durationDays: Math.max(1, Number(oDays) || 30),
        totalStock: Math.max(1, Number(oStock) || 20),
        claimedCount: 0,
        expiryDate: oExpiry ? new Date(oExpiry).toISOString() : '',
        active: true,
        createdAt: now,
        updatedAt: now,
      });
      setOTitle('');
      onFlash('Limited Membership Offer published!');
      await loadAll();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `membershipOffers/${id}`);
    }
  };

  // Extension approval (preserving remaining unused days!)
  const handleApproveExtension = async (req: ExtensionRequest, addDays: number) => {
    const now = new Date();
    const nowIso = now.toISOString();
    try {
      const privRef = doc(db, 'usersPrivate', req.userId);
      const privSnap = await getDoc(privRef);
      const privData = privSnap.exists() ? (privSnap.data() as UserPrivate) : null;
      const baseMs =
        privData?.membershipExpiry && new Date(privData.membershipExpiry).getTime() > now.getTime()
          ? new Date(privData.membershipExpiry).getTime()
          : now.getTime();
      const newExpiryIso = new Date(baseMs + addDays * 24 * 60 * 60 * 1000).toISOString();

      await updateDoc(doc(db, 'users', req.userId), { isPremium: true, updatedAt: nowIso });
      if (privSnap.exists()) {
        await updateDoc(privRef, {
          membershipStatus: 'active',
          membershipExpiry: newExpiryIso,
          activatedAt: privData?.activatedAt || nowIso,
          renewalStatus: `Extended +${addDays} days`,
          paymentVerified: true,
          updatedAt: nowIso,
        });
      }
      await updateDoc(doc(db, 'extensionRequests', req.id), {
        status: 'approved',
        approvedDays: addDays,
        newExpiry: newExpiryIso,
        adminNote: `Extended from existing expiry preserving unused days (+${addDays}d).`,
        updatedAt: nowIso,
      });
      onFlash(`Extended ${req.userName} by +${addDays} days! New expiry: ${formatDateTime(newExpiryIso)}`);
      await loadAll();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `extensionRequests/${req.id}`);
    }
  };

  return (
    <div className="space-y-6">
      {/* 1. Dynamic Premium Price Settings */}
      <div className="rounded-xl border border-purple-500/30 bg-[#100f17] p-5 space-y-4">
        <h3 className="text-base font-bold text-white flex items-center gap-2">
          <Crown className="w-4 h-4 text-amber-400" /> Dynamic Premium Price & Rules Settings
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label className="block text-[11px] text-zinc-400 mb-1">Monthly Price (₹)</label>
            <input type="number" min={0} value={priceDraft.monthlyPrice} onChange={(e) => setPriceDraft((p) => ({ ...p, monthlyPrice: Number(e.target.value) }))} className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white" />
          </div>
          <div className="md:col-span-2">
            <label className="block text-[11px] text-zinc-400 mb-1">Premium Support Email</label>
            <input value={priceDraft.supportEmail} onChange={(e) => setPriceDraft((p) => ({ ...p, supportEmail: e.target.value }))} className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-xs text-white" />
          </div>
          <div className="md:col-span-3">
            <label className="block text-[11px] text-zinc-400 mb-1">Reward Rules Description</label>
            <textarea rows={2} value={priceDraft.rewardRules} onChange={(e) => setPriceDraft((p) => ({ ...p, rewardRules: e.target.value }))} className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-xs text-white" />
          </div>
        </div>
        <button type="button" onClick={handleSavePremiumConfig} className="rounded-lg bg-purple-600 px-5 py-2 text-xs font-semibold text-white hover:bg-purple-500 cursor-pointer">
          Save Live Premium Settings
        </button>
      </div>

      {/* 2. Coupon Manager */}
      <div className="rounded-xl border border-white/10 bg-[#100f17] p-5 space-y-4">
        <h3 className="text-base font-bold text-white flex items-center gap-2">
          <Tag className="w-4 h-4 text-purple-400" /> Coupon & Discount Manager
        </h3>
        <form onSubmit={handleCreateCoupon} className="grid grid-cols-2 md:grid-cols-6 gap-2 items-end">
          <div>
            <label className="block text-[10px] text-zinc-400 mb-1">Code</label>
            <input value={cCode} onChange={(e) => setCCode(e.target.value.toUpperCase())} placeholder="NAMO20" className="w-full rounded-lg border border-white/10 bg-[#09090d] px-2.5 py-2 text-xs font-mono text-white" />
          </div>
          <div>
            <label className="block text-[10px] text-zinc-400 mb-1">Discount %</label>
            <input type="number" min={1} max={100} value={cPercent} onChange={(e) => setCPercent(Number(e.target.value))} className="w-full rounded-lg border border-white/10 bg-[#09090d] px-2.5 py-2 text-xs text-white" />
          </div>
          <div>
            <label className="block text-[10px] text-zinc-400 mb-1">Max Uses</label>
            <input type="number" min={1} value={cMaxUses} onChange={(e) => setCMaxUses(Number(e.target.value))} className="w-full rounded-lg border border-white/10 bg-[#09090d] px-2.5 py-2 text-xs text-white" />
          </div>
          <div>
            <label className="block text-[10px] text-zinc-400 mb-1">Per User</label>
            <input type="number" min={1} value={cPerUser} onChange={(e) => setCPerUser(Number(e.target.value))} className="w-full rounded-lg border border-white/10 bg-[#09090d] px-2.5 py-2 text-xs text-white" />
          </div>
          <div>
            <label className="block text-[10px] text-zinc-400 mb-1">Min ₹ / Expiry</label>
            <input type="date" value={cExpiry} onChange={(e) => setCExpiry(e.target.value)} className="w-full rounded-lg border border-white/10 bg-[#09090d] px-2 py-2 text-xs text-white" />
          </div>
          <button type="submit" className="rounded-lg bg-purple-600 py-2 text-xs font-semibold text-white cursor-pointer">
            + Create
          </button>
        </form>
        <div className="divide-y divide-white/5 text-xs">
          {coupons.map((c) => (
            <div key={c.id} className="py-2 flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="font-mono font-bold text-purple-300">{c.code}</span> · {c.discountPercent}% OFF · Used {c.usedCount}/{c.maxUses} · Limit {c.perUserLimit}/user
                {c.expiryDate ? ` · Exp: ${c.expiryDate.slice(0, 10)}` : ''}
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    await updateDoc(doc(db, 'coupons', c.id), { active: !c.active, updatedAt: new Date().toISOString() });
                    await loadAll();
                  }}
                  className={`rounded px-2 py-0.5 text-[10px] cursor-pointer ${c.active ? 'bg-emerald-500/20 text-emerald-300' : 'bg-white/10 text-zinc-400'}`}
                >
                  {c.active ? 'ACTIVE' : 'INACTIVE'}
                </button>
                <button type="button" onClick={async () => { await deleteDoc(doc(db, 'coupons', c.id)); await loadAll(); }} className="text-red-400 cursor-pointer">
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 3. Reward Points Wallet & Redemption Offers */}
      <div className="rounded-xl border border-white/10 bg-[#100f17] p-5 space-y-4">
        <h3 className="text-base font-bold text-white flex items-center gap-2">
          <Wallet className="w-4 h-4 text-emerald-400" /> Reward Points Wallet Manager
        </h3>
        <form onSubmit={handleWalletAdjust} className="grid grid-cols-1 md:grid-cols-5 gap-2 items-end">
          <div className="md:col-span-2">
            <label className="block text-[10px] text-zinc-400 mb-1">Player</label>
            <select value={wUserId} onChange={(e) => setWUserId(e.target.value)} className="w-full rounded-lg border border-white/10 bg-[#09090d] px-2.5 py-2 text-xs text-white">
              <option value="">-- Select User --</option>
              {usersList.map((u) => (
                <option key={u.uid} value={u.uid}>{u.displayName} ({u.rewardPoints || 0} pts)</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[10px] text-zinc-400 mb-1">Action & Points</label>
            <div className="flex gap-1">
              <select value={wMode} onChange={(e) => setWMode(e.target.value as 'award' | 'deduct')} className="rounded-lg border border-white/10 bg-[#09090d] px-2 py-2 text-xs text-white">
                <option value="award">+</option>
                <option value="deduct">-</option>
              </select>
              <input type="number" min={1} value={wPoints} onChange={(e) => setWPoints(Number(e.target.value))} className="w-full rounded-lg border border-white/10 bg-[#09090d] px-2 py-2 text-xs text-white" />
            </div>
          </div>
          <div>
            <label className="block text-[10px] text-zinc-400 mb-1">Reason</label>
            <input value={wReason} onChange={(e) => setWReason(e.target.value)} className="w-full rounded-lg border border-white/10 bg-[#09090d] px-2.5 py-2 text-xs text-white" />
          </div>
          <button type="submit" className="rounded-lg bg-emerald-600 py-2 text-xs font-semibold text-white cursor-pointer">
            Apply Points
          </button>
        </form>

        <div className="border-t border-white/10 pt-4 space-y-3">
          <h4 className="text-sm font-bold text-purple-200 flex items-center gap-1.5">
            <Gift className="w-4 h-4" /> Limited Point-Redemption Offers (Atomic Stock)
          </h4>
          <form onSubmit={handleCreateRedemption} className="grid grid-cols-2 md:grid-cols-5 gap-2 items-end">
            <input value={rTitle} onChange={(e) => setRTitle(e.target.value)} placeholder="Offer Title" className="col-span-2 rounded-lg border border-white/10 bg-[#09090d] px-2.5 py-2 text-xs text-white" />
            <input type="number" value={rPts} onChange={(e) => setRPts(Number(e.target.value))} placeholder="Points (50000)" className="rounded-lg border border-white/10 bg-[#09090d] px-2.5 py-2 text-xs text-white" />
            <input type="number" value={rStock} onChange={(e) => setRStock(Number(e.target.value))} placeholder="Stock (10 or 20)" className="rounded-lg border border-white/10 bg-[#09090d] px-2.5 py-2 text-xs text-white" />
            <button type="submit" className="rounded-lg bg-purple-600 py-2 text-xs font-semibold text-white cursor-pointer">+ Publish</button>
          </form>
          {redOffers.map((ro) => (
            <div key={ro.id} className="flex justify-between items-center text-xs bg-[#09090d] rounded-lg px-3 py-2">
              <span><strong className="text-white">{ro.title}</strong> · {ro.pointsRequired.toLocaleString()} pts · Claimed {ro.claimedCount}/{ro.totalStock}</span>
              <button type="button" onClick={async () => { await deleteDoc(doc(db, 'redemptionOffers', ro.id)); await loadAll(); }} className="text-red-400 cursor-pointer">Delete</button>
            </div>
          ))}
        </div>
      </div>

      {/* 4. Limited Membership Offers */}
      <div className="rounded-xl border border-amber-500/30 bg-[#100f17] p-5 space-y-4">
        <h3 className="text-base font-bold text-white flex items-center gap-2">
          <Flame className="w-4 h-4 text-amber-400" /> Limited Membership Offers (Real Stock)
        </h3>
        <form onSubmit={handleCreateOffer} className="grid grid-cols-2 md:grid-cols-6 gap-2 items-end">
          <input value={oTitle} onChange={(e) => setOTitle(e.target.value)} placeholder="Flash Offer Name" className="col-span-2 rounded-lg border border-white/10 bg-[#09090d] px-2.5 py-2 text-xs text-white" />
          <input type="number" value={oOrig} onChange={(e) => setOOrig(Number(e.target.value))} placeholder="Orig ₹" className="rounded-lg border border-white/10 bg-[#09090d] px-2 py-2 text-xs text-white" />
          <input type="number" value={oDisc} onChange={(e) => setODisc(Number(e.target.value))} placeholder="Sale ₹" className="rounded-lg border border-white/10 bg-[#09090d] px-2 py-2 text-xs text-white" />
          <input type="number" value={oStock} onChange={(e) => setOStock(Number(e.target.value))} placeholder="Stock" className="rounded-lg border border-white/10 bg-[#09090d] px-2 py-2 text-xs text-white" />
          <button type="submit" className="rounded-lg bg-amber-600 py-2 text-xs font-bold text-white cursor-pointer">+ Launch</button>
        </form>
        {memOffers.map((mo) => (
          <div key={mo.id} className="flex justify-between items-center text-xs bg-[#09090d] rounded-lg px-3 py-2">
            <span><strong className="text-white">{mo.title}</strong> · ₹{mo.discountedPrice} <span className="line-through text-zinc-500">₹{mo.originalPrice}</span> · Remaining {mo.totalStock - mo.claimedCount}/{mo.totalStock}</span>
            <button type="button" onClick={async () => { await deleteDoc(doc(db, 'membershipOffers', mo.id)); await loadAll(); }} className="text-red-400 cursor-pointer">Delete</button>
          </div>
        ))}
      </div>

      {/* 5. Membership Extension Requests */}
      <div className="rounded-xl border border-white/10 bg-[#100f17] p-5 space-y-3">
        <h3 className="text-base font-bold text-white flex items-center gap-2">
          <CalendarPlus className="w-4 h-4 text-emerald-400" /> Membership Extension Requests ({extReqs.length})
        </h3>
        {extReqs.length === 0 ? (
          <div className="text-xs text-zinc-500">No extension requests yet.</div>
        ) : (
          extReqs.map((ex) => (
            <div key={ex.id} className="rounded-lg border border-white/10 bg-[#09090d] p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div>
                <div className="font-bold text-white">{ex.userName} · +{ex.requestedDays} days</div>
                <div className="text-zinc-400">{ex.reason} · Status: <span className="text-purple-300 uppercase">{ex.status}</span></div>
              </div>
              {ex.status === 'pending' && (
                <div className="flex gap-2">
                  <button type="button" onClick={() => handleApproveExtension(ex, ex.requestedDays)} className="rounded bg-emerald-600 px-3 py-1 font-semibold text-white cursor-pointer">
                    Approve (+{ex.requestedDays}d)
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await updateDoc(doc(db, 'extensionRequests', ex.id), { status: 'rejected', updatedAt: new Date().toISOString() });
                      await loadAll();
                    }}
                    className="rounded border border-red-500/30 px-2.5 py-1 text-red-300 cursor-pointer"
                  >
                    Reject
                  </button>
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
};
