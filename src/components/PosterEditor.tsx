import React, { useEffect, useRef, useState } from 'react';
import html2canvas from 'html2canvas';
import {
  Calendar,
  Clock,
  Download,
  Image as ImageIcon,
  Layers,
  Palette,
  RotateCcw,
  Sparkles,
  Trophy,
  Upload,
  Users,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { compressImageToDataUrl, HERO_BANNER_URL, NAMO_LOGO_URL } from '../lib/validation';
import type { EsportsEvent, PosterConfig } from '../types';

interface Props {
  events?: EsportsEvent[];
  initialEvent?: EsportsEvent | null;
  onBack?: () => void;
}

const DEFAULT_POSTER: PosterConfig = {
  title: 'NAMO GRAND CLASH',
  subtitle: 'OFFICIAL ESPORTS SHOWDOWN',
  badgeText: 'REGISTRATION OPEN',
  game: 'Free Fire MAX',
  dateText: 'Sunday, 2026',
  timeText: '9:00 PM IST',
  prizePool: '₹5,000',
  entryFee: 'FREE ENTRY',
  slotsText: '12 SQUADS',
  footerText: 'NAMO ORG · PLAY. COMPETE. DOMINATE.',
  bgImageUrl: HERO_BANNER_URL,
  logoUrl: NAMO_LOGO_URL,
  primaryColor: '#7c3aed',
  accentColor: '#f59e0b',
  textColor: '#ffffff',
  aspectRatio: '1:1',
  layout: 'cyber',
};

const COLOR_PRESETS = [
  { name: 'NAMO Violet', primary: '#7c3aed', accent: '#f59e0b', text: '#ffffff' },
  { name: 'Crimson Clash', primary: '#dc2626', accent: '#fbbf24', text: '#ffffff' },
  { name: 'Emerald Arena', primary: '#10b981', accent: '#38bdf8', text: '#ffffff' },
  { name: 'Midnight Gold', primary: '#d97706', accent: '#fde047', text: '#ffffff' },
  { name: 'Cyan Pulse', primary: '#06b6d4', accent: '#a855f7', text: '#ffffff' },
];

export const PosterEditor: React.FC<Props> = ({ events = [], initialEvent, onBack }) => {
  const { branding } = useAuth();
  const [poster, setPoster] = useState<PosterConfig>(() => ({
    ...DEFAULT_POSTER,
    logoUrl: branding.logoUrl || NAMO_LOGO_URL,
    footerText: `${branding.siteName || 'NAMO ORG'} · ${branding.tagline || 'PLAY. COMPETE. DOMINATE.'}`,
  }));
  const [selectedEventId, setSelectedEventId] = useState(initialEvent?.id || '');
  const [exporting, setExporting] = useState<'png' | 'jpg' | null>(null);
  const [feedback, setFeedback] = useState('');
  const canvasRef = useRef<HTMLDivElement>(null);

  const applyEventToPoster = (ev: EsportsEvent) => {
    setSelectedEventId(ev.id);
    setPoster((prev) => ({
      ...prev,
      title: ev.title.toUpperCase(),
      subtitle:
        ev.eventType === 'scrim'
          ? ev.scrimType === 'weekly'
            ? 'SUNDAY WEEKLY SCRIMS'
            : ev.scrimType === 'special'
              ? 'SPECIAL EVENT LOBBY'
              : 'DAILY SCRIMS LOBBY'
          : (ev.formatType || ev.format || 'OFFICIAL TOURNAMENT').toUpperCase(),
      badgeText: ev.status === 'open' ? 'REGISTRATION OPEN' : ev.status.toUpperCase(),
      game: ev.game,
      dateText: ev.endDate ? `${ev.eventDate} – ${ev.endDate}` : ev.eventDate,
      timeText: ev.eventTime || '9:00 PM IST',
      prizePool: ev.prizePool || 'TBD',
      entryFee: ev.registrationFee || 'FREE',
      slotsText: `${ev.totalSlots} SLOTS`,
      bgImageUrl: ev.bannerUrl || prev.bgImageUrl || HERO_BANNER_URL,
    }));
  };

  useEffect(() => {
    if (initialEvent) {
      applyEventToPoster(initialEvent);
    }
  }, [initialEvent]);

  const handleUploadImage = async (field: 'bgImageUrl' | 'logoUrl', file?: File) => {
    if (!file) return;
    try {
      const dataUrl = await compressImageToDataUrl(
        file,
        field === 'bgImageUrl' ? 1200 : 256,
        field === 'bgImageUrl' ? 400000 : 80000
      );
      setPoster((prev) => ({ ...prev, [field]: dataUrl }));
      setFeedback(`${field === 'bgImageUrl' ? 'Background' : 'Logo'} updated.`);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Image upload failed.');
    }
  };

  const exportImage = async (format: 'png' | 'jpg') => {
    if (!canvasRef.current) return;
    setExporting(format);
    setFeedback('');
    try {
      const canvas = await html2canvas(canvasRef.current, {
        useCORS: true,
        allowTaint: true,
        scale: 3,
        backgroundColor: '#09090d',
      });
      const mime = format === 'png' ? 'image/png' : 'image/jpeg';
      const url = canvas.toDataURL(mime, format === 'jpg' ? 0.94 : undefined);
      const a = document.createElement('a');
      const slug = poster.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40) || 'namo-poster';
      a.download = `${slug}-${poster.aspectRatio.replace(':', 'x')}.${format}`;
      a.href = url;
      a.click();
      setFeedback(`Poster saved as ${format.toUpperCase()}!`);
    } catch (err) {
      console.error('Poster export failed:', err);
      setFeedback('Could not export image. Try uploading a local background image if external URL blocks export.');
    } finally {
      setExporting(null);
    }
  };

  const aspectClass =
    poster.aspectRatio === '9:16'
      ? 'aspect-[9/16] max-w-[360px]'
      : poster.aspectRatio === '16:9'
        ? 'aspect-[16/9] max-w-[680px]'
        : 'aspect-square max-w-[500px]';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-white flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-purple-400" />
            Tournament & Scrim Poster Editor
          </h2>
          <p className="text-sm text-zinc-400">
            Customize colors, backgrounds, logos, and event details — then export crisp PNG or JPG images ready for WhatsApp, Instagram, and Telegram.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-xs text-white hover:bg-white/10 cursor-pointer"
            >
              Back
            </button>
          )}
          <button
            type="button"
            onClick={() =>
              setPoster({
                ...DEFAULT_POSTER,
                logoUrl: branding.logoUrl || NAMO_LOGO_URL,
                footerText: `${branding.siteName || 'NAMO ORG'} · ${branding.tagline || 'PLAY. COMPETE. DOMINATE.'}`,
              })
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-xs text-zinc-300 hover:text-white cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Reset
          </button>
          <button
            type="button"
            disabled={exporting !== null}
            onClick={() => exportImage('jpg')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/15 px-3.5 py-2 text-xs font-semibold text-amber-200 hover:bg-amber-500/25 cursor-pointer disabled:opacity-60"
          >
            <Download className="w-3.5 h-3.5" />
            {exporting === 'jpg' ? 'Saving...' : 'Save JPG'}
          </button>
          <button
            type="button"
            disabled={exporting !== null}
            onClick={() => exportImage('png')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-purple-600 px-4 py-2 text-xs font-semibold text-white hover:bg-purple-500 cursor-pointer disabled:opacity-60"
          >
            <Download className="w-3.5 h-3.5" />
            {exporting === 'png' ? 'Saving...' : 'Save PNG'}
          </button>
        </div>
      </div>

      {feedback && (
        <div className="rounded-lg border border-purple-500/30 bg-purple-500/10 px-4 py-2 text-xs text-purple-200">
          {feedback}
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Controls */}
        <div className="xl:col-span-5 rounded-xl border border-white/10 bg-[#100f17] p-5 space-y-4">
          {events.length > 0 && (
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1">
                Load Details From Tournament / Scrim
              </label>
              <select
                value={selectedEventId}
                onChange={(e) => {
                  const found = events.find((ev) => ev.id === e.target.value);
                  if (found) applyEventToPoster(found);
                  else setSelectedEventId('');
                }}
                className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-xs text-white"
              >
                <option value="">-- Choose Event (optional) --</option>
                {events.map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    [{ev.eventType.toUpperCase()}] {ev.title} ({ev.game})
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Format & Layout */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="flex items-center gap-1 text-xs font-medium text-zinc-300 mb-1">
                <Layers className="w-3 h-3" /> Aspect Ratio
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {(['1:1', '9:16', '16:9'] as const).map((ratio) => (
                  <button
                    key={ratio}
                    type="button"
                    onClick={() => setPoster((p) => ({ ...p, aspectRatio: ratio }))}
                    className={`rounded-lg border py-1.5 text-xs font-medium cursor-pointer ${
                      poster.aspectRatio === ratio
                        ? 'border-purple-500 bg-purple-600/30 text-white'
                        : 'border-white/10 bg-[#09090d] text-zinc-400 hover:text-white'
                    }`}
                  >
                    {ratio}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1">Poster Style</label>
              <div className="grid grid-cols-3 gap-1.5">
                {(['cyber', 'arena', 'minimal'] as const).map((lay) => (
                  <button
                    key={lay}
                    type="button"
                    onClick={() => setPoster((p) => ({ ...p, layout: lay }))}
                    className={`rounded-lg border py-1.5 text-xs capitalize cursor-pointer ${
                      poster.layout === lay
                        ? 'border-purple-500 bg-purple-600/30 text-white'
                        : 'border-white/10 bg-[#09090d] text-zinc-400 hover:text-white'
                    }`}
                  >
                    {lay}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Text Inputs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-[11px] text-zinc-400 mb-1">Poster Headline</label>
              <input
                value={poster.title}
                onChange={(e) => setPoster((p) => ({ ...p, title: e.target.value }))}
                className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] text-zinc-400 mb-1">Subtitle</label>
              <input
                value={poster.subtitle}
                onChange={(e) => setPoster((p) => ({ ...p, subtitle: e.target.value }))}
                className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] text-zinc-400 mb-1">Top Badge Text</label>
              <input
                value={poster.badgeText}
                onChange={(e) => setPoster((p) => ({ ...p, badgeText: e.target.value }))}
                className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] text-zinc-400 mb-1">Game</label>
              <input
                value={poster.game}
                onChange={(e) => setPoster((p) => ({ ...p, game: e.target.value }))}
                className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] text-zinc-400 mb-1">Slots</label>
              <input
                value={poster.slotsText}
                onChange={(e) => setPoster((p) => ({ ...p, slotsText: e.target.value }))}
                className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] text-zinc-400 mb-1">Date</label>
              <input
                value={poster.dateText}
                onChange={(e) => setPoster((p) => ({ ...p, dateText: e.target.value }))}
                className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] text-zinc-400 mb-1">Time</label>
              <input
                value={poster.timeText}
                onChange={(e) => setPoster((p) => ({ ...p, timeText: e.target.value }))}
                className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] text-zinc-400 mb-1">Prize Pool</label>
              <input
                value={poster.prizePool}
                onChange={(e) => setPoster((p) => ({ ...p, prizePool: e.target.value }))}
                className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] text-zinc-400 mb-1">Entry Fee</label>
              <input
                value={poster.entryFee}
                onChange={(e) => setPoster((p) => ({ ...p, entryFee: e.target.value }))}
                className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-xs text-white"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] text-zinc-400 mb-1">Footer Text</label>
              <input
                value={poster.footerText}
                onChange={(e) => setPoster((p) => ({ ...p, footerText: e.target.value }))}
                className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-xs text-white"
              />
            </div>
          </div>

          {/* Uploads */}
          <div className="grid grid-cols-2 gap-3 pt-1">
            <label className="flex items-center justify-center gap-2 rounded-lg border border-dashed border-white/20 bg-[#09090d] px-3 py-2.5 text-xs text-zinc-300 hover:border-purple-400 hover:text-white cursor-pointer">
              <ImageIcon className="w-3.5 h-3.5" /> Upload Background
              <input
                type="file"
                accept="image/*"
                onChange={(e) => handleUploadImage('bgImageUrl', e.target.files?.[0])}
                className="hidden"
              />
            </label>
            <label className="flex items-center justify-center gap-2 rounded-lg border border-dashed border-white/20 bg-[#09090d] px-3 py-2.5 text-xs text-zinc-300 hover:border-purple-400 hover:text-white cursor-pointer">
              <Upload className="w-3.5 h-3.5" /> Upload Logo
              <input
                type="file"
                accept="image/*"
                onChange={(e) => handleUploadImage('logoUrl', e.target.files?.[0])}
                className="hidden"
              />
            </label>
          </div>

          {/* Color Presets & Pickers */}
          <div className="space-y-2">
            <label className="flex items-center gap-1 text-xs font-medium text-zinc-300">
              <Palette className="w-3.5 h-3.5" /> Theme Colors
            </label>
            <div className="flex flex-wrap gap-1.5">
              {COLOR_PRESETS.map((preset) => (
                <button
                  key={preset.name}
                  type="button"
                  onClick={() =>
                    setPoster((p) => ({
                      ...p,
                      primaryColor: preset.primary,
                      accentColor: preset.accent,
                      textColor: preset.text,
                    }))
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#09090d] px-2.5 py-1 text-[11px] text-zinc-300 hover:border-white/30 cursor-pointer"
                >
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: preset.primary }}
                  />
                  {preset.name}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-3 gap-2 pt-1">
              <label className="flex items-center justify-between rounded-lg border border-white/10 bg-[#09090d] px-2.5 py-1.5 text-[11px] text-zinc-300">
                Primary
                <input
                  type="color"
                  value={poster.primaryColor}
                  onChange={(e) => setPoster((p) => ({ ...p, primaryColor: e.target.value }))}
                  className="h-5 w-6 bg-transparent cursor-pointer"
                />
              </label>
              <label className="flex items-center justify-between rounded-lg border border-white/10 bg-[#09090d] px-2.5 py-1.5 text-[11px] text-zinc-300">
                Accent
                <input
                  type="color"
                  value={poster.accentColor}
                  onChange={(e) => setPoster((p) => ({ ...p, accentColor: e.target.value }))}
                  className="h-5 w-6 bg-transparent cursor-pointer"
                />
              </label>
              <label className="flex items-center justify-between rounded-lg border border-white/10 bg-[#09090d] px-2.5 py-1.5 text-[11px] text-zinc-300">
                Text
                <input
                  type="color"
                  value={poster.textColor}
                  onChange={(e) => setPoster((p) => ({ ...p, textColor: e.target.value }))}
                  className="h-5 w-6 bg-transparent cursor-pointer"
                />
              </label>
            </div>
          </div>
        </div>

        {/* Live Poster Canvas */}
        <div className="xl:col-span-7 flex flex-col items-center justify-center rounded-xl border border-white/10 bg-[#07070b] p-6">
          <div className="text-[11px] uppercase tracking-widest text-zinc-500 mb-3">
            Live Export Preview ({poster.aspectRatio} · High Resolution)
          </div>
          <div
            ref={canvasRef}
            className={`relative w-full ${aspectClass} overflow-hidden rounded-lg border-2 shadow-2xl flex flex-col justify-between`}
            style={{
              borderColor: poster.primaryColor,
              backgroundColor: '#09090d',
              color: poster.textColor,
            }}
          >
            {/* Background image */}
            {poster.bgImageUrl && (
              <img
                src={poster.bgImageUrl}
                alt="Poster background"
                crossOrigin="anonymous"
                className="absolute inset-0 h-full w-full object-cover"
              />
            )}
            {/* Overlays based on layout */}
            <div
              className="absolute inset-0"
              style={{
                background:
                  poster.layout === 'minimal'
                    ? 'linear-gradient(180deg, rgba(9,9,13,0.72) 0%, rgba(9,9,13,0.88) 100%)'
                    : poster.layout === 'arena'
                      ? `linear-gradient(135deg, ${poster.primaryColor}cc 0%, rgba(9,9,13,0.82) 52%, rgba(9,9,13,0.96) 100%)`
                      : `radial-gradient(circle at 20% 15%, ${poster.primaryColor}88 0%, transparent 55%), linear-gradient(180deg, rgba(9,9,13,0.55) 0%, rgba(9,9,13,0.92) 75%, rgba(9,9,13,0.98) 100%)`,
              }}
            />

            {/* Top decorative accent bar */}
            <div
              className="relative z-10 h-1.5 w-full"
              style={{ background: `linear-gradient(90deg, ${poster.primaryColor}, ${poster.accentColor})` }}
            />

            {/* Header */}
            <div className="relative z-10 px-6 pt-5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                {poster.logoUrl && (
                  <img
                    src={poster.logoUrl}
                    alt="Logo"
                    crossOrigin="anonymous"
                    className="h-10 w-10 rounded-lg object-cover border border-white/25 bg-black/40"
                  />
                )}
                <div className="text-left">
                  <div className="text-[10px] font-bold tracking-[0.2em] uppercase opacity-80">
                    {poster.game}
                  </div>
                  <div className="text-xs font-extrabold tracking-wider">
                    {branding.siteName || 'NAMO ORG'}
                  </div>
                </div>
              </div>
              {poster.badgeText && (
                <div
                  className="px-2.5 py-1 rounded text-[10px] font-extrabold tracking-widest uppercase text-black"
                  style={{ backgroundColor: poster.accentColor }}
                >
                  {poster.badgeText}
                </div>
              )}
            </div>

            {/* Main Headline */}
            <div
              className={`relative z-10 px-6 py-4 flex-1 flex flex-col justify-center ${
                poster.layout === 'arena' ? 'items-start text-left' : 'items-center text-center'
              }`}
            >
              <div
                className="text-[11px] font-bold uppercase tracking-[0.24em] mb-2"
                style={{ color: poster.accentColor }}
              >
                {poster.subtitle}
              </div>
              <h1
                className="font-black uppercase leading-[0.95] tracking-tight drop-shadow-lg"
                style={{
                  fontSize: poster.aspectRatio === '16:9' ? '2rem' : poster.aspectRatio === '9:16' ? '2.2rem' : '2.4rem',
                  color: poster.textColor,
                }}
              >
                {poster.title}
              </h1>

              {/* Prize Highlight */}
              <div
                className="mt-5 inline-flex items-center gap-2 px-4 py-2 rounded-lg border bg-black/55 backdrop-blur-sm"
                style={{ borderColor: poster.accentColor }}
              >
                <Trophy className="w-4 h-4" style={{ color: poster.accentColor }} />
                <span className="text-[11px] uppercase tracking-wider opacity-80">Prize Pool:</span>
                <span className="text-lg font-black" style={{ color: poster.accentColor }}>
                  {poster.prizePool}
                </span>
              </div>
            </div>

            {/* Details Grid */}
            <div className="relative z-10 px-6 pb-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 rounded-lg border border-white/15 bg-black/60 backdrop-blur-sm p-3 text-center">
                <div className="space-y-0.5">
                  <div className="flex items-center justify-center gap-1 text-[9px] uppercase tracking-wider opacity-70">
                    <Calendar className="w-3 h-3" style={{ color: poster.accentColor }} /> Date
                  </div>
                  <div className="text-[11px] font-bold truncate">{poster.dateText}</div>
                </div>
                <div className="space-y-0.5">
                  <div className="flex items-center justify-center gap-1 text-[9px] uppercase tracking-wider opacity-70">
                    <Clock className="w-3 h-3" style={{ color: poster.accentColor }} /> Time
                  </div>
                  <div className="text-[11px] font-bold truncate">{poster.timeText}</div>
                </div>
                <div className="space-y-0.5">
                  <div className="flex items-center justify-center gap-1 text-[9px] uppercase tracking-wider opacity-70">
                    <Users className="w-3 h-3" style={{ color: poster.accentColor }} /> Slots
                  </div>
                  <div className="text-[11px] font-bold truncate">{poster.slotsText}</div>
                </div>
                <div className="space-y-0.5">
                  <div className="text-[9px] uppercase tracking-wider opacity-70">Entry</div>
                  <div className="text-[11px] font-bold truncate" style={{ color: poster.accentColor }}>
                    {poster.entryFee}
                  </div>
                </div>
              </div>
            </div>

            {/* Footer */}
            <div
              className="relative z-10 px-6 py-2.5 text-center text-[10px] font-bold tracking-[0.2em] uppercase"
              style={{ backgroundColor: poster.primaryColor, color: '#ffffff' }}
            >
              {poster.footerText}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
