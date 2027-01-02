import React, { useMemo, useState } from 'react';
import { deleteDoc, doc, setDoc, updateDoc } from 'firebase/firestore';
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Crown,
  Minus,
  Pin,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { db } from '../lib/firebase';
import { maskPublicDisplayName } from '../lib/privacy';
import { clampStr, makeSafeId } from '../lib/validation';
import type {
  EsportsEvent,
  PinnedAccentColor,
  PinnedItem,
  PinnedItemKind,
  PremiumRequest,
  UserProfile,
} from '../types';

interface AdminPinAndAiAccessPanelProps {
  events: EsportsEvent[];
  usersList: UserProfile[];
  premRequests: PremiumRequest[];
}

export const AdminPinAndAiAccessPanel: React.FC<AdminPinAndAiAccessPanelProps> = ({
  events,
  usersList,
  premRequests,
}) => {
  const { user, isFounderAdmin, pinnedItems, aiAccessConfig } = useAuth();
  const [subTab, setSubTab] = useState<'pins' | 'og'>('pins');
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [busy, setBusy] = useState(false);

  // Pin form state
  const [selectedEventId, setSelectedEventId] = useState('');
  const [pinKind, setPinKind] = useState<PinnedItemKind>('tournament');
  const [pinTitle, setPinTitle] = useState('');
  const [pinSubtitle, setPinSubtitle] = useState('');
  const [pinBadge, setPinBadge] = useState('LIVE PIN');
  const [pinAccent, setPinAccent] = useState<PinnedAccentColor>('sky');
  const [pinUrl, setPinUrl] = useState('');
  const [pinExpires, setPinExpires] = useState('');

  // OG Config local edits
  const [userSearch, setUserSearch] = useState('');
  const [ogSlotsDraft, setOgSlotsDraft] = useState<string>(String(aiAccessConfig.ogMaxSlots ?? 10));
  const [minPriceDraft, setMinPriceDraft] = useState<string>(String(aiAccessConfig.ogMinPremiumPriceInr ?? 1000));
  const [stdLimitDraft, setStdLimitDraft] = useState<string>(String(aiAccessConfig.standardDailyLimit ?? 20));
  const [proLimitDraft, setProLimitDraft] = useState<string>(String(aiAccessConfig.proDailyLimit ?? 80));

  React.useEffect(() => {
    setOgSlotsDraft(String(aiAccessConfig.ogMaxSlots ?? 10));
    setMinPriceDraft(String(aiAccessConfig.ogMinPremiumPriceInr ?? 1000));
    setStdLimitDraft(String(aiAccessConfig.standardDailyLimit ?? 20));
    setProLimitDraft(String(aiAccessConfig.proDailyLimit ?? 80));
  }, [aiAccessConfig.ogMaxSlots, aiAccessConfig.ogMinPremiumPriceInr, aiAccessConfig.standardDailyLimit, aiAccessConfig.proDailyLimit]);

  const sortedPins = useMemo(
    () => [...pinnedItems].sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || b.createdAt.localeCompare(a.createdAt)),
    [pinnedItems]
  );

  const highTierPremiumUids = useMemo(() => {
    const threshold = Math.max(1, Number(aiAccessConfig.ogMinPremiumPriceInr || 1000));
    return new Set(
      premRequests
        .filter((r) => r.status === 'active' && Number(r.priceInr || 0) >= threshold)
        .map((r) => r.userId)
    );
  }, [premRequests, aiAccessConfig.ogMinPremiumPriceInr]);

  const grantedSet = useMemo(() => new Set(aiAccessConfig.ogGrantedUids || []), [aiAccessConfig.ogGrantedUids]);
  const revokedSet = useMemo(() => new Set(aiAccessConfig.ogRevokedUids || []), [aiAccessConfig.ogRevokedUids]);

  const usedOgSeats = useMemo(
    () => (aiAccessConfig.ogGrantedUids || []).filter((id) => !revokedSet.has(id)).length,
    [aiAccessConfig.ogGrantedUids, revokedSet]
  );

  const handleSelectEvent = (evId: string) => {
    setSelectedEventId(evId);
    const ev = events.find((e) => e.id === evId);
    if (!ev) return;
    setPinKind(ev.eventType === 'scrim' ? 'scrim' : 'tournament');
    setPinTitle(ev.title);
    setPinSubtitle(`${ev.game} · ${ev.eventDate}${ev.eventTime ? ` at ${ev.eventTime}` : ''} · Prize: ${ev.prizePool || 'TBD'}`);
    setPinBadge(ev.eventType === 'scrim' ? 'SCRIM PIN' : 'FEATURED');
    setPinAccent(ev.eventType === 'scrim' ? 'amber' : 'sky');
  };

  const handleCreatePin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pinTitle.trim()) {
      setErrorMsg('Please enter a title or pick a tournament/scrim.');
      return;
    }
    setBusy(true);
    setErrorMsg('');
    setStatusMsg('');
    const id = makeSafeId('pin');
    const now = new Date().toISOString();
    try {
      await setDoc(doc(db, 'pinnedItems', id), {
        title: clampStr(pinTitle.trim(), 160),
        subtitle: clampStr(pinSubtitle.trim(), 280),
        kind: pinKind,
        targetId: selectedEventId || '',
        targetUrl: pinUrl.trim(),
        badgeLabel: clampStr(pinBadge.trim() || 'LIVE PIN', 40),
        accentColor: pinAccent,
        order: 0,
        active: true,
        expiresAt: pinExpires ? new Date(pinExpires).toISOString() : '',
        pinnedBy: user?.email || 'Admin',
        createdAt: now,
        updatedAt: now,
      });
      setPinTitle('');
      setPinSubtitle('');
      setSelectedEventId('');
      setPinUrl('');
      setPinExpires('');
      setStatusMsg('Pinned to the very top of the Home Page!');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to pin item.');
    } finally {
      setBusy(false);
    }
  };

  const handleTogglePinActive = async (item: PinnedItem) => {
    try {
      await updateDoc(doc(db, 'pinnedItems', item.id), {
        active: !item.active,
        updatedAt: new Date().toISOString(),
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not update pin.');
    }
  };

  const handleMovePin = async (item: PinnedItem, delta: -1 | 1) => {
    try {
      await updateDoc(doc(db, 'pinnedItems', item.id), {
        order: Math.max(0, (item.order ?? 0) + delta),
        updatedAt: new Date().toISOString(),
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not reorder pin.');
    }
  };

  const handleDeletePin = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'pinnedItems', id));
      setStatusMsg('Unpinned and removed.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not delete pin.');
    }
  };

  const saveAiConfig = async (patch: Partial<typeof aiAccessConfig>, successText: string) => {
    setBusy(true);
    setErrorMsg('');
    setStatusMsg('');
    const now = new Date().toISOString();
    try {
      await setDoc(
        doc(db, 'siteSettings', 'aiAccess'),
        {
          key: 'aiAccess',
          config: { ...aiAccessConfig, ...patch, updatedAt: now },
          updatedAt: now,
        },
        { merge: true }
      );
      setStatusMsg(successText);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not save AI & OG settings.');
    } finally {
      setBusy(false);
    }
  };

  const handleStepOgSlots = (delta: number) => {
    const next = Math.max(0, Math.min(500, Number(aiAccessConfig.ogMaxSlots || 0) + delta));
    setOgSlotsDraft(String(next));
    void saveAiConfig({ ogMaxSlots: next }, `OG Limited seats updated to ${next}.`);
  };

  const handleSaveNumericConfig = () => {
    const ogMaxSlots = Math.max(0, Math.min(500, Math.floor(Number(ogSlotsDraft || 0))));
    const ogMinPremiumPriceInr = Math.max(1, Math.floor(Number(minPriceDraft || 1000)));
    const standardDailyLimit = Math.max(5, Math.floor(Number(stdLimitDraft || 20)));
    const proDailyLimit = Math.max(10, Math.floor(Number(proLimitDraft || 80)));
    void saveAiConfig(
      { ogMaxSlots, ogMinPremiumPriceInr, standardDailyLimit, proDailyLimit },
      'Saved 3-Phase AI & OG seat settings!'
    );
  };

  const handleGrantOg = (targetUid: string) => {
    if (usedOgSeats >= (aiAccessConfig.ogMaxSlots ?? 10) && !grantedSet.has(targetUid)) {
      setErrorMsg(`OG seat limit reached (${usedOgSeats}/${aiAccessConfig.ogMaxSlots}). Increase the cap or revoke someone first.`);
      return;
    }
    const nextGranted = Array.from(new Set([...(aiAccessConfig.ogGrantedUids || []), targetUid]));
    const nextRevoked = (aiAccessConfig.ogRevokedUids || []).filter((id) => id !== targetUid);
    void saveAiConfig({ ogGrantedUids: nextGranted, ogRevokedUids: nextRevoked }, 'Granted limited OG Live AI Mod access!');
  };

  const handleRevokeOg = (targetUid: string) => {
    const nextGranted = (aiAccessConfig.ogGrantedUids || []).filter((id) => id !== targetUid);
    const nextRevoked = Array.from(new Set([...(aiAccessConfig.ogRevokedUids || []), targetUid]));
    void saveAiConfig({ ogGrantedUids: nextGranted, ogRevokedUids: nextRevoked }, 'Revoked OG Live AI Mod access immediately!');
  };

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    const list = q
      ? usersList.filter(
          (u) =>
            u.displayName?.toLowerCase().includes(q) ||
            u.username?.toLowerCase().includes(q) ||
            u.playerCode?.toLowerCase().includes(q)
        )
      : usersList;
    return list.slice(0, 40);
  }, [usersList, userSearch]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <Pin className="w-5 h-5 text-amber-400" />
            Pin to Top & 3-Phase OG AI Access
          </h2>
          <p className="text-xs text-zinc-400 mt-1">
            Pin any tournament, scrim, or notice to the very top of the Home Page, and control the limited OG Live AI Mod seats anytime.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setSubTab('pins')}
            className={`rounded-lg px-3.5 py-2 text-xs font-bold cursor-pointer ${
              subTab === 'pins' ? 'bg-amber-500 text-slate-950' : 'border border-white/10 bg-white/5 text-zinc-300'
            }`}
          >
            <Pin className="w-3.5 h-3.5 inline mr-1" />
            Pinned Items ({sortedPins.filter((p) => p.active).length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('og')}
            className={`rounded-lg px-3.5 py-2 text-xs font-bold cursor-pointer ${
              subTab === 'og' ? 'bg-purple-600 text-white' : 'border border-white/10 bg-white/5 text-zinc-300'
            }`}
          >
            <Crown className="w-3.5 h-3.5 inline mr-1" />
            OG AI Seats ({usedOgSeats}/{aiAccessConfig.ogMaxSlots})
          </button>
        </div>
      </div>

      {statusMsg && (
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          {statusMsg}
        </div>
      )}
      {errorMsg && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200">
          {errorMsg}
        </div>
      )}

      {subTab === 'pins' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form onSubmit={handleCreatePin} className="rounded-2xl border border-white/10 bg-[#100f17] p-5 space-y-4">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-sky-400" />
              Pin Something to Top of First Page
            </h3>

            <label className="block space-y-1">
              <span className="text-xs text-zinc-300">Quick Pick Tournament / Scrim (optional)</span>
              <select
                value={selectedEventId}
                onChange={(e) => handleSelectEvent(e.target.value)}
                className="w-full rounded-lg border border-white/10 bg-[#161422] px-3 py-2 text-xs text-white"
              >
                <option value="">-- Custom Notice / Manual Pin --</option>
                {events.map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    [{ev.eventType.toUpperCase()}] {ev.title} ({ev.game})
                  </option>
                ))}
              </select>
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-xs text-zinc-300">Type</span>
                <select
                  value={pinKind}
                  onChange={(e) => setPinKind(e.target.value as PinnedItemKind)}
                  className="w-full rounded-lg border border-white/10 bg-[#161422] px-3 py-2 text-xs text-white"
                >
                  <option value="tournament">Tournament</option>
                  <option value="scrim">Scrim</option>
                  <option value="announcement">Announcement</option>
                  <option value="lineup">Team Lineup</option>
                  <option value="custom">Custom Highlight</option>
                </select>
              </label>
              <label className="block space-y-1">
                <span className="text-xs text-zinc-300">Color Theme</span>
                <select
                  value={pinAccent}
                  onChange={(e) => setPinAccent(e.target.value as PinnedAccentColor)}
                  className="w-full rounded-lg border border-white/10 bg-[#161422] px-3 py-2 text-xs text-white"
                >
                  <option value="sky">Winter Ice (Sky)</option>
                  <option value="amber">Champion Gold (Amber)</option>
                  <option value="rose">Urgent Red (Rose)</option>
                  <option value="emerald">Live Green (Emerald)</option>
                  <option value="purple">Royal Purple</option>
                </select>
              </label>
            </div>

            <label className="block space-y-1">
              <span className="text-xs text-zinc-300">Title *</span>
              <input
                type="text"
                value={pinTitle}
                onChange={(e) => setPinTitle(e.target.value)}
                placeholder="e.g., Winter Grand Cup — Slots Open!"
                className="w-full rounded-lg border border-white/10 bg-[#161422] px-3 py-2 text-xs text-white"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs text-zinc-300">Subtitle / Details</span>
              <input
                type="text"
                value={pinSubtitle}
                onChange={(e) => setPinSubtitle(e.target.value)}
                placeholder="Prize pool, match timing, or short note..."
                className="w-full rounded-lg border border-white/10 bg-[#161422] px-3 py-2 text-xs text-white"
              />
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-xs text-zinc-300">Badge Label</span>
                <input
                  type="text"
                  value={pinBadge}
                  onChange={(e) => setPinBadge(e.target.value)}
                  placeholder="LIVE PIN / URGENT"
                  className="w-full rounded-lg border border-white/10 bg-[#161422] px-3 py-2 text-xs text-white"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs text-zinc-300">Auto-Expire (optional)</span>
                <input
                  type="datetime-local"
                  value={pinExpires}
                  onChange={(e) => setPinExpires(e.target.value)}
                  className="w-full rounded-lg border border-white/10 bg-[#161422] px-3 py-2 text-xs text-white"
                />
              </label>
            </div>

            {!selectedEventId && (
              <label className="block space-y-1">
                <span className="text-xs text-zinc-300">Custom Link URL (optional)</span>
                <input
                  type="text"
                  value={pinUrl}
                  onChange={(e) => setPinUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full rounded-lg border border-white/10 bg-[#161422] px-3 py-2 text-xs text-white"
                />
              </label>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-lg bg-amber-500 px-4 py-2.5 text-xs font-extrabold text-slate-950 hover:bg-amber-400 disabled:opacity-50 cursor-pointer"
            >
              <Pin className="w-3.5 h-3.5 inline mr-1.5" />
              {busy ? 'Pinning...' : 'Pin to Top of First Page'}
            </button>
          </form>

          <div className="rounded-2xl border border-white/10 bg-[#100f17] p-5 space-y-3">
            <h3 className="text-sm font-bold text-white">Currently Pinned Items ({sortedPins.length})</h3>
            {sortedPins.length === 0 ? (
              <p className="text-xs text-zinc-400 py-8 text-center">
                Nothing pinned yet. Pin any tournament, scrim, or custom alert on the left — or use the Pin button on any event card!
              </p>
            ) : (
              <div className="space-y-2.5 max-h-[440px] overflow-y-auto pr-1">
                {sortedPins.map((item) => (
                  <div
                    key={item.id}
                    className={`rounded-xl border p-3 flex items-start justify-between gap-3 ${
                      item.active ? 'border-amber-400/35 bg-amber-500/5' : 'border-white/10 bg-black/20 opacity-60'
                    }`}
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase text-amber-200">
                        <span>{item.badgeLabel}</span>
                        <span className="text-zinc-500">· {item.kind} · Order {item.order ?? 0}</span>
                      </div>
                      <div className="text-xs font-bold text-white truncate">{item.title}</div>
                      {item.subtitle && <div className="text-[11px] text-zinc-400 line-clamp-1">{item.subtitle}</div>}
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleMovePin(item, -1)}
                        title="Higher priority"
                        className="rounded border border-white/10 p-1 text-zinc-300 hover:bg-white/10 cursor-pointer"
                      >
                        <ArrowUp className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMovePin(item, 1)}
                        title="Lower priority"
                        className="rounded border border-white/10 p-1 text-zinc-300 hover:bg-white/10 cursor-pointer"
                      >
                        <ArrowDown className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleTogglePinActive(item)}
                        className="rounded border border-white/10 px-2 py-1 text-[10px] font-semibold text-zinc-200 hover:bg-white/10 cursor-pointer"
                      >
                        {item.active ? 'Hide' : 'Show'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeletePin(item.id)}
                        title="Remove pin"
                        className="rounded border border-rose-500/30 p-1 text-rose-300 hover:bg-rose-500/15 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {subTab === 'og' && (
        <div className="space-y-5">
          <div className="rounded-2xl border border-amber-400/35 bg-gradient-to-r from-amber-500/10 via-[#12101d] to-purple-500/10 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <Crown className="w-4 h-4 text-amber-400" />
                  Phase 3 — OG Limited Seat Controller
                </h3>
                <p className="text-xs text-zinc-300">
                  Adjust OG max seats anytime (increase or decrease), toggle Mod access, and set the ₹ minimum Premium plan for auto-OG.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleStepOgSlots(-1)}
                  className="inline-flex items-center gap-1 rounded-lg border border-rose-400/40 bg-rose-500/15 px-3 py-1.5 text-xs font-bold text-rose-200 hover:bg-rose-500/25 cursor-pointer"
                >
                  <Minus className="w-3.5 h-3.5" /> Reduce (-1)
                </button>
                <span className="rounded-lg border border-amber-400/40 bg-black/40 px-3 py-1.5 text-sm font-extrabold text-amber-200">
                  {aiAccessConfig.ogMaxSlots} Max
                </span>
                <button
                  type="button"
                  onClick={() => handleStepOgSlots(1)}
                  className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-bold text-emerald-200 hover:bg-emerald-500/25 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Add (+1)
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <label className="block space-y-1">
                <span className="text-[11px] text-zinc-300">OG Max Limited Seats</span>
                <input
                  type="number"
                  min={0}
                  max={500}
                  value={ogSlotsDraft}
                  onChange={(e) => setOgSlotsDraft(e.target.value)}
                  className="w-full rounded-lg border border-white/10 bg-[#161422] px-3 py-2 text-xs text-white"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] text-zinc-300">Auto-OG Min Plan (₹)</span>
                <input
                  type="number"
                  min={1}
                  value={minPriceDraft}
                  onChange={(e) => setMinPriceDraft(e.target.value)}
                  className="w-full rounded-lg border border-white/10 bg-[#161422] px-3 py-2 text-xs text-white"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] text-zinc-300">Phase 1 Daily Limit</span>
                <input
                  type="number"
                  min={5}
                  value={stdLimitDraft}
                  onChange={(e) => setStdLimitDraft(e.target.value)}
                  className="w-full rounded-lg border border-white/10 bg-[#161422] px-3 py-2 text-xs text-white"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] text-zinc-300">Phase 2 Pro Daily Limit</span>
                <input
                  type="number"
                  min={10}
                  value={proLimitDraft}
                  onChange={(e) => setProLimitDraft(e.target.value)}
                  className="w-full rounded-lg border border-white/10 bg-[#161422] px-3 py-2 text-xs text-white"
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={busy}
                onClick={handleSaveNumericConfig}
                className="rounded-lg bg-purple-600 px-4 py-2 text-xs font-bold text-white hover:bg-purple-500 cursor-pointer"
              >
                Save Limits
              </button>
              <button
                type="button"
                onClick={() => saveAiConfig({ ogEnabled: !aiAccessConfig.ogEnabled }, `OG Tier turned ${!aiAccessConfig.ogEnabled ? 'ON' : 'OFF'}.`)}
                className={`rounded-lg border px-3 py-2 text-xs font-bold cursor-pointer ${
                  aiAccessConfig.ogEnabled
                    ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
                    : 'border-rose-400/40 bg-rose-500/15 text-rose-200'
                }`}
              >
                OG Tier: {aiAccessConfig.ogEnabled ? 'ON' : 'OFF'}
              </button>
              <button
                type="button"
                onClick={() => saveAiConfig({ allowModsLiveAi: !aiAccessConfig.allowModsLiveAi }, `Mods Live AI Mod ${!aiAccessConfig.allowModsLiveAi ? 'enabled' : 'disabled'}.`)}
                className={`rounded-lg border px-3 py-2 text-xs font-bold cursor-pointer ${
                  aiAccessConfig.allowModsLiveAi
                    ? 'border-sky-400/40 bg-sky-500/15 text-sky-200'
                    : 'border-white/15 bg-white/5 text-zinc-300'
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5 inline mr-1" />
                Mods Live AI: {aiAccessConfig.allowModsLiveAi ? 'ALLOWED' : 'BLOCKED'}
              </button>
              {!isFounderAdmin && (
                <span className="text-[11px] text-amber-200">Note: Founder always keeps permanent OG access.</span>
              )}
            </div>
          </div>

          <div className="rounded-2xl border border-white/10 bg-[#100f17] p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-sm font-bold text-white">Grant / Revoke Individual OG Access</h3>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Search player..."
                  className="rounded-lg border border-white/10 bg-[#161422] pl-8 pr-3 py-1.5 text-xs text-white"
                />
              </div>
            </div>

            <div className="overflow-x-auto max-h-[380px]">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-white/10 text-zinc-400">
                  <tr>
                    <th className="py-2 pr-3">Player</th>
                    <th className="py-2 pr-3">Roles / Plan</th>
                    <th className="py-2 pr-3">OG Status</th>
                    <th className="py-2 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {filteredUsers.map((u) => {
                    const isGranted = grantedSet.has(u.uid);
                    const isRevoked = revokedSet.has(u.uid);
                    const isHighPrem = highTierPremiumUids.has(u.uid);
                    const roles = u.roles || [];
                    const isStaff = roles.some((r) => ['founder', 'co_founder', 'main_admin', 'co_admin', 'moderator'].includes(r));
                    const activeOg = !isRevoked && (isGranted || isHighPrem || isStaff);

                    return (
                      <tr key={u.uid}>
                        <td className="py-2.5 pr-3">
                          <div className="font-semibold text-white">{maskPublicDisplayName(u.displayName)}</div>
                          <div className="text-[10px] text-zinc-400">@{u.username} · {u.playerCode || u.uid.slice(0, 8)}</div>
                        </td>
                        <td className="py-2.5 pr-3 text-zinc-300">
                          {roles.join(', ') || 'player'}
                          {isHighPrem && <span className="ml-1.5 text-amber-300 font-semibold">(₹1000+ Pass)</span>}
                          {!isHighPrem && u.isPremium && <span className="ml-1.5 text-purple-300">(Premium)</span>}
                        </td>
                        <td className="py-2.5 pr-3">
                          {isRevoked ? (
                            <span className="rounded bg-rose-500/20 px-2 py-0.5 text-[10px] font-bold text-rose-200">REVOKED</span>
                          ) : activeOg ? (
                            <span className="rounded bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-200">
                              OG ACTIVE {isGranted ? '(VIP)' : isStaff ? '(Staff)' : '(₹1000+)'}
                            </span>
                          ) : (
                            <span className="text-[10px] text-zinc-500">Standard / Pro</span>
                          )}
                        </td>
                        <td className="py-2.5 text-right whitespace-nowrap space-x-1.5">
                          {(!isGranted || isRevoked) && (
                            <button
                              type="button"
                              onClick={() => handleGrantOg(u.uid)}
                              className="rounded-lg bg-amber-500/20 border border-amber-400/40 px-2.5 py-1 text-[10px] font-bold text-amber-200 hover:bg-amber-500/30 cursor-pointer"
                            >
                              Grant OG
                            </button>
                          )}
                          {(activeOg || isGranted) && (
                            <button
                              type="button"
                              onClick={() => handleRevokeOg(u.uid)}
                              className="rounded-lg bg-rose-500/15 border border-rose-400/40 px-2.5 py-1 text-[10px] font-bold text-rose-200 hover:bg-rose-500/25 cursor-pointer"
                            >
                              Revoke OG
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
