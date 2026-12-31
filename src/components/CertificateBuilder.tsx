import React, { useEffect, useRef, useState } from 'react';
import { collection, deleteDoc, doc, getDocs, limit, query, setDoc } from 'firebase/firestore';
import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
import { Award, Download, Trash2, Upload } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { logAdminAction, pushNotification } from '../lib/firestoreService';
import { NAMO_LOGO_URL, clampStr, compressImageToDataUrl, makeSafeId } from '../lib/validation';
import type { CertificateDoc, CertificateType, EsportsEvent, UserProfile } from '../types';

const CERT_TYPES: CertificateType[] = [
  'Winner',
  'Runner-up',
  'Third Place',
  'MVP',
  'Participation',
  'Best Team',
  'Custom Recognition',
];

interface Props {
  events: EsportsEvent[];
  usersList: UserProfile[];
  adminEmail: string;
  onFlash: (msg: string, isErr?: boolean) => void;
}

export const CertificateBuilder: React.FC<Props> = ({ events, usersList, adminEmail, onFlash }) => {
  const [certs, setCerts] = useState<CertificateDoc[]>([]);
  const [certType, setCertType] = useState<CertificateType>('Winner');
  const [eventId, setEventId] = useState('');
  const [tournamentName, setTournamentName] = useState('NAMO Free Fire MAX Open Cup');
  const [teamName, setTeamName] = useState('Phantom Force');
  const [playerName, setPlayerName] = useState('Champion Player');
  const [ownerUid, setOwnerUid] = useState('');
  const [achievement, setAchievement] = useState('1st Place — Grand Finals Champion');
  const [issueDate, setIssueDate] = useState(new Date().toISOString().slice(0, 10));
  const [signatureText, setSignatureText] = useState('Founder, NAMO ORG');
  const [primaryColor, setPrimaryColor] = useState('#7c3aed');
  const [accentColor, setAccentColor] = useState('#e4e4e7');
  const [bgImageUrl, setBgImageUrl] = useState('');
  const [eventLogoUrl, setEventLogoUrl] = useState('');
  const [showNamoLogo, setShowNamoLogo] = useState(true);
  const [fontFamily, setFontFamily] = useState('Outfit, sans-serif');
  const [certCode, setCertCode] = useState(() => `NAMO-CERT-${Math.random().toString(36).slice(2, 7).toUpperCase()}`);
  const previewRef = useRef<HTMLDivElement>(null);

  const loadCerts = async () => {
    try {
      const snap = await getDocs(query(collection(db, 'certificates'), limit(60)));
      setCerts(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CertificateDoc, 'id'>) })));
    } catch (err) {
      console.warn('Certificates load warning:', err);
    }
  };

  useEffect(() => {
    void loadCerts();
  }, []);

  const uploadImg = async (file: File | undefined, target: 'bg' | 'event') => {
    if (!file) return;
    try {
      const dataUrl = await compressImageToDataUrl(file, 640, 120000);
      if (target === 'bg') setBgImageUrl(dataUrl);
      else setEventLogoUrl(dataUrl);
    } catch (err) {
      onFlash(err instanceof Error ? err.message : 'Image upload failed.', true);
    }
  };

  const handlePublish = async (published: boolean) => {
    const id = makeSafeId('cert');
    const now = new Date().toISOString();
    const code = `NAMO-CERT-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
    setCertCode(code);
    try {
      await setDoc(doc(db, 'certificates', id), {
        certificateCode: code,
        certType,
        eventId: eventId || '',
        tournamentName: clampStr(tournamentName, 120),
        teamName: clampStr(teamName, 80),
        playerName: clampStr(playerName, 80),
        ownerUid: ownerUid || '',
        achievement: clampStr(achievement, 160),
        issueDate: clampStr(issueDate, 40),
        signatureText: clampStr(signatureText, 80),
        bgImageUrl: bgImageUrl || '',
        eventLogoUrl: eventLogoUrl || '',
        showNamoLogo,
        primaryColor,
        accentColor,
        fontFamily,
        published,
        createdAt: now,
        updatedAt: now,
      });
      await logAdminAction({
        action: published ? 'Publish Certificate' : 'Save Certificate Draft',
        module: 'Certificates',
        targetId: id,
        targetLabel: `${certType} — ${teamName}`,
        details: `Issued ${code} for ${playerName} (${tournamentName}).`,
        adminEmail,
      });
      if (published && ownerUid) {
        await pushNotification({
          title: 'Certificate Available!',
          message: `Your ${certType} certificate (${code}) for ${tournamentName} is ready in My Profile.`,
          category: 'certificate',
          targetAudience: 'user',
          targetId: ownerUid,
          createdBy: adminEmail,
        });
      }
      onFlash(`Certificate ${code} ${published ? 'published to profile' : 'saved as draft'}.`);
      await loadCerts();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `certificates/${id}`);
    }
  };

  const downloadPNG = async () => {
    if (!previewRef.current) return;
    const canvas = await html2canvas(previewRef.current, { scale: 2, backgroundColor: '#09090d' });
    const a = document.createElement('a');
    a.download = `${certCode}.png`;
    a.href = canvas.toDataURL('image/png');
    a.click();
  };

  const downloadPDF = async () => {
    if (!previewRef.current) return;
    const canvas = await html2canvas(previewRef.current, { scale: 2, backgroundColor: '#09090d' });
    const pdf = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
    const w = pdf.internal.pageSize.getWidth();
    const h = (canvas.height * w) / canvas.width;
    pdf.addImage(canvas.toDataURL('image/png'), 'PNG', 0, Math.max(0, (pdf.internal.pageSize.getHeight() - h) / 2), w, h);
    pdf.save(`${certCode}.pdf`);
  };

  const autoGenerateTop3 = async () => {
    if (!eventId) {
      onFlash('Select a tournament/scrim first to auto-generate certificates.', true);
      return;
    }
    const ev = events.find((e) => e.id === eventId);
    if (!ev) return;
    const presets: { type: CertificateType; label: string }[] = [
      { type: 'Winner', label: '1st Place — Champion' },
      { type: 'Runner-up', label: '2nd Place — Runner-up' },
      { type: 'Third Place', label: '3rd Place — Podium Finisher' },
    ];
    const now = new Date().toISOString();
    try {
      for (const p of presets) {
        const id = makeSafeId('cert');
        await setDoc(doc(db, 'certificates', id), {
          certificateCode: `NAMO-CERT-${Math.random().toString(36).slice(2, 7).toUpperCase()}`,
          certType: p.type,
          eventId: ev.id,
          tournamentName: ev.title,
          teamName: `${p.type} Squad`,
          playerName: 'Verified Winner',
          ownerUid: '',
          achievement: p.label,
          issueDate: now.slice(0, 10),
          signatureText: 'Founder, NAMO ORG',
          showNamoLogo: true,
          primaryColor,
          accentColor,
          fontFamily,
          published: false,
          createdAt: now,
          updatedAt: now,
        });
      }
      onFlash(`Auto-generated Winner, Runner-up & Third Place certificate drafts for "${ev.title}".`);
      await loadCerts();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'certificates/auto');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-white">Certificate Template Builder</h2>
          <p className="text-xs text-zinc-400">Design, download PDF/PNG, auto-generate after results, and publish to player profiles.</p>
        </div>
        <button
          type="button"
          onClick={autoGenerateTop3}
          className="inline-flex items-center gap-1.5 rounded-lg border border-purple-500/40 bg-purple-500/10 px-3.5 py-2 text-xs font-medium text-purple-200 hover:bg-purple-500/20 cursor-pointer"
        >
          <Award className="w-3.5 h-3.5" /> Auto-Generate Top 3 Drafts
        </button>
      </div>

      {/* Live Preview */}
      <div
        ref={previewRef}
        className="relative overflow-hidden rounded-xl border-2 p-8 sm:p-12 text-center bg-[#0d0a16]"
        style={{ borderColor: primaryColor, fontFamily }}
      >
        {bgImageUrl && (
          <img src={bgImageUrl} alt="" className="absolute inset-0 h-full w-full object-cover opacity-25" />
        )}
        <div className="relative z-10 space-y-4">
          <div className="flex items-center justify-center gap-4">
            {showNamoLogo && (
              <img src={NAMO_LOGO_URL} alt="NAMO ORG" className="h-12 w-12 rounded-lg object-cover border border-white/20" />
            )}
            {eventLogoUrl && (
              <img src={eventLogoUrl} alt="Event" className="h-12 w-12 rounded-lg object-cover border border-white/20" />
            )}
          </div>
          <div className="text-xs uppercase tracking-[0.28em]" style={{ color: primaryColor }}>
            NAMO ORG · OFFICIAL {certType} CERTIFICATE
          </div>
          <div className="text-3xl sm:text-4xl font-bold text-white tracking-tight">
            {playerName || 'Player Name'}
          </div>
          <div className="text-sm" style={{ color: accentColor }}>
            Squad: <strong className="text-white">{teamName}</strong> · {achievement}
          </div>
          <div className="text-base font-semibold text-white">{tournamentName}</div>

          <div className="mt-8 pt-6 border-t border-white/15 flex flex-wrap items-end justify-between gap-4 text-xs text-zinc-300">
            <div className="text-left">
              <div className="text-zinc-500">Issue Date</div>
              <div className="font-mono text-white">{issueDate}</div>
            </div>
            <div className="text-center font-mono text-[11px] text-zinc-400">{certCode}</div>
            <div className="text-right">
              <div className="font-semibold italic text-white">{signatureText}</div>
              <div className="text-zinc-500">Authorized Signature</div>
            </div>
          </div>
        </div>
      </div>

      {/* Controls */}
      <div className="rounded-xl border border-white/10 bg-[#100f17] p-5 grid grid-cols-1 md:grid-cols-3 gap-3">
        <select value={certType} onChange={(e) => setCertType(e.target.value as CertificateType)} className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-xs text-white">
          {CERT_TYPES.map((t) => <option key={t} value={t}>{t} Certificate</option>)}
        </select>
        <select
          value={eventId}
          onChange={(e) => {
            setEventId(e.target.value);
            const ev = events.find((x) => x.id === e.target.value);
            if (ev) setTournamentName(ev.title);
          }}
          className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-xs text-white"
        >
          <option value="">Link to Event (Optional)</option>
          {events.map((ev) => <option key={ev.id} value={ev.id}>{ev.title}</option>)}
        </select>
        <select value={ownerUid} onChange={(e) => setOwnerUid(e.target.value)} className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-xs text-white">
          <option value="">Assign to Player Profile (Optional)</option>
          {usersList.map((u) => <option key={u.uid} value={u.uid}>{u.displayName} (@{u.username})</option>)}
        </select>
        <input value={tournamentName} onChange={(e) => setTournamentName(e.target.value)} placeholder="Tournament Name" className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-xs text-white" />
        <input value={teamName} onChange={(e) => setTeamName(e.target.value)} placeholder="Winner Team Name" className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-xs text-white" />
        <input value={playerName} onChange={(e) => setPlayerName(e.target.value)} placeholder="Player Name" className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-xs text-white" />
        <input value={achievement} onChange={(e) => setAchievement(e.target.value)} placeholder="Achievement / Rank" className="md:col-span-2 rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-xs text-white" />
        <input type="date" value={issueDate} onChange={(e) => setIssueDate(e.target.value)} className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-xs text-white" />
        <input value={signatureText} onChange={(e) => setSignatureText(e.target.value)} placeholder="Authorized Signature" className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-xs text-white" />
        <select value={fontFamily} onChange={(e) => setFontFamily(e.target.value)} className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-xs text-white">
          <option value="Outfit, sans-serif">Outfit (Modern Esports)</option>
          <option value="Georgia, serif">Classic Serif</option>
          <option value="JetBrains Mono, monospace">Technical Mono</option>
        </select>
        <div className="flex items-center gap-3 text-xs text-zinc-300">
          <label className="flex items-center gap-1.5">Primary <input type="color" value={primaryColor} onChange={(e) => setPrimaryColor(e.target.value)} className="h-6 w-6 bg-transparent" /></label>
          <label className="flex items-center gap-1.5">Accent <input type="color" value={accentColor} onChange={(e) => setAccentColor(e.target.value)} className="h-6 w-6 bg-transparent" /></label>
          <label className="flex items-center gap-1.5"><input type="checkbox" checked={showNamoLogo} onChange={(e) => setShowNamoLogo(e.target.checked)} /> Logo</label>
        </div>
        <div className="md:col-span-3 flex flex-wrap gap-2 items-center pt-1">
          <label className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs text-zinc-200 cursor-pointer">
            <Upload className="w-3.5 h-3.5" /> Background Image
            <input type="file" accept="image/*" onChange={(e) => uploadImg(e.target.files?.[0], 'bg')} className="hidden" />
          </label>
          <label className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs text-zinc-200 cursor-pointer">
            <Upload className="w-3.5 h-3.5" /> Event Logo
            <input type="file" accept="image/*" onChange={(e) => uploadImg(e.target.files?.[0], 'event')} className="hidden" />
          </label>
          <div className="ml-auto flex flex-wrap gap-2">
            <button type="button" onClick={downloadPNG} className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-1.5 text-xs text-white hover:bg-white/10 cursor-pointer"><Download className="w-3.5 h-3.5" /> PNG</button>
            <button type="button" onClick={downloadPDF} className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-1.5 text-xs text-white hover:bg-white/10 cursor-pointer"><Download className="w-3.5 h-3.5" /> PDF</button>
            <button type="button" onClick={() => handlePublish(false)} className="rounded-lg border border-purple-500/40 bg-purple-500/10 px-3 py-1.5 text-xs text-purple-200 cursor-pointer">Save Draft</button>
            <button type="button" onClick={() => handlePublish(true)} className="rounded-lg bg-purple-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-purple-500 cursor-pointer">Publish Certificate</button>
          </div>
        </div>
      </div>

      {/* Issued Certificates */}
      {certs.length > 0 && (
        <div className="overflow-x-auto rounded-xl border border-white/10 bg-[#100f17]">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-white/10 text-left text-zinc-400">
                <th className="p-3">ID</th>
                <th className="p-3">Type</th>
                <th className="p-3">Player / Team</th>
                <th className="p-3">Event</th>
                <th className="p-3">Status</th>
                <th className="p-3 text-right">Delete</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {certs.map((c) => (
                <tr key={c.id}>
                  <td className="p-3 font-mono text-purple-300">{c.certificateCode}</td>
                  <td className="p-3 text-white">{c.certType}</td>
                  <td className="p-3 text-zinc-300">{c.playerName} · {c.teamName}</td>
                  <td className="p-3 text-zinc-300">{c.tournamentName}</td>
                  <td className="p-3">{c.published ? <span className="text-emerald-400">Published</span> : <span className="text-zinc-400">Draft</span>}</td>
                  <td className="p-3 text-right">
                    <button
                      type="button"
                      onClick={async () => {
                        if (window.confirm(`Delete certificate ${c.certificateCode}?`)) {
                          await deleteDoc(doc(db, 'certificates', c.id));
                          await loadCerts();
                        }
                      }}
                      className="text-zinc-500 hover:text-red-400 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5 inline" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
