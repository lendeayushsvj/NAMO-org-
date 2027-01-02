import React, { useState } from 'react';
import { Check, Copy, Globe, QrCode, Send, Share2, X } from 'lucide-react';
import {
  getPublicShareUrl,
  isUsingCustomDomain,
  PUBLIC_SITE_ORIGIN,
  setUseCustomDomain,
} from '../lib/validation';
import { QrShareCard } from './QrShareCard';

interface WebsiteShareModalProps {
  open: boolean;
  onClose: () => void;
  path?: string;
  title?: string;
}

export const WebsiteShareModal: React.FC<WebsiteShareModalProps> = ({
  open,
  onClose,
  path = '',
  title = 'NAMO ORG — Esports & Tournament Platform',
}) => {
  const [copied, setCopied] = useState(false);
  const [showQr, setShowQr] = useState(true);
  const [useCustom, setUseCustom] = useState<boolean>(() => isUsingCustomDomain());

  if (!open) return null;

  const shareUrl = getPublicShareUrl(path);
  const shareText = `Join ${title} for Free Fire MAX, BGMI & esports tournaments, daily scrims, live coaching, and rewards! ${shareUrl}`;

  const toggleDomainMode = (custom: boolean) => {
    setUseCustomDomain(custom);
    setUseCustom(custom);
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      setCopied(false);
    }
  };

  const handleNativeShare = async () => {
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({ title, text: shareText, url: shareUrl });
      } catch {
        // user dismissed
      }
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Share NAMO ORG Website"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md max-h-[92vh] overflow-y-auto rounded-2xl border border-sky-400/40 bg-[#0d0e1a] p-5 shadow-2xl space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <div className="flex items-center gap-2 text-white font-extrabold text-base">
            <Globe className="w-5 h-5 text-sky-400" />
            <span>Share {useCustom ? PUBLIC_SITE_ORIGIN.replace('https://', '') : 'Live App Link'}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share modal"
            className="rounded-lg border border-white/10 bg-white/5 p-1.5 text-zinc-300 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Link Mode Toggle */}
        <div className="space-y-1.5">
          <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-white/10 bg-[#070812] p-1">
            <button
              type="button"
              onClick={() => toggleDomainMode(false)}
              className={`rounded-lg py-1.5 text-[11px] font-bold cursor-pointer ${
                !useCustom ? 'bg-emerald-500 text-slate-950' : 'text-zinc-400 hover:text-white'
              }`}
            >
              Working Link (Scan Now ✓)
            </button>
            <button
              type="button"
              onClick={() => toggleDomainMode(true)}
              className={`rounded-lg py-1.5 text-[11px] font-bold cursor-pointer ${
                useCustom ? 'bg-amber-500 text-slate-950' : 'text-zinc-400 hover:text-white'
              }`}
            >
              namo.org.in (Custom)
            </button>
          </div>
          {useCustom && (
            <p className="text-[10px] text-amber-200/90 leading-snug">
              Use <strong>namo.org.in</strong> only after you buy the domain and point its DNS to your published app—otherwise scanning shows &ldquo;DNS_PROBE_FINISHED_NXDOMAIN&rdquo;.
            </p>
          )}
        </div>

        <div className="flex items-center gap-2">
          <input
            readOnly
            value={shareUrl}
            aria-label="Public website URL"
            className="flex-1 min-w-0 rounded-xl border border-white/15 bg-[#070812] px-3 py-2.5 text-xs font-mono text-sky-200"
          />
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-sky-500 px-3.5 py-2.5 text-xs font-bold text-slate-950 hover:bg-sky-400 shrink-0 cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'Copied!' : 'Copy'}
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <a
            href={`https://wa.me/?text=${encodeURIComponent(shareText)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-1 rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-2 py-2.5 text-xs font-bold text-emerald-200 hover:bg-emerald-500/25"
          >
            <Send className="w-3.5 h-3.5" /> WhatsApp
          </a>
          <a
            href={`https://t.me/share/url?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent(title)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-1 rounded-xl border border-sky-400/40 bg-sky-500/15 px-2 py-2.5 text-xs font-bold text-sky-200 hover:bg-sky-500/25"
          >
            <Send className="w-3.5 h-3.5" /> Telegram
          </a>
          <button
            type="button"
            onClick={() => setShowQr((s) => !s)}
            className={`inline-flex items-center justify-center gap-1 rounded-xl border px-2 py-2.5 text-xs font-bold cursor-pointer ${
              showQr
                ? 'border-purple-400/60 bg-purple-600/30 text-purple-100'
                : 'border-white/15 bg-white/5 text-zinc-200'
            }`}
          >
            <QrCode className="w-3.5 h-3.5" /> QR Code
          </button>
        </div>

        {showQr && (
          <QrShareCard
            compact
            kind="website"
            title="NAMO ORG"
            subtitle="Scan to open namo.org.in"
            path={path}
            uniqueKey="official"
          />
        )}

        {typeof navigator !== 'undefined' && 'share' in navigator && (
          <button
            type="button"
            onClick={() => void handleNativeShare()}
            className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-purple-600 to-sky-600 px-4 py-2.5 text-xs font-bold text-white hover:opacity-95 cursor-pointer"
          >
            <Share2 className="w-3.5 h-3.5" /> Share via Phone Apps
          </button>
        )}

        <div className="text-center text-[10px] text-zinc-500">
          Created by <span className="font-bold text-purple-300">{'{NAMO}SVJ'}</span>
        </div>
      </div>
    </div>
  );
};
