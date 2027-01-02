import React, { useEffect, useMemo, useState } from 'react';
import {
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  AlertTriangle,
  Briefcase,
  CalendarClock,
  Check,
  CheckCircle2,
  Film,
  Mail,
  MessageSquare,
  QrCode,
  Search,
  Send,
  ShieldCheck,
  Trash2,
  Upload,
  UserPlus,
  Users,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { db } from '../lib/firebase';
import { maskPublicDisplayName, maskPublicUsername } from '../lib/privacy';
import { QuickMessagePlayerModal, type QuickDmTarget } from './QuickMessagePlayerModal';
import { QrShareModal, type QrSharePayload } from './QrShareCard';
import {
  clampStr,
  compressImageToDataUrl,
  formatDateTime,
  makeSafeId,
  sanitizeUrl,
  toSafeEmbedUrl,
} from '../lib/validation';
import type {
  AdContractRequest,
  DisputeProofRecord,
  EsportsEvent,
  Registration,
  ScrimPoll,
  SocialVideoPost,
  Team,
  TeamInviteRecord,
  UserProfile,
} from '../types';

type HubTab = 'polls' | 'slots' | 'players' | 'contracts' | 'videos';

interface CommunityHubPageProps {
  events: EsportsEvent[];
  teams: Team[];
}

export const CommunityHubPage: React.FC<CommunityHubPageProps> = ({ events, teams }) => {
  const { user, profile, privateInfo, isAdmin, isAuthorizedModerator, openAuthModal } = useAuth();
  const isStaff = isAdmin || isAuthorizedModerator;

  const [tab, setTab] = useState<HubTab>('polls');
  const [notice, setNotice] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [dmTarget, setDmTarget] = useState<QuickDmTarget | null>(null);
  const [qrPayload, setQrPayload] = useState<QrSharePayload | null>(null);

  // 1. Scrim Polls
  const [polls, setPolls] = useState<ScrimPoll[]>([]);
  const [pollTitle, setPollTitle] = useState('');
  const [pollGame, setPollGame] = useState('Free Fire MAX');
  const [pollSlotTime, setPollSlotTime] = useState('1:00 PM IST');
  const [pollDate, setPollDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [pollMinTeams, setPollMinTeams] = useState(4);
  const [voteTeamName, setVoteTeamName] = useState('');
  const [voteIg, setVoteIg] = useState('');
  const [confirmRoomId, setConfirmRoomId] = useState<Record<string, string>>({});
  const [confirmRoomPass, setConfirmRoomPass] = useState<Record<string, string>>({});

  // 2. Slot Roster Checker
  const [selectedEventId, setSelectedEventId] = useState<string>('');
  const [eventRegs, setEventRegs] = useState<Registration[]>([]);
  const [regsLoading, setRegsLoading] = useState(false);

  // 3. Player Search, @username, Friends & Team Invites
  const [allUsers, setAllUsers] = useState<UserProfile[]>([]);
  const [playerQuery, setPlayerQuery] = useState('');
  const [myNewUsername, setMyNewUsername] = useState('');
  const [invites, setInvites] = useState<TeamInviteRecord[]>([]);
  const [inviteTeamId, setInviteTeamId] = useState('');

  // 4. Paid Ads & Earning Contracts
  const [contracts, setContracts] = useState<AdContractRequest[]>([]);
  const [cBrand, setCBrand] = useState('');
  const [cType, setCType] = useState<AdContractRequest['contractType']>('advertisement');
  const [cBudget, setCBudget] = useState(500);
  const [cDuration, setCDuration] = useState('7 Days');
  const [cContact, setCContact] = useState('');
  const [cProposal, setCProposal] = useState('');

  // 5. Exclusive Staff Videos & Match Dispute Proofs
  const [videos, setVideos] = useState<SocialVideoPost[]>([]);
  const [vTitle, setVTitle] = useState('');
  const [vDesc, setVDesc] = useState('');
  const [vGame, setVGame] = useState('Free Fire MAX');
  const [vUrl, setVUrl] = useState('');

  const [disputes, setDisputes] = useState<DisputeProofRecord[]>([]);
  const [dEventTitle, setDEventTitle] = useState('');
  const [dMatchInfo, setDMatchInfo] = useState('');
  const [dDesc, setDDesc] = useState('');
  const [dVideoUrl, setDVideoUrl] = useState('');
  const [dScreenshot, setDScreenshot] = useState('');
  const [dSizeKb, setDSizeKb] = useState(0);

  const flash = (msg: string, isErr = false) => {
    if (isErr) {
      setErrorMsg(msg);
      setNotice('');
    } else {
      setNotice(msg);
      setErrorMsg('');
    }
    setTimeout(() => {
      setNotice('');
      setErrorMsg('');
    }, 4500);
  };

  useEffect(() => {
    setMyNewUsername(profile?.username || '');
  }, [profile?.username]);

  useEffect(() => {
    if (!selectedEventId && events.length > 0) {
      setSelectedEventId(events[0].id);
    }
  }, [events, selectedEventId]);

  useEffect(() => {
    const unsubPolls = onSnapshot(
      query(collection(db, 'scrimPolls'), orderBy('createdAt', 'desc'), limit(30)),
      (snap) => setPolls(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ScrimPoll, 'id'>) }))),
      () => undefined
    );
    const unsubVideos = onSnapshot(
      query(collection(db, 'socialVideos'), orderBy('createdAt', 'desc'), limit(30)),
      (snap) => setVideos(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SocialVideoPost, 'id'>) }))),
      () => undefined
    );
    return () => {
      unsubPolls();
      unsubVideos();
    };
  }, []);

  useEffect(() => {
    if (!user) return;
    if (tab === 'players') {
      void getDocs(query(collection(db, 'users'), limit(100)))
        .then((snap) => setAllUsers(snap.docs.map((d) => d.data() as UserProfile)))
        .catch(() => undefined);
      const unsubInv = onSnapshot(
        query(collection(db, 'teamInvites'), limit(50)),
        (snap) => {
          const mine = snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<TeamInviteRecord, 'id'>) }))
            .filter((i) => i.fromUid === user.uid || i.toUid === user.uid || isAdmin)
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
          setInvites(mine);
        },
        () => undefined
      );
      return unsubInv;
    }
    if (tab === 'contracts') {
      const q = isAdmin
        ? query(collection(db, 'adContracts'), orderBy('createdAt', 'desc'), limit(40))
        : query(collection(db, 'adContracts'), where('requesterUid', '==', user.uid), limit(25));
      return onSnapshot(
        q,
        (snap) => setContracts(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AdContractRequest, 'id'>) }))),
        () => undefined
      );
    }
    if (tab === 'videos') {
      const q = isStaff
        ? query(collection(db, 'disputeProofs'), orderBy('createdAt', 'desc'), limit(30))
        : query(collection(db, 'disputeProofs'), where('submittedByUid', '==', user.uid), limit(20));
      return onSnapshot(
        q,
        (snap) => setDisputes(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<DisputeProofRecord, 'id'>) }))),
        () => undefined
      );
    }
    return undefined;
  }, [tab, user, isAdmin, isStaff]);

  useEffect(() => {
    if (tab !== 'slots' || !selectedEventId || !user) return;
    setRegsLoading(true);
    const unsub = onSnapshot(
      query(collection(db, 'registrations'), where('eventId', '==', selectedEventId), limit(60)),
      (snap) => {
        setEventRegs(
          snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<Registration, 'id'>) }))
            .sort((a, b) => (a.slotNumber || 999) - (b.slotNumber || 999))
        );
        setRegsLoading(false);
      },
      () => {
        setEventRegs([]);
        setRegsLoading(false);
      }
    );
    return unsub;
  }, [tab, selectedEventId, user]);

  // -------- Handlers: Scrim Polls --------
  const handleCreatePoll = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return openAuthModal();
    if (!pollSlotTime.trim()) return;
    try {
      const now = new Date().toISOString();
      await setDoc(doc(db, 'scrimPolls', makeSafeId('spoll')), {
        title: clampStr(pollTitle || `${pollGame} ${pollSlotTime} Lobby`, 120),
        game: clampStr(pollGame, 60),
        slotTimeLabel: clampStr(pollSlotTime, 50),
        eventDate: pollDate,
        minTeamsToConfirm: Math.max(2, Math.min(24, Number(pollMinTeams) || 4)),
        status: 'open',
        votes: [],
        createdByUid: user.uid,
        createdByName: maskPublicDisplayName(profile?.displayName || user.displayName, user.email, 'Player'),
        createdAt: now,
        updatedAt: now,
      });
      setPollTitle('');
      flash('Time-slot scrim poll created! Teams can now vote "Count My Team In!"');
    } catch (err) {
      flash(err instanceof Error ? err.message : 'Could not create poll.', true);
    }
  };

  const handleToggleVote = async (poll: ScrimPoll) => {
    if (!user) return openAuthModal();
    const already = poll.votes.some((v) => v.uid === user.uid);
    const nextVotes = already
      ? poll.votes.filter((v) => v.uid !== user.uid)
      : [
          ...poll.votes,
          {
            uid: user.uid,
            userName: maskPublicDisplayName(profile?.displayName || user.displayName, user.email, 'Player'),
            teamName: clampStr(voteTeamName || profile?.primaryTeamName || 'My Squad', 50),
            contactEmail: user.email || '',
            instagram: clampStr(voteIg || privateInfo?.instagram || '', 60),
            votedAt: new Date().toISOString(),
          },
        ];
    try {
      await updateDoc(doc(db, 'scrimPolls', poll.id), {
        votes: nextVotes,
        updatedAt: new Date().toISOString(),
      });
      flash(already ? 'Removed your vote from this slot.' : 'Team counted in for this lobby slot!');
    } catch (err) {
      flash(err instanceof Error ? err.message : 'Could not update vote.', true);
    }
  };

  const handleConfirmPollLobby = async (poll: ScrimPoll) => {
    if (!isStaff || !user) return;
    try {
      const now = new Date().toISOString();
      const rid = clampStr(confirmRoomId[poll.id] || 'TBA (check IDP)', 60);
      const rpass = clampStr(confirmRoomPass[poll.id] || '', 40);
      await updateDoc(doc(db, 'scrimPolls', poll.id), {
        status: 'confirmed',
        roomId: rid,
        roomPassword: rpass,
        confirmedBy: user.email || 'Staff',
        updatedAt: now,
      });
      // Push live Bell Notification to players
      await setDoc(doc(db, 'notifications', makeSafeId('notif')), {
        title: `Lobby Confirmed: ${poll.slotTimeLabel}`,
        message: `${poll.title} (${poll.votes.length} teams) is CONFIRMED! Room ID: ${rid}${rpass ? ` · Pass: ${rpass}` : ''}`,
        category: 'lobby',
        targetAudience: 'all',
        targetRoute: 'communityHub',
        createdBy: user.email || 'Staff',
        createdAt: now,
      });
      flash(`Confirmed ${poll.slotTimeLabel} lobby & notified players via Notification Bell!`);
    } catch (err) {
      flash(err instanceof Error ? err.message : 'Could not confirm poll.', true);
    }
  };

  // -------- Handlers: Username, Friends & Team Invites --------
  const handleSaveUsername = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const clean = myNewUsername.trim().toLowerCase().replace(/[^a-z0-9_.-]/g, '').slice(0, 32);
    if (clean.length < 3) {
      flash('Username must be at least 3 characters (letters, numbers, _ or .).', true);
      return;
    }
    try {
      await updateDoc(doc(db, 'users', user.uid), {
        username: clean,
        updatedAt: new Date().toISOString(),
      });
      setMyNewUsername(clean);
      flash(`Your @username is now @${clean}! Friends & Admins can find you with it.`);
    } catch (err) {
      flash(err instanceof Error ? err.message : 'Could not update username.', true);
    }
  };

  const handleToggleFriend = async (target: UserProfile) => {
    if (!user || !profile) return;
    const myFriends = profile.friends || [];
    const isFriend = myFriends.includes(target.uid);
    try {
      await updateDoc(doc(db, 'users', user.uid), {
        friends: isFriend ? arrayRemove(target.uid) : arrayUnion(target.uid),
        updatedAt: new Date().toISOString(),
      });
      flash(isFriend ? `Removed @${target.username} from friends.` : `Added @${target.username} to your friends!`);
    } catch (err) {
      flash(err instanceof Error ? err.message : 'Could not update friends list.', true);
    }
  };

  const handleSendTeamInvite = async (target: UserProfile) => {
    if (!user) return;
    const myTeams = teams.filter((t) => t.captainUid === user.uid || isAdmin);
    const picked = myTeams.find((t) => t.id === inviteTeamId) || myTeams[0];
    if (!picked) {
      flash('Create a squad in Teams first before sending a team invite.', true);
      return;
    }
    try {
      const now = new Date().toISOString();
      await setDoc(doc(db, 'teamInvites', makeSafeId('tinv')), {
        teamId: picked.id,
        teamName: picked.teamName,
        game: picked.game,
        fromUid: user.uid,
        fromName: maskPublicDisplayName(profile?.displayName || user.displayName, user.email, 'Captain'),
        toUid: target.uid,
        toName: maskPublicDisplayName(target.displayName),
        status: 'pending',
        createdAt: now,
        updatedAt: now,
      });
      flash(`Team invite sent to @${target.username} for ${picked.teamName}. Awaiting their approval!`);
    } catch (err) {
      flash(err instanceof Error ? err.message : 'Could not send invite.', true);
    }
  };

  const handleRespondInvite = async (inv: TeamInviteRecord, status: 'accepted' | 'rejected') => {
    try {
      await updateDoc(doc(db, 'teamInvites', inv.id), {
        status,
        updatedAt: new Date().toISOString(),
      });
      flash(`Invite ${status}!`);
    } catch (err) {
      flash(err instanceof Error ? err.message : 'Could not respond to invite.', true);
    }
  };

  // -------- Handlers: Paid Ads & Earning Contracts --------
  const handleSubmitContract = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return openAuthModal();
    try {
      const now = new Date().toISOString();
      await setDoc(doc(db, 'adContracts', makeSafeId('adc')), {
        requesterUid: user.uid,
        requesterName: maskPublicDisplayName(profile?.displayName || user.displayName, user.email, 'Creator'),
        requesterEmail: user.email || '',
        brandOrService: clampStr(cBrand, 120),
        contractType: cType,
        budgetInr: Math.max(0, Number(cBudget) || 0),
        durationLabel: clampStr(cDuration || '7 Days', 40),
        contactInfo: clampStr(cContact, 120),
        proposal: clampStr(cProposal, 1200),
        status: 'pending',
        createdAt: now,
        updatedAt: now,
      });
      setCBrand('');
      setCContact('');
      setCProposal('');
      flash('Paid Contract / Ad request submitted! Admin approval is required before activation.');
    } catch (err) {
      flash(err instanceof Error ? err.message : 'Could not submit request.', true);
    }
  };

  const handleContractStatus = async (c: AdContractRequest, status: AdContractRequest['status']) => {
    if (!isAdmin || !user) return;
    await updateDoc(doc(db, 'adContracts', c.id), {
      status,
      reviewedBy: user.email || 'Admin',
      updatedAt: new Date().toISOString(),
    });
    flash(`Contract marked ${status}.`);
  };

  // -------- Handlers: Staff-Only Videos & Match Dispute Proofs --------
  const handlePostVideo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isStaff || !user) return;
    const safeUrl = sanitizeUrl(vUrl);
    if (!safeUrl) {
      flash('Please enter a valid https:// video link (YouTube, Twitch, Kick, or direct MP4).', true);
      return;
    }
    try {
      await setDoc(doc(db, 'socialVideos', makeSafeId('svid')), {
        title: clampStr(vTitle, 120),
        description: clampStr(vDesc, 500),
        game: clampStr(vGame, 50),
        videoUrl: safeUrl,
        postedByUid: user.uid,
        postedByName: maskPublicDisplayName(profile?.displayName || user.displayName, user.email, 'Staff'),
        postedByRole: isAdmin ? 'admin' : 'moderator',
        createdAt: new Date().toISOString(),
      });
      setVTitle('');
      setVDesc('');
      setVUrl('');
      flash('Official staff video published!');
    } catch (err) {
      flash(err instanceof Error ? err.message : 'Could not publish video.', true);
    }
  };

  const handleDisputeImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      // Auto-compress to Low-MB KB screenshot for fast mobile uploads
      const dataUrl = await compressImageToDataUrl(file, 720, 120000);
      setDScreenshot(dataUrl);
      setDSizeKb(Math.round((dataUrl.length * 0.75) / 1024));
    } catch (err) {
      flash(err instanceof Error ? err.message : 'Image too large. Pick a smaller screenshot.', true);
    }
  };

  const handleSubmitDispute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return openAuthModal();
    try {
      const now = new Date().toISOString();
      await setDoc(doc(db, 'disputeProofs', makeSafeId('disp')), {
        eventTitle: clampStr(dEventTitle, 120),
        matchInfo: clampStr(dMatchInfo, 80),
        teamName: clampStr(profile?.primaryTeamName || '', 60),
        description: clampStr(dDesc, 800),
        screenshotDataUrl: dScreenshot || '',
        videoLinkUrl: sanitizeUrl(dVideoUrl),
        submittedByUid: user.uid,
        submittedByName: maskPublicDisplayName(profile?.displayName || user.displayName, user.email, 'Player'),
        status: 'open',
        createdAt: now,
        updatedAt: now,
      });
      setDEventTitle('');
      setDMatchInfo('');
      setDDesc('');
      setDVideoUrl('');
      setDScreenshot('');
      setDSizeKb(0);
      flash('Match dispute proof uploaded (compressed Low-MB)! Staff will review it shortly.');
    } catch (err) {
      flash(err instanceof Error ? err.message : 'Could not submit dispute.', true);
    }
  };

  const myFriendsSet = useMemo(() => new Set(profile?.friends || []), [profile?.friends]);
  const myOwnedTeams = useMemo(
    () => teams.filter((t) => t.captainUid === user?.uid || isAdmin),
    [teams, user?.uid, isAdmin]
  );

  const filteredPlayers = useMemo(() => {
    const q = playerQuery.trim().toLowerCase().replace(/^@/, '');
    return allUsers
      .filter((u) => {
        if (u.uid === user?.uid) return false;
        if (!q) return true;
        return (
          (u.username || '').toLowerCase().includes(q) ||
          (u.displayName || '').toLowerCase().includes(q) ||
          (u.playerCode || '').toLowerCase().includes(q)
        );
      })
      .slice(0, 30);
  }, [allUsers, playerQuery, user?.uid]);

  return (
    <div className="pb-16 space-y-6 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-white flex items-center gap-2">
            <Users className="w-6 h-6 text-sky-400" /> Community Hub
          </h1>
          <p className="text-xs text-zinc-400 mt-1">
            Dynamic Scrim Time Polls, Slot Roster Checker, Friends &amp; Team Invites, Paid Ad Contracts, Staff Videos &amp; Low-MB Dispute Proofs.
          </p>
        </div>
      </div>

      {/* Tab Strip */}
      <div className="flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none]">
        {[
          { id: 'polls' as const, label: 'Scrim Polls', icon: <CalendarClock className="w-3.5 h-3.5" /> },
          { id: 'slots' as const, label: 'Slots & DM', icon: <ShieldCheck className="w-3.5 h-3.5" /> },
          { id: 'players' as const, label: 'Players & Friends', icon: <UserPlus className="w-3.5 h-3.5" /> },
          { id: 'contracts' as const, label: 'Paid Ads & Work', icon: <Briefcase className="w-3.5 h-3.5" /> },
          { id: 'videos' as const, label: 'Videos & Disputes', icon: <Film className="w-3.5 h-3.5" /> },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-xl px-3.5 py-2 text-xs font-bold cursor-pointer transition ${
              tab === item.id
                ? 'bg-gradient-to-r from-sky-500 to-purple-600 text-white'
                : 'border border-white/10 bg-[#100f17] text-zinc-300 hover:border-sky-400/40'
            }`}
          >
            {item.icon} {item.label}
          </button>
        ))}
      </div>

      {notice && <div className="rounded-xl border border-emerald-400/40 bg-emerald-500/10 px-4 py-2.5 text-emerald-200">{notice}</div>}
      {errorMsg && <div className="rounded-xl border border-red-400/40 bg-red-500/10 px-4 py-2.5 text-red-200">{errorMsg}</div>}

      {/* TAB 1: DYNAMIC TIME-SLOT SCRIM POLLS */}
      {tab === 'polls' && (
        <div className="space-y-5">
          <form onSubmit={handleCreatePoll} className="namo-3d-card rounded-2xl border border-sky-400/30 bg-[#0e1120] p-5 space-y-3">
            <div className="font-extrabold text-sm text-white">Request or Launch a Custom Time-Slot Scrim Poll</div>
            <p className="text-zinc-400 text-[11px]">
              Want a 1:00 PM, 3:00 PM, or Evening lobby? Start a poll! When enough teams click &ldquo;Count My Team In!&rdquo;, staff confirm the lobby and notify everyone.
            </p>
            <div className="flex flex-wrap gap-1.5">
              {['1:00 PM IST', '3:00 PM IST', '5:00 PM IST', '7:30 PM IST', '9:00 PM IST'].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setPollSlotTime(preset)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                    pollSlotTime === preset ? 'bg-sky-500 text-slate-950' : 'border border-white/15 bg-white/5 text-zinc-300'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              <input value={pollTitle} onChange={(e) => setPollTitle(e.target.value)} placeholder="Title (optional)" className="rounded-lg border border-white/15 bg-[#090910] px-3 py-2 text-white" />
              <input value={pollGame} onChange={(e) => setPollGame(e.target.value)} placeholder="Game" className="rounded-lg border border-white/15 bg-[#090910] px-3 py-2 text-white" />
              <input required value={pollSlotTime} onChange={(e) => setPollSlotTime(e.target.value)} placeholder="Time slot (e.g. 1:00 PM IST)" className="rounded-lg border border-white/15 bg-[#090910] px-3 py-2 text-white" />
              <input type="date" value={pollDate} onChange={(e) => setPollDate(e.target.value)} className="rounded-lg border border-white/15 bg-[#090910] px-3 py-2 text-white" />
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <label className="text-zinc-300 flex items-center gap-1.5">
                Min teams to confirm:
                <input
                  type="number"
                  min={2}
                  max={24}
                  value={pollMinTeams}
                  onChange={(e) => setPollMinTeams(Number(e.target.value))}
                  className="w-16 rounded border border-white/15 bg-[#090910] px-2 py-1 text-white"
                />
              </label>
              <button type="submit" className="rounded-lg bg-sky-500 px-4 py-2 font-extrabold text-slate-950 hover:bg-sky-400 cursor-pointer">
                Create Time-Slot Poll
              </button>
            </div>
          </form>

          {user && (
            <div className="flex flex-wrap gap-2 items-center rounded-xl border border-white/10 bg-[#100f17] p-3">
              <span className="text-zinc-400">Your vote info:</span>
              <input value={voteTeamName} onChange={(e) => setVoteTeamName(e.target.value)} placeholder={profile?.primaryTeamName || 'Your Team Name'} className="rounded-lg border border-white/15 bg-[#090910] px-2.5 py-1.5 text-white" />
              <input value={voteIg} onChange={(e) => setVoteIg(e.target.value)} placeholder="Instagram @handle (for DM)" className="rounded-lg border border-white/15 bg-[#090910] px-2.5 py-1.5 text-white" />
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {polls.map((poll) => {
              const myVote = user && poll.votes.some((v) => v.uid === user.uid);
              const pct = Math.min(100, Math.round((poll.votes.length / Math.max(1, poll.minTeamsToConfirm)) * 100));
              const emailList = poll.votes.map((v) => v.contactEmail).filter(Boolean).join(',');
              return (
                <div key={poll.id} className="rounded-2xl border border-white/10 bg-[#101220] p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className={`inline-block rounded px-2 py-0.5 text-[10px] font-black uppercase ${poll.status === 'confirmed' ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40' : 'bg-sky-500/20 text-sky-200'}`}>
                        {poll.status === 'confirmed' ? 'CONFIRMED LOBBY' : `POLL · ${poll.slotTimeLabel}`}
                      </span>
                      <h3 className="text-sm font-extrabold text-white mt-1">{poll.title}</h3>
                      <div className="text-[11px] text-zinc-400">{poll.game} · {poll.eventDate} · by {poll.createdByName}</div>
                    </div>
                    {isStaff && (
                      <button type="button" onClick={() => void deleteDoc(doc(db, 'scrimPolls', poll.id))} className="text-red-400 hover:text-red-300 cursor-pointer" title="Delete poll">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  <div>
                    <div className="flex justify-between text-[11px] mb-1">
                      <span className="text-zinc-300 font-semibold">{poll.votes.length} / {poll.minTeamsToConfirm} teams voted</span>
                      <span className="text-sky-300 font-mono">{pct}%</span>
                    </div>
                    <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                      <div className="h-full bg-gradient-to-r from-sky-400 to-emerald-400" style={{ width: `${pct}%` }} />
                    </div>
                  </div>

                  {poll.status === 'confirmed' && (
                    <div className="rounded-lg border border-emerald-400/40 bg-emerald-500/10 p-2.5 text-emerald-100">
                      Room ID: <span className="font-mono font-bold">{poll.roomId || 'TBA'}</span>
                      {poll.roomPassword ? <> · Pass: <span className="font-mono font-bold">{poll.roomPassword}</span></> : null}
                    </div>
                  )}

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => void handleToggleVote(poll)}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 font-bold cursor-pointer ${
                        myVote ? 'bg-emerald-600 text-white' : 'bg-purple-600 text-white hover:bg-purple-500'
                      }`}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {myVote ? 'Counted In ✓ (Undo)' : 'Count My Team In!'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setQrPayload({
                          kind: 'poll',
                          title: poll.title,
                          subtitle: `${poll.game} · ${poll.slotTimeLabel} (${poll.votes.length}/${poll.minTeamsToConfirm})`,
                          path: '#communityHub',
                          uniqueKey: poll.id,
                        })
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-sky-400/40 bg-sky-500/15 px-3 py-2 font-bold text-sky-200 cursor-pointer"
                    >
                      <QrCode className="w-3.5 h-3.5" /> Poll QR
                    </button>
                  </div>

                  {/* Staff Confirm & Auto-Notify */}
                  {isStaff && poll.status === 'open' && (
                    <div className="rounded-xl border border-amber-400/30 bg-amber-500/10 p-3 space-y-2">
                      <div className="text-[11px] font-bold text-amber-200">Staff: Confirm Lobby &amp; Notify Teams</div>
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          value={confirmRoomId[poll.id] || ''}
                          onChange={(e) => setConfirmRoomId((prev) => ({ ...prev, [poll.id]: e.target.value }))}
                          placeholder="Room ID"
                          className="rounded border border-white/15 bg-[#090910] px-2 py-1 text-white"
                        />
                        <input
                          value={confirmRoomPass[poll.id] || ''}
                          onChange={(e) => setConfirmRoomPass((prev) => ({ ...prev, [poll.id]: e.target.value }))}
                          placeholder="Password"
                          className="rounded border border-white/15 bg-[#090910] px-2 py-1 text-white"
                        />
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button type="button" onClick={() => void handleConfirmPollLobby(poll)} className="rounded-lg bg-emerald-600 px-3 py-1.5 font-bold text-white cursor-pointer">
                          Confirm &amp; Bell Notify
                        </button>
                        {emailList && (
                          <a
                            href={`mailto:?bcc=${encodeURIComponent(emailList)}&subject=${encodeURIComponent(`NAMO ORG Lobby Confirmed: ${poll.title}`)}&body=${encodeURIComponent(`Your voted slot (${poll.slotTimeLabel}) is CONFIRMED! Room ID: ${confirmRoomId[poll.id] || 'Check IDP'}`)}`}
                            className="inline-flex items-center gap-1 rounded-lg border border-sky-400/40 bg-sky-500/20 px-2.5 py-1.5 text-sky-200 font-bold"
                          >
                            <Mail className="w-3 h-3" /> Email Alert
                          </a>
                        )}
                      </div>
                    </div>
                  )}

                  {poll.votes.length > 0 && (
                    <div className="space-y-1 pt-1 border-t border-white/5">
                      <div className="text-[10px] uppercase tracking-wider text-zinc-400">Voted Teams</div>
                      <div className="flex flex-wrap gap-1.5">
                        {poll.votes.slice(0, 10).map((v) => (
                          <span key={v.uid} className="inline-flex items-center gap-1 rounded bg-white/5 border border-white/10 px-2 py-0.5 text-[10px] text-zinc-200">
                            {v.teamName}
                            {isStaff && v.instagram && (
                              <a
                                href={`https://ig.me/m/${encodeURIComponent(v.instagram.replace(/^@/, ''))}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-pink-300 underline ml-1"
                              >
                                IG DM
                              </a>
                            )}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 2: SLOT ROSTER CHECKER & CAPTAIN DM */}
      {tab === 'slots' && (
        <div className="space-y-4">
          {!user ? (
            <div className="rounded-xl border border-white/10 bg-[#100f17] p-8 text-center">
              <p className="text-zinc-300 mb-3">Sign in to inspect registered squads, member counts, and DM captains.</p>
              <button type="button" onClick={openAuthModal} className="rounded-lg bg-purple-600 px-4 py-2 font-bold text-white cursor-pointer">Sign In</button>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-3 rounded-xl border border-white/10 bg-[#100f17] p-3">
                <span className="font-bold text-white">Select Event:</span>
                <select
                  value={selectedEventId}
                  onChange={(e) => setSelectedEventId(e.target.value)}
                  className="flex-1 min-w-[200px] rounded-lg border border-white/15 bg-[#090910] px-3 py-2 text-white"
                >
                  {events.map((ev) => (
                    <option key={ev.id} value={ev.id}>
                      {ev.title} ({ev.filledSlots}/{ev.totalSlots} slots)
                    </option>
                  ))}
                </select>
              </div>

              {regsLoading ? (
                <div className="py-8 text-center text-zinc-400">Checking slots...</div>
              ) : eventRegs.length === 0 ? (
                <div className="rounded-xl border border-white/10 bg-[#100f17] p-8 text-center text-zinc-400">
                  No registered squads visible for this event yet.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {eventRegs.map((reg) => {
                    const count = reg.players?.length || 0;
                    const ready = count >= 4;
                    return (
                      <div key={reg.id} className="rounded-xl border border-white/10 bg-[#101220] p-4 space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="text-sm font-extrabold text-white">
                              {reg.slotNumber ? `Slot #${reg.slotNumber} · ` : ''}{reg.teamName}
                            </div>
                            <div className="text-[11px] text-zinc-400">Captain: {reg.captainName} · {reg.status.toUpperCase()}</div>
                          </div>
                          <span className={`rounded px-2 py-0.5 text-[10px] font-black ${ready ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40' : 'bg-amber-500/20 text-amber-200'}`}>
                            {ready ? `${count}/4 READY ✓` : `${count}/4 INCOMPLETE`}
                          </span>
                        </div>
                        <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                          {(reg.players || []).map((pl, idx) => (
                            <div key={idx} className="rounded bg-white/5 px-2 py-1 text-zinc-200 truncate">
                              {pl.ign} <span className="text-zinc-500 font-mono">({pl.inGameId})</span>
                            </div>
                          ))}
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setDmTarget({
                              uid: reg.captainUid,
                              displayName: reg.captainName,
                              username: reg.teamName,
                            })
                          }
                          className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 font-bold text-white cursor-pointer"
                        >
                          <MessageSquare className="w-3.5 h-3.5" /> DM Captain
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* TAB 3: PLAYER SEARCH, @USERNAME, FRIENDS & TEAM INVITES */}
      {tab === 'players' && (
        <div className="space-y-5">
          {!user ? (
            <div className="rounded-xl border border-white/10 bg-[#100f17] p-8 text-center">
              <button type="button" onClick={openAuthModal} className="rounded-lg bg-purple-600 px-4 py-2 font-bold text-white cursor-pointer">Sign In to Search Players</button>
            </div>
          ) : (
            <>
              <form onSubmit={handleSaveUsername} className="rounded-xl border border-purple-400/30 bg-[#100f17] p-4 flex flex-wrap items-center gap-2.5">
                <span className="font-bold text-white">Your @username:</span>
                <input
                  value={myNewUsername}
                  onChange={(e) => setMyNewUsername(e.target.value)}
                  placeholder="pro_player"
                  className="rounded-lg border border-white/15 bg-[#090910] px-3 py-1.5 text-purple-200 font-mono"
                />
                <button type="submit" className="rounded-lg bg-purple-600 px-3.5 py-1.5 font-bold text-white cursor-pointer">
                  Save @username
                </button>
                <span className="text-zinc-400 ml-auto">Friends: <strong className="text-white">{profile?.friends?.length || 0}</strong></span>
              </form>

              {invites.length > 0 && (
                <div className="rounded-xl border border-amber-400/30 bg-amber-500/10 p-4 space-y-2">
                  <div className="font-bold text-amber-200">Team Join Invites (Personal Approval Required)</div>
                  {invites.map((inv) => (
                    <div key={inv.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-black/30 p-2.5">
                      <div>
                        <span className="font-bold text-white">{inv.teamName}</span> ({inv.game}) · {inv.fromName} → {inv.toName}
                        <span className="ml-2 uppercase text-[10px] text-amber-300">{inv.status}</span>
                      </div>
                      {inv.toUid === user.uid && inv.status === 'pending' && (
                        <div className="flex gap-1.5">
                          <button type="button" onClick={() => void handleRespondInvite(inv, 'accepted')} className="rounded bg-emerald-600 px-2.5 py-1 font-bold text-white cursor-pointer">Accept</button>
                          <button type="button" onClick={() => void handleRespondInvite(inv, 'rejected')} className="rounded bg-red-600/70 px-2.5 py-1 font-bold text-white cursor-pointer">Reject</button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    value={playerQuery}
                    onChange={(e) => setPlayerQuery(e.target.value)}
                    placeholder="Search player by name, @username, or Player ID..."
                    className="w-full rounded-xl border border-white/15 bg-[#090910] pl-9 pr-3 py-2 text-white"
                  />
                </div>
                {myOwnedTeams.length > 0 && (
                  <select
                    value={inviteTeamId}
                    onChange={(e) => setInviteTeamId(e.target.value)}
                    className="rounded-xl border border-white/15 bg-[#090910] px-3 py-2 text-white"
                  >
                    {myOwnedTeams.map((t) => (
                      <option key={t.id} value={t.id}>Invite to: {t.teamName}</option>
                    ))}
                  </select>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {filteredPlayers.map((u) => {
                  const isFriend = myFriendsSet.has(u.uid);
                  const mutualCount = (u.friends || []).filter((fid) => myFriendsSet.has(fid)).length;
                  const pubName = maskPublicDisplayName(u.displayName);
                  const pubUser = maskPublicUsername(u.username);
                  return (
                    <div key={u.uid} className="rounded-xl border border-white/10 bg-[#101220] p-4 space-y-2.5">
                      <div>
                        <div className="font-extrabold text-white text-sm">{pubName}</div>
                        <div className="text-[11px] text-purple-300 font-mono">@{pubUser} · {u.playerCode || u.uid.slice(0, 8)}</div>
                        <div className="text-[10px] text-zinc-400 mt-0.5">
                          {mutualCount} mutual friend{mutualCount === 1 ? '' : 's'}
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleToggleFriend(u)}
                          className={`rounded-lg px-2.5 py-1 text-[11px] font-bold cursor-pointer ${isFriend ? 'bg-emerald-600/25 border border-emerald-400/40 text-emerald-200' : 'bg-white/10 text-white'}`}
                        >
                          {isFriend ? 'Friends ✓' : '+ Add Friend'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setDmTarget({ uid: u.uid, displayName: pubName, username: pubUser })}
                          className="rounded-lg bg-sky-600 px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer"
                        >
                          DM
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleSendTeamInvite(u)}
                          className="rounded-lg bg-purple-600/80 px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer"
                        >
                          Team Invite
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      )}

      {/* TAB 4: PAID ADS & EARNING CONTRACTS (ADMIN APPROVAL REQUIRED) */}
      {tab === 'contracts' && (
        <div className="space-y-5">
          <form onSubmit={handleSubmitContract} className="namo-3d-card rounded-2xl border border-amber-400/35 bg-[#12101a] p-5 space-y-3">
            <div className="font-extrabold text-sm text-white flex items-center gap-2">
              <Briefcase className="w-4 h-4 text-amber-300" /> Paid Earning &amp; Advertisement Contract Request
            </div>
            <p className="text-zinc-400 text-[11px]">
              Want to earn with paid work, sponsor a tournament, or advertise your brand/channel on NAMO ORG? Submit your contract request below. <strong>Admin permission is mandatory.</strong>
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              <input required value={cBrand} onChange={(e) => setCBrand(e.target.value)} placeholder="Brand / Channel / Service" className="rounded-lg border border-white/15 bg-[#090910] px-3 py-2 text-white" />
              <select value={cType} onChange={(e) => setCType(e.target.value as AdContractRequest['contractType'])} className="rounded-lg border border-white/15 bg-[#090910] px-3 py-2 text-white">
                <option value="advertisement">Advertisement</option>
                <option value="paid_work">Paid Work / Freelance</option>
                <option value="sponsorship">Event Sponsorship</option>
                <option value="creator_promo">Creator Promo</option>
              </select>
              <input type="number" min={0} value={cBudget} onChange={(e) => setCBudget(Number(e.target.value))} placeholder="Budget (₹ INR)" className="rounded-lg border border-white/15 bg-[#090910] px-3 py-2 text-white" />
              <input required value={cContact} onChange={(e) => setCContact(e.target.value)} placeholder="WhatsApp / Email / IG" className="rounded-lg border border-white/15 bg-[#090910] px-3 py-2 text-white" />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input value={cDuration} onChange={(e) => setCDuration(e.target.value)} placeholder="Duration (e.g. 7 Days)" className="rounded-lg border border-white/15 bg-[#090910] px-3 py-2 text-white" />
              <input required value={cProposal} onChange={(e) => setCProposal(e.target.value)} placeholder="Explain what you want to promote or build..." className="sm:col-span-2 rounded-lg border border-white/15 bg-[#090910] px-3 py-2 text-white" />
            </div>
            <button type="submit" className="rounded-lg bg-amber-500 px-4 py-2 font-extrabold text-slate-950 hover:bg-amber-400 cursor-pointer">
              Submit for Admin Approval
            </button>
          </form>

          <div className="space-y-3">
            {contracts.map((c) => (
              <div key={c.id} className="rounded-xl border border-white/10 bg-[#101220] p-4 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-extrabold text-white text-sm">{c.brandOrService}</span>
                    <span className="ml-2 text-amber-300 font-mono">₹{c.budgetInr} · {c.durationLabel}</span>
                  </div>
                  <span className={`uppercase text-[10px] font-black px-2 py-0.5 rounded ${
                    c.status === 'approved' ? 'bg-emerald-500/20 text-emerald-300' : c.status === 'rejected' ? 'bg-red-500/20 text-red-300' : 'bg-amber-500/20 text-amber-200'
                  }`}>
                    {c.status}
                  </span>
                </div>
                <p className="text-zinc-300">{c.proposal}</p>
                <div className="text-[11px] text-zinc-400">By {c.requesterName} · Contact: {c.contactInfo} · {c.contractType}</div>
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() =>
                      setQrPayload({
                        kind: 'ad',
                        title: c.brandOrService,
                        subtitle: `${c.contractType.replace('_', ' ')} · ${c.durationLabel}`,
                        path: '#communityHub',
                        uniqueKey: c.id,
                      })
                    }
                    className="inline-flex items-center gap-1 rounded border border-amber-400/40 bg-amber-500/15 px-2.5 py-1 font-bold text-amber-200 cursor-pointer"
                  >
                    <QrCode className="w-3 h-3" /> Ad QR
                  </button>
                  {isAdmin && (
                    <>
                      <button type="button" onClick={() => void handleContractStatus(c, 'approved')} className="inline-flex items-center gap-1 rounded bg-emerald-600 px-2.5 py-1 font-bold text-white cursor-pointer"><Check className="w-3 h-3" /> Approve</button>
                      <button type="button" onClick={() => void handleContractStatus(c, 'rejected')} className="inline-flex items-center gap-1 rounded bg-red-600/80 px-2.5 py-1 font-bold text-white cursor-pointer"><XCircle className="w-3 h-3" /> Reject</button>
                      <button type="button" onClick={() => void handleContractStatus(c, 'completed')} className="rounded bg-sky-600 px-2.5 py-1 font-bold text-white cursor-pointer">Mark Completed</button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 5: EXCLUSIVE STAFF VIDEOS + LOW-MB MATCH DISPUTE PROOFS */}
      {tab === 'videos' && (
        <div className="space-y-6">
          <div className="space-y-4">
            <h2 className="text-base font-extrabold text-white flex items-center gap-2">
              <Film className="w-5 h-5 text-purple-300" /> Official Videos (Admin &amp; Moderator Only Uploads)
            </h2>

            {isStaff && (
              <form onSubmit={handlePostVideo} className="rounded-xl border border-purple-400/35 bg-[#100f1b] p-4 space-y-2.5">
                <div className="font-bold text-purple-200">Post Official Video / Highlight (Staff Only)</div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input required value={vTitle} onChange={(e) => setVTitle(e.target.value)} placeholder="Video title" className="rounded-lg border border-white/15 bg-[#090910] px-3 py-2 text-white" />
                  <input value={vGame} onChange={(e) => setVGame(e.target.value)} placeholder="Game" className="rounded-lg border border-white/15 bg-[#090910] px-3 py-2 text-white" />
                  <input required value={vUrl} onChange={(e) => setVUrl(e.target.value)} placeholder="https://youtube.com/... or video URL" className="rounded-lg border border-white/15 bg-[#090910] px-3 py-2 text-white" />
                </div>
                <div className="flex flex-wrap gap-2">
                  <input value={vDesc} onChange={(e) => setVDesc(e.target.value)} placeholder="Short description (optional)" className="flex-1 min-w-[200px] rounded-lg border border-white/15 bg-[#090910] px-3 py-2 text-white" />
                  <button type="submit" className="rounded-lg bg-purple-600 px-4 py-2 font-bold text-white cursor-pointer">
                    <Send className="w-3.5 h-3.5 inline mr-1" /> Publish Video
                  </button>
                </div>
              </form>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {videos.map((v) => {
                const embed = toSafeEmbedUrl(v.videoUrl);
                return (
                  <div key={v.id} className="rounded-2xl border border-white/10 bg-[#101220] p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="rounded bg-purple-500/20 px-2 py-0.5 text-[10px] font-bold uppercase text-purple-200">{v.postedByRole} · {v.game}</span>
                        <h3 className="text-sm font-extrabold text-white mt-1">{v.title}</h3>
                      </div>
                      {isStaff && (
                        <button type="button" onClick={() => void deleteDoc(doc(db, 'socialVideos', v.id))} className="text-red-400 cursor-pointer"><Trash2 className="w-4 h-4" /></button>
                      )}
                    </div>
                    {embed ? (
                      <iframe src={embed} title={v.title} className="w-full aspect-video rounded-xl border border-white/10" allowFullScreen />
                    ) : (
                      <a href={v.videoUrl} target="_blank" rel="noopener noreferrer" className="block rounded-xl border border-sky-400/35 bg-sky-500/10 p-4 text-center text-sky-200 font-bold underline">
                        Open Official Video →
                      </a>
                    )}
                    {v.description && <p className="text-zinc-300">{v.description}</p>}
                    <div className="flex items-center justify-between gap-2 text-[10px] text-zinc-500">
                      <span>Posted by {v.postedByName} · {formatDateTime(v.createdAt)}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setQrPayload({
                            kind: 'video',
                            title: v.title,
                            subtitle: `Official ${v.game || 'NAMO ORG'} Video`,
                            rawUrl: v.videoUrl,
                            uniqueKey: v.id,
                          })
                        }
                        className="inline-flex items-center gap-1 rounded border border-purple-400/40 bg-purple-500/15 px-2 py-0.5 font-bold text-purple-200 cursor-pointer"
                      >
                        <QrCode className="w-3 h-3" /> QR
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Low-MB Post-Match Dispute Proof Upload */}
          <div className="space-y-3 border-t border-white/10 pt-5">
            <h2 className="text-base font-extrabold text-white flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-amber-300" /> Post-Match Dispute Proofs (Auto-Compressed Low-MB)
            </h2>
            <form onSubmit={handleSubmitDispute} className="rounded-xl border border-amber-400/30 bg-[#12101a] p-4 space-y-2.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input required value={dEventTitle} onChange={(e) => setDEventTitle(e.target.value)} placeholder="Tournament / Scrim name" className="rounded-lg border border-white/15 bg-[#090910] px-3 py-2 text-white" />
                <input value={dMatchInfo} onChange={(e) => setDMatchInfo(e.target.value)} placeholder="Lobby / Round / Slot #" className="rounded-lg border border-white/15 bg-[#090910] px-3 py-2 text-white" />
              </div>
              <textarea required rows={2} value={dDesc} onChange={(e) => setDDesc(e.target.value)} placeholder="Describe the issue (e.g. teaming, hacker, wrong result)..." className="w-full rounded-lg border border-white/15 bg-[#090910] px-3 py-2 text-white" />
              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-zinc-200 cursor-pointer hover:border-amber-400">
                  <Upload className="w-3.5 h-3.5 text-amber-300" />
                  <span>{dScreenshot ? `Screenshot Ready (${dSizeKb} KB)` : 'Upload Screenshot (Auto KB Compress)'}</span>
                  <input type="file" accept="image/*" onChange={(e) => void handleDisputeImage(e)} className="hidden" />
                </label>
                <input value={dVideoUrl} onChange={(e) => setDVideoUrl(e.target.value)} placeholder="Optional clip link (https://...)" className="flex-1 min-w-[180px] rounded-lg border border-white/15 bg-[#090910] px-3 py-2 text-white" />
                <button type="submit" className="rounded-lg bg-amber-500 px-4 py-2 font-extrabold text-slate-950 cursor-pointer">Submit Proof</button>
              </div>
            </form>

            {disputes.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {disputes.map((d) => {
                  const isResult = d.submissionType === 'match_result';
                  return (
                  <div key={d.id} className={`rounded-xl border bg-[#101220] p-4 space-y-2 ${isResult ? 'border-emerald-400/35' : 'border-white/10'}`}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className={`rounded px-1.5 py-0.5 text-[9px] font-black uppercase ${isResult ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40' : 'bg-amber-500/20 text-amber-200'}`}>
                          {isResult ? 'Point Table Result' : 'Dispute Proof'}
                        </span>
                        <span className="font-bold text-white">{d.eventTitle} {d.matchInfo ? `· ${d.matchInfo}` : ''}</span>
                      </div>
                      <span className="uppercase text-[10px] font-bold text-amber-300">{d.status}</span>
                    </div>
                    {d.teamName && (
                      <div className="text-[11px] font-extrabold text-sky-300">Team: {d.teamName}</div>
                    )}
                    {d.memberTags && d.memberTags.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {d.memberTags.map((m, idx) => (
                          <span key={idx} className="rounded bg-white/5 border border-white/10 px-2 py-0.5 text-[10px] text-zinc-200">
                            {m.name || 'Player'} <span className="font-mono text-amber-300">({m.uid || 'N/A'})</span> {m.tag ? <span className="text-purple-300">{m.tag}</span> : ''}
                          </span>
                        ))}
                      </div>
                    )}
                    <p className="text-zinc-300">{d.description}</p>
                    {d.screenshotDataUrl && (
                      <img src={d.screenshotDataUrl} alt={isResult ? 'Point table result' : 'Dispute proof'} className="w-full max-h-48 object-contain rounded-lg border border-white/10 bg-black" />
                    )}
                    {d.videoLinkUrl && (
                      <a href={d.videoLinkUrl} target="_blank" rel="noopener noreferrer" className="text-sky-300 underline block">Open Clip Proof</a>
                    )}
                    <div className="text-[10px] text-zinc-500">By {d.submittedByName} · {formatDateTime(d.createdAt)}</div>
                    {isStaff && (
                      <div className="flex gap-1.5">
                        <button type="button" onClick={() => void updateDoc(doc(db, 'disputeProofs', d.id), { status: 'resolved', updatedAt: new Date().toISOString() })} className="rounded bg-emerald-600 px-2.5 py-1 text-[10px] font-bold text-white cursor-pointer">Resolve</button>
                        <button type="button" onClick={() => void updateDoc(doc(db, 'disputeProofs', d.id), { status: 'dismissed', updatedAt: new Date().toISOString() })} className="rounded bg-white/10 px-2.5 py-1 text-[10px] text-zinc-200 cursor-pointer">Dismiss</button>
                      </div>
                    )}
                  </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      <QuickMessagePlayerModal target={dmTarget} onClose={() => setDmTarget(null)} />
      <QrShareModal payload={qrPayload} onClose={() => setQrPayload(null)} />
    </div>
  );
};
