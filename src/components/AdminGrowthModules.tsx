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
  CheckCircle2,
  Gift,
  Handshake,
  Megaphone,
  Plus,
  Save,
  Trash2,
  Upload,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { logAdminAction, pushNotification } from '../lib/firestoreService';
import { DEFAULT_COLLAB_CONFIG, DEFAULT_DAILY_TASKS } from '../lib/siteDefaults';
import { clampStr, compressImageToDataUrl, formatDateTime, makeSafeId } from '../lib/validation';
import type {
  AdBanner,
  CollabConfig,
  CollabRequest,
  DailyTask,
  ReferralRecord,
  TaskClaim,
  Team,
  UserProfile,
} from '../types';

interface AdminGrowthModulesProps {
  mode: 'ads' | 'collabs' | 'tasks';
  teams: Team[];
  usersList: UserProfile[];
  adminEmail: string;
  onFlash: (msg: string, isErr?: boolean) => void;
  onRefreshPublic: () => void;
}

export const AdminGrowthModules: React.FC<AdminGrowthModulesProps> = ({
  mode,
  teams,
  usersList,
  adminEmail,
  onFlash,
  onRefreshPublic,
}) => {
  const { adsConfig, collabConfig } = useAuth();
  const [busy, setBusy] = useState(false);

  // Ads state
  const [ads, setAds] = useState<AdBanner[]>([]);
  const [adTitle, setAdTitle] = useState('');
  const [adDesc, setAdDesc] = useState('');
  const [adBanner, setAdBanner] = useState('');
  const [adCtaText, setAdCtaText] = useState('Visit Now');
  const [adCtaUrl, setAdCtaUrl] = useState('');
  const [adPlacement, setAdPlacement] = useState<AdBanner['placement']>('home_mid');

  // Collab state
  const [cDraft, setCDraft] = useState<CollabConfig>(DEFAULT_COLLAB_CONFIG);
  const [collabReqs, setCollabReqs] = useState<CollabRequest[]>([]);

  // Tasks & Claims state
  const [tasks, setTasks] = useState<DailyTask[]>([]);
  const [claims, setClaims] = useState<TaskClaim[]>([]);
  const [referrals, setReferrals] = useState<ReferralRecord[]>([]);
  const [tTitle, setTTitle] = useState('');
  const [tDesc, setTDesc] = useState('');
  const [tTarget, setTTarget] = useState(3);
  const [tPts, setTPts] = useState(100);
  const [tCat, setTCat] = useState<DailyTask['category']>('lobby');
  const [awardToLeaderboard, setAwardToLeaderboard] = useState(true);

  useEffect(() => {
    setCDraft({ ...DEFAULT_COLLAB_CONFIG, ...collabConfig });
  }, [collabConfig]);

  const loadModuleData = async () => {
    try {
      if (mode === 'ads') {
        const snap = await getDocs(query(collection(db, 'ads'), limit(40)));
        setAds(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AdBanner, 'id'>) })));
      } else if (mode === 'collabs') {
        const snap = await getDocs(query(collection(db, 'collabRequests'), limit(60)));
        setCollabReqs(
          snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<CollabRequest, 'id'>) }))
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        );
      } else if (mode === 'tasks') {
        const [tSnap, cSnap, rSnap] = await Promise.all([
          getDocs(query(collection(db, 'dailyTasks'), limit(40))),
          getDocs(query(collection(db, 'taskClaims'), limit(80))),
          getDocs(query(collection(db, 'referrals'), limit(80))),
        ]);
        setTasks(tSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<DailyTask, 'id'>) })));
        setClaims(
          cSnap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<TaskClaim, 'id'>) }))
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        );
        setReferrals(
          rSnap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<ReferralRecord, 'id'>) }))
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        );
      }
    } catch (err) {
      console.warn('Admin growth module load:', err);
    }
  };

  useEffect(() => {
    void loadModuleData();
  }, [mode]);

  const handleImagePick = async (
    e: React.ChangeEvent<HTMLInputElement>,
    cb: (url: string) => void
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageToDataUrl(file, 640, 120000);
      cb(compressed);
    } catch (err) {
      onFlash(err instanceof Error ? err.message : 'Image upload failed.', true);
    }
  };

  // ---------- ADS HANDLERS ----------
  const toggleAdsMode = async (enabled: boolean) => {
    try {
      await setDoc(doc(db, 'siteSettings', 'ads'), {
        key: 'ads',
        config: { enabled },
        updatedAt: new Date().toISOString(),
      });
      await logAdminAction({
        action: 'Toggle Advertisement Mode',
        module: 'Ads',
        targetId: 'ads',
        details: `Advertisement mode turned ${enabled ? 'ON' : 'OFF'}.`,
        adminEmail,
      });
      onFlash(`Advertisement Mode turned ${enabled ? 'ON' : 'OFF'}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'siteSettings/ads');
    }
  };

  const handleCreateAd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adTitle.trim()) return;
    setBusy(true);
    const id = makeSafeId('ad');
    const now = new Date().toISOString();
    try {
      await setDoc(doc(db, 'ads', id), {
        title: clampStr(adTitle, 120),
        description: clampStr(adDesc, 400),
        ...(adBanner ? { bannerUrl: adBanner } : {}),
        ctaText: clampStr(adCtaText || 'Learn More', 40),
        ...(adCtaUrl.trim() ? { ctaUrl: clampStr(adCtaUrl, 500) } : {}),
        placement: adPlacement,
        active: true,
        createdAt: now,
        updatedAt: now,
      });
      setAdTitle('');
      setAdDesc('');
      setAdBanner('');
      setAdCtaUrl('');
      onFlash('Advertisement published.');
      await loadModuleData();
      onRefreshPublic();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `ads/${id}`);
    } finally {
      setBusy(false);
    }
  };

  // ---------- COLLAB HANDLERS ----------
  const handleSaveCollabConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const now = new Date().toISOString();
    try {
      await setDoc(doc(db, 'siteSettings', 'collab'), {
        key: 'collab',
        config: {
          title: clampStr(cDraft.title, 160),
          description: clampStr(cDraft.description, 800),
          bannerUrl: clampStr(cDraft.bannerUrl, 130000),
          rulesText: clampStr(cDraft.rulesText, 3000),
          callbackMessage: clampStr(cDraft.callbackMessage, 600),
          contactEmail: clampStr(cDraft.contactEmail, 160),
        },
        updatedAt: now,
      });
      await logAdminAction({
        action: 'Update Collaboration Page',
        module: 'Collaborations',
        targetId: 'collab',
        details: `Updated collaboration banner, rules, description, and callback message.`,
        adminEmail,
      });
      onFlash('Collaboration page settings saved live!');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'siteSettings/collab');
    } finally {
      setBusy(false);
    }
  };

  const handleCollabStatus = async (req: CollabRequest, status: CollabRequest['status']) => {
    try {
      await updateDoc(doc(db, 'collabRequests', req.id), {
        status,
        updatedAt: new Date().toISOString(),
      });
      onFlash(`Marked ${req.organization} as ${status}.`);
      await loadModuleData();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `collabRequests/${req.id}`);
    }
  };

  // ---------- TASKS & CLAIMS HANDLERS ----------
  const handleSeedDefaultTasks = async () => {
    setBusy(true);
    const now = new Date().toISOString();
    try {
      for (const t of DEFAULT_DAILY_TASKS) {
        await setDoc(doc(db, 'dailyTasks', t.id), {
          title: t.title,
          description: t.description,
          targetCount: t.targetCount,
          rewardPoints: t.rewardPoints,
          category: t.category,
          active: true,
          createdAt: now,
          updatedAt: now,
        });
      }
      onFlash('Initialized default daily & lobby tasks.');
      await loadModuleData();
    } catch (err) {
      onFlash(err instanceof Error ? err.message : 'Seed failed.', true);
    } finally {
      setBusy(false);
    }
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tTitle.trim()) return;
    setBusy(true);
    const id = makeSafeId('task');
    const now = new Date().toISOString();
    try {
      await setDoc(doc(db, 'dailyTasks', id), {
        title: clampStr(tTitle, 120),
        description: clampStr(tDesc, 600),
        targetCount: Math.max(1, Math.min(100, Number(tTarget) || 1)),
        rewardPoints: Math.max(1, Math.min(5000, Number(tPts) || 50)),
        category: tCat,
        active: true,
        createdAt: now,
        updatedAt: now,
      });
      setTTitle('');
      setTDesc('');
      onFlash('Daily task created.');
      await loadModuleData();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `dailyTasks/${id}`);
    } finally {
      setBusy(false);
    }
  };

  const handleClaimDecision = async (claim: TaskClaim, status: 'approved' | 'rejected') => {
    setBusy(true);
    const now = new Date().toISOString();
    try {
      await updateDoc(doc(db, 'taskClaims', claim.id), { status, updatedAt: now });
      if (status === 'approved' && claim.status !== 'approved') {
        const uRef = doc(db, 'users', claim.userId);
        const uSnap = await getDoc(uRef);
        if (uSnap.exists()) {
          const uData = uSnap.data() as UserProfile;
          await updateDoc(uRef, {
            rewardPoints: (uData.rewardPoints || 0) + claim.rewardPoints,
            updatedAt: now,
          });
          // Optionally boost their team on the overall leaderboard
          if (awardToLeaderboard && uData.primaryTeamId) {
            const team = teams.find((t) => t.id === uData.primaryTeamId);
            const lbId = `overall_${uData.primaryTeamId}`;
            const lbRef = doc(db, 'leaderboard', lbId);
            const lbSnap = await getDoc(lbRef);
            if (lbSnap.exists()) {
              const prevBonus = Number(lbSnap.data().premiumBonus || 0);
              await updateDoc(lbRef, {
                premiumBonus: prevBonus + claim.rewardPoints,
                updatedAt: now,
              });
            } else if (team) {
              await setDoc(lbRef, {
                teamId: team.id,
                teamName: team.teamName,
                teamLogoUrl: team.logoUrl || '',
                game: team.game,
                period: 'overall',
                matchesPlayed: 0,
                wins: 0,
                kills: 0,
                killPoints: 0,
                placementPoints: 0,
                officialTotal: 0,
                premiumBonus: claim.rewardPoints,
                updatedAt: now,
              });
            }
          }
        }
        await pushNotification({
          title: 'Task Reward Approved!',
          message: `You earned +${claim.rewardPoints} pts for "${claim.taskTitle}".`,
          category: 'system',
          targetAudience: 'user',
          targetId: claim.userId,
          createdBy: adminEmail,
        });
      }
      onFlash(`Claim ${status} for ${claim.userName}.`);
      await loadModuleData();
      onRefreshPublic();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `taskClaims/${claim.id}`);
    } finally {
      setBusy(false);
    }
  };

  if (mode === 'ads') {
    return (
      <div className="space-y-6">
        <div className="rounded-xl border border-amber-400/35 bg-[#100f17] p-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <Megaphone className="w-5 h-5 text-amber-400" />
              Advertisement Mode
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              Turn sponsor banners and promo announcements ON or OFF across the platform.
            </p>
          </div>
          <label className="inline-flex items-center gap-2.5 text-xs font-bold text-white cursor-pointer">
            <input
              type="checkbox"
              checked={adsConfig.enabled}
              onChange={(e) => void toggleAdsMode(e.target.checked)}
              className="accent-amber-400 h-4 w-4"
            />
            {adsConfig.enabled ? 'Ads Mode ON' : 'Ads Mode OFF'}
          </label>
        </div>

        <form onSubmit={handleCreateAd} className="rounded-xl border border-white/10 bg-[#100f17] p-6 space-y-3 text-xs">
          <h3 className="text-base font-semibold text-white">Create New Advertisement</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <input required value={adTitle} onChange={(e) => setAdTitle(e.target.value)} placeholder="Ad Title *" className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white" />
            <select value={adPlacement} onChange={(e) => setAdPlacement(e.target.value as AdBanner['placement'])} className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white">
              <option value="home_top">Home — Top Strip</option>
              <option value="home_mid">Home — Middle Banner</option>
              <option value="bottom_strip">Bottom — Above App Download</option>
            </select>
            <input value={adCtaText} onChange={(e) => setAdCtaText(e.target.value)} placeholder="Button Text (e.g., Visit Now)" className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white" />
            <input value={adCtaUrl} onChange={(e) => setAdCtaUrl(e.target.value)} placeholder="Target URL (https://...)" className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white" />
          </div>
          <textarea rows={2} value={adDesc} onChange={(e) => setAdDesc(e.target.value)} placeholder="Short description..." className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white" />
          <div className="flex flex-wrap items-center gap-3">
            <input value={adBanner} onChange={(e) => setAdBanner(e.target.value)} placeholder="Banner Image URL (or upload)" className="flex-1 min-w-[200px] rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-white" />
            <label className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-zinc-200 hover:bg-white/10 cursor-pointer">
              <Upload className="w-3.5 h-3.5" /> Upload
              <input type="file" accept="image/*" onChange={(e) => void handleImagePick(e, setAdBanner)} className="hidden" />
            </label>
          </div>
          <button type="submit" disabled={busy} className="inline-flex items-center gap-1.5 rounded-lg bg-purple-600 px-5 py-2 font-semibold text-white hover:bg-purple-500 cursor-pointer">
            <Plus className="w-3.5 h-3.5" /> Publish Advertisement
          </button>
        </form>

        <div className="space-y-2.5 text-xs">
          {ads.map((ad) => (
            <div key={ad.id} className="rounded-xl border border-white/10 bg-[#100f17] p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                {ad.bannerUrl && (
                  <img src={ad.bannerUrl} alt={ad.title} className="h-12 w-20 rounded-lg object-cover border border-white/10 shrink-0" />
                )}
                <div className="min-w-0">
                  <div className="font-semibold text-white truncate">{ad.title}</div>
                  <div className="text-zinc-400">
                    Placement: {ad.placement.replace('_', ' ')} · {ad.active ? 'Active' : 'Paused'}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    await updateDoc(doc(db, 'ads', ad.id), { active: !ad.active, updatedAt: new Date().toISOString() });
                    await loadModuleData();
                  }}
                  className="rounded border border-white/15 px-2.5 py-1 text-zinc-200 hover:bg-white/10 cursor-pointer"
                >
                  {ad.active ? 'Pause' : 'Activate'}
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await deleteDoc(doc(db, 'ads', ad.id));
                    await loadModuleData();
                    onFlash('Advertisement deleted.');
                  }}
                  className="p-1.5 text-red-400 hover:text-red-300 cursor-pointer"
                  aria-label="Delete ad"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
          {ads.length === 0 && <div className="text-xs text-zinc-500">No advertisements created yet.</div>}
        </div>
      </div>
    );
  }

  if (mode === 'collabs') {
    return (
      <div className="space-y-6">
        <form onSubmit={handleSaveCollabConfig} className="rounded-xl border border-white/10 bg-[#100f17] p-6 space-y-4 text-xs">
          <div className="flex items-center gap-2 text-lg font-bold text-white">
            <Handshake className="w-5 h-5 text-purple-400" />
            Collaboration Page Editor (Banner, Rules & Callback Message)
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="text-zinc-400 block mb-1">Page Title</label>
              <input value={cDraft.title} onChange={(e) => setCDraft((p) => ({ ...p, title: e.target.value }))} className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white" />
            </div>
            <div>
              <label className="text-zinc-400 block mb-1">Partnership Email</label>
              <input value={cDraft.contactEmail} onChange={(e) => setCDraft((p) => ({ ...p, contactEmail: e.target.value }))} className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white" />
            </div>
          </div>
          <div>
            <label className="text-zinc-400 block mb-1">Page Description</label>
            <textarea rows={2} value={cDraft.description} onChange={(e) => setCDraft((p) => ({ ...p, description: e.target.value }))} className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white" />
          </div>
          <div>
            <label className="text-zinc-400 block mb-1">Collaboration Rules & Terms (Niyam)</label>
            <textarea rows={4} value={cDraft.rulesText} onChange={(e) => setCDraft((p) => ({ ...p, rulesText: e.target.value }))} className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white" />
          </div>
          <div>
            <label className="text-zinc-400 block mb-1">Post-Submit Callback Message</label>
            <textarea rows={2} value={cDraft.callbackMessage} onChange={(e) => setCDraft((p) => ({ ...p, callbackMessage: e.target.value }))} className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white" />
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <input value={cDraft.bannerUrl} onChange={(e) => setCDraft((p) => ({ ...p, bannerUrl: e.target.value }))} placeholder="Banner URL or upload image" className="flex-1 min-w-[200px] rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-white" />
            <label className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-zinc-200 hover:bg-white/10 cursor-pointer">
              <Upload className="w-3.5 h-3.5" /> Upload Banner
              <input type="file" accept="image/*" onChange={(e) => void handleImagePick(e, (url) => setCDraft((p) => ({ ...p, bannerUrl: url })))} className="hidden" />
            </label>
          </div>
          <button type="submit" disabled={busy} className="inline-flex items-center gap-1.5 rounded-lg bg-purple-600 px-5 py-2 font-semibold text-white hover:bg-purple-500 cursor-pointer">
            <Save className="w-3.5 h-3.5" /> Save Collaboration Settings
          </button>
        </form>

        <div className="rounded-xl border border-white/10 bg-[#100f17] p-6 space-y-3">
          <h3 className="text-base font-bold text-white">Incoming Collaboration Requests</h3>
          <div className="space-y-3 text-xs">
            {collabReqs.map((r) => (
              <div key={r.id} className="rounded-lg border border-white/10 bg-[#09090d] p-4 space-y-2">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="font-bold text-white">{r.organization} <span className="font-normal text-zinc-400">({r.name})</span></div>
                    <div className="text-zinc-400 font-mono">{r.email}{r.whatsapp ? ` · ${r.whatsapp}` : ''}</div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {(['pending', 'contacted', 'approved', 'rejected'] as const).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => void handleCollabStatus(r, st)}
                        className={`rounded px-2 py-1 capitalize cursor-pointer ${
                          r.status === st ? 'bg-purple-600 text-white' : 'bg-white/5 text-zinc-300 hover:bg-white/10'
                        }`}
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                </div>
                <p className="text-zinc-300 whitespace-pre-line">{r.proposal}</p>
                {r.bannerUrl && (
                  <img src={r.bannerUrl} alt="Partner asset" className="h-16 rounded border border-white/10 object-cover" />
                )}
                <div className="text-[10px] text-zinc-500">{formatDateTime(r.createdAt)}</div>
              </div>
            ))}
            {collabReqs.length === 0 && <div className="text-zinc-500">No collaboration requests yet.</div>}
          </div>
        </div>
      </div>
    );
  }

  // mode === 'tasks'
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <Gift className="w-5 h-5 text-amber-400" />
            Daily Tasks, Proof Claims & Referrals
          </h2>
          <p className="text-xs text-zinc-400 mt-0.5">
            Verify lobby proofs submitted via Rewards/Support Tickets and credit points toward the leaderboard.
          </p>
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={() => void handleSeedDefaultTasks()}
          className="rounded-lg border border-purple-500/40 bg-purple-600/20 px-3.5 py-2 text-xs font-semibold text-purple-200 hover:bg-purple-600/30 cursor-pointer"
        >
          Load Default Tasks (incl. 3 Lobbies)
        </button>
      </div>

      <form onSubmit={handleCreateTask} className="rounded-xl border border-white/10 bg-[#100f17] p-5 space-y-3 text-xs">
        <h3 className="text-sm font-bold text-white">Create Daily / Lobby Task</h3>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <input required value={tTitle} onChange={(e) => setTTitle(e.target.value)} placeholder="Task Title (e.g., Play 3 Lobbies)" className="md:col-span-2 rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white" />
          <select value={tCat} onChange={(e) => setTCat(e.target.value as DailyTask['category'])} className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white">
            <option value="lobby">Lobby</option>
            <option value="tournament">Tournament</option>
            <option value="social">Social / Referral</option>
            <option value="daily">Daily</option>
          </select>
          <div className="flex gap-2">
            <input type="number" min={1} max={100} value={tTarget} onChange={(e) => setTTarget(Number(e.target.value))} placeholder="Target" className="w-1/2 rounded-lg border border-white/10 bg-[#09090d] px-2 py-2 text-white" />
            <input type="number" min={1} max={5000} value={tPts} onChange={(e) => setTPts(Number(e.target.value))} placeholder="Pts" className="w-1/2 rounded-lg border border-white/10 bg-[#09090d] px-2 py-2 text-amber-300" />
          </div>
        </div>
        <textarea rows={2} value={tDesc} onChange={(e) => setTDesc(e.target.value)} placeholder="Task instructions and proof requirements..." className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-white" />
        <button type="submit" disabled={busy} className="rounded-lg bg-purple-600 px-4 py-2 font-semibold text-white hover:bg-purple-500 cursor-pointer">
          Publish Task
        </button>
      </form>

      {/* Pending / Recent Claims */}
      <div className="rounded-xl border border-white/10 bg-[#100f17] p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-white">Task Proof Claims Queue</h3>
          <label className="inline-flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
            <input
              type="checkbox"
              checked={awardToLeaderboard}
              onChange={(e) => setAwardToLeaderboard(e.target.checked)}
              className="accent-purple-500"
            />
            Also boost user’s team on Overall Leaderboard (Bonus pts)
          </label>
        </div>

        <div className="space-y-2.5 text-xs">
          {claims.map((c) => (
            <div key={c.id} className="rounded-lg border border-white/10 bg-[#09090d] p-4 flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1 max-w-xl">
                <div className="font-bold text-white">
                  {c.userName} {c.teamName ? <span className="text-zinc-400 font-normal">({c.teamName})</span> : null}
                  <span className="ml-2 font-mono text-amber-300">+{c.rewardPoints} pts</span>
                </div>
                <div className="text-purple-300">{c.taskTitle}</div>
                {c.proofNote && <div className="text-zinc-300">{c.proofNote}</div>}
                {c.ticketRef && <div className="font-mono text-[11px] text-zinc-400">Support Ticket: {c.ticketRef}</div>}
                {c.proofUrl && (
                  <img src={c.proofUrl} alt="Task proof" className="mt-2 h-24 rounded border border-white/15 object-cover" />
                )}
              </div>
              <div className="flex items-center gap-2">
                <span className="capitalize text-zinc-400 mr-1">{c.status}</span>
                {c.status !== 'approved' && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleClaimDecision(c, 'approved')}
                    className="inline-flex items-center gap-1 rounded bg-emerald-600 px-2.5 py-1.5 font-semibold text-white cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" /> Approve
                  </button>
                )}
                {c.status !== 'rejected' && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleClaimDecision(c, 'rejected')}
                    className="inline-flex items-center gap-1 rounded bg-red-600/80 px-2.5 py-1.5 font-semibold text-white cursor-pointer"
                  >
                    <XCircle className="w-3.5 h-3.5" /> Reject
                  </button>
                )}
              </div>
            </div>
          ))}
          {claims.length === 0 && <div className="text-zinc-500">No task proof claims submitted yet.</div>}
        </div>
      </div>

      {/* Active Tasks & Referrals Summary */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-xs">
        <div className="rounded-xl border border-white/10 bg-[#100f17] p-5 space-y-2.5">
          <h3 className="text-sm font-bold text-white">Active Tasks ({tasks.length})</h3>
          {tasks.map((t) => (
            <div key={t.id} className="flex items-center justify-between gap-2 border-b border-white/5 pb-2">
              <div>
                <div className="text-white font-medium">{t.title}</div>
                <div className="text-zinc-400">{t.category} · +{t.rewardPoints} pts</div>
              </div>
              <button
                type="button"
                onClick={async () => {
                  await deleteDoc(doc(db, 'dailyTasks', t.id));
                  await loadModuleData();
                }}
                className="text-red-400 hover:text-red-300 cursor-pointer"
                aria-label="Delete task"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>

        <div className="rounded-xl border border-white/10 bg-[#100f17] p-5 space-y-2.5">
          <h3 className="text-sm font-bold text-white">Recent Referrals ({referrals.length})</h3>
          {referrals.slice(0, 12).map((ref) => {
            const owner = usersList.find((u) => u.uid === ref.referrerUid);
            return (
              <div key={ref.id} className="flex items-center justify-between gap-2 border-b border-white/5 pb-2">
                <div className="text-zinc-200">
                  <span className="font-semibold text-white">{ref.referredName}</span> used{' '}
                  <span className="font-mono text-purple-300">{ref.referrerCode}</span>
                  {owner ? ` (${owner.displayName})` : ''}
                </div>
                <span className="font-mono text-amber-300">+{ref.bonusPoints} pts</span>
              </div>
            );
          })}
          {referrals.length === 0 && <div className="text-zinc-500">No referral codes redeemed yet.</div>}
        </div>
      </div>
    </div>
  );
};
