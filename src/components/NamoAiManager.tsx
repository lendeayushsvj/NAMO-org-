import React, { useEffect, useState } from 'react';
import {
  collection,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  setDoc,
} from 'firebase/firestore';
import {
  BarChart3,
  Bot,
  CheckCircle2,
  Loader2,
  Mic,
  MicOff,
  Send,
  Sparkles,
  XCircle,
  Zap,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { db } from '../lib/firebase';
import { DEFAULT_MAINTENANCE_CONFIG, DEFAULT_PREMIUM_CONFIG, DEFAULT_THEME } from '../lib/siteDefaults';
import { clampStr, formatDateTime, makeSafeId } from '../lib/validation';
import type {
  AiActionLog,
  AiDailyReport,
  EsportsEvent,
  Team,
  UserProfile,
} from '../types';

interface AiCommandPreview {
  intent: string;
  module: string;
  actionType:
    | 'create_lobby'
    | 'create_draft_tournament'
    | 'create_scrim_poll'
    | 'assign_coach_role'
    | 'update_premium_price'
    | 'assign_idp'
    | 'update_theme'
    | 'create_poll'
    | 'create_task'
    | 'toggle_maintenance'
    | 'create_announcement'
    | 'analytics_query'
    | 'dev_proposal'
    | 'info_only';
  summary: string;
  requiresConfirmation: boolean;
  reply: string;
  payload: Record<string, unknown>;
}

interface NamoAiManagerProps {
  mode: 'command' | 'reports';
  events: EsportsEvent[];
  teams: Team[];
  usersList: UserProfile[];
  onRefreshPublic: () => void;
}

const QUICK_PROMPTS = [
  'Aaj 1 PM Free Fire MAX scrim poll banao 4 teams',
  'Aaj 5 PM Free Fire MAX lobby create karo 12 slots',
  'Ek Maharashtra State Cup draft tournament banao 24 slots prize 10000',
  'Assign @username as Free Fire Coach',
  'Premium price ₹99 kar do for 7 days',
  'Check active users and suggest next steps',
];

export const NamoAiManager: React.FC<NamoAiManagerProps> = ({
  mode,
  events,
  teams,
  usersList,
  onRefreshPublic,
}) => {
  const { user, isFounderAdmin, isAdmin, language, maintenanceConfig, premiumConfig } = useAuth();
  const [command, setCommand] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [preview, setPreview] = useState<AiCommandPreview | null>(null);
  const [actionLogs, setActionLogs] = useState<AiActionLog[]>([]);
  const [reports, setReports] = useState<AiDailyReport[]>([]);
  const [periodHours, setPeriodHours] = useState<12 | 24>(24);
  const [modelTier, setModelTier] = useState<'fast' | 'pro'>('fast');
  const [lastModelUsed, setLastModelUsed] = useState('');
  const [listening, setListening] = useState(false);

  const toggleVoiceInput = () => {
    const w = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      };
    };
    const Rec = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Rec) {
      setErr('Voice input is not supported in this browser. Try Chrome on Android or Desktop.');
      return;
    }
    try {
      const rec = new Rec();
      rec.lang = language === 'mr' ? 'mr-IN' : language === 'hi' || language === 'hinglish' ? 'hi-IN' : 'en-IN';
      rec.interimResults = false;
      setListening(true);
      setErr('');
      rec.onresult = (e) => {
        const transcript = e.results?.[0]?.[0]?.transcript || '';
        if (transcript) {
          setCommand((prev) => (prev ? `${prev} ${transcript}` : transcript));
        }
      };
      rec.onerror = () => setListening(false);
      rec.onend = () => setListening(false);
      rec.start();
    } catch {
      setListening(false);
    }
  };

  useEffect(() => {
    if (!isAdmin) return;
    if (mode === 'command') {
      void getDocs(query(collection(db, 'aiActionLogs'), orderBy('createdAt', 'desc'), limit(25)))
        .then((s) => setActionLogs(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AiActionLog, 'id'>) }))))
        .catch(() => undefined);
    } else {
      void getDocs(query(collection(db, 'aiReports'), orderBy('createdAt', 'desc'), limit(15)))
        .then((s) => setReports(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AiDailyReport, 'id'>) }))))
        .catch(() => undefined);
    }
  }, [mode, isAdmin]);

  const computeLiveMetrics = () => {
    const now = Date.now();
    const h12 = now - 12 * 3600 * 1000;
    const h24 = now - 24 * 3600 * 1000;
    const active12h = usersList.filter((u) => new Date(u.lastActiveAt || u.lastLoginAt || 0).getTime() >= h12).length;
    const active24h = usersList.filter((u) => new Date(u.lastActiveAt || u.lastLoginAt || 0).getTime() >= h24).length;
    const openEvents = events.filter((e) => !e.isDraft && (e.status === 'open' || e.status === 'live')).length;
    const draftEvents = events.filter((e) => e.isDraft || e.status === 'draft').length;
    return {
      totalUsers: usersList.length,
      activeLast12h: active12h,
      activeLast24h: active24h,
      totalTeams: teams.length,
      totalEvents: events.length,
      openEvents,
      draftEvents,
      monthlyPremiumPriceInr: premiumConfig.monthlyPrice,
    };
  };

  const logAction = async (entry: Omit<AiActionLog, 'id'>) => {
    const id = makeSafeId('ailog');
    await setDoc(doc(db, 'aiActionLogs', id), entry);
    setActionLogs((prev) => [{ id, ...entry }, ...prev]);
  };

  const handleAskAi = async (promptText?: string) => {
    const text = (promptText ?? command).trim();
    if (!text) return;
    setBusy(true);
    setErr('');
    setStatusMsg('');
    setPreview(null);
    try {
      const resp = await fetch('/api/ai/command', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          command: text,
          language,
          modelTier,
          contextSummary: computeLiveMetrics(),
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'NAMO AI request failed.');
      const res = data.result as AiCommandPreview;
      setLastModelUsed(String(data.modelUsed || (modelTier === 'pro' ? 'gemini-4-neon' : 'gemini-helium')));
      setPreview(res);
      if (user) {
        await logAction({
          command: clampStr(text, 400),
          intent: clampStr(res.intent || 'command', 100),
          module: clampStr(res.module || 'general', 60),
          summary: clampStr(res.summary || '', 400),
          status: 'previewed',
          executedBy: user.email || 'Admin',
          createdAt: new Date().toISOString(),
        });
      }
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Failed to reach NAMO AI server.');
    } finally {
      setBusy(false);
    }
  };

  const handleExecutePreview = async () => {
    if (!preview || !user) return;
    if (!isFounderAdmin && preview.actionType !== 'create_poll' && preview.actionType !== 'create_task') {
      setErr('Only the Founder Admin can confirm website-level AI mutations.');
      return;
    }
    setBusy(true);
    setErr('');
    try {
      const p = preview.payload || {};
      const now = new Date().toISOString();
      let rollbackNote = '';

      if (preview.actionType === 'create_lobby') {
        const id = makeSafeId('scrim');
        await setDoc(doc(db, 'events', id), {
          title: clampStr(String(p.title || 'NAMO AI Daily Lobby'), 120),
          eventType: 'scrim',
          game: clampStr(String(p.game || 'Free Fire MAX'), 60),
          format: '4v4 Squad',
          scrimType: String(p.scrimType || 'daily') === 'weekly' ? 'weekly' : 'daily',
          eventDate: String(p.eventDate || now.slice(0, 10)),
          eventTime: String(p.eventTime || '17:00'),
          totalSlots: Math.max(1, Number(p.totalSlots) || 12),
          filledSlots: 0,
          status: 'open',
          isDraft: false,
          createdAt: now,
          updatedAt: now,
        });
        rollbackNote = `Delete events/${id} to undo.`;
        onRefreshPublic();
      } else if (preview.actionType === 'create_draft_tournament') {
        const id = makeSafeId('evt');
        await setDoc(doc(db, 'events', id), {
          title: clampStr(String(p.title || 'Draft Tournament'), 120),
          eventType: 'tournament',
          game: clampStr(String(p.game || 'Free Fire MAX'), 60),
          format: '4v4 Squad',
          prizePool: clampStr(String(p.prizePool || '₹5,000'), 60),
          eventDate: String(p.eventDate || now.slice(0, 10)),
          totalSlots: Math.max(1, Number(p.totalSlots) || 24),
          filledSlots: 0,
          scope: ['global', 'regional', 'national', 'state', 'city', 'local'].includes(String(p.scope)) ? String(p.scope) : 'national',
          country: String(p.country || 'India'),
          state: String(p.state || ''),
          city: String(p.city || ''),
          status: 'draft',
          isDraft: true,
          createdAt: now,
          updatedAt: now,
        });
        rollbackNote = `Delete private draft events/${id} to undo.`;
        onRefreshPublic();
      } else if (preview.actionType === 'create_scrim_poll') {
        const id = makeSafeId('spoll');
        await setDoc(doc(db, 'scrimPolls', id), {
          title: clampStr(String(p.title || 'AI Scrim Time Poll'), 120),
          game: clampStr(String(p.game || 'Free Fire MAX'), 60),
          slotTimeLabel: clampStr(String(p.slotTimeLabel || '1:00 PM IST'), 50),
          eventDate: String(p.eventDate || now.slice(0, 10)),
          minTeamsToConfirm: Math.max(2, Number(p.minTeamsToConfirm) || 4),
          status: 'open',
          votes: [],
          createdByUid: user.uid,
          createdByName: 'NAMO AI',
          createdAt: now,
          updatedAt: now,
        });
        rollbackNote = `Delete scrimPolls/${id} in Community Hub.`;
      } else if (preview.actionType === 'assign_coach_role') {
        const rawTarget = String(p.targetIdentifier || '').trim().replace(/^@/, '').toLowerCase();
        const found = usersList.find(
          (u) =>
            (u.username || '').toLowerCase() === rawTarget ||
            (u.displayName || '').toLowerCase() === rawTarget ||
            (u.playerCode || '').toLowerCase() === rawTarget
        );
        if (!found) {
          throw new Error(`Could not find user "${p.targetIdentifier || ''}". Try Coaching Hub to assign by email.`);
        }
        const coachDocId = `coach_${found.uid.replace(/[^a-zA-Z0-9_-]/g, '')}`;
        await setDoc(doc(db, 'coachProfiles', coachDocId), {
          uid: found.uid,
          username: found.username || 'player',
          displayName: found.displayName,
          coachTitle: clampStr(String(p.coachTitle || 'Free Fire Coach'), 60),
          gameSpecialty: clampStr(String(p.gameSpecialty || 'Free Fire MAX'), 60),
          upiId: clampStr(String(p.upiId || ''), 80),
          donationNote: 'Support your coach!',
          active: true,
          updatedBy: user.email || 'NAMO AI',
          createdAt: now,
          updatedAt: now,
        });
        rollbackNote = `Delete coachProfiles/${coachDocId} in Coaching Hub.`;
      } else if (preview.actionType === 'update_premium_price') {
        const nextPrice = Math.max(0, Number(p.monthlyPrice) || premiumConfig.monthlyPrice);
        const nextPlans = [
          ...premiumConfig.customPlans,
          ...(p.planName
            ? [{ id: `plan_${Date.now()}`, name: clampStr(String(p.planName), 60), durationDays: Math.max(1, Number(p.durationDays) || 30), priceInr: nextPrice, badge: 'AI Updated' }]
            : []),
        ].slice(0, 12);
        await setDoc(doc(db, 'siteSettings', 'premium'), {
          key: 'premium',
          config: { ...DEFAULT_PREMIUM_CONFIG, ...premiumConfig, monthlyPrice: nextPrice, customPlans: nextPlans, updatedAt: now },
          updatedAt: now,
        });
        rollbackNote = `Previous monthlyPrice was ₹${premiumConfig.monthlyPrice}.`;
      } else if (preview.actionType === 'assign_idp') {
        const id = makeSafeId('idp');
        await setDoc(doc(db, 'idpRecords', id), {
          targetType: ['group', 'tournament', 'scrim', 'lobby', 'player', 'team'].includes(String(p.targetType)) ? String(p.targetType) : 'lobby',
          targetName: clampStr(String(p.targetName || 'Selected Lobby'), 120),
          roomId: clampStr(String(p.roomId || 'TBA'), 80),
          password: clampStr(String(p.password || ''), 80),
          mapName: clampStr(String(p.mapName || 'Bermuda'), 60),
          status: 'pending',
          assignedBy: user.email || 'NAMO AI',
          createdAt: now,
          updatedAt: now,
        });
        rollbackNote = `Delete idpRecords/${id} to undo.`;
      } else if (preview.actionType === 'update_theme') {
        await setDoc(doc(db, 'siteSettings', 'theme'), {
          key: 'theme',
          config: {
            ...DEFAULT_THEME,
            presetId: `ai_${Date.now()}`,
            presetName: clampStr(String(p.presetName || 'AI Custom Theme'), 60),
            bgColor: String(p.bgColor || '#09090d'),
            primaryColor: String(p.primaryColor || '#7c3aed'),
            secondaryColor: String(p.secondaryColor || '#a855f7'),
          },
          updatedAt: now,
        });
        rollbackNote = 'Restore Default NAMO Theme from Theme Builder.';
      } else if (preview.actionType === 'create_poll') {
        const optsRaw = Array.isArray(p.options) ? p.options : ['Yes', 'No'];
        await setDoc(doc(db, 'workspacePolls', makeSafeId('wpoll')), {
          question: clampStr(String(p.question || preview.summary), 200),
          options: optsRaw.slice(0, 6).map((label, i) => ({ id: `opt_${i}`, label: String(label), votes: [] })),
          createdBy: user.email || 'NAMO AI',
          closed: false,
          createdAt: now,
          updatedAt: now,
        });
        rollbackNote = 'Delete poll in HQ Workspace.';
      } else if (preview.actionType === 'create_task') {
        await setDoc(doc(db, 'workspaceTasks', makeSafeId('wtask')), {
          title: clampStr(String(p.title || preview.summary), 140),
          assigneeName: clampStr(String(p.assigneeName || 'Mod Team'), 80),
          priority: ['low', 'medium', 'high'].includes(String(p.priority)) ? String(p.priority) : 'medium',
          status: 'todo',
          createdBy: user.email || 'NAMO AI',
          createdAt: now,
          updatedAt: now,
        });
        rollbackNote = 'Delete task in HQ Workspace.';
      } else if (preview.actionType === 'toggle_maintenance') {
        const mod = String(p.module || 'tournaments');
        const enabled = Boolean(p.enabled);
        const validKeys = Object.keys(DEFAULT_MAINTENANCE_CONFIG.modules);
        if (validKeys.includes(mod)) {
          await setDoc(doc(db, 'siteSettings', 'maintenance'), {
            key: 'maintenance',
            config: {
              ...DEFAULT_MAINTENANCE_CONFIG,
              ...maintenanceConfig,
              modules: { ...DEFAULT_MAINTENANCE_CONFIG.modules, ...maintenanceConfig.modules, [mod]: enabled },
              message: clampStr(String(p.message || maintenanceConfig.message), 300),
              eta: clampStr(String(p.eta || maintenanceConfig.eta), 80),
              updatedAt: now,
            },
            updatedAt: now,
          });
          rollbackNote = `Set maintenance.${mod} back to ${!enabled}.`;
        }
      } else if (preview.actionType === 'create_announcement') {
        await setDoc(doc(db, 'updateCenter', makeSafeId('upd')), {
          title: clampStr(String(p.title || 'NAMO Announcement'), 140),
          description: clampStr(String(p.description || preview.summary), 2000),
          category: 'community',
          published: true,
          createdBy: user.email || 'NAMO AI',
          createdAt: now,
          updatedAt: now,
        });
        rollbackNote = 'Delete announcement in Update Center.';
      }

      await logAction({
        command: clampStr(command || preview.summary, 400),
        intent: preview.intent,
        module: preview.module,
        summary: preview.summary,
        status: 'executed',
        rollbackNote,
        executedBy: user.email || 'Founder',
        createdAt: now,
      });
      setStatusMsg(`Executed: ${preview.summary}${rollbackNote ? ` · Rollback: ${rollbackNote}` : ''}`);
      setPreview(null);
      setCommand('');
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Execution failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleGenerateReport = async () => {
    if (!user) return;
    setBusy(true);
    setErr('');
    setStatusMsg('');
    try {
      const metrics = computeLiveMetrics();
      const resp = await fetch('/api/ai/report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ periodHours, metrics }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Failed to generate AI report.');
      const r = data.report;
      const id = makeSafeId('airep');
      const rec: Omit<AiDailyReport, 'id'> = {
        periodHours,
        executiveSummary: String(r.executiveSummary || ''),
        highlights: Array.isArray(r.highlights) ? r.highlights : [],
        issuesToFix: Array.isArray(r.issuesToFix) ? r.issuesToFix : [],
        moderatorTasks: Array.isArray(r.moderatorTasks) ? r.moderatorTasks : [],
        recommendedNextSteps: Array.isArray(r.recommendedNextSteps) ? r.recommendedNextSteps : [],
        featuresToBuild: Array.isArray(r.featuresToBuild) ? r.featuresToBuild : [],
        metricsJson: JSON.stringify(metrics),
        generatedBy: user.email || 'Admin',
        createdAt: new Date().toISOString(),
      };
      await setDoc(doc(db, 'aiReports', id), rec);
      setReports((prev) => [{ id, ...rec }, ...prev]);
      setStatusMsg(`Generated real ${periodHours}-hour AI Management Report.`);
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'AI report error.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5 text-xs">
      {statusMsg && <div className="rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-4 py-2.5 text-emerald-100">{statusMsg}</div>}
      {err && <div className="rounded-lg border border-red-500/35 bg-red-500/10 px-4 py-2.5 text-red-100">{err}</div>}

      {mode === 'command' && (
        <>
          <div className="rounded-xl border border-purple-500/35 bg-[#100f17] p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-white flex items-center gap-2">
                  <Bot className="w-5 h-5 text-purple-300" /> NAMO AI — Fast Website Manager
                </h2>
                <p className="text-zinc-400 mt-1">
                  Speak or type commands in English, Hinglish, Hindi, or Marathi. Every action requires Admin <strong>Approve &amp; Execute</strong> before going live.
                </p>
              </div>
              <div className="flex items-center gap-1 rounded-xl border border-white/10 bg-[#090910] p-1">
                <button
                  type="button"
                  onClick={() => setModelTier('fast')}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold cursor-pointer ${modelTier === 'fast' ? 'bg-sky-500 text-slate-950' : 'text-zinc-400 hover:text-white'}`}
                >
                  <Zap className="w-3 h-3" /> Fast
                </button>
                <button
                  type="button"
                  onClick={() => setModelTier('pro')}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold cursor-pointer ${modelTier === 'pro' ? 'bg-purple-600 text-white' : 'text-zinc-400 hover:text-white'}`}
                >
                  <Sparkles className="w-3 h-3" /> Top Pro
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {QUICK_PROMPTS.map((qp) => (
                <button
                  key={qp}
                  type="button"
                  onClick={() => {
                    setCommand(qp);
                    void handleAskAi(qp);
                  }}
                  className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] text-zinc-300 hover:border-purple-400/50 hover:text-white cursor-pointer"
                >
                  {qp}
                </button>
              ))}
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={toggleVoiceInput}
                title="Voice Command (Mic)"
                aria-label="Speak AI command"
                className={`inline-flex items-center justify-center rounded-lg border px-3 py-2.5 cursor-pointer shrink-0 ${
                  listening
                    ? 'border-rose-400 bg-rose-600/30 text-rose-200 animate-pulse'
                    : 'border-white/15 bg-[#0a0910] text-zinc-300 hover:border-sky-400 hover:text-white'
                }`}
              >
                {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              </button>
              <input
                value={command}
                onChange={(e) => setCommand(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && void handleAskAi()}
                placeholder={listening ? 'Listening... speak now' : "Type or speak a command... e.g. '1 PM scrim poll banao'"}
                className="flex-1 min-w-0 rounded-lg border border-white/15 bg-[#0a0910] px-3 py-2.5 text-white"
              />
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleAskAi()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-purple-600 px-4 py-2.5 font-semibold text-white hover:bg-purple-500 disabled:opacity-60 cursor-pointer shrink-0"
              >
                {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                Analyze
              </button>
            </div>

            {preview && (
              <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-bold text-amber-200 flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4" /> AI Action Preview ({preview.actionType})
                  </div>
                  <div className="flex items-center gap-1.5">
                    {lastModelUsed && <span className="rounded bg-black/40 px-2 py-0.5 text-[10px] font-mono text-sky-200">{lastModelUsed}</span>}
                    <span className="rounded bg-black/30 px-2 py-0.5 text-[10px] uppercase text-amber-100">{preview.module}</span>
                  </div>
                </div>
                <p className="text-white leading-relaxed">{preview.reply}</p>
                <div className="rounded-lg bg-[#0a0910] p-3 font-mono text-[11px] text-zinc-300 overflow-x-auto">
                  {JSON.stringify(preview.payload, null, 2)}
                </div>
                <div className="flex flex-wrap gap-2">
                  {preview.requiresConfirmation && preview.actionType !== 'dev_proposal' && preview.actionType !== 'info_only' && preview.actionType !== 'analytics_query' && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleExecutePreview()}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 font-semibold text-white cursor-pointer"
                    >
                      <CheckCircle2 className="w-4 h-4" /> Confirm &amp; Execute
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setPreview(null)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3.5 py-2 text-zinc-200 cursor-pointer"
                  >
                    <XCircle className="w-4 h-4" /> Cancel
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="rounded-xl border border-white/10 bg-[#100f17] p-5 space-y-2">
            <h3 className="text-sm font-bold text-white">AI Action &amp; Dev Proposal History ({actionLogs.length})</h3>
            {actionLogs.length === 0 ? (
              <p className="text-zinc-400">No AI commands recorded yet.</p>
            ) : (
              actionLogs.map((l) => (
                <div key={l.id} className="rounded-lg border border-white/5 bg-[#0a0910] p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-white">{l.summary || l.intent}</span>
                    <span className={`uppercase text-[10px] font-bold ${l.status === 'executed' ? 'text-emerald-300' : 'text-amber-300'}`}>{l.status}</span>
                  </div>
                  <div className="text-[11px] text-zinc-400 mt-0.5">&ldquo;{l.command}&rdquo;</div>
                  {l.rollbackNote && <div className="text-[10px] text-cyan-300 mt-1">Rollback: {l.rollbackNote}</div>}
                </div>
              ))
            )}
          </div>
        </>
      )}

      {mode === 'reports' && (
        <div className="space-y-5">
          <div className="rounded-xl border border-purple-500/35 bg-[#100f17] p-5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-bold text-white flex items-center gap-2">
                <BarChart3 className="w-5 h-5 text-cyan-300" /> AI Analytics &amp; Daily Management Report
              </h2>
              <p className="text-zinc-400 mt-1">Analyzes real Firestore user activity, events, and platform stats every 12h or 24h on demand.</p>
            </div>
            <div className="flex items-center gap-2">
              <select value={periodHours} onChange={(e) => setPeriodHours(Number(e.target.value) === 12 ? 12 : 24)} className="rounded-lg border border-white/15 bg-[#0a0910] px-3 py-2 text-white">
                <option value={12}>Last 12 Hours</option>
                <option value={24}>Last 24 Hours</option>
              </select>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleGenerateReport()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-purple-600 px-4 py-2 font-semibold text-white disabled:opacity-60 cursor-pointer"
              >
                {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                Generate Report
              </button>
            </div>
          </div>

          <div className="space-y-4">
            {reports.length === 0 ? (
              <div className="rounded-xl border border-white/10 bg-[#100f17] p-8 text-center text-zinc-400">
                No AI management reports generated yet.
              </div>
            ) : (
              reports.map((rep) => (
                <div key={rep.id} className="rounded-xl border border-white/10 bg-[#100f17] p-5 space-y-3">
                  <div className="flex items-center justify-between border-b border-white/10 pb-2">
                    <span className="font-bold text-white">{rep.periodHours}-Hour AI Management Brief</span>
                    <span className="text-[10px] text-zinc-500">{formatDateTime(rep.createdAt)}</span>
                  </div>
                  <p className="text-zinc-200 leading-relaxed">{rep.executiveSummary}</p>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/5 p-3">
                      <div className="font-semibold text-emerald-300 mb-1">Highlights</div>
                      <ul className="list-disc pl-4 space-y-1 text-zinc-200">{rep.highlights.map((h, i) => <li key={i}>{h}</li>)}</ul>
                    </div>
                    <div className="rounded-lg border border-amber-500/20 bg-amber-500/5 p-3">
                      <div className="font-semibold text-amber-300 mb-1">Issues to Fix</div>
                      <ul className="list-disc pl-4 space-y-1 text-zinc-200">{rep.issuesToFix.map((h, i) => <li key={i}>{h}</li>)}</ul>
                    </div>
                    <div className="rounded-lg border border-cyan-500/20 bg-cyan-500/5 p-3">
                      <div className="font-semibold text-cyan-300 mb-1">Moderator Tasks</div>
                      <ul className="list-disc pl-4 space-y-1 text-zinc-200">{rep.moderatorTasks.map((h, i) => <li key={i}>{h}</li>)}</ul>
                    </div>
                    <div className="rounded-lg border border-purple-500/20 bg-purple-500/5 p-3">
                      <div className="font-semibold text-purple-300 mb-1">Next Actions &amp; Features</div>
                      <ul className="list-disc pl-4 space-y-1 text-zinc-200">{[...rep.recommendedNextSteps, ...rep.featuresToBuild].map((h, i) => <li key={i}>{h}</li>)}</ul>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};
