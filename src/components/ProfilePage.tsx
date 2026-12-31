import React, { useEffect, useRef, useState } from 'react';
import { collection, doc, limit, onSnapshot, query, updateDoc, where } from 'firebase/firestore';
import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
import { Award, CheckCircle2, Crown, Download, LogOut, Mail, MailWarning, Upload, User as UserIcon } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { ADMIN_EMAIL, db, handleFirestoreError, OperationType } from '../lib/firebase';
import { NAMO_LOGO_URL, clampStr, compressImageToDataUrl } from '../lib/validation';
import { FounderBadge } from './FounderBadge';
import { ModeratorBadge } from './ModeratorBadge';
import { PremiumBadge } from './PremiumBadge';
import { PREMIUM_INQUIRY_EMAIL, type CertificateDoc, type Registration } from '../types';

interface ProfilePageProps {
  myRegistrations: Registration[];
  onDirtyChange?: (dirty: boolean) => void;
}

export const ProfilePage: React.FC<ProfilePageProps> = ({ myRegistrations, onDirtyChange }) => {
  const {
    user,
    profile,
    privateInfo,
    isAdmin,
    isFounderAdmin,
    branding,
    getModEntryForUser,
    openAuthModal,
    logout,
    resendVerification,
    refreshUserDocs,
  } = useAuth();
  const myModEntry = getModEntryForUser(user?.email, profile?.displayName);

  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [username, setUsername] = useState(profile?.username || '');
  const [photoURL, setPhotoURL] = useState(profile?.photoURL || '');
  const [gameName, setGameName] = useState(profile?.gameName || 'Free Fire MAX');
  const [inGameId, setInGameId] = useState(profile?.inGameId || '');
  const [whatsapp, setWhatsapp] = useState(privateInfo?.whatsapp || '');
  const [instagram, setInstagram] = useState(privateInfo?.instagram || '');

  const [certificates, setCertificates] = useState<CertificateDoc[]>([]);
  const [exportCert, setExportCert] = useState<CertificateDoc | null>(null);
  const certRef = useRef<HTMLDivElement>(null);

  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    setDisplayName(profile?.displayName || user?.displayName || '');
    setUsername(profile?.username || '');
    setPhotoURL(profile?.photoURL || user?.photoURL || '');
    setGameName(profile?.gameName || 'Free Fire MAX');
    setInGameId(profile?.inGameId || '');
    setWhatsapp(privateInfo?.whatsapp || '');
    setInstagram(privateInfo?.instagram || '');
    onDirtyChange?.(false);
  }, [profile, privateInfo, user]);

  // Subscribe to published certificates
  useEffect(() => {
    const q = query(collection(db, 'certificates'), where('published', '==', true), limit(40));
    return onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CertificateDoc, 'id'>) }));
        const myList = user
          ? list.filter((c) => !c.ownerUid || c.ownerUid === user.uid)
          : list;
        setCertificates(myList);
      },
      (err) => console.warn('Certificates listener:', err.message)
    );
  }, [user]);

  const markDirty = () => onDirtyChange?.(true);

  const downloadCert = async (cert: CertificateDoc, format: 'png' | 'pdf') => {
    setExportCert(cert);
    await new Promise((r) => setTimeout(r, 80));
    if (!certRef.current) return;
    try {
      const canvas = await html2canvas(certRef.current, { backgroundColor: '#09090d', scale: 2, useCORS: true });
      const dataUrl = canvas.toDataURL('image/png');
      if (format === 'png') {
        const a = document.createElement('a');
        a.href = dataUrl;
        a.download = `${cert.certificateCode}.png`;
        a.click();
      } else {
        const pdf = new jsPDF({ orientation: 'landscape', unit: 'pt', format: [canvas.width / 2, canvas.height / 2] });
        pdf.addImage(dataUrl, 'PNG', 0, 0, canvas.width / 2, canvas.height / 2);
        pdf.save(`${cert.certificateCode}.pdf`);
      }
    } finally {
      setExportCert(null);
    }
  };

  if (!user) {
    return (
      <div className="rounded-xl border border-white/10 bg-[#100f17] p-12 text-center">
        <UserIcon className="w-8 h-8 text-zinc-600 mx-auto" />
        <h2 className="mt-3 text-lg font-semibold text-white">Sign in to view your profile</h2>
        <p className="mt-1 text-sm text-zinc-400">
          Manage your gamer ID, squad info, stats, certificates, and tournament registration history.
        </p>
        <button
          type="button"
          onClick={openAuthModal}
          className="mt-5 rounded-lg bg-purple-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-purple-500 cursor-pointer"
        >
          Sign In
        </button>
      </div>
    );
  }

  const handleAvatar = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    try {
      const compressed = await compressImageToDataUrl(file, 260, 90000);
      setPhotoURL(compressed);
      markDirty();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Avatar upload failed.');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSaved('');
    if (!user.emailVerified) {
      setError('Please verify your email address before editing your profile.');
      return;
    }
    if (username.trim().length < 2) {
      setError('Username must be at least 2 characters.');
      return;
    }
    setBusy(true);
    const now = new Date().toISOString();
    try {
      await updateDoc(doc(db, 'users', user.uid), {
        displayName: clampStr(displayName, 80),
        username: clampStr(username, 40),
        photoURL: photoURL || '',
        gameName: clampStr(gameName, 60),
        inGameId: clampStr(inGameId, 40),
        updatedAt: now,
      });
      await updateDoc(doc(db, 'usersPrivate', user.uid), {
        email: clampStr(user.email || '', 160),
        whatsapp: clampStr(whatsapp, 24),
        instagram: clampStr(instagram, 120),
        updatedAt: now,
      });
      await refreshUserDocs();
      onDirtyChange?.(false);
      setSaved('Profile updated successfully.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-8 pb-16 max-w-4xl">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-6">
        <div className="flex items-center gap-4">
          <div className="h-16 w-16 rounded-full border border-white/15 bg-[#100f17] overflow-hidden flex items-center justify-center shrink-0">
            {photoURL ? (
              <img src={photoURL} alt={displayName} className="h-full w-full object-cover" referrerPolicy="no-referrer" />
            ) : (
              <UserIcon className="w-7 h-7 text-zinc-500" />
            )}
          </div>
          <div>
            <h1 className="text-2xl font-bold text-white flex items-center gap-2 flex-wrap">
              <span>{profile?.displayName || user.displayName || 'Player'}</span>
              {isFounderAdmin && <FounderBadge />}
              {myModEntry && <ModeratorBadge symbol={myModEntry.symbol} label={myModEntry.symbolLabel} />}
              {profile?.isPremium && <PremiumBadge />}
            </h1>
            <div className="text-xs text-zinc-400 flex items-center gap-1.5 flex-wrap">
              <span className="inline-flex items-center gap-1">
                @{profile?.username || 'player'}
                {isFounderAdmin && <FounderBadge compact />}
                {myModEntry && <ModeratorBadge compact symbol={myModEntry.symbol} label={myModEntry.symbolLabel} />}
                {profile?.isPremium && <PremiumBadge compact />}
              </span>
              <span>· {user.email}</span>
              {isFounderAdmin && <span className="text-amber-300 font-semibold">· Founder Admin</span>}
              {!isFounderAdmin && isAdmin && <span className="text-indigo-300 font-medium">· Co-Admin</span>}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={logout}
          className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-white/5 px-4 py-2 text-xs font-medium text-zinc-200 hover:bg-white/10 cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          Sign Out
        </button>
      </div>

      {!user.emailVerified && (
        <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-4 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-100">
          <div className="flex items-center gap-2">
            <MailWarning className="w-4 h-4 shrink-0" />
            <span>Your email is not verified yet. Verify to unlock team registration & profile updates.</span>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={resendVerification} className="rounded-lg bg-amber-500/20 px-3 py-1.5 font-medium hover:bg-amber-500/30 cursor-pointer">
              Resend Email
            </button>
            <button type="button" onClick={refreshUserDocs} className="rounded-lg bg-white/10 px-3 py-1.5 font-medium hover:bg-white/20 cursor-pointer">
              I Verified
            </button>
          </div>
        </div>
      )}

      {/* Quick Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-px bg-white/10 border border-white/10 rounded-xl overflow-hidden">
        <div className="bg-[#100f17] p-4">
          <div className="text-xs text-zinc-400">Matches</div>
          <div className="mt-1 font-mono text-xl font-semibold text-white tabular-nums">{profile?.matchesPlayed ?? 0}</div>
        </div>
        <div className="bg-[#100f17] p-4">
          <div className="text-xs text-zinc-400">Wins</div>
          <div className="mt-1 font-mono text-xl font-semibold text-white tabular-nums">{profile?.wins ?? 0}</div>
        </div>
        <div className="bg-[#100f17] p-4">
          <div className="text-xs text-zinc-400">Kills</div>
          <div className="mt-1 font-mono text-xl font-semibold text-white tabular-nums">{profile?.kills ?? 0}</div>
        </div>
        <div className="bg-[#100f17] p-4">
          <div className="text-xs text-zinc-400">Reward Pts</div>
          <div className="mt-1 font-mono text-xl font-semibold text-amber-300 tabular-nums">{profile?.rewardPoints ?? 0}</div>
        </div>
        <div className="bg-[#100f17] p-4">
          <div className="text-xs text-zinc-400">Referral Code</div>
          <div className="mt-1 font-mono text-xs font-semibold text-purple-300 truncate">
            {profile?.referralCode || `NAMO-${user.uid.replace(/[^a-zA-Z0-9]/g, '').slice(0, 6).toUpperCase()}`}
          </div>
        </div>
        <div className="bg-[#100f17] p-4">
          <div className="text-xs text-zinc-400">Primary Team</div>
          <div className="mt-1 text-sm font-semibold text-purple-300 truncate">{profile?.primaryTeamName || 'Unassigned'}</div>
        </div>
      </div>

      {/* VIP Founder Contact for Active Premium Members */}
      {profile?.isPremium && (
        <div className="rounded-xl border border-amber-400/40 bg-gradient-to-r from-amber-500/10 via-purple-950/30 to-[#100f17] p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-300">
              <Crown className="w-4 h-4" />
              NAMO Premium Family — Direct Founder Contact
            </div>
            <p className="text-xs text-zinc-200">
              Priority assistance for scrim slots, tournaments, and team verification.
              {branding.contactPhone && branding.contactPhone.toLowerCase() !== 'coming soon'
                ? ` · Phone/WhatsApp: ${branding.contactPhone}`
                : ''}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <a
              href={`mailto:${ADMIN_EMAIL}`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/40 bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-200 hover:bg-amber-500/25"
            >
              <Mail className="w-3.5 h-3.5" />
              {ADMIN_EMAIL}
            </a>
            <a
              href={`mailto:${PREMIUM_INQUIRY_EMAIL}`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-purple-400/40 bg-purple-500/15 px-3 py-1.5 text-xs font-semibold text-purple-200 hover:bg-purple-500/25"
            >
              <Mail className="w-3.5 h-3.5" />
              {PREMIUM_INQUIRY_EMAIL}
            </a>
          </div>
        </div>
      )}

      {/* Published Certificates */}
      <section className="space-y-3">
        <h2 className="text-base font-semibold text-white flex items-center gap-2">
          <Award className="w-4 h-4 text-purple-400" />
          My Certificates
        </h2>
        {certificates.length === 0 ? (
          <div className="rounded-xl border border-white/10 bg-[#100f17] p-6 text-xs text-zinc-400">
            No published certificates yet. Verified tournament awards will appear here for download.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {certificates.map((c) => (
              <div key={c.id} className="rounded-xl border border-purple-500/30 bg-[#120f1c] p-5 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-[11px] font-mono text-purple-300">{c.certificateCode}</div>
                    <div className="font-bold text-white mt-0.5">{c.certType} Certificate</div>
                    <div className="text-xs text-zinc-300 mt-0.5">{c.tournamentName}</div>
                  </div>
                  <Award className="w-5 h-5 text-purple-400 shrink-0" />
                </div>
                <div className="text-xs text-zinc-400">
                  Awarded to <span className="text-white font-medium">{c.playerName}</span> ({c.teamName}) · {c.issueDate}
                </div>
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => void downloadCert(c, 'png')}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-purple-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-purple-500 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" /> PNG
                  </button>
                  <button
                    type="button"
                    onClick={() => void downloadCert(c, 'pdf')}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/10 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" /> PDF
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Off-screen certificate renderer for download */}
      {exportCert && (
        <div className="fixed -left-[9999px] top-0">
          <div
            ref={certRef}
            className="w-[820px] h-[520px] p-12 flex flex-col items-center justify-between text-center border-4"
            style={{
              backgroundColor: '#0c0a14',
              borderColor: exportCert.primaryColor || '#7c3aed',
              fontFamily: exportCert.fontFamily || 'Outfit, sans-serif',
              backgroundImage: exportCert.bgImageUrl ? `url(${exportCert.bgImageUrl})` : undefined,
              backgroundSize: 'cover',
              backgroundPosition: 'center',
            }}
          >
            <div className="flex items-center gap-4">
              {exportCert.showNamoLogo !== false && (
                <img src={branding.logoUrl || NAMO_LOGO_URL} alt="NAMO" className="h-14 w-14 rounded-xl object-cover border border-white/20" />
              )}
              <div className="text-left">
                <div className="text-xl font-bold text-white tracking-wider">{branding.siteName}</div>
                <div className="text-xs text-zinc-300 uppercase tracking-widest">{branding.tagline}</div>
              </div>
              {exportCert.eventLogoUrl && (
                <img src={exportCert.eventLogoUrl} alt="Event" className="h-14 w-14 rounded-xl object-cover border border-white/20" />
              )}
            </div>
            <div>
              <div className="text-sm uppercase tracking-[0.25em]" style={{ color: exportCert.primaryColor || '#a855f7' }}>
                {exportCert.certType} Certificate
              </div>
              <div className="mt-4 text-4xl font-bold text-white">{exportCert.playerName}</div>
              <div className="mt-1 text-lg text-zinc-200">{exportCert.teamName}</div>
              <div className="mt-4 text-base text-zinc-300">{exportCert.achievement}</div>
              <div className="mt-1 text-sm font-semibold text-white">{exportCert.tournamentName}</div>
            </div>
            <div className="w-full flex items-end justify-between text-xs text-zinc-300 pt-4 border-t border-white/15">
              <span>Date: {exportCert.issueDate}</span>
              <span className="font-mono">{exportCert.certificateCode}</span>
              <span>{exportCert.signatureText || `Founder, ${branding.siteName}`}</span>
            </div>
          </div>
        </div>
      )}

      {/* Edit Form */}
      <form onSubmit={handleSave} className="rounded-xl border border-white/10 bg-[#100f17] p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-semibold text-white">Edit Profile Information</h2>
          <label className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs text-zinc-200 hover:bg-white/10 cursor-pointer">
            <Upload className="w-3.5 h-3.5" />
            Change Photo
            <input type="file" accept="image/*" onChange={handleAvatar} className="hidden" />
          </label>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs text-zinc-400 mb-1">Full Name</label>
            <input type="text" value={displayName} onChange={(e) => { setDisplayName(e.target.value); markDirty(); }} className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white focus:border-purple-500 focus:outline-none" />
          </div>
          <div>
            <label className="block text-xs text-zinc-400 mb-1">Username</label>
            <input type="text" value={username} onChange={(e) => { setUsername(e.target.value); markDirty(); }} className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white focus:border-purple-500 focus:outline-none" />
          </div>
          <div>
            <label className="block text-xs text-zinc-400 mb-1">WhatsApp Number (Private)</label>
            <input type="tel" value={whatsapp} onChange={(e) => { setWhatsapp(e.target.value); markDirty(); }} placeholder="+91 98XXXXXXXX" className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white focus:border-purple-500 focus:outline-none" />
          </div>
          <div>
            <label className="block text-xs text-zinc-400 mb-1">Instagram Username or Link (Optional)</label>
            <input type="text" value={instagram} onChange={(e) => { setInstagram(e.target.value); markDirty(); }} placeholder="@handle or https://..." className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white focus:border-purple-500 focus:outline-none" />
          </div>
          <div>
            <label className="block text-xs text-zinc-400 mb-1">Primary Game</label>
            <select value={gameName} onChange={(e) => { setGameName(e.target.value); markDirty(); }} className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white focus:border-purple-500 focus:outline-none">
              <option value="Free Fire MAX">Free Fire MAX</option>
              <option value="BGMI">BGMI</option>
              <option value="COD Mobile">COD Mobile</option>
              <option value="Valorant">Valorant</option>
            </select>
          </div>
          <div>
            <label className="block text-xs text-zinc-400 mb-1">In-Game ID</label>
            <input type="text" value={inGameId} onChange={(e) => { setInGameId(e.target.value); markDirty(); }} placeholder="1234567890" className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm font-mono text-white focus:border-purple-500 focus:outline-none" />
          </div>
        </div>

        {error && <div className="text-xs text-red-300">{error}</div>}
        {saved && (
          <div className="flex items-center gap-2 text-xs text-emerald-300">
            <CheckCircle2 className="w-4 h-4" />
            <span>{saved}</span>
          </div>
        )}

        <div className="flex justify-end">
          <button type="submit" disabled={busy} className="rounded-lg bg-purple-600 px-5 py-2 text-sm font-semibold text-white hover:bg-purple-500 disabled:opacity-50 cursor-pointer">
            {busy ? 'Saving...' : 'Save Profile'}
          </button>
        </div>
      </form>

      {/* Registration History */}
      <section className="space-y-3">
        <h2 className="text-base font-semibold text-white">Registration History</h2>
        {myRegistrations.length === 0 ? (
          <div className="rounded-xl border border-white/10 bg-[#100f17] p-6 text-xs text-zinc-400">
            You have not entered any tournaments or scrims yet.
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-white/10 bg-[#100f17]">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-white/10 text-left text-xs text-zinc-400">
                  <th className="px-4 py-3 font-medium">Code</th>
                  <th className="px-4 py-3 font-medium">Event</th>
                  <th className="px-4 py-3 font-medium">Team</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {myRegistrations.map((r) => (
                  <tr key={r.id}>
                    <td className="px-4 py-3 font-mono text-xs text-purple-300">{r.registrationCode}</td>
                    <td className="px-4 py-3 text-white">{r.eventTitle}</td>
                    <td className="px-4 py-3 text-zinc-300">{r.teamName}</td>
                    <td className="px-4 py-3 capitalize text-zinc-200">{r.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
