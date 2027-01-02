import React, { useEffect, useState } from 'react';
import { doc, setDoc } from 'firebase/firestore';
import { CheckCircle2, Plus, Trash2, Trophy, Upload, X } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { db } from '../lib/firebase';
import { clampStr, compressImageToDataUrl, makeSafeId, sanitizeUrl } from '../lib/validation';
import type { EsportsEvent, MatchMemberTag } from '../types';

interface MatchResultModalProps {
  open: boolean;
  onClose: () => void;
  events: EsportsEvent[];
  defaultEventTitle?: string;
  defaultClipLink?: string;
}

const emptyMember = (): MatchMemberTag => ({ name: '', uid: '', tag: '' });

export const MatchResultModal: React.FC<MatchResultModalProps> = ({
  open,
  onClose,
  events,
  defaultEventTitle = '',
  defaultClipLink = '',
}) => {
  const { user, profile, openAuthModal } = useAuth();
  const [eventTitle, setEventTitle] = useState(defaultEventTitle);
  const [matchInfo, setMatchInfo] = useState('');
  const [teamName, setTeamName] = useState('');
  const [members, setMembers] = useState<MatchMemberTag[]>([
    emptyMember(),
    emptyMember(),
    emptyMember(),
    emptyMember(),
  ]);
  const [notes, setNotes] = useState('');
  const [clipLink, setClipLink] = useState(defaultClipLink);
  const [screenshotDataUrl, setScreenshotDataUrl] = useState('');
  const [sizeKb, setSizeKb] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (open) {
      setError('');
      setDone(false);
      if (defaultEventTitle) {
        setEventTitle(defaultEventTitle);
      } else if (!eventTitle && events.length > 0) {
        setEventTitle(events[0].title);
      }
      if (defaultClipLink) setClipLink(defaultClipLink);
      if (!teamName && profile?.primaryTeamName) {
        setTeamName(profile.primaryTeamName);
      }
      setMembers((prev) => {
        if (prev[0]?.name || prev[0]?.uid) return prev;
        const first: MatchMemberTag = {
          name: profile?.displayName || '',
          uid: profile?.inGameId || profile?.playerCode || '',
          tag: profile?.username ? `@${profile.username}` : '',
        };
        return [first, ...prev.slice(1)];
      });
    }
  }, [open, defaultEventTitle, defaultClipLink, events, profile]);

  if (!open) return null;

  const updateMember = (idx: number, field: keyof MatchMemberTag, value: string) => {
    setMembers((prev) => prev.map((m, i) => (i === idx ? { ...m, [field]: value } : m)));
  };

  const addMemberRow = () => {
    if (members.length >= 6) return;
    setMembers((prev) => [...prev, emptyMember()]);
  };

  const removeMemberRow = (idx: number) => {
    if (members.length <= 1) return;
    setMembers((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleImagePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    try {
      const compressed = await compressImageToDataUrl(file, 720, 120000);
      setScreenshotDataUrl(compressed);
      setSizeKb(Math.max(1, Math.round((compressed.length * 0.75) / 1024)));
    } catch {
      setError('Could not compress image. Try a smaller JPG/PNG screenshot.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      openAuthModal();
      return;
    }
    const cleanEvent = clampStr(eventTitle.trim(), 140);
    const cleanTeam = clampStr(teamName.trim(), 100);
    if (cleanEvent.length < 2) {
      setError('Please enter or select a tournament/scrim name.');
      return;
    }
    if (!cleanTeam) {
      setError('Please enter your Team Name.');
      return;
    }
    const validMembers = members
      .map((m) => ({
        name: clampStr(m.name.trim(), 60),
        uid: clampStr(m.uid.trim(), 40),
        tag: clampStr(m.tag?.trim() || '', 40),
      }))
      .filter((m) => m.name || m.uid || m.tag);

    if (validMembers.length === 0) {
      setError('Please add at least one squad member name & UID.');
      return;
    }
    if (!screenshotDataUrl) {
      setError('Please upload your Match-End Point Table screenshot.');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      const now = new Date().toISOString();
      const memberSummary = validMembers
        .map((m, i) => `${i + 1}. ${m.name || 'Player'} (UID: ${m.uid || 'N/A'})${m.tag ? ` ${m.tag}` : ''}`)
        .join(' | ');
      const description = clampStr(
        `[MATCH RESULT - TEAM: ${cleanTeam}] Members: ${memberSummary}${notes.trim() ? ` | Notes: ${notes.trim()}` : ''}`,
        900
      );
      const id = makeSafeId('mres');
      await setDoc(doc(db, 'disputeProofs', id), {
        submissionType: 'match_result',
        eventTitle: cleanEvent,
        matchInfo: clampStr(matchInfo.trim() || 'Match End Point Table', 100),
        teamName: cleanTeam,
        memberTags: validMembers,
        description,
        screenshotDataUrl,
        ...(clipLink.trim() ? { videoLinkUrl: sanitizeUrl(clipLink.trim()) } : {}),
        submittedByUid: user.uid,
        submittedByName: clampStr(profile?.displayName || user.displayName || 'Player', 80),
        status: 'open',
        createdAt: now,
        updatedAt: now,
      });
      setDone(true);
      setScreenshotDataUrl('');
      setSizeKb(0);
      setNotes('');
    } catch (err) {
      console.error(err);
      setError('Submission failed. Please make sure your email is verified and try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 backdrop-blur-sm">
      <div className="w-full max-w-lg max-h-[90dvh] overflow-y-auto overscroll-contain rounded-2xl border border-amber-400/40 bg-[#0e101c] p-4 sm:p-5 text-xs shadow-2xl space-y-4">
        <div className="flex items-start justify-between gap-2 border-b border-white/10 pb-3">
          <div>
            <h3 className="text-sm sm:text-base font-extrabold text-white flex items-center gap-2">
              <Trophy className="w-4 h-4 text-amber-300" />
              Match-End Point Table Screenshot
            </h3>
            <p className="text-[11px] text-zinc-400 mt-0.5">
              Upload your final point table SS with full team name, all players&apos; UIDs &amp; @tags.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-zinc-400 hover:bg-white/10 hover:text-white cursor-pointer"
            aria-label="Close match result modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {!user ? (
          <div className="rounded-xl border border-purple-400/30 bg-purple-500/10 p-5 text-center space-y-3">
            <p className="text-zinc-200">Sign in first to submit your squad&apos;s match-end screenshot.</p>
            <button
              type="button"
              onClick={openAuthModal}
              className="rounded-lg bg-purple-600 px-4 py-2 font-bold text-white cursor-pointer"
            >
              Sign In
            </button>
          </div>
        ) : done ? (
          <div className="rounded-xl border border-emerald-400/40 bg-emerald-500/10 p-5 text-center space-y-3">
            <CheckCircle2 className="w-10 h-10 text-emerald-300 mx-auto" />
            <div className="text-sm font-extrabold text-white">Point Table Screenshot Submitted!</div>
            <p className="text-zinc-300">
              Admin &amp; Moderators can now verify your team&apos;s scores, member UIDs, and tags inside the Community Hub.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg bg-emerald-500 px-5 py-2 font-extrabold text-slate-950 cursor-pointer"
            >
              Done
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[10px] font-bold uppercase text-zinc-400 mb-1">
                  Tournament / Scrim *
                </label>
                <input
                  list="namo-match-events"
                  required
                  value={eventTitle}
                  onChange={(e) => setEventTitle(e.target.value)}
                  placeholder="Select or type event name"
                  className="w-full rounded-lg border border-white/15 bg-[#090912] px-3 py-2 text-white focus:border-amber-400 focus:outline-none"
                />
                <datalist id="namo-match-events">
                  {events.map((ev) => (
                    <option key={ev.id} value={ev.title} />
                  ))}
                </datalist>
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase text-zinc-400 mb-1">
                  Lobby / Match / Slot #
                </label>
                <input
                  value={matchInfo}
                  onChange={(e) => setMatchInfo(e.target.value)}
                  placeholder="e.g. Match 2 · Slot #7"
                  className="w-full rounded-lg border border-white/15 bg-[#090912] px-3 py-2 text-white focus:border-amber-400 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase text-zinc-400 mb-1">
                Full Team Name *
              </label>
              <input
                required
                value={teamName}
                onChange={(e) => setTeamName(e.target.value)}
                placeholder="e.g. Team NAMO Dominators"
                className="w-full rounded-lg border border-white/15 bg-[#090912] px-3 py-2 text-white focus:border-amber-400 focus:outline-none"
              />
            </div>

            <div className="space-y-2 rounded-xl border border-white/10 bg-white/[0.03] p-3">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-extrabold uppercase text-sky-300">
                  Squad Members · Names, UIDs &amp; @Tags
                </span>
                {members.length < 6 && (
                  <button
                    type="button"
                    onClick={addMemberRow}
                    className="inline-flex items-center gap-1 rounded bg-sky-500/20 px-2 py-0.5 text-[10px] font-bold text-sky-200 hover:bg-sky-500/30 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" /> Add Player
                  </button>
                )}
              </div>
              {members.map((m, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-1.5 items-center">
                  <input
                    value={m.name}
                    onChange={(e) => updateMember(idx, 'name', e.target.value)}
                    placeholder={`P${idx + 1} IGN / Name`}
                    className="col-span-4 rounded-lg border border-white/10 bg-[#090912] px-2 py-1.5 text-[11px] text-white"
                  />
                  <input
                    value={m.uid}
                    onChange={(e) => updateMember(idx, 'uid', e.target.value)}
                    placeholder="In-Game UID"
                    className="col-span-4 rounded-lg border border-white/10 bg-[#090912] px-2 py-1.5 text-[11px] font-mono text-amber-200"
                  />
                  <input
                    value={m.tag || ''}
                    onChange={(e) => updateMember(idx, 'tag', e.target.value)}
                    placeholder="@tag"
                    className="col-span-3 rounded-lg border border-white/10 bg-[#090912] px-2 py-1.5 text-[11px] text-purple-200"
                  />
                  <button
                    type="button"
                    onClick={() => removeMemberRow(idx)}
                    disabled={members.length <= 1}
                    className="col-span-1 flex justify-center text-zinc-500 hover:text-red-400 disabled:opacity-30 cursor-pointer"
                    aria-label="Remove member row"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>

            <div className="space-y-2">
              <label className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-amber-400/50 bg-amber-500/10 px-3 py-3 text-center text-amber-100 font-bold cursor-pointer hover:bg-amber-500/15">
                <Upload className="w-4 h-4 text-amber-300" />
                <span>
                  {screenshotDataUrl
                    ? `Point Table Ready (${sizeKb} KB · Auto-Compressed)`
                    : 'Upload Match-End Point Table Screenshot *'}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => void handleImagePick(e)}
                  className="hidden"
                />
              </label>
              {screenshotDataUrl && (
                <img
                  src={screenshotDataUrl}
                  alt="Match result preview"
                  className="w-full max-h-44 object-contain rounded-lg border border-white/10 bg-black"
                />
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                value={clipLink}
                onChange={(e) => setClipLink(e.target.value)}
                placeholder="Optional recorded clip link (https://...)"
                className="rounded-lg border border-white/15 bg-[#090912] px-3 py-2 text-white"
              />
              <input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Placement / Kills / Extra note"
                className="rounded-lg border border-white/15 bg-[#090912] px-3 py-2 text-white"
              />
            </div>

            {error && (
              <div className="rounded-lg border border-red-400/40 bg-red-500/10 px-3 py-2 text-[11px] text-red-200">
                {error}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-white/15 px-3.5 py-2 font-semibold text-zinc-200 hover:bg-white/5 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="rounded-lg bg-amber-500 px-4 py-2 font-extrabold text-slate-950 hover:bg-amber-400 disabled:opacity-60 cursor-pointer"
              >
                {submitting ? 'Submitting...' : 'Submit Point Table SS'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
