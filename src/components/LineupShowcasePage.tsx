import React, { useEffect, useState } from 'react';
import {
  collection,
  limit,
  onSnapshot,
  query,
  setDoc,
  doc,
  where,
} from 'firebase/firestore';
import {
  Check,
  Copy,
  Megaphone,
  Plus,
  Share2,
  Shield,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { clampStr, compressImageToDataUrl, makeSafeId, sanitizeUrl } from '../lib/validation';
import type { LineupAnnouncement, LineupEntry, LineupPlayerProfile } from '../types';

export const LineupShowcasePage: React.FC = () => {
  const { user, isAdmin, openAuthModal } = useAuth();
  const [lineups, setLineups] = useState<LineupEntry[]>([]);
  const [announcements, setAnnouncements] = useState<LineupAnnouncement[]>([]);
  const [loading, setLoading] = useState(true);
  const [showSubmit, setShowSubmit] = useState(false);
  const [copiedId, setCopiedId] = useState('');
  const [notice, setNotice] = useState('');

  // Submission Form State
  const [teamName, setTeamName] = useState('');
  const [tag, setTag] = useState('');
  const [game, setGame] = useState('Free Fire MAX');
  const [captainName, setCaptainName] = useState('');
  const [description, setDescription] = useState('');
  const [logoUrl, setLogoUrl] = useState('');
  const [instagram, setInstagram] = useState('');
  const [youtube, setYoutube] = useState('');
  const [players, setPlayers] = useState<LineupPlayerProfile[]>([
    { name: '', ign: '', inGameId: '', role: 'IGL' },
    { name: '', ign: '', inGameId: '', role: 'Rusher' },
    { name: '', ign: '', inGameId: '', role: 'Sniper' },
    { name: '', ign: '', inGameId: '', role: 'Support' },
  ]);

  useEffect(() => {
    const qLineups = isAdmin
      ? query(collection(db, 'lineupShowcase'), limit(50))
      : query(collection(db, 'lineupShowcase'), where('approved', '==', true), limit(50));

    const unsubL = onSnapshot(
      qLineups,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<LineupEntry, 'id'>),
        }));
        // Official NAMO ESPORTS lineups always surface first
        list.sort((a, b) => Number(b.isOfficial) - Number(a.isOfficial));
        setLineups(list);
        setLoading(false);
      },
      () => setLoading(false)
    );

    const qAnn = query(
      collection(db, 'lineupAnnouncements'),
      where('published', '==', true),
      limit(20)
    );
    const unsubA = onSnapshot(
      qAnn,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<LineupAnnouncement, 'id'>) }))
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        setAnnouncements(list);
      },
      () => {}
    );

    return () => {
      unsubL();
      unsubA();
    };
  }, [isAdmin]);

  const shareLineup = async (lineupId?: string) => {
    const url = lineupId
      ? `${window.location.origin}/#lineup/${lineupId}`
      : `${window.location.origin}/#lineup`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(lineupId || 'page');
      setNotice('Showcase link copied!');
      setTimeout(() => setCopiedId(''), 2200);
    } catch {
      setNotice(`Share URL: ${url}`);
    }
  };

  const handleSubmitLineup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      openAuthModal();
      return;
    }
    if (!user.emailVerified) {
      setNotice('Please verify your email first.');
      return;
    }
    const cleanPlayers = players.filter((p) => p.ign.trim().length > 0);
    if (!teamName.trim() || !captainName.trim() || cleanPlayers.length === 0) {
      setNotice('Team name, captain name, and at least one player IGN are required.');
      return;
    }
    const id = makeSafeId('lineup');
    const now = new Date().toISOString();
    const payload: Omit<LineupEntry, 'id'> = {
      teamName: clampStr(teamName.trim(), 80),
      tag: clampStr(tag.trim(), 16),
      logoUrl: logoUrl || '',
      description: clampStr(description.trim(), 800),
      game: clampStr(game, 60),
      captainName: clampStr(captainName.trim(), 80),
      captainUid: user.uid,
      players: cleanPlayers.map((p) => ({
        name: clampStr(p.name.trim() || p.ign.trim(), 60),
        ign: clampStr(p.ign.trim(), 40),
        inGameId: clampStr(p.inGameId.trim() || 'N/A', 40),
        role: clampStr(p.role.trim() || 'Player', 30),
        photoUrl: p.photoUrl || '',
        instagram: p.instagram ? sanitizeUrl(p.instagram) : '',
        youtube: p.youtube ? sanitizeUrl(p.youtube) : '',
      })),
      isOfficial: false,
      approved: false,
      status: 'pending',
      socialLinks: {
        instagram: instagram ? sanitizeUrl(instagram) : '',
        youtube: youtube ? sanitizeUrl(youtube) : '',
      },
      createdAt: now,
      updatedAt: now,
    };
    try {
      await setDoc(doc(db, 'lineupShowcase', id), payload);
      setShowSubmit(false);
      setTeamName('');
      setTag('');
      setCaptainName('');
      setDescription('');
      setLogoUrl('');
      setNotice('Your team lineup has been submitted for Admin approval before public publishing!');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `lineupShowcase/${id}`);
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-extrabold text-white flex items-center gap-2">
            <Users className="w-7 h-7 text-purple-400" />
            Team Lineup & Social Showcase
          </h1>
          <p className="text-sm text-zinc-400">
            Official NAMO ESPORTS roster reveals, featured community squads, player profiles, and verified announcements.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => shareLineup()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-medium text-white hover:bg-white/10 cursor-pointer"
          >
            {copiedId === 'page' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Share2 className="w-3.5 h-3.5" />}
            Share Showcase
          </button>
          <button
            type="button"
            onClick={() => (user ? setShowSubmit((s) => !s) : openAuthModal())}
            className="inline-flex items-center gap-1.5 rounded-lg bg-purple-600 px-4 py-2 text-xs font-semibold text-white hover:bg-purple-500 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Submit Team Lineup
          </button>
        </div>
      </div>

      {notice && (
        <div className="rounded-lg border border-purple-500/30 bg-purple-500/10 px-4 py-2.5 text-xs text-purple-200 flex justify-between items-center">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice('')} className="cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Official Announcements */}
      {announcements.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <Megaphone className="w-5 h-5 text-amber-400" /> Official Roster Announcements
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {announcements.map((a) => (
              <div
                key={a.id}
                className="rounded-xl border border-amber-500/30 bg-gradient-to-br from-amber-500/10 to-[#100f17] overflow-hidden"
              >
                {a.bannerUrl && (
                  <img src={a.bannerUrl} alt={a.title} className="h-36 w-full object-cover" />
                )}
                <div className="p-4 space-y-1.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-bold uppercase tracking-wider text-amber-300">
                      {a.category}
                    </span>
                    <span className="text-zinc-500">
                      {new Date(a.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                  <h3 className="text-base font-bold text-white">{a.title}</h3>
                  {a.teamName && (
                    <div className="text-xs text-purple-300 font-medium">{a.teamName}</div>
                  )}
                  <p className="text-xs text-zinc-300 whitespace-pre-line">{a.body}</p>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Submit Form */}
      {showSubmit && (
        <form
          onSubmit={handleSubmitLineup}
          className="rounded-2xl border border-purple-500/30 bg-[#100f17] p-6 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-white">Submit Your Squad Lineup</h2>
            <button type="button" onClick={() => setShowSubmit(false)} className="text-zinc-400 hover:text-white cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
          <p className="text-xs text-zinc-400">
            Submitted lineups are reviewed by Founder Admin before going live publicly.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <input
              value={teamName}
              onChange={(e) => setTeamName(e.target.value)}
              placeholder="Team Name *"
              className="md:col-span-2 rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-xs text-white"
            />
            <input
              value={tag}
              onChange={(e) => setTag(e.target.value)}
              placeholder="Tag (e.g. NAMO)"
              className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-xs text-white"
            />
            <input
              value={game}
              onChange={(e) => setGame(e.target.value)}
              placeholder="Game"
              className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-xs text-white"
            />
            <input
              value={captainName}
              onChange={(e) => setCaptainName(e.target.value)}
              placeholder="Captain Name *"
              className="md:col-span-2 rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-xs text-white"
            />
            <input
              value={instagram}
              onChange={(e) => setInstagram(e.target.value)}
              placeholder="Instagram URL"
              className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-xs text-white"
            />
            <input
              value={youtube}
              onChange={(e) => setYoutube(e.target.value)}
              placeholder="YouTube URL"
              className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-xs text-white"
            />
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Team bio, achievements, or motto..."
              rows={2}
              className="md:col-span-3 rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-xs text-white"
            />
            <label className="flex items-center justify-center rounded-lg border border-dashed border-white/20 bg-[#09090d] px-3 py-2 text-xs text-zinc-300 cursor-pointer hover:border-purple-400">
              {logoUrl ? 'Logo Uploaded ✓' : 'Upload Team Logo'}
              <input
                type="file"
                accept="image/*"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  try {
                    setLogoUrl(await compressImageToDataUrl(f, 256, 80000));
                  } catch {
                    // ignore
                  }
                }}
                className="hidden"
              />
            </label>
          </div>

          <div className="space-y-2">
            <div className="text-xs font-semibold text-zinc-300">Players Roster</div>
            {players.map((p, idx) => (
              <div key={idx} className="grid grid-cols-2 md:grid-cols-4 gap-2">
                <input
                  value={p.name}
                  onChange={(e) =>
                    setPlayers((prev) =>
                      prev.map((x, i) => (i === idx ? { ...x, name: e.target.value } : x))
                    )
                  }
                  placeholder={`Player ${idx + 1} Name`}
                  className="rounded-lg border border-white/10 bg-[#09090d] px-2.5 py-1.5 text-xs text-white"
                />
                <input
                  value={p.ign}
                  onChange={(e) =>
                    setPlayers((prev) =>
                      prev.map((x, i) => (i === idx ? { ...x, ign: e.target.value } : x))
                    )
                  }
                  placeholder="IGN *"
                  className="rounded-lg border border-white/10 bg-[#09090d] px-2.5 py-1.5 text-xs text-white"
                />
                <input
                  value={p.inGameId}
                  onChange={(e) =>
                    setPlayers((prev) =>
                      prev.map((x, i) => (i === idx ? { ...x, inGameId: e.target.value } : x))
                    )
                  }
                  placeholder="In-Game UID"
                  className="rounded-lg border border-white/10 bg-[#09090d] px-2.5 py-1.5 text-xs text-white"
                />
                <input
                  value={p.role}
                  onChange={(e) =>
                    setPlayers((prev) =>
                      prev.map((x, i) => (i === idx ? { ...x, role: e.target.value } : x))
                    )
                  }
                  placeholder="Role (IGL / Rusher)"
                  className="rounded-lg border border-white/10 bg-[#09090d] px-2.5 py-1.5 text-xs text-white"
                />
              </div>
            ))}
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setPlayers((prev) => [...prev, { name: '', ign: '', inGameId: '', role: 'Sub' }])}
              className="rounded-lg border border-white/15 px-3 py-1.5 text-xs text-zinc-300 cursor-pointer"
            >
              + Add Player
            </button>
            <button
              type="submit"
              className="rounded-lg bg-purple-600 px-5 py-2 text-xs font-semibold text-white hover:bg-purple-500 cursor-pointer"
            >
              Submit for Approval
            </button>
          </div>
        </form>
      )}

      {/* Lineups Grid */}
      {loading ? (
        <div className="text-center text-sm text-zinc-400 py-12">Loading lineups...</div>
      ) : lineups.length === 0 ? (
        <div className="rounded-2xl border border-white/10 bg-[#100f17] p-12 text-center space-y-2">
          <Users className="w-8 h-8 text-zinc-500 mx-auto" />
          <p className="text-sm text-zinc-300 font-medium">No published lineups yet.</p>
          <p className="text-xs text-zinc-500">
            Submit your team roster above or ask Admin to publish the official NAMO ESPORTS lineup!
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {lineups.map((l) => (
            <div
              key={l.id}
              className={`rounded-2xl border p-5 space-y-4 ${
                l.isOfficial
                  ? 'border-amber-500/40 bg-gradient-to-br from-amber-500/10 via-[#100f17] to-[#100f17]'
                  : 'border-white/10 bg-[#100f17]'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="h-14 w-14 rounded-xl border border-white/15 bg-[#09090d] overflow-hidden flex items-center justify-center shrink-0">
                    {l.logoUrl ? (
                      <img src={l.logoUrl} alt={l.teamName} className="h-full w-full object-cover" />
                    ) : (
                      <Shield className="w-6 h-6 text-purple-400" />
                    )}
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-lg font-extrabold text-white">{l.teamName}</h3>
                      {l.tag && <span className="text-xs font-mono text-purple-300">[{l.tag}]</span>}
                      {l.isOfficial && (
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/40">
                          OFFICIAL
                        </span>
                      )}
                      {!l.approved && (
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-white/10 text-zinc-300">
                          PENDING
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-zinc-400">
                      {l.game} · Captain: <span className="text-zinc-200">{l.captainName}</span>
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => shareLineup(l.id)}
                  className="rounded-lg border border-white/10 bg-white/5 p-2 text-zinc-300 hover:text-white cursor-pointer"
                  title="Copy lineup link"
                >
                  {copiedId === l.id ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
              </div>

              {l.description && <p className="text-xs text-zinc-300">{l.description}</p>}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {l.players.map((p, i) => (
                  <div
                    key={i}
                    className="rounded-lg border border-white/10 bg-[#09090d] p-2.5 flex items-center gap-2.5"
                  >
                    <div className="h-9 w-9 rounded-lg bg-purple-900/30 border border-purple-500/20 flex items-center justify-center text-xs font-bold text-purple-200 overflow-hidden shrink-0">
                      {p.photoUrl ? (
                        <img src={p.photoUrl} alt={p.ign} className="h-full w-full object-cover" />
                      ) : (
                        p.ign.charAt(0).toUpperCase()
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white truncate">{p.ign}</div>
                      <div className="text-[10px] text-purple-300">{p.role}</div>
                      <div className="text-[10px] text-zinc-500 font-mono truncate">
                        ID: {p.inGameId}
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {(l.socialLinks?.instagram || l.socialLinks?.youtube) && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {l.socialLinks.instagram && (
                    <a
                      href={sanitizeUrl(l.socialLinks.instagram)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rounded-lg border border-pink-500/30 bg-pink-500/10 px-2.5 py-1 text-[11px] text-pink-200 hover:bg-pink-500/20"
                    >
                      Instagram
                    </a>
                  )}
                  {l.socialLinks.youtube && (
                    <a
                      href={sanitizeUrl(l.socialLinks.youtube)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rounded-lg border border-red-500/30 bg-red-500/10 px-2.5 py-1 text-[11px] text-red-200 hover:bg-red-500/20"
                    >
                      YouTube
                    </a>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
