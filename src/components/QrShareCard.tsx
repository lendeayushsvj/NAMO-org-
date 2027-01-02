import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, Download, QrCode, Share2, X } from 'lucide-react';
import { getPublicShareUrl } from '../lib/validation';

export type QrKind =
  | 'website'
  | 'tournament'
  | 'scrim'
  | 'lobby'
  | 'coaching'
  | 'ad'
  | 'profile'
  | 'poll'
  | 'video';

interface QrThemeMeta {
  badge: string;
  fg: string;
  accent: string;
}

const QR_KIND_META: Record<QrKind, QrThemeMeta> = {
  website: { badge: 'OFFICIAL WEBSITE', fg: '#0c162d', accent: '#0ea5e9' },
  tournament: { badge: 'TOURNAMENT QR', fg: '#2b0f47', accent: '#a855f7' },
  scrim: { badge: 'SCRIM LOBBY QR', fg: '#06322d', accent: '#10b981' },
  lobby: { badge: 'LOBBY INVITE QR', fg: '#082f49', accent: '#06b6d4' },
  coaching: { badge: 'COACHING HUB QR', fg: '#4a1030', accent: '#ec4899' },
  ad: { badge: 'AD / PARTNER QR', fg: '#451a03', accent: '#f59e0b' },
  profile: { badge: 'PLAYER PROFILE QR', fg: '#1e1b4b', accent: '#6366f1' },
  poll: { badge: 'SCRIM POLL QR', fg: '#0c4a6e', accent: '#38bdf8' },
  video: { badge: 'OFFICIAL VIDEO QR', fg: '#3b0764', accent: '#c084fc' },
};

function shortHashCode(input: string): string {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `NM-${(h >>> 0).toString(36).toUpperCase().slice(0, 6).padStart(6, '0')}`;
}

export interface QrSharePayload {
  kind: QrKind;
  title: string;
  subtitle?: string;
  path?: string;
  rawUrl?: string;
  uniqueKey?: string;
}

interface QrShareCardProps extends QrSharePayload {
  compact?: boolean;
}

export const QrShareCard: React.FC<QrShareCardProps> = ({
  kind,
  title,
  subtitle,
  path = '',
  rawUrl,
  uniqueKey,
  compact = false,
}) => {
  const [dataUrl, setDataUrl] = useState('');
  const [copied, setCopied] = useState(false);
  const [originTick, setOriginTick] = useState(0);

  useEffect(() => {
    const onChange = () => setOriginTick((n) => n + 1);
    window.addEventListener('namo-share-origin-changed', onChange);
    return () => window.removeEventListener('namo-share-origin-changed', onChange);
  }, []);

  const meta = QR_KIND_META[kind] || QR_KIND_META.website;
  const targetUrl = useMemo(() => {
    if (rawUrl) return rawUrl;
    const base = getPublicShareUrl(path);
    const sep = base.includes('?') ? '&' : '?';
    const tag = uniqueKey ? `${kind}-${uniqueKey}` : kind;
    return `${base}${base.includes('#') ? '' : `${sep}qr=${encodeURIComponent(tag)}`}`;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rawUrl, path, kind, uniqueKey, originTick]);

  const codeId = useMemo(
    () => shortHashCode(`${kind}|${title}|${uniqueKey || targetUrl}`),
    [kind, title, uniqueKey, targetUrl]
  );

  useEffect(() => {
    let cancelled = false;
    QRCode.toDataURL(targetUrl, {
      errorCorrectionLevel: 'H',
      margin: 2,
      width: compact ? 220 : 300,
      color: {
        dark: meta.fg,
        light: '#ffffff',
      },
    })
      .then((url) => {
        if (!cancelled) setDataUrl(url);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [targetUrl, meta.fg, compact]);

  const handleDownloadBranded = async () => {
    if (!dataUrl) return;
    const canvas = document.createElement('canvas');
    canvas.width = 560;
    canvas.height = 700;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Dark esports gradient frame
    const bg = ctx.createLinearGradient(0, 0, 560, 700);
    bg.addColorStop(0, '#070914');
    bg.addColorStop(1, '#140f26');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 560, 700);

    // Accent border
    ctx.strokeStyle = meta.accent;
    ctx.lineWidth = 6;
    ctx.strokeRect(18, 18, 524, 664);

    // Header
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 34px Outfit, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('{NAMO} ORG', 280, 78);

    ctx.fillStyle = meta.accent;
    ctx.font = 'bold 16px Outfit, sans-serif';
    ctx.fillText(meta.badge, 280, 108);

    // White rounded QR container
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(105, 138, 350, 350);

    const img = new Image();
    img.src = dataUrl;
    await new Promise<void>((res) => {
      img.onload = () => res();
      img.onerror = () => res();
    });
    ctx.drawImage(img, 120, 153, 320, 320);

    // Title & Subtitle
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 24px Outfit, sans-serif';
    const cleanTitle = title.length > 30 ? `${title.slice(0, 29)}…` : title;
    ctx.fillText(cleanTitle, 280, 540);

    if (subtitle) {
      ctx.fillStyle = '#cbd5e1';
      ctx.font = '15px sans-serif';
      const cleanSub = subtitle.length > 44 ? `${subtitle.slice(0, 43)}…` : subtitle;
      ctx.fillText(cleanSub, 280, 572);
    }

    ctx.fillStyle = meta.accent;
    ctx.font = 'bold 16px monospace';
    ctx.fillText(`UNIQUE ID: ${codeId}`, 280, 610);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '13px sans-serif';
    ctx.fillText('namo.org.in  •  Created by {NAMO}SVJ', 280, 646);

    const out = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = out;
    a.download = `NAMO-QR-${codeId}.png`;
    a.click();
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(targetUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  const handleShare = async () => {
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({ title, text: `Scan QR or open: ${title}`, url: targetUrl });
      } catch {
        // cancelled
      }
    }
  };

  return (
    <div
      className="rounded-2xl border bg-[#0b0d19] p-4 flex flex-col items-center text-center gap-3"
      style={{ borderColor: `${meta.accent}66` }}
    >
      <div
        className="rounded-full px-3 py-0.5 text-[10px] font-black tracking-widest uppercase"
        style={{ backgroundColor: `${meta.accent}24`, color: meta.accent }}
      >
        {meta.badge}
      </div>

      <div className="rounded-xl bg-white p-2 shadow-lg">
        {dataUrl ? (
          <img
            src={dataUrl}
            alt={`Unique QR code for ${title}`}
            className={compact ? 'h-36 w-36' : 'h-48 w-48'}
          />
        ) : (
          <div className={`${compact ? 'h-36 w-36' : 'h-48 w-48'} flex items-center justify-center text-zinc-500 text-xs`}>
            Generating QR...
          </div>
        )}
      </div>

      <div className="space-y-0.5 max-w-full">
        <div className="text-sm font-extrabold text-white truncate">{title}</div>
        {subtitle && <div className="text-[11px] text-zinc-400 truncate">{subtitle}</div>}
        <div className="font-mono text-[10px] font-bold" style={{ color: meta.accent }}>
          ID: {codeId}
        </div>
        <div className="text-[10px] text-zinc-500">namo.org.in · Created by {'{NAMO}SVJ'}</div>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-1.5 w-full">
        <button
          type="button"
          onClick={() => void handleDownloadBranded()}
          className="inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-[11px] font-bold text-slate-950 cursor-pointer"
          style={{ backgroundColor: meta.accent }}
        >
          <Download className="w-3.5 h-3.5" /> Save QR PNG
        </button>
        <button
          type="button"
          onClick={() => void handleCopy()}
          className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-white/10 cursor-pointer"
        >
          {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
          {copied ? 'Copied!' : 'Copy Link'}
        </button>
        {typeof navigator !== 'undefined' && 'share' in navigator && (
          <button
            type="button"
            onClick={() => void handleShare()}
            className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1.5 text-[11px] font-bold text-zinc-200 hover:bg-white/10 cursor-pointer"
          >
            <Share2 className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    </div>
  );
};

interface QrShareModalProps {
  payload: QrSharePayload | null;
  onClose: () => void;
}

export const QrShareModal: React.FC<QrShareModalProps> = ({ payload, onClose }) => {
  if (!payload) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Unique QR Code Share"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-2xl border border-sky-400/35 bg-[#090a14] p-4 shadow-2xl space-y-3"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-xs font-extrabold text-white">
            <QrCode className="w-4 h-4 text-sky-400" />
            <span>Scan or Download Unique QR</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close QR popup"
            className="rounded-lg border border-white/10 bg-white/5 p-1 text-zinc-300 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <QrShareCard {...payload} />
      </div>
    </div>
  );
};
