import React, { useState } from 'react';
import { doc, setDoc } from 'firebase/firestore';
import { CheckCircle2, Handshake, Mail, ShieldCheck, Upload } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { clampStr, compressImageToDataUrl, makeSafeId } from '../lib/validation';

export const CollabPage: React.FC = () => {
  const { user, profile, collabConfig, branding } = useAuth();
  const [name, setName] = useState(profile?.displayName || user?.displayName || '');
  const [organization, setOrganization] = useState('');
  const [email, setEmail] = useState(user?.email || '');
  const [whatsapp, setWhatsapp] = useState('');
  const [proposal, setProposal] = useState('');
  const [bannerUrl, setBannerUrl] = useState('');
  const [agreedRules, setAgreedRules] = useState(false);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const handleBannerUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    try {
      const url = await compressImageToDataUrl(file, 640, 120000);
      setBannerUrl(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Image upload failed.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!name.trim() || !organization.trim() || !email.trim() || !proposal.trim()) {
      setError('Please complete all required fields.');
      return;
    }
    if (!agreedRules) {
      setError('Please read and agree to the Collaboration Rules before submitting.');
      return;
    }
    setBusy(true);
    const id = makeSafeId('collab');
    const now = new Date().toISOString();
    try {
      await setDoc(doc(db, 'collabRequests', id), {
        name: clampStr(name, 80),
        organization: clampStr(organization, 100),
        email: clampStr(email, 160),
        ...(whatsapp.trim() ? { whatsapp: clampStr(whatsapp, 30) } : {}),
        proposal: clampStr(proposal, 1500),
        ...(bannerUrl ? { bannerUrl } : {}),
        agreedRules: true,
        status: 'pending',
        createdAt: now,
        updatedAt: now,
      });
      setSubmitted(true);
      setOrganization('');
      setWhatsapp('');
      setProposal('');
      setBannerUrl('');
      setAgreedRules(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `collabRequests/${id}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-8 pb-16 max-w-5xl">
      {/* Editable Collaboration Banner */}
      <section className="relative overflow-hidden rounded-2xl border border-purple-500/30 bg-[#0d0b14] min-h-[240px] flex items-end">
        {collabConfig.bannerUrl && (
          <img
            src={collabConfig.bannerUrl}
            alt={collabConfig.title}
            className="absolute inset-0 h-full w-full object-cover object-center opacity-55"
            referrerPolicy="no-referrer"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#09090d] via-[#09090d]/70 to-transparent" />
        <div className="relative z-10 p-6 sm:p-10 max-w-2xl">
          <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-purple-300">
            <Handshake className="w-4 h-4" />
            Partnerships & Collaborations
          </div>
          <h1 className="mt-2 text-3xl sm:text-4xl font-bold text-white tracking-tight">
            {collabConfig.title || `Collaborate with ${branding.siteName}`}
          </h1>
          <p className="mt-2.5 text-sm text-zinc-200 leading-relaxed">
            {collabConfig.description}
          </p>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Collaboration Rules & Contact */}
        <div className="lg:col-span-5 space-y-5">
          <div className="rounded-xl border border-white/10 bg-[#100f17] p-6 space-y-3">
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-purple-400" />
              Collaboration Rules & Terms
            </h2>
            <p className="text-xs text-zinc-300 leading-relaxed whitespace-pre-line">
              {collabConfig.rulesText}
            </p>
          </div>

          <div className="rounded-xl border border-white/10 bg-[#100f17] p-6 space-y-2.5 text-xs">
            <div className="font-semibold text-white">Direct Partnership Email</div>
            <a
              href={`mailto:${collabConfig.contactEmail || branding.contactEmail}`}
              className="inline-flex items-center gap-2 text-purple-300 hover:text-purple-200 font-mono break-all"
            >
              <Mail className="w-3.5 h-3.5 shrink-0" />
              {collabConfig.contactEmail || branding.contactEmail}
            </a>
            <p className="text-zinc-400 leading-relaxed pt-1">
              After submitting your proposal, our Founder Admin reviews the request and calls or emails you back.
            </p>
          </div>
        </div>

        {/* Collaboration Request Form */}
        <div className="lg:col-span-7 rounded-xl border border-white/10 bg-[#100f17] p-6 sm:p-8">
          {submitted ? (
            <div className="space-y-4 text-center py-6">
              <CheckCircle2 className="w-10 h-10 text-emerald-400 mx-auto" />
              <h2 className="text-xl font-bold text-white">Collaboration Request Sent!</h2>
              <p className="text-sm text-zinc-300 leading-relaxed max-w-md mx-auto">
                {collabConfig.callbackMessage}
              </p>
              <button
                type="button"
                onClick={() => setSubmitted(false)}
                className="rounded-lg bg-purple-600 px-5 py-2 text-xs font-semibold text-white hover:bg-purple-500 cursor-pointer"
              >
                Submit Another Request
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <h2 className="text-lg font-bold text-white">Request a Collaboration</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
                <div>
                  <label className="text-zinc-400 block mb-1">Your Name *</label>
                  <input
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Full name"
                    className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2.5 text-sm text-white focus:border-purple-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-zinc-400 block mb-1">Brand / Org / Channel *</label>
                  <input
                    required
                    value={organization}
                    onChange={(e) => setOrganization(e.target.value)}
                    placeholder="Your organization or handle"
                    className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2.5 text-sm text-white focus:border-purple-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-zinc-400 block mb-1">Contact Email *</label>
                  <input
                    required
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="partner@brand.com"
                    className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2.5 text-sm text-white focus:border-purple-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-zinc-400 block mb-1">WhatsApp / Phone (for callback)</label>
                  <input
                    type="tel"
                    value={whatsapp}
                    onChange={(e) => setWhatsapp(e.target.value)}
                    placeholder="+91 98XXXXXXXX"
                    className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2.5 text-sm text-white focus:border-purple-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="text-xs">
                <label className="text-zinc-400 block mb-1">Collaboration Proposal *</label>
                <textarea
                  required
                  rows={4}
                  maxLength={1500}
                  value={proposal}
                  onChange={(e) => setProposal(e.target.value)}
                  placeholder="Describe your event idea, sponsorship, creator match, timeline, or deliverables..."
                  className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2.5 text-sm text-white focus:border-purple-500 focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center gap-3 text-xs">
                <label className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-zinc-200 hover:bg-white/10 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  Attach Brand Banner / Logo (Optional)
                  <input type="file" accept="image/*" onChange={handleBannerUpload} className="hidden" />
                </label>
                {bannerUrl && <span className="text-emerald-300">Image attached</span>}
              </div>

              <label className="flex items-start gap-2.5 rounded-lg border border-purple-500/30 bg-[#09090d] p-3 text-xs text-zinc-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={agreedRules}
                  onChange={(e) => setAgreedRules(e.target.checked)}
                  className="mt-0.5 accent-purple-500"
                />
                <span>
                  I have read and agree to the Collaboration Rules & Terms listed on this page.
                </span>
              </label>

              {error && <div className="text-xs text-red-300">{error}</div>}

              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-lg bg-purple-600 py-2.5 text-sm font-semibold text-white hover:bg-purple-500 disabled:opacity-50 cursor-pointer"
              >
                {busy ? 'Submitting Proposal...' : 'Submit Collaboration Request'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
