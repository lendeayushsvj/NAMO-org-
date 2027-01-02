import React, { useEffect, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  Calendar,
  Check,
  Copy,
  Flag,
  Layers,
  Megaphone,
  MessageSquare,
  Plus,
  Share2,
  Star,
  Trash2,
  Users,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { logAdminAction } from '../lib/firestoreService';
import {
  DEFAULT_QUALIFIER_CONFIG,
  DEFAULT_TOURNAMENT_STAGES,
  LINEUP_ANNOUNCEMENT_CATEGORIES,
  SCRIM_TIME_PRESETS,
  TOURNAMENT_FORMAT_OPTIONS,
} from '../lib/siteDefaults';
import { clampStr, compressImageToDataUrl, makeSafeId } from '../lib/validation';
import { buildTournamentShareUrl } from './TournamentDetailPage';
import type {
  ChatReport,
  EsportsEvent,
  LineupAnnouncement,
  LineupAnnouncementCategory,
  LineupEntry,
  QualifierConfig,
  TournamentStage,
  WorldChatMessage,
} from '../types';

interface Props {
  section: 'scrims' | 'qualifier' | 'lineup' | 'chatMod';
  events: EsportsEvent[];
  adminEmail: string;
  onFlash: (msg: string, isErr?: boolean) => void;
  onRefresh: () => void;
  onJumpPointTable: (eventId: string) => void;
}

function isSundayDate(isoDate: string): boolean {
  if (!isoDate) return false;
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3) return false;
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  return d.getDay() === 0;
}

function nextSundayDate(): string {
  const d = new Date();
  const diff = (7 - d.getDay()) % 7;
  d.setDate(d.getDate() + (diff === 0 ? 7 : diff));
  return d.toISOString().slice(0, 10);
}

export const AdminPhase3Events: React.FC<Props> = ({
  section,
  events,
  adminEmail,
  onFlash,
  onRefresh,
  onJumpPointTable,
}) => {
  const { premiumConfig } = useAuth();

  // ---- Scrim Scheduler state ----
  const [scrimMode, setScrimMode] = useState<'daily' | 'weekly' | 'special'>('daily');
  const [sTitle, setSTitle] = useState('');
  const [sGame, setSGame] = useState('Free Fire MAX');
  const [sFormat, setSFormat] = useState('4v4 Squad');
  const [sDate, setSDate] = useState(new Date().toISOString().slice(0, 10));
  const [sTime, setSTime] = useState('15:00');
  const [sCustomTime, setSCustomTime] = useState('');
  const [sSlots, setSSlots] = useState(12);
  const [sPrize, setSPrize] = useState('Practice / Points');
  const [sRegOpen, setSRegOpen] = useState('');
  const [sRegClose, setSRegClose] = useState('');
  const [copiedId, setCopiedId] = useState('');

  // ---- Qualifier Builder state ----
  const [qEventId, setQEventId] = useState(events[0]?.id || '');
  const [qFormatType, setQFormatType] = useState<string>(TOURNAMENT_FORMAT_OPTIONS[1]);
  const [qRoundLabel, setQRoundLabel] = useState('Qualifier Round 1');
  const [qCfg, setQCfg] = useState<QualifierConfig>(DEFAULT_QUALIFIER_CONFIG);
  const [qStages, setQStages] = useState<TournamentStage[]>(DEFAULT_TOURNAMENT_STAGES);

  // ---- Lineup Manager state ----
  const [lineups, setLineups] = useState<LineupEntry[]>([]);
  const [announcements, setAnnouncements] = useState<LineupAnnouncement[]>([]);
  const [officialTeamName, setOfficialTeamName] = useState('NAMO ESPORTS');
  const [officialGame, setOfficialGame] = useState('Free Fire MAX');
  const [officialCaptain, setOfficialCaptain] = useState('NAMO Captain');
  const [officialDesc, setOfficialDesc] = useState('Official competitive roster representing NAMO ORG.');
  const [officialPlayersText, setOfficialPlayersText] = useState('Player1 | IGN1 | 123456 | IGL\nPlayer2 | IGN2 | 234567 | Rusher\nPlayer3 | IGN3 | 345678 | Sniper\nPlayer4 | IGN4 | 456789 | Support');
  const [annTitle, setAnnTitle] = useState('');
  const [annCat, setAnnCat] = useState<LineupAnnouncementCategory>(LINEUP_ANNOUNCEMENT_CATEGORIES[0]);
  const [annBody, setAnnBody] = useState('');
  const [annTeam, setAnnTeam] = useState('NAMO ESPORTS');
  const [annBanner, setAnnBanner] = useState('');

  // ---- Chat Moderation state ----
  const [chatMsgs, setChatMsgs] = useState<WorldChatMessage[]>([]);
  const [chatReports, setChatReports] = useState<ChatReport[]>([]);

  useEffect(() => {
    if (section === 'qualifier' && qEventId) {
      const ev = events.find((e) => e.id === qEventId);
      if (ev) {
        setQFormatType(ev.formatType || ev.format || TOURNAMENT_FORMAT_OPTIONS[1]);
        setQRoundLabel(ev.roundLabel || 'Qualifier Round 1');
        setQCfg(ev.qualifierConfig || DEFAULT_QUALIFIER_CONFIG);
        setQStages(ev.stages && ev.stages.length > 0 ? ev.stages : DEFAULT_TOURNAMENT_STAGES);
      }
    }
  }, [section, qEventId, events]);

  const loadLineupData = async () => {
    try {
      const [ls, an] = await Promise.all([
        getDocs(query(collection(db, 'lineupShowcase'), limit(60))),
        getDocs(query(collection(db, 'lineupAnnouncements'), limit(30))),
      ]);
      setLineups(ls.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<LineupEntry, 'id'>) })));
      setAnnouncements(an.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<LineupAnnouncement, 'id'>) })));
    } catch (err) {
      console.warn('Lineup load error:', err);
    }
  };

  const loadChatMod = async () => {
    try {
      const [ms, rs] = await Promise.all([
        getDocs(query(collection(db, 'worldChat'), orderBy('createdAt', 'desc'), limit(50))),
        getDocs(query(collection(db, 'chatReports'), limit(40))),
      ]);
      setChatMsgs(ms.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<WorldChatMessage, 'id'>) })));
      setChatReports(rs.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ChatReport, 'id'>) })));
    } catch {
      const ms = await getDocs(query(collection(db, 'worldChat'), limit(50)));
      setChatMsgs(
        ms.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<WorldChatMessage, 'id'>) }))
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      );
    }
  };

  useEffect(() => {
    if (section === 'lineup') void loadLineupData();
    if (section === 'chatMod') void loadChatMod();
  }, [section]);

  // ---------- SCRIM SCHEDULER ----------
  const handleToggleWeeklyEnabled = async () => {
    const now = new Date().toISOString();
    try {
      await setDoc(doc(db, 'siteSettings', 'premium'), {
        key: 'premium',
        config: { ...premiumConfig, weeklyScrimsEnabled: !premiumConfig.weeklyScrimsEnabled },
        updatedAt: now,
      });
      onFlash(`Weekly Sunday scrims ${!premiumConfig.weeklyScrimsEnabled ? 'enabled' : 'disabled'}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'siteSettings/premium');
    }
  };

  const handleCreateScrim = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sTitle.trim()) {
      onFlash('Enter a scrim lobby title.', true);
      return;
    }
    if (scrimMode === 'weekly' && !isSundayDate(sDate)) {
      onFlash('Weekly scrims MUST be scheduled on a SUNDAY! Choose a Sunday date (or use Special One-Time Event).', true);
      return;
    }
    const id = makeSafeId('scrim');
    const now = new Date().toISOString();
    const chosenTime = sCustomTime.trim() || sTime;
    const dayName = new Date(sDate + 'T00:00:00').toLocaleDateString('en-US', { weekday: 'long' });
    try {
      await setDoc(doc(db, 'events', id), {
        title: clampStr(sTitle.trim(), 120),
        eventType: 'scrim',
        scrimType: scrimMode,
        dayOfWeek: dayName,
        isSpecialEvent: scrimMode === 'special',
        isActive: true,
        game: clampStr(sGame, 60),
        format: clampStr(sFormat, 60),
        eventDate: sDate,
        eventTime: chosenTime,
        registrationOpenAt: sRegOpen || '',
        registrationDeadline: sRegClose || '',
        prizePool: clampStr(sPrize, 60),
        registrationFee: 'Free',
        totalSlots: Math.max(1, Number(sSlots) || 12),
        filledSlots: 0,
        status: 'open',
        createdAt: now,
        updatedAt: now,
      });
      await logAdminAction({
        action: `Create ${scrimMode} Scrim`,
        module: 'Scrim Scheduler',
        targetId: id,
        targetLabel: sTitle.trim(),
        details: `${sDate} (${dayName}) at ${chosenTime} · ${sSlots} slots`,
        adminEmail,
      });
      setSTitle('');
      setSCustomTime('');
      onFlash(`${scrimMode.toUpperCase()} scrim "${sTitle}" published!`);
      onRefresh();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `events/${id}`);
    }
  };

  const toggleScrimField = async (ev: EsportsEvent, patch: Partial<EsportsEvent>) => {
    try {
      await updateDoc(doc(db, 'events', ev.id), { ...patch, updatedAt: new Date().toISOString() });
      onFlash(`Updated "${ev.title}".`);
      onRefresh();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `events/${ev.id}`);
    }
  };

  const deleteEvent = async (ev: EsportsEvent) => {
    try {
      await deleteDoc(doc(db, 'events', ev.id));
      onFlash(`Deleted "${ev.title}".`);
      onRefresh();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `events/${ev.id}`);
    }
  };

  // ---------- QUALIFIER BUILDER ----------
  const handleSaveQualifier = async () => {
    if (!qEventId) return;
    try {
      await updateDoc(doc(db, 'events', qEventId), {
        formatType: clampStr(qFormatType, 60),
        roundLabel: clampStr(qRoundLabel, 60),
        qualifierConfig: qCfg,
        stages: qStages,
        updatedAt: new Date().toISOString(),
      });
      onFlash('Tournament format, qualifier structure & journey saved!');
      onRefresh();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `events/${qEventId}`);
    }
  };

  // ---------- LINEUP MANAGER ----------
  const handleCreateOfficialLineup = async (e: React.FormEvent) => {
    e.preventDefault();
    const players = officialPlayersText
      .split('\n')
      .map((line) => line.split('|').map((x) => x.trim()))
      .filter((parts) => parts[1])
      .map(([name, ign, inGameId, role]) => ({
        name: name || ign,
        ign,
        inGameId: inGameId || 'N/A',
        role: role || 'Player',
      }));
    const id = makeSafeId('official');
    const now = new Date().toISOString();
    try {
      await setDoc(doc(db, 'lineupShowcase', id), {
        teamName: clampStr(officialTeamName, 80),
        tag: 'NAMO',
        description: clampStr(officialDesc, 800),
        game: clampStr(officialGame, 60),
        captainName: clampStr(officialCaptain, 80),
        players,
        isOfficial: true,
        approved: true,
        status: 'approved',
        createdAt: now,
        updatedAt: now,
      });
      onFlash('Official lineup published!');
      await loadLineupData();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `lineupShowcase/${id}`);
    }
  };

  const handlePublishAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!annTitle.trim() || !annBody.trim()) return;
    const id = makeSafeId('ann');
    const now = new Date().toISOString();
    try {
      await setDoc(doc(db, 'lineupAnnouncements', id), {
        title: clampStr(annTitle.trim(), 140),
        category: annCat,
        body: clampStr(annBody.trim(), 2000),
        teamName: clampStr(annTeam.trim(), 80),
        bannerUrl: annBanner || '',
        published: true,
        createdBy: adminEmail,
        createdAt: now,
        updatedAt: now,
      });
      setAnnTitle('');
      setAnnBody('');
      setAnnBanner('');
      onFlash('Announcement published to Lineup Showcase!');
      await loadLineupData();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `lineupAnnouncements/${id}`);
    }
  };

  // ---------- RENDER ----------
  if (section === 'scrims') {
    const scrimsList = events
      .filter((e) => e.eventType === 'scrim')
      .filter((e) => (e.isSpecialEvent ? 'special' : e.scrimType || 'daily') === scrimMode)
      .sort((a, b) => a.eventDate.localeCompare(b.eventDate) || (a.eventTime || '').localeCompare(b.eventTime || ''));

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-white flex items-center gap-2">
              <Calendar className="w-5 h-5 text-purple-400" /> Advanced Scrims & Share Manager
            </h2>
            <p className="text-xs text-zinc-400">
              Schedule multiple daily lobbies chronologically, enforce Sunday-only Weekly Scrims, or publish special events.
            </p>
          </div>
          <button
            type="button"
            onClick={handleToggleWeeklyEnabled}
            className={`rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer ${
              premiumConfig.weeklyScrimsEnabled
                ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200'
                : 'border-amber-500/40 bg-amber-500/15 text-amber-200'
            }`}
          >
            Sunday Weekly Scrims: {premiumConfig.weeklyScrimsEnabled ? 'ENABLED' : 'PAUSED'}
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          {(['daily', 'weekly', 'special'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => {
                setScrimMode(m);
                if (m === 'weekly' && !isSundayDate(sDate)) setSDate(nextSundayDate());
              }}
              className={`rounded-lg border px-4 py-2 text-xs font-semibold capitalize cursor-pointer ${
                scrimMode === m ? 'border-purple-500 bg-purple-600 text-white' : 'border-white/10 bg-[#100f17] text-zinc-300'
              }`}
            >
              {m === 'weekly' ? 'Sunday Weekly Scrims' : m === 'special' ? 'Special One-Time Events' : 'Daily Scrims'}
            </button>
          ))}
        </div>

        <form onSubmit={handleCreateScrim} className="rounded-xl border border-white/10 bg-[#100f17] p-5 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 gap-3">
            <div className="md:col-span-2">
              <label className="block text-[11px] text-zinc-400 mb-1">Lobby Title *</label>
              <input value={sTitle} onChange={(e) => setSTitle(e.target.value)} placeholder="e.g. Afternoon FFMAX Scrim #1" className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-xs text-white" />
            </div>
            <div>
              <label className="block text-[11px] text-zinc-400 mb-1">Game</label>
              <input value={sGame} onChange={(e) => setSGame(e.target.value)} className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-xs text-white" />
            </div>
            <div>
              <label className="block text-[11px] text-zinc-400 mb-1">Format</label>
              <input value={sFormat} onChange={(e) => setSFormat(e.target.value)} className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-xs text-white" />
            </div>
            <div>
              <label className="block text-[11px] text-zinc-400 mb-1">
                Event Date {scrimMode === 'weekly' && <span className="text-amber-300">(SUNDAY ONLY)</span>}
              </label>
              <input
                type="date"
                value={sDate}
                onChange={(e) => {
                  setSDate(e.target.value);
                  if (scrimMode === 'weekly' && !isSundayDate(e.target.value)) {
                    onFlash('Selected date is not a Sunday. Weekly scrims require Sunday!', true);
                  }
                }}
                className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] text-zinc-400 mb-1">Preset Time</label>
              <div className="flex gap-1">
                {SCRIM_TIME_PRESETS.map((p) => (
                  <button
                    key={p.value}
                    type="button"
                    onClick={() => {
                      setSTime(p.value);
                      setSCustomTime('');
                    }}
                    className={`flex-1 rounded border py-1.5 text-[10px] font-semibold cursor-pointer ${
                      sTime === p.value && !sCustomTime
                        ? 'border-purple-500 bg-purple-600/30 text-white'
                        : 'border-white/10 bg-[#09090d] text-zinc-400'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="block text-[11px] text-zinc-400 mb-1">Custom Time (Optional)</label>
              <input value={sCustomTime} onChange={(e) => setSCustomTime(e.target.value)} placeholder="e.g. 22:30 IST" className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-xs text-white" />
            </div>
            <div>
              <label className="block text-[11px] text-zinc-400 mb-1">Team Slots</label>
              <input type="number" min={2} max={500} value={sSlots} onChange={(e) => setSSlots(Number(e.target.value))} className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-xs text-white" />
            </div>
            <div>
              <label className="block text-[11px] text-zinc-400 mb-1">Reg. Opening</label>
              <input value={sRegOpen} onChange={(e) => setSRegOpen(e.target.value)} placeholder="Optional" className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-xs text-white" />
            </div>
            <div>
              <label className="block text-[11px] text-zinc-400 mb-1">Reg. Closing</label>
              <input value={sRegClose} onChange={(e) => setSRegClose(e.target.value)} placeholder="Optional" className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-xs text-white" />
            </div>
            <div className="md:col-span-2">
              <label className="block text-[11px] text-zinc-400 mb-1">Prize / Points Note</label>
              <input value={sPrize} onChange={(e) => setSPrize(e.target.value)} className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-xs text-white" />
            </div>
          </div>
          <button type="submit" className="inline-flex items-center gap-1.5 rounded-lg bg-purple-600 px-5 py-2 text-xs font-semibold text-white hover:bg-purple-500 cursor-pointer">
            <Plus className="w-3.5 h-3.5" /> Publish {scrimMode === 'weekly' ? 'Sunday Weekly Scrim' : scrimMode === 'special' ? 'Special Event' : 'Daily Scrim'}
          </button>
        </form>

        {/* Scheduled Lobbies */}
        <div className="space-y-2.5">
          {scrimsList.map((ev) => (
            <div key={ev.id} className="rounded-xl border border-white/10 bg-[#100f17] p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 text-sm font-bold text-white">
                  {ev.scrimType === 'weekly' && <Star className="w-3.5 h-3.5 text-amber-400" />}
                  {ev.title}
                  <span className="text-[10px] font-normal px-2 py-0.5 rounded bg-white/10 text-zinc-300 uppercase">
                    {ev.status}
                  </span>
                </div>
                <div className="text-xs text-zinc-400">
                  {ev.eventDate} ({ev.dayOfWeek || 'Daily'}) · {ev.eventTime} · {ev.filledSlots}/{ev.totalSlots} slots · {ev.game}
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => toggleScrimField(ev, { status: ev.status === 'open' ? 'closed' : 'open' })}
                  className="rounded border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] text-white cursor-pointer"
                >
                  {ev.status === 'open' ? 'Close Reg' : 'Open Reg'}
                </button>
                <button
                  type="button"
                  onClick={() => toggleScrimField(ev, { isActive: ev.isActive === false ? true : false, status: ev.isActive === false ? 'open' : 'inactive' })}
                  className="rounded border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] text-zinc-200 cursor-pointer"
                >
                  {ev.isActive === false ? 'Activate' : 'Deactivate'}
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await navigator.clipboard.writeText(buildTournamentShareUrl(ev.id));
                    setCopiedId(ev.id);
                    onFlash('Share URL copied!');
                    setTimeout(() => setCopiedId(''), 2000);
                  }}
                  className="inline-flex items-center gap-1 rounded border border-purple-500/40 bg-purple-500/10 px-2.5 py-1 text-[11px] text-purple-200 cursor-pointer"
                >
                  {copiedId === ev.id ? <Check className="w-3 h-3" /> : <Share2 className="w-3 h-3" />} Share
                </button>
                <button type="button" onClick={() => onJumpPointTable(ev.id)} className="rounded border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] text-emerald-200 cursor-pointer">
                  Points
                </button>
                <button type="button" onClick={() => deleteEvent(ev)} className="rounded border border-red-500/30 bg-red-500/10 px-2 py-1 text-[11px] text-red-300 cursor-pointer">
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>

        {/* Tournament Share Manager */}
        <div className="rounded-xl border border-white/10 bg-[#100f17] p-5 space-y-3">
          <h3 className="text-base font-bold text-white flex items-center gap-2">
            <Share2 className="w-4 h-4 text-purple-400" /> All Tournament & Scrim Public Share URLs
          </h3>
          <div className="divide-y divide-white/5 text-xs">
            {events.map((ev) => (
              <div key={ev.id} className="py-2 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-semibold text-white">{ev.title}</span>{' '}
                  <span className="text-zinc-500 font-mono">{buildTournamentShareUrl(ev.id)}</span>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await navigator.clipboard.writeText(buildTournamentShareUrl(ev.id));
                    onFlash(`Copied link for ${ev.title}`);
                  }}
                  className="inline-flex items-center gap-1 rounded border border-white/15 px-2.5 py-1 text-zinc-200 hover:text-white cursor-pointer"
                >
                  <Copy className="w-3 h-3" /> Copy Link
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (section === 'qualifier') {
    return (
      <div className="space-y-6">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <Layers className="w-5 h-5 text-purple-400" /> Qualifier, Format & Match Round Builder
          </h2>
          <p className="text-xs text-zinc-400">
            Configure tournament structure, groups, tie-breakers, and customizable visual Tournament Journey stages.
          </p>
        </div>

        <div className="rounded-xl border border-white/10 bg-[#100f17] p-5 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] text-zinc-400 mb-1">Select Tournament / Event</label>
              <select value={qEventId} onChange={(e) => setQEventId(e.target.value)} className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-xs text-white">
                {events.map((ev) => (
                  <option key={ev.id} value={ev.id}>{ev.title}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-zinc-400 mb-1">Tournament Format</label>
              <select value={qFormatType} onChange={(e) => setQFormatType(e.target.value)} className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-xs text-white">
                {TOURNAMENT_FORMAT_OPTIONS.map((f) => (
                  <option key={f} value={f}>{f}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-zinc-400 mb-1">Active Match Round Label</label>
              <input value={qRoundLabel} onChange={(e) => setQRoundLabel(e.target.value)} className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-xs text-white" />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3">
            {([
              ['durationDays', 'Duration Days'],
              ['matchDays', 'Match Days'],
              ['rounds', 'Rounds'],
              ['groups', 'Groups'],
              ['teamsPerGroup', 'Teams/Group'],
              ['teamsQualifyingPerGroup', 'Qualify/Group'],
            ] as const).map(([key, label]) => (
              <div key={key}>
                <label className="block text-[11px] text-zinc-400 mb-1">{label}</label>
                <input
                  type="number"
                  min={0}
                  value={qCfg[key] ?? 0}
                  onChange={(e) => setQCfg((p) => ({ ...p, [key]: Number(e.target.value) }))}
                  className="w-full rounded-lg border border-white/10 bg-[#09090d] px-2.5 py-2 text-xs text-white"
                />
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] text-zinc-400 mb-1">Qualification Criteria</label>
              <textarea rows={2} value={qCfg.criteria || ''} onChange={(e) => setQCfg((p) => ({ ...p, criteria: e.target.value }))} className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-xs text-white" />
            </div>
            <div>
              <label className="block text-[11px] text-zinc-400 mb-1">Tie-Breaker Rules</label>
              <textarea rows={2} value={qCfg.tieBreakerRules || ''} onChange={(e) => setQCfg((p) => ({ ...p, tieBreakerRules: e.target.value }))} className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-xs text-white" />
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-white">Visual Tournament Journey Stages</label>
              <button
                type="button"
                onClick={() => setQStages((p) => [...p, { id: makeSafeId('st'), name: 'New Stage', description: '', rounds: 1 }])}
                className="rounded border border-purple-500/40 bg-purple-500/10 px-2.5 py-1 text-[11px] text-purple-200 cursor-pointer"
              >
                + Add Stage
              </button>
            </div>
            {qStages.map((st, idx) => (
              <div key={st.id} className="grid grid-cols-12 gap-2 items-center">
                <input value={st.name} onChange={(e) => setQStages((p) => p.map((x, i) => (i === idx ? { ...x, name: e.target.value } : x)))} placeholder="Stage Name" className="col-span-3 rounded border border-white/10 bg-[#09090d] px-2.5 py-1.5 text-xs text-white" />
                <input value={st.description || ''} onChange={(e) => setQStages((p) => p.map((x, i) => (i === idx ? { ...x, description: e.target.value } : x)))} placeholder="Description" className="col-span-5 rounded border border-white/10 bg-[#09090d] px-2.5 py-1.5 text-xs text-white" />
                <input type="number" min={0} value={st.rounds ?? 0} onChange={(e) => setQStages((p) => p.map((x, i) => (i === idx ? { ...x, rounds: Number(e.target.value) } : x)))} placeholder="Rounds" className="col-span-2 rounded border border-white/10 bg-[#09090d] px-2 py-1.5 text-xs text-white" />
                <button type="button" onClick={() => setQStages((p) => p.filter((_, i) => i !== idx))} className="col-span-2 text-xs text-red-400 hover:text-red-300 cursor-pointer">
                  Remove
                </button>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={handleSaveQualifier} className="rounded-lg bg-purple-600 px-5 py-2 text-xs font-semibold text-white hover:bg-purple-500 cursor-pointer">
              Save Tournament Format & Journey
            </button>
            {qEventId && (
              <button type="button" onClick={() => onJumpPointTable(qEventId)} className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-4 py-2 text-xs font-semibold text-emerald-200 cursor-pointer">
                Open Match Round Point Table
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (section === 'lineup') {
    return (
      <div className="space-y-6">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <Users className="w-5 h-5 text-purple-400" /> Team Lineup & Announcements Manager
          </h2>
          <p className="text-xs text-zinc-400">
            Publish the official NAMO ESPORTS lineup, post roster reveals, and approve or reject community lineup submissions.
          </p>
        </div>

        <form onSubmit={handleCreateOfficialLineup} className="rounded-xl border border-amber-500/30 bg-[#100f17] p-5 space-y-3">
          <h3 className="text-sm font-bold text-amber-300">Publish Official NAMO ESPORTS Lineup</h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <input value={officialTeamName} onChange={(e) => setOfficialTeamName(e.target.value)} placeholder="Team Name" className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-xs text-white" />
            <input value={officialGame} onChange={(e) => setOfficialGame(e.target.value)} placeholder="Game" className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-xs text-white" />
            <input value={officialCaptain} onChange={(e) => setOfficialCaptain(e.target.value)} placeholder="Captain Name" className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-xs text-white" />
          </div>
          <input value={officialDesc} onChange={(e) => setOfficialDesc(e.target.value)} placeholder="Team Description" className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-xs text-white" />
          <textarea rows={4} value={officialPlayersText} onChange={(e) => setOfficialPlayersText(e.target.value)} placeholder="Name | IGN | GameID | Role (one per line)" className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-xs font-mono text-white" />
          <button type="submit" className="rounded-lg bg-amber-600 px-4 py-2 text-xs font-bold text-white hover:bg-amber-500 cursor-pointer">
            Publish Official Roster
          </button>
        </form>

        <form onSubmit={handlePublishAnnouncement} className="rounded-xl border border-white/10 bg-[#100f17] p-5 space-y-3">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Megaphone className="w-4 h-4 text-purple-400" /> Post Official Lineup Announcement
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <input value={annTitle} onChange={(e) => setAnnTitle(e.target.value)} placeholder="Headline *" className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-xs text-white" />
            <select value={annCat} onChange={(e) => setAnnCat(e.target.value as LineupAnnouncementCategory)} className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-xs text-white">
              {LINEUP_ANNOUNCEMENT_CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <input value={annTeam} onChange={(e) => setAnnTeam(e.target.value)} placeholder="Team Name" className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-xs text-white" />
          </div>
          <textarea rows={2} value={annBody} onChange={(e) => setAnnBody(e.target.value)} placeholder="Announcement details..." className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-xs text-white" />
          <div className="flex flex-wrap items-center gap-3">
            <label className="rounded-lg border border-white/15 bg-[#09090d] px-3 py-1.5 text-xs text-zinc-300 cursor-pointer">
              {annBanner ? 'Banner Ready ✓' : 'Upload Banner'}
              <input type="file" accept="image/*" className="hidden" onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                setAnnBanner(await compressImageToDataUrl(f, 960, 120000));
              }} />
            </label>
            <button type="submit" className="rounded-lg bg-purple-600 px-4 py-2 text-xs font-semibold text-white cursor-pointer">
              Publish Announcement
            </button>
          </div>
        </form>

        <div className="space-y-2.5">
          <h3 className="text-sm font-bold text-white">Submitted & Published Lineups ({lineups.length})</h3>
          {lineups.map((l) => (
            <div key={l.id} className="rounded-xl border border-white/10 bg-[#100f17] p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-sm font-bold text-white">
                  {l.teamName} {l.isOfficial && <span className="text-amber-300 text-xs">[OFFICIAL]</span>}{' '}
                  <span className={`text-[10px] px-2 py-0.5 rounded ${l.approved ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/20 text-amber-300'}`}>
                    {l.approved ? 'APPROVED' : 'PENDING'}
                  </span>
                </div>
                <div className="text-xs text-zinc-400">{l.game} · {l.players.length} players · Captain: {l.captainName}</div>
              </div>
              <div className="flex gap-2">
                {!l.approved && (
                  <button
                    type="button"
                    onClick={async () => {
                      await updateDoc(doc(db, 'lineupShowcase', l.id), { approved: true, status: 'approved', updatedAt: new Date().toISOString() });
                      onFlash(`Approved ${l.teamName}`);
                      await loadLineupData();
                    }}
                    className="rounded bg-emerald-600 px-3 py-1 text-xs font-semibold text-white cursor-pointer"
                  >
                    Approve
                  </button>
                )}
                <button
                  type="button"
                  onClick={async () => {
                    await deleteDoc(doc(db, 'lineupShowcase', l.id));
                    onFlash(`Deleted ${l.teamName}`);
                    await loadLineupData();
                  }}
                  className="rounded border border-red-500/30 px-2.5 py-1 text-xs text-red-300 cursor-pointer"
                >
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>

        {announcements.length > 0 && (
          <div className="space-y-2">
            <h3 className="text-sm font-bold text-white">Announcements ({announcements.length})</h3>
            {announcements.map((a) => (
              <div key={a.id} className="rounded-lg border border-white/10 bg-[#100f17] p-3 flex justify-between items-center text-xs">
                <div><strong className="text-white">{a.title}</strong> · {a.category}</div>
                <button type="button" onClick={async () => { await deleteDoc(doc(db, 'lineupAnnouncements', a.id)); await loadLineupData(); }} className="text-red-400 cursor-pointer">Delete</button>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  // ---- Chat Moderation ----
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <MessageSquare className="w-5 h-5 text-purple-400" /> World Chat Moderation
          </h2>
          <p className="text-xs text-zinc-400">Review reported messages and delete rule-breaking content immediately.</p>
        </div>
        <button type="button" onClick={loadChatMod} className="rounded-lg border border-white/15 px-3 py-1.5 text-xs text-white cursor-pointer">
          Refresh
        </button>
      </div>

      <div className="space-y-2">
        <h3 className="text-sm font-bold text-amber-300 flex items-center gap-1.5">
          <Flag className="w-4 h-4" /> Open Chat Reports ({chatReports.length})
        </h3>
        {chatReports.length === 0 ? (
          <div className="text-xs text-zinc-500">No chat reports.</div>
        ) : (
          chatReports.map((r) => (
            <div key={r.id} className="rounded-xl border border-amber-500/30 bg-[#100f17] p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div>
                <div className="text-white font-semibold">{r.reportedName} <span className="text-zinc-500">in #{r.channelId}</span></div>
                <div className="text-zinc-300">“{r.messagePreview}”</div>
                <div className="text-amber-300">Reason: {r.reason}</div>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    await updateDoc(doc(db, 'chatReports', r.id), { status: 'actioned' });
                    try { await deleteDoc(doc(db, 'worldChat', r.messageId)); } catch { /* already gone */ }
                    onFlash('Message deleted & report closed.');
                    await loadChatMod();
                  }}
                  className="rounded bg-red-600 px-3 py-1 text-white cursor-pointer"
                >
                  Delete Msg
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await updateDoc(doc(db, 'chatReports', r.id), { status: 'dismissed' });
                    await loadChatMod();
                  }}
                  className="rounded border border-white/15 px-3 py-1 text-zinc-300 cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      <div className="space-y-2">
        <h3 className="text-sm font-bold text-white">Recent World Chat Messages ({chatMsgs.length})</h3>
        <div className="max-h-96 overflow-y-auto divide-y divide-white/5 rounded-xl border border-white/10 bg-[#100f17]">
          {chatMsgs.map((m) => (
            <div key={m.id} className="p-3 flex items-center justify-between gap-3 text-xs">
              <div className="min-w-0">
                <span className="font-bold text-white">{m.senderName}</span>{' '}
                <span className="text-zinc-500">#{m.channelId}</span>
                <div className="text-zinc-300 truncate">{m.text || '[Attachment]'}</div>
              </div>
              <button
                type="button"
                onClick={async () => {
                  await deleteDoc(doc(db, 'worldChat', m.id));
                  onFlash('Message removed.');
                  await loadChatMod();
                }}
                className="text-red-400 hover:text-red-300 shrink-0 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
