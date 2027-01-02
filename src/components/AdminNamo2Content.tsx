import React, { useEffect, useRef, useState } from 'react';
import html2canvas from 'html2canvas';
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
  Bell,
  Camera,
  Copy,
  FilePlus2,
  Globe,
  Image as ImageIcon,
  Palette,
  Share2,
  Ticket,
  Trash2,
  Video,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { db } from '../lib/firebase';
import { logAdminAction, pushNotification } from '../lib/firestoreService';
import {
  COUNTRY_LOCATION_PRESETS,
  DEFAULT_SOCIAL_LINKS,
  DEFAULT_THEME,
  TOURNAMENT_SCOPES,
} from '../lib/siteDefaults';
import { clampStr, formatDateTime, makeSafeId, sanitizeUrl } from '../lib/validation';
import type {
  EsportsEvent,
  MediaAsset,
  SavedThemePreset,
  SlotBookingRecord,
  SocialLinksConfig,
  UpdateAnnouncement,
} from '../types';

export type ContentSection =
  | 'wizardDrafts'
  | 'bookings'
  | 'mediaHub'
  | 'updatesMgr'
  | 'socialMgr'
  | 'themeBuilder2'
  | 'recorder';

interface AdminNamo2ContentProps {
  section: ContentSection;
  events: EsportsEvent[];
  onRefreshPublic: () => void;
}

export const AdminNamo2Content: React.FC<AdminNamo2ContentProps> = ({
  section,
  events,
  onRefreshPublic,
}) => {
  const { user, isAdmin, theme, socialLinks } = useAuth();
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  // Guided Tournament Wizard & Drafts
  const [wTitle, setWTitle] = useState('');
  const [wType, setWType] = useState<'tournament' | 'scrim'>('tournament');
  const [wGame, setWGame] = useState('Free Fire MAX');
  const [wScope, setWScope] = useState<'global' | 'regional' | 'national' | 'state' | 'city' | 'local'>('national');
  const [wCountry, setWCountry] = useState('India');
  const [wState, setWState] = useState('Maharashtra');
  const [wCity, setWCity] = useState('Mumbai');
  const [wVenueType, setWVenueType] = useState<'online' | 'lan'>('online');
  const [wVenue, setWVenue] = useState('');
  const [wEntryType, setWEntryType] = useState<'free' | 'paid'>('free');
  const [wFee, setWFee] = useState('Free');
  const [wPrize, setWPrize] = useState('₹5,000');
  const [wDate, setWDate] = useState('2027-02-01');
  const [wTime, setWTime] = useState('20:00 IST');
  const [wSlots, setWSlots] = useState('24');
  const [wUnlimited, setWUnlimited] = useState(false);
  const [wShowPublic, setWShowPublic] = useState(true);
  const [wScheduledAt, setWScheduledAt] = useState('');
  const [wDesc, setWDesc] = useState('');

  // Slot Bookings
  const [bookings, setBookings] = useState<SlotBookingRecord[]>([]);
  const [bkEventId, setBkEventId] = useState('');
  const [bkUserName, setBkUserName] = useState('');
  const [bkTeamName, setBkTeamName] = useState('');
  const [bkSlotNum, setBkSlotNum] = useState('1');

  // Media Hub
  const [mediaList, setMediaList] = useState<MediaAsset[]>([]);
  const [mTitle, setMTitle] = useState('');
  const [mCat, setMCat] = useState<MediaAsset['category']>('poster');
  const [mUrl, setMUrl] = useState('');

  // Update Center
  const [updates, setUpdates] = useState<UpdateAnnouncement[]>([]);
  const [uTitle, setUTitle] = useState('');
  const [uDesc, setUDesc] = useState('');
  const [uCat, setUCat] = useState<UpdateAnnouncement['category']>('feature');
  const [uMediaUrl, setUMediaUrl] = useState('');
  const [uMediaType, setUMediaType] = useState<'image' | 'video'>('image');
  const [uLink, setULink] = useState('');

  // Social Media
  const [socDraft, setSocDraft] = useState<SocialLinksConfig>(socialLinks || DEFAULT_SOCIAL_LINKS);
  const [promoTitle, setPromoTitle] = useState('');
  const [promoPlat, setPromoPlat] = useState('Instagram');
  const [promoUrl, setPromoUrl] = useState('');
  const [promoCaption, setPromoCaption] = useState('');

  // Custom Theme Builder 2.0
  const [savedThemes, setSavedThemes] = useState<SavedThemePreset[]>([]);
  const [thName, setThName] = useState('Midnight Purple Pro');
  const [thBg, setThBg] = useState(theme.bgColor || '#09090d');
  const [thSurface, setThSurface] = useState(theme.surfaceColor || '#100f17');
  const [thPrimary, setThPrimary] = useState(theme.primaryColor || '#7c3aed');
  const [thSecondary, setThSecondary] = useState(theme.secondaryColor || '#a855f7');
  const [thText, setThText] = useState(theme.textColor || '#f4f4f7');
  const [thFontSize, setThFontSize] = useState('14px');
  const [thAnim, setThAnim] = useState('subtle_glow');
  const [thBgMedia, setThBgMedia] = useState('');

  // Recorder & Docs
  const [recording, setRecording] = useState(false);
  const [recUrl, setRecUrl] = useState('');
  const mediaRecRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  useEffect(() => {
    setSocDraft({ ...DEFAULT_SOCIAL_LINKS, ...socialLinks });
  }, [socialLinks]);

  useEffect(() => {
    if (!isAdmin) return;
    if (section === 'bookings') {
      void getDocs(query(collection(db, 'bookings'), orderBy('createdAt', 'desc'), limit(100)))
        .then((s) => setBookings(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SlotBookingRecord, 'id'>) }))))
        .catch(() => undefined);
    }
    if (section === 'mediaHub') {
      void getDocs(query(collection(db, 'mediaAssets'), orderBy('createdAt', 'desc'), limit(80)))
        .then((s) => setMediaList(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MediaAsset, 'id'>) }))))
        .catch(() => undefined);
    }
    if (section === 'updatesMgr') {
      void getDocs(query(collection(db, 'updateCenter'), orderBy('createdAt', 'desc'), limit(60)))
        .then((s) => setUpdates(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<UpdateAnnouncement, 'id'>) }))))
        .catch(() => undefined);
    }
    if (section === 'themeBuilder2') {
      void getDocs(query(collection(db, 'savedThemes'), orderBy('updatedAt', 'desc'), limit(30)))
        .then((s) => setSavedThemes(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SavedThemePreset, 'id'>) }))))
        .catch(() => undefined);
    }
  }, [section, isAdmin]);

  const flash = (text: string, isErr = false) => {
    if (isErr) {
      setErr(text);
      setMsg('');
    } else {
      setMsg(text);
      setErr('');
    }
  };

  const stateOptions = Object.keys(COUNTRY_LOCATION_PRESETS[wCountry] || { Other: ['Main City'] });
  const cityOptions = COUNTRY_LOCATION_PRESETS[wCountry]?.[wState] || ['Main City'];

  const handleSaveWizardEvent = async (asDraft: boolean) => {
    if (!user || !wTitle.trim()) {
      flash('Enter a tournament or scrim title first.', true);
      return;
    }
    setBusy(true);
    try {
      const id = makeSafeId(wType === 'scrim' ? 'scrim' : 'evt');
      const now = new Date().toISOString();
      await setDoc(doc(db, 'events', id), {
        title: clampStr(wTitle, 120),
        eventType: wType,
        game: clampStr(wGame, 60),
        format: '4v4 Squad',
        description: clampStr(wDesc, 2000),
        prizePool: clampStr(wPrize, 60),
        registrationFee: wEntryType === 'free' ? 'Free' : clampStr(wFee, 40),
        entryType: wEntryType,
        eventDate: clampStr(wDate, 30),
        eventTime: clampStr(wTime, 30),
        totalSlots: wUnlimited ? 9999 : Math.max(1, Number(wSlots) || 24),
        filledSlots: 0,
        unlimitedSlots: wUnlimited,
        showSlotsPublicly: wShowPublic,
        status: asDraft ? 'draft' : 'open',
        isDraft: asDraft,
        scheduledPublishAt: wScheduledAt || '',
        scope: wScope,
        country: wCountry,
        state: wState,
        city: wCity,
        venueType: wVenueType,
        venue: clampStr(wVenue, 160),
        createdAt: now,
        updatedAt: now,
      });
      await logAdminAction({
        action: asDraft ? 'Save Draft Event' : 'Publish Guided Event',
        module: 'Events',
        targetId: id,
        targetLabel: wTitle,
        details: `${wScope.toUpperCase()} ${wVenueType} event in ${wCity}, ${wState}, ${wCountry}. Draft=${asDraft}.`,
        adminEmail: user.email,
      });
      setWTitle('');
      setWDesc('');
      flash(asDraft ? 'Saved privately as Draft (visible only to Admins/Mods).' : 'Published live!');
      onRefreshPublic();
    } catch (error) {
      flash(error instanceof Error ? error.message : 'Save failed.', true);
    } finally {
      setBusy(false);
    }
  };

  const handlePublishDraft = async (ev: EsportsEvent) => {
    try {
      await updateDoc(doc(db, 'events', ev.id), {
        isDraft: false,
        status: 'open',
        updatedAt: new Date().toISOString(),
      });
      flash(`Published "${ev.title}" live.`);
      onRefreshPublic();
    } catch (error) {
      flash(error instanceof Error ? error.message : 'Publish failed.', true);
    }
  };

  const handleDuplicateEvent = async (ev: EsportsEvent) => {
    if (!user) return;
    try {
      const id = makeSafeId(ev.eventType === 'scrim' ? 'scrim' : 'evt');
      const now = new Date().toISOString();
      const { id: _old, ...rest } = ev;
      await setDoc(doc(db, 'events', id), {
        ...rest,
        title: `${ev.title} (Copy)`.slice(0, 120),
        status: 'draft',
        isDraft: true,
        filledSlots: 0,
        createdAt: now,
        updatedAt: now,
      });
      flash(`Duplicated "${ev.title}" into Drafts.`);
      onRefreshPublic();
    } catch (error) {
      flash(error instanceof Error ? error.message : 'Duplicate failed.', true);
    }
  };

  const handleArchiveDeleteEvent = async (ev: EsportsEvent) => {
    if (!user) return;
    try {
      const archId = makeSafeId('arch');
      await setDoc(doc(db, 'archivedEvents', archId), {
        originalEventId: ev.id,
        title: ev.title,
        eventType: ev.eventType,
        game: ev.game,
        eventDate: ev.eventDate,
        deletedBy: user.email || 'Admin',
        snapshotJson: JSON.stringify(ev).slice(0, 15000),
        archivedAt: new Date().toISOString(),
      });
      await deleteDoc(doc(db, 'events', ev.id));
      await logAdminAction({
        action: 'Archive & Delete Event',
        module: 'Events',
        targetId: ev.id,
        targetLabel: ev.title,
        details: 'Archived snapshot before deleting event.',
        adminEmail: user.email,
      });
      flash(`Archived snapshot & removed "${ev.title}".`);
      onRefreshPublic();
    } catch (error) {
      flash(error instanceof Error ? error.message : 'Archive delete failed.', true);
    }
  };

  const handleCreateBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !bkEventId || !bkUserName.trim()) return;
    const ev = events.find((x) => x.id === bkEventId);
    if (!ev) return;
    try {
      const id = makeSafeId('bk');
      const now = new Date().toISOString();
      const bookingCode = `BK-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
      const rec: Omit<SlotBookingRecord, 'id'> = {
        bookingCode,
        eventId: ev.id,
        eventTitle: ev.title,
        userId: user.uid,
        userName: clampStr(bkUserName, 80),
        teamName: clampStr(bkTeamName, 80),
        slotNumber: Math.max(1, Number(bkSlotNum) || 1),
        status: 'confirmed',
        createdAt: now,
        updatedAt: now,
      };
      await setDoc(doc(db, 'bookings', id), rec);
      setBookings((prev) => [{ id, ...rec }, ...prev]);
      await pushNotification({
        title: `Slot Confirmed (${bookingCode})`,
        message: `${rec.teamName || rec.userName} booked Slot #${rec.slotNumber} in ${ev.title}.`,
        category: 'registration',
        targetAudience: 'all',
        createdBy: user.email || 'Admin',
      });
      setBkUserName('');
      setBkTeamName('');
      flash(`Created Booking ${bookingCode} and notified.`);
    } catch (error) {
      flash(error instanceof Error ? error.message : 'Booking failed.', true);
    }
  };

  const handleBookingStatus = async (b: SlotBookingRecord, status: SlotBookingRecord['status']) => {
    const updatedAt = new Date().toISOString();
    try {
      await updateDoc(doc(db, 'bookings', b.id), { status, updatedAt });
      setBookings((prev) => prev.map((x) => (x.id === b.id ? { ...x, status, updatedAt } : x)));
      flash(`Booking ${b.bookingCode} marked ${status}.`);
    } catch (error) {
      flash(error instanceof Error ? error.message : 'Update failed.', true);
    }
  };

  const handleAddMedia = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !mTitle.trim() || !mUrl.trim()) return;
    try {
      const id = makeSafeId('med');
      const rec: Omit<MediaAsset, 'id'> = {
        title: clampStr(mTitle, 100),
        category: mCat,
        url: sanitizeUrl(mUrl) || mUrl.trim(),
        uploadedBy: user.email || 'Admin',
        createdAt: new Date().toISOString(),
      };
      await setDoc(doc(db, 'mediaAssets', id), rec);
      setMediaList((prev) => [{ id, ...rec }, ...prev]);
      setMTitle('');
      setMUrl('');
      flash('Media asset saved.');
    } catch (error) {
      flash(error instanceof Error ? error.message : 'Failed to save media.', true);
    }
  };

  const handleFileToMedia = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 400 * 1024) {
      flash('For fast Firestore storage, upload images/GIFs under 400 KB or paste an external HTTPS URL.', true);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setMUrl(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handlePublishUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !uTitle.trim() || !uDesc.trim()) return;
    try {
      const id = makeSafeId('upd');
      const now = new Date().toISOString();
      const rec: Omit<UpdateAnnouncement, 'id'> = {
        title: clampStr(uTitle, 140),
        description: clampStr(uDesc, 2000),
        category: uCat,
        mediaUrl: sanitizeUrl(uMediaUrl) || undefined,
        mediaType: uMediaUrl ? uMediaType : undefined,
        linkUrl: sanitizeUrl(uLink) || undefined,
        published: true,
        createdBy: user.email || 'Admin',
        createdAt: now,
        updatedAt: now,
      };
      await setDoc(doc(db, 'updateCenter', id), rec);
      setUpdates((prev) => [{ id, ...rec }, ...prev]);
      await pushNotification({
        title: rec.title,
        message: rec.description.slice(0, 220),
        category: 'announcement',
        targetAudience: 'all',
        targetRoute: 'updates',
        createdBy: user.email || 'Admin',
      });
      setUTitle('');
      setUDesc('');
      setUMediaUrl('');
      setULink('');
      flash('Announcement published to Update Center & pushed in-app!');
    } catch (error) {
      flash(error instanceof Error ? error.message : 'Publish failed.', true);
    }
  };

  const handleSaveSocials = async () => {
    if (!user) return;
    try {
      const now = new Date().toISOString();
      await setDoc(doc(db, 'siteSettings', 'social'), {
        key: 'social',
        config: { ...socDraft, updatedAt: now },
        updatedAt: now,
      });
      flash('Saved official social links.');
    } catch (error) {
      flash(error instanceof Error ? error.message : 'Save failed.', true);
    }
  };

  const handleAddPromoPost = async () => {
    if (!promoTitle.trim() || !user) return;
    const nextPosts = [
      {
        id: makeSafeId('promo'),
        platform: promoPlat,
        title: clampStr(promoTitle, 100),
        url: sanitizeUrl(promoUrl),
        caption: clampStr(promoCaption, 400),
        createdAt: new Date().toISOString(),
      },
      ...(socDraft.promoPosts || []),
    ].slice(0, 20);
    const next = { ...socDraft, promoPosts: nextPosts };
    setSocDraft(next);
    setPromoTitle('');
    setPromoUrl('');
    setPromoCaption('');
    await setDoc(doc(db, 'siteSettings', 'social'), {
      key: 'social',
      config: next,
      updatedAt: new Date().toISOString(),
    });
    flash('Added promo post.');
  };

  const handleSaveApplyTheme = async (applyLive: boolean) => {
    if (!user) return;
    try {
      const now = new Date().toISOString();
      const config = {
        ...DEFAULT_THEME,
        presetId: `custom_${Date.now()}`,
        presetName: clampStr(thName, 60),
        bgColor: thBg,
        surfaceColor: thSurface,
        primaryColor: thPrimary,
        secondaryColor: thSecondary,
        textColor: thText,
        bannerUrl: sanitizeUrl(thBgMedia) || DEFAULT_THEME.bannerUrl,
        fontSize: thFontSize,
        animationType: thAnim,
        bgMediaUrl: sanitizeUrl(thBgMedia),
      };
      const id = makeSafeId('thm');
      await setDoc(doc(db, 'savedThemes', id), {
        name: clampStr(thName, 60),
        config,
        createdBy: user.email || 'Admin',
        createdAt: now,
        updatedAt: now,
      });
      setSavedThemes((prev) => [{ id, name: config.presetName, config, createdBy: user.email || 'Admin', createdAt: now, updatedAt: now }, ...prev]);
      if (applyLive) {
        await setDoc(doc(db, 'siteSettings', 'theme'), { key: 'theme', config, updatedAt: now });
      }
      flash(applyLive ? `Saved & applied "${thName}" live!` : `Saved "${thName}" to theme presets.`);
    } catch (error) {
      flash(error instanceof Error ? error.message : 'Theme save failed.', true);
    }
  };

  const handleStartRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
      chunksRef.current = [];
      const rec = new MediaRecorder(stream);
      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      rec.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: 'video/webm' });
        setRecUrl(URL.createObjectURL(blob));
        stream.getTracks().forEach((tr) => tr.stop());
        setRecording(false);
      };
      rec.start();
      mediaRecRef.current = rec;
      setRecording(true);
      flash('Screen recording started (explicit browser permission granted).');
    } catch (error) {
      flash(error instanceof Error ? error.message : 'Screen recording was cancelled or blocked.', true);
    }
  };

  const handleStopRecording = () => {
    mediaRecRef.current?.stop();
  };

  const handleScreenshot = async () => {
    try {
      const canvas = await html2canvas(document.body, { useCORS: true, scale: 1 });
      const link = document.createElement('a');
      link.download = `namo-org-screenshot-${new Date().toISOString().slice(0, 10)}.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
      flash('Screenshot downloaded.');
    } catch (error) {
      flash(error instanceof Error ? error.message : 'Screenshot capture failed.', true);
    }
  };

  const draftEvents = events.filter((e) => e.isDraft || e.status === 'draft');

  return (
    <div className="space-y-5">
      {msg && <div className="rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-100">{msg}</div>}
      {err && <div className="rounded-lg border border-red-500/35 bg-red-500/10 px-4 py-2.5 text-xs text-red-100">{err}</div>}

      {/* 1. GUIDED TOURNAMENT WIZARD & PRIVATE DRAFTS */}
      {section === 'wizardDrafts' && (
        <div className="space-y-5">
          <div className="rounded-xl border border-white/10 bg-[#100f17] p-5 space-y-4">
            <div>
              <h2 className="text-lg font-bold text-white flex items-center gap-2">
                <FilePlus2 className="w-5 h-5 text-purple-300" /> Guided Tournament Wizard &amp; Drafts
              </h2>
              <p className="text-xs text-zinc-400 mt-1">
                Every field includes clear guidance. Save unfinished events as private drafts before publishing live.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
              <div>
                <label className="text-zinc-300 font-medium block">Event Title *</label>
                <span className="text-[10px] text-zinc-500 block mb-1">Public name shown on cards &amp; share links</span>
                <input value={wTitle} onChange={(e) => setWTitle(e.target.value)} placeholder="e.g. Maharashtra State Cup" className="w-full rounded-lg border border-white/15 bg-[#0a0910] px-3 py-2 text-white" />
              </div>
              <div>
                <label className="text-zinc-300 font-medium block">Event Type</label>
                <span className="text-[10px] text-zinc-500 block mb-1">Tournament bracket or Scrim lobby</span>
                <select value={wType} onChange={(e) => setWType(e.target.value as 'tournament' | 'scrim')} className="w-full rounded-lg border border-white/15 bg-[#0a0910] px-3 py-2 text-white">
                  <option value="tournament">Tournament</option>
                  <option value="scrim">Scrim</option>
                </select>
              </div>
              <div>
                <label className="text-zinc-300 font-medium block">Scope Level</label>
                <span className="text-[10px] text-zinc-500 block mb-1">Filterable region level</span>
                <select value={wScope} onChange={(e) => setWScope(e.target.value as typeof wScope)} className="w-full rounded-lg border border-white/15 bg-[#0a0910] px-3 py-2 text-white capitalize">
                  {TOURNAMENT_SCOPES.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>
              <div>
                <label className="text-zinc-300 font-medium block">Country</label>
                <span className="text-[10px] text-zinc-500 block mb-1">Start of location hierarchy</span>
                <select value={wCountry} onChange={(e) => { setWCountry(e.target.value); setWState(Object.keys(COUNTRY_LOCATION_PRESETS[e.target.value] || { Other: ['Main'] })[0]); }} className="w-full rounded-lg border border-white/15 bg-[#0a0910] px-3 py-2 text-white">
                  {Object.keys(COUNTRY_LOCATION_PRESETS).map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div>
                <label className="text-zinc-300 font-medium block">State / Region</label>
                <span className="text-[10px] text-zinc-500 block mb-1">State filter for local players</span>
                <select value={wState} onChange={(e) => { setWState(e.target.value); setWCity((COUNTRY_LOCATION_PRESETS[wCountry]?.[e.target.value] || ['Main'])[0]); }} className="w-full rounded-lg border border-white/15 bg-[#0a0910] px-3 py-2 text-white">
                  {stateOptions.map((st) => <option key={st} value={st}>{st}</option>)}
                </select>
              </div>
              <div>
                <label className="text-zinc-300 font-medium block">City</label>
                <span className="text-[10px] text-zinc-500 block mb-1">Target city for LAN or city cup</span>
                <select value={wCity} onChange={(e) => setWCity(e.target.value)} className="w-full rounded-lg border border-white/15 bg-[#0a0910] px-3 py-2 text-white">
                  {cityOptions.map((ci) => <option key={ci} value={ci}>{ci}</option>)}
                </select>
              </div>
              <div>
                <label className="text-zinc-300 font-medium block">Venue Type</label>
                <span className="text-[10px] text-zinc-500 block mb-1">Online custom room or LAN arena</span>
                <select value={wVenueType} onChange={(e) => setWVenueType(e.target.value as 'online' | 'lan')} className="w-full rounded-lg border border-white/15 bg-[#0a0910] px-3 py-2 text-white">
                  <option value="online">Online</option>
                  <option value="lan">Offline / LAN Venue</option>
                </select>
              </div>
              <div>
                <label className="text-zinc-300 font-medium block">Venue Details</label>
                <span className="text-[10px] text-zinc-500 block mb-1">Arena address or Discord link note</span>
                <input value={wVenue} onChange={(e) => setWVenue(e.target.value)} placeholder="Optional arena name" className="w-full rounded-lg border border-white/15 bg-[#0a0910] px-3 py-2 text-white" />
              </div>
              <div>
                <label className="text-zinc-300 font-medium block">Game</label>
                <span className="text-[10px] text-zinc-500 block mb-1">Title players compete in</span>
                <input value={wGame} onChange={(e) => setWGame(e.target.value)} className="w-full rounded-lg border border-white/15 bg-[#0a0910] px-3 py-2 text-white" />
              </div>
              <div>
                <label className="text-zinc-300 font-medium block">Entry Type &amp; Fee</label>
                <div className="flex gap-2 mt-1">
                  <select value={wEntryType} onChange={(e) => setWEntryType(e.target.value as 'free' | 'paid')} className="rounded-lg border border-white/15 bg-[#0a0910] px-2 py-2 text-white">
                    <option value="free">Free</option>
                    <option value="paid">Paid</option>
                  </select>
                  <input value={wEntryType === 'free' ? 'Free' : wFee} disabled={wEntryType === 'free'} onChange={(e) => setWFee(e.target.value)} placeholder="₹99 / squad" className="w-full rounded-lg border border-white/15 bg-[#0a0910] px-3 py-2 text-white" />
                </div>
              </div>
              <div>
                <label className="text-zinc-300 font-medium block">Prize Pool</label>
                <span className="text-[10px] text-zinc-500 block mb-1">Displayed prominently on card</span>
                <input value={wPrize} onChange={(e) => setWPrize(e.target.value)} className="w-full rounded-lg border border-white/15 bg-[#0a0910] px-3 py-2 text-white" />
              </div>
              <div>
                <label className="text-zinc-300 font-medium block">Total Slots</label>
                <span className="text-[10px] text-zinc-500 block mb-1">Supports custom or unlimited</span>
                <input type="text" inputMode="numeric" disabled={wUnlimited} value={wSlots} onChange={(e) => setWSlots(e.target.value.replace(/[^0-9]/g, ''))} className="w-full rounded-lg border border-white/15 bg-[#0a0910] px-3 py-2 text-white" />
              </div>
              <div>
                <label className="text-zinc-300 font-medium block">Date &amp; Time</label>
                <div className="flex gap-2 mt-1">
                  <input type="date" value={wDate} onChange={(e) => setWDate(e.target.value)} className="rounded-lg border border-white/15 bg-[#0a0910] px-2 py-2 text-white" />
                  <input value={wTime} onChange={(e) => setWTime(e.target.value)} className="w-full rounded-lg border border-white/15 bg-[#0a0910] px-2 py-2 text-white" />
                </div>
              </div>
              <div>
                <label className="text-zinc-300 font-medium block">Scheduled Publish (Optional)</label>
                <span className="text-[10px] text-zinc-500 block mb-1">Planned release date/time</span>
                <input type="datetime-local" value={wScheduledAt} onChange={(e) => setWScheduledAt(e.target.value)} className="w-full rounded-lg border border-white/15 bg-[#0a0910] px-3 py-2 text-white" />
              </div>
              <div className="flex flex-col justify-center gap-1.5 pt-2">
                <label className="flex items-center gap-2 text-zinc-200 cursor-pointer">
                  <input type="checkbox" checked={wUnlimited} onChange={(e) => setWUnlimited(e.target.checked)} /> Unlimited Slots
                </label>
                <label className="flex items-center gap-2 text-zinc-200 cursor-pointer">
                  <input type="checkbox" checked={wShowPublic} onChange={(e) => setWShowPublic(e.target.checked)} /> Show slot count publicly
                </label>
              </div>
              <div className="sm:col-span-2 lg:col-span-3">
                <label className="text-zinc-300 font-medium block mb-1">Description / Format Notes</label>
                <textarea rows={2} value={wDesc} onChange={(e) => setWDesc(e.target.value)} placeholder="Rules, check-in notes, prize split..." className="w-full rounded-lg border border-white/15 bg-[#0a0910] px-3 py-2 text-white" />
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" disabled={busy} onClick={() => handleSaveWizardEvent(true)} className="rounded-lg border border-amber-500/40 bg-amber-500/15 px-4 py-2 text-xs font-semibold text-amber-200 hover:bg-amber-500/25 cursor-pointer">
                Save as Private Draft
              </button>
              <button type="button" disabled={busy} onClick={() => handleSaveWizardEvent(false)} className="rounded-lg bg-purple-600 px-4 py-2 text-xs font-semibold text-white hover:bg-purple-500 cursor-pointer">
                Publish Live Now
              </button>
            </div>
          </div>

          <div className="rounded-xl border border-white/10 bg-[#100f17] p-5 space-y-3">
            <h3 className="text-sm font-bold text-white">Private Drafts &amp; Templates ({draftEvents.length})</h3>
            {draftEvents.length === 0 ? (
              <p className="text-xs text-zinc-400">No private drafts saved yet.</p>
            ) : (
              <div className="space-y-2">
                {draftEvents.map((ev) => (
                  <div key={ev.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/25 bg-[#0b0a12] p-3 text-xs">
                    <div>
                      <div className="font-semibold text-white">{ev.title} <span className="text-[10px] uppercase text-amber-300">[PRIVATE DRAFT]</span></div>
                      <div className="text-[11px] text-zinc-400">{ev.game} · {ev.scope || 'general'} · {ev.city || 'Online'} · {ev.eventDate}</div>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <button type="button" onClick={() => handlePublishDraft(ev)} className="rounded bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white cursor-pointer">Publish</button>
                      <button type="button" onClick={() => handleDuplicateEvent(ev)} className="inline-flex items-center gap-1 rounded border border-white/15 px-2.5 py-1 text-[11px] text-zinc-200 cursor-pointer"><Copy className="w-3 h-3" /> Duplicate</button>
                      <button type="button" onClick={() => handleArchiveDeleteEvent(ev)} className="rounded border border-red-500/35 px-2.5 py-1 text-[11px] text-red-300 cursor-pointer">Archive Delete</button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 2. ENHANCED SLOT BOOKINGS */}
      {section === 'bookings' && (
        <div className="space-y-5">
          <div className="rounded-xl border border-white/10 bg-[#100f17] p-5">
            <h2 className="text-lg font-bold text-white flex items-center gap-2"><Ticket className="w-5 h-5 text-emerald-300" /> Slot Booking Manager</h2>
            <p className="text-xs text-zinc-400 mt-1">Generate unique Booking IDs, confirm slots, and notify players automatically.</p>
            <form onSubmit={handleCreateBooking} className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <select required value={bkEventId} onChange={(e) => setBkEventId(e.target.value)} className="rounded-lg border border-white/15 bg-[#0a0910] px-3 py-2 text-white">
                <option value="">Select event...</option>
                {events.map((ev) => <option key={ev.id} value={ev.id}>{ev.title}</option>)}
              </select>
              <input required value={bkUserName} onChange={(e) => setBkUserName(e.target.value)} placeholder="Player Name" className="rounded-lg border border-white/15 bg-[#0a0910] px-3 py-2 text-white" />
              <input value={bkTeamName} onChange={(e) => setBkTeamName(e.target.value)} placeholder="Team Name (optional)" className="rounded-lg border border-white/15 bg-[#0a0910] px-3 py-2 text-white" />
              <div className="flex gap-2">
                <input type="text" inputMode="numeric" value={bkSlotNum} onChange={(e) => setBkSlotNum(e.target.value.replace(/[^0-9]/g, ''))} placeholder="Slot #" className="w-20 rounded-lg border border-white/15 bg-[#0a0910] px-3 py-2 text-white" />
                <button type="submit" className="flex-1 rounded-lg bg-emerald-600 px-3 py-2 font-semibold text-white cursor-pointer">Confirm Slot</button>
              </div>
            </form>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#100f17] p-5 space-y-2">
            <h3 className="text-sm font-bold text-white">Booking History ({bookings.length})</h3>
            {bookings.map((b) => (
              <div key={b.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#0b0a12] p-3 text-xs">
                <div>
                  <span className="font-mono text-emerald-300 font-semibold">{b.bookingCode}</span>
                  <span className="ml-2 text-white font-semibold">{b.eventTitle}</span>
                  <div className="text-[11px] text-zinc-400">{b.userName} {b.teamName ? `(${b.teamName})` : ''} · Slot #{b.slotNumber || '—'} · {formatDateTime(b.createdAt)}</div>
                </div>
                <div className="flex gap-1.5">
                  <button type="button" onClick={() => handleBookingStatus(b, 'confirmed')} className={`rounded px-2 py-1 text-[10px] font-semibold cursor-pointer ${b.status === 'confirmed' ? 'bg-emerald-600 text-white' : 'border border-white/15 text-zinc-300'}`}>Confirm</button>
                  <button type="button" onClick={() => handleBookingStatus(b, 'cancelled')} className={`rounded px-2 py-1 text-[10px] font-semibold cursor-pointer ${b.status === 'cancelled' ? 'bg-red-600 text-white' : 'border border-white/15 text-zinc-300'}`}>Cancel</button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 3. MEDIA HUB */}
      {section === 'mediaHub' && (
        <div className="space-y-5">
          <div className="rounded-xl border border-white/10 bg-[#100f17] p-5">
            <h2 className="text-lg font-bold text-white flex items-center gap-2"><ImageIcon className="w-5 h-5 text-cyan-300" /> Media, Poster, GIF &amp; Video Hub</h2>
            <form onSubmit={handleAddMedia} className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <input required value={mTitle} onChange={(e) => setMTitle(e.target.value)} placeholder="Asset title" className="rounded-lg border border-white/15 bg-[#0a0910] px-3 py-2 text-white" />
              <select value={mCat} onChange={(e) => setMCat(e.target.value as MediaAsset['category'])} className="rounded-lg border border-white/15 bg-[#0a0910] px-3 py-2 text-white">
                <option value="poster">Poster</option>
                <option value="thumbnail">Thumbnail</option>
                <option value="logo">Logo</option>
                <option value="gif">GIF</option>
                <option value="background">Animated Background</option>
                <option value="video">Video</option>
                <option value="photo">Photo</option>
              </select>
              <input required value={mUrl} onChange={(e) => setMUrl(e.target.value)} placeholder="HTTPS URL or upload file ->" className="rounded-lg border border-white/15 bg-[#0a0910] px-3 py-2 text-white" />
              <div className="flex gap-2">
                <label className="rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-zinc-200 cursor-pointer shrink-0">
                  Upload
                  <input type="file" accept="image/*,video/*" className="hidden" onChange={handleFileToMedia} />
                </label>
                <button type="submit" className="flex-1 rounded-lg bg-purple-600 px-3 py-2 font-semibold text-white cursor-pointer">Save</button>
              </div>
            </form>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {mediaList.map((m) => (
              <div key={m.id} className="rounded-xl border border-white/10 bg-[#0b0a12] overflow-hidden text-xs">
                {m.category === 'video' ? (
                  <video src={m.url} controls className="h-36 w-full object-cover bg-black" />
                ) : (
                  <img src={m.url} alt={m.title} className="h-36 w-full object-cover bg-black" referrerPolicy="no-referrer" />
                )}
                <div className="p-3 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-semibold text-white truncate">{m.title}</div>
                    <div className="text-[10px] uppercase text-purple-300">{m.category}</div>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await deleteDoc(doc(db, 'mediaAssets', m.id));
                      setMediaList((prev) => prev.filter((x) => x.id !== m.id));
                      flash('Deleted media asset.');
                    }}
                    className="rounded border border-red-500/30 p-1.5 text-red-300 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 4. UPDATE CENTER MANAGER */}
      {section === 'updatesMgr' && (
        <div className="space-y-5">
          <div className="rounded-xl border border-white/10 bg-[#100f17] p-5">
            <h2 className="text-lg font-bold text-white flex items-center gap-2"><Bell className="w-5 h-5 text-pink-300" /> Announcements &amp; Update Center</h2>
            <form onSubmit={handlePublishUpdate} className="mt-4 space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input required value={uTitle} onChange={(e) => setUTitle(e.target.value)} placeholder="Headline" className="sm:col-span-2 rounded-lg border border-white/15 bg-[#0a0910] px-3 py-2 text-white" />
                <select value={uCat} onChange={(e) => setUCat(e.target.value as UpdateAnnouncement['category'])} className="rounded-lg border border-white/15 bg-[#0a0910] px-3 py-2 text-white">
                  <option value="feature">New Feature</option>
                  <option value="tournament">Tournament</option>
                  <option value="premium">Premium Update</option>
                  <option value="maintenance">Maintenance Notice</option>
                  <option value="community">Community News</option>
                </select>
              </div>
              <textarea required rows={3} value={uDesc} onChange={(e) => setUDesc(e.target.value)} placeholder="Full announcement details..." className="w-full rounded-lg border border-white/15 bg-[#0a0910] px-3 py-2 text-white" />
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input value={uMediaUrl} onChange={(e) => setUMediaUrl(e.target.value)} placeholder="Image/Video URL (optional)" className="rounded-lg border border-white/15 bg-[#0a0910] px-3 py-2 text-white" />
                <select value={uMediaType} onChange={(e) => setUMediaType(e.target.value as 'image' | 'video')} className="rounded-lg border border-white/15 bg-[#0a0910] px-3 py-2 text-white">
                  <option value="image">Image</option>
                  <option value="video">Video</option>
                </select>
                <input value={uLink} onChange={(e) => setULink(e.target.value)} placeholder="Read More URL (optional)" className="rounded-lg border border-white/15 bg-[#0a0910] px-3 py-2 text-white" />
              </div>
              <button type="submit" className="rounded-lg bg-purple-600 px-4 py-2 font-semibold text-white cursor-pointer">Publish Update</button>
            </form>
          </div>
          <div className="space-y-2">
            {updates.map((u) => (
              <div key={u.id} className="flex items-center justify-between gap-3 rounded-lg border border-white/10 bg-[#0b0a12] p-3 text-xs">
                <div>
                  <div className="font-semibold text-white">{u.title} <span className="text-[10px] uppercase text-pink-300">[{u.category}]</span></div>
                  <div className="text-[11px] text-zinc-400 line-clamp-1">{u.description}</div>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await deleteDoc(doc(db, 'updateCenter', u.id));
                    setUpdates((prev) => prev.filter((x) => x.id !== u.id));
                  }}
                  className="rounded border border-red-500/30 p-1.5 text-red-300 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 5. SOCIAL MEDIA MANAGER */}
      {section === 'socialMgr' && (
        <div className="space-y-5">
          <div className="rounded-xl border border-white/10 bg-[#100f17] p-5 space-y-3 text-xs">
            <h2 className="text-lg font-bold text-white flex items-center gap-2"><Globe className="w-5 h-5 text-cyan-300" /> Social Media Links &amp; Promo Posts</h2>
            <p className="text-zinc-400">Official links displayed publicly. Note: Direct automated posting to Instagram/WhatsApp APIs requires approved external platform tokens.</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {(['instagram', 'youtube', 'discord', 'whatsapp', 'facebook', 'x'] as const).map((plat) => (
                <div key={plat}>
                  <label className="uppercase text-[10px] text-zinc-400 block mb-1">{plat}</label>
                  <input value={socDraft[plat] || ''} onChange={(e) => setSocDraft({ ...socDraft, [plat]: e.target.value })} placeholder={`https://${plat}.com/...`} className="w-full rounded-lg border border-white/15 bg-[#0a0910] px-3 py-2 text-white" />
                </div>
              ))}
            </div>
            <button type="button" onClick={handleSaveSocials} className="rounded-lg bg-purple-600 px-4 py-2 font-semibold text-white cursor-pointer">Save Official Links</button>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#100f17] p-5 space-y-3 text-xs">
            <h3 className="text-sm font-bold text-white flex items-center gap-2"><Share2 className="w-4 h-4 text-purple-300" /> Official Promo Posts</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input value={promoTitle} onChange={(e) => setPromoTitle(e.target.value)} placeholder="Post title" className="rounded-lg border border-white/15 bg-[#0a0910] px-3 py-2 text-white" />
              <select value={promoPlat} onChange={(e) => setPromoPlat(e.target.value)} className="rounded-lg border border-white/15 bg-[#0a0910] px-3 py-2 text-white">
                <option>Instagram</option><option>YouTube</option><option>Discord</option><option>WhatsApp</option><option>X</option>
              </select>
              <input value={promoUrl} onChange={(e) => setPromoUrl(e.target.value)} placeholder="Post URL" className="rounded-lg border border-white/15 bg-[#0a0910] px-3 py-2 text-white" />
            </div>
            <input value={promoCaption} onChange={(e) => setPromoCaption(e.target.value)} placeholder="Promo caption..." className="w-full rounded-lg border border-white/15 bg-[#0a0910] px-3 py-2 text-white" />
            <button type="button" onClick={handleAddPromoPost} className="rounded-lg border border-purple-500/40 bg-purple-500/15 px-3.5 py-2 font-semibold text-purple-200 cursor-pointer">Add Promo Post</button>
          </div>
        </div>
      )}

      {/* 6. ADVANCED THEME BUILDER */}
      {section === 'themeBuilder2' && (
        <div className="space-y-5">
          <div className="rounded-xl border border-white/10 bg-[#100f17] p-5 space-y-4 text-xs">
            <h2 className="text-lg font-bold text-white flex items-center gap-2"><Palette className="w-5 h-5 text-fuchsia-300" /> Custom Theme Builder &amp; Saved Presets</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-3">
                <input value={thName} onChange={(e) => setThName(e.target.value)} placeholder="Theme Name" className="w-full rounded-lg border border-white/15 bg-[#0a0910] px-3 py-2 text-white" />
                <div className="grid grid-cols-2 gap-2">
                  <label className="flex items-center justify-between rounded-lg border border-white/10 bg-[#0a0910] px-3 py-2 text-zinc-300">BG <input type="color" value={thBg} onChange={(e) => setThBg(e.target.value)} /></label>
                  <label className="flex items-center justify-between rounded-lg border border-white/10 bg-[#0a0910] px-3 py-2 text-zinc-300">Surface <input type="color" value={thSurface} onChange={(e) => setThSurface(e.target.value)} /></label>
                  <label className="flex items-center justify-between rounded-lg border border-white/10 bg-[#0a0910] px-3 py-2 text-zinc-300">Primary <input type="color" value={thPrimary} onChange={(e) => setThPrimary(e.target.value)} /></label>
                  <label className="flex items-center justify-between rounded-lg border border-white/10 bg-[#0a0910] px-3 py-2 text-zinc-300">Accent <input type="color" value={thSecondary} onChange={(e) => setThSecondary(e.target.value)} /></label>
                  <label className="flex items-center justify-between rounded-lg border border-white/10 bg-[#0a0910] px-3 py-2 text-zinc-300">Text <input type="color" value={thText} onChange={(e) => setThText(e.target.value)} /></label>
                  <select value={thFontSize} onChange={(e) => setThFontSize(e.target.value)} className="rounded-lg border border-white/15 bg-[#0a0910] px-2 py-2 text-white">
                    <option value="13px">Compact (13px)</option>
                    <option value="14px">Default (14px)</option>
                    <option value="15px">Comfort (15px)</option>
                  </select>
                </div>
                <select value={thAnim} onChange={(e) => setThAnim(e.target.value)} className="w-full rounded-lg border border-white/15 bg-[#0a0910] px-3 py-2 text-white">
                  <option value="none">No Animations</option>
                  <option value="subtle_glow">Subtle Glow</option>
                  <option value="pulse_border">Cyber Border Pulse</option>
                </select>
                <input value={thBgMedia} onChange={(e) => setThBgMedia(e.target.value)} placeholder="Background Image/GIF/Video URL (optional)" className="w-full rounded-lg border border-white/15 bg-[#0a0910] px-3 py-2 text-white" />
                <div className="flex gap-2">
                  <button type="button" onClick={() => handleSaveApplyTheme(false)} className="rounded-lg border border-white/15 px-3.5 py-2 text-zinc-200 cursor-pointer">Save Preset</button>
                  <button type="button" onClick={() => handleSaveApplyTheme(true)} className="rounded-lg bg-purple-600 px-3.5 py-2 font-semibold text-white cursor-pointer">Save &amp; Apply Live</button>
                </div>
              </div>
              <div className="rounded-xl border border-white/15 p-5 flex flex-col justify-between" style={{ backgroundColor: thBg, color: thText }}>
                <div>
                  <div className="text-[10px] uppercase tracking-wider opacity-70">Live Theme Preview</div>
                  <div className="mt-2 text-lg font-bold">{thName || 'Custom Theme'}</div>
                  <div className="mt-3 rounded-lg p-3" style={{ backgroundColor: thSurface }}>
                    <div className="font-semibold" style={{ fontSize: thFontSize }}>NAMO ORG Arena Card</div>
                    <p className="opacity-75 mt-1">Preview colors, contrast, and accents before going live.</p>
                  </div>
                </div>
                <div className="mt-4 flex gap-2">
                  <span className="rounded-lg px-3 py-1.5 text-xs font-semibold text-white" style={{ backgroundColor: thPrimary }}>Primary Button</span>
                  <span className="rounded-lg px-3 py-1.5 text-xs font-semibold text-white" style={{ backgroundColor: thSecondary }}>Accent Tag</span>
                </div>
              </div>
            </div>
          </div>

          {savedThemes.length > 0 && (
            <div className="rounded-xl border border-white/10 bg-[#100f17] p-5 space-y-2 text-xs">
              <h3 className="text-sm font-bold text-white">Saved Theme Presets</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {savedThemes.map((t) => (
                  <div key={t.id} className="flex items-center justify-between rounded-lg border border-white/10 bg-[#0b0a12] p-3">
                    <span className="font-semibold text-white">{t.name}</span>
                    <button
                      type="button"
                      onClick={async () => {
                        await setDoc(doc(db, 'siteSettings', 'theme'), { key: 'theme', config: t.config, updatedAt: new Date().toISOString() });
                        flash(`Switched live theme to "${t.name}".`);
                      }}
                      className="rounded bg-purple-600 px-2.5 py-1 text-[10px] font-semibold text-white cursor-pointer"
                    >
                      Apply
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 7. ADMIN SCREEN RECORDER & DOCUMENTATION */}
      {section === 'recorder' && (
        <div className="rounded-xl border border-white/10 bg-[#100f17] p-5 space-y-4 text-xs">
          <div>
            <h2 className="text-lg font-bold text-white flex items-center gap-2"><Video className="w-5 h-5 text-red-300" /> Admin Screen Recorder &amp; Documentation</h2>
            <p className="text-zinc-400 mt-1">Record walkthrough videos (with explicit browser screen-share permission) or capture screenshots for admin documentation.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {!recording ? (
              <button type="button" onClick={handleStartRecording} className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-4 py-2 font-semibold text-white cursor-pointer">
                <Video className="w-4 h-4" /> Start Screen Recording
              </button>
            ) : (
              <button type="button" onClick={handleStopRecording} className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-4 py-2 font-semibold text-white cursor-pointer">
                Stop &amp; Save Video
              </button>
            )}
            <button type="button" onClick={handleScreenshot} className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-4 py-2 font-semibold text-white hover:bg-white/10 cursor-pointer">
              <Camera className="w-4 h-4" /> Capture Screenshot (PNG)
            </button>
          </div>
          {recUrl && (
            <div className="space-y-2 rounded-lg border border-white/10 bg-[#0a0910] p-3">
              <video src={recUrl} controls className="w-full max-h-80 rounded" />
              <a href={recUrl} download={`namo-walkthrough-${Date.now()}.webm`} className="inline-block rounded-lg bg-emerald-600 px-3.5 py-2 font-semibold text-white">
                Download Walkthrough (.webm)
              </a>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
