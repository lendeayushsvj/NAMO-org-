import React, { useEffect, useMemo, useRef, useState } from 'react';
import { doc, setDoc } from 'firebase/firestore';
import {
  Bot,
  CheckCircle2,
  Crown,
  Globe,
  Lock,
  MessageSquare,
  Pin,
  RotateCcw,
  Send,
  Settings,
  ShieldCheck,
  Sliders,
  Snowflake,
  Sparkles,
  Trash2,
  Zap,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { db } from '../lib/firebase';
import {
  getAiQuotaUsedToday,
  incrementAiQuotaToday,
  resolveUserAiTier,
  type NormalSettingsPrefs,
} from '../lib/aiAccess';
import { LANGUAGE_OPTIONS, type LanguageCode } from '../lib/i18n';
import { THEME_PRESETS } from '../lib/siteDefaults';
import { clampStr, makeSafeId } from '../lib/validation';
import type {
  AiChatMessage,
  AiSuggestedAction,
  AppRoute,
  EsportsEvent,
  LeaderboardEntry,
  PinnedAccentColor,
  PinnedItemKind,
} from '../types';

interface AiChatAndSettingsHubProps {
  events: EsportsEvent[];
  leaderboard: LeaderboardEntry[];
  teamsCount: number;
  hasHighTierPremium: boolean;
  snowEnabled: boolean;
  onToggleSnow: () => void;
  normalSettings: NormalSettingsPrefs;
  onUpdateNormalSettings: (patch: Partial<NormalSettingsPrefs>) => void;
  onNavigate: (route: AppRoute) => void;
  initialMode?: 'chat' | 'live_mod' | 'settings';
}

const CHAT_STORE_KEY = 'namo_ai_chat_history_v1';

const STANDARD_STARTERS = [
  'NAMO ORG kaise use karein?',
  'Daily Scrims aur Sunday Weekly Scrims mein slot kaise book karein?',
  'World Chat me tournament recruit card kaise dalein?',
  'Winter theme ka snow effect kaise band karein?',
];

const PRO_STARTERS = [
  'Free Fire MAX squad ke liye winning rotation strategy batao',
  'Meri team ke liye World Chat recruitment message likho (Hinglish)',
  'BGMI grand final clutch ke liye IGL callouts tips do',
];

const LIVE_MOD_STARTERS = [
  'Ab website me kya add ya improve karna chahiye? Live data dekh kar batao.',
  'Top upcoming tournament ko Home Page ke top pe pin karo.',
  'Aaj raat 9 PM Free Fire MAX daily scrim lobby banao (12 slots).',
  'Ek Winter special tournament announcement post prepare karo.',
  'OG limit 10 se kam karke 6 karne ka action prepare karo.',
];

export const AiChatAndSettingsHub: React.FC<AiChatAndSettingsHubProps> = ({
  events,
  leaderboard,
  teamsCount,
  hasHighTierPremium,
  snowEnabled,
  onToggleSnow,
  normalSettings,
  onUpdateNormalSettings,
  onNavigate,
  initialMode = 'chat',
}) => {
  const {
    user,
    profile,
    isAdmin,
    isFounderAdmin,
    isCoAdmin,
    isAuthorizedModerator,
    aiAccessConfig,
    pinnedItems,
    maintenanceConfig,
    theme,
    language,
    setLanguage,
    t,
    openAuthModal,
  } = useAuth();

  const [mode, setMode] = useState<'chat' | 'live_mod' | 'settings'>(initialMode);
  const [messages, setMessages] = useState<AiChatMessage[]>(() => {
    try {
      const saved = localStorage.getItem(CHAT_STORE_KEY);
      if (saved) return JSON.parse(saved) as AiChatMessage[];
    } catch {
      // ignore
    }
    return [];
  });
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [quotaUsed, setQuotaUsed] = useState(() => getAiQuotaUsedToday());
  const [showPlans, setShowPlans] = useState(false);
  const [executingId, setExecutingId] = useState<string | null>(null);
  const listEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    try {
      localStorage.setItem(CHAT_STORE_KEY, JSON.stringify(messages.slice(-30)));
    } catch {
      // ignore
    }
  }, [messages]);

  useEffect(() => {
    listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, busy]);

  const tierInfo = useMemo(
    () =>
      resolveUserAiTier({
        uid: user?.uid,
        profile,
        isAdmin,
        isFounderAdmin,
        isCoAdmin,
        isAuthorizedModerator,
        hasHighTierPremium,
        config: aiAccessConfig,
      }),
    [user?.uid, profile, isAdmin, isFounderAdmin, isCoAdmin, isAuthorizedModerator, hasHighTierPremium, aiAccessConfig]
  );

  const siteSnapshot = useMemo(() => {
    const activeTournaments = events.filter((e) => e.eventType === 'tournament' && e.status !== 'draft');
    const activeScrims = events.filter((e) => e.eventType === 'scrim' && e.status !== 'draft');
    const openEvents = events.filter((e) => e.status === 'open' || e.status === 'live');
    return {
      totalEvents: events.length,
      activeTournaments: activeTournaments.length,
      activeScrims: activeScrims.length,
      openEvents: openEvents.slice(0, 8).map((e) => ({
        id: e.id,
        title: e.title,
        type: e.eventType,
        game: e.game,
        slots: `${e.filledSlots}/${e.totalSlots}`,
        date: e.eventDate,
        prize: e.prizePool || 'TBD',
      })),
      totalTeams: teamsCount,
      leaderboardEntries: leaderboard.length,
      pinnedCount: pinnedItems.filter((p) => p.active).length,
      pinnedTitles: pinnedItems.filter((p) => p.active).map((p) => p.title).slice(0, 6),
      activeTheme: theme.presetName,
      maintenanceActiveModules: Object.entries(maintenanceConfig.modules || {})
        .filter(([, v]) => Boolean(v))
        .map(([k]) => k),
      ogSeatsUsed: tierInfo.ogSeatsUsed,
      ogMaxSlots: tierInfo.ogMaxSlots,
      ogSeatsRemaining: tierInfo.ogSeatsRemaining,
      ogMinPremiumPriceInr: aiAccessConfig.ogMinPremiumPriceInr || 1000,
    };
  }, [events, teamsCount, leaderboard.length, pinnedItems, theme.presetName, maintenanceConfig.modules, tierInfo, aiAccessConfig.ogMinPremiumPriceInr]);

  const sendMessage = async (textOverride?: string) => {
    const prompt = (textOverride ?? input).trim();
    if (!prompt || busy) return;
    if (mode === 'live_mod' && !tierInfo.canUseLiveMod) {
      setErrorMsg('Live AI Mod is exclusive to Phase 3 (OG Limited).');
      return;
    }
    if (quotaUsed >= tierInfo.dailyLimit) {
      setErrorMsg(`Daily AI quota reached (${tierInfo.dailyLimit}/${tierInfo.dailyLimit}). Try again tomorrow or upgrade your tier.`);
      return;
    }

    setErrorMsg('');
    setStatusMsg('');
    const userMsg: AiChatMessage = {
      id: makeSafeId('u'),
      role: 'user',
      text: prompt,
      mode: mode === 'live_mod' ? 'live_mod' : 'chat',
      tier: tierInfo.tier,
      createdAt: new Date().toISOString(),
    };
    const nextHistory = [...messages, userMsg].slice(-10);
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setBusy(true);

    try {
      const resp = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: prompt,
          tier: tierInfo.tier,
          mode: mode === 'live_mod' ? 'live_mod' : 'chat',
          language: normalSettings.aiReplyLanguage === 'auto' ? language : normalSettings.aiReplyLanguage,
          history: nextHistory.slice(0, -1).map((m) => ({ role: m.role, text: m.text })),
          siteSnapshot: mode === 'live_mod' ? siteSnapshot : {},
        }),
      });
      const data = (await resp.json()) as {
        reply?: string;
        detectedLanguage?: string;
        suggestions?: string[];
        actionType?: AiSuggestedAction['actionType'];
        actionSummary?: string;
        actionPayload?: Record<string, unknown>;
        error?: string;
      };
      if (!resp.ok) {
        throw new Error(data.error || 'NAMO AI server error.');
      }

      const nextUsed = incrementAiQuotaToday();
      setQuotaUsed(nextUsed);

      const botMsg: AiChatMessage = {
        id: makeSafeId('ai'),
        role: 'assistant',
        text: data.reply || 'Done.',
        mode: mode === 'live_mod' ? 'live_mod' : 'chat',
        tier: tierInfo.tier,
        detectedLanguage: data.detectedLanguage,
        suggestions: Array.isArray(data.suggestions) ? data.suggestions : [],
        suggestedAction:
          data.actionType && data.actionType !== 'none'
            ? {
                actionType: data.actionType,
                summary: data.actionSummary || '',
                payload: data.actionPayload || {},
                executed: false,
              }
            : undefined,
        createdAt: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, botMsg]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to reach NAMO AI.');
    } finally {
      setBusy(false);
    }
  };

  const executeSuggestedAction = async (msgId: string, action: AiSuggestedAction) => {
    if (!isAdmin) {
      setErrorMsg('Only Founder Admin or Co-Admin can execute live site actions. You can still share this proposal with staff!');
      return;
    }
    setExecutingId(msgId);
    setErrorMsg('');
    setStatusMsg('');
    const p = action.payload || {};
    const now = new Date().toISOString();

    try {
      if (action.actionType === 'pin_to_top') {
        const pinId = makeSafeId('pin');
        const kind = (['tournament', 'scrim', 'announcement', 'lineup', 'custom'].includes(String(p.kind))
          ? String(p.kind)
          : 'custom') as PinnedItemKind;
        const accentColor = (['sky', 'amber', 'rose', 'emerald', 'purple'].includes(String(p.accentColor))
          ? String(p.accentColor)
          : 'sky') as PinnedAccentColor;
        await setDoc(doc(db, 'pinnedItems', pinId), {
          title: clampStr(String(p.title || 'Featured Highlight'), 160),
          subtitle: clampStr(String(p.subtitle || ''), 280),
          kind,
          targetId: p.targetId ? String(p.targetId) : '',
          badgeLabel: clampStr(String(p.badgeLabel || 'LIVE PIN'), 40),
          accentColor,
          order: 0,
          active: true,
          pinnedBy: user?.email || 'Admin',
          createdAt: now,
          updatedAt: now,
        });
        setStatusMsg('Pinned to the very top of the Home Page!');
      } else if (action.actionType === 'create_lobby') {
        const id = makeSafeId('scrim');
        await setDoc(doc(db, 'events', id), {
          title: clampStr(String(p.title || 'Daily Scrim Lobby'), 120),
          eventType: 'scrim',
          game: clampStr(String(p.game || 'Free Fire MAX'), 60),
          format: 'Squad (4v4)',
          description: 'Scheduled via Live AI Mod.',
          prizePool: 'Practice / Rank Points',
          registrationFee: 'Free',
          eventDate: String(p.eventDate || now.slice(0, 10)),
          eventTime: String(p.eventTime || '21:00'),
          totalSlots: Math.max(4, Number(p.totalSlots || 12)),
          filledSlots: 0,
          status: 'open',
          isActive: true,
          scrimType: (['daily', 'weekly', 'special'].includes(String(p.scrimType)) ? String(p.scrimType) : 'daily'),
          createdAt: now,
          updatedAt: now,
        });
        setStatusMsg('Scrim lobby created & opened!');
      } else if (action.actionType === 'create_draft_tournament') {
        const id = makeSafeId('tour');
        await setDoc(doc(db, 'events', id), {
          title: clampStr(String(p.title || 'New Tournament Draft'), 120),
          eventType: 'tournament',
          game: clampStr(String(p.game || 'Free Fire MAX'), 60),
          format: 'Squad',
          description: 'Created as draft by Live AI Mod.',
          prizePool: clampStr(String(p.prizePool || 'TBD'), 60),
          registrationFee: 'Free',
          eventDate: String(p.eventDate || now.slice(0, 10)),
          totalSlots: Math.max(4, Number(p.totalSlots || 48)),
          filledSlots: 0,
          status: 'draft',
          isDraft: true,
          isActive: true,
          scope: String(p.scope || 'national'),
          createdAt: now,
          updatedAt: now,
        });
        setStatusMsg('Draft tournament saved! Review & publish from Admin Panel.');
      } else if (action.actionType === 'create_announcement') {
        const id = makeSafeId('upd');
        await setDoc(doc(db, 'updateCenter', id), {
          title: clampStr(String(p.title || 'NAMO ORG Update'), 140),
          description: clampStr(String(p.description || ''), 600),
          category: (['feature', 'tournament', 'maintenance', 'premium', 'community'].includes(String(p.category))
            ? String(p.category)
            : 'community'),
          published: true,
          createdBy: user?.email || 'Admin',
          createdAt: now,
          updatedAt: now,
        });
        setStatusMsg('Update announcement published!');
      } else if (action.actionType === 'create_task') {
        const id = makeSafeId('task');
        await setDoc(doc(db, 'workspaceTasks', id), {
          title: clampStr(String(p.title || 'Moderator Task'), 140),
          description: 'Assigned via Live AI Mod.',
          assigneeName: clampStr(String(p.assigneeName || 'Moderators'), 60),
          priority: (['low', 'medium', 'high'].includes(String(p.priority)) ? String(p.priority) : 'medium'),
          status: 'todo',
          createdBy: user?.email || 'Admin',
          createdAt: now,
          updatedAt: now,
        });
        setStatusMsg('Task added to Staff HQ Workspace!');
      } else if (action.actionType === 'create_poll') {
        const id = makeSafeId('poll');
        const opts = Array.isArray(p.options) ? p.options : ['Yes', 'No'];
        await setDoc(doc(db, 'workspacePolls', id), {
          question: clampStr(String(p.question || 'Staff Poll'), 200),
          options: opts.slice(0, 6).map((label, idx) => ({ id: `opt_${idx}`, label: String(label), votes: [] })),
          createdBy: user?.email || 'Admin',
          closed: false,
          createdAt: now,
          updatedAt: now,
        });
        setStatusMsg('Staff poll created in HQ Workspace!');
      } else if (action.actionType === 'update_og_slots') {
        const nextSlots = Math.max(0, Math.min(500, Math.floor(Number(p.ogMaxSlots ?? aiAccessConfig.ogMaxSlots))));
        await setDoc(
          doc(db, 'siteSettings', 'aiAccess'),
          {
            key: 'aiAccess',
            config: { ...aiAccessConfig, ogMaxSlots: nextSlots, updatedAt: now },
            updatedAt: now,
          },
          { merge: true }
        );
        setStatusMsg(`OG Limited seat cap updated to ${nextSlots}!`);
      } else if (action.actionType === 'update_theme') {
        const found = THEME_PRESETS.find((t) => t.presetId === String(p.presetId));
        if (found) {
          await setDoc(
            doc(db, 'siteSettings', 'theme'),
            { key: 'theme', config: found, updatedAt: now },
            { merge: true }
          );
          setStatusMsg(`Theme switched live to ${found.presetName}!`);
        }
      } else if (action.actionType === 'toggle_maintenance') {
        const modKey = String(p.module || 'site');
        const nextModules = { ...maintenanceConfig.modules, [modKey]: Boolean(p.enabled) };
        await setDoc(
          doc(db, 'siteSettings', 'maintenance'),
          {
            key: 'maintenance',
            config: {
              ...maintenanceConfig,
              modules: nextModules,
              message: String(p.message || maintenanceConfig.message),
              updatedAt: now,
            },
            updatedAt: now,
          },
          { merge: true }
        );
        setStatusMsg(`Maintenance for '${modKey}' set to ${p.enabled ? 'ON' : 'OFF'}.`);
      } else {
        setStatusMsg('Proposal saved in chat. Copy it for your next update!');
      }

      setMessages((prev) =>
        prev.map((m) =>
          m.id === msgId && m.suggestedAction
            ? { ...m, suggestedAction: { ...m.suggestedAction, executed: true } }
            : m
        )
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not execute action.');
    } finally {
      setExecutingId(null);
    }
  };

  const applyLiveThemeQuick = async (presetId: string) => {
    if (!isAdmin) return;
    const found = THEME_PRESETS.find((t) => t.presetId === presetId);
    if (!found) return;
    try {
      await setDoc(
        doc(db, 'siteSettings', 'theme'),
        { key: 'theme', config: found, updatedAt: new Date().toISOString() },
        { merge: true }
      );
      setStatusMsg(`Live theme switched to ${found.presetName}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not change theme.');
    }
  };

  const starters =
    mode === 'live_mod'
      ? LIVE_MOD_STARTERS
      : tierInfo.tier === 'pro'
        ? [...PRO_STARTERS, STANDARD_STARTERS[0]]
        : STANDARD_STARTERS;

  const visibleMessages = messages.filter((m) => (mode === 'live_mod' ? m.mode === 'live_mod' : m.mode === 'chat'));

  return (
    <div className="mx-auto max-w-5xl pb-20 space-y-6">
      {/* Header */}
      <div className="rounded-2xl border border-sky-400/30 bg-gradient-to-r from-[#0e1b30]/95 via-[#131127]/95 to-[#211021]/95 p-6 shadow-xl">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-md border border-sky-400/40 bg-sky-500/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-sky-200">
                <Bot className="w-3.5 h-3.5" />
                NAMO AI Hub
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                  tierInfo.tier === 'og'
                    ? 'border-amber-400/50 bg-amber-500/20 text-amber-200'
                    : tierInfo.tier === 'pro'
                      ? 'border-purple-400/50 bg-purple-500/20 text-purple-200'
                      : 'border-white/15 bg-white/10 text-zinc-200'
                }`}
              >
                {tierInfo.tier === 'og' && <Crown className="w-3 h-3" />}
                {tierInfo.label}
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
              {t('ai.title', 'AI Chat Tool, Live AI Mod & Normal Settings')}
            </h1>
            <p className="text-xs sm:text-sm text-zinc-300 max-w-2xl">
              {tierInfo.reason} Daily usage: {quotaUsed}/{tierInfo.dailyLimit > 900 ? '∞' : tierInfo.dailyLimit} · OG Limited Seats: {tierInfo.ogSeatsRemaining}/{tierInfo.ogMaxSlots} left.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setShowPlans((p) => !p)}
            className="inline-flex items-center gap-1.5 self-start md:self-auto rounded-lg border border-amber-400/40 bg-amber-500/15 px-3.5 py-2 text-xs font-bold text-amber-200 hover:bg-amber-500/25 cursor-pointer"
          >
            <Zap className="w-3.5 h-3.5" />
            {showPlans ? 'Hide 3 Phases' : 'View 3 Phases (OG)'}
          </button>
        </div>

        {/* Mode Switcher */}
        <div className="mt-5 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setMode('chat')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition-colors cursor-pointer ${
              mode === 'chat'
                ? 'bg-sky-500 text-slate-950'
                : 'border border-white/10 bg-black/30 text-zinc-200 hover:bg-white/10'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5" />
            {t('ai.tabChat', 'AI Chat Mode')}
          </button>
          <button
            type="button"
            onClick={() => setMode('live_mod')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition-colors cursor-pointer ${
              mode === 'live_mod'
                ? 'bg-gradient-to-r from-amber-500 to-rose-500 text-slate-950'
                : 'border border-amber-400/35 bg-amber-500/10 text-amber-200 hover:bg-amber-500/20'
            }`}
          >
            {tierInfo.canUseLiveMod ? <ShieldCheck className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
            {t('ai.tabLiveMod', 'Live AI Mod (OG)')}
          </button>
          <button
            type="button"
            onClick={() => setMode('settings')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition-colors cursor-pointer ${
              mode === 'settings'
                ? 'bg-purple-600 text-white'
                : 'border border-white/10 bg-black/30 text-zinc-200 hover:bg-white/10'
            }`}
          >
            <Settings className="w-3.5 h-3.5" />
            {t('ai.tabSettings', 'Normal Settings Mode')}
          </button>
        </div>
      </div>

      {/* 3 Phases / Plans Overview */}
      {showPlans && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className={`rounded-2xl border p-5 space-y-2 ${tierInfo.tier === 'standard' ? 'border-sky-400/60 bg-sky-500/10' : 'border-white/10 bg-[#100f17]'}`}>
            <div className="text-xs font-bold uppercase text-sky-300">Phase 1 · Standard</div>
            <div className="text-xl font-extrabold text-white">Free</div>
            <ul className="text-xs text-zinc-300 space-y-1.5 pt-1">
              <li>• Normal Settings Mode (Language, Snow, Compact UI)</li>
              <li>• AI Chat Helper in your own language</li>
              <li>• {aiAccessConfig.standardDailyLimit} AI messages / day</li>
            </ul>
          </div>
          <div className={`rounded-2xl border p-5 space-y-2 ${tierInfo.tier === 'pro' ? 'border-purple-400/60 bg-purple-500/10' : 'border-white/10 bg-[#100f17]'}`}>
            <div className="text-xs font-bold uppercase text-purple-300">Phase 2 · Pro</div>
            <div className="text-xl font-extrabold text-white">Premium</div>
            <ul className="text-xs text-zinc-300 space-y-1.5 pt-1">
              <li>• Everything in Phase 1</li>
              <li>• Esports tactics, IGL strategy & LFG writer</li>
              <li>• {aiAccessConfig.proDailyLimit} AI messages / day</li>
            </ul>
            <button
              type="button"
              onClick={() => onNavigate('premium')}
              className="mt-2 rounded-lg bg-purple-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-purple-500 cursor-pointer"
            >
              Explore Premium
            </button>
          </div>
          <div className={`rounded-2xl border p-5 space-y-2 ${tierInfo.tier === 'og' ? 'border-amber-400/70 bg-gradient-to-br from-amber-500/15 to-rose-500/15' : 'border-amber-400/30 bg-[#141016]'}`}>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase text-amber-300">Phase 3 · OG Limited</span>
              <span className="rounded bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-200">
                {tierInfo.ogSeatsRemaining}/{tierInfo.ogMaxSlots} left
              </span>
            </div>
            <div className="text-xl font-extrabold text-white">
              ₹{aiAccessConfig.ogMinPremiumPriceInr || 1000}+ Pass / Staff
            </div>
            <ul className="text-xs text-zinc-200 space-y-1.5 pt-1">
              <li>• Founder, Co-Founder, Admins & Mods</li>
              <li>• Limited ₹{aiAccessConfig.ogMinPremiumPriceInr || 1000}+ Premium buyers</li>
              <li>• Full Live AI Mod site advisor & action previews</li>
              <li>• Admin can lower seats or revoke anytime</li>
            </ul>
          </div>
        </div>
      )}

      {statusMsg && (
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}
      {errorMsg && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200">
          {errorMsg}
        </div>
      )}

      {/* NORMAL SETTINGS MODE */}
      {mode === 'settings' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="rounded-2xl border border-white/10 bg-[#100f17] p-5 space-y-4">
            <div className="flex items-center gap-2 text-sm font-bold text-white">
              <Sliders className="w-4 h-4 text-sky-400" />
              Display & Experience
            </div>

            <div className="flex items-center justify-between gap-3 border-b border-white/5 pb-3">
              <div>
                <div className="text-xs font-semibold text-white">Winter Snowfall Effect ❄️</div>
                <div className="text-[11px] text-zinc-400">Toggle falling snowflakes for smoother battery / FPS</div>
              </div>
              <button
                type="button"
                onClick={onToggleSnow}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer ${
                  snowEnabled ? 'bg-sky-500 text-slate-950' : 'border border-white/15 bg-white/5 text-zinc-300'
                }`}
              >
                <Snowflake className="w-3.5 h-3.5 inline mr-1" />
                {snowEnabled ? 'ON' : 'OFF'}
              </button>
            </div>

            <div className="flex items-center justify-between gap-3 border-b border-white/5 pb-3">
              <div>
                <div className="text-xs font-semibold text-white">Compact Layout Mode</div>
                <div className="text-[11px] text-zinc-400">Tighter spacing for smaller mobile screens</div>
              </div>
              <button
                type="button"
                onClick={() => onUpdateNormalSettings({ compactMode: !normalSettings.compactMode })}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer ${
                  normalSettings.compactMode ? 'bg-purple-600 text-white' : 'border border-white/15 bg-white/5 text-zinc-300'
                }`}
              >
                {normalSettings.compactMode ? 'ON' : 'OFF'}
              </button>
            </div>

            <div className="flex items-center justify-between gap-3 border-b border-white/5 pb-3">
              <div>
                <div className="text-xs font-semibold text-white">Reduced Motion (Low-Data)</div>
                <div className="text-[11px] text-zinc-400">Minimize animations across the site</div>
              </div>
              <button
                type="button"
                onClick={() => onUpdateNormalSettings({ reducedMotion: !normalSettings.reducedMotion })}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer ${
                  normalSettings.reducedMotion ? 'bg-emerald-500 text-slate-950' : 'border border-white/15 bg-white/5 text-zinc-300'
                }`}
              >
                {normalSettings.reducedMotion ? 'ON' : 'OFF'}
              </button>
            </div>

            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-semibold text-white">Show Floating AI Button</div>
                <div className="text-[11px] text-zinc-400">Quick-launch AI Chat from any page</div>
              </div>
              <button
                type="button"
                onClick={() => onUpdateNormalSettings({ showFloatingAiButton: !normalSettings.showFloatingAiButton })}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer ${
                  normalSettings.showFloatingAiButton ? 'bg-sky-500 text-slate-950' : 'border border-white/15 bg-white/5 text-zinc-300'
                }`}
              >
                {normalSettings.showFloatingAiButton ? 'ON' : 'OFF'}
              </button>
            </div>
          </div>

          <div className="rounded-2xl border border-white/10 bg-[#100f17] p-5 space-y-4">
            <div className="flex items-center gap-2 text-sm font-bold text-white">
              <Globe className="w-4 h-4 text-purple-400" />
              Language & AI Preferences
            </div>

            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-zinc-200">Website Language</span>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value as LanguageCode)}
                className="w-full rounded-lg border border-white/10 bg-[#161422] px-3 py-2 text-xs text-white"
              >
                {LANGUAGE_OPTIONS.map((opt) => (
                  <option key={opt.code} value={opt.code}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-zinc-200">AI Reply Language</span>
              <select
                value={normalSettings.aiReplyLanguage}
                onChange={(e) =>
                  onUpdateNormalSettings({
                    aiReplyLanguage: e.target.value as NormalSettingsPrefs['aiReplyLanguage'],
                  })
                }
                className="w-full rounded-lg border border-white/10 bg-[#161422] px-3 py-2 text-xs text-white"
              >
                <option value="auto">Auto-match my message (Recommended)</option>
                <option value="hinglish">Hinglish (Roman Hindi + English)</option>
                <option value="hi">Hindi (हिंदी)</option>
                <option value="mr">Marathi (मराठी)</option>
                <option value="en">English</option>
              </select>
            </label>

            <div className="flex items-center justify-between gap-3 pt-1">
              <div>
                <div className="text-xs font-semibold text-white">Popup Notification Toasts</div>
                <div className="text-[11px] text-zinc-400">Live match & admin alerts</div>
              </div>
              <button
                type="button"
                onClick={() => onUpdateNormalSettings({ notificationToasts: !normalSettings.notificationToasts })}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer ${
                  normalSettings.notificationToasts ? 'bg-amber-500 text-slate-950' : 'border border-white/15 bg-white/5 text-zinc-300'
                }`}
              >
                {normalSettings.notificationToasts ? 'ON' : 'OFF'}
              </button>
            </div>

            {isAdmin && (
              <div className="border-t border-white/10 pt-3 space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-amber-200">
                  Admin Quick Live Theme
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {THEME_PRESETS.slice(0, 5).map((preset) => (
                    <button
                      key={preset.presetId}
                      type="button"
                      onClick={() => applyLiveThemeQuick(preset.presetId)}
                      className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium cursor-pointer ${
                        theme.presetId === preset.presetId
                          ? 'border-sky-400 bg-sky-500/20 text-sky-100'
                          : 'border-white/10 bg-white/5 text-zinc-300 hover:bg-white/10'
                      }`}
                    >
                      {preset.presetName}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* LIVE AI MOD LOCK SCREEN (Non-OG) */}
      {mode === 'live_mod' && !tierInfo.canUseLiveMod && (
        <div className="rounded-2xl border border-amber-400/40 bg-gradient-to-br from-[#1b130e] via-[#13101d] to-[#1f0f1b] p-8 text-center space-y-4">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-amber-400/40 bg-amber-500/15 text-amber-300">
            <Lock className="w-7 h-7" />
          </div>
          <h2 className="text-xl font-extrabold text-white">Phase 3 · OG Live AI Mod is Strictly Limited</h2>
          <p className="mx-auto max-w-lg text-sm text-zinc-300 leading-relaxed">
            Live AI Mod monitors the entire NAMO ORG platform, advises what to add next in your own language, and prepares live admin actions. Reserved exclusively for Founder Admin, Co-Founder, Admins, Authorized Moderators, and limited ₹{aiAccessConfig.ogMinPremiumPriceInr || 1000}+ Premium pass holders.
          </p>
          <div className="inline-flex items-center gap-2 rounded-lg border border-amber-400/35 bg-amber-500/10 px-4 py-2 text-xs font-bold text-amber-200">
            <Crown className="w-4 h-4" />
            Limited OG Seats Remaining: {tierInfo.ogSeatsRemaining} / {tierInfo.ogMaxSlots}
          </div>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            {!user && (
              <button
                type="button"
                onClick={openAuthModal}
                className="rounded-lg bg-sky-500 px-4 py-2.5 text-xs font-bold text-slate-950 hover:bg-sky-400 cursor-pointer"
              >
                Sign In to Check Eligibility
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigate('premium')}
              className="rounded-lg bg-amber-500 px-4 py-2.5 text-xs font-bold text-slate-950 hover:bg-amber-400 cursor-pointer"
            >
              Upgrade to ₹{aiAccessConfig.ogMinPremiumPriceInr || 1000}+ Premium
            </button>
            <button
              type="button"
              onClick={() => setMode('chat')}
              className="rounded-lg border border-white/15 px-4 py-2.5 text-xs font-semibold text-zinc-200 hover:bg-white/10 cursor-pointer"
            >
              Use AI Chat Mode Instead
            </button>
          </div>
        </div>
      )}

      {/* CHAT & LIVE AI MOD CONSOLE */}
      {(mode === 'chat' || (mode === 'live_mod' && tierInfo.canUseLiveMod)) && (
        <div className="rounded-2xl border border-white/10 bg-[#0d0d16] overflow-hidden flex flex-col">
          {/* Live Mod context strip */}
          {mode === 'live_mod' && (
            <div className="border-b border-amber-400/20 bg-amber-500/10 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-amber-100">
              <div className="flex flex-wrap items-center gap-3">
                <span className="font-bold inline-flex items-center gap-1">
                  <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                  Live Context Active
                </span>
                <span>Events: {siteSnapshot.totalEvents}</span>
                <span>Teams: {siteSnapshot.totalTeams}</span>
                <span>Pins: {siteSnapshot.pinnedCount}</span>
                <span>OG Cap: {siteSnapshot.ogSeatsUsed}/{siteSnapshot.ogMaxSlots}</span>
              </div>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => onNavigate('admin')}
                  className="text-amber-200 underline hover:text-white cursor-pointer"
                >
                  Open OG & Pin Controls
                </button>
              )}
            </div>
          )}

          {/* Messages */}
          <div className="max-h-[460px] min-h-[300px] overflow-y-auto p-4 sm:p-5 space-y-4">
            {visibleMessages.length === 0 ? (
              <div className="space-y-4 py-6 text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-sky-400/35 bg-sky-500/15 text-sky-300">
                  <Bot className="w-6 h-6" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-base font-bold text-white">
                    {mode === 'live_mod'
                      ? 'Live AI Mod Ready — Apni Language Mein Batao!'
                      : 'Ask NAMO AI Anything'}
                  </h3>
                  <p className="text-xs text-zinc-400 max-w-md mx-auto">
                    {mode === 'live_mod'
                      ? 'Hinglish, Hindi, Marathi ya English mein likho — kya add karna hai, kya pin karna hai, ya kya fix karna hai.'
                      : aiAccessConfig.welcomeMessage}
                  </p>
                </div>
                <div className="flex flex-wrap justify-center gap-2 pt-1">
                  {starters.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => sendMessage(s)}
                      className="rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-left text-xs text-zinc-200 hover:border-sky-400/40 hover:bg-sky-500/10 cursor-pointer"
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              visibleMessages.map((m) => (
                <div key={m.id} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                  <div
                    className={`max-w-[88%] sm:max-w-[78%] rounded-2xl px-4 py-3 text-sm leading-relaxed space-y-2.5 ${
                      m.role === 'user'
                        ? 'bg-sky-600 text-white'
                        : 'border border-white/10 bg-[#151424] text-zinc-100'
                    }`}
                  >
                    <div className="whitespace-pre-wrap">{m.text}</div>

                    {/* Action preview inside Live AI Mod */}
                    {m.suggestedAction && m.suggestedAction.actionType !== 'none' && (
                      <div className="rounded-xl border border-amber-400/40 bg-amber-500/10 p-3 space-y-2 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-amber-200 inline-flex items-center gap-1 uppercase">
                            <Pin className="w-3.5 h-3.5" />
                            Action: {m.suggestedAction.actionType.replace(/_/g, ' ')}
                          </span>
                          {m.suggestedAction.executed && (
                            <span className="text-emerald-300 font-bold">Executed ✓</span>
                          )}
                        </div>
                        {m.suggestedAction.summary && (
                          <div className="text-zinc-200">{m.suggestedAction.summary}</div>
                        )}
                        {!m.suggestedAction.executed && isAdmin && m.suggestedAction.actionType !== 'dev_proposal' && (
                          <button
                            type="button"
                            disabled={executingId === m.id}
                            onClick={() => executeSuggestedAction(m.id, m.suggestedAction!)}
                            className="rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-60 cursor-pointer"
                          >
                            {executingId === m.id ? 'Executing...' : 'Confirm & Execute Live'}
                          </button>
                        )}
                        {!isAdmin && (
                          <div className="text-[11px] text-amber-200/80">
                            Share this action draft with Founder Admin / Co-Admin to execute live.
                          </div>
                        )}
                      </div>
                    )}

                    {/* Follow-up suggestions */}
                    {m.role === 'assistant' && m.suggestions && m.suggestions.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {m.suggestions.map((s) => (
                          <button
                            key={s}
                            type="button"
                            onClick={() => sendMessage(s)}
                            className="rounded-lg border border-sky-400/30 bg-sky-500/10 px-2.5 py-1 text-[11px] text-sky-200 hover:bg-sky-500/20 cursor-pointer"
                          >
                            {s}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}
            {busy && (
              <div className="flex justify-start">
                <div className="rounded-2xl border border-white/10 bg-[#151424] px-4 py-2.5 text-xs text-zinc-300 inline-flex items-center gap-2">
                  <RotateCcw className="w-3.5 h-3.5 animate-spin text-sky-400" />
                  Thinking...
                </div>
              </div>
            )}
            <div ref={listEndRef} />
          </div>

          {/* Input Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage();
            }}
            className="border-t border-white/10 bg-[#0b0b13] p-3 flex items-center gap-2"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={
                mode === 'live_mod'
                  ? 'Apni language me likho: "Top pe winter cup pin karo" ya "Ab kya add karu?"'
                  : 'Ask anything in Hinglish, Hindi, Marathi, or English...'
              }
              maxLength={1800}
              className="flex-1 rounded-xl border border-white/10 bg-[#141322] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-sky-400 focus:outline-none"
            />
            {visibleMessages.length > 0 && (
              <button
                type="button"
                onClick={() => setMessages((prev) => prev.filter((m) => (mode === 'live_mod' ? m.mode !== 'live_mod' : m.mode !== 'chat')))}
                title="Clear conversation"
                aria-label="Clear conversation"
                className="rounded-xl border border-white/10 bg-white/5 p-2.5 text-zinc-400 hover:text-rose-300 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
            <button
              type="submit"
              disabled={busy || !input.trim()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-sky-500 px-4 py-2.5 text-xs font-bold text-slate-950 hover:bg-sky-400 disabled:opacity-50 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              Send
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
