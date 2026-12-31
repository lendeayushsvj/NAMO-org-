import React from 'react';
import { ExternalLink, Megaphone } from 'lucide-react';
import { sanitizeExternalUrl } from '../lib/validation';
import type { AdBanner } from '../types';

interface AdBannerStripProps {
  ads: AdBanner[];
  enabled: boolean;
  placement: AdBanner['placement'];
}

export const AdBannerStrip: React.FC<AdBannerStripProps> = ({ ads, enabled, placement }) => {
  if (!enabled) return null;
  const activeAds = ads.filter((a) => a.active && a.placement === placement);
  if (activeAds.length === 0) return null;

  return (
    <div className="space-y-4">
      {activeAds.map((ad) => {
        const safeUrl = sanitizeExternalUrl(ad.ctaUrl);
        return (
          <div
            key={ad.id}
            className="relative overflow-hidden rounded-xl border border-amber-400/30 bg-gradient-to-r from-[#1a1426] via-[#12101a] to-[#1a131c] flex flex-col md:flex-row items-stretch"
          >
            {ad.bannerUrl && (
              <div className="md:w-64 h-36 md:h-auto shrink-0 bg-[#09090d] overflow-hidden">
                <img
                  src={ad.bannerUrl}
                  alt={ad.title}
                  className="h-full w-full object-cover"
                  referrerPolicy="no-referrer"
                />
              </div>
            )}
            <div className="flex-1 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="min-w-0">
                <div className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-amber-300">
                  <Megaphone className="w-3.5 h-3.5" />
                  Sponsored Announcement
                </div>
                <h3 className="mt-1 text-base font-bold text-white">{ad.title}</h3>
                {ad.description && (
                  <p className="mt-1 text-xs text-zinc-300 leading-relaxed max-w-2xl">
                    {ad.description}
                  </p>
                )}
              </div>
              {safeUrl && (
                <a
                  href={safeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-4 py-2 text-xs font-bold text-[#09090d] hover:bg-amber-400 transition-colors shrink-0 self-start sm:self-center"
                >
                  {ad.ctaText || 'Learn More'}
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
};
