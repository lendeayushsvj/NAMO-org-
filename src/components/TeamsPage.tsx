import React, { useState } from 'react';
import { doc, setDoc, updateDoc } from 'firebase/firestore';
import { Bot, CheckCircle2, Crown, Layers, ShieldAlert, Upload, Users } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  clampStr,
  compressImageToDataUrl,
  generateRegistrationCode,
  makeSafeId,
} from '../lib/validation';
import { PremiumBadge } from './PremiumBadge';
import { SvgLayerStudio } from './SvgLayerStudio';
import type { EsportsEvent, PlayerEntry, Registration, Team } from '../types';

interface TeamsPageProps {
  teams: Team[];
  events: EsportsEvent[];
  myRegistrations: Registration[];
  preselectedEvent: EsportsEvent | null;
  onClearPreselectedEvent: () => void;
  onDataChanged: () => void;
}

const emptyPlayer = (): PlayerEntry => ({ name: '', ign: '', inGameId: '' });

export const TeamsPage: React.FC<TeamsPageProps> = ({
  teams,
  events,
  myRegistrations,
  preselectedEvent,
  onClearPreselectedEvent,
  onDataChanged,
}) => {
  const { user, profile, automationConfig, openAuthModal } = useAuth();
  const [tab, setTab] = useState<'register' | 'my' | 'all'>(preselectedEvent ? 'register' : 'my');
  const [studioOpen, setStudioOpen] = useState(false);

  // Team Form State
  const [teamName, setTeamName] = useState('');
  const [tag, setTag] = useState('');
  const [logoUrl, setLogoUrl] = useState('');
  const [captainName, setCaptainName] = useState(profile?.displayName || '');
  const [teamAdminEmail, setTeamAdminEmail] = useState(user?.email || '');
  const [teamWhatsapp, setTeamWhatsapp] = useState('');
  const [game, setGame] = useState('Free Fire MAX');
  const [description, setDescription] = useState('');
  const [selectedEventId, setSelectedEventId] = useState(preselectedEvent?.id || '');
  const [existingTeamId, setExistingTeamId] = useState('');
  const [agreedTerms, setAgreedTerms] = useState(false);
  const [players, setPlayers] = useState<[PlayerEntry, PlayerEntry, PlayerEntry, PlayerEntry]>([
    emptyPlayer(),
    emptyPlayer(),
    emptyPlayer(),
    emptyPlayer(),
  ]);
  const [includeSub, setIncludeSub] = useState(false);
  const [sub, setSub] = useState<PlayerEntry>(emptyPlayer());

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  React.useEffect(() => {
    if (preselectedEvent) {
      setSelectedEventId(preselectedEvent.id);
      setTab('register');
    }
  }, [preselectedEvent]);

  React.useEffect(() => {
    if (profile?.displayName && !captainName) setCaptainName(profile.displayName);
    if (user?.email && !teamAdminEmail) setTeamAdminEmail(user.email);
  }, [profile?.displayName, user?.email, captainName, teamAdminEmail]);

  const myTeams = teams.filter((t) => user && t.captainUid === user.uid);
  const isPremium = Boolean(profile?.isPremium);
  const openEvents = events.filter((e) => e.status === 'open');
  const selectedEv = events.find((e) => e.id === selectedEventId) || null;
  const selectedEvRemaining = selectedEv ? Math.max(0, selectedEv.totalSlots - selectedEv.filledSlots) : 0;
  const autoBookActive = Boolean(
    selectedEv &&
      automationConfig.autoRegisterBotEnabled &&
      selectedEv.autoBookEnabled !== false &&
      selectedEvRemaining > 0
  );
  const needsPriorityAgreement = Boolean(selectedEv && selectedEvRemaining === 0 && isPremium);
  const blockedFullNonPremium = Boolean(selectedEv && selectedEvRemaining === 0 && !isPremium);

  const updatePlayer = (index: 0 | 1 | 2 | 3, field: keyof PlayerEntry, value: string) => {
    setPlayers((prev) => {
      const next = [...prev] as [PlayerEntry, PlayerEntry, PlayerEntry, PlayerEntry];
      next[index] = { ...next[index], [field]: value };
      return next;
    });
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    try {
      const compressed = await compressImageToDataUrl(file, 320, 110000);
      setLogoUrl(compressed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Logo upload failed.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');

    if (!user) {
      openAuthModal();
      return;
    }
    if (!user.emailVerified) {
      setError('Please verify your email address before registering a team.');
      return;
    }
    if (profile?.isBanned) {
      setError('Your account is currently banned from registering teams.');
      return;
    }

    // If registering an existing squad into an event
    if (existingTeamId && selectedEventId) {
      const team = myTeams.find((t) => t.id === existingTeamId);
      const ev = events.find((x) => x.id === selectedEventId);
      if (!team || !ev) {
        setError('Please choose a valid team and event.');
        return;
      }
      if (team.isBanned) {
        setError('This squad is banned from tournament registration.');
        return;
      }
      const regDocId = `${ev.id}_${team.id}`;
      if (myRegistrations.some((r) => r.id === regDocId)) {
        setError('This squad is already registered for the selected event.');
        return;
      }
      const evRemaining = Math.max(0, ev.totalSlots - ev.filledSlots);
      const isPriorityReq = evRemaining === 0 && isPremium;
      if (evRemaining === 0 && !isPremium) {
        setError('All slots are currently full. NAMO Premium members can request a priority slot.');
        return;
      }
      if (isPriorityReq && !agreedTerms) {
        setError('Please check the Priority Slot Agreement box to proceed with your Premium priority request.');
        return;
      }

      const willAutoBook =
        automationConfig.autoRegisterBotEnabled && ev.autoBookEnabled !== false && evRemaining > 0;
      const reservedSlot = evRemaining > 0 ? ev.filledSlots + 1 : undefined;

      setBusy(true);
      try {
        const now = new Date().toISOString();
        const regCode = generateRegistrationCode(ev.game);
        await setDoc(doc(db, 'registrations', regDocId), {
          registrationCode: regCode,
          eventId: ev.id,
          eventTitle: ev.title,
          eventType: ev.eventType,
          teamId: team.id,
          teamName: team.teamName,
          teamLogoUrl: team.logoUrl || '',
          captainUid: user.uid,
          captainName: team.captainName,
          players: team.players,
          substitute: team.substitute || null,
          status: 'pending',
          ...(reservedSlot ? { slotNumber: reservedSlot } : {}),
          autoBookRequested: willAutoBook,
          isPremiumMember: isPremium,
          priorityRequested: isPriorityReq,
          agreedTerms: Boolean(agreedTerms),
          createdAt: now,
          updatedAt: now,
        });
        setSuccessMsg(
          isPriorityReq
            ? `Premium Priority Slot Request submitted! Code: ${regCode} (Verified NAMO Premium Family — awaiting Founder Admin slot allocation).`
            : willAutoBook && reservedSlot
              ? `Auto-Book Bot Reserved Slot #${reservedSlot}! Registration ID: ${regCode} (Pending quick verification).`
              : `Registration submitted! Unique Registration ID: ${regCode} (Status: Pending verification).`
        );
        setAgreedTerms(false);
        onClearPreselectedEvent();
        onDataChanged();
        setTab('my');
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `registrations/${regDocId}`);
      } finally {
        setBusy(false);
      }
      return;
    }

    // Full new team validation
    if (!teamName.trim() || !captainName.trim() || !teamAdminEmail.trim() || !teamWhatsapp.trim()) {
      setError('Team name, captain name, team admin email, and WhatsApp number are required.');
      return;
    }
    for (let i = 0; i < 4; i++) {
      const p = players[i];
      if (!p.name.trim() || !p.ign.trim() || !p.inGameId.trim()) {
        setError(`Player ${i + 1} requires Name, IGN, and In-Game ID.`);
        return;
      }
    }
    if (includeSub && (!sub.name.trim() || !sub.ign.trim() || !sub.inGameId.trim())) {
      setError('Please complete all substitute fields or disable the optional substitute.');
      return;
    }
    if (blockedFullNonPremium) {
      setError('All slots for this event are full. Only NAMO Premium members can submit a priority slot request.');
      return;
    }
    if (needsPriorityAgreement && !agreedTerms) {
      setError('Please check the Priority Slot Agreement box to submit your Premium priority request.');
      return;
    }

    setBusy(true);
    const teamId = makeSafeId('team');
    const now = new Date().toISOString();
    const cleanPlayers = players.map((p) => ({
      name: clampStr(p.name, 60),
      ign: clampStr(p.ign, 40),
      inGameId: clampStr(p.inGameId, 40),
    }));
    const cleanSub = includeSub
      ? {
          name: clampStr(sub.name, 60),
          ign: clampStr(sub.ign, 40),
          inGameId: clampStr(sub.inGameId, 40),
        }
      : null;

    try {
      await setDoc(doc(db, 'teams', teamId), {
        teamName: clampStr(teamName, 60),
        tag: clampStr(tag, 10),
        logoUrl: logoUrl || '',
        captainUid: user.uid,
        captainName: clampStr(captainName, 80),
        game: clampStr(game, 60),
        description: clampStr(description, 500),
        players: cleanPlayers,
        substitute: cleanSub,
        isBanned: false,
        createdAt: now,
        updatedAt: now,
      });

      await setDoc(doc(db, 'teamPrivate', teamId), {
        teamId,
        captainUid: user.uid,
        teamAdminEmail: clampStr(teamAdminEmail, 160),
        teamWhatsapp: clampStr(teamWhatsapp, 24),
        updatedAt: now,
      });

      await updateDoc(doc(db, 'users', user.uid), {
        primaryTeamId: teamId,
        primaryTeamName: clampStr(teamName, 60),
        updatedAt: now,
      });

      let regCode = '';
      let regStatusMsg = '';
      if (selectedEventId) {
        const ev = events.find((x) => x.id === selectedEventId);
        if (ev) {
          const evRemaining = Math.max(0, ev.totalSlots - ev.filledSlots);
          const isPriorityReq = evRemaining === 0 && isPremium;
          const willAutoBook =
            automationConfig.autoRegisterBotEnabled && ev.autoBookEnabled !== false && evRemaining > 0;
          const reservedSlot = evRemaining > 0 ? ev.filledSlots + 1 : undefined;

          regCode = generateRegistrationCode(ev.game);
          const regDocId = `${ev.id}_${teamId}`;
          await setDoc(doc(db, 'registrations', regDocId), {
            registrationCode: regCode,
            eventId: ev.id,
            eventTitle: ev.title,
            eventType: ev.eventType,
            teamId,
            teamName: clampStr(teamName, 60),
            teamLogoUrl: logoUrl || '',
            captainUid: user.uid,
            captainName: clampStr(captainName, 80),
            players: cleanPlayers,
            substitute: cleanSub,
            status: 'pending',
            ...(reservedSlot ? { slotNumber: reservedSlot } : {}),
            autoBookRequested: willAutoBook,
            isPremiumMember: isPremium,
            priorityRequested: isPriorityReq,
            agreedTerms: Boolean(agreedTerms),
            createdAt: now,
            updatedAt: now,
          });
          regStatusMsg = isPriorityReq
            ? `Premium Priority Slot Request submitted! Code: ${regCode} (Awaiting Founder Admin slot confirmation).`
            : willAutoBook && reservedSlot
              ? `Auto-Book Bot Reserved Slot #${reservedSlot}! Registration ID: ${regCode} (Pending verification).`
              : `Squad saved & registered! Unique Registration ID: ${regCode} (Status: Pending verification).`;
        }
      }

      setSuccessMsg(
        regCode
          ? regStatusMsg
          : `Squad "${teamName}" saved successfully! You can now enter tournaments and scrims.`
      );
      setTeamName('');
      setTag('');
      setLogoUrl('');
      setDescription('');
      setAgreedTerms(false);
      setPlayers([emptyPlayer(), emptyPlayer(), emptyPlayer(), emptyPlayer()]);
      setSub(emptyPlayer());
      setIncludeSub(false);
      onClearPreselectedEvent();
      onDataChanged();
      setTab('my');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `teams/${teamId}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-8 pb-16">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-white/10 pb-6">
        <div>
          <h1 className="text-3xl font-bold text-white tracking-tight">Teams & Squad Registration</h1>
          <p className="mt-1.5 text-sm text-zinc-400">
            Create your Free Fire MAX squad, design a custom crest, and track registration approval.
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-lg bg-[#100f17] p-1 border border-white/10">
          {([
            { id: 'register', label: 'Register Squad' },
            { id: 'my', label: 'My Teams & Entries' },
            { id: 'all', label: 'All Squads' },
          ] as const).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`rounded-md px-3.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                tab === t.id ? 'bg-purple-600 text-white' : 'text-zinc-400 hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {successMsg && (
        <div className="flex items-start gap-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-emerald-100">
          <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
          <span>{successMsg}</span>
        </div>
      )}

      {tab === 'register' && (
        <form onSubmit={handleSubmit} className="space-y-8 rounded-xl border border-white/10 bg-[#100f17] p-6 sm:p-8">
          {!user && (
            <div className="rounded-lg border border-purple-500/30 bg-purple-500/10 p-4 flex flex-wrap items-center justify-between gap-3">
              <span className="text-sm text-purple-100">Sign in to register your squad and save registrations.</span>
              <button
                type="button"
                onClick={openAuthModal}
                className="rounded-lg bg-purple-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-purple-500 cursor-pointer"
              >
                Sign In
              </button>
            </div>
          )}

          {/* Event selection */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                Tournament / Scrim (Optional)
              </label>
              <select
                value={selectedEventId}
                onChange={(e) => setSelectedEventId(e.target.value)}
                className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3.5 py-2.5 text-sm text-white focus:border-purple-500 focus:outline-none"
              >
                <option value="">Create squad profile only</option>
                {openEvents.map((ev) => {
                  const openCount = Math.max(0, ev.totalSlots - ev.filledSlots);
                  return (
                    <option key={ev.id} value={ev.id}>
                      {ev.title} ({openCount > 0 ? `${openCount} open slots` : isPremium ? 'FULL — Priority Eligible' : 'FULL'})
                    </option>
                  );
                })}
              </select>
            </div>

            {myTeams.length > 0 && (
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                  Use Existing Saved Squad
                </label>
                <select
                  value={existingTeamId}
                  onChange={(e) => setExistingTeamId(e.target.value)}
                  className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3.5 py-2.5 text-sm text-white focus:border-purple-500 focus:outline-none"
                >
                  <option value="">Create a brand-new squad</option>
                  {myTeams.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.teamName} ({t.game})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* Auto-Registration Bot & Eligibility Checker */}
          {selectedEv && (
            <div
              className={`rounded-xl border p-4 space-y-3 text-xs ${
                isPremium
                  ? 'border-amber-400/40 bg-gradient-to-r from-amber-500/10 via-purple-950/30 to-[#09090d]'
                  : blockedFullNonPremium
                    ? 'border-red-500/35 bg-red-500/10'
                    : 'border-emerald-500/35 bg-emerald-500/10'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-semibold text-white">
                  {isPremium ? (
                    <Crown className="w-4 h-4 text-amber-300" />
                  ) : (
                    <Bot className="w-4 h-4 text-emerald-300" />
                  )}
                  <span>Auto-Registration Bot · Eligibility Check</span>
                </div>
                {user && (
                  <span className="inline-flex items-center gap-1.5 text-zinc-200">
                    @{profile?.username || user.displayName || 'player'}
                    {isPremium && <PremiumBadge compact />}
                  </span>
                )}
              </div>

              <div className="text-zinc-200 leading-relaxed">
                {isPremium ? (
                  <span className="text-amber-200 font-medium">
                    You are Eligible — NAMO Premium Family! Your verified Crown badge unlocks priority slot requests even when lobbies fill up.
                  </span>
                ) : blockedFullNonPremium ? (
                  <span className="text-red-200">
                    All {selectedEv.totalSlots} slots are currently filled. Upgrade to NAMO Premium (₹199/mo) to unlock priority slot requests from the Founder Admin.
                  </span>
                ) : (
                  <span className="text-emerald-200">
                    You are eligible to register for open slots ({selectedEvRemaining} remaining of {selectedEv.totalSlots}).
                  </span>
                )}
              </div>

              {autoBookActive && (
                <div className="rounded-lg border border-emerald-500/25 bg-black/30 px-3 py-2 text-emerald-200 flex items-center gap-2">
                  <Bot className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    Auto-Book Bot Ready: <strong className="text-white">Slot #{selectedEv.filledSlots + 1}</strong> will be reserved automatically on submit (pending quick verification).
                  </span>
                </div>
              )}

              {needsPriorityAgreement && (
                <label className="flex items-start gap-2.5 rounded-lg border border-amber-400/35 bg-black/35 p-3 cursor-pointer text-amber-100">
                  <input
                    type="checkbox"
                    checked={agreedTerms}
                    onChange={(e) => setAgreedTerms(e.target.checked)}
                    className="mt-0.5 accent-amber-400"
                  />
                  <span>
                    <strong>Priority Slot Agreement:</strong> I agree to NAMO ORG fair-play rules and understand that my verified Premium account is requesting a manual priority slot from the Founder Admin. Final slot allocation depends on event capacity.
                  </span>
                </label>
              )}
            </div>
          )}

          {!existingTeamId && (
            <>
              {/* Team Information */}
              <div className="space-y-4 border-t border-white/10 pt-6">
                <h2 className="text-base font-semibold text-white">Team Information</h2>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs text-zinc-400 mb-1">Team Name *</label>
                    <input
                      type="text"
                      required
                      value={teamName}
                      onChange={(e) => setTeamName(e.target.value)}
                      placeholder="Phantom Force"
                      className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3.5 py-2.5 text-sm text-white focus:border-purple-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-zinc-400 mb-1">Team Tag (max 6)</label>
                    <input
                      type="text"
                      maxLength={6}
                      value={tag}
                      onChange={(e) => setTag(e.target.value.toUpperCase())}
                      placeholder="PFX"
                      className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3.5 py-2.5 text-sm text-white focus:border-purple-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-zinc-400 mb-1">Game *</label>
                    <select
                      value={game}
                      onChange={(e) => setGame(e.target.value)}
                      className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3.5 py-2.5 text-sm text-white focus:border-purple-500 focus:outline-none"
                    >
                      <option value="Free Fire MAX">Free Fire MAX</option>
                      <option value="BGMI">BGMI (Coming Soon)</option>
                      <option value="COD Mobile">COD Mobile (Coming Soon)</option>
                      <option value="Valorant">Valorant (Coming Soon)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-zinc-400 mb-1">Captain Name *</label>
                    <input
                      type="text"
                      required
                      value={captainName}
                      onChange={(e) => setCaptainName(e.target.value)}
                      placeholder="Rohan Verma"
                      className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3.5 py-2.5 text-sm text-white focus:border-purple-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-zinc-400 mb-1">Team Admin Email *</label>
                    <input
                      type="email"
                      required
                      value={teamAdminEmail}
                      onChange={(e) => setTeamAdminEmail(e.target.value)}
                      placeholder="captain@example.com"
                      className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3.5 py-2.5 text-sm text-white focus:border-purple-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-zinc-400 mb-1">Team WhatsApp Number *</label>
                    <input
                      type="tel"
                      required
                      value={teamWhatsapp}
                      onChange={(e) => setTeamWhatsapp(e.target.value)}
                      placeholder="+91 98XXXXXXXX"
                      className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3.5 py-2.5 text-sm text-white focus:border-purple-500 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Team Description</label>
                  <textarea
                    rows={2}
                    maxLength={500}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Aggressive rush squad competing in nightly T3 scrims."
                    className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3.5 py-2.5 text-sm text-white focus:border-purple-500 focus:outline-none"
                  />
                </div>

                {/* Team Logo Upload or Crest Layer Studio */}
                <div className="flex flex-wrap items-center gap-4 pt-2">
                  <div className="h-16 w-16 rounded-xl border border-white/10 bg-[#09090d] overflow-hidden flex items-center justify-center shrink-0">
                    {logoUrl ? (
                      <img src={logoUrl} alt="Team logo preview" className="h-full w-full object-cover" />
                    ) : (
                      <Users className="w-6 h-6 text-zinc-600" />
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <label className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-medium text-white hover:bg-white/10 transition-colors cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      Upload Logo
                      <input type="file" accept="image/*" onChange={handleLogoUpload} className="hidden" />
                    </label>
                    <button
                      type="button"
                      onClick={() => setStudioOpen(true)}
                      className="inline-flex items-center gap-2 rounded-lg border border-purple-500/35 bg-purple-500/10 px-3.5 py-2 text-xs font-medium text-purple-200 hover:bg-purple-500/20 transition-colors cursor-pointer"
                    >
                      <Layers className="w-3.5 h-3.5" />
                      Open Editable Layer Studio
                    </button>
                  </div>
                </div>
              </div>

              {/* 4 Main Squad Players */}
              <div className="space-y-4 border-t border-white/10 pt-6">
                <div>
                  <h2 className="text-base font-semibold text-white">Main Squad Roster (4 Players Required)</h2>
                  <p className="text-xs text-zinc-400">
                    Registration cannot be submitted without full player names, IGNs, and In-Game IDs.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {([0, 1, 2, 3] as const).map((idx) => (
                    <div key={idx} className="rounded-lg border border-white/10 bg-[#09090d] p-4 space-y-3">
                      <div className="text-xs font-semibold text-purple-300">
                        Player {idx + 1} {idx === 0 ? '(IGL / Captain)' : ''}
                      </div>
                      <input
                        type="text"
                        required
                        placeholder="Full Name *"
                        value={players[idx].name}
                        onChange={(e) => updatePlayer(idx, 'name', e.target.value)}
                        className="w-full rounded-lg border border-white/10 bg-[#100f17] px-3 py-2 text-sm text-white focus:border-purple-500 focus:outline-none"
                      />
                      <div className="grid grid-cols-2 gap-2.5">
                        <input
                          type="text"
                          required
                          placeholder="IGN *"
                          value={players[idx].ign}
                          onChange={(e) => updatePlayer(idx, 'ign', e.target.value)}
                          className="w-full rounded-lg border border-white/10 bg-[#100f17] px-3 py-2 text-sm text-white focus:border-purple-500 focus:outline-none"
                        />
                        <input
                          type="text"
                          required
                          placeholder="In-Game ID *"
                          value={players[idx].inGameId}
                          onChange={(e) => updatePlayer(idx, 'inGameId', e.target.value)}
                          className="w-full rounded-lg border border-white/10 bg-[#100f17] px-3 py-2 text-sm font-mono text-white focus:border-purple-500 focus:outline-none"
                        />
                      </div>
                    </div>
                  ))}
                </div>

                {/* Optional Substitute */}
                <div className="pt-2">
                  <label className="inline-flex items-center gap-2 text-sm text-zinc-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={includeSub}
                      onChange={(e) => setIncludeSub(e.target.checked)}
                      className="rounded border-white/20 bg-[#09090d] accent-purple-600"
                    />
                    Add optional substitute player (Player 5)
                  </label>
                  {includeSub && (
                    <div className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-lg border border-white/10 bg-[#09090d] p-4">
                      <input
                        type="text"
                        placeholder="Substitute Full Name"
                        value={sub.name}
                        onChange={(e) => setSub({ ...sub, name: e.target.value })}
                        className="rounded-lg border border-white/10 bg-[#100f17] px-3 py-2 text-sm text-white focus:border-purple-500 focus:outline-none"
                      />
                      <input
                        type="text"
                        placeholder="Substitute IGN"
                        value={sub.ign}
                        onChange={(e) => setSub({ ...sub, ign: e.target.value })}
                        className="rounded-lg border border-white/10 bg-[#100f17] px-3 py-2 text-sm text-white focus:border-purple-500 focus:outline-none"
                      />
                      <input
                        type="text"
                        placeholder="Substitute UID"
                        value={sub.inGameId}
                        onChange={(e) => setSub({ ...sub, inGameId: e.target.value })}
                        className="rounded-lg border border-white/10 bg-[#100f17] px-3 py-2 text-sm font-mono text-white focus:border-purple-500 focus:outline-none"
                      />
                    </div>
                  )}
                </div>
              </div>
            </>
          )}

          {error && (
            <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3.5 text-xs text-red-200">
              {error}
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={busy}
              className="rounded-lg bg-purple-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-purple-500 disabled:opacity-50 transition-colors cursor-pointer"
            >
              {busy ? 'Submitting...' : existingTeamId ? 'Submit Event Registration' : 'Save & Register Squad'}
            </button>
          </div>
        </form>
      )}

      {tab === 'my' && (
        <div className="space-y-8">
          <section>
            <h2 className="text-lg font-semibold text-white mb-4">My Squads</h2>
            {!user ? (
              <div className="rounded-xl border border-white/10 bg-[#100f17] p-8 text-center text-sm text-zinc-400">
                Sign in to manage your registered squads.
              </div>
            ) : myTeams.length === 0 ? (
              <div className="rounded-xl border border-white/10 bg-[#100f17] p-8 text-center">
                <p className="text-sm text-zinc-400">You have not created a squad yet.</p>
                <button
                  type="button"
                  onClick={() => setTab('register')}
                  className="mt-4 rounded-lg bg-purple-600 px-4 py-2 text-xs font-semibold text-white hover:bg-purple-500 cursor-pointer"
                >
                  Create Your First Squad
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {myTeams.map((t) => (
                  <div key={t.id} className="rounded-xl border border-white/10 bg-[#100f17] p-5 space-y-4">
                    <div className="flex items-center gap-3.5">
                      <div className="h-12 w-12 rounded-xl border border-white/10 bg-[#09090d] overflow-hidden flex items-center justify-center shrink-0">
                        {t.logoUrl ? (
                          <img src={t.logoUrl} alt={t.teamName} className="h-full w-full object-cover" />
                        ) : (
                          <Users className="w-5 h-5 text-zinc-500" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="font-semibold text-white truncate">
                          {t.teamName} {t.tag ? <span className="text-purple-300 text-xs">[{t.tag}]</span> : null}
                        </div>
                        <div className="text-xs text-zinc-400 flex items-center gap-1.5 flex-wrap">
                          <span>{t.game} · Capt. {t.captainName}</span>
                          {isPremium && <PremiumBadge compact />}
                        </div>
                      </div>
                      {t.isBanned && (
                        <span className="ml-auto inline-flex items-center gap-1 text-xs font-medium text-red-400">
                          <ShieldAlert className="w-3.5 h-3.5" />
                          Banned
                        </span>
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      {t.players.map((p, i) => (
                        <div key={i} className="rounded-lg bg-[#09090d] px-3 py-2 border border-white/5">
                          <div className="text-white font-medium truncate">{p.ign}</div>
                          <div className="font-mono text-zinc-500 truncate">{p.inGameId}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section>
            <h2 className="text-lg font-semibold text-white mb-4">My Registration History</h2>
            {myRegistrations.length === 0 ? (
              <div className="rounded-xl border border-white/10 bg-[#100f17] p-8 text-center text-sm text-zinc-400">
                No tournament or scrim registrations yet.
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-white/10 bg-[#100f17]">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-white/10 text-left text-xs text-zinc-400">
                      <th className="px-4 py-3 font-medium">Reg ID</th>
                      <th className="px-4 py-3 font-medium">Event</th>
                      <th className="px-4 py-3 font-medium">Squad</th>
                      <th className="px-4 py-3 font-medium">Status</th>
                      <th className="px-4 py-3 font-medium text-right">Slot</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {myRegistrations.map((r) => (
                      <tr key={r.id}>
                        <td className="px-4 py-3 font-mono text-xs text-purple-300">{r.registrationCode}</td>
                        <td className="px-4 py-3 text-white">{r.eventTitle}</td>
                        <td className="px-4 py-3 text-zinc-300">{r.teamName}</td>
                        <td className="px-4 py-3 capitalize font-medium">
                          <span className="inline-flex items-center gap-1.5 flex-wrap">
                            <span
                              className={
                                r.status === 'approved'
                                  ? 'text-emerald-400'
                                  : r.status === 'rejected'
                                  ? 'text-red-400'
                                  : r.status === 'waitlisted'
                                  ? 'text-amber-400'
                                  : 'text-zinc-300'
                              }
                            >
                              {r.status}
                            </span>
                            {r.priorityRequested && <PremiumBadge label="PRIORITY" />}
                            {r.autoBookRequested && !r.priorityRequested && (
                              <span className="rounded bg-emerald-500/15 border border-emerald-500/30 px-1.5 py-0.5 text-[10px] text-emerald-300 uppercase">
                                Auto
                              </span>
                            )}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-zinc-300">
                          {r.slotNumber ? `#${r.slotNumber}` : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {tab === 'all' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {teams.length === 0 ? (
            <div className="col-span-full rounded-xl border border-white/10 bg-[#100f17] p-10 text-center text-sm text-zinc-400">
              No squads registered on NAMO ORG yet.
            </div>
          ) : (
            teams.map((t) => (
              <div key={t.id} className="rounded-xl border border-white/10 bg-[#100f17] p-5">
                <div className="flex items-center gap-3">
                  <div className="h-11 w-11 rounded-lg border border-white/10 bg-[#09090d] overflow-hidden flex items-center justify-center shrink-0">
                    {t.logoUrl ? (
                      <img src={t.logoUrl} alt={t.teamName} className="h-full w-full object-cover" />
                    ) : (
                      <Users className="w-5 h-5 text-zinc-500" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="font-semibold text-white truncate">{t.teamName}</div>
                    <div className="text-xs text-zinc-400">{t.game} · Capt. {t.captainName}</div>
                  </div>
                </div>
                {t.description && <p className="mt-3 text-xs text-zinc-400 line-clamp-2">{t.description}</p>}
              </div>
            ))
          )}
        </div>
      )}

      {studioOpen && (
        <SvgLayerStudio
          initialTeamName={teamName || 'NAMO SQUAD'}
          initialTag={tag || 'NM'}
          onSaveLogo={(svgUrl) => setLogoUrl(svgUrl)}
          onClose={() => setStudioOpen(false)}
        />
      )}
    </div>
  );
};
