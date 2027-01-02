import React, { useEffect, useMemo, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  increment,
  limit,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  Bot,
  Calendar,
  Check,
  CheckCircle2,
  Crown,
  Eye,
  Gamepad2,
  Gift,
  Palette,
  Plus,
  ShieldAlert,
  Sparkles,
  Trash2,
  Trophy,
  Upload,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { db } from '../lib/firebase';
import { maskPublicDisplayName } from '../lib/privacy';
import { formatIstDateTime, formatIstTimeLabel, resolveActiveFestivalTheme, resolveActiveSeason } from '../lib/seasonUtils';
import { clampStr, compressImageToDataUrl, makeSafeId } from '../lib/validation';
import type {
  AiMiniModConfig,
  AiModFlagRecord,
  FestivalThemeItem,
  FestivalThemesConfig,
  MiniGameKey,
  MiniGamesConfig,
  MiniGameScoreRecord,
  Registration,
  SeasonConfig,
  SeasonKey,
  SeasonWinnerRecord,
  UserProfile,
} from '../types';

export type AdminSeasonSection =
  | 'seasonMgr'
  | 'festivalThemesMgr'
  | 'seasonRewardsMgr'
  | 'scrimEligibilityMgr'
  | 'aiMiniModMgr'
  | 'miniGamesMgr';

interface AdminSeasonOpsPanelProps {
  section: AdminSeasonSection;
  usersList: UserProfile[];
  regsList: Registration[];
}

export const AdminSeasonOpsPanel: React.FC<AdminSeasonOpsPanelProps> = ({
  section,
  usersList,
  regsList,
}) => {
  const {
    user,
    isAdmin,
    seasonConfig,
    festivalThemesConfig,
    aiMiniModConfig,
    miniGamesConfig,
  } = useAuth();

  const [seasonDraft, setSeasonDraft] = useState<SeasonConfig>(seasonConfig);
  const [festDraft, setFestDraft] = useState<FestivalThemesConfig>(festivalThemesConfig);
  const [aiDraft, setAiDraft] = useState<AiMiniModConfig>(aiMiniModConfig);
  const [mgDraft, setMgDraft] = useState<MiniGamesConfig>(miniGamesConfig);
  const [winners, setWinners] = useState<SeasonWinnerRecord[]>([]);
  const [flags, setFlags] = useState<AiModFlagRecord[]>([]);
  const [mgScores, setMgScores] = useState<MiniGameScoreRecord[]>([]);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  // Preview theme state (temporary CSS override before publishing)
  const [previewThemeId, setPreviewThemeId] = useState<string | null>(null);

  // Custom theme creator state
  const [customName, setCustomName] = useState('');
  const [customEmoji, setCustomEmoji] = useState('🎉');
  const [customStart, setCustomStart] = useState('2027-02-01T00:00:00+05:30');
  const [customEnd, setCustomEnd] = useState('2027-02-07T23:59:59+05:30');
  const [customPrimary, setCustomPrimary] = useState('#38bdf8');
  const [customSecondary, setCustomSecondary] = useState('#e11d48');
  const [customBg, setCustomBg] = useState('#090d1a');
  const [customBanner, setCustomBanner] = useState('');
  const [customNote, setCustomNote] = useState('');

  useEffect(() => setSeasonDraft(seasonConfig), [seasonConfig]);
  useEffect(() => setFestDraft(festivalThemesConfig), [festivalThemesConfig]);
  useEffect(() => setAiDraft(aiMiniModConfig), [aiMiniModConfig]);
  useEffect(() => setMgDraft(miniGamesConfig), [miniGamesConfig]);

  useEffect(() => {
    if (!isAdmin) return;
    const u1 = onSnapshot(query(collection(db, 'seasonWinners'), limit(50)), (s) => {
      setWinners(
        s.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<SeasonWinnerRecord, 'id'>) }))
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      );
    });
    const u2 = onSnapshot(query(collection(db, 'aiModFlags'), limit(50)), (s) => {
      setFlags(
        s.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<AiModFlagRecord, 'id'>) }))
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      );
    });
    const u3 = onSnapshot(query(collection(db, 'miniGameScores'), limit(60)), (s) => {
      setMgScores(
        s.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<MiniGameScoreRecord, 'id'>) }))
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      );
    });
    return () => {
      u1();
      u2();
      u3();
    };
  }, [isAdmin]);

  // Apply live preview CSS vars temporarily when Admin clicks "Preview"
  useEffect(() => {
    if (!previewThemeId) return;
    const item = festDraft.themes.find((t) => t.id === previewThemeId);
    if (!item) return;
    const root = document.documentElement;
    const prev = {
      bg: root.style.getPropertyValue('--namo-bg'),
      surface: root.style.getPropertyValue('--namo-surface'),
      primary: root.style.getPropertyValue('--namo-primary'),
      secondary: root.style.getPropertyValue('--namo-secondary'),
      text: root.style.getPropertyValue('--namo-text'),
    };
    root.style.setProperty('--namo-bg', item.bgColor);
    root.style.setProperty('--namo-surface', item.surfaceColor);
    root.style.setProperty('--namo-primary', item.primaryColor);
    root.style.setProperty('--namo-secondary', item.secondaryColor);
    root.style.setProperty('--namo-text', item.textColor);
    document.body.style.backgroundColor = item.bgColor;
    return () => {
      root.style.setProperty('--namo-bg', prev.bg);
      root.style.setProperty('--namo-surface', prev.surface);
      root.style.setProperty('--namo-primary', prev.primary);
      root.style.setProperty('--namo-secondary', prev.secondary);
      root.style.setProperty('--namo-text', prev.text);
      document.body.style.backgroundColor = prev.bg;
    };
  }, [previewThemeId, festDraft.themes]);

  const flash = (m: string, isErr = false) => {
    if (isErr) {
      setErr(m);
      setMsg('');
    } else {
      setMsg(m);
      setErr('');
    }
  };

  const saveSetting = async (key: string, config: Record<string, unknown>, label: string) => {
    setBusy(true);
    try {
      await setDoc(doc(db, 'siteSettings', key), {
        key,
        config: { ...config, updatedAt: new Date().toISOString() },
        updatedAt: new Date().toISOString(),
      });
      flash(`${label} saved & published live!`);
    } catch (e) {
      flash(e instanceof Error ? e.message : `Failed to save ${label}.`, true);
    } finally {
      setBusy(false);
    }
  };

  const activeSeason = useMemo(() => resolveActiveSeason(seasonDraft), [seasonDraft]);
  const activeFestival = useMemo(() => resolveActiveFestivalTheme(festDraft), [festDraft]);

  // Auto-computed scrim eligibility list from approved scrim registrations
  const eligibilityRows = useMemo(() => {
    const counts = new Map<string, number>();
    regsList.forEach((r) => {
      if (r.status === 'approved' && r.eventType === 'scrim') {
        counts.set(r.captainUid, (counts.get(r.captainUid) || 0) + 1);
      }
    });
    const minReq = Math.max(1, Number(seasonDraft.minScrimsRequired || 10));
    return usersList
      .map((u) => {
        const played = counts.get(u.uid) || 0;
        return {
          uid: u.uid,
          name: maskPublicDisplayName(u.displayName, undefined, u.username || 'Player'),
          played,
          eligible: played >= minReq,
          points: u.rewardPoints || 0,
        };
      })
      .sort((a, b) => b.played - a.played);
  }, [regsList, usersList, seasonDraft.minScrimsRequired]);

  const queueWinnerCandidate = async (uid: string, name: string, scrimsCompleted: number) => {
    if (winners.filter((w) => w.seasonKey === activeSeason.key).length >= seasonDraft.winnerCountMax) {
      flash(`Maximum ${seasonDraft.winnerCountMax} winners already queued for ${activeSeason.name}.`, true);
      return;
    }
    const existing = winners.find((w) => w.seasonKey === activeSeason.key && w.userId === uid);
    if (existing) {
      flash(`${name} is already in the winners list.`);
      return;
    }
    const now = new Date().toISOString();
    const id = `win_${activeSeason.key}_${uid.slice(0, 10)}`;
    await setDoc(doc(db, 'seasonWinners', id), {
      seasonKey: activeSeason.key,
      seasonName: activeSeason.name,
      userId: uid,
      userName: clampStr(name, 80),
      scrimsCompleted,
      pointsAwarded: seasonDraft.pointsPerWinner,
      status: 'pending',
      createdAt: now,
      updatedAt: now,
    });
    flash(`${name} added to Season Grand Rewards queue (${seasonDraft.pointsPerWinner.toLocaleString('en-IN')} pts).`);
  };

  const approveAndCreditWinner = async (w: SeasonWinnerRecord) => {
    if (w.status === 'credited') return;
    setBusy(true);
    try {
      const now = new Date().toISOString();
      await updateDoc(doc(db, 'users', w.userId), {
        rewardPoints: increment(w.pointsAwarded),
        updatedAt: now,
      });
      await updateDoc(doc(db, 'seasonWinners', w.id), {
        status: 'credited',
        approvedBy: user?.email || 'Admin',
        creditedAt: now,
        updatedAt: now,
      });
      flash(`Approved & credited ${w.pointsAwarded.toLocaleString('en-IN')} Premium Points to ${w.userName}!`);
    } catch (e) {
      flash(e instanceof Error ? e.message : 'Failed to credit points.', true);
    } finally {
      setBusy(false);
    }
  };

  const removeWinner = async (id: string) => {
    await deleteDoc(doc(db, 'seasonWinners', id));
    flash('Winner entry removed.');
  };

  const handleUploadCustomBanner = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageToDataUrl(file, 1000, 0.72);
      setCustomBanner(dataUrl);
      flash('Banner uploaded & ready!');
    } catch (error) {
      flash(error instanceof Error ? error.message : 'Upload failed.', true);
    }
  };

  const addCustomTheme = () => {
    if (!customName.trim()) {
      flash('Enter a name for the custom theme.', true);
      return;
    }
    const item: FestivalThemeItem = {
      id: makeSafeId('fest_custom'),
      name: clampStr(customName, 60),
      scope: 'custom',
      emoji: customEmoji || '🎉',
      startAt: customStart,
      endAt: customEnd,
      autoEnabled: true,
      bgColor: customBg,
      surfaceColor: '#131626',
      primaryColor: customPrimary,
      secondaryColor: customSecondary,
      textColor: '#f8fafc',
      bannerUrl: customBanner || undefined,
      headerNote: customNote || `${customEmoji} ${customName} — NAMO ORG`,
      footerNote: `${customName} Edition · NAMO ORG`,
    };
    setFestDraft((prev) => ({ ...prev, themes: [...prev.themes, item] }));
    setCustomName('');
    setCustomNote('');
    setCustomBanner('');
    flash(`Added custom theme "${item.name}". Click "Save Theme Schedule" to publish.`);
  };

  const creditMiniGamePoints = async (rec: MiniGameScoreRecord) => {
    if (rec.pointsEarned <= 0) return;
    setBusy(true);
    try {
      await updateDoc(doc(db, 'users', rec.userId), {
        rewardPoints: increment(rec.pointsEarned),
        updatedAt: new Date().toISOString(),
      });
      await updateDoc(doc(db, 'miniGameScores', rec.id), { pointsEarned: 0 });
      flash(`Credited ${rec.pointsEarned} pts to ${rec.userName} and marked score settled.`);
    } catch (e) {
      flash(e instanceof Error ? e.message : 'Failed to credit mini game points.', true);
    } finally {
      setBusy(false);
    }
  };

  const activeSeasonWinners = winners.filter((w) => w.seasonKey === activeSeason.key);
  const totalQueuedPoints = activeSeasonWinners.reduce((sum, w) => sum + Number(w.pointsAwarded || 0), 0);

  return (
    <div className="space-y-5">
      {msg && (
        <div className="rounded-xl border border-emerald-400/35 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-100">
          {msg}
        </div>
      )}
      {err && (
        <div className="rounded-xl border border-rose-400/35 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-100">
          {err}
        </div>
      )}

      {/* 1. SEASON MANAGEMENT */}
      {section === 'seasonMgr' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-extrabold text-white inline-flex items-center gap-2">
                <Calendar className="w-5 h-5 text-sky-400" /> 1. Season Management (IST)
              </h2>
              <p className="text-xs text-zinc-400">
                Active right now: <strong className="text-sky-300">{activeSeason.emoji} {activeSeason.name}</strong>
              </p>
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={() => void saveSetting('seasonConfig', seasonDraft as unknown as Record<string, unknown>, 'Season Schedule')}
              className="rounded-xl bg-sky-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-sky-400 cursor-pointer"
            >
              Save Season Schedule
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 rounded-xl border border-white/10 bg-[#100f17] p-4 text-xs">
            <label className="space-y-1">
              <span className="text-zinc-400 font-semibold">Active Season Override</span>
              <select
                value={seasonDraft.activeSeasonOverride}
                onChange={(e) =>
                  setSeasonDraft((p) => ({ ...p, activeSeasonOverride: e.target.value as 'auto' | SeasonKey }))
                }
                className="w-full rounded-lg border border-white/15 bg-[#09090d] px-3 py-2 text-white"
              >
                <option value="auto">Automatic (By IST Dates)</option>
                <option value="winter">Force WINTER ❄️</option>
                <option value="summer">Force SUMMER 🌞</option>
                <option value="monsoon">Force MONSOON 🌧️</option>
              </select>
            </label>
            <label className="flex items-center gap-2 pt-5 text-zinc-200 cursor-pointer">
              <input
                type="checkbox"
                checked={seasonDraft.autoSwitchEnabled}
                onChange={(e) => setSeasonDraft((p) => ({ ...p, autoSwitchEnabled: e.target.checked }))}
              />
              Auto-switch Winter → Summer → Monsoon
            </label>
            <label className="flex items-center gap-2 pt-5 text-zinc-200 cursor-pointer">
              <input
                type="checkbox"
                checked={seasonDraft.countdownEnabled}
                onChange={(e) => setSeasonDraft((p) => ({ ...p, countdownEnabled: e.target.checked }))}
              />
              Show Live IST Countdown Banner
            </label>
          </div>

          <div className="space-y-3">
            {seasonDraft.seasons.map((s, idx) => (
              <div key={s.key} className="rounded-xl border border-white/10 bg-[#100f17] p-4 space-y-3 text-xs">
                <div className="font-bold text-sm text-white">
                  {s.emoji} {s.name} <span className="text-[11px] font-normal text-zinc-400">({s.key.toUpperCase()})</span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <label className="space-y-1">
                    <span className="text-zinc-400">Start Date & Time (IST ISO)</span>
                    <input
                      value={s.startDateIso}
                      onChange={(e) => {
                        const copy = [...seasonDraft.seasons];
                        copy[idx] = { ...s, startDateIso: e.target.value };
                        setSeasonDraft((p) => ({ ...p, seasons: copy }));
                      }}
                      className="w-full rounded-lg border border-white/15 bg-[#09090d] px-3 py-1.5 text-white font-mono"
                    />
                    <span className="text-[10px] text-sky-300">{formatIstDateTime(s.startDateIso)}</span>
                  </label>
                  <label className="space-y-1">
                    <span className="text-zinc-400">End Date & Time (IST ISO) — Admin adjustable</span>
                    <input
                      value={s.endDateIso}
                      onChange={(e) => {
                        const copy = [...seasonDraft.seasons];
                        copy[idx] = { ...s, endDateIso: e.target.value };
                        setSeasonDraft((p) => ({ ...p, seasons: copy }));
                      }}
                      className="w-full rounded-lg border border-white/15 bg-[#09090d] px-3 py-1.5 text-white font-mono"
                    />
                    <span className="text-[10px] text-rose-300">{formatIstDateTime(s.endDateIso)}</span>
                  </label>
                </div>
                <input
                  value={s.bannerHeadline}
                  onChange={(e) => {
                    const copy = [...seasonDraft.seasons];
                    copy[idx] = { ...s, bannerHeadline: e.target.value };
                    setSeasonDraft((p) => ({ ...p, seasons: copy }));
                  }}
                  placeholder="Banner headline"
                  className="w-full rounded-lg border border-white/15 bg-[#09090d] px-3 py-1.5 text-white"
                />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 2. THEME MANAGEMENT (GLOBAL + INDIAN + CUSTOM + PREVIEW) */}
      {section === 'festivalThemesMgr' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-extrabold text-white inline-flex items-center gap-2">
                <Palette className="w-5 h-5 text-pink-400" /> 2. Global & Indian Festival Themes
              </h2>
              <p className="text-xs text-zinc-400">
                Active festival:{' '}
                <strong className="text-amber-300">
                  {activeFestival ? `${activeFestival.emoji} ${activeFestival.name}` : 'None (Default Theme)'}
                </strong>
                {previewThemeId && (
                  <span className="ml-2 rounded bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-200">
                    PREVIEW MODE ACTIVE
                  </span>
                )}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {previewThemeId && (
                <button
                  type="button"
                  onClick={() => setPreviewThemeId(null)}
                  className="rounded-xl border border-amber-400/40 px-3 py-2 text-xs font-bold text-amber-200 cursor-pointer"
                >
                  Exit Preview
                </button>
              )}
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setPreviewThemeId(null);
                  void saveSetting('festivalThemes', festDraft as unknown as Record<string, unknown>, 'Festival Themes');
                }}
                className="rounded-xl bg-purple-600 px-4 py-2 text-xs font-bold text-white hover:bg-purple-500 cursor-pointer"
              >
                Save Theme Schedule
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 rounded-xl border border-white/10 bg-[#100f17] p-4 text-xs">
            <label className="flex items-center gap-2 text-zinc-200 cursor-pointer">
              <input
                type="checkbox"
                checked={festDraft.autoScheduleEnabled}
                onChange={(e) => setFestDraft((p) => ({ ...p, autoScheduleEnabled: e.target.checked }))}
              />
              Enable automatic IST festival theme switching
            </label>
            <label className="flex items-center gap-2 text-zinc-300">
              Manual Override:
              <select
                value={festDraft.manualOverrideId || ''}
                onChange={(e) => setFestDraft((p) => ({ ...p, manualOverrideId: e.target.value || null }))}
                className="rounded-lg border border-white/15 bg-[#09090d] px-2.5 py-1.5 text-white"
              >
                <option value="">None (Follow Auto Schedule)</option>
                {festDraft.themes.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.emoji} {t.name} ({t.scope})
                  </option>
                ))}
              </select>
            </label>
          </div>

          {/* Custom Theme Creator */}
          <div className="rounded-xl border border-sky-400/30 bg-[#100f17] p-4 space-y-3 text-xs">
            <div className="font-bold text-white inline-flex items-center gap-1.5">
              <Plus className="w-4 h-4 text-sky-400" /> Create Custom Theme
            </div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5">
              <input value={customName} onChange={(e) => setCustomName(e.target.value)} placeholder="Theme name" className="rounded-lg border border-white/15 bg-[#09090d] px-3 py-1.5 text-white" />
              <input value={customEmoji} onChange={(e) => setCustomEmoji(e.target.value)} placeholder="Emoji" className="rounded-lg border border-white/15 bg-[#09090d] px-3 py-1.5 text-white" />
              <input value={customStart} onChange={(e) => setCustomStart(e.target.value)} placeholder="Start IST ISO" className="rounded-lg border border-white/15 bg-[#09090d] px-3 py-1.5 text-white font-mono" />
              <input value={customEnd} onChange={(e) => setCustomEnd(e.target.value)} placeholder="End IST ISO" className="rounded-lg border border-white/15 bg-[#09090d] px-3 py-1.5 text-white font-mono" />
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex items-center gap-1.5">BG <input type="color" value={customBg} onChange={(e) => setCustomBg(e.target.value)} /></label>
              <label className="inline-flex items-center gap-1.5">Primary <input type="color" value={customPrimary} onChange={(e) => setCustomPrimary(e.target.value)} /></label>
              <label className="inline-flex items-center gap-1.5">Secondary <input type="color" value={customSecondary} onChange={(e) => setCustomSecondary(e.target.value)} /></label>
              <input value={customNote} onChange={(e) => setCustomNote(e.target.value)} placeholder="Header note" className="flex-1 min-w-[160px] rounded-lg border border-white/15 bg-[#09090d] px-3 py-1.5 text-white" />
              <label className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 cursor-pointer hover:bg-white/10">
                <Upload className="w-3.5 h-3.5" /> Banner
                <input type="file" accept="image/*" onChange={handleUploadCustomBanner} className="hidden" />
              </label>
              <button type="button" onClick={addCustomTheme} className="rounded-lg bg-sky-500 px-3 py-1.5 font-bold text-slate-950 cursor-pointer">
                Add Theme
              </button>
            </div>
          </div>

          {/* All Themes Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {festDraft.themes.map((item) => (
              <div key={item.id} className="rounded-xl border border-white/10 bg-[#100f17] p-3.5 space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <div className="font-bold text-white">
                    {item.emoji} {item.name}
                    <span className="ml-1.5 rounded bg-white/10 px-1.5 py-0.5 text-[9px] uppercase text-zinc-300">
                      {item.scope}
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
                    <span className="h-3.5 w-3.5 rounded-full border border-white/20" style={{ backgroundColor: item.primaryColor }} />
                    <span className="h-3.5 w-3.5 rounded-full border border-white/20" style={{ backgroundColor: item.secondaryColor }} />
                  </div>
                </div>
                <div className="text-[10px] text-zinc-400">
                  {formatIstDateTime(item.startAt)} → {formatIstDateTime(item.endAt)}
                </div>
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <button
                    type="button"
                    onClick={() => setPreviewThemeId(previewThemeId === item.id ? null : item.id)}
                    className="inline-flex items-center gap-1 rounded-lg border border-sky-400/35 bg-sky-500/10 px-2.5 py-1 text-[10px] font-bold text-sky-200 cursor-pointer"
                  >
                    <Eye className="w-3 h-3" /> {previewThemeId === item.id ? 'Previewing' : 'Preview'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setFestDraft((p) => ({ ...p, manualOverrideId: item.id }))}
                    className="inline-flex items-center gap-1 rounded-lg bg-purple-600 px-2.5 py-1 text-[10px] font-bold text-white cursor-pointer"
                  >
                    <Check className="w-3 h-3" /> Activate
                  </button>
                  <label className="ml-auto inline-flex items-center gap-1 text-[10px] text-zinc-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={item.autoEnabled}
                      onChange={(e) =>
                        setFestDraft((p) => ({
                          ...p,
                          themes: p.themes.map((t) => (t.id === item.id ? { ...t, autoEnabled: e.target.checked } : t)),
                        }))
                      }
                    />
                    Auto
                  </label>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 3. PREMIUM REWARDS MANAGEMENT */}
      {section === 'seasonRewardsMgr' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-extrabold text-white inline-flex items-center gap-2">
                <Gift className="w-5 h-5 text-amber-400" /> 3. Season-End Grand Rewards
              </h2>
              <p className="text-xs text-zinc-400">
                Window: <strong className="text-amber-200">{formatIstTimeLabel(seasonDraft.rewardWindowStartIst)} – {formatIstTimeLabel(seasonDraft.rewardWindowEndIst)}</strong> ·{' '}
                Auto Total Pool: <strong className="text-emerald-300">{totalQueuedPoints.toLocaleString('en-IN')} pts</strong> ({activeSeasonWinners.length} selected)
              </p>
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={() => void saveSetting('seasonConfig', seasonDraft as unknown as Record<string, unknown>, 'Reward Settings')}
              className="rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400 cursor-pointer"
            >
              Save Reward Config
            </button>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-5 gap-3 rounded-xl border border-white/10 bg-[#100f17] p-4 text-xs">
            <label className="space-y-1">
              <span className="text-zinc-400">Start (IST HH:MM)</span>
              <input value={seasonDraft.rewardWindowStartIst} onChange={(e) => setSeasonDraft((p) => ({ ...p, rewardWindowStartIst: e.target.value }))} className="w-full rounded-lg border border-white/15 bg-[#09090d] px-2.5 py-1.5 text-white font-mono" />
            </label>
            <label className="space-y-1">
              <span className="text-zinc-400">End (IST HH:MM)</span>
              <input value={seasonDraft.rewardWindowEndIst} onChange={(e) => setSeasonDraft((p) => ({ ...p, rewardWindowEndIst: e.target.value }))} className="w-full rounded-lg border border-white/15 bg-[#09090d] px-2.5 py-1.5 text-white font-mono" />
            </label>
            <label className="space-y-1">
              <span className="text-zinc-400">Min Winners</span>
              <input type="number" min={1} max={50} value={seasonDraft.winnerCountMin} onChange={(e) => setSeasonDraft((p) => ({ ...p, winnerCountMin: Number(e.target.value) || 6 }))} className="w-full rounded-lg border border-white/15 bg-[#09090d] px-2.5 py-1.5 text-white" />
            </label>
            <label className="space-y-1">
              <span className="text-zinc-400">Max Winners</span>
              <input type="number" min={1} max={50} value={seasonDraft.winnerCountMax} onChange={(e) => setSeasonDraft((p) => ({ ...p, winnerCountMax: Number(e.target.value) || 10 }))} className="w-full rounded-lg border border-white/15 bg-[#09090d] px-2.5 py-1.5 text-white" />
            </label>
            <label className="space-y-1">
              <span className="text-zinc-400">Pts / Winner</span>
              <input type="number" min={100} value={seasonDraft.pointsPerWinner} onChange={(e) => setSeasonDraft((p) => ({ ...p, pointsPerWinner: Number(e.target.value) || 100000 }))} className="w-full rounded-lg border border-white/15 bg-[#09090d] px-2.5 py-1.5 text-white" />
            </label>
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-amber-200 cursor-pointer">
            <input type="checkbox" checked={seasonDraft.winnersPublished} onChange={(e) => setSeasonDraft((p) => ({ ...p, winnersPublished: e.target.checked }))} />
            Publish approved winners publicly on Homepage & Player Dashboard banner
          </label>

          <div className="rounded-xl border border-white/10 bg-[#100f17] overflow-hidden">
            <div className="border-b border-white/10 px-4 py-3 text-xs font-bold text-white">
              Queued Winners for {activeSeason.name} ({activeSeasonWinners.length}/{seasonDraft.winnerCountMax})
            </div>
            {activeSeasonWinners.length === 0 ? (
              <p className="p-6 text-center text-xs text-zinc-400">
                No winners queued yet. Go to <strong>Scrim Eligibility</strong> tab to pick eligible players!
              </p>
            ) : (
              <div className="divide-y divide-white/5">
                {activeSeasonWinners.map((w) => (
                  <div key={w.id} className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div>
                      <span className="font-bold text-white">{w.userName}</span>
                      <span className="ml-2 text-zinc-400">{w.scrimsCompleted} scrims</span>
                      <span className="ml-2 font-mono text-amber-300">{w.pointsAwarded.toLocaleString('en-IN')} pts</span>
                    </div>
                    <div className="flex items-center gap-2">
                      {w.status === 'credited' ? (
                        <span className="rounded bg-emerald-500/20 px-2.5 py-1 text-[10px] font-bold text-emerald-300 inline-flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3" /> Credited
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void approveAndCreditWinner(w)}
                          className="rounded-lg bg-emerald-500 px-3 py-1 text-[11px] font-bold text-slate-950 hover:bg-emerald-400 cursor-pointer"
                        >
                          Approve & Credit Pts
                        </button>
                      )}
                      <button type="button" onClick={() => void removeWinner(w.id)} className="text-zinc-400 hover:text-rose-400 cursor-pointer" aria-label="Remove winner">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 4. SCRIMS ELIGIBILITY MANAGEMENT */}
      {section === 'scrimEligibilityMgr' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-extrabold text-white inline-flex items-center gap-2">
                <Trophy className="w-5 h-5 text-emerald-400" /> 4. Scrims Eligibility Tracker
              </h2>
              <p className="text-xs text-zinc-400">
                Auto-tracks approved scrim registrations across all players.
              </p>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <span className="text-zinc-300">Min Scrims:</span>
              <input
                type="number"
                min={1}
                max={200}
                value={seasonDraft.minScrimsRequired}
                onChange={(e) => setSeasonDraft((p) => ({ ...p, minScrimsRequired: Number(e.target.value) || 10 }))}
                className="w-20 rounded-lg border border-white/15 bg-[#09090d] px-2.5 py-1.5 text-white"
              />
              <button
                type="button"
                onClick={() => void saveSetting('seasonConfig', seasonDraft as unknown as Record<string, unknown>, 'Eligibility Requirement')}
                className="rounded-lg bg-emerald-500 px-3 py-1.5 font-bold text-slate-950 cursor-pointer"
              >
                Save
              </button>
            </div>
          </div>

          <div className="rounded-xl border border-white/10 bg-[#100f17] overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-white/5 text-zinc-400">
                <tr>
                  <th className="px-4 py-2.5">Player</th>
                  <th className="px-4 py-2.5">Scrims Completed</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5">Current Pts</th>
                  <th className="px-4 py-2.5">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {eligibilityRows.slice(0, 40).map((row) => (
                  <tr key={row.uid} className="hover:bg-white/5">
                    <td className="px-4 py-2.5 font-semibold text-white">{row.name}</td>
                    <td className="px-4 py-2.5 font-mono text-sky-300">{row.played} / {seasonDraft.minScrimsRequired}</td>
                    <td className="px-4 py-2.5">
                      <span className={`rounded px-2 py-0.5 text-[10px] font-bold ${row.eligible ? 'bg-emerald-500/20 text-emerald-300' : 'bg-white/10 text-zinc-400'}`}>
                        {row.eligible ? 'ELIGIBLE' : 'IN PROGRESS'}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 font-mono text-amber-300">{row.points.toLocaleString('en-IN')}</td>
                    <td className="px-4 py-2.5">
                      <button
                        type="button"
                        onClick={() => void queueWinnerCandidate(row.uid, row.name, row.played)}
                        className="inline-flex items-center gap-1 rounded-lg border border-amber-400/40 bg-amber-500/15 px-2.5 py-1 text-[10px] font-bold text-amber-200 hover:bg-amber-500/25 cursor-pointer"
                      >
                        <Crown className="w-3 h-3" /> Add to Winners
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 5. AI MINI MOD SETTINGS & FLAG QUEUE */}
      {section === 'aiMiniModMgr' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-extrabold text-white inline-flex items-center gap-2">
                <Bot className="w-5 h-5 text-emerald-400" /> 5. AI Mini Mod Settings & Flag Review
              </h2>
              <p className="text-xs text-zinc-400">
                Safety guarantee: AI Mini Mod NEVER bans players or distributes rewards without Admin approval.
              </p>
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={() => void saveSetting('aiMiniMod', aiDraft as unknown as Record<string, unknown>, 'AI Mini Mod Settings')}
              className="rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400 cursor-pointer"
            >
              Save AI Mini Mod
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 rounded-xl border border-white/10 bg-[#100f17] p-4 text-xs">
            {[
              { k: 'enabled' as const, label: 'Enable AI Mini Mod (Master Switch)' },
              { k: 'supportWidgetEnabled' as const, label: 'Show 24/7 Floating Support Widget' },
              { k: 'autoWelcomeEnabled' as const, label: 'Auto-welcome new registered players' },
              { k: 'spamDetectionEnabled' as const, label: 'Detect spam & suspicious links' },
              { k: 'profanityFilterEnabled' as const, label: 'Flag abusive / toxic messages' },
            ].map((item) => (
              <label key={item.k} className="flex items-center gap-2 text-zinc-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={aiDraft[item.k]}
                  onChange={(e) => setAiDraft((p) => ({ ...p, [item.k]: e.target.checked }))}
                />
                {item.label}
              </label>
            ))}
          </div>

          <div className="rounded-xl border border-white/10 bg-[#100f17] p-4 space-y-2 text-xs">
            <label className="font-bold text-white block">Custom Welcome Message</label>
            <textarea
              rows={2}
              value={aiDraft.customWelcomeText}
              onChange={(e) => setAiDraft((p) => ({ ...p, customWelcomeText: e.target.value }))}
              className="w-full rounded-lg border border-white/15 bg-[#09090d] p-2.5 text-white"
            />
          </div>

          <div className="rounded-xl border border-white/10 bg-[#100f17] overflow-hidden">
            <div className="border-b border-white/10 px-4 py-3 text-xs font-bold text-white inline-flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-rose-400" /> Flagged Messages Queue ({flags.filter((f) => f.status === 'open').length} open)
            </div>
            {flags.length === 0 ? (
              <p className="p-6 text-center text-xs text-zinc-400">No suspicious messages flagged yet.</p>
            ) : (
              <div className="divide-y divide-white/5">
                {flags.map((f) => (
                  <div key={f.id} className="px-4 py-3 text-xs space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-bold text-white">{maskPublicDisplayName(f.senderName)}</span>
                        <span className="ml-2 rounded bg-rose-500/20 px-1.5 py-0.5 text-[10px] font-bold text-rose-200 uppercase">
                          {f.severity}
                        </span>
                        <span className="ml-2 text-zinc-400">{f.reason}</span>
                      </div>
                      <div className="flex gap-1.5">
                        {f.status === 'open' && (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                void updateDoc(doc(db, 'aiModFlags', f.id), {
                                  status: 'reviewed',
                                  reviewedBy: user?.email || 'Admin',
                                  updatedAt: new Date().toISOString(),
                                })
                              }
                              className="rounded bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300 cursor-pointer"
                            >
                              Mark Reviewed
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                void updateDoc(doc(db, 'aiModFlags', f.id), {
                                  status: 'dismissed',
                                  reviewedBy: user?.email || 'Admin',
                                  updatedAt: new Date().toISOString(),
                                })
                              }
                              className="rounded bg-white/10 px-2 py-0.5 text-[10px] text-zinc-300 cursor-pointer"
                            >
                              Dismiss
                            </button>
                          </>
                        )}
                        <span className="text-[10px] text-zinc-500 uppercase">{f.status}</span>
                      </div>
                    </div>
                    <div className="rounded bg-black/30 px-2.5 py-1.5 text-zinc-300">{f.messageText}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 6. MINI GAMES MANAGEMENT */}
      {section === 'miniGamesMgr' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-extrabold text-white inline-flex items-center gap-2">
                <Gamepad2 className="w-5 h-5 text-purple-400" /> 6. Mini Games Management
              </h2>
              <p className="text-xs text-zinc-400">
                Control Mini Games availability, daily limits, and approve/credit earned points.
              </p>
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={() => void saveSetting('miniGamesConfig', mgDraft as unknown as Record<string, unknown>, 'Mini Games Settings')}
              className="rounded-xl bg-purple-600 px-4 py-2 text-xs font-bold text-white hover:bg-purple-500 cursor-pointer"
            >
              Save Mini Games Config
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-3 rounded-xl border border-white/10 bg-[#100f17] p-4 text-xs">
            <label className="flex items-center gap-2 text-zinc-200 cursor-pointer">
              <input type="checkbox" checked={mgDraft.enabled} onChange={(e) => setMgDraft((p) => ({ ...p, enabled: e.target.checked }))} />
              Enable Mini Games
            </label>
            <label className="flex items-center gap-2 text-zinc-200 cursor-pointer">
              <input type="checkbox" checked={mgDraft.rewardCreditsEnabled} onChange={(e) => setMgDraft((p) => ({ ...p, rewardCreditsEnabled: e.target.checked }))} />
              Enable Point Rewards
            </label>
            <label className="space-y-1">
              <span className="text-zinc-400">Daily Login Bonus Pts</span>
              <input type="number" min={0} max={100} value={mgDraft.dailyLoginPoints} onChange={(e) => setMgDraft((p) => ({ ...p, dailyLoginPoints: Number(e.target.value) || 0 }))} className="w-full rounded-lg border border-white/15 bg-[#09090d] px-2.5 py-1 text-white" />
            </label>
            <label className="space-y-1">
              <span className="text-zinc-400">Max Rewarded Plays / Day</span>
              <input type="number" min={1} max={30} value={mgDraft.maxRewardedPlaysPerDay} onChange={(e) => setMgDraft((p) => ({ ...p, maxRewardedPlaysPerDay: Number(e.target.value) || 6 }))} className="w-full rounded-lg border border-white/15 bg-[#09090d] px-2.5 py-1 text-white" />
            </label>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2.5 rounded-xl border border-white/10 bg-[#100f17] p-4 text-xs">
            {(['quiz', 'guess', 'rps', 'ttt', 'memory', 'challenge'] as MiniGameKey[]).map((gk) => (
              <label key={gk} className="space-y-1">
                <span className="text-zinc-400 uppercase font-bold">{gk} pts</span>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={mgDraft.gamePoints[gk] ?? 0}
                  onChange={(e) =>
                    setMgDraft((p) => ({
                      ...p,
                      gamePoints: { ...p.gamePoints, [gk]: Math.min(100, Number(e.target.value) || 0) },
                    }))
                  }
                  className="w-full rounded-lg border border-white/15 bg-[#09090d] px-2.5 py-1 text-white"
                />
              </label>
            ))}
          </div>

          <div className="rounded-xl border border-white/10 bg-[#100f17] overflow-hidden">
            <div className="border-b border-white/10 px-4 py-3 text-xs font-bold text-white inline-flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-amber-300" /> Recent Scores & Pending Point Credits ({mgScores.filter((s) => s.pointsEarned > 0).length} pending)
            </div>
            <div className="divide-y divide-white/5 max-h-80 overflow-y-auto">
              {mgScores.slice(0, 25).map((s) => (
                <div key={s.id} className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div>
                    <span className="font-bold text-white">{maskPublicDisplayName(s.userName)}</span>
                    <span className="ml-2 uppercase text-sky-300">{s.gameKey}</span>
                    <span className="ml-2 text-zinc-400">Score {s.score} · {s.playDateIst}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    {s.pointsEarned > 0 ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void creditMiniGamePoints(s)}
                        className="rounded-lg bg-amber-500 px-2.5 py-1 text-[10px] font-bold text-slate-950 cursor-pointer"
                      >
                        Approve +{s.pointsEarned} pts
                      </button>
                    ) : (
                      <span className="text-[10px] text-zinc-500">Settled</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
