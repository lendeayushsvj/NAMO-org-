import React, { useEffect, useState } from 'react';
import {
  collection,
  doc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Lock,
  LogOut,
  MessageSquare,
  PlusCircle,
  Send,
  Shield,
  ShieldAlert,
  Trophy,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { pushNotification } from '../lib/firestoreService';
import { NOTIFICATION_PRESETS, SCORING_PRESETS } from '../lib/siteDefaults';
import {
  SCRIMS_BANNER_URL,
  TOURNAMENT_BANNER_URL,
  clampStr,
  emailToKey,
  formatDateTime,
  makeSafeId,
} from '../lib/validation';
import { QuickMessagePlayerModal, type QuickDmTarget } from './QuickMessagePlayerModal';
import {
  MODERATOR_EMAIL,
  type EsportsEvent,
  type ModeratorApproval,
  type NotificationItem,
  type Registration,
  type SupportMessage,
  type SupportTicket,
  type UserProfile,
} from '../types';

type ModTab = 'events' | 'registrations' | 'slots' | 'support' | 'messagePlayer' | 'notifications' | 'reports';

interface Props {
  events: EsportsEvent[];
  onRefreshPublic: () => void;
}

export const ModeratorPanel: React.FC<Props> = ({ events, onRefreshPublic }) => {
  const { user, profile, isAdmin, isAuthorizedModerator, moderatorPerms, openAuthModal } = useAuth();

  // Persistent Moderator Password Session (no timer; active until Admin removes/revokes or manual logout)
  const modStorageKey = user?.email ? `namo_mod_session_${emailToKey(user.email)}` : '';
  const [sessionToken, setSessionToken] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState('');

  // Founder Approval status from Firestore (real-time listener)
  const [approvalDoc, setApprovalDoc] = useState<ModeratorApproval | null>(null);
  const [approvalLoaded, setApprovalLoaded] = useState(false);
  const [approvalNote, setApprovalNote] = useState('');
  const [approvalBusy, setApprovalBusy] = useState(false);

  // Dashboard state
  const [tab, setTab] = useState<ModTab>('events');
  const [flashMsg, setFlashMsg] = useState('');
  const [flashErr, setFlashErr] = useState('');

  const [regs, setRegs] = useState<Registration[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [selectedTicketId, setSelectedTicketId] = useState('');
  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const [replyText, setReplyText] = useState('');
  const [playersList, setPlayersList] = useState<UserProfile[]>([]);
  const [playerSearch, setPlayerSearch] = useState('');
  const [dmTarget, setDmTarget] = useState<QuickDmTarget | null>(null);

  // Create Tournament / Scrim form for Moderators
  const [evType, setEvType] = useState<'tournament' | 'scrim'>('scrim');
  const [evTitle, setEvTitle] = useState('');
  const [evGame, setEvGame] = useState('Free Fire MAX');
  const [evFormat, setEvFormat] = useState('4v4 Squad');
  const [evDate, setEvDate] = useState(new Date().toISOString().slice(0, 10));
  const [evTime, setEvTime] = useState('20:00 IST');
  const [evDurationHours, setEvDurationHours] = useState(2);
  const [evSeriesDays, setEvSeriesDays] = useState(1);
  const [evPrize, setEvPrize] = useState('Free Entry Scrim');
  const [evFee, setEvFee] = useState('Free');
  const [evSlots, setEvSlots] = useState(24);
  const [evScoring, setEvScoring] = useState<string>(SCORING_PRESETS[0].label);
  const [evRules, setEvRules] = useState('Standard points. No emulators or teaming.');
  const [evStatus, setEvStatus] = useState<EsportsEvent['status']>('open');
  const [evAutoBook, setEvAutoBook] = useState(true);
  const [evNotifyAll, setEvNotifyAll] = useState(true);
  const [evBusy, setEvBusy] = useState(false);

  // Notification form
  const [ntPreset, setNtPreset] = useState<string>(NOTIFICATION_PRESETS[0].label);
  const [ntTitle, setNtTitle] = useState<string>(NOTIFICATION_PRESETS[0].title);
  const [ntMsg, setNtMsg] = useState('');
  const [ntCategory, setNtCategory] = useState<NotificationItem['category']>('registration');

  // Suspicious report form
  const [repType, setRepType] = useState<'player' | 'team'>('player');
  const [repTargetName, setRepTargetName] = useState('');
  const [repTargetId, setRepTargetId] = useState('');
  const [repReason, setRepReason] = useState('');

  const perms = isAdmin
    ? {
        ...moderatorPerms,
        canViewRegistrations: true,
        canApproveRegistrations: true,
        canManageSlots: true,
        canCreateEvents: true,
        canViewSupport: true,
        canReplySupport: true,
        canSendNotifications: true,
        canReportSuspicious: true,
      }
    : {
        ...moderatorPerms,
        canCreateEvents: moderatorPerms.canCreateEvents !== false,
      };

  const logModAction = async (action: string, module: string, details: string, targetId?: string) => {
    const id = makeSafeId('modlog');
    try {
      await setDoc(doc(db, 'moderatorLogs', id), {
        action: clampStr(action, 100),
        module: clampStr(module, 60),
        ...(targetId ? { targetId: clampStr(targetId, 128) } : {}),
        details: clampStr(details, 800),
        adminEmail: clampStr(user?.email || MODERATOR_EMAIL, 160),
        createdAt: new Date().toISOString(),
      });
    } catch (err) {
      console.warn('Mod log warning:', err);
    }
  };

  // Real-time Founder approval status for the signed-in moderator
  useEffect(() => {
    if (!user?.email || !isAuthorizedModerator || isAdmin) {
      setApprovalDoc(null);
      setApprovalLoaded(true);
      return;
    }
    const key = emailToKey(user.email);
    const unsub = onSnapshot(
      doc(db, 'moderatorApprovals', key),
      (snap) => {
        if (snap.exists()) {
          setApprovalDoc({ id: snap.id, ...(snap.data() as Omit<ModeratorApproval, 'id'>) });
        } else {
          setApprovalDoc(null);
        }
        setApprovalLoaded(true);
      },
      () => {
        setApprovalDoc(null);
        setApprovalLoaded(true);
      }
    );
    return unsub;
  }, [user?.email, isAuthorizedModerator, isAdmin]);

  // Restore saved moderator session (stays active across reloads until Admin disables/removes or manual logout)
  useEffect(() => {
    if (!modStorageKey || !isAuthorizedModerator) {
      setSessionToken('');
      return;
    }
    try {
      const saved = localStorage.getItem(modStorageKey);
      if (saved) setSessionToken(saved);
    } catch {
      // ignore storage errors
    }
  }, [modStorageKey, isAuthorizedModerator]);

  const passwordVerified = isAdmin || Boolean(sessionToken);
  const founderApproved = isAdmin || approvalDoc?.status === 'approved';
  const fullyVerified = passwordVerified && founderApproved;

  // Load permitted operational data once verified + approved
  useEffect(() => {
    if (!fullyVerified || (!isAdmin && !isAuthorizedModerator)) return;
    if (perms.canViewRegistrations) {
      getDocs(query(collection(db, 'registrations'), limit(120)))
        .then((snap) =>
          setRegs(
            snap.docs
              .map((d) => ({ id: d.id, ...(d.data() as Omit<Registration, 'id'>) }))
              .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
          )
        )
        .catch((err) => console.warn('Mod regs load:', err));
    }
  }, [fullyVerified, isAdmin, isAuthorizedModerator, perms.canViewRegistrations]);

  useEffect(() => {
    if (!fullyVerified || !perms.canViewSupport) return;
    const q = query(collection(db, 'supportTickets'), orderBy('updatedAt', 'desc'), limit(60));
    return onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SupportTicket, 'id'>) }));
        setTickets(list);
        if (!selectedTicketId && list[0]) setSelectedTicketId(list[0].id);
      },
      (err) => console.warn('Mod tickets warning:', err.message)
    );
  }, [fullyVerified, perms.canViewSupport, selectedTicketId]);

  useEffect(() => {
    if (!fullyVerified || !perms.canViewSupport || !selectedTicketId) return;
    const q = query(
      collection(db, 'supportTickets', selectedTicketId, 'messages'),
      orderBy('createdAt', 'asc'),
      limit(80)
    );
    return onSnapshot(q, (snap) => {
      setMessages(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SupportMessage, 'id'>) })));
    });
  }, [fullyVerified, perms.canViewSupport, selectedTicketId]);

  useEffect(() => {
    if (!fullyVerified || tab !== 'messagePlayer' || playersList.length > 0) return;
    getDocs(query(collection(db, 'users'), limit(120)))
      .then((snap) => {
        setPlayersList(
          snap.docs
            .map((d) => d.data() as UserProfile)
            .filter((u) => u.uid !== user?.uid)
        );
      })
      .catch(() => undefined);
  }, [fullyVerified, tab, playersList.length, user?.uid]);

  const handlePasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    if (!passwordInput.trim()) return;
    setAuthBusy(true);
    try {
      const resp = await fetch('/api/moderator/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: user?.email || '', password: passwordInput }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setAuthError(data?.error || 'Incorrect moderator password.');
        return;
      }
      const token = String(data.token);
      setSessionToken(token);
      if (modStorageKey) {
        try {
          localStorage.setItem(modStorageKey, token);
        } catch {
          // ignore storage errors
        }
      }
      setPasswordInput('');
    } catch {
      setAuthError('Unable to reach the verification server right now.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleRequestApproval = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.email) return;
    setApprovalBusy(true);
    setAuthError('');
    const key = emailToKey(user.email);
    const now = new Date().toISOString();
    try {
      await setDoc(doc(db, 'moderatorApprovals', key), {
        email: clampStr(user.email.toLowerCase(), 160),
        displayName: clampStr(profile?.displayName || user.displayName || user.email.split('@')[0], 80),
        status: 'pending',
        note: clampStr(approvalNote.trim() || 'Requesting Founder Admin approval for Moderator Panel.', 300),
        createdAt: approvalDoc?.createdAt || now,
        updatedAt: now,
      });
      setApprovalNote('');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Could not send approval request.');
    } finally {
      setApprovalBusy(false);
    }
  };

  const handleModeratorLogout = async () => {
    if (sessionToken) {
      await fetch('/api/moderator/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${sessionToken}` },
      }).catch(() => undefined);
    }
    setSessionToken('');
    if (modStorageKey) {
      try {
        localStorage.removeItem(modStorageKey);
      } catch {
        // ignore storage errors
      }
    }
    setPasswordInput('');
  };

  // Layer 1: Account Gate
  if (!user || (!isAuthorizedModerator && !isAdmin)) {
    return (
      <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-10 text-center max-w-lg mx-auto my-12">
        <ShieldAlert className="w-8 h-8 text-amber-400 mx-auto" />
        <h2 className="mt-3 text-lg font-bold text-white">Authorized Moderator Access Only</h2>
        <p className="mt-2 text-xs text-zinc-300 leading-relaxed">
          This dashboard is restricted to the primary moderator ({MODERATOR_EMAIL}) and active moderators authorized by the Founder Admin.
        </p>
        {!user && (
          <button
            type="button"
            onClick={openAuthModal}
            className="mt-5 rounded-lg bg-purple-600 px-5 py-2 text-xs font-semibold text-white hover:bg-purple-500 cursor-pointer"
          >
            Sign In
          </button>
        )}
      </div>
    );
  }

  // Layer 2: Moderator Password Gate
  if (!passwordVerified) {
    return (
      <div className="max-w-md mx-auto my-10 rounded-2xl border border-purple-500/30 bg-[#100f17] p-6 sm:p-8 space-y-5">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-purple-600/20 border border-purple-500/30 flex items-center justify-center">
            <Lock className="w-5 h-5 text-purple-300" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-white">Moderator Password Login</h1>
            <p className="text-xs text-zinc-400">{user.email}</p>
          </div>
        </div>

        <p className="text-xs text-zinc-300 leading-relaxed">
          Enter the official NAMO ORG moderator password to verify your session. Founder Admin approval is also required before moderator tools unlock.
        </p>

        <form onSubmit={handlePasswordLogin} className="space-y-3">
          <label className="block text-xs text-zinc-400">Moderator Password</label>
          <input
            required
            type="password"
            value={passwordInput}
            onChange={(e) => setPasswordInput(e.target.value)}
            placeholder="Enter moderator password"
            className="w-full rounded-lg border border-white/15 bg-[#09090d] px-3 py-2.5 text-sm text-white focus:border-purple-500 focus:outline-none"
          />
          <button
            type="submit"
            disabled={authBusy || !passwordInput.trim()}
            className="w-full rounded-lg bg-purple-600 py-2.5 text-xs font-semibold text-white hover:bg-purple-500 disabled:opacity-50 cursor-pointer"
          >
            {authBusy ? 'Verifying...' : 'Verify Password & Continue'}
          </button>
        </form>

        {authError && <div className="text-xs text-red-300">{authError}</div>}
      </div>
    );
  }

  // Layer 3: Founder Admin Approval Gate
  if (!founderApproved) {
    return (
      <div className="max-w-md mx-auto my-10 rounded-2xl border border-amber-500/35 bg-[#100f17] p-6 sm:p-8 space-y-5">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-amber-500/15 border border-amber-400/35 flex items-center justify-center">
            {approvalDoc?.status === 'rejected' ? (
              <XCircle className="w-5 h-5 text-red-400" />
            ) : (
              <Clock className="w-5 h-5 text-amber-300" />
            )}
          </div>
          <div>
            <h1 className="text-lg font-bold text-white">Founder Admin Approval Required</h1>
            <p className="text-xs text-zinc-400">{user.email}</p>
          </div>
        </div>

        {!approvalLoaded ? (
          <div className="text-xs text-zinc-400">Checking approval status...</div>
        ) : approvalDoc?.status === 'pending' ? (
          <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-4 text-xs text-amber-100 leading-relaxed space-y-1">
            <div className="font-semibold">Approval Request Pending</div>
            <p>
              Password verified! Waiting for the Founder Admin to approve your access in <strong>Admin → Co-Admins & Mods</strong>. This screen updates automatically once approved.
            </p>
            <div className="text-[11px] text-amber-200/80 pt-1">
              Requested: {formatDateTime(approvalDoc.updatedAt)}
            </div>
          </div>
        ) : (
          <form onSubmit={handleRequestApproval} className="space-y-3">
            {approvalDoc?.status === 'rejected' && (
              <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-200">
                Your previous approval request was rejected by the Founder Admin. You may send a new request below.
              </div>
            )}
            <p className="text-xs text-zinc-300 leading-relaxed">
              Password verified! Send an approval request to the Founder Admin so they can enable your Moderator Panel access.
            </p>
            <input
              value={approvalNote}
              onChange={(e) => setApprovalNote(e.target.value)}
              maxLength={250}
              placeholder="Optional note (e.g. Organizing evening scrims)"
              className="w-full rounded-lg border border-white/15 bg-[#09090d] px-3 py-2 text-xs text-white"
            />
            <button
              type="submit"
              disabled={approvalBusy}
              className="w-full rounded-lg bg-emerald-600 py-2.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50 cursor-pointer"
            >
              {approvalBusy ? 'Sending Request...' : 'Request Founder Admin Approval'}
            </button>
          </form>
        )}

        {authError && <div className="text-xs text-red-300">{authError}</div>}

        <button
          type="button"
          onClick={handleModeratorLogout}
          className="w-full rounded-lg border border-white/15 bg-white/5 py-2 text-xs text-zinc-300 hover:bg-white/10 cursor-pointer"
        >
          Lock Moderator Session
        </button>
      </div>
    );
  }

  const handleCreateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!perms.canCreateEvents) {
      setFlashErr('Founder Admin has not enabled event creation permission.');
      return;
    }
    if (!evTitle.trim()) return;
    setEvBusy(true);
    setFlashErr('');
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
        registrationDeadline: '',
        totalSlots: Math.max(1, Number(evSlots) || 12),
        filledSlots: 0,
        status: evStatus,
        rules: clampStr(evRules, 4000),
        scheduleText: '',
        scoringSystem: clampStr(evScoring, 80),
        winnersSummary: '',
        resultsPublished: false,
        resultsVerified: false,
        createdAt: now,
        updatedAt: now,
      });
      await logModAction(
        `Create ${evType}`,
        'Events',
        `Created ${evType} "${evTitle}" (${evGame}, ${evSlots} slots, Fee: ${evFee}).`,
        id
      );
      if (evNotifyAll && perms.canSendNotifications) {
        await pushNotification({
          title: evType === 'tournament' ? 'New Tournament Announced!' : 'Scrims Registration Open!',
          message: `${evTitle} (${evDate} ${evTime}) is now ${evStatus}.`,
          category: 'announcement',
          targetAudience: 'all',
          createdBy: user.email || MODERATOR_EMAIL,
        }).catch(() => undefined);
      }
      setEvTitle('');
      setFlashMsg(`Created ${evType} "${evTitle}" successfully.`);
      onRefreshPublic();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `events/${id}`);
    } finally {
      setEvBusy(false);
    }
  };

  const handleEventStatus = async (ev: EsportsEvent, status: EsportsEvent['status']) => {
    if (!perms.canCreateEvents) {
      setFlashErr('Event management permission is disabled by Founder Admin.');
      return;
    }
    try {
      await updateDoc(doc(db, 'events', ev.id), {
        status,
        updatedAt: new Date().toISOString(),
      });
      await logModAction('Update Event Status', 'Events', `Set "${ev.title}" status to ${status}.`, ev.id);
      setFlashMsg(`"${ev.title}" set to ${status}.`);
      setFlashErr('');
      onRefreshPublic();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `events/${ev.id}`);
    }
  };

  const handleRegDecision = async (reg: Registration, status: Registration['status'], idx: number) => {
    if (!perms.canApproveRegistrations) {
      setFlashErr('Founder Admin has not enabled registration approval permission.');
      return;
    }
    const now = new Date().toISOString();
    try {
      await updateDoc(doc(db, 'registrations', reg.id), {
        status,
        ...(status === 'approved' ? { slotNumber: idx + 1 } : {}),
        updatedAt: now,
      });
      setRegs((prev) => prev.map((r) => (r.id === reg.id ? { ...r, status } : r)));
      await logModAction(
        `Registration ${status}`,
        'Registrations',
        `Moderator marked ${reg.teamName} (${reg.registrationCode}) as ${status}.`,
        reg.id
      );
      setFlashMsg(`Updated ${reg.teamName} to ${status}.`);
      setFlashErr('');
      onRefreshPublic();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `registrations/${reg.id}`);
    }
  };

  const handleAdjustSlot = async (ev: EsportsEvent, delta: number) => {
    if (!perms.canManageSlots) {
      setFlashErr('Slot adjustment permission is disabled by Founder Admin.');
      return;
    }
    const next = Math.max(0, Math.min(ev.totalSlots, ev.filledSlots + delta));
    try {
      await updateDoc(doc(db, 'events', ev.id), {
        filledSlots: next,
        updatedAt: new Date().toISOString(),
      });
      await logModAction('Adjust Event Slots', 'Slots', `Set filledSlots for ${ev.title} to ${next}/${ev.totalSlots}.`, ev.id);
      setFlashMsg(`Updated slots for "${ev.title}" (${next}/${ev.totalSlots}).`);
      onRefreshPublic();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `events/${ev.id}`);
    }
  };

  const activeTicket = tickets.find((t) => t.id === selectedTicketId) || null;

  const handleReplyTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTicket || !replyText.trim()) return;
    if (!perms.canReplySupport) {
      setFlashErr('Support reply permission is disabled by Founder Admin.');
      return;
    }
    const msgId = makeSafeId('msg');
    const now = new Date().toISOString();
    try {
      await setDoc(doc(db, 'supportTickets', activeTicket.id, 'messages', msgId), {
        senderUid: user.uid,
        senderName: isAdmin ? 'NAMO Founder Desk' : 'NAMO Moderator',
        senderRole: isAdmin ? 'admin' : 'moderator',
        text: clampStr(replyText, 1500),
        createdAt: now,
      });
      await updateDoc(doc(db, 'supportTickets', activeTicket.id), {
        status: activeTicket.status === 'open' ? 'active' : activeTicket.status,
        lastMessage: clampStr(replyText, 200),
        unreadByAdmin: false,
        unreadByUser: true,
        updatedAt: now,
      });
      await logModAction('Support Reply', 'Support', `Replied to ticket "${activeTicket.subject}".`, activeTicket.id);
      setReplyText('');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `supportTickets/${activeTicket.id}/messages/${msgId}`);
    }
  };

  const handleTicketStatus = async (status: SupportTicket['status']) => {
    if (!activeTicket || !perms.canReplySupport) return;
    try {
      await updateDoc(doc(db, 'supportTickets', activeTicket.id), {
        status,
        unreadByAdmin: false,
        updatedAt: new Date().toISOString(),
      });
      await logModAction('Update Ticket Status', 'Support', `Marked "${activeTicket.subject}" as ${status}.`, activeTicket.id);
      setFlashMsg(`Ticket marked ${status}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `supportTickets/${activeTicket.id}`);
    }
  };

  const handleSendModNotif = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!perms.canSendNotifications) {
      setFlashErr('Notification sending permission is disabled by Founder Admin.');
      return;
    }
    if (!ntTitle.trim() || !ntMsg.trim()) return;
    try {
      await pushNotification({
        title: ntTitle,
        message: ntMsg,
        category: ntCategory,
        targetAudience: 'all',
        createdBy: user.email || MODERATOR_EMAIL,
      });
      await logModAction('Send Notification', 'Notifications', `${ntTitle} — ${ntMsg}`);
      setNtMsg('');
      setFlashMsg('Notification published.');
      setFlashErr('');
    } catch (err) {
      setFlashErr(err instanceof Error ? err.message : 'Notification failed.');
    }
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!perms.canReportSuspicious) {
      setFlashErr('Suspicious report permission is disabled by Founder Admin.');
      return;
    }
    if (!repTargetName.trim() || !repReason.trim()) return;
    const id = makeSafeId('rep');
    try {
      await setDoc(doc(db, 'suspiciousReports', id), {
        reporterEmail: clampStr(user.email || MODERATOR_EMAIL, 160),
        targetType: repType,
        ...(repTargetId.trim() ? { targetId: clampStr(repTargetId, 128) } : {}),
        targetName: clampStr(repTargetName, 80),
        reason: clampStr(repReason, 600),
        status: 'open',
        createdAt: new Date().toISOString(),
      });
      await logModAction('Report Suspicious', 'Moderation', `Reported ${repType} "${repTargetName}": ${repReason}`, id);
      setRepTargetName('');
      setRepTargetId('');
      setRepReason('');
      setFlashMsg('Suspicious activity report escalated to Founder Admin.');
      setFlashErr('');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `suspiciousReports/${id}`);
    }
  };

  return (
    <div className="space-y-6 pb-16">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-5">
        <div>
          <div className="flex items-center gap-2 text-purple-300 text-xs font-medium">
            <Shield className="w-4 h-4" />
            <span>Moderator Operations Dashboard</span>
          </div>
          <h1 className="text-2xl font-bold text-white mt-1">
            {isAdmin ? 'Moderator Panel (Admin Preview)' : 'Approved Moderator Access'}
          </h1>
          <p className="text-xs text-zinc-400 mt-0.5">
            Active continuously with no time limit until the Founder Admin removes or revokes access.
          </p>
        </div>

        {!isAdmin && (
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-200">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Active (No Expiry)
            </span>
            <button
              type="button"
              onClick={handleModeratorLogout}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs text-zinc-200 hover:bg-white/10 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Lock Panel
            </button>
          </div>
        )}
      </div>

      {/* Permission Tabs */}
      <div className="flex flex-wrap gap-1.5">
        {[
          { id: 'events' as const, label: 'Create Tournaments / Scrims', ok: perms.canCreateEvents, icon: <PlusCircle className="w-3.5 h-3.5" /> },
          { id: 'registrations' as const, label: 'Registrations', ok: perms.canViewRegistrations, icon: <ClipboardCheck className="w-3.5 h-3.5" /> },
          { id: 'slots' as const, label: 'Slots & Events', ok: true, icon: <CheckCircle2 className="w-3.5 h-3.5" /> },
          { id: 'support' as const, label: 'Support Inbox', ok: perms.canViewSupport, icon: <MessageSquare className="w-3.5 h-3.5" /> },
          { id: 'messagePlayer' as const, label: 'Message Player', ok: true, icon: <Send className="w-3.5 h-3.5" /> },
          { id: 'notifications' as const, label: 'Notifications', ok: perms.canSendNotifications, icon: <Bell className="w-3.5 h-3.5" /> },
          { id: 'reports' as const, label: 'Report Suspicious', ok: perms.canReportSuspicious, icon: <AlertTriangle className="w-3.5 h-3.5" /> },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => { setTab(item.id); setFlashMsg(''); setFlashErr(''); }}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium cursor-pointer ${
              tab === item.id ? 'bg-purple-600 text-white' : 'border border-white/10 bg-[#100f17] text-zinc-300 hover:text-white'
            } ${!item.ok ? 'opacity-50' : ''}`}
          >
            {item.icon}
            {item.label}
          </button>
        ))}
      </div>

      {flashMsg && <div className="rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-100">{flashMsg}</div>}
      {flashErr && <div className="rounded-lg border border-red-500/35 bg-red-500/10 px-4 py-2.5 text-xs text-red-100">{flashErr}</div>}

      {tab === 'events' && (
        perms.canCreateEvents ? (
          <div className="space-y-6">
            <form onSubmit={handleCreateEvent} className="rounded-xl border border-purple-500/30 bg-[#100f17] p-6 space-y-4">
              <div className="flex items-center gap-2">
                <Trophy className="w-5 h-5 text-purple-400" />
                <h3 className="text-base font-bold text-white">Create Tournament or Daily Scrim</h3>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                <select
                  value={evType}
                  onChange={(e) => setEvType(e.target.value as 'tournament' | 'scrim')}
                  className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-white"
                >
                  <option value="scrim">Daily Scrim</option>
                  <option value="tournament">Tournament</option>
                </select>
                <input
                  required
                  value={evTitle}
                  onChange={(e) => setEvTitle(e.target.value)}
                  placeholder="Event Title *"
                  className="sm:col-span-2 rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-white"
                />
                <input
                  required
                  value={evGame}
                  onChange={(e) => setEvGame(e.target.value)}
                  placeholder="Game (e.g. Free Fire MAX)"
                  className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-white"
                />
                <input
                  required
                  value={evFormat}
                  onChange={(e) => setEvFormat(e.target.value)}
                  placeholder="Format (e.g. 4v4 Squad)"
                  className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-white"
                />
                <select
                  value={evStatus}
                  onChange={(e) => setEvStatus(e.target.value as EsportsEvent['status'])}
                  className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-white"
                >
                  <option value="open">Open</option>
                  <option value="draft">Draft</option>
                  <option value="live">Live</option>
                  <option value="closed">Closed</option>
                </select>
                <input
                  required
                  type="date"
                  value={evDate}
                  onChange={(e) => setEvDate(e.target.value)}
                  className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-white"
                />
                <input
                  value={evTime}
                  onChange={(e) => setEvTime(e.target.value)}
                  placeholder="Time (e.g. 20:00 IST)"
                  className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-white"
                />
                <input
                  type="number"
                  min={1}
                  max={200}
                  value={evSlots}
                  onChange={(e) => setEvSlots(Number(e.target.value))}
                  placeholder="Total Slots"
                  className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-white"
                />
                <input
                  value={evPrize}
                  onChange={(e) => setEvPrize(e.target.value)}
                  placeholder="Prize Pool"
                  className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-white"
                />
                <input
                  value={evFee}
                  onChange={(e) => setEvFee(e.target.value)}
                  placeholder="Entry Fee (e.g. Free)"
                  className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-white"
                />
                <select
                  value={evScoring}
                  onChange={(e) => setEvScoring(e.target.value)}
                  className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-white"
                >
                  {SCORING_PRESETS.map((p) => (
                    <option key={p.id} value={p.label}>{p.label}</option>
                  ))}
                </select>
                <input
                  type="number"
                  min={1}
                  max={24}
                  value={evDurationHours}
                  onChange={(e) => setEvDurationHours(Number(e.target.value))}
                  placeholder="Duration Hours"
                  className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-white"
                />
                <input
                  type="number"
                  min={1}
                  max={60}
                  value={evSeriesDays}
                  onChange={(e) => setEvSeriesDays(Number(e.target.value))}
                  placeholder="Series Days"
                  className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-white"
                />
                <div className="flex flex-wrap items-center gap-4 px-1">
                  <label className="inline-flex items-center gap-1.5 text-zinc-300 cursor-pointer">
                    <input type="checkbox" checked={evAutoBook} onChange={(e) => setEvAutoBook(e.target.checked)} className="accent-emerald-500" />
                    Auto-Book Bot
                  </label>
                  <label className="inline-flex items-center gap-1.5 text-zinc-300 cursor-pointer">
                    <input type="checkbox" checked={evNotifyAll} onChange={(e) => setEvNotifyAll(e.target.checked)} className="accent-purple-500" />
                    Notify Players
                  </label>
                </div>
              </div>

              <textarea
                rows={3}
                value={evRules}
                onChange={(e) => setEvRules(e.target.value)}
                placeholder="Match rules..."
                className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-xs text-white"
              />

              <button
                type="submit"
                disabled={evBusy}
                className="rounded-lg bg-purple-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-purple-500 disabled:opacity-50 cursor-pointer"
              >
                {evBusy ? 'Publishing...' : `Publish ${evType === 'scrim' ? 'Scrim' : 'Tournament'}`}
              </button>
            </form>

            <div className="rounded-xl border border-white/10 bg-[#100f17] p-5 space-y-3">
              <h3 className="text-sm font-bold text-white">Manage Active Tournaments & Scrims</h3>
              <div className="space-y-2 text-xs">
                {events.map((ev) => (
                  <div key={ev.id} className="rounded-lg border border-white/10 bg-[#09090d] p-3 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="font-semibold text-white">{ev.title}</div>
                      <div className="text-[11px] text-zinc-400 capitalize">
                        {ev.eventType} · {ev.game} · {ev.eventDate} {ev.eventTime} · Slots {ev.filledSlots}/{ev.totalSlots}
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {(['open', 'live', 'closed', 'completed'] as const).map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => handleEventStatus(ev, st)}
                          className={`rounded px-2.5 py-1 capitalize cursor-pointer ${
                            ev.status === st ? 'bg-purple-600 text-white' : 'bg-white/5 text-zinc-300 hover:bg-white/10'
                          }`}
                        >
                          {st}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
                {events.length === 0 && <div className="text-zinc-500">No events created yet.</div>}
              </div>
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-white/10 bg-[#100f17] p-8 text-xs text-zinc-400">
            Tournament & scrim creation permission is currently disabled by the Founder Admin.
          </div>
        )
      )}

      {tab === 'registrations' && (
        perms.canViewRegistrations ? (
          <div className="overflow-x-auto rounded-xl border border-white/10 bg-[#100f17]">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-white/10 text-left text-zinc-400">
                  <th className="p-3">Code</th>
                  <th className="p-3">Event</th>
                  <th className="p-3">Team</th>
                  <th className="p-3">Status</th>
                  <th className="p-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {regs.map((r, idx) => (
                  <tr key={r.id}>
                    <td className="p-3 font-mono text-purple-300">{r.registrationCode}</td>
                    <td className="p-3 text-white">{r.eventTitle}</td>
                    <td className="p-3 text-zinc-300">{r.teamName} ({r.captainName})</td>
                    <td className="p-3 capitalize text-white">{r.status}</td>
                    <td className="p-3 text-right space-x-2 whitespace-nowrap">
                      {perms.canApproveRegistrations ? (
                        (['approved', 'waitlisted', 'rejected'] as const).map((st) => (
                          <button
                            key={st}
                            type="button"
                            onClick={() => handleRegDecision(r, st, idx)}
                            className={`underline capitalize cursor-pointer ${
                              st === 'approved' ? 'text-emerald-400' : st === 'rejected' ? 'text-red-400' : 'text-amber-300'
                            }`}
                          >
                            {st}
                          </button>
                        ))
                      ) : (
                        <span className="text-zinc-500">View only</span>
                      )}
                    </td>
                  </tr>
                ))}
                {regs.length === 0 && (
                  <tr><td colSpan={5} className="p-6 text-center text-zinc-400">No registrations available.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="rounded-xl border border-white/10 bg-[#100f17] p-8 text-xs text-zinc-400">
            Registration viewing permission is currently revoked by the Founder Admin.
          </div>
        )
      )}

      {tab === 'slots' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {events.map((ev) => (
            <div key={ev.id} className="rounded-xl border border-white/10 bg-[#100f17] p-4 flex items-center justify-between gap-4">
              <div>
                <div className="font-semibold text-white text-sm">{ev.title}</div>
                <div className="text-xs text-zinc-400 capitalize">{ev.game} · {ev.status}</div>
              </div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs text-white">{ev.filledSlots}/{ev.totalSlots}</span>
                {perms.canManageSlots && (
                  <>
                    <button type="button" onClick={() => handleAdjustSlot(ev, -1)} className="rounded bg-white/10 px-2 py-1 text-xs text-white cursor-pointer">-</button>
                    <button type="button" onClick={() => handleAdjustSlot(ev, 1)} className="rounded bg-purple-600 px-2 py-1 text-xs text-white cursor-pointer">+</button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'support' && (
        perms.canViewSupport ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 min-h-[420px]">
            <div className="lg:col-span-4 rounded-xl border border-white/10 bg-[#100f17] divide-y divide-white/10 overflow-hidden">
              {tickets.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSelectedTicketId(t.id)}
                  className={`w-full text-left p-4 cursor-pointer ${t.id === selectedTicketId ? 'bg-purple-600/15' : 'hover:bg-white/[0.03]'}`}
                >
                  <div className="flex justify-between gap-2 text-xs">
                    <span className="font-semibold text-white truncate">{t.subject}</span>
                    <span className="capitalize text-purple-300">{t.status}</span>
                  </div>
                  <div className="text-[11px] text-zinc-400 mt-1">
                    {t.userName} · {formatDateTime(t.updatedAt)}
                  </div>
                </button>
              ))}
              {tickets.length === 0 && <div className="p-6 text-xs text-zinc-500">No support chats yet.</div>}
            </div>

            <div className="lg:col-span-8 flex flex-col rounded-xl border border-white/10 bg-[#100f17] overflow-hidden">
              {!activeTicket ? (
                <div className="flex-1 flex items-center justify-center p-8 text-xs text-zinc-500">Select a conversation.</div>
              ) : (
                <>
                  <div className="border-b border-white/10 p-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-semibold text-white">{activeTicket.subject} ({activeTicket.userName})</div>
                    {perms.canReplySupport && (
                      <div className="flex gap-1.5">
                        {(['pending', 'active', 'resolved'] as const).map((st) => (
                          <button
                            key={st}
                            type="button"
                            onClick={() => handleTicketStatus(st)}
                            className={`rounded px-2 py-1 text-[11px] capitalize cursor-pointer ${
                              activeTicket.status === st ? 'bg-purple-600 text-white' : 'bg-white/5 text-zinc-300'
                            }`}
                          >
                            {st}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="flex-1 overflow-y-auto p-4 space-y-3 max-h-[320px]">
                    {messages.map((m) => (
                      <div
                        key={m.id}
                        className={`rounded-lg p-3 text-xs ${
                          m.senderRole === 'user'
                            ? 'max-w-[85%] bg-[#09090d] text-zinc-200'
                            : 'ml-auto max-w-[85%] bg-purple-600/20 border border-purple-500/30 text-white'
                        }`}
                      >
                        <div className="text-[10px] text-zinc-400 mb-1">
                          {m.senderName} ({m.senderRole})
                        </div>
                        <p className="whitespace-pre-line">{m.text}</p>
                        {m.screenshotUrl && <img src={m.screenshotUrl} alt="attachment" className="mt-2 max-h-40 rounded border border-white/10" />}
                        {m.videoUrl && <video src={m.videoUrl} controls className="mt-2 max-h-44 rounded border border-white/10" />}
                        {m.linkUrl && (
                          <a href={m.linkUrl} target="_blank" rel="noopener noreferrer" className="mt-1.5 block text-purple-300 underline break-all">
                            {m.linkUrl}
                          </a>
                        )}
                      </div>
                    ))}
                  </div>
                  {perms.canReplySupport && (
                    <form onSubmit={handleReplyTicket} className="border-t border-white/10 p-3 flex gap-2">
                      <input
                        value={replyText}
                        onChange={(e) => setReplyText(e.target.value)}
                        placeholder="Reply as Moderator..."
                        className="flex-1 rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-xs text-white"
                      />
                      <button type="submit" className="rounded-lg bg-purple-600 p-2 text-white hover:bg-purple-500 cursor-pointer">
                        <Send className="w-4 h-4" />
                      </button>
                    </form>
                  )}
                </>
              )}
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-white/10 bg-[#100f17] p-8 text-xs text-zinc-400">
            Support chat permission is currently revoked by the Founder Admin.
          </div>
        )
      )}

      {tab === 'notifications' && (
        perms.canSendNotifications ? (
          <form onSubmit={handleSendModNotif} className="max-w-2xl rounded-xl border border-white/10 bg-[#100f17] p-6 space-y-4">
            <h3 className="text-base font-semibold text-white">Send Permitted Notification</h3>
            <select
              value={ntPreset}
              onChange={(e) => {
                const label = e.target.value;
                setNtPreset(label);
                const found = NOTIFICATION_PRESETS.find((p) => p.label === label);
                if (found) {
                  setNtTitle(found.title);
                  setNtCategory(found.category as NotificationItem['category']);
                }
              }}
              className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-xs text-white"
            >
              {NOTIFICATION_PRESETS.map((p) => (
                <option key={p.label} value={p.label}>{p.label}</option>
              ))}
            </select>
            <input required value={ntTitle} onChange={(e) => setNtTitle(e.target.value)} placeholder="Notification Title" className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white" />
            <textarea required rows={3} value={ntMsg} onChange={(e) => setNtMsg(e.target.value)} placeholder="Message..." className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white" />
            <button type="submit" className="rounded-lg bg-purple-600 px-5 py-2 text-xs font-semibold text-white hover:bg-purple-500 cursor-pointer">
              Send Notification
            </button>
          </form>
        ) : (
          <div className="rounded-xl border border-white/10 bg-[#100f17] p-8 text-xs text-zinc-400">
            Notification permission is currently disabled by the Founder Admin.
          </div>
        )
      )}

      {tab === 'messagePlayer' && (
        <div className="rounded-xl border border-sky-400/30 bg-[#100f17] p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-sky-300" />
                Direct Message Any Player
              </h3>
              <p className="text-xs text-zinc-400 mt-0.5">
                Send private updates, slot reminders, or warnings straight to a player&apos;s Direct Messages inbox.
              </p>
            </div>
            <input
              value={playerSearch}
              onChange={(e) => setPlayerSearch(e.target.value)}
              placeholder="Search name, @username, or Player ID..."
              className="rounded-lg border border-white/15 bg-[#09090d] px-3 py-2 text-xs text-white w-64"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 max-h-[420px] overflow-y-auto pr-1">
            {playersList
              .filter((p) => {
                const q = playerSearch.trim().toLowerCase();
                if (!q) return true;
                return (
                  p.displayName.toLowerCase().includes(q) ||
                  p.username.toLowerCase().includes(q) ||
                  (p.playerCode || '').toLowerCase().includes(q)
                );
              })
              .map((p) => (
                <div
                  key={p.uid}
                  className="rounded-xl border border-white/10 bg-[#09090d] p-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-white truncate">{p.displayName}</div>
                    <div className="text-[11px] text-zinc-400 truncate">
                      @{p.username} · {p.playerCode || p.uid.slice(0, 8)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setDmTarget({
                        uid: p.uid,
                        displayName: p.displayName,
                        username: p.username,
                      })
                    }
                    className="inline-flex items-center gap-1 rounded-lg bg-sky-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-sky-500 cursor-pointer shrink-0"
                  >
                    <Send className="w-3 h-3" /> DM
                  </button>
                </div>
              ))}
            {playersList.length === 0 && (
              <div className="text-xs text-zinc-400 col-span-full py-6 text-center">
                Loading registered players...
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'reports' && (
        <form onSubmit={handleSubmitReport} className="max-w-2xl rounded-xl border border-white/10 bg-[#100f17] p-6 space-y-4">
          <h3 className="text-base font-semibold text-white">Report Suspicious Player or Team</h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <select value={repType} onChange={(e) => setRepType(e.target.value as 'player' | 'team')} className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white">
              <option value="player">Player</option>
              <option value="team">Team / Squad</option>
            </select>
            <input required value={repTargetName} onChange={(e) => setRepTargetName(e.target.value)} placeholder="Target Name / IGN *" className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white" />
            <input value={repTargetId} onChange={(e) => setRepTargetId(e.target.value)} placeholder="In-Game ID / Team ID" className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white" />
          </div>
          <textarea required rows={3} value={repReason} onChange={(e) => setRepReason(e.target.value)} placeholder="Describe suspected cheating, emulator use, teaming, or abuse..." className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white" />
          <button type="submit" disabled={!perms.canReportSuspicious} className="rounded-lg bg-amber-600 px-5 py-2 text-xs font-semibold text-white hover:bg-amber-500 disabled:opacity-50 cursor-pointer">
            Escalate to Founder Admin
          </button>
        </form>
      )}

      <QuickMessagePlayerModal target={dmTarget} onClose={() => setDmTarget(null)} />
    </div>
  );
};
