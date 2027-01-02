import React, { useEffect, useRef, useState } from 'react';
import {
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
  BookOpen,
  CalendarClock,
  Check,
  Copy,
  Download,
  GraduationCap,
  Heart,
  Lock,
  MonitorUp,
  QrCode,
  Radio,
  Square,
  Trash2,
  UserPlus,
  Video,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { db } from '../lib/firebase';
import { maskPublicDisplayName } from '../lib/privacy';
import { clampStr, formatDateTime, makeSafeId, sanitizeUrl } from '../lib/validation';
import { QrShareModal, type QrSharePayload } from './QrShareCard';
import type { CoachPost, CoachProfile, LiveSessionRecord, UserProfile } from '../types';

const QUALITY_PRESETS: Record<'360p' | '480p' | '720p', { width: number; height: number; bps: number; label: string }> = {
  '360p': { width: 640, height: 360, bps: 450_000, label: '360p Low-MB' },
  '480p': { width: 854, height: 480, bps: 900_000, label: '480p Balanced' },
  '720p': { width: 1280, height: 720, bps: 1_800_000, label: '720p HD' },
};

const GAME_COACH_TITLES = [
  'Free Fire Coach',
  'BGMI Coach',
  'COD Mobile Coach',
  'Valorant Coach',
  'Custom Coach',
];

export const CoachingPage: React.FC = () => {
  const { user, profile, isAdmin, openAuthModal } = useAuth();

  const [posts, setPosts] = useState<CoachPost[]>([]);
  const [coaches, setCoaches] = useState<CoachProfile[]>([]);
  const [liveSessions, setLiveSessions] = useState<LiveSessionRecord[]>([]);
  const [activeTab, setActiveTab] = useState<'coaches' | 'live' | 'channels'>('coaches');

  // Channels state
  const [channelId, setChannelId] = useState('general_training');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [sched, setSched] = useState('');
  const [matUrl, setMatUrl] = useState('');
  const [isPriv, setIsPriv] = useState(false);

  // Admin coach role assignment by @username or email
  const [assignInput, setAssignInput] = useState('');
  const [assignTitle, setAssignTitle] = useState('Free Fire Coach');
  const [assignGame, setAssignGame] = useState('Free Fire MAX');
  const [assignUpi, setAssignUpi] = useState('');
  const [assignNote, setAssignNote] = useState('');
  const [assignMsg, setAssignMsg] = useState('');
  const [assignErr, setAssignErr] = useState('');
  const [assignBusy, setAssignBusy] = useState(false);

  // Coach donation box self-edit & copy feedback
  const [copiedId, setCopiedId] = useState('');
  const [editingUpi, setEditingUpi] = useState('');
  const [editingNote, setEditingNote] = useState('');
  const [qrPayload, setQrPayload] = useState<QrSharePayload | null>(null);

  // Live session + MediaRecorder state
  const [sessionTitle, setSessionTitle] = useState('');
  const [sessionGame, setSessionGame] = useState('Free Fire MAX');
  const [quality, setQuality] = useState<'360p' | '480p' | '720p'>('360p');
  const [isRecording, setIsRecording] = useState(false);
  const [activeLiveId, setActiveLiveId] = useState<string | null>(null);
  const [recordedUrl, setRecordedUrl] = useState('');
  const [liveMsg, setLiveMsg] = useState('');
  const [liveErr, setLiveErr] = useState('');
  const [externalStreamUrl, setExternalStreamUrl] = useState('');

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  const myCoachProfile = coaches.find((c) => c.uid === user?.uid && c.active);
  const isCoach = Boolean(
    isAdmin ||
      myCoachProfile ||
      profile?.roles?.includes('coach') ||
      profile?.roles?.includes('assistant_coach')
  );

  useEffect(() => {
    const unsubCoaches = onSnapshot(
      query(collection(db, 'coachProfiles'), limit(40)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<CoachProfile, 'id'>) }))
          .filter((c) => c.active);
        setCoaches(list);
      },
      () => undefined
    );
    const unsubLive = onSnapshot(
      query(collection(db, 'liveSessions'), orderBy('startedAt', 'desc'), limit(20)),
      (snap) => {
        setLiveSessions(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<LiveSessionRecord, 'id'>) })));
      },
      () => undefined
    );
    return () => {
      unsubCoaches();
      unsubLive();
    };
  }, []);

  useEffect(() => {
    if (!user) return;
    const unsub = onSnapshot(
      query(collection(db, 'coachPosts'), orderBy('createdAt', 'desc'), limit(40)),
      (snap) => setPosts(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CoachPost, 'id'>) }))),
      () => undefined
    );
    return unsub;
  }, [user]);

  useEffect(() => {
    if (myCoachProfile) {
      setEditingUpi(myCoachProfile.upiId || '');
      setEditingNote(myCoachProfile.donationNote || '');
    }
  }, [myCoachProfile?.id]);

  // Clean up media tracks on unmount
  useEffect(() => {
    return () => {
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        recorderRef.current.stop();
      }
      streamRef.current?.getTracks().forEach((t) => t.stop());
      if (recordedUrl) URL.revokeObjectURL(recordedUrl);
    };
  }, [recordedUrl]);

  const stopMedia = async () => {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setIsRecording(false);
    if (activeLiveId) {
      try {
        await updateDoc(doc(db, 'liveSessions', activeLiveId), {
          status: 'ended',
          endedAt: new Date().toISOString(),
        });
      } catch {
        // ignore
      }
      setActiveLiveId(null);
      setLiveMsg('Live session ended. You can download your recorded coaching video below.');
    }
  };

  const startLiveRecording = async (source: 'camera' | 'screen') => {
    if (!user) return;
    setLiveErr('');
    setLiveMsg('');
    if (recordedUrl) {
      URL.revokeObjectURL(recordedUrl);
      setRecordedUrl('');
    }
    const preset = QUALITY_PRESETS[quality];
    try {
      const stream =
        source === 'screen'
          ? await navigator.mediaDevices.getDisplayMedia({
              video: { width: preset.width, height: preset.height },
              audio: true,
            })
          : await navigator.mediaDevices.getUserMedia({
              video: { width: { ideal: preset.width }, height: { ideal: preset.height }, facingMode: 'user' },
              audio: true,
            });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => undefined);
      }

      const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp8,opus')
        ? 'video/webm;codecs=vp8,opus'
        : MediaRecorder.isTypeSupported('video/webm')
          ? 'video/webm'
          : '';
      const recorder = mime
        ? new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: preset.bps })
        : new MediaRecorder(stream);

      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: mime || 'video/webm' });
        if (blob.size > 0) {
          setRecordedUrl(URL.createObjectURL(blob));
        }
      };
      recorder.start(1000);
      recorderRef.current = recorder;
      setIsRecording(true);

      stream.getVideoTracks()[0]?.addEventListener('ended', () => {
        void stopMedia();
      });

      const liveId = makeSafeId('livesess');
      await setDoc(doc(db, 'liveSessions', liveId), {
        coachUid: user.uid,
        coachName: maskPublicDisplayName(profile?.displayName || user.displayName, user.email, 'Coach'),
        coachTitle: myCoachProfile?.coachTitle || `${sessionGame} Coach`,
        game: sessionGame,
        title: clampStr(sessionTitle || `${sessionGame} Live Coaching`, 120),
        qualityPreset: quality,
        status: 'live',
        streamUrl: sanitizeUrl(externalStreamUrl),
        upiId: myCoachProfile?.upiId || '',
        startedAt: new Date().toISOString(),
      });
      setActiveLiveId(liveId);
      setLiveMsg(`Live coaching started (${preset.label}) & recording locally on your device!`);
    } catch (err) {
      setLiveErr(
        err instanceof Error
          ? err.message
          : 'Could not start camera/screen recording. Check browser permissions.'
      );
    }
  };

  const handleAssignCoach = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin || !user) return;
    const raw = assignInput.trim();
    if (!raw) return;
    setAssignBusy(true);
    setAssignErr('');
    setAssignMsg('');
    try {
      const normalized = raw.replace(/^@/, '').toLowerCase();
      let foundProfile: UserProfile | null = null;
      let foundEmail = '';

      if (raw.includes('@') && raw.includes('.')) {
        // Email lookup via userPrivate (Admin-readable)
        const privSnap = await getDocs(
          query(collection(db, 'userPrivate'), where('email', '==', raw.toLowerCase()), limit(1))
        );
        if (!privSnap.empty) {
          const uid = privSnap.docs[0].id;
          foundEmail = raw.toLowerCase();
          const uSnap = await getDocs(query(collection(db, 'users'), where('uid', '==', uid), limit(1)));
          if (!uSnap.empty) foundProfile = uSnap.docs[0].data() as UserProfile;
        }
      }

      if (!foundProfile) {
        // Lookup by @username (case-insensitive client filter on bounded slice)
        const uSnap = await getDocs(query(collection(db, 'users'), limit(120)));
        const match = uSnap.docs
          .map((d) => d.data() as UserProfile)
          .find(
            (u) =>
              (u.username || '').toLowerCase() === normalized ||
              (u.playerCode || '').toLowerCase() === normalized ||
              u.displayName.toLowerCase() === normalized
          );
        if (match) foundProfile = match;
      }

      if (!foundProfile) {
        throw new Error(`No registered user found for "${raw}". Ask them to Sign In first or double check email/@username.`);
      }

      const now = new Date().toISOString();
      const nextRoles = Array.from(new Set([...(foundProfile.roles || ['player']), 'coach']));
      await updateDoc(doc(db, 'users', foundProfile.uid), {
        roles: nextRoles,
        updatedAt: now,
      });

      const coachDocId = `coach_${foundProfile.uid.replace(/[^a-zA-Z0-9_-]/g, '')}`;
      await setDoc(doc(db, 'coachProfiles', coachDocId), {
        uid: foundProfile.uid,
        email: foundEmail,
        username: foundProfile.username || 'player',
        displayName: maskPublicDisplayName(foundProfile.displayName, foundEmail || undefined),
        coachTitle: clampStr(assignTitle || `${assignGame} Coach`, 60),
        gameSpecialty: clampStr(assignGame || 'Free Fire MAX', 60),
        bio: `Official ${assignTitle || assignGame + ' Coach'} at NAMO ORG`,
        upiId: clampStr(assignUpi, 80),
        donationNote: clampStr(assignNote || 'Support your coach with a voluntary tip!', 180),
        active: true,
        updatedBy: user.email || 'Admin',
        createdAt: now,
        updatedAt: now,
      });

      setAssignMsg(`Assigned "${assignTitle}" to @${foundProfile.username} (${foundProfile.displayName})!`);
      setAssignInput('');
      setAssignUpi('');
      setAssignNote('');
    } catch (err) {
      setAssignErr(err instanceof Error ? err.message : 'Failed to assign coach role.');
    } finally {
      setAssignBusy(false);
    }
  };

  const handleSaveMyDonation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!myCoachProfile) return;
    await updateDoc(doc(db, 'coachProfiles', myCoachProfile.id), {
      upiId: clampStr(editingUpi, 80),
      donationNote: clampStr(editingNote, 180),
      updatedAt: new Date().toISOString(),
    });
    setLiveMsg('Coach donation UPI & message updated!');
  };

  const handlePublishPost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !title.trim() || !body.trim()) return;
    const now = new Date().toISOString();
    await setDoc(doc(db, 'coachPosts', makeSafeId('coach')), {
      channelId,
      channelName: channelId.replace(/_/g, ' ').toUpperCase(),
      title: clampStr(title, 120),
      body: clampStr(body, 2000),
      scheduleTime: clampStr(sched, 80),
      materialUrl: sanitizeUrl(matUrl),
      authorUid: user.uid,
      authorName: maskPublicDisplayName(profile?.displayName || user.displayName, user.email, 'Coach'),
      isPrivate: isPriv,
      createdAt: now,
      updatedAt: now,
    });
    setTitle('');
    setBody('');
    setSched('');
    setMatUrl('');
  };

  const handleCopyUpi = async (id: string, upi: string) => {
    try {
      await navigator.clipboard.writeText(upi);
      setCopiedId(id);
      setTimeout(() => setCopiedId(''), 2000);
    } catch {
      // ignore
    }
  };

  const visiblePosts = posts.filter((p) => {
    if (p.channelId !== channelId) return false;
    if (p.isPrivate && !isCoach) return false;
    return true;
  });

  const currentlyLive = liveSessions.filter((s) => s.status === 'live');

  return (
    <div className="pb-16 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-white flex items-center gap-2">
            <GraduationCap className="w-6 h-6 text-cyan-300" /> Live Coaching &amp; Academy
          </h1>
          <p className="text-xs text-zinc-400 mt-1">
            Official game coaches, in-browser live coaching &amp; recording (Low-MB 360p to HD 720p), coach donation boxes, and training channels.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {[
            { id: 'coaches' as const, label: `Coaches (${coaches.length})` },
            { id: 'live' as const, label: `Live & Record${currentlyLive.length > 0 ? ` (${currentlyLive.length} LIVE)` : ''}` },
            { id: 'channels' as const, label: 'Training Channels' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer ${
                activeTab === t.id
                  ? 'bg-cyan-500 text-slate-950'
                  : 'border border-white/10 bg-[#100f17] text-zinc-300 hover:border-cyan-400/40'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* TAB 1: COACH DIRECTORY, GAME TITLES & DONATION BOX */}
      {activeTab === 'coaches' && (
        <div className="space-y-6">
          {isAdmin && (
            <form
              onSubmit={handleAssignCoach}
              className="namo-3d-card rounded-2xl border border-cyan-400/35 bg-[#0e1120] p-5 space-y-3 text-xs"
            >
              <div className="font-extrabold text-white flex items-center gap-2 text-sm">
                <UserPlus className="w-4 h-4 text-cyan-300" />
                Assign Official Coach Role (by Email OR @username)
              </div>
              {assignMsg && <div className="rounded-lg border border-emerald-400/40 bg-emerald-500/10 px-3 py-2 text-emerald-200">{assignMsg}</div>}
              {assignErr && <div className="rounded-lg border border-red-400/40 bg-red-500/10 px-3 py-2 text-red-200">{assignErr}</div>}

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                <input
                  required
                  value={assignInput}
                  onChange={(e) => setAssignInput(e.target.value)}
                  placeholder="Email or @username"
                  className="rounded-lg border border-white/15 bg-[#090910] px-3 py-2 text-white"
                />
                <input
                  required
                  value={assignTitle}
                  onChange={(e) => setAssignTitle(e.target.value)}
                  list="coach-title-presets"
                  placeholder="e.g. Free Fire Coach"
                  className="rounded-lg border border-white/15 bg-[#090910] px-3 py-2 text-white"
                />
                <datalist id="coach-title-presets">
                  {GAME_COACH_TITLES.map((gt) => (
                    <option key={gt} value={gt} />
                  ))}
                </datalist>
                <input
                  value={assignGame}
                  onChange={(e) => setAssignGame(e.target.value)}
                  placeholder="Game (e.g. Free Fire MAX)"
                  className="rounded-lg border border-white/15 bg-[#090910] px-3 py-2 text-white"
                />
                <input
                  value={assignUpi}
                  onChange={(e) => setAssignUpi(e.target.value)}
                  placeholder="Donation UPI ID (optional)"
                  className="rounded-lg border border-white/15 bg-[#090910] px-3 py-2 text-white"
                />
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <input
                  value={assignNote}
                  onChange={(e) => setAssignNote(e.target.value)}
                  placeholder="Donation message (e.g. Support Free Fire tips & VODs)"
                  className="flex-1 min-w-[200px] rounded-lg border border-white/15 bg-[#090910] px-3 py-2 text-white"
                />
                <button
                  type="submit"
                  disabled={assignBusy}
                  className="rounded-lg bg-cyan-500 px-4 py-2 font-extrabold text-slate-950 hover:bg-cyan-400 disabled:opacity-60 cursor-pointer"
                >
                  {assignBusy ? 'Assigning...' : 'Assign Coach Role'}
                </button>
              </div>
            </form>
          )}

          {myCoachProfile && (
            <form
              onSubmit={handleSaveMyDonation}
              className="rounded-xl border border-pink-400/35 bg-pink-500/10 p-4 space-y-2.5 text-xs"
            >
              <div className="font-bold text-pink-100 flex items-center gap-1.5">
                <Heart className="w-4 h-4 text-pink-300" /> My Coach Donation Box ({myCoachProfile.coachTitle})
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  value={editingUpi}
                  onChange={(e) => setEditingUpi(e.target.value)}
                  placeholder="Your UPI ID (e.g. coach@ybl)"
                  className="rounded-lg border border-white/15 bg-[#090910] px-3 py-2 text-white"
                />
                <input
                  value={editingNote}
                  onChange={(e) => setEditingNote(e.target.value)}
                  placeholder="Short thank-you note for supporters"
                  className="rounded-lg border border-white/15 bg-[#090910] px-3 py-2 text-white"
                />
              </div>
              <button type="submit" className="rounded-lg bg-pink-600 px-3.5 py-1.5 font-bold text-white cursor-pointer">
                Save Donation Box
              </button>
            </form>
          )}

          {coaches.length === 0 ? (
            <div className="rounded-2xl border border-white/10 bg-[#100f17] p-10 text-center space-y-2 text-xs text-zinc-400">
              <GraduationCap className="w-8 h-8 text-cyan-400 mx-auto" />
              <div className="text-sm font-bold text-white">No Official Coaches Assigned Yet</div>
              <p>Admins can assign custom game-specific coach roles like &ldquo;Free Fire Coach&rdquo; or &ldquo;BGMI Coach&rdquo; using email or @username above.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {coaches.map((c) => (
                <div key={c.id} className="namo-3d-card rounded-2xl border border-cyan-400/25 bg-[#101220] p-5 space-y-3 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="inline-block rounded bg-cyan-500/20 border border-cyan-400/40 px-2 py-0.5 text-[10px] font-extrabold text-cyan-200 uppercase">
                        {c.coachTitle}
                      </span>
                      <h3 className="mt-1.5 text-base font-extrabold text-white">{c.displayName}</h3>
                      <div className="text-[11px] text-zinc-400">@{c.username} · {c.gameSpecialty}</div>
                    </div>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => void deleteDoc(doc(db, 'coachProfiles', c.id))}
                        className="text-red-400 hover:text-red-300 cursor-pointer"
                        title="Remove coach listing"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  {c.bio && <p className="text-zinc-300 leading-relaxed">{c.bio}</p>}

                  {/* Coach Donation Box */}
                  <div className="rounded-xl border border-pink-400/30 bg-pink-500/10 p-3 space-y-2">
                    <div className="flex items-center gap-1.5 text-[11px] font-bold text-pink-200">
                      <Heart className="w-3.5 h-3.5 text-pink-300" /> Support / Donate to Coach
                    </div>
                    <p className="text-[11px] text-zinc-300">{c.donationNote || 'Voluntary tips support live sessions and VOD reviews.'}</p>
                    {c.upiId ? (
                      <div className="flex items-center gap-1.5">
                        <input
                          readOnly
                          value={c.upiId}
                          aria-label="Coach UPI ID"
                          className="flex-1 min-w-0 rounded-lg border border-white/15 bg-[#090910] px-2.5 py-1.5 font-mono text-[11px] text-pink-100"
                        />
                        <button
                          type="button"
                          onClick={() => void handleCopyUpi(c.id, c.upiId!)}
                          className="inline-flex items-center gap-1 rounded-lg bg-pink-600 px-2.5 py-1.5 text-[11px] font-bold text-white shrink-0 cursor-pointer"
                        >
                          {copiedId === c.id ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                          {copiedId === c.id ? 'Copied' : 'Copy UPI'}
                        </button>
                      </div>
                    ) : (
                      <div className="text-[10px] text-zinc-400 italic">Coach has not added a UPI ID yet.</div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setQrPayload({
                        kind: 'coaching',
                        title: `${c.displayName} — ${c.coachTitle}`,
                        subtitle: `${c.gameSpecialty}${c.upiId ? ` · UPI: ${c.upiId}` : ''}`,
                        path: '#coaching',
                        uniqueKey: c.id,
                      })
                    }
                    className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-pink-400/40 bg-pink-500/10 py-1.5 text-[11px] font-bold text-pink-200 hover:bg-pink-500/20 cursor-pointer"
                  >
                    <QrCode className="w-3.5 h-3.5" /> Unique Coach QR
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: LIVE IN-BROWSER COACHING & LOW-MB RECORDER */}
      {activeTab === 'live' && (
        <div className="space-y-5 text-xs">
          {!user ? (
            <div className="rounded-2xl border border-white/10 bg-[#100f17] p-8 text-center">
              <Video className="w-8 h-8 text-cyan-300 mx-auto" />
              <h3 className="mt-2 text-base font-bold text-white">Sign in to join or host Live Coaching</h3>
              <button type="button" onClick={openAuthModal} className="mt-3 rounded-lg bg-purple-600 px-4 py-2 font-bold text-white cursor-pointer">
                Sign In
              </button>
            </div>
          ) : (
            <>
              <div className="rounded-2xl border border-rose-400/35 bg-[#120e1a] p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-extrabold text-white flex items-center gap-2">
                      <Radio className="w-4 h-4 text-rose-400" /> Host Live Coaching &amp; Phone/PC Recorder
                    </h2>
                    <p className="text-[11px] text-zinc-400 mt-0.5">
                      Set your phone on a stand, choose Low-MB quality (360p saves data!), go live to notify players, and record directly in your browser.
                    </p>
                  </div>
                  <select
                    value={quality}
                    disabled={isRecording}
                    onChange={(e) => setQuality(e.target.value as '360p' | '480p' | '720p')}
                    className="rounded-lg border border-white/15 bg-[#090910] px-2.5 py-1.5 text-white"
                  >
                    <option value="360p">360p Low-MB (Best for Mobile Data)</option>
                    <option value="480p">480p Balanced</option>
                    <option value="720p">720p HD</option>
                  </select>
                </div>

                {liveMsg && <div className="rounded-lg border border-emerald-400/40 bg-emerald-500/10 px-3 py-2 text-emerald-200">{liveMsg}</div>}
                {liveErr && <div className="rounded-lg border border-red-400/40 bg-red-500/10 px-3 py-2 text-red-200">{liveErr}</div>}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <input
                    value={sessionTitle}
                    onChange={(e) => setSessionTitle(e.target.value)}
                    placeholder="Session title (e.g. Rush Tactics Live)"
                    className="rounded-lg border border-white/15 bg-[#090910] px-3 py-2 text-white"
                  />
                  <input
                    value={sessionGame}
                    onChange={(e) => setSessionGame(e.target.value)}
                    placeholder="Game (Free Fire MAX / BGMI)"
                    className="rounded-lg border border-white/15 bg-[#090910] px-3 py-2 text-white"
                  />
                  <input
                    value={externalStreamUrl}
                    onChange={(e) => setExternalStreamUrl(e.target.value)}
                    placeholder="Optional YouTube/Meet Live URL"
                    className="rounded-lg border border-white/15 bg-[#090910] px-3 py-2 text-white"
                  />
                </div>

                <video
                  ref={videoRef}
                  muted
                  playsInline
                  className="w-full max-h-72 rounded-xl border border-white/10 bg-black object-cover"
                />

                <div className="flex flex-wrap items-center gap-2">
                  {!isRecording ? (
                    <>
                      <button
                        type="button"
                        onClick={() => void startLiveRecording('camera')}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-4 py-2 font-bold text-white hover:bg-rose-500 cursor-pointer"
                      >
                        <Video className="w-4 h-4" /> Start Camera Live + Record
                      </button>
                      <button
                        type="button"
                        onClick={() => void startLiveRecording('screen')}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-sky-400/45 bg-sky-500/20 px-4 py-2 font-bold text-sky-200 hover:bg-sky-500/30 cursor-pointer"
                      >
                        <MonitorUp className="w-4 h-4" /> Share Screen + Record
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void stopMedia()}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-800 border border-rose-400 px-4 py-2 font-bold text-rose-200 cursor-pointer"
                    >
                      <Square className="w-4 h-4 fill-rose-400" /> Stop Live &amp; Save Recording
                    </button>
                  )}

                  {recordedUrl && (
                    <a
                      href={recordedUrl}
                      download={`namo-coaching-${Date.now()}.webm`}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 font-bold text-white"
                    >
                      <Download className="w-4 h-4" /> Download Recorded Video
                    </a>
                  )}
                </div>
              </div>

              <div className="space-y-3">
                <h3 className="text-sm font-extrabold text-white">Live &amp; Recent Coaching Sessions</h3>
                {liveSessions.length === 0 ? (
                  <div className="rounded-xl border border-white/10 bg-[#100f17] p-6 text-center text-zinc-400">
                    No live sessions started yet.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {liveSessions.map((s) => (
                      <div key={s.id} className="rounded-xl border border-white/10 bg-[#100f17] p-4 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className={`rounded px-2 py-0.5 text-[10px] font-black uppercase ${s.status === 'live' ? 'bg-rose-600 text-white' : 'bg-white/10 text-zinc-300'}`}>
                            {s.status === 'live' ? '● LIVE' : 'Ended'}
                          </span>
                          <span className="text-[10px] text-zinc-400">{s.qualityPreset} · {formatDateTime(s.startedAt)}</span>
                        </div>
                        <div className="text-sm font-bold text-white">{s.title}</div>
                        <div className="text-[11px] text-cyan-300">{s.coachName} ({s.coachTitle}) · {s.game}</div>
                        <div className="flex flex-wrap gap-2 items-center pt-1">
                          {s.streamUrl && (
                            <a href={s.streamUrl} target="_blank" rel="noopener noreferrer" className="rounded-lg bg-sky-600 px-3 py-1 text-[11px] font-bold text-white">
                              Join Live Link
                            </a>
                          )}
                          {s.upiId && (
                            <button
                              type="button"
                              onClick={() => void handleCopyUpi(s.id, s.upiId!)}
                              className="inline-flex items-center gap-1 rounded-lg border border-pink-400/40 bg-pink-500/15 px-2.5 py-1 text-[11px] font-bold text-pink-200 cursor-pointer"
                            >
                              <Heart className="w-3 h-3" /> {copiedId === s.id ? 'UPI Copied!' : `Tip: ${s.upiId}`}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              setQrPayload({
                                kind: 'coaching',
                                title: s.title,
                                subtitle: `${s.coachName} · ${s.game} Live`,
                                path: '#coaching',
                                uniqueKey: s.id,
                              })
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-cyan-400/40 bg-cyan-500/15 px-2.5 py-1 text-[11px] font-bold text-cyan-200 cursor-pointer"
                          >
                            <QrCode className="w-3 h-3" /> QR
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {/* TAB 3: EXISTING TRAINING CHANNELS (100% PRESERVED) */}
      {activeTab === 'channels' && (
        <div className="space-y-5">
          {!user ? (
            <div className="mx-auto my-8 max-w-md rounded-2xl border border-white/10 bg-[#100f17] p-8 text-center">
              <GraduationCap className="mx-auto h-8 w-8 text-cyan-300" />
              <h2 className="mt-3 text-lg font-bold text-white">Sign in to view Training Channels</h2>
              <button type="button" onClick={openAuthModal} className="mt-4 rounded-lg bg-purple-600 px-4 py-2 text-xs font-semibold text-white cursor-pointer">
                Sign In
              </button>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap gap-2">
                {[
                  { id: 'general_training', label: 'General Training' },
                  { id: 'aim_drills', label: 'Aim & Mechanics' },
                  { id: 'vod_review', label: 'VOD Reviews' },
                  { id: 'private_coaches', label: 'Private Coach Room' },
                ].map((ch) => (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => setChannelId(ch.id)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                      channelId === ch.id ? 'bg-cyan-600 text-white' : 'bg-[#100f17] border border-white/10 text-zinc-300'
                    }`}
                  >
                    {ch.label}
                  </button>
                ))}
              </div>

              {isCoach && (
                <form onSubmit={handlePublishPost} className="rounded-xl border border-cyan-500/30 bg-[#100f17] p-5 space-y-3 text-xs">
                  <div className="font-bold text-white">Post Training Session / Material</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Session title" className="rounded-lg border border-white/15 bg-[#0a0910] px-3 py-2 text-white" />
                    <input value={sched} onChange={(e) => setSched(e.target.value)} placeholder="Time / Schedule (e.g. Daily 6:00 PM IST)" className="rounded-lg border border-white/15 bg-[#0a0910] px-3 py-2 text-white" />
                  </div>
                  <textarea required rows={3} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Drills, rotations, lobby plan, notes..." className="w-full rounded-lg border border-white/15 bg-[#0a0910] px-3 py-2 text-white" />
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <input value={matUrl} onChange={(e) => setMatUrl(e.target.value)} placeholder="VOD / Material HTTPS link (optional)" className="flex-1 min-w-[200px] rounded-lg border border-white/15 bg-[#0a0910] px-3 py-2 text-white" />
                    <label className="flex items-center gap-2 text-zinc-300 cursor-pointer">
                      <input type="checkbox" checked={isPriv} onChange={(e) => setIsPriv(e.target.checked)} /> Coaches/Admins only
                    </label>
                    <button type="submit" className="rounded-lg bg-cyan-600 px-4 py-2 font-semibold text-white cursor-pointer">Publish</button>
                  </div>
                </form>
              )}

              <div className="space-y-3">
                {visiblePosts.length === 0 ? (
                  <div className="rounded-xl border border-white/10 bg-[#100f17] p-8 text-center text-xs text-zinc-400">
                    No training sessions posted in this channel yet.
                  </div>
                ) : (
                  visiblePosts.map((p) => (
                    <div key={p.id} className="rounded-xl border border-white/10 bg-[#100f17] p-5 space-y-2 text-xs">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-base font-bold text-white">{p.title}</span>
                            {p.isPrivate && <span className="inline-flex items-center gap-1 rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] text-amber-200"><Lock className="w-2.5 h-2.5" /> Private</span>}
                          </div>
                          <div className="mt-1 text-[11px] text-zinc-400">
                            By {p.authorName} · {formatDateTime(p.createdAt)}
                          </div>
                        </div>
                        {(isAdmin || p.authorUid === user.uid) && (
                          <button type="button" onClick={() => void deleteDoc(doc(db, 'coachPosts', p.id))} className="text-red-400 hover:text-red-300 cursor-pointer">
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                      {p.scheduleTime && (
                        <div className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-1 text-[11px] text-cyan-200">
                          <CalendarClock className="w-3.5 h-3.5" /> {p.scheduleTime}
                        </div>
                      )}
                      <p className="text-zinc-200 whitespace-pre-wrap leading-relaxed">{p.body}</p>
                      {p.materialUrl && (
                        <a href={p.materialUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-cyan-300 hover:text-cyan-200 underline">
                          <BookOpen className="w-3.5 h-3.5" /> Open Training Material
                        </a>
                      )}
                    </div>
                  ))
                )}
              </div>
            </>
          )}
        </div>
      )}
      <QrShareModal payload={qrPayload} onClose={() => setQrPayload(null)} />
    </div>
  );
};
