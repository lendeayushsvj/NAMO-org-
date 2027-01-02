import React, { useEffect, useMemo, useState } from 'react';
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
  Activity,
  Archive,
  CheckCircle2,
  Clock,
  Filter,
  KeyRound,
  MessageSquare,
  Shield,
  Trash2,
  Users,
  Wrench,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { db } from '../lib/firebase';
import { maskPublicDisplayName } from '../lib/privacy';
import { logAdminAction, pushNotification } from '../lib/firestoreService';
import { DEFAULT_MAINTENANCE_CONFIG, ROLE_CATALOG } from '../lib/siteDefaults';
import { clampStr, formatDateTime, makeSafeId } from '../lib/validation';
import { QuickMessagePlayerModal, type QuickDmTarget } from './QuickMessagePlayerModal';
import type {
  ActivityLog,
  ArchivedEventRecord,
  EsportsEvent,
  IdpRecord,
  MaintenanceConfig,
  MaintenanceModuleKey,
  Team,
  UserPrivate,
  UserProfile,
  UserRoleKey,
} from '../types';

export type OpsSection = 'idp' | 'analytics' | 'roles' | 'maintenance' | 'archiveLogs';

interface AdminNamo2OpsProps {
  section: OpsSection;
  events: EsportsEvent[];
  teams: Team[];
  usersList: UserProfile[];
  activityLogs: ActivityLog[];
  onOpenProfile?: (uid: string) => void;
  onRefreshUsers?: () => void;
}

const MAINT_MODULES: { key: MaintenanceModuleKey; label: string; desc: string }[] = [
  { key: 'site', label: 'Entire Website', desc: 'Pause the whole public platform (admins can still preview).' },
  { key: 'tournaments', label: 'Tournaments', desc: 'Pause tournament listings & details only.' },
  { key: 'scrims', label: 'Scrims Arena', desc: 'Pause daily/weekly scrims only.' },
  { key: 'chat', label: 'World Chat & DMs', desc: 'Pause community messaging while keeping events live.' },
  { key: 'premium', label: 'Premium System', desc: 'Pause premium purchases/redemptions during price updates.' },
  { key: 'registration', label: 'Registration', desc: 'Pause new squad registrations.' },
  { key: 'booking', label: 'Slot Booking', desc: 'Pause slot booking requests.' },
  { key: 'coaching', label: 'Coaching Channels', desc: 'Pause training schedules & coaching posts.' },
  { key: 'updates', label: 'Update Center', desc: 'Pause public announcements feed.' },
];

export const AdminNamo2Ops: React.FC<AdminNamo2OpsProps> = ({
  section,
  events,
  teams,
  usersList,
  activityLogs,
  onOpenProfile,
  onRefreshUsers,
}) => {
  const { user, isAdmin, maintenanceConfig } = useAuth();
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [dmTarget, setDmTarget] = useState<QuickDmTarget | null>(null);

  // IDP state
  const [idps, setIdps] = useState<IdpRecord[]>([]);
  const [idpTargetType, setIdpTargetType] = useState<IdpRecord['targetType']>('tournament');
  const [idpTargetId, setIdpTargetId] = useState('');
  const [idpTargetName, setIdpTargetName] = useState('');
  const [idpEventId, setIdpEventId] = useState('');
  const [idpRoomId, setIdpRoomId] = useState('');
  const [idpPass, setIdpPass] = useState('');
  const [idpMap, setIdpMap] = useState('Bermuda');
  const [idpNotes, setIdpNotes] = useState('');

  // Analytics private email map (admin only)
  const [privEmails, setPrivEmails] = useState<Record<string, string>>({});
  const [sessionCount, setSessionCount] = useState(0);
  const [analyticsSearch, setAnalyticsSearch] = useState('');

  // Role manager state
  const [selectedUid, setSelectedUid] = useState('');
  const [roleDraft, setRoleDraft] = useState<UserRoleKey[]>([]);
  const [canTagDraft, setCanTagDraft] = useState(false);

  // Maintenance state
  const [maintDraft, setMaintDraft] = useState<MaintenanceConfig>(maintenanceConfig || DEFAULT_MAINTENANCE_CONFIG);

  // Archive & Log filter state
  const [archivedEvents, setArchivedEvents] = useState<ArchivedEventRecord[]>([]);
  const [logFilter, setLogFilter] = useState('');
  const [logModuleFilter, setLogModuleFilter] = useState('All');

  useEffect(() => {
    setMaintDraft({
      ...DEFAULT_MAINTENANCE_CONFIG,
      ...maintenanceConfig,
      modules: { ...DEFAULT_MAINTENANCE_CONFIG.modules, ...(maintenanceConfig?.modules || {}) },
    });
  }, [maintenanceConfig]);

  useEffect(() => {
    if (!isAdmin) return;
    if (section === 'idp') {
      void getDocs(query(collection(db, 'idpRecords'), orderBy('createdAt', 'desc'), limit(80)))
        .then((s) => setIdps(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<IdpRecord, 'id'>) }))))
        .catch(() => undefined);
    }
    if (section === 'analytics') {
      void getDocs(query(collection(db, 'usersPrivate'), limit(150)))
        .then((s) => {
          const map: Record<string, string> = {};
          s.docs.forEach((d) => {
            const data = d.data() as UserPrivate;
            map[d.id] = data.email;
          });
          setPrivEmails(map);
        })
        .catch(() => undefined);
      void getDocs(query(collection(db, 'userSessions'), limit(200)))
        .then((s) => setSessionCount(s.size))
        .catch(() => undefined);
    }
    if (section === 'archiveLogs') {
      void getDocs(query(collection(db, 'archivedEvents'), orderBy('archivedAt', 'desc'), limit(80)))
        .then((s) => setArchivedEvents(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ArchivedEventRecord, 'id'>) }))))
        .catch(() => undefined);
    }
  }, [section, isAdmin]);

  const analyticsStats = useMemo(() => {
    const now = Date.now();
    const h12 = now - 12 * 3600 * 1000;
    const h24 = now - 24 * 3600 * 1000;
    const d7 = now - 7 * 24 * 3600 * 1000;
    const d30 = now - 30 * 24 * 3600 * 1000;
    let active12h = 0;
    let active24h = 0;
    let active7d = 0;
    let active30d = 0;
    let totalMinutes = 0;
    let totalLogins = 0;

    usersList.forEach((u) => {
      const ts = u.lastActiveAt || u.lastLoginAt || u.updatedAt || '';
      const ms = ts ? new Date(ts).getTime() : 0;
      if (ms >= h12) active12h += 1;
      if (ms >= h24) active24h += 1;
      if (ms >= d7) active7d += 1;
      if (ms >= d30) active30d += 1;
      totalMinutes += u.totalOnlineMinutes || 0;
      totalLogins += u.loginCount || 0;
    });

    const total = usersList.length;
    const dauPct = total > 0 ? Math.round((active24h / total) * 100) : 0;
    return { total, active12h, active24h, active7d, active30d, dauPct, totalMinutes, totalLogins };
  }, [usersList]);

  const flash = (text: string, isErr = false) => {
    if (isErr) {
      setErr(text);
      setMsg('');
    } else {
      setMsg(text);
      setErr('');
    }
  };

  const handleAssignIdp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !idpRoomId.trim()) return;
    setBusy(true);
    try {
      const id = makeSafeId('idp');
      const now = new Date().toISOString();
      const chosenEv = events.find((ev) => ev.id === idpEventId);
      let resolvedName = idpTargetName.trim();
      if (!resolvedName && idpTargetType === 'tournament' && chosenEv) resolvedName = chosenEv.title;
      if (!resolvedName && idpTargetType === 'scrim' && chosenEv) resolvedName = chosenEv.title;
      if (!resolvedName && idpTargetType === 'team') {
        resolvedName = teams.find((t) => t.id === idpTargetId)?.teamName || 'Selected Team';
      }
      if (!resolvedName && idpTargetType === 'player') {
        resolvedName = usersList.find((u) => u.uid === idpTargetId)?.displayName || 'Selected Player';
      }
      if (!resolvedName) resolvedName = `${idpTargetType.toUpperCase()} Lobby`;

      const rec: Omit<IdpRecord, 'id'> = {
        targetType: idpTargetType,
        targetId: idpTargetId || undefined,
        targetName: clampStr(resolvedName, 120),
        eventId: chosenEv?.id || undefined,
        eventTitle: chosenEv?.title || undefined,
        roomId: clampStr(idpRoomId, 80),
        password: clampStr(idpPass, 80),
        mapName: clampStr(idpMap, 60),
        notes: clampStr(idpNotes, 400),
        status: 'pending',
        assignedBy: user.email || 'Admin',
        createdAt: now,
        updatedAt: now,
      };
      await setDoc(doc(db, 'idpRecords', id), rec);
      setIdps((prev) => [{ id, ...rec }, ...prev]);

      await pushNotification({
        title: `IDP Assigned: ${rec.targetName}`,
        message: `Room ID & Password ready for ${rec.eventTitle || rec.targetName} (${rec.mapName || 'Custom'}).`,
        category: 'lobby',
        targetAudience: idpTargetType === 'player' && idpTargetId ? 'user' : idpTargetType === 'team' && idpTargetId ? 'team' : 'all',
        targetId: idpTargetId || undefined,
        createdBy: user.email || 'Admin',
      });
      await logAdminAction({
        action: 'Assign IDP',
        module: 'IDP',
        targetId: id,
        targetLabel: rec.targetName,
        details: `Assigned Room ${rec.roomId} to ${idpTargetType}: ${rec.targetName}.`,
        adminEmail: user.email,
      });

      setIdpRoomId('');
      setIdpPass('');
      setIdpNotes('');
      flash('IDP assigned and notification sent.');
    } catch (error) {
      flash(error instanceof Error ? error.message : 'Failed to assign IDP.', true);
    } finally {
      setBusy(false);
    }
  };

  const handleToggleIdpStatus = async (rec: IdpRecord) => {
    const nextStatus = rec.status === 'pending' ? 'completed' : 'pending';
    const updatedAt = new Date().toISOString();
    try {
      await updateDoc(doc(db, 'idpRecords', rec.id), { status: nextStatus, updatedAt });
      setIdps((prev) => prev.map((i) => (i.id === rec.id ? { ...i, status: nextStatus, updatedAt } : i)));
      flash(`IDP marked ${nextStatus}.`);
    } catch (error) {
      flash(error instanceof Error ? error.message : 'Update failed.', true);
    }
  };

  const handleDeleteIdp = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'idpRecords', id));
      setIdps((prev) => prev.filter((i) => i.id !== id));
      flash('IDP record removed.');
    } catch (error) {
      flash(error instanceof Error ? error.message : 'Delete failed.', true);
    }
  };

  const handleSelectRoleUser = (uid: string) => {
    setSelectedUid(uid);
    const u = usersList.find((x) => x.uid === uid);
    setRoleDraft(u?.roles?.length ? u.roles : ['player']);
    setCanTagDraft(Boolean(u?.canTagUsers));
  };

  const handleSaveRoles = async () => {
    if (!selectedUid || !user) return;
    setBusy(true);
    try {
      const uniqueRoles = Array.from(new Set(roleDraft));
      const now = new Date().toISOString();
      await updateDoc(doc(db, 'users', selectedUid), {
        roles: uniqueRoles.length > 0 ? uniqueRoles : ['player'],
        canTagUsers: canTagDraft,
        updatedAt: now,
      });
      const targetUser = usersList.find((x) => x.uid === selectedUid);
      await logAdminAction({
        action: 'Update Multi-Roles',
        module: 'Roles',
        targetId: selectedUid,
        targetLabel: targetUser?.displayName || selectedUid,
        details: `Assigned roles: ${uniqueRoles.join(', ')}. Hidden/Tag perm: ${canTagDraft}.`,
        adminEmail: user.email,
      });
      flash(`Updated roles for ${targetUser?.displayName || selectedUid}.`);
      onRefreshUsers?.();
    } catch (error) {
      flash(error instanceof Error ? error.message : 'Failed to save roles.', true);
    } finally {
      setBusy(false);
    }
  };

  const handleToggleMaintModule = async (key: MaintenanceModuleKey) => {
    if (!user) return;
    const nextEnabled = !maintDraft.modules[key];
    const now = new Date().toISOString();
    const nextHistory = [
      {
        module: key,
        enabled: nextEnabled,
        message: maintDraft.message,
        updatedBy: user.email || 'Admin',
        at: now,
      },
      ...(maintDraft.history || []),
    ].slice(0, 25);

    const nextConfig: MaintenanceConfig = {
      ...maintDraft,
      modules: { ...maintDraft.modules, [key]: nextEnabled },
      history: nextHistory,
      updatedAt: now,
    };
    setMaintDraft(nextConfig);
    try {
      await setDoc(doc(db, 'siteSettings', 'maintenance'), {
        key: 'maintenance',
        config: nextConfig,
        updatedAt: now,
      });
      await logAdminAction({
        action: nextEnabled ? 'Enable Maintenance' : 'Disable Maintenance',
        module: 'Maintenance',
        targetId: key,
        targetLabel: key,
        details: `${key} maintenance set to ${nextEnabled ? 'ON' : 'OFF'}.`,
        adminEmail: user.email,
      });
      flash(`${key.toUpperCase()} maintenance turned ${nextEnabled ? 'ON' : 'OFF'}.`);
    } catch (error) {
      flash(error instanceof Error ? error.message : 'Failed to update maintenance.', true);
    }
  };

  const handleSaveMaintMessage = async () => {
    if (!user) return;
    const now = new Date().toISOString();
    const nextConfig: MaintenanceConfig = { ...maintDraft, updatedAt: now };
    try {
      await setDoc(doc(db, 'siteSettings', 'maintenance'), {
        key: 'maintenance',
        config: nextConfig,
        updatedAt: now,
      });
      flash('Saved maintenance message & ETA.');
    } catch (error) {
      flash(error instanceof Error ? error.message : 'Save failed.', true);
    }
  };

  const filteredUsers = usersList.filter((u) => {
    const q = analyticsSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      u.displayName.toLowerCase().includes(q) ||
      u.username.toLowerCase().includes(q) ||
      (u.playerCode || '').toLowerCase().includes(q) ||
      (privEmails[u.uid] || '').toLowerCase().includes(q)
    );
  });

  const filteredLogs = activityLogs.filter((l) => {
    const modOk = logModuleFilter === 'All' || l.module === logModuleFilter;
    const q = logFilter.trim().toLowerCase();
    const qOk =
      !q ||
      l.action.toLowerCase().includes(q) ||
      l.details.toLowerCase().includes(q) ||
      l.adminEmail.toLowerCase().includes(q) ||
      (l.targetLabel || '').toLowerCase().includes(q);
    return modOk && qOk;
  });

  const logModules = ['All', ...Array.from(new Set(activityLogs.map((l) => l.module)))];

  return (
    <div className="space-y-5">
      {msg && <div className="rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-100">{msg}</div>}
      {err && <div className="rounded-lg border border-red-500/35 bg-red-500/10 px-4 py-2.5 text-xs text-red-100">{err}</div>}

      {/* 1. ADVANCED IDP MANAGEMENT */}
      {section === 'idp' && (
        <div className="space-y-5">
          <div className="rounded-xl border border-white/10 bg-[#100f17] p-5">
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <KeyRound className="w-5 h-5 text-purple-300" /> Advanced IDP Control Panel
            </h2>
            <p className="text-xs text-zinc-400 mt-1">
              Assign Room ID &amp; Password to groups, tournaments, scrims, lobbies, individual players, or teams with instant notifications.
            </p>
            <form onSubmit={handleAssignIdp} className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
              <div>
                <label className="text-zinc-400 block mb-1">Assign To Type</label>
                <select
                  value={idpTargetType}
                  onChange={(e) => {
                    setIdpTargetType(e.target.value as IdpRecord['targetType']);
                    setIdpTargetId('');
                  }}
                  className="w-full rounded-lg border border-white/15 bg-[#0a0910] px-3 py-2 text-white"
                >
                  <option value="tournament">Specific Tournament</option>
                  <option value="scrim">Specific Scrim</option>
                  <option value="lobby">Selected Lobby</option>
                  <option value="group">Community Group</option>
                  <option value="team">Selected Team</option>
                  <option value="player">Individual Player</option>
                </select>
              </div>

              <div>
                <label className="text-zinc-400 block mb-1">Link Event (Optional)</label>
                <select
                  value={idpEventId}
                  onChange={(e) => setIdpEventId(e.target.value)}
                  className="w-full rounded-lg border border-white/15 bg-[#0a0910] px-3 py-2 text-white"
                >
                  <option value="">None / General</option>
                  {events.map((ev) => (
                    <option key={ev.id} value={ev.id}>{ev.title} ({ev.eventType})</option>
                  ))}
                </select>
              </div>

              {idpTargetType === 'team' ? (
                <div>
                  <label className="text-zinc-400 block mb-1">Select Team</label>
                  <select
                    value={idpTargetId}
                    onChange={(e) => setIdpTargetId(e.target.value)}
                    className="w-full rounded-lg border border-white/15 bg-[#0a0910] px-3 py-2 text-white"
                  >
                    <option value="">Choose team...</option>
                    {teams.map((tm) => (
                      <option key={tm.id} value={tm.id}>{tm.teamName}</option>
                    ))}
                  </select>
                </div>
              ) : idpTargetType === 'player' ? (
                <div>
                  <label className="text-zinc-400 block mb-1">Select Player</label>
                  <select
                    value={idpTargetId}
                    onChange={(e) => setIdpTargetId(e.target.value)}
                    className="w-full rounded-lg border border-white/15 bg-[#0a0910] px-3 py-2 text-white"
                  >
                    <option value="">Choose player...</option>
                    {usersList.map((u) => (
                      <option key={u.uid} value={u.uid}>{u.displayName} (@{u.username})</option>
                    ))}
                  </select>
                </div>
              ) : (
                <div>
                  <label className="text-zinc-400 block mb-1">Target Label / Group Name</label>
                  <input
                    value={idpTargetName}
                    onChange={(e) => setIdpTargetName(e.target.value)}
                    placeholder="e.g. Group A / 5 PM Lobby"
                    className="w-full rounded-lg border border-white/15 bg-[#0a0910] px-3 py-2 text-white"
                  />
                </div>
              )}

              <div>
                <label className="text-zinc-400 block mb-1">Room ID *</label>
                <input
                  required
                  value={idpRoomId}
                  onChange={(e) => setIdpRoomId(e.target.value)}
                  placeholder="Enter exact room ID"
                  className="w-full rounded-lg border border-white/15 bg-[#0a0910] px-3 py-2 text-white font-mono"
                />
              </div>
              <div>
                <label className="text-zinc-400 block mb-1">Room Password</label>
                <input
                  value={idpPass}
                  onChange={(e) => setIdpPass(e.target.value)}
                  placeholder="Optional password"
                  className="w-full rounded-lg border border-white/15 bg-[#0a0910] px-3 py-2 text-white font-mono"
                />
              </div>
              <div>
                <label className="text-zinc-400 block mb-1">Map Name</label>
                <input
                  value={idpMap}
                  onChange={(e) => setIdpMap(e.target.value)}
                  placeholder="Bermuda / Erangel"
                  className="w-full rounded-lg border border-white/15 bg-[#0a0910] px-3 py-2 text-white"
                />
              </div>
              <div className="sm:col-span-2 lg:col-span-3">
                <label className="text-zinc-400 block mb-1">Lobby Notes / Rules</label>
                <input
                  value={idpNotes}
                  onChange={(e) => setIdpNotes(e.target.value)}
                  placeholder="Join 10 minutes before match start..."
                  className="w-full rounded-lg border border-white/15 bg-[#0a0910] px-3 py-2 text-white"
                />
              </div>
              <div className="sm:col-span-2 lg:col-span-3">
                <button type="submit" disabled={busy} className="rounded-lg bg-purple-600 px-4 py-2 text-xs font-semibold text-white hover:bg-purple-500 cursor-pointer">
                  Assign IDP &amp; Notify
                </button>
              </div>
            </form>
          </div>

          <div className="rounded-xl border border-white/10 bg-[#100f17] p-5 space-y-3">
            <h3 className="text-sm font-bold text-white">IDP Assignment History ({idps.length})</h3>
            {idps.length === 0 ? (
              <p className="text-xs text-zinc-400">No IDP assignments yet.</p>
            ) : (
              <div className="space-y-2">
                {idps.map((rec) => (
                  <div key={rec.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/10 bg-[#0b0a12] p-3 text-xs">
                    <div>
                      <div className="font-semibold text-white flex items-center gap-2">
                        <span className="uppercase text-[10px] rounded bg-purple-500/20 px-1.5 py-0.5 text-purple-200">{rec.targetType}</span>
                        <span>{rec.targetName}</span>
                        {rec.eventTitle && <span className="text-zinc-400">· {rec.eventTitle}</span>}
                      </div>
                      <div className="mt-1 font-mono text-[11px] text-emerald-300">
                        Room: {rec.roomId} {rec.password ? `| Pass: ${rec.password}` : ''} {rec.mapName ? `| ${rec.mapName}` : ''}
                      </div>
                      <div className="text-[10px] text-zinc-500 mt-0.5">{formatDateTime(rec.createdAt)} · by {rec.assignedBy}</div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleToggleIdpStatus(rec)}
                        className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                          rec.status === 'completed' ? 'bg-emerald-500/20 text-emerald-200' : 'bg-amber-500/20 text-amber-200'
                        }`}
                      >
                        {rec.status === 'completed' ? 'Completed' : 'Pending'}
                      </button>
                      <button type="button" onClick={() => handleDeleteIdp(rec.id)} className="rounded-lg border border-red-500/30 p-1.5 text-red-300 hover:bg-red-500/10 cursor-pointer">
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

      {/* 2. LIVE USER ANALYTICS (DAU) */}
      {section === 'analytics' && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              { label: 'Total Users', val: analyticsStats.total, icon: <Users className="w-4 h-4 text-purple-300" /> },
              { label: 'Active Today (24h)', val: `${analyticsStats.active24h} (${analyticsStats.dauPct}%)`, icon: <Activity className="w-4 h-4 text-emerald-300" /> },
              { label: 'Last 12 Hours', val: analyticsStats.active12h, icon: <Clock className="w-4 h-4 text-cyan-300" /> },
              { label: 'Weekly / Monthly', val: `${analyticsStats.active7d} / ${analyticsStats.active30d}`, icon: <CheckCircle2 className="w-4 h-4 text-amber-300" /> },
            ].map((stat) => (
              <div key={stat.label} className="rounded-xl border border-white/10 bg-[#100f17] p-4">
                <div className="flex items-center justify-between text-[11px] text-zinc-400">
                  <span>{stat.label}</span>
                  {stat.icon}
                </div>
                <div className="mt-2 text-2xl font-bold text-white">{stat.val}</div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="rounded-xl border border-white/10 bg-[#100f17] p-4">
              <div className="text-zinc-400">Recorded Login Sessions</div>
              <div className="mt-1 text-xl font-bold text-white">{Math.max(sessionCount, analyticsStats.totalLogins)}</div>
            </div>
            <div className="rounded-xl border border-white/10 bg-[#100f17] p-4">
              <div className="text-zinc-400">Cumulative Online Minutes</div>
              <div className="mt-1 text-xl font-bold text-white">{analyticsStats.totalMinutes} min</div>
            </div>
            <div className="rounded-xl border border-white/10 bg-[#100f17] p-4">
              <div className="text-zinc-400">Data Integrity</div>
              <div className="mt-1 text-xs font-semibold text-emerald-300">100% Real Firestore Records</div>
            </div>
          </div>

          <div className="rounded-xl border border-white/10 bg-[#100f17] p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-white">Player Activity Directory (Click username for full profile)</h3>
              <input
                value={analyticsSearch}
                onChange={(e) => setAnalyticsSearch(e.target.value)}
                placeholder="Filter username, Player ID, email..."
                className="rounded-lg border border-white/15 bg-[#0a0910] px-3 py-1.5 text-xs text-white"
              />
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-white/10 text-[11px] text-zinc-400">
                  <tr>
                    <th className="py-2 pr-3">Player</th>
                    <th className="py-2 pr-3">Player ID</th>
                    <th className="py-2 pr-3">Email (Admin)</th>
                    <th className="py-2 pr-3">Logins</th>
                    <th className="py-2 pr-3">Online</th>
                    <th className="py-2 pr-3">Last Active</th>
                    <th className="py-2 pr-3">Registered</th>
                    <th className="py-2 text-right">Message</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {filteredUsers.map((u) => (
                    <tr key={u.uid} className="hover:bg-white/[0.03]">
                      <td className="py-2 pr-3">
                        <button
                          type="button"
                          onClick={() => onOpenProfile?.(u.uid)}
                          className="font-semibold text-purple-300 hover:text-purple-200 underline-offset-2 hover:underline cursor-pointer text-left"
                        >
                          {maskPublicDisplayName(u.displayName)}
                        </button>
                        <div className="text-[10px] text-zinc-500">@{u.username}</div>
                      </td>
                      <td className="py-2 pr-3 font-mono text-[11px] text-zinc-300">{u.playerCode || u.uid.slice(0, 8)}</td>
                      <td className="py-2 pr-3 text-[11px] text-zinc-300">{privEmails[u.uid] || '—'}</td>
                      <td className="py-2 pr-3 text-zinc-200">{u.loginCount || 1}</td>
                      <td className="py-2 pr-3 text-zinc-200">{u.totalOnlineMinutes || 0}m</td>
                      <td className="py-2 pr-3 text-[11px] text-zinc-400">{formatDateTime(u.lastActiveAt || u.lastLoginAt || u.updatedAt)}</td>
                      <td className="py-2 pr-3 text-[11px] text-zinc-400">{u.createdAt?.slice(0, 10)}</td>
                      <td className="py-2 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            setDmTarget({
                              uid: u.uid,
                              displayName: u.displayName,
                              username: u.username,
                            })
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-sky-400/35 bg-sky-500/15 px-2.5 py-1 text-[11px] font-semibold text-sky-200 hover:bg-sky-500/25 cursor-pointer"
                        >
                          <MessageSquare className="w-3 h-3" /> DM
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <QuickMessagePlayerModal target={dmTarget} onClose={() => setDmTarget(null)} />
        </div>
      )}

      {/* 3. MULTIPLE USER ROLES */}
      {section === 'roles' && (
        <div className="rounded-xl border border-white/10 bg-[#100f17] p-5 space-y-4">
          <div>
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <Shield className="w-5 h-5 text-purple-300" /> Multi-Role Assignment &amp; Tag Permissions
            </h2>
            <p className="text-xs text-zinc-400 mt-1">
              Assign multiple independent roles to one player profile (Founder, Coach, Tournament Manager, Moderator, etc.).
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-1 max-h-96 overflow-y-auto rounded-lg border border-white/10 bg-[#0a0910] p-2">
              {usersList.map((u) => (
                <button
                  key={u.uid}
                  type="button"
                  onClick={() => handleSelectRoleUser(u.uid)}
                  className={`block w-full rounded-lg px-3 py-2 text-left text-xs cursor-pointer ${
                    selectedUid === u.uid ? 'bg-purple-600 text-white' : 'text-zinc-300 hover:bg-white/5'
                  }`}
                >
                  <div className="font-semibold">{maskPublicDisplayName(u.displayName)}</div>
                  <div className="text-[10px] opacity-80">@{u.username} · {(u.roles || ['player']).length} role(s)</div>
                </button>
              ))}
            </div>

            <div className="md:col-span-2 space-y-3">
              {!selectedUid ? (
                <p className="text-xs text-zinc-400">Select a player from the list to manage their roles and @mention permissions.</p>
              ) : (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {ROLE_CATALOG.map((r) => {
                      const active = roleDraft.includes(r.key as UserRoleKey);
                      return (
                        <label
                          key={r.key}
                          className={`flex items-start gap-2.5 rounded-lg border p-3 text-xs cursor-pointer ${
                            active ? 'border-purple-500/60 bg-purple-500/15' : 'border-white/10 bg-[#0b0a12]'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={active}
                            onChange={() =>
                              setRoleDraft((prev) =>
                                prev.includes(r.key as UserRoleKey)
                                  ? prev.filter((k) => k !== r.key)
                                  : [...prev, r.key as UserRoleKey]
                              )
                            }
                            className="mt-0.5"
                          />
                          <div>
                            <div className="font-semibold text-white">{r.label}</div>
                            <div className="text-[10px] text-zinc-400">{r.desc}</div>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                  <label className="flex items-center gap-2 rounded-lg border border-white/10 bg-[#0b0a12] px-3 py-2.5 text-xs text-zinc-200 cursor-pointer">
                    <input type="checkbox" checked={canTagDraft} onChange={(e) => setCanTagDraft(e.target.checked)} />
                    Allow @username &amp; hidden/private staff tagging in World Chat
                  </label>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleSaveRoles}
                    className="rounded-lg bg-purple-600 px-4 py-2 text-xs font-semibold text-white hover:bg-purple-500 cursor-pointer"
                  >
                    Save Assigned Roles
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 4. MAINTENANCE & FEATURE FLAGS */}
      {section === 'maintenance' && (
        <div className="space-y-5">
          <div className="rounded-xl border border-white/10 bg-[#100f17] p-5 space-y-4">
            <div>
              <h2 className="text-lg font-bold text-white flex items-center gap-2">
                <Wrench className="w-5 h-5 text-amber-300" /> Maintenance Mode &amp; Feature Flags
              </h2>
              <p className="text-xs text-zinc-400 mt-1">
                Temporarily pause any individual section while keeping the rest of NAMO ORG online. Admins can always preview paused sections.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="text-zinc-400 block mb-1">Maintenance Message</label>
                <input
                  value={maintDraft.message}
                  onChange={(e) => setMaintDraft({ ...maintDraft, message: e.target.value })}
                  className="w-full rounded-lg border border-white/15 bg-[#0a0910] px-3 py-2 text-white"
                />
              </div>
              <div>
                <label className="text-zinc-400 block mb-1">Estimated Return (ETA)</label>
                <input
                  value={maintDraft.eta}
                  onChange={(e) => setMaintDraft({ ...maintDraft, eta: e.target.value })}
                  placeholder="e.g. Back at 8:00 PM IST"
                  className="w-full rounded-lg border border-white/15 bg-[#0a0910] px-3 py-2 text-white"
                />
              </div>
            </div>
            <button type="button" onClick={handleSaveMaintMessage} className="rounded-lg border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-medium text-white hover:bg-white/10 cursor-pointer">
              Save Message &amp; ETA
            </button>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
              {MAINT_MODULES.map((m) => {
                const paused = Boolean(maintDraft.modules?.[m.key]);
                return (
                  <div key={m.key} className={`flex items-center justify-between gap-3 rounded-lg border p-3 ${paused ? 'border-amber-500/40 bg-amber-500/10' : 'border-white/10 bg-[#0b0a12]'}`}>
                    <div>
                      <div className="text-xs font-semibold text-white">{m.label}</div>
                      <div className="text-[11px] text-zinc-400">{m.desc}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleToggleMaintModule(m.key)}
                      className={`rounded-lg px-3 py-1.5 text-[11px] font-bold shrink-0 cursor-pointer ${
                        paused ? 'bg-amber-600 text-white' : 'bg-emerald-600/20 text-emerald-300 border border-emerald-500/30'
                      }`}
                    >
                      {paused ? 'PAUSED' : 'LIVE'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {(maintDraft.history || []).length > 0 && (
            <div className="rounded-xl border border-white/10 bg-[#100f17] p-5 space-y-2">
              <h3 className="text-sm font-bold text-white">Maintenance History</h3>
              {(maintDraft.history || []).slice(0, 10).map((h, i) => (
                <div key={`${h.at}_${i}`} className="flex flex-wrap items-center justify-between gap-2 border-b border-white/5 pb-2 text-xs text-zinc-300">
                  <span>
                    <strong className="uppercase">{h.module}</strong> turned {h.enabled ? 'PAUSED' : 'LIVE'} by {h.updatedBy}
                  </span>
                  <span className="text-[10px] text-zinc-500">{formatDateTime(h.at)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 5. ARCHIVED EVENTS & FILTERABLE AUDIT LOGS */}
      {section === 'archiveLogs' && (
        <div className="space-y-5">
          <div className="rounded-xl border border-white/10 bg-[#100f17] p-5 space-y-3">
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <Archive className="w-5 h-5 text-amber-300" /> Deleted Tournament Archive ({archivedEvents.length})
            </h2>
            <p className="text-xs text-zinc-400">Historical records preserved separately whenever a tournament or scrim is deleted.</p>
            {archivedEvents.length === 0 ? (
              <p className="text-xs text-zinc-400">No archived tournaments yet.</p>
            ) : (
              <div className="space-y-2">
                {archivedEvents.map((a) => (
                  <div key={a.id} className="rounded-lg border border-white/10 bg-[#0b0a12] p-3 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-white">{a.title} ({a.game})</span>
                      <span className="text-[10px] text-zinc-400">Archived {formatDateTime(a.archivedAt)} by {a.deletedBy}</span>
                    </div>
                    <div className="text-[11px] text-zinc-400 mt-0.5">Original ID: {a.originalEventId} · Date: {a.eventDate}</div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-white/10 bg-[#100f17] p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Filter className="w-4 h-4 text-purple-300" /> Searchable Activity &amp; Audit History
              </h3>
              <div className="flex flex-wrap gap-2">
                <select value={logModuleFilter} onChange={(e) => setLogModuleFilter(e.target.value)} className="rounded-lg border border-white/15 bg-[#0a0910] px-2.5 py-1.5 text-xs text-white">
                  {logModules.map((m) => <option key={m} value={m}>{m}</option>)}
                </select>
                <input
                  value={logFilter}
                  onChange={(e) => setLogFilter(e.target.value)}
                  placeholder="Filter by action, admin, target..."
                  className="rounded-lg border border-white/15 bg-[#0a0910] px-3 py-1.5 text-xs text-white"
                />
              </div>
            </div>
            <div className="space-y-2 max-h-96 overflow-y-auto">
              {filteredLogs.map((l) => (
                <div key={l.id} className="rounded-lg border border-white/5 bg-[#0b0a12] p-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-white">
                      [{l.module}] {l.action} {l.targetLabel ? `— ${l.targetLabel}` : ''}
                    </span>
                    <span className="text-[10px] text-zinc-500">{formatDateTime(l.createdAt)}</span>
                  </div>
                  <div className="mt-1 text-[11px] text-zinc-300">{l.details}</div>
                  <div className="mt-0.5 text-[10px] text-purple-300">By: {l.adminEmail}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
