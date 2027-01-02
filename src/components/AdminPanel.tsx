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
  writeBatch,
} from 'firebase/firestore';
import {
  Award,
  Ban,
  Bell,
  Bot,
  Calendar,
  Crown,
  Database,
  Download,
  FileText,
  Gamepad2,
  Gift,
  Handshake,
  HardDriveDownload,
  History,
  Image as ImageIcon,
  KeyRound,
  Layers,
  LayoutDashboard,
  Megaphone,
  MessageSquare,
  Palette,
  Pin,
  Radio,
  Shield,
  ShieldCheck,
  Table2,
  Trash2,
  Trophy,
  Upload,
  Users,
} from 'lucide-react';
import { DEFAULT_AUTOMATION, useAuth } from '../contexts/AuthContext';
import { ADMIN_EMAIL, db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  approveOrUpdateRegistration,
  deleteEventSafe,
  logAdminAction,
  pushNotification,
  seedStarterWorkspace,
} from '../lib/firestoreService';
import {
  DEFAULT_MOD_PERMISSIONS,
  MOD_SYMBOL_OPTIONS,
  NOTIFICATION_PRESETS,
  SCORING_PRESETS,
} from '../lib/siteDefaults';
import {
  LIVE_THUMB_URL,
  SCRIMS_BANNER_URL,
  TOURNAMENT_BANNER_URL,
  clampStr,
  emailToKey,
  formatDateTime,
  makeSafeId,
} from '../lib/validation';
import { AdminGrowthModules } from './AdminGrowthModules';
import { AdminCmsAndSupport } from './AdminModules';
import { AdminPhase3Economy } from './AdminPhase3Economy';
import { AdminPhase3Events } from './AdminPhase3Events';
import { CertificateBuilder } from './CertificateBuilder';
import { FounderBadge } from './FounderBadge';
import { ModeratorBadge } from './ModeratorBadge';
import { PointTableBuilder } from './PointTableBuilder';
import { PosterEditor } from './PosterEditor';
import { PremiumBadge } from './PremiumBadge';
import { TemplatesAndGames } from './TemplatesAndGames';
import { ThemeAndBrandingPanel } from './ThemeAndBrandingPanel';
import { AdminNamo2Ops } from './AdminNamo2Ops';
import { AdminNamo2Content } from './AdminNamo2Content';
import { AdminPinAndAiAccessPanel } from './AdminPinAndAiAccessPanel';
import { AdminSeasonOpsPanel } from './AdminSeasonOpsPanel';
import { NamoAiManager } from './NamoAiManager';
import {
  MODERATOR_EMAIL,
  type ActivityLog,
  type AutomationConfig,
  type BanRecord,
  type CoAdminEntry,
  type EsportsEvent,
  type GameDoc,
  type LeaderboardEntry,
  type LeaderboardPeriod,
  type ModeratorApproval,
  type ModeratorEntry,
  type ModeratorPermissions,
  type NotificationItem,
  type PremiumRequest,
  type Registration,
  type ScoreAuditLog,
  type StreamBroadcast,
  type SuspiciousReport,
  type Team,
  type UserProfile,
} from '../types';

export type AdminTab =
  | 'overview'
  | 'events'
  | 'scrimScheduler'
  | 'qualifierBuilder'
  | 'posterEditor'
  | 'registrations'
  | 'pointTables'
  | 'certificates'
  | 'lineupManager'
  | 'chatMod'
  | 'gamesTemplates'
  | 'themeBranding'
  | 'leaderboard'
  | 'users'
  | 'teams'
  | 'premium'
  | 'premiumEconomy'
  | 'streams'
  | 'notifications'
  | 'support'
  | 'cms'
  | 'ads'
  | 'collabs'
  | 'tasks'
  | 'moderators'
  | 'idp'
  | 'analytics'
  | 'roles'
  | 'wizardDrafts'
  | 'bookings'
  | 'maintenance'
  | 'mediaHub'
  | 'updatesMgr'
  | 'socialMgr'
  | 'themeBuilder2'
  | 'recorder'
  | 'namoAi'
  | 'aiReports'
  | 'pinAndOg'
  | 'seasonMgr'
  | 'festivalThemesMgr'
  | 'seasonRewardsMgr'
  | 'scrimEligibilityMgr'
  | 'aiMiniModMgr'
  | 'miniGamesMgr'
  | 'archiveLogs'
  | 'backup'
  | 'logs';

interface AdminPanelProps {
  events: EsportsEvent[];
  games: GameDoc[];
  teams: Team[];
  leaderboard: LeaderboardEntry[];
  streams: StreamBroadcast[];
  onRefreshPublic: () => void;
  onOpenProfile?: (uid: string) => void;
  initialTab?: AdminTab;
  onOpenQuickPopup?: () => void;
}

const BACKUP_COLLECTIONS = [
  'events',
  'teams',
  'leaderboard',
  'pointTables',
  'certificates',
  'games',
  'templates',
  'cmsContent',
  'siteSettings',
  'moderatorPermissions',
  'notifications',
  'activityLogs',
  'moderatorLogs',
  'suspiciousReports',
];

export const AdminPanel: React.FC<AdminPanelProps> = ({
  events,
  games,
  teams,
  leaderboard,
  streams,
  onRefreshPublic,
  onOpenProfile,
  initialTab,
  onOpenQuickPopup,
}) => {
  const { user, isAdmin, isFounderAdmin, isCoAdmin, coAdminEntry, cms, moderatorPerms, automationConfig } = useAuth();
  const [tab, setTab] = useState<AdminTab>(initialTab || 'overview');
  const [navSearch, setNavSearch] = useState('');

  useEffect(() => {
    if (initialTab) setTab(initialTab);
  }, [initialTab]);
  const [ptJumpEventId, setPtJumpEventId] = useState<string>('');
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [busy, setBusy] = useState(false);

  // Admin-only collections
  const [usersList, setUsersList] = useState<UserProfile[]>([]);
  const [regsList, setRegsList] = useState<Registration[]>([]);
  const [premRequests, setPremRequests] = useState<PremiumRequest[]>([]);
  const [bans, setBans] = useState<BanRecord[]>([]);
  const [activityLogs, setActivityLogs] = useState<ActivityLog[]>([]);
  const [moderatorLogs, setModeratorLogs] = useState<ActivityLog[]>([]);
  const [scoreAudits, setScoreAudits] = useState<ScoreAuditLog[]>([]);
  const [suspiciousReports, setSuspiciousReports] = useState<SuspiciousReport[]>([]);
  const [allMods, setAllMods] = useState<ModeratorEntry[]>([]);
  const [modApprovals, setModApprovals] = useState<ModeratorApproval[]>([]);
  const [coAdminsList, setCoAdminsList] = useState<CoAdminEntry[]>([]);
  const [modPermDraft, setModPermDraft] = useState<ModeratorPermissions>(DEFAULT_MOD_PERMISSIONS);
  const [modEmailInput, setModEmailInput] = useState('');
  const [modNameInput, setModNameInput] = useState('');
  const [modSymbolInput, setModSymbolInput] = useState<string>(MOD_SYMBOL_OPTIONS[0].symbol);
  const [modLabelInput, setModLabelInput] = useState<string>(MOD_SYMBOL_OPTIONS[0].label);
  const [coEmailInput, setCoEmailInput] = useState('');
  const [coNameInput, setCoNameInput] = useState('');
  const [coRoleInput, setCoRoleInput] = useState('CO-ADMIN');
  const [coNotesInput, setCoNotesInput] = useState('');
  const [automationDraft, setAutomationDraft] = useState<AutomationConfig>(DEFAULT_AUTOMATION);

  // Inline destructive confirmations (never window.confirm)
  const [confirmDeleteEventId, setConfirmDeleteEventId] = useState('');
  const [winnersEventId, setWinnersEventId] = useState('');
  const [winnersDraft, setWinnersDraft] = useState('');
  const [banDraft, setBanDraft] = useState<{ type: 'user' | 'team'; id: string; name: string; currentlyBanned: boolean; reason: string } | null>(null);

  // Event Creator
  const [evType, setEvType] = useState<'tournament' | 'scrim'>('tournament');
  const [evTitle, setEvTitle] = useState('');
  const [evGame, setEvGame] = useState('Free Fire MAX');
  const [evFormat, setEvFormat] = useState('4v4 Squad');
  const [evDate, setEvDate] = useState('2027-01-15');
  const [evTime, setEvTime] = useState('20:00 IST');
  const [evDurationHours, setEvDurationHours] = useState(2);
  const [evSeriesDays, setEvSeriesDays] = useState(1);
  const [evAutoBook, setEvAutoBook] = useState(true);
  const [evDeadline, setEvDeadline] = useState('');
  const [evPrize, setEvPrize] = useState('₹5,000 Pool');
  const [evFee, setEvFee] = useState('Free');
  const [evSlots, setEvSlots] = useState(24);
  const [evScoring, setEvScoring] = useState(SCORING_PRESETS[0].label);
  const [evCertTpl, setEvCertTpl] = useState('');
  const [evRules, setEvRules] = useState('Standard points. No emulators or teaming.');
  const [evSchedule, setEvSchedule] = useState('');
  const [evStatus, setEvStatus] = useState<EsportsEvent['status']>('open');

  // Lobby editor
  const [lobbyEventId, setLobbyEventId] = useState('');
  const [lobbyRoomId, setLobbyRoomId] = useState('');
  const [lobbyPass, setLobbyPass] = useState('');
  const [lobbyMap, setLobbyMap] = useState('Bermuda');
  const [lobbyNotes, setLobbyNotes] = useState('');

  // Leaderboard editor
  const [lbTeamId, setLbTeamId] = useState('');
  const [lbPeriod, setLbPeriod] = useState<LeaderboardPeriod>('overall');
  const [lbMatches, setLbMatches] = useState(1);
  const [lbWins, setLbWins] = useState(0);
  const [lbKills, setLbKills] = useState(0);
  const [lbKillPts, setLbKillPts] = useState(0);
  const [lbPlacePts, setLbPlacePts] = useState(0);
  const [lbBonus, setLbBonus] = useState(0);
  const [lbReason, setLbReason] = useState('Official match result entry');

  // Stream creator
  const [stTitle, setStTitle] = useState('');
  const [stEmbed, setStEmbed] = useState('');
  const [stRtmpUrl, setStRtmpUrl] = useState('rtmp://live.youtube.com/live2');
  const [stStreamKey, setStStreamKey] = useState('');
  const [stHighlight, setStHighlight] = useState(false);

  // Notification creator (10 presets + 5 target audiences)
  const [ntPreset, setNtPreset] = useState<string>(NOTIFICATION_PRESETS[0].label);
  const [ntTitle, setNtTitle] = useState<string>(NOTIFICATION_PRESETS[0].title);
  const [ntMsg, setNtMsg] = useState('');
  const [ntCat, setNtCat] = useState<NotificationItem['category']>('registration');
  const [ntAudience, setNtAudience] = useState<NotificationItem['targetAudience']>('all');
  const [ntTargetId, setNtTargetId] = useState('');
  const [ntSchedule, setNtSchedule] = useState('');

  // Backup restore state
  const [restorePreview, setRestorePreview] = useState<{ count: number; collections: Record<string, Array<{ id: string; data: Record<string, unknown> }>> } | null>(null);

  useEffect(() => {
    setModPermDraft({ ...DEFAULT_MOD_PERMISSIONS, ...moderatorPerms });
  }, [moderatorPerms]);

  useEffect(() => {
    setAutomationDraft({ ...DEFAULT_AUTOMATION, ...automationConfig });
  }, [automationConfig]);

  const loadAdminData = async () => {
    if (!isAdmin) return;
    try {
      const [uSnap, rSnap, pSnap, bSnap, lSnap, mlSnap, saSnap, srSnap, modSnap] = await Promise.all([
        getDocs(query(collection(db, 'users'), limit(100))),
        getDocs(query(collection(db, 'registrations'), limit(120))),
        getDocs(query(collection(db, 'premiumRequests'), limit(80))),
        getDocs(query(collection(db, 'bans'), limit(80))),
        getDocs(query(collection(db, 'activityLogs'), orderBy('createdAt', 'desc'), limit(60))),
        getDocs(query(collection(db, 'moderatorLogs'), orderBy('createdAt', 'desc'), limit(60))),
        getDocs(query(collection(db, 'scoreAuditLogs'), orderBy('createdAt', 'desc'), limit(60))),
        getDocs(query(collection(db, 'suspiciousReports'), orderBy('createdAt', 'desc'), limit(60))),
        getDocs(query(collection(db, 'moderators'), limit(60))),
      ]);
      setUsersList(uSnap.docs.map((d) => d.data() as UserProfile));
      setRegsList(
        rSnap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<Registration, 'id'>) }))
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      );
      setPremRequests(
        pSnap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<PremiumRequest, 'id'>) }))
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      );
      setBans(bSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<BanRecord, 'id'>) })));
      setActivityLogs(lSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ActivityLog, 'id'>) })));
      setModeratorLogs(mlSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ActivityLog, 'id'>) })));
      setScoreAudits(saSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ScoreAuditLog, 'id'>) })));
      setSuspiciousReports(srSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SuspiciousReport, 'id'>) })));
      setAllMods(
        modSnap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<ModeratorEntry, 'id'>) }))
          .sort((a, b) => a.email.localeCompare(b.email))
      );
      if (isFounderAdmin) {
        const [coSnap, appSnap] = await Promise.all([
          getDocs(query(collection(db, 'coAdmins'), limit(40))),
          getDocs(query(collection(db, 'moderatorApprovals'), limit(60))),
        ]);
        setCoAdminsList(
          coSnap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<CoAdminEntry, 'id'>) }))
            .sort((a, b) => a.email.localeCompare(b.email))
        );
        setModApprovals(
          appSnap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<ModeratorApproval, 'id'>) }))
            .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        );
      } else {
        const appSnap = await getDocs(query(collection(db, 'moderatorApprovals'), limit(60)));
        setModApprovals(
          appSnap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<ModeratorApproval, 'id'>) }))
            .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        );
      }
    } catch (err) {
      console.warn('Admin load warning:', err);
    }
  };

  useEffect(() => {
    void loadAdminData();
  }, [isAdmin, isFounderAdmin]);

  // Strict UI Gate (backed by Firestore Rules server-side)
  if (!isAdmin || !user) {
    return (
      <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-10 text-center max-w-lg mx-auto my-12">
        <Shield className="w-8 h-8 text-red-400 mx-auto" />
        <h2 className="mt-3 text-lg font-bold text-white">Restricted Founder Access</h2>
        <p className="mt-2 text-sm text-zinc-300">
          This dashboard is strictly authorized for the Founder Admin account only. Access is enforced server-side.
        </p>
      </div>
    );
  }

  const flash = (msg: string, isErr = false) => {
    if (isErr) {
      setErrorMsg(msg);
      setStatusMsg('');
    } else {
      setStatusMsg(msg);
      setErrorMsg('');
    }
  };

  const handleSeed = async () => {
    setBusy(true);
    try {
      const count = await seedStarterWorkspace(user.email || ADMIN_EMAIL, user.uid);
      flash(`Starter content initialized (${count} records saved to Firestore).`);
      onRefreshPublic();
      await loadAdminData();
    } catch (err) {
      flash(err instanceof Error ? err.message : 'Seed failed.', true);
    } finally {
      setBusy(false);
    }
  };

  const handleCreateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!evTitle.trim()) return;
    setBusy(true);
    const id = makeSafeId(evType === 'scrim' ? 'scrim' : 'evt');
    const now = new Date().toISOString();
    try {
      await setDoc(doc(db, 'events', id), {
        title: clampStr(evTitle, 120),
        eventType: evType,
        game: clampStr(evGame, 60),
        format: clampStr(evFormat, 60),
        bannerUrl: evType === 'scrim' ? SCRIMS_BANNER_URL : TOURNAMENT_BANNER_URL,
        prizePool: clampStr(evPrize, 60),
        registrationFee: clampStr(evFee, 40),
        eventDate: clampStr(evDate, 30),
        eventTime: clampStr(evTime, 30),
        durationHours: Math.max(1, Math.min(24, Number(evDurationHours) || 2)),
        seriesDays: Math.max(1, Math.min(60, Number(evSeriesDays) || 1)),
        autoBookEnabled: Boolean(evAutoBook),
        registrationDeadline: clampStr(evDeadline, 40),
        totalSlots: Math.max(1, Number(evSlots) || 12),
        filledSlots: 0,
        status: evStatus,
        rules: clampStr(evRules, 4000),
        scheduleText: clampStr(evSchedule, 2000),
        scoringSystem: clampStr(evScoring, 80),
        ...(evCertTpl.trim() ? { certificateTemplateId: clampStr(evCertTpl, 128) } : {}),
        winnersSummary: '',
        resultsPublished: false,
        resultsVerified: false,
        createdAt: now,
        updatedAt: now,
      });
      await logAdminAction({
        action: `Create ${evType}`,
        module: 'Events',
        targetId: id,
        targetLabel: evTitle,
        details: `Created ${evType} "${evTitle}" (${evGame}, ${evSlots} slots, Fee: ${evFee}).`,
        adminEmail: user.email,
      });
      await pushNotification({
        title: evType === 'tournament' ? 'New Tournament Announced!' : 'Scrims Registration Open!',
        message: `${evTitle} (${evDate} ${evTime}) is now ${evStatus}.`,
        category: 'announcement',
        targetAudience: 'all',
        createdBy: user.email || ADMIN_EMAIL,
      });
      setEvTitle('');
      flash(`Created "${evTitle}" and notified players.`);
      onRefreshPublic();
      await loadAdminData();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `events/${id}`);
    } finally {
      setBusy(false);
    }
  };

  const handleEventStatus = async (ev: EsportsEvent, status: EsportsEvent['status']) => {
    try {
      await updateDoc(doc(db, 'events', ev.id), { status, updatedAt: new Date().toISOString() });
      await logAdminAction({
        action: 'Update Event Status',
        module: 'Events',
        targetId: ev.id,
        targetLabel: ev.title,
        details: `Changed status from ${ev.status} to ${status}.`,
        adminEmail: user.email,
      });
      flash(`"${ev.title}" set to ${status}.`);
      onRefreshPublic();
      await loadAdminData();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `events/${ev.id}`);
    }
  };

  const handleSaveWinners = async (ev: EsportsEvent) => {
    if (!winnersDraft.trim()) return;
    try {
      await updateDoc(doc(db, 'events', ev.id), {
        winnersSummary: clampStr(winnersDraft, 1000),
        resultsPublished: true,
        resultsVerified: true,
        status: 'completed',
        updatedAt: new Date().toISOString(),
      });
      await pushNotification({
        title: 'Match Results Published!',
        message: `Winners for ${ev.title}: ${winnersDraft}`,
        category: 'results',
        targetAudience: 'all',
        createdBy: user.email || ADMIN_EMAIL,
      });
      await logAdminAction({
        action: 'Verify & Publish Winners',
        module: 'Events',
        targetId: ev.id,
        targetLabel: ev.title,
        details: winnersDraft,
        adminEmail: user.email,
      });
      setWinnersEventId('');
      setWinnersDraft('');
      flash(`Verified and published results for "${ev.title}". You can now generate winner certificates.`);
      onRefreshPublic();
      await loadAdminData();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `events/${ev.id}`);
    }
  };

  const handleSaveLobby = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lobbyEventId || !lobbyRoomId.trim()) return;
    const allowedUids = Array.from(
      new Set(
        regsList
          .filter((r) => r.eventId === lobbyEventId && r.status === 'approved')
          .map((r) => r.captainUid)
      )
    ).slice(0, 120);
    try {
      await setDoc(doc(db, 'eventLobby', lobbyEventId), {
        eventId: lobbyEventId,
        roomId: clampStr(lobbyRoomId, 80),
        password: clampStr(lobbyPass, 80),
        mapName: clampStr(lobbyMap, 60),
        notes: clampStr(lobbyNotes, 500),
        published: true,
        allowedUids,
        updatedAt: new Date().toISOString(),
      });
      await pushNotification({
        title: 'Lobby Is Now Open!',
        message: `Custom room credentials have been published for approved squads (${lobbyMap}).`,
        category: 'lobby',
        targetAudience: 'all',
        createdBy: user.email || ADMIN_EMAIL,
      });
      flash('Lobby credentials published exclusively to approved captains.');
      await loadAdminData();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `eventLobby/${lobbyEventId}`);
    }
  };

  const handleUpdateScore = async (e: React.FormEvent) => {
    e.preventDefault();
    const team = teams.find((t) => t.id === lbTeamId);
    if (!team || !lbReason.trim()) {
      flash('Please select a team and provide an audit reason.', true);
      return;
    }
    const entryId = `${lbPeriod}_${team.id}`;
    const prev = leaderboard.find((l) => l.id === entryId);
    const officialTotal = Math.max(0, Number(lbKillPts) + Number(lbPlacePts));
    const bonus = Math.max(0, Number(lbBonus));
    const now = new Date().toISOString();
    try {
      await setDoc(doc(db, 'leaderboard', entryId), {
        teamId: team.id,
        teamName: team.teamName,
        teamLogoUrl: team.logoUrl || '',
        game: team.game,
        period: lbPeriod,
        matchesPlayed: Math.max(0, Number(lbMatches)),
        wins: Math.max(0, Number(lbWins)),
        kills: Math.max(0, Number(lbKills)),
        killPoints: Math.max(0, Number(lbKillPts)),
        placementPoints: Math.max(0, Number(lbPlacePts)),
        officialTotal,
        premiumBonus: bonus,
        updatedAt: now,
      });
      await setDoc(doc(db, 'scoreAuditLogs', makeSafeId('aud')), {
        entryId,
        teamName: team.teamName,
        period: lbPeriod,
        previousOfficial: prev?.officialTotal ?? 0,
        newOfficial: officialTotal,
        previousBonus: prev?.premiumBonus ?? 0,
        newBonus: bonus,
        reason: clampStr(lbReason, 500),
        adminEmail: user.email || ADMIN_EMAIL,
        createdAt: now,
      });
      await logAdminAction({
        action: 'Update Leaderboard Score',
        module: 'Leaderboard',
        targetId: entryId,
        targetLabel: team.teamName,
        details: `${lbPeriod}: Official ${officialTotal}, Bonus +${bonus}. Reason: ${lbReason}`,
        adminEmail: user.email,
      });
      flash(`Updated ${lbPeriod} standings for ${team.teamName}.`);
      onRefreshPublic();
      await loadAdminData();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `leaderboard/${entryId}`);
    }
  };

  const handleConfirmBan = async () => {
    if (!banDraft) return;
    const nextBan = !banDraft.currentlyBanned;
    const reason = nextBan ? (banDraft.reason.trim() || 'Rule violation') : 'Ban lifted by Founder Admin';
    const now = new Date().toISOString();
    try {
      await updateDoc(doc(db, banDraft.type === 'user' ? 'users' : 'teams', banDraft.id), {
        isBanned: nextBan,
        ...(banDraft.type === 'team' ? { banReason: nextBan ? clampStr(reason, 250) : '' } : {}),
        updatedAt: now,
      });
      await setDoc(doc(db, 'bans', `${banDraft.type}_${banDraft.id}`), {
        targetType: banDraft.type,
        targetId: banDraft.id,
        targetName: clampStr(banDraft.name, 80),
        reason: clampStr(reason, 400),
        active: nextBan,
        bannedBy: user.email || ADMIN_EMAIL,
        createdAt: now,
        updatedAt: now,
      });
      await logAdminAction({
        action: nextBan ? `Ban ${banDraft.type}` : `Unban ${banDraft.type}`,
        module: 'Moderation',
        targetId: banDraft.id,
        targetLabel: banDraft.name,
        details: reason,
        adminEmail: user.email,
      });
      flash(`${banDraft.name} ${nextBan ? 'banned' : 'unbanned'}.`);
      setBanDraft(null);
      onRefreshPublic();
      await loadAdminData();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `${banDraft.type}s/${banDraft.id}`);
    }
  };

  const handlePremiumDecision = async (req: PremiumRequest, status: PremiumRequest['status']) => {
    const now = new Date().toISOString();
    const expiry = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    try {
      await updateDoc(doc(db, 'premiumRequests', req.id), { status, updatedAt: now });
      await updateDoc(doc(db, 'users', req.userId), { isPremium: status === 'active', updatedAt: now });
      await updateDoc(doc(db, 'usersPrivate', req.userId), {
        membershipStatus: status === 'rejected' ? 'none' : status,
        paymentVerified: status === 'active',
        freeScrimSlotAvailable: status === 'active',
        membershipExpiry: status === 'active' ? expiry : '',
        updatedAt: now,
      });
      await logAdminAction({
        action: `Premium ${status}`,
        module: 'Premium',
        targetId: req.id,
        targetLabel: req.userName,
        details: `Set NAMO Premium to ${status}.`,
        adminEmail: user.email,
      });
      flash(`Updated ${req.userName}'s premium membership to ${status}.`);
      await loadAdminData();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `premiumRequests/${req.id}`);
    }
  };

  const handleSaveModPermissions = async () => {
    setBusy(true);
    const now = new Date().toISOString();
    try {
      await setDoc(doc(db, 'moderatorPermissions', 'namoesports01'), {
        email: MODERATOR_EMAIL,
        canViewRegistrations: Boolean(modPermDraft.canViewRegistrations),
        canApproveRegistrations: Boolean(modPermDraft.canApproveRegistrations),
        canManageSlots: Boolean(modPermDraft.canManageSlots),
        canCreateEvents: modPermDraft.canCreateEvents !== false,
        canViewSupport: Boolean(modPermDraft.canViewSupport),
        canReplySupport: Boolean(modPermDraft.canReplySupport),
        canSendNotifications: Boolean(modPermDraft.canSendNotifications),
        canReportSuspicious: Boolean(modPermDraft.canReportSuspicious),
        updatedAt: now,
      });
      await logAdminAction({
        action: 'Update Moderator Permissions',
        module: 'Security',
        targetId: 'namoesports01',
        targetLabel: MODERATOR_EMAIL,
        details: `Updated granular permissions for ${MODERATOR_EMAIL}.`,
        adminEmail: user.email,
      });
      flash(`Saved moderator permissions for ${MODERATOR_EMAIL}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'moderatorPermissions/namoesports01');
    } finally {
      setBusy(false);
    }
  };

  const handleModApprovalDecision = async (req: ModeratorApproval, status: 'approved' | 'rejected') => {
    if (!isFounderAdmin) {
      flash('Only the Founder Admin can approve or revoke moderators.', true);
      return;
    }
    const updatedAt = new Date().toISOString();
    try {
      await updateDoc(doc(db, 'moderatorApprovals', req.id), {
        status,
        approvedBy: clampStr(user.email || ADMIN_EMAIL, 160),
        updatedAt,
      });
      setModApprovals((prev) =>
        prev.map((a) => (a.id === req.id ? { ...a, status, approvedBy: user.email || ADMIN_EMAIL, updatedAt } : a))
      );
      await logAdminAction({
        action: status === 'approved' ? 'Approve Moderator Access' : 'Reject/Revoke Moderator Access',
        module: 'Security',
        targetId: req.id,
        targetLabel: req.email,
        details: `Founder set moderator approval status=${status} for ${req.email}.`,
        adminEmail: user.email,
      });
      flash(`Moderator ${req.email} marked ${status}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `moderatorApprovals/${req.id}`);
    }
  };

  const handleAddCoAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isFounderAdmin) {
      flash('Only the Founder Admin can add or manage Co-Admins.', true);
      return;
    }
    const emailClean = coEmailInput.trim().toLowerCase();
    if (!emailClean || !emailClean.includes('@')) {
      flash('Enter a valid Co-Admin email address.', true);
      return;
    }
    if (emailClean === ADMIN_EMAIL.toLowerCase()) {
      flash('That email is already the Founder Admin.', true);
      return;
    }
    const id = emailToKey(emailClean);
    const existing = coAdminsList.find((c) => c.id === id);
    const now = new Date().toISOString();
    const entry = {
      email: clampStr(emailClean, 160),
      displayName: clampStr(coNameInput.trim() || emailClean.split('@')[0], 80),
      roleLabel: clampStr(coRoleInput.trim().toUpperCase() || 'CO-ADMIN', 30),
      notes: clampStr(coNotesInput.trim(), 200),
      active: true,
      addedBy: clampStr(user.email || ADMIN_EMAIL, 160),
      createdAt: existing?.createdAt || now,
      updatedAt: now,
    };
    setBusy(true);
    try {
      await setDoc(doc(db, 'coAdmins', id), entry);
      setCoAdminsList((prev) =>
        [...prev.filter((c) => c.id !== id), { id, ...entry }].sort((a, b) => a.email.localeCompare(b.email))
      );
      await logAdminAction({
        action: existing ? 'Update Co-Admin' : 'Add Co-Admin',
        module: 'Security',
        targetId: id,
        targetLabel: emailClean,
        details: `Granted Co-Admin access (${entry.roleLabel}) to ${entry.displayName} (${emailClean}).`,
        adminEmail: user.email,
      });
      setCoEmailInput('');
      setCoNameInput('');
      setCoNotesInput('');
      flash(`${existing ? 'Updated' : 'Added'} Co-Admin ${emailClean}. Once they sign in with this verified email, they can access the Admin Panel to organize scrims, tournaments & moderators.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `coAdmins/${id}`);
    } finally {
      setBusy(false);
    }
  };

  const handleToggleCoAdmin = async (ca: CoAdminEntry) => {
    if (!isFounderAdmin) return;
    const nextActive = !ca.active;
    const updatedAt = new Date().toISOString();
    try {
      await updateDoc(doc(db, 'coAdmins', ca.id), { active: nextActive, updatedAt });
      setCoAdminsList((prev) => prev.map((c) => (c.id === ca.id ? { ...c, active: nextActive, updatedAt } : c)));
      await logAdminAction({
        action: nextActive ? 'Enable Co-Admin' : 'Disable Co-Admin',
        module: 'Security',
        targetId: ca.id,
        targetLabel: ca.email,
        details: `Set Co-Admin active=${nextActive} for ${ca.email}.`,
        adminEmail: user.email,
      });
      flash(`Co-Admin ${ca.email} is now ${nextActive ? 'active' : 'disabled'}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `coAdmins/${ca.id}`);
    }
  };

  const handleDeleteCoAdmin = async (ca: CoAdminEntry) => {
    if (!isFounderAdmin) return;
    try {
      await deleteDoc(doc(db, 'coAdmins', ca.id));
      setCoAdminsList((prev) => prev.filter((c) => c.id !== ca.id));
      await logAdminAction({
        action: 'Remove Co-Admin',
        module: 'Security',
        targetId: ca.id,
        targetLabel: ca.email,
        details: `Removed Co-Admin access for ${ca.email}.`,
        adminEmail: user.email,
      });
      flash(`Removed Co-Admin ${ca.email}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `coAdmins/${ca.id}`);
    }
  };

  const handleAddModerator = async (e: React.FormEvent) => {
    e.preventDefault();
    const emailClean = modEmailInput.trim().toLowerCase();
    if (!emailClean || !emailClean.includes('@')) {
      flash('Enter a valid moderator email address.', true);
      return;
    }
    const id = emailToKey(emailClean);
    const existing = allMods.find((m) => m.email.toLowerCase() === emailClean);
    const now = new Date().toISOString();
    const displayName = clampStr(modNameInput.trim() || emailClean.split('@')[0], 80);
    const symbol = clampStr(modSymbolInput.trim() || '🛡️', 16);
    const symbolLabel = clampStr(modLabelInput.trim().toUpperCase() || 'MOD', 20);
    const entry = {
      email: clampStr(emailClean, 160),
      displayName,
      symbol,
      symbolLabel,
      active: true,
      createdAt: existing?.createdAt || now,
      updatedAt: now,
    };
    setBusy(true);
    try {
      // Save under normalized emailToKey doc ID so Firestore Rules grant real moderator access
      await setDoc(doc(db, 'moderators', id), entry);
      if (existing && existing.id !== id) {
        await deleteDoc(doc(db, 'moderators', existing.id)).catch(() => undefined);
      }
      setAllMods((prev) =>
        [...prev.filter((m) => m.email.toLowerCase() !== emailClean), { id, ...entry }].sort((a, b) =>
          a.email.localeCompare(b.email)
        )
      );
      await logAdminAction({
        action: existing ? 'Update Moderator Symbol' : 'Add Moderator',
        module: 'Security',
        targetId: id,
        targetLabel: emailClean,
        details: `Assigned ${symbol} ${symbolLabel} badge and Moderator panel access to ${displayName} (${emailClean}).`,
        adminEmail: user.email,
      });
      setModEmailInput('');
      setModNameInput('');
      flash(`${existing ? 'Updated' : 'Added'} moderator ${emailClean} with ${symbol} ${symbolLabel} badge & live Moderator Panel access.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `moderators/${id}`);
    } finally {
      setBusy(false);
    }
  };

  const handleToggleModerator = async (mod: ModeratorEntry) => {
    const nextActive = !mod.active;
    const updatedAt = new Date().toISOString();
    try {
      await updateDoc(doc(db, 'moderators', mod.id), {
        active: nextActive,
        updatedAt,
      });
      setAllMods((prev) => prev.map((m) => (m.id === mod.id ? { ...m, active: nextActive, updatedAt } : m)));
      await logAdminAction({
        action: nextActive ? 'Activate Moderator' : 'Disable Moderator',
        module: 'Security',
        targetId: mod.id,
        targetLabel: mod.email,
        details: `Set active=${nextActive} for ${mod.email}.`,
        adminEmail: user.email,
      });
      flash(`${mod.email} is now ${nextActive ? 'active' : 'disabled'}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `moderators/${mod.id}`);
    }
  };

  const handleDeleteModerator = async (mod: ModeratorEntry) => {
    try {
      await deleteDoc(doc(db, 'moderators', mod.id));
      setAllMods((prev) => prev.filter((m) => m.id !== mod.id));
      await logAdminAction({
        action: 'Remove Moderator',
        module: 'Security',
        targetId: mod.id,
        targetLabel: mod.email,
        details: `Removed ${mod.email} (${mod.symbol} ${mod.symbolLabel}) from moderator registry.`,
        adminEmail: user.email,
      });
      flash(`Removed moderator ${mod.email}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `moderators/${mod.id}`);
    }
  };

  const handleReportStatus = async (rep: SuspiciousReport, status: SuspiciousReport['status']) => {
    try {
      await updateDoc(doc(db, 'suspiciousReports', rep.id), { status });
      setSuspiciousReports((prev) => prev.map((r) => (r.id === rep.id ? { ...r, status } : r)));
      await logAdminAction({
        action: 'Update Suspicious Report',
        module: 'Moderation',
        targetId: rep.id,
        targetLabel: rep.targetName,
        details: `Marked report as ${status}.`,
        adminEmail: user.email,
      });
      flash(`Report for "${rep.targetName}" marked ${status}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `suspiciousReports/${rep.id}`);
    }
  };

  const handleCreateStream = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stTitle.trim()) return;
    const id = makeSafeId('stream');
    const now = new Date().toISOString();
    try {
      await setDoc(doc(db, 'streams', id), {
        title: clampStr(stTitle, 140),
        description: 'Official NAMO ORG live tournament broadcast.',
        streamerName: 'NAMO Broadcast',
        streamerUid: user.uid,
        status: 'upcoming',
        embedUrl: clampStr(stEmbed, 500),
        thumbnailUrl: LIVE_THUMB_URL,
        viewerCount: 0,
        isHighlight: stHighlight,
        recordingEnabled: true,
        allowReplay: true,
        createdAt: now,
        updatedAt: now,
      });
      if (stStreamKey.trim()) {
        await setDoc(doc(db, 'streamSecrets', id), {
          streamId: id,
          streamerUid: user.uid,
          rtmpUrl: clampStr(stRtmpUrl, 300),
          streamKey: clampStr(stStreamKey, 200),
          updatedAt: now,
        });
      }
      setStTitle('');
      setStEmbed('');
      setStStreamKey('');
      flash('Broadcast slot created.');
      onRefreshPublic();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `streams/${id}`);
    }
  };

  const handleSendNotif = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ntTitle.trim() || !ntMsg.trim()) return;
    try {
      await pushNotification({
        title: ntTitle,
        message: ntMsg,
        category: ntCat,
        targetAudience: ntAudience,
        targetId: ntAudience === 'all' ? undefined : ntTargetId,
        scheduledFor: ntSchedule || undefined,
        createdBy: user.email || ADMIN_EMAIL,
      });
      await logAdminAction({
        action: 'Send Notification',
        module: 'Notifications',
        targetLabel: ntTitle,
        details: `Audience: ${ntAudience}${ntTargetId ? ` (${ntTargetId})` : ''}. ${ntMsg}`,
        adminEmail: user.email,
      });
      setNtMsg('');
      setNtTargetId('');
      setNtSchedule('');
      flash('Real-time notification pushed.');
      await loadAdminData();
    } catch (err) {
      flash(err instanceof Error ? err.message : 'Notification failed.', true);
    }
  };

  const handleSaveAutomation = async (next: AutomationConfig) => {
    setBusy(true);
    const now = new Date().toISOString();
    try {
      await setDoc(doc(db, 'siteSettings', 'automation'), {
        key: 'automation',
        config: {
          autoNotifyBotEnabled: Boolean(next.autoNotifyBotEnabled),
          autoRegisterBotEnabled: Boolean(next.autoRegisterBotEnabled),
          remindMinutesBefore: Math.max(15, Math.min(240, Number(next.remindMinutesBefore) || 60)),
        },
        updatedAt: now,
      });
      await logAdminAction({
        action: 'Update Automation Bots',
        module: 'Automation',
        targetId: 'automation',
        targetLabel: 'Site Bots',
        details: `Auto-Notify: ${next.autoNotifyBotEnabled ? 'ON' : 'OFF'}, Auto-Register: ${next.autoRegisterBotEnabled ? 'ON' : 'OFF'}, Lead: ${next.remindMinutesBefore}m.`,
        adminEmail: user.email,
      });
      flash(
        `Automation updated — Reminder Bot: ${next.autoNotifyBotEnabled ? 'ON' : 'OFF'}, Auto-Book Bot: ${next.autoRegisterBotEnabled ? 'ON' : 'OFF'}.`
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'siteSettings/automation');
    } finally {
      setBusy(false);
    }
  };

  const handleExportBackup = async () => {
    setBusy(true);
    try {
      const payload: {
        exportedAt: string;
        app: string;
        collections: Record<string, Array<{ id: string; data: Record<string, unknown> }>>;
      } = {
        exportedAt: new Date().toISOString(),
        app: 'NAMO ORG',
        collections: {},
      };
      let totalDocs = 0;
      for (const colName of BACKUP_COLLECTIONS) {
        const snap = await getDocs(query(collection(db, colName), limit(200)));
        payload.collections[colName] = snap.docs.map((d) => ({
          id: d.id,
          data: d.data() as Record<string, unknown>,
        }));
        totalDocs += snap.size;
      }
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `namo-org-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      await logAdminAction({
        action: 'Export Database Backup',
        module: 'Backup',
        details: `Exported ${totalDocs} documents across ${BACKUP_COLLECTIONS.length} collections.`,
        adminEmail: user.email,
      });
      flash(`Downloaded JSON backup (${totalDocs} documents).`);
    } catch (err) {
      flash(err instanceof Error ? err.message : 'Backup export failed.', true);
    } finally {
      setBusy(false);
    }
  };

  const handleBackupFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (!parsed || typeof parsed !== 'object' || !parsed.collections) {
        throw new Error('Invalid backup format. Expected a NAMO ORG JSON backup file.');
      }
      let count = 0;
      const safeCols: Record<string, Array<{ id: string; data: Record<string, unknown> }>> = {};
      for (const [col, arr] of Object.entries(parsed.collections)) {
        if (!BACKUP_COLLECTIONS.includes(col) || !Array.isArray(arr)) continue;
        safeCols[col] = arr
          .filter((item) => item && typeof item.id === 'string' && item.data && typeof item.data === 'object')
          .slice(0, 200);
        count += safeCols[col].length;
      }
      setRestorePreview({ count, collections: safeCols });
    } catch (err) {
      flash(err instanceof Error ? err.message : 'Could not parse backup file.', true);
    }
  };

  const handleConfirmRestore = async () => {
    if (!restorePreview) return;
    setBusy(true);
    try {
      const entries: Array<{ col: string; id: string; data: Record<string, unknown> }> = [];
      for (const [col, items] of Object.entries(restorePreview.collections)) {
        for (const item of items) {
          entries.push({ col, id: item.id, data: item.data });
        }
      }
      // Firestore batch limit is 500; chunk safely by 400
      for (let i = 0; i < entries.length; i += 400) {
        const batch = writeBatch(db);
        for (const ent of entries.slice(i, i + 400)) {
          batch.set(doc(db, ent.col, ent.id), ent.data, { merge: true });
        }
        await batch.commit();
      }
      await logAdminAction({
        action: 'Restore Database Backup',
        module: 'Backup',
        details: `Restored ${entries.length} documents from JSON backup.`,
        adminEmail: user.email,
      });
      setRestorePreview(null);
      flash(`Restored ${entries.length} records successfully.`);
      onRefreshPublic();
      await loadAdminData();
    } catch (err) {
      flash(err instanceof Error ? err.message : 'Restore failed.', true);
    } finally {
      setBusy(false);
    }
  };

  const navItems: { id: AdminTab; label: string; icon: React.ReactNode }[] = [
    { id: 'overview', label: 'Overview', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'events', label: 'Tournaments & Scrims', icon: <Trophy className="w-4 h-4" /> },
    { id: 'scrimScheduler', label: 'Scrim Scheduler & Share', icon: <Calendar className="w-4 h-4" /> },
    { id: 'qualifierBuilder', label: 'Qualifier & Formats', icon: <Layers className="w-4 h-4" /> },
    { id: 'posterEditor', label: 'Poster Editor (IMG)', icon: <ImageIcon className="w-4 h-4" /> },
    { id: 'registrations', label: 'Registrations & Slots', icon: <KeyRound className="w-4 h-4" /> },
    { id: 'pointTables', label: 'Point Table Builder', icon: <Table2 className="w-4 h-4" /> },
    { id: 'certificates', label: 'Certificate Builder', icon: <Award className="w-4 h-4" /> },
    { id: 'lineupManager', label: 'Lineup Manager', icon: <Users className="w-4 h-4" /> },
    { id: 'chatMod', label: 'World Chat Mod', icon: <MessageSquare className="w-4 h-4" /> },
    { id: 'gamesTemplates', label: 'Games & Templates', icon: <Gamepad2 className="w-4 h-4" /> },
    { id: 'themeBranding', label: 'Theme & Branding', icon: <Palette className="w-4 h-4" /> },
    { id: 'leaderboard', label: 'Leaderboard & Audit', icon: <Database className="w-4 h-4" /> },
    { id: 'users', label: 'Users & Bans', icon: <Users className="w-4 h-4" /> },
    { id: 'teams', label: 'Teams', icon: <Ban className="w-4 h-4" /> },
    { id: 'premium', label: 'Premium Inquiries', icon: <Crown className="w-4 h-4" /> },
    { id: 'premiumEconomy', label: 'Prices, Coupons & Offers', icon: <Gift className="w-4 h-4" /> },
    { id: 'streams', label: 'Live Streams', icon: <Radio className="w-4 h-4" /> },
    { id: 'notifications', label: 'Notifications', icon: <Bell className="w-4 h-4" /> },
    { id: 'support', label: 'Support Chat', icon: <MessageSquare className="w-4 h-4" /> },
    { id: 'cms', label: 'Website CMS', icon: <FileText className="w-4 h-4" /> },
    { id: 'ads', label: 'Advertisement Mode', icon: <Megaphone className="w-4 h-4" /> },
    { id: 'collabs', label: 'Collaborations', icon: <Handshake className="w-4 h-4" /> },
    { id: 'tasks', label: 'Tasks & Referrals', icon: <Gift className="w-4 h-4" /> },
    { id: 'pinAndOg', label: 'Pinned & OG AI', icon: <Pin className="w-4 h-4 text-amber-300" /> },
    { id: 'seasonMgr', label: 'Season Management', icon: <Calendar className="w-4 h-4 text-sky-300" /> },
    { id: 'festivalThemesMgr', label: 'Festival Themes', icon: <Palette className="w-4 h-4 text-pink-300" /> },
    { id: 'seasonRewardsMgr', label: 'Season Grand Rewards', icon: <Gift className="w-4 h-4 text-amber-300" /> },
    { id: 'scrimEligibilityMgr', label: 'Scrims Eligibility', icon: <Trophy className="w-4 h-4 text-emerald-300" /> },
    { id: 'aiMiniModMgr', label: 'AI Mini Mod Settings', icon: <Bot className="w-4 h-4 text-emerald-300" /> },
    { id: 'miniGamesMgr', label: 'Mini Games Mgmt', icon: <Gamepad2 className="w-4 h-4 text-purple-300" /> },
    { id: 'namoAi', label: 'NAMO AI Manager', icon: <Bot className="w-4 h-4 text-purple-300" /> },
    { id: 'aiReports', label: 'AI Daily Reports', icon: <Bot className="w-4 h-4 text-cyan-300" /> },
    { id: 'idp', label: 'IDP Control Panel', icon: <KeyRound className="w-4 h-4" /> },
    { id: 'analytics', label: 'Live DAU Analytics', icon: <Users className="w-4 h-4 text-emerald-300" /> },
    { id: 'roles', label: 'Multi-Role Manager', icon: <Shield className="w-4 h-4" /> },
    { id: 'wizardDrafts', label: 'Wizard & Drafts', icon: <FileText className="w-4 h-4" /> },
    { id: 'bookings', label: 'Slot Bookings (IDs)', icon: <KeyRound className="w-4 h-4" /> },
    { id: 'maintenance', label: 'Maintenance Flags', icon: <ShieldCheck className="w-4 h-4 text-amber-300" /> },
    { id: 'mediaHub', label: 'Media & GIF Hub', icon: <ImageIcon className="w-4 h-4" /> },
    { id: 'updatesMgr', label: 'Update Center Mgr', icon: <Megaphone className="w-4 h-4" /> },
    { id: 'socialMgr', label: 'Social Media Links', icon: <Bell className="w-4 h-4" /> },
    { id: 'themeBuilder2', label: 'Theme Builder 2.0', icon: <Palette className="w-4 h-4" /> },
    { id: 'recorder', label: 'Screen Recorder', icon: <Radio className="w-4 h-4" /> },
    { id: 'archiveLogs', label: 'Archive & Audit Filter', icon: <History className="w-4 h-4" /> },
    { id: 'moderators', label: 'Co-Admins & Mods', icon: <ShieldCheck className="w-4 h-4" /> },
    ...(isFounderAdmin ? [{ id: 'backup' as AdminTab, label: 'Backup & Recovery', icon: <HardDriveDownload className="w-4 h-4" /> }] : []),
    { id: 'logs', label: 'Activity Logs', icon: <History className="w-4 h-4" /> },
  ];

  const gameNames = games.length > 0 ? games.map((g) => g.name) : ['Free Fire MAX', 'BGMI', 'COD Mobile', 'Valorant'];

  const filteredNavItems = navSearch.trim()
    ? navItems.filter((item) => item.label.toLowerCase().includes(navSearch.trim().toLowerCase()))
    : navItems;

  return (
    <div className="pb-16 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Admin Sidebar (scrollable so all sub-admin tabs stay reachable) */}
      <aside className="lg:col-span-3 rounded-xl border border-white/10 bg-[#100f17] p-3 lg:sticky lg:top-20 lg:max-h-[calc(100vh-6rem)] flex flex-col">
        <div className="px-3 py-2.5 border-b border-white/10 mb-2 space-y-2 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <div className="text-sm font-bold text-white flex items-center gap-2 min-w-0">
              {isFounderAdmin ? <FounderBadge compact /> : <Shield className="w-4 h-4 text-purple-400 shrink-0" />}
              <span className="truncate">{isCoAdmin ? (coAdminEntry?.roleLabel || 'Co-Admin Desk') : 'Founder Admin Desk'}</span>
            </div>
            {onOpenQuickPopup && (
              <button
                type="button"
                onClick={onOpenQuickPopup}
                className="shrink-0 rounded-md border border-purple-400/40 bg-purple-500/20 px-2 py-0.5 text-[10px] font-bold text-purple-200 hover:bg-purple-500/30 cursor-pointer"
              >
                Popup
              </button>
            )}
          </div>
          <div className="text-[11px] text-zinc-400 truncate">{user.email}</div>
          <input
            type="text"
            value={navSearch}
            onChange={(e) => setNavSearch(e.target.value)}
            placeholder="Find Co-Admin, Season, IDP..."
            className="w-full rounded-lg border border-white/10 bg-[#09090d] px-2.5 py-1.5 text-[11px] text-white focus:border-purple-400 focus:outline-none"
          />
        </div>
        <nav className="flex lg:flex-col gap-1 overflow-x-auto lg:overflow-x-hidden lg:overflow-y-auto pb-1 lg:pb-2 scroll-smooth [scrollbar-width:thin]">
          {filteredNavItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => { setTab(item.id); setStatusMsg(''); setErrorMsg(''); }}
              className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                tab === item.id ? 'bg-purple-600 text-white' : 'text-zinc-300 hover:bg-white/5 hover:text-white'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}
        </nav>
      </aside>

      {/* Main Panel */}
      <section className="lg:col-span-9 space-y-6">
        {statusMsg && (
          <div className="rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-100">
            {statusMsg}
          </div>
        )}
        {errorMsg && (
          <div className="rounded-lg border border-red-500/35 bg-red-500/10 px-4 py-3 text-xs text-red-100">
            {errorMsg}
          </div>
        )}

        {tab === 'overview' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h1 className="text-2xl font-bold text-white">
                  {isCoAdmin ? 'Co-Admin Control Center' : 'Founder Control Center'}
                </h1>
                <p className="text-xs text-zinc-400 mt-0.5">Live metrics synced directly from Firestore.</p>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={handleSeed}
                className="rounded-lg bg-purple-600 px-4 py-2 text-xs font-semibold text-white hover:bg-purple-500 disabled:opacity-50 cursor-pointer"
              >
                {busy ? 'Initializing...' : 'Initialize Starter Content'}
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-px bg-white/10 border border-white/10 rounded-xl overflow-hidden">
              {[
                { label: 'Users', val: usersList.length },
                { label: 'Squads', val: teams.length },
                { label: 'Events', val: events.length },
                { label: 'Registrations', val: regsList.length },
                { label: 'Supported Games', val: gameNames.length },
                { label: 'Pending Premium', val: premRequests.filter((p) => p.status === 'pending_verification').length },
                { label: 'Open Reports', val: suspiciousReports.filter((r) => r.status === 'open').length },
                { label: 'Active Bans', val: bans.filter((b) => b.active).length },
              ].map((k) => (
                <div key={k.label} className="bg-[#100f17] p-5">
                  <div className="text-xs text-zinc-400">{k.label}</div>
                  <div className="mt-1 font-mono text-2xl font-bold text-white tabular-nums">{k.val}</div>
                </div>
              ))}
            </div>

            {/* Automation Bot Controls */}
            <div className="rounded-xl border border-purple-500/35 bg-[#100f17] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-bold text-white">
                  <Bot className="w-4 h-4 text-purple-400" />
                  Automation Bot Controls
                </div>
                <span className="text-[11px] text-zinc-400">Live across all active users</span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                <label className="flex items-center justify-between gap-3 rounded-lg border border-white/10 bg-[#09090d] px-3.5 py-3 cursor-pointer">
                  <span className="text-zinc-200 font-medium">Auto-Notification Bot</span>
                  <input
                    type="checkbox"
                    checked={automationDraft.autoNotifyBotEnabled}
                    onChange={(e) => {
                      const next = { ...automationDraft, autoNotifyBotEnabled: e.target.checked };
                      setAutomationDraft(next);
                      void handleSaveAutomation(next);
                    }}
                    className="accent-purple-500"
                  />
                </label>
                <label className="flex items-center justify-between gap-3 rounded-lg border border-white/10 bg-[#09090d] px-3.5 py-3 cursor-pointer">
                  <span className="text-zinc-200 font-medium">Auto-Registration Bot</span>
                  <input
                    type="checkbox"
                    checked={automationDraft.autoRegisterBotEnabled}
                    onChange={(e) => {
                      const next = { ...automationDraft, autoRegisterBotEnabled: e.target.checked };
                      setAutomationDraft(next);
                      void handleSaveAutomation(next);
                    }}
                    className="accent-emerald-500"
                  />
                </label>
                <div className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#09090d] px-3.5 py-2.5">
                  <span className="text-zinc-300">Remind Before (min)</span>
                  <input
                    type="number"
                    min={15}
                    max={240}
                    value={automationDraft.remindMinutesBefore}
                    onChange={(e) => setAutomationDraft((p) => ({ ...p, remindMinutesBefore: Number(e.target.value) }))}
                    onBlur={() => void handleSaveAutomation(automationDraft)}
                    className="w-16 rounded border border-white/10 bg-[#100f17] px-2 py-1 text-right font-mono text-white"
                  />
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-white/10 bg-[#100f17] p-5 text-xs text-zinc-300 leading-relaxed flex flex-wrap items-center justify-between gap-3">
              <div>
                <strong className="text-white">Role Hierarchy Enforced Server-Side:</strong> Founder Admin ({' '}
                <span className="font-mono text-purple-300">{ADMIN_EMAIL}</span>) manages Co-Admins & backups. Co-Admins can organize scrims, tournaments, slots, leaderboards, and moderators. Active Moderators ({' '}
                <span className="font-mono text-emerald-300">{MODERATOR_EMAIL}</span> + added mod emails) access enabled tools in <strong>Moderator Panel</strong>.
              </div>
              <button
                type="button"
                onClick={() => setTab('moderators')}
                className="shrink-0 rounded-lg bg-purple-600/20 border border-purple-400/40 px-3 py-1.5 text-[11px] font-semibold text-purple-200 hover:bg-purple-600/30 cursor-pointer"
              >
                Manage Co-Admins & Mods
              </button>
            </div>
          </div>
        )}

        {tab === 'pointTables' && (
          <PointTableBuilder
            events={events}
            games={games}
            adminEmail={user.email || ADMIN_EMAIL}
            onFlash={flash}
            initialEventId={ptJumpEventId}
          />
        )}

        {(tab === 'scrimScheduler' || tab === 'qualifierBuilder' || tab === 'lineupManager' || tab === 'chatMod') && (
          <AdminPhase3Events
            section={
              tab === 'scrimScheduler'
                ? 'scrims'
                : tab === 'qualifierBuilder'
                  ? 'qualifier'
                  : tab === 'lineupManager'
                    ? 'lineup'
                    : 'chatMod'
            }
            events={events}
            adminEmail={user.email || ADMIN_EMAIL}
            onFlash={flash}
            onRefresh={onRefreshPublic}
            onJumpPointTable={(evId) => {
              setPtJumpEventId(evId);
              setTab('pointTables');
            }}
          />
        )}

        {tab === 'posterEditor' && <PosterEditor events={events} />}

        {tab === 'premiumEconomy' && (
          <AdminPhase3Economy
            usersList={usersList}
            adminEmail={user.email || ADMIN_EMAIL}
            onFlash={flash}
            onRefresh={loadAdminData}
          />
        )}

        {tab === 'certificates' && (
          <CertificateBuilder events={events} usersList={usersList} adminEmail={user.email || ADMIN_EMAIL} onFlash={flash} />
        )}

        {tab === 'gamesTemplates' && (
          <TemplatesAndGames
            games={games}
            events={events}
            teams={teams}
            adminEmail={user.email || ADMIN_EMAIL}
            onRefreshPublic={onRefreshPublic}
            onUseEventTemplate={(tpl) => {
              setEvType(tpl.eventType);
              setEvTitle(tpl.title);
              setEvGame(tpl.game);
              setEvFormat(tpl.format);
              setEvPrize(tpl.prizePool);
              setEvFee(tpl.registrationFee);
              setEvSlots(tpl.totalSlots);
              setEvRules(tpl.rules);
              setEvSchedule(tpl.scheduleText);
              setEvScoring(tpl.scoringSystem);
              setEvCertTpl(tpl.certificateTemplateId);
              setTab('events');
              flash(`Loaded event template "${tpl.title}". Adjust date/slots and click Publish Event.`);
            }}
            onFlash={flash}
          />
        )}

        {tab === 'themeBranding' && (
          <ThemeAndBrandingPanel adminEmail={user.email || ADMIN_EMAIL} onFlash={flash} />
        )}

        {(tab === 'ads' || tab === 'collabs' || tab === 'tasks') && (
          <AdminGrowthModules
            mode={tab}
            teams={teams}
            usersList={usersList}
            adminEmail={user.email || ADMIN_EMAIL}
            onFlash={flash}
            onRefreshPublic={onRefreshPublic}
          />
        )}

        {tab === 'moderators' && (
          <div className="space-y-6">
            {/* Co-Admin Access Manager */}
            <div className="rounded-xl border border-purple-500/35 bg-[#100f17] p-6 space-y-5">
              <div>
                <h2 className="text-lg font-bold text-white flex items-center gap-2">
                  <Crown className="w-5 h-5 text-purple-400" />
                  Co-Admin Emails & Access
                </h2>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Add trusted teammate emails as Co-Admins so they can open this Admin Panel to organize scrims, tournaments, slots, point tables, ads, tasks, and moderators. Only the Founder Admin can add or remove Co-Admins.
                </p>
              </div>

              {isFounderAdmin ? (
                <>
                  <form onSubmit={handleAddCoAdmin} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                    <input
                      required
                      type="email"
                      value={coEmailInput}
                      onChange={(e) => setCoEmailInput(e.target.value)}
                      placeholder="coadmin@gmail.com"
                      className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-white"
                    />
                    <input
                      value={coNameInput}
                      onChange={(e) => setCoNameInput(e.target.value)}
                      placeholder="Display name (e.g. Rohan)"
                      className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-white"
                    />
                    <input
                      value={coRoleInput}
                      onChange={(e) => setCoRoleInput(e.target.value)}
                      maxLength={30}
                      placeholder="Role label (e.g. CO-ADMIN)"
                      className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-white uppercase"
                    />
                    <input
                      value={coNotesInput}
                      onChange={(e) => setCoNotesInput(e.target.value)}
                      maxLength={120}
                      placeholder="Note (e.g. Scrims Manager)"
                      className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-white"
                    />
                    <div className="sm:col-span-2 lg:col-span-4 flex flex-wrap items-center justify-between gap-3">
                      <span className="text-[11px] text-zinc-400">
                        Tip: Ask your Co-Admin to sign in with the exact verified email below to unlock the Co-Admin button automatically.
                      </span>
                      <button
                        type="submit"
                        disabled={busy}
                        className="rounded-lg bg-purple-600 px-4 py-2 text-xs font-semibold text-white hover:bg-purple-500 disabled:opacity-50 cursor-pointer"
                      >
                        {busy ? 'Saving...' : 'Add / Update Co-Admin'}
                      </button>
                    </div>
                  </form>

                  <div className="space-y-2 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-purple-500/25 bg-[#09090d] px-3.5 py-2.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <FounderBadge />
                        <span className="font-semibold text-white">Founder Admin</span>
                        <span className="font-mono text-zinc-400">{ADMIN_EMAIL}</span>
                      </div>
                      <span className="text-[11px] text-purple-300">Owner · Permanent</span>
                    </div>

                    {coAdminsList.map((ca) => (
                      <div key={ca.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/10 bg-[#09090d] px-3.5 py-2.5">
                        <div className="space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="inline-flex items-center rounded-full bg-indigo-500/20 border border-indigo-400/40 px-2 py-0.5 text-[10px] font-bold uppercase text-indigo-200">
                              {ca.roleLabel || 'CO-ADMIN'}
                            </span>
                            <span className="font-semibold text-white">{ca.displayName}</span>
                            <span className="font-mono text-zinc-400">{ca.email}</span>
                          </div>
                          {ca.notes && <div className="text-[11px] text-zinc-500">{ca.notes}</div>}
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setCoEmailInput(ca.email);
                              setCoNameInput(ca.displayName);
                              setCoRoleInput(ca.roleLabel || 'CO-ADMIN');
                              setCoNotesInput(ca.notes || '');
                            }}
                            className="rounded px-2 py-1 bg-white/5 text-zinc-200 hover:bg-white/10 cursor-pointer"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleToggleCoAdmin(ca)}
                            className={`rounded px-2 py-1 cursor-pointer ${
                              ca.active ? 'bg-emerald-500/20 text-emerald-200' : 'bg-zinc-700/40 text-zinc-300'
                            }`}
                          >
                            {ca.active ? 'Active' : 'Disabled'}
                          </button>
                          <button
                            type="button"
                            aria-label={`Remove co-admin ${ca.email}`}
                            onClick={() => void handleDeleteCoAdmin(ca)}
                            className="rounded p-1 bg-red-500/15 text-red-300 hover:bg-red-500/25 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                    {coAdminsList.length === 0 && (
                      <div className="text-zinc-500 px-1">No Co-Admins added yet. Enter an email above to grant access.</div>
                    )}
                  </div>
                </>
              ) : (
                <div className="rounded-lg border border-white/10 bg-[#09090d] px-4 py-3 text-xs text-zinc-300">
                  Signed in as Co-Admin (<span className="font-mono text-purple-300">{user.email}</span>). You can organize scrims, tournaments, slots, leaderboards, and moderators below. Only the Founder Admin ({ADMIN_EMAIL}) can add or remove Co-Admins.
                </div>
              )}
            </div>

            <div className="rounded-xl border border-emerald-500/30 bg-[#100f17] p-6 space-y-5">
              <div>
                <h2 className="text-lg font-bold text-white">Moderator Emails & Custom Symbols</h2>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Add moderator email addresses and assign each moderator a unique symbol badge shown beside their name across chat, profile, and header.
                </p>
              </div>
              <form onSubmit={handleAddModerator} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                <input
                  required
                  type="email"
                  value={modEmailInput}
                  onChange={(e) => setModEmailInput(e.target.value)}
                  placeholder="moderator@gmail.com"
                  className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-white"
                />
                <input
                  value={modNameInput}
                  onChange={(e) => setModNameInput(e.target.value)}
                  placeholder="Display name (e.g. Aryan)"
                  className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-white"
                />
                <input
                  value={modSymbolInput}
                  onChange={(e) => setModSymbolInput(e.target.value)}
                  maxLength={8}
                  placeholder="Symbol (e.g. 🛡️)"
                  className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-white"
                />
                <input
                  value={modLabelInput}
                  onChange={(e) => setModLabelInput(e.target.value)}
                  maxLength={16}
                  placeholder="Badge label (e.g. MOD)"
                  className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-white uppercase"
                />
                <div className="sm:col-span-2 lg:col-span-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {MOD_SYMBOL_OPTIONS.map((opt) => (
                      <button
                        key={opt.label}
                        type="button"
                        onClick={() => {
                          setModSymbolInput(opt.symbol);
                          setModLabelInput(opt.label);
                        }}
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold border cursor-pointer transition-colors ${
                          modSymbolInput === opt.symbol && modLabelInput.toUpperCase() === opt.label
                            ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                            : 'bg-white/5 border-white/10 text-zinc-300 hover:bg-white/10'
                        }`}
                      >
                        <span>{opt.symbol}</span>
                        <span>{opt.label}</span>
                      </button>
                    ))}
                  </div>
                  <button
                    type="submit"
                    disabled={busy}
                    className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50 cursor-pointer"
                  >
                    {busy ? 'Saving...' : 'Save Moderator'}
                  </button>
                </div>
              </form>

              <div className="space-y-2 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/10 bg-[#09090d] px-3.5 py-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <ModeratorBadge symbol="🛡️" label="MOD" />
                    <span className="font-semibold text-white">Primary Moderator</span>
                    <span className="font-mono text-zinc-400">{MODERATOR_EMAIL}</span>
                  </div>
                  <span className="text-[11px] text-emerald-300">Default active</span>
                </div>
                {allMods.map((m) => (
                  <div key={m.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/10 bg-[#09090d] px-3.5 py-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <ModeratorBadge symbol={m.symbol} label={m.symbolLabel} />
                      <span className="font-semibold text-white">{m.displayName}</span>
                      <span className="font-mono text-zinc-400">{m.email}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setModEmailInput(m.email);
                          setModNameInput(m.displayName);
                          setModSymbolInput(m.symbol);
                          setModLabelInput(m.symbolLabel);
                        }}
                        className="rounded px-2 py-1 bg-white/5 text-zinc-200 hover:bg-white/10 cursor-pointer"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleToggleModerator(m)}
                        className={`rounded px-2 py-1 cursor-pointer ${
                          m.active ? 'bg-emerald-500/20 text-emerald-200' : 'bg-zinc-700/40 text-zinc-300'
                        }`}
                      >
                        {m.active ? 'Active' : 'Disabled'}
                      </button>
                      <button
                        type="button"
                        aria-label={`Remove moderator ${m.email}`}
                        onClick={() => void handleDeleteModerator(m)}
                        className="rounded p-1 bg-red-500/15 text-red-300 hover:bg-red-500/25 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Founder Admin Approval Queue for Moderators */}
            <div className="rounded-xl border border-amber-500/35 bg-[#100f17] p-6 space-y-4">
              <div>
                <h2 className="text-lg font-bold text-white">Moderator Approval Queue</h2>
                <p className="text-xs text-zinc-400 mt-0.5">
                  After entering the moderator password, moderators wait here until the Founder Admin approves their account. You can revoke access at any time.
                </p>
              </div>
              <div className="space-y-2 text-xs">
                {modApprovals.map((app) => (
                  <div key={app.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/10 bg-[#09090d] px-3.5 py-3">
                    <div>
                      <div className="font-semibold text-white flex flex-wrap items-center gap-2">
                        <span>{app.displayName}</span>
                        <span className="font-mono text-zinc-400 font-normal">{app.email}</span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                            app.status === 'approved'
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : app.status === 'rejected'
                              ? 'bg-red-500/20 text-red-300'
                              : 'bg-amber-500/20 text-amber-200'
                          }`}
                        >
                          {app.status}
                        </span>
                      </div>
                      {app.note && <div className="text-zinc-400 mt-0.5">{app.note}</div>}
                      <div className="text-[11px] text-zinc-500 mt-0.5">Updated {formatDateTime(app.updatedAt)}</div>
                    </div>
                    {isFounderAdmin ? (
                      <div className="flex items-center gap-2">
                        {app.status !== 'approved' && (
                          <button
                            type="button"
                            onClick={() => void handleModApprovalDecision(app, 'approved')}
                            className="rounded-lg bg-emerald-600 px-3 py-1.5 font-semibold text-white hover:bg-emerald-500 cursor-pointer"
                          >
                            Approve
                          </button>
                        )}
                        {app.status !== 'rejected' && (
                          <button
                            type="button"
                            onClick={() => void handleModApprovalDecision(app, 'rejected')}
                            className="rounded-lg bg-red-500/20 border border-red-500/40 px-3 py-1.5 font-semibold text-red-200 hover:bg-red-500/30 cursor-pointer"
                          >
                            {app.status === 'approved' ? 'Revoke' : 'Reject'}
                          </button>
                        )}
                      </div>
                    ) : (
                      <span className="text-[11px] text-zinc-500">Founder approval required</span>
                    )}
                  </div>
                ))}
                {modApprovals.length === 0 && (
                  <div className="text-zinc-500 px-1">No moderator approval requests yet.</div>
                )}
              </div>
            </div>

            <div className="rounded-xl border border-white/10 bg-[#100f17] p-6 space-y-4">
              <div>
                <h2 className="text-lg font-bold text-white">Moderator Permission Control</h2>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Applies to approved moderators ({MODERATOR_EMAIL} and added moderator emails). Password login + Founder approval required.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                {[
                  { key: 'canCreateEvents' as const, label: 'Create & manage tournaments / scrims' },
                  { key: 'canViewRegistrations' as const, label: 'View team registrations' },
                  { key: 'canApproveRegistrations' as const, label: 'Approve / reject / waitlist registrations' },
                  { key: 'canManageSlots' as const, label: 'Adjust available event slots' },
                  { key: 'canViewSupport' as const, label: 'View player support chats' },
                  { key: 'canReplySupport' as const, label: 'Reply & update status on support chats' },
                  { key: 'canSendNotifications' as const, label: 'Send announcements & notifications' },
                  { key: 'canReportSuspicious' as const, label: 'Report suspicious players & teams' },
                ].map((perm) => (
                  <label
                    key={perm.key}
                    className="flex items-center justify-between gap-3 rounded-lg border border-white/10 bg-[#09090d] px-3.5 py-2.5 cursor-pointer"
                  >
                    <span className="text-zinc-200">{perm.label}</span>
                    <input
                      type="checkbox"
                      checked={Boolean(modPermDraft[perm.key])}
                      onChange={(e) => setModPermDraft((p) => ({ ...p, [perm.key]: e.target.checked }))}
                    />
                  </label>
                ))}
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={handleSaveModPermissions}
                className="rounded-lg bg-purple-600 px-5 py-2 text-xs font-semibold text-white hover:bg-purple-500 disabled:opacity-50 cursor-pointer"
              >
                {busy ? 'Saving...' : 'Save Moderator Permissions'}
              </button>
            </div>

            <div className="rounded-xl border border-white/10 bg-[#100f17] p-6 space-y-3">
              <h3 className="text-base font-semibold text-white">Suspicious Player & Team Reports</h3>
              <div className="space-y-2 text-xs">
                {suspiciousReports.map((rep) => (
                  <div key={rep.id} className="rounded-lg border border-white/10 bg-[#09090d] p-3.5 flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="font-semibold text-white">
                        {rep.targetName} <span className="text-zinc-400 font-normal">({rep.targetType}{rep.targetId ? ` · ${rep.targetId}` : ''})</span>
                      </div>
                      <div className="text-zinc-300 mt-0.5">{rep.reason}</div>
                      <div className="text-[11px] text-zinc-500 mt-1">
                        Reported by {rep.reporterEmail} · {formatDateTime(rep.createdAt)} · Status: <span className="text-purple-300 capitalize">{rep.status}</span>
                      </div>
                    </div>
                    <div className="flex gap-1.5">
                      {(['reviewed', 'actioned', 'dismissed'] as const).map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => handleReportStatus(rep, st)}
                          className={`rounded px-2 py-1 capitalize cursor-pointer ${
                            rep.status === st ? 'bg-purple-600 text-white' : 'bg-white/5 text-zinc-300 hover:bg-white/10'
                          }`}
                        >
                          {st}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
                {suspiciousReports.length === 0 && <div className="text-zinc-500">No suspicious reports submitted yet.</div>}
              </div>
            </div>
          </div>
        )}

        {tab === 'backup' && isFounderAdmin && (
          <div className="space-y-6">
            <div className="rounded-xl border border-white/10 bg-[#100f17] p-6 space-y-4">
              <h2 className="text-lg font-bold text-white">Database Backup & Recovery</h2>
              <p className="text-xs text-zinc-400 leading-relaxed">
                Download a full JSON snapshot of events, teams, leaderboards, point tables, certificates, games, templates, CMS, themes, branding, permissions, notifications, and logs. Restore merges documents safely without deleting unrelated records.
              </p>
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleExportBackup}
                  className="inline-flex items-center gap-2 rounded-lg bg-purple-600 px-4 py-2 text-xs font-semibold text-white hover:bg-purple-500 disabled:opacity-50 cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  Export JSON Backup
                </button>
                <label className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-white/5 px-4 py-2 text-xs font-medium text-white hover:bg-white/10 cursor-pointer">
                  <Upload className="w-4 h-4" />
                  Select Backup JSON to Restore
                  <input type="file" accept="application/json,.json" onChange={handleBackupFilePick} className="hidden" />
                </label>
              </div>
            </div>

            {restorePreview && (
              <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-5 space-y-3 text-xs text-amber-100">
                <div className="font-semibold">
                  Ready to restore {restorePreview.count} documents across {Object.keys(restorePreview.collections).length} collections.
                </div>
                <p className="text-amber-200/80">
                  Existing records with matching IDs will be merged/updated. Please verify you selected the right snapshot.
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleConfirmRestore}
                    className="rounded-lg bg-amber-600 px-4 py-2 font-semibold text-white hover:bg-amber-500 cursor-pointer"
                  >
                    {busy ? 'Restoring...' : 'Confirm Restore'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setRestorePreview(null)}
                    className="rounded-lg border border-white/20 px-4 py-2 text-white cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {tab === 'events' && (
          <div className="space-y-6">
            <form onSubmit={handleCreateEvent} className="rounded-xl border border-white/10 bg-[#100f17] p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-bold text-white">Create Tournament or Daily Scrim</h2>
                <button
                  type="button"
                  onClick={() => setTab('gamesTemplates')}
                  className="text-xs text-purple-300 underline cursor-pointer"
                >
                  Load from Event Template
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <select value={evType} onChange={(e) => setEvType(e.target.value as 'tournament' | 'scrim')} className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white">
                  <option value="tournament">Tournament</option>
                  <option value="scrim">Daily Scrim</option>
                </select>
                <input required value={evTitle} onChange={(e) => setEvTitle(e.target.value)} placeholder="Event Title *" className="md:col-span-2 rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white" />
                <select value={evGame} onChange={(e) => setEvGame(e.target.value)} className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white">
                  {gameNames.map((g) => <option key={g} value={g}>{g}</option>)}
                </select>
                <input value={evFormat} onChange={(e) => setEvFormat(e.target.value)} placeholder="Format (4v4 Squad)" className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white" />
                <input value={evPrize} onChange={(e) => setEvPrize(e.target.value)} placeholder="Prize / Points" className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white" />
                <input value={evFee} onChange={(e) => setEvFee(e.target.value)} placeholder="Registration Fee (Free / ₹99)" className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white" />
                <input type="date" value={evDate} onChange={(e) => setEvDate(e.target.value)} className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white" />
                <input value={evTime} onChange={(e) => setEvTime(e.target.value)} placeholder="Time (20:00 IST)" className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white" />
                <input type="number" min={1} max={500} value={evSlots} onChange={(e) => setEvSlots(Number(e.target.value))} placeholder="Total Slots" className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white" />
                <input value={evDeadline} onChange={(e) => setEvDeadline(e.target.value)} placeholder="Registration Deadline" className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white" />
                <select value={evStatus} onChange={(e) => setEvStatus(e.target.value as EsportsEvent['status'])} className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white">
                  <option value="open">Open</option>
                  <option value="draft">Draft</option>
                  <option value="closed">Closed</option>
                  <option value="live">Live</option>
                  <option value="inactive">Inactive</option>
                </select>
                <select value={evScoring} onChange={(e) => setEvScoring(e.target.value)} className="md:col-span-2 rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white">
                  {SCORING_PRESETS.map((p) => <option key={p.id} value={p.label}>{p.label}</option>)}
                </select>
                <input value={evCertTpl} onChange={(e) => setEvCertTpl(e.target.value)} placeholder="Cert Template ID (optional)" className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white" />
                <input type="number" min={1} max={24} value={evDurationHours} onChange={(e) => setEvDurationHours(Number(e.target.value))} placeholder="Duration (hrs/day)" className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white" />
                <input type="number" min={1} max={60} value={evSeriesDays} onChange={(e) => setEvSeriesDays(Number(e.target.value))} placeholder="Runs For (days)" className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white" />
                <label className="flex items-center gap-2 rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-xs text-zinc-200 cursor-pointer">
                  <input type="checkbox" checked={evAutoBook} onChange={(e) => setEvAutoBook(e.target.checked)} className="accent-emerald-500" />
                  Enable Auto-Book Slot Bot
                </label>
              </div>
              <input value={evSchedule} onChange={(e) => setEvSchedule(e.target.value)} placeholder="Schedule summary" className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white" />
              <textarea rows={2} value={evRules} onChange={(e) => setEvRules(e.target.value)} placeholder="Event Rules" className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white" />
              <button type="submit" disabled={busy} className="rounded-lg bg-purple-600 px-5 py-2 text-xs font-semibold text-white hover:bg-purple-500 cursor-pointer">
                Publish Event
              </button>
            </form>

            {/* Lobby Room Publisher */}
            <form onSubmit={handleSaveLobby} className="rounded-xl border border-white/10 bg-[#100f17] p-6 space-y-3">
              <h3 className="text-base font-semibold text-white">Publish Custom Lobby Credentials</h3>
              <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                <select required value={lobbyEventId} onChange={(e) => setLobbyEventId(e.target.value)} className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white">
                  <option value="">Select event...</option>
                  {events.map((e) => <option key={e.id} value={e.id}>{e.title}</option>)}
                </select>
                <input required value={lobbyRoomId} onChange={(e) => setLobbyRoomId(e.target.value)} placeholder="Room ID *" className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm font-mono text-white" />
                <input value={lobbyPass} onChange={(e) => setLobbyPass(e.target.value)} placeholder="Password" className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm font-mono text-white" />
                <input value={lobbyMap} onChange={(e) => setLobbyMap(e.target.value)} placeholder="Map Name" className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white" />
              </div>
              <input value={lobbyNotes} onChange={(e) => setLobbyNotes(e.target.value)} placeholder="Lobby instructions (visible only to approved squads)" className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white" />
              <button type="submit" className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 cursor-pointer">
                Publish to Approved Captains
              </button>
            </form>

            {/* Manage Existing Events */}
            <div className="overflow-x-auto rounded-xl border border-white/10 bg-[#100f17]">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-white/10 text-left text-zinc-400">
                    <th className="p-3">Event</th>
                    <th className="p-3">Game</th>
                    <th className="p-3">Slots</th>
                    <th className="p-3">Status</th>
                    <th className="p-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {events.map((ev) => (
                    <tr key={ev.id}>
                      <td className="p-3 font-medium text-white">{ev.title}</td>
                      <td className="p-3 text-zinc-300">{ev.game}</td>
                      <td className="p-3 font-mono tabular-nums text-zinc-300">{ev.filledSlots}/{ev.totalSlots}</td>
                      <td className="p-3 capitalize text-purple-300">{ev.status}</td>
                      <td className="p-3 text-right space-x-2 whitespace-nowrap">
                        <button type="button" onClick={() => handleEventStatus(ev, ev.status === 'open' ? 'closed' : 'open')} className="text-zinc-200 hover:text-white underline cursor-pointer">
                          {ev.status === 'open' ? 'Close' : 'Open'}
                        </button>
                        <button type="button" onClick={() => handleEventStatus(ev, 'inactive')} className="text-amber-300 hover:text-amber-200 underline cursor-pointer">
                          Hide
                        </button>
                        <button
                          type="button"
                          onClick={() => { setWinnersEventId(ev.id); setWinnersDraft(ev.winnersSummary || ''); }}
                          className="text-emerald-300 hover:text-emerald-200 underline cursor-pointer"
                        >
                          Verify Winners
                        </button>
                        {confirmDeleteEventId === ev.id ? (
                          <>
                            <button
                              type="button"
                              onClick={async () => {
                                await deleteEventSafe(ev.id, ev.title, user.email || ADMIN_EMAIL);
                                setConfirmDeleteEventId('');
                                onRefreshPublic();
                                await loadAdminData();
                              }}
                              className="rounded bg-red-600 px-2 py-0.5 text-white cursor-pointer"
                            >
                              Confirm Delete
                            </button>
                            <button type="button" onClick={() => setConfirmDeleteEventId('')} className="text-zinc-400 underline cursor-pointer">
                              Cancel
                            </button>
                          </>
                        ) : (
                          <button type="button" onClick={() => setConfirmDeleteEventId(ev.id)} className="text-red-400 hover:text-red-300 underline cursor-pointer">
                            Delete
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {winnersEventId && (
              <div className="rounded-xl border border-emerald-500/35 bg-[#100f17] p-5 space-y-3">
                <h3 className="text-sm font-semibold text-white">Verify & Publish Event Winners</h3>
                <input
                  value={winnersDraft}
                  onChange={(e) => setWinnersDraft(e.target.value)}
                  placeholder="e.g., 1st Team Alpha, 2nd Phantom Force, 3rd Shadow Squad"
                  className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white"
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const target = events.find((x) => x.id === winnersEventId);
                      if (target) void handleSaveWinners(target);
                    }}
                    className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white cursor-pointer"
                  >
                    Verify & Publish
                  </button>
                  <button type="button" onClick={() => setWinnersEventId('')} className="rounded-lg border border-white/15 px-4 py-2 text-xs text-zinc-300 cursor-pointer">
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {tab === 'registrations' && (
          <div className="space-y-4">
            <h2 className="text-xl font-bold text-white">Registration & Slot Approvals</h2>
            <div className="overflow-x-auto rounded-xl border border-white/10 bg-[#100f17]">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-white/10 text-left text-zinc-400">
                    <th className="p-3">Code</th>
                    <th className="p-3">Event</th>
                    <th className="p-3">Team & Captain</th>
                    <th className="p-3">Status</th>
                    <th className="p-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {regsList.map((r, i) => (
                    <tr key={r.id}>
                      <td className="p-3 font-mono text-purple-300">{r.registrationCode}</td>
                      <td className="p-3 text-white">{r.eventTitle}</td>
                      <td className="p-3 text-zinc-300">
                        <span className="inline-flex items-center gap-1.5 flex-wrap">
                          <span>{r.teamName} ({r.captainName})</span>
                          {r.isPremiumMember && <PremiumBadge compact />}
                          {r.priorityRequested && <PremiumBadge label="PRIORITY" />}
                          {r.autoBookRequested && !r.priorityRequested && (
                            <span className="rounded bg-emerald-500/15 border border-emerald-500/30 px-1.5 py-0.5 text-[10px] text-emerald-300 uppercase">
                              Auto-Book
                            </span>
                          )}
                        </span>
                      </td>
                      <td className="p-3 capitalize font-medium text-white">
                        {r.status}
                        {r.slotNumber ? <span className="ml-1.5 font-mono text-[11px] text-purple-300">#{r.slotNumber}</span> : null}
                      </td>
                      <td className="p-3 text-right space-x-2 whitespace-nowrap">
                        {(['approved', 'waitlisted', 'rejected'] as const).map((st) => (
                          <button
                            key={st}
                            type="button"
                            onClick={async () => {
                              await approveOrUpdateRegistration({
                                registrationId: r.id,
                                eventId: r.eventId,
                                captainUid: r.captainUid,
                                teamName: r.teamName,
                                newStatus: st,
                                slotNumber: st === 'approved' ? i + 1 : undefined,
                                adminEmail: user.email || ADMIN_EMAIL,
                              });
                              flash(`Marked ${r.teamName} as ${st}.`);
                              onRefreshPublic();
                              await loadAdminData();
                            }}
                            className={`underline capitalize cursor-pointer ${
                              st === 'approved' ? 'text-emerald-400' : st === 'rejected' ? 'text-red-400' : 'text-amber-300'
                            }`}
                          >
                            {st}
                          </button>
                        ))}
                      </td>
                    </tr>
                  ))}
                  {regsList.length === 0 && (
                    <tr><td colSpan={5} className="p-6 text-center text-zinc-400">No registrations submitted yet.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === 'leaderboard' && (
          <div className="space-y-6">
            <form onSubmit={handleUpdateScore} className="rounded-xl border border-white/10 bg-[#100f17] p-6 space-y-4">
              <h2 className="text-lg font-bold text-white">Update Scores (With Immutable Audit Log)</h2>
              <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                <select required value={lbTeamId} onChange={(e) => setLbTeamId(e.target.value)} className="md:col-span-2 rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white">
                  <option value="">Select registered squad...</option>
                  {teams.map((t) => <option key={t.id} value={t.id}>{t.teamName} ({t.game})</option>)}
                </select>
                <select value={lbPeriod} onChange={(e) => setLbPeriod(e.target.value as LeaderboardPeriod)} className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white">
                  <option value="daily">Daily</option>
                  <option value="weekly">Weekly</option>
                  <option value="monthly">Monthly</option>
                  <option value="overall">Overall</option>
                </select>
                <input type="number" min={0} value={lbMatches} onChange={(e) => setLbMatches(Number(e.target.value))} placeholder="Matches" className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white" />
                <input type="number" min={0} value={lbWins} onChange={(e) => setLbWins(Number(e.target.value))} placeholder="Wins" className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white" />
                <input type="number" min={0} value={lbKills} onChange={(e) => setLbKills(Number(e.target.value))} placeholder="Total Kills" className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white" />
                <input type="number" min={0} value={lbKillPts} onChange={(e) => setLbKillPts(Number(e.target.value))} placeholder="Kill Points" className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white" />
                <input type="number" min={0} value={lbPlacePts} onChange={(e) => setLbPlacePts(Number(e.target.value))} placeholder="Placement Pts" className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white" />
                <input type="number" min={0} value={lbBonus} onChange={(e) => setLbBonus(Number(e.target.value))} placeholder="Premium Bonus (+3/m)" className="rounded-lg border border-purple-500/40 bg-[#09090d] px-3 py-2 text-sm text-purple-200" />
                <input required value={lbReason} onChange={(e) => setLbReason(e.target.value)} placeholder="Audit Reason *" className="md:col-span-3 rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white" />
              </div>
              <button type="submit" className="rounded-lg bg-purple-600 px-5 py-2 text-xs font-semibold text-white hover:bg-purple-500 cursor-pointer">
                Save Score & Record Audit
              </button>
            </form>

            <div className="rounded-xl border border-white/10 bg-[#100f17] p-5">
              <h3 className="text-sm font-semibold text-white mb-3">Score Correction Audit History</h3>
              <div className="space-y-2 text-xs">
                {scoreAudits.map((a) => (
                  <div key={a.id} className="border-b border-white/5 pb-2 flex flex-wrap justify-between gap-2">
                    <span className="text-zinc-200">
                      <strong>{a.teamName}</strong> ({a.period}) — Official: {a.previousOfficial} → {a.newOfficial} · Bonus: {a.previousBonus} → {a.newBonus} ({a.reason})
                    </span>
                    <span className="text-zinc-500">{formatDateTime(a.createdAt)}</span>
                  </div>
                ))}
                {scoreAudits.length === 0 && <div className="text-zinc-500">No score corrections logged yet.</div>}
              </div>
            </div>
          </div>
        )}

        {(tab === 'users' || tab === 'teams') && banDraft && (
          <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-5 space-y-3 text-xs">
            <div className="font-semibold text-white">
              Confirm {banDraft.currentlyBanned ? 'Unban' : 'Ban'} for {banDraft.name} ({banDraft.type})
            </div>
            {!banDraft.currentlyBanned && (
              <input
                value={banDraft.reason}
                onChange={(e) => setBanDraft({ ...banDraft, reason: e.target.value })}
                placeholder="Reason for ban..."
                className="w-full rounded-lg border border-white/15 bg-[#09090d] px-3 py-2 text-white"
              />
            )}
            <div className="flex gap-2">
              <button type="button" onClick={handleConfirmBan} className="rounded-lg bg-amber-600 px-4 py-1.5 font-semibold text-white cursor-pointer">
                Confirm
              </button>
              <button type="button" onClick={() => setBanDraft(null)} className="rounded-lg border border-white/15 px-4 py-1.5 text-zinc-200 cursor-pointer">
                Cancel
              </button>
            </div>
          </div>
        )}

        {tab === 'users' && (
          <div className="overflow-x-auto rounded-xl border border-white/10 bg-[#100f17]">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-white/10 text-left text-zinc-400">
                  <th className="p-3">Player</th>
                  <th className="p-3">Game / ID</th>
                  <th className="p-3">Premium</th>
                  <th className="p-3">Status</th>
                  <th className="p-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {usersList.map((u) => (
                  <tr key={u.uid}>
                    <td className="p-3 text-white">
                      <span className="inline-flex items-center gap-1.5 flex-wrap">
                        <span>{u.displayName}</span>
                        <span className="text-zinc-400">@{u.username}</span>
                        {u.isPremium && <PremiumBadge compact />}
                      </span>
                    </td>
                    <td className="p-3 text-zinc-300 font-mono">{u.inGameId || '—'}</td>
                    <td className="p-3 text-purple-300">{u.isPremium ? <PremiumBadge /> : 'Standard'}</td>
                    <td className="p-3">{u.isBanned ? <span className="text-red-400">Banned</span> : <span className="text-emerald-400">Active</span>}</td>
                    <td className="p-3 text-right">
                      <button
                        type="button"
                        onClick={() => setBanDraft({ type: 'user', id: u.uid, name: u.displayName, currentlyBanned: u.isBanned, reason: 'Rule violation' })}
                        className="underline text-amber-300 hover:text-amber-200 cursor-pointer"
                      >
                        {u.isBanned ? 'Unban' : 'Ban'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'teams' && (
          <div className="overflow-x-auto rounded-xl border border-white/10 bg-[#100f17]">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-white/10 text-left text-zinc-400">
                  <th className="p-3">Team</th>
                  <th className="p-3">Captain</th>
                  <th className="p-3">Game</th>
                  <th className="p-3">Status</th>
                  <th className="p-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {teams.map((t) => (
                  <tr key={t.id}>
                    <td className="p-3 font-medium text-white">{t.teamName}</td>
                    <td className="p-3 text-zinc-300">{t.captainName}</td>
                    <td className="p-3 text-zinc-300">{t.game}</td>
                    <td className="p-3">{t.isBanned ? <span className="text-red-400">Banned</span> : <span className="text-emerald-400">Clear</span>}</td>
                    <td className="p-3 text-right">
                      <button
                        type="button"
                        onClick={() => setBanDraft({ type: 'team', id: t.id, name: t.teamName, currentlyBanned: t.isBanned, reason: 'Rule violation' })}
                        className="underline text-amber-300 hover:text-amber-200 cursor-pointer"
                      >
                        {t.isBanned ? 'Unban' : 'Ban'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'premium' && (
          <div className="overflow-x-auto rounded-xl border border-white/10 bg-[#100f17]">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-white/10 text-left text-zinc-400">
                  <th className="p-3">User / Team</th>
                  <th className="p-3">Email</th>
                  <th className="p-3">Note</th>
                  <th className="p-3">Status</th>
                  <th className="p-3 text-right">Manual Verification</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {premRequests.map((p) => (
                  <tr key={p.id}>
                    <td className="p-3 text-white font-medium">{p.userName} {p.teamName ? <span className="text-zinc-400 font-normal">({p.teamName})</span> : null}</td>
                    <td className="p-3 text-zinc-300 font-mono text-[11px]">{p.contactEmail || '—'}</td>
                    <td className="p-3 text-zinc-300">{p.note || '—'}</td>
                    <td className="p-3 capitalize text-purple-300">{p.status.replace(/_/g, ' ')}</td>
                    <td className="p-3 text-right space-x-2 whitespace-nowrap">
                      <button type="button" onClick={() => handlePremiumDecision(p, 'active')} className="text-emerald-400 underline cursor-pointer">Activate (30d)</button>
                      <button type="button" onClick={() => handlePremiumDecision(p, 'expired')} className="text-amber-300 underline cursor-pointer">Expire</button>
                      <button type="button" onClick={() => handlePremiumDecision(p, 'rejected')} className="text-red-400 underline cursor-pointer">Reject</button>
                    </td>
                  </tr>
                ))}
                {premRequests.length === 0 && (
                  <tr><td colSpan={5} className="p-6 text-center text-zinc-400">No premium membership inquiries yet.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'streams' && (
          <div className="space-y-6">
            <form onSubmit={handleCreateStream} className="rounded-xl border border-white/10 bg-[#100f17] p-6 space-y-3">
              <h2 className="text-lg font-bold text-white">Create Broadcast / OBS Slot</h2>
              <input required value={stTitle} onChange={(e) => setStTitle(e.target.value)} placeholder="Broadcast Title *" className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white" />
              <input value={stEmbed} onChange={(e) => setStEmbed(e.target.value)} placeholder="HTTPS YouTube / Twitch / Kick / Vimeo URL" className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white" />
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <input value={stRtmpUrl} onChange={(e) => setStRtmpUrl(e.target.value)} placeholder="Private RTMP Server URL" className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-xs font-mono text-white" />
                <input value={stStreamKey} onChange={(e) => setStStreamKey(e.target.value)} placeholder="Private OBS Stream Key (Admin-only)" className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-xs font-mono text-white" />
              </div>
              <label className="inline-flex items-center gap-2 text-xs text-zinc-300">
                <input type="checkbox" checked={stHighlight} onChange={(e) => setStHighlight(e.target.checked)} />
                Mark as Saved Match Highlight
              </label>
              <div>
                <button type="submit" className="rounded-lg bg-purple-600 px-5 py-2 text-xs font-semibold text-white hover:bg-purple-500 cursor-pointer">
                  Save Broadcast Slot
                </button>
              </div>
            </form>

            <div className="space-y-2 text-xs">
              {streams.map((s) => (
                <div key={s.id} className="rounded-lg border border-white/10 bg-[#100f17] p-4 flex items-center justify-between gap-4">
                  <div>
                    <div className="font-semibold text-white">{s.title}</div>
                    <div className="text-zinc-400 capitalize">{s.status} · {s.embedUrl || 'No embed URL yet'}</div>
                  </div>
                  <div className="flex gap-2">
                    {(['upcoming', 'live', 'ended'] as const).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={async () => {
                          await updateDoc(doc(db, 'streams', s.id), { status: st, updatedAt: new Date().toISOString() });
                          onRefreshPublic();
                        }}
                        className={`rounded px-2.5 py-1 capitalize cursor-pointer ${s.status === st ? 'bg-purple-600 text-white' : 'bg-white/5 text-zinc-300'}`}
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'notifications' && (
          <div className="space-y-6">
            <div className="rounded-xl border border-purple-500/35 bg-[#100f17] p-5 flex flex-wrap items-center justify-between gap-4">
              <div>
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <Bot className="w-4 h-4 text-purple-400" />
                  Auto-Notification Reminder Bot
                </h3>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Automatically sends in-app & push reminders before scrims/tournaments start and before sessions close.
                </p>
              </div>
              <div className="flex items-center gap-3 text-xs">
                <label className="inline-flex items-center gap-2 cursor-pointer text-white font-semibold">
                  <input
                    type="checkbox"
                    checked={automationDraft.autoNotifyBotEnabled}
                    onChange={(e) => {
                      const next = { ...automationDraft, autoNotifyBotEnabled: e.target.checked };
                      setAutomationDraft(next);
                      void handleSaveAutomation(next);
                    }}
                    className="accent-purple-500"
                  />
                  {automationDraft.autoNotifyBotEnabled ? 'Bot ON' : 'Bot OFF'}
                </label>
                <input
                  type="number"
                  min={15}
                  max={240}
                  value={automationDraft.remindMinutesBefore}
                  onChange={(e) => setAutomationDraft((p) => ({ ...p, remindMinutesBefore: Number(e.target.value) }))}
                  onBlur={() => void handleSaveAutomation(automationDraft)}
                  className="w-16 rounded border border-white/10 bg-[#09090d] px-2 py-1 text-right font-mono text-white"
                  aria-label="Reminder minutes before event"
                />
                <span className="text-zinc-400">min</span>
              </div>
            </div>

          <form onSubmit={handleSendNotif} className="rounded-xl border border-white/10 bg-[#100f17] p-6 space-y-4">
            <h2 className="text-lg font-bold text-white">Advanced Notification Center (10 Presets)</h2>
            <div className="flex flex-wrap gap-1.5">
              {NOTIFICATION_PRESETS.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => {
                    setNtPreset(p.label);
                    setNtTitle(p.title);
                    setNtCat(p.category as NotificationItem['category']);
                  }}
                  className={`rounded-md px-2.5 py-1 text-[11px] cursor-pointer ${
                    ntPreset === p.label ? 'bg-purple-600 text-white' : 'bg-white/5 text-zinc-300 hover:bg-white/10'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <input required value={ntTitle} onChange={(e) => setNtTitle(e.target.value)} placeholder="Title *" className="md:col-span-2 rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white" />
              <select value={ntCat} onChange={(e) => setNtCat(e.target.value as NotificationItem['category'])} className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white">
                <option value="announcement">Announcement</option>
                <option value="registration">Registration</option>
                <option value="lobby">Lobby</option>
                <option value="live">Live Stream</option>
                <option value="results">Results</option>
                <option value="certificate">Certificate</option>
                <option value="premium">Premium Update</option>
                <option value="system">System</option>
              </select>
              <select value={ntAudience} onChange={(e) => setNtAudience(e.target.value as NotificationItem['targetAudience'])} className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white">
                <option value="all">All Users</option>
                <option value="user">Specific User UID</option>
                <option value="team">Specific Team ID</option>
                <option value="game">Game Community</option>
                <option value="event">Tournament Participants</option>
              </select>
              {ntAudience !== 'all' && (
                ntAudience === 'game' ? (
                  <select value={ntTargetId} onChange={(e) => setNtTargetId(e.target.value)} className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white">
                    <option value="">Select game...</option>
                    {gameNames.map((g) => <option key={g} value={g}>{g}</option>)}
                  </select>
                ) : ntAudience === 'event' ? (
                  <select value={ntTargetId} onChange={(e) => setNtTargetId(e.target.value)} className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white">
                    <option value="">Select tournament...</option>
                    {events.map((ev) => <option key={ev.id} value={ev.id}>{ev.title}</option>)}
                  </select>
                ) : (
                  <input required value={ntTargetId} onChange={(e) => setNtTargetId(e.target.value)} placeholder="Target ID" className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white" />
                )
              )}
              <input value={ntSchedule} onChange={(e) => setNtSchedule(e.target.value)} placeholder="Schedule note (optional)" className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white" />
            </div>
            <textarea required rows={3} value={ntMsg} onChange={(e) => setNtMsg(e.target.value)} placeholder="Notification message..." className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white" />
            <button type="submit" className="rounded-lg bg-purple-600 px-5 py-2 text-xs font-semibold text-white hover:bg-purple-500 cursor-pointer">
              Send In-App & Push Notification
            </button>
          </form>
          </div>
        )}

        {(tab === 'support' || tab === 'cms') && (
          <AdminCmsAndSupport mode={tab} cms={cms} adminEmail={user.email || ADMIN_EMAIL} adminUid={user.uid} onFlash={flash} />
        )}

        {(tab === 'idp' || tab === 'analytics' || tab === 'roles' || tab === 'maintenance' || tab === 'archiveLogs') && (
          <AdminNamo2Ops
            section={tab}
            events={events}
            teams={teams}
            usersList={usersList}
            activityLogs={activityLogs}
            onOpenProfile={onOpenProfile}
            onRefreshUsers={() => void loadAdminData()}
          />
        )}

        {(tab === 'wizardDrafts' || tab === 'bookings' || tab === 'mediaHub' || tab === 'updatesMgr' || tab === 'socialMgr' || tab === 'themeBuilder2' || tab === 'recorder') && (
          <AdminNamo2Content
            section={tab}
            events={events}
            onRefreshPublic={onRefreshPublic}
          />
        )}

        {tab === 'pinAndOg' && (
          <AdminPinAndAiAccessPanel
            events={events}
            usersList={usersList}
            premRequests={premRequests}
          />
        )}

        {(tab === 'seasonMgr' ||
          tab === 'festivalThemesMgr' ||
          tab === 'seasonRewardsMgr' ||
          tab === 'scrimEligibilityMgr' ||
          tab === 'aiMiniModMgr' ||
          tab === 'miniGamesMgr') && (
          <AdminSeasonOpsPanel
            section={tab}
            usersList={usersList}
            regsList={regsList}
          />
        )}

        {(tab === 'namoAi' || tab === 'aiReports') && (
          <NamoAiManager
            mode={tab === 'namoAi' ? 'command' : 'reports'}
            events={events}
            teams={teams}
            usersList={usersList}
            onRefreshPublic={onRefreshPublic}
          />
        )}

        {tab === 'logs' && (
          <div className="space-y-6">
            <div className="rounded-xl border border-white/10 bg-[#100f17] p-5 space-y-3">
              <h2 className="text-lg font-bold text-white">Founder Admin Activity Logs</h2>
              <div className="divide-y divide-white/5 text-xs">
                {activityLogs.map((l) => (
                  <div key={l.id} className="py-3 flex flex-wrap justify-between gap-2">
                    <div>
                      <span className="font-semibold text-purple-300">{l.module}</span> ·{' '}
                      <span className="text-white font-medium">{l.action}</span>
                      <div className="text-zinc-400 mt-0.5">{l.details}</div>
                    </div>
                    <div className="text-zinc-500 whitespace-nowrap">{formatDateTime(l.createdAt)}</div>
                  </div>
                ))}
                {activityLogs.length === 0 && <div className="py-6 text-zinc-500">No administrative actions recorded yet.</div>}
              </div>
            </div>

            <div className="rounded-xl border border-white/10 bg-[#100f17] p-5 space-y-3">
              <h2 className="text-lg font-bold text-white">Moderator Activity Logs</h2>
              <div className="divide-y divide-white/5 text-xs">
                {moderatorLogs.map((l) => (
                  <div key={l.id} className="py-3 flex flex-wrap justify-between gap-2">
                    <div>
                      <span className="font-semibold text-emerald-300">{l.module}</span> ·{' '}
                      <span className="text-white font-medium">{l.action}</span>
                      <div className="text-zinc-400 mt-0.5">{l.details}</div>
                    </div>
                    <div className="text-zinc-500 whitespace-nowrap">{formatDateTime(l.createdAt)}</div>
                  </div>
                ))}
                {moderatorLogs.length === 0 && <div className="py-6 text-zinc-500">No moderator activity logged yet.</div>}
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
