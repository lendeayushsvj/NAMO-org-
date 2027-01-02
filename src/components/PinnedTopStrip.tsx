import React, { useEffect, useRef, useState } from 'react';
import { deleteDoc, doc } from 'firebase/firestore';
import { ArrowRight, ChevronLeft, ChevronRight, Pin, PinOff, Sparkles, Trophy, Megaphone, Users, Swords } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { db } from '../lib/firebase';
import { sanitizeExternalUrl } from '../lib/validation';
import type { AppRoute, PinnedAccentColor, PinnedItem } from '../types';

interface PinnedTopStripProps {
  onNavigate: (route: AppRoute) => void;
  onOpenEventId?: (eventId: string) => void;
}

const ACCENT_MAP: Record<PinnedAccentColor, { card: string; badge: string; btn: string }> = {
  sky: {
    card: 'border-sky-400/45 from-sky-500/20 via-[#0d192b]/95 to-indigo-500/15',
    badge: 'bg-sky-500/25 text-sky-200 border-sky-400/40',
    btn: 'bg-sky-500 text-slate-950 hover:bg-sky-400',
  },
  amber: {
    card: 'border-amber-400/45 from-amber-500/20 via-[#1a140d]/95 to-orange-500/15',
    badge: 'bg-amber-500/25 text-amber-200 border-amber-400/40',
    btn: 'bg-amber-500 text-slate-950 hover:bg-amber-400',
  },
  rose: {
    card: 'border-rose-400/45 from-rose-500/20 via-[#1c0f18]/95 to-pink-500/15',
    badge: 'bg-rose-500/25 text-rose-200 border-rose-400/40',
    btn: 'bg-rose-500 text-white hover:bg-rose-400',
  },
  emerald: {
    card: 'border-emerald-400/45 from-emerald-500/20 via-[#0d1a16]/95 to-teal-500/15',
    badge: 'bg-emerald-500/25 text-emerald-200 border-emerald-400/40',
    btn: 'bg-emerald-500 text-slate-950 hover:bg-emerald-400',
  },
  purple: {
    card: 'border-purple-400/45 from-purple-500/20 via-[#140f21]/95 to-fuchsia-500/15',
    badge: 'bg-purple-500/25 text-purple-200 border-purple-400/40',
    btn: 'bg-purple-600 text-white hover:bg-purple-500',
  },
};

export const PinnedTopStrip: React.FC<PinnedTopStripProps> = ({ onNavigate, onOpenEventId }) => {
  const { pinnedItems, isAdmin } = useAuth();
  const trackRef = useRef<HTMLDivElement>(null);
  const [activeIdx, setActiveIdx] = useState(0);
  const [paused, setPaused] = useState(false);

  const visibleItems = pinnedItems
    .filter((item) => {
      if (!item.active) return false;
      if (item.expiresAt && new Date(item.expiresAt).getTime() < Date.now()) return false;
      return true;
    })
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || b.createdAt.localeCompare(a.createdAt));

  const scrollToSlide = (idx: number) => {
    const el = trackRef.current;
    if (!el || visibleItems.length === 0) return;
    const bounded = (idx + visibleItems.length) % visibleItems.length;
    setActiveIdx(bounded);
    const child = el.children[bounded] as HTMLElement | undefined;
    if (child) {
      el.scrollTo({ left: child.offsetLeft, behavior: 'smooth' });
    }
  };

  useEffect(() => {
    if (paused || visibleItems.length <= 1) return;
    const timer = window.setInterval(() => {
      scrollToSlide((activeIdx + 1) % visibleItems.length);
    }, 5500);
    return () => window.clearInterval(timer);
  }, [activeIdx, paused, visibleItems.length]);

  if (visibleItems.length === 0) return null;

  const handleOpen = (item: PinnedItem) => {
    if (item.targetId && (item.kind === 'tournament' || item.kind === 'scrim')) {
      if (onOpenEventId) {
        onOpenEventId(item.targetId);
        return;
      }
    }
    if (item.targetUrl) {
      const safe = sanitizeExternalUrl(item.targetUrl);
      if (safe) {
        window.location.assign(safe);
        return;
      }
    }
    if (item.targetRoute) {
      onNavigate(item.targetRoute);
      return;
    }
    if (item.kind === 'tournament') onNavigate('tournaments');
    else if (item.kind === 'scrim') onNavigate('scrims');
    else if (item.kind === 'lineup') onNavigate('lineup');
    else onNavigate('updates');
  };

  const handleUnpin = async (item: PinnedItem) => {
    try {
      await deleteDoc(doc(db, 'pinnedItems', item.id));
    } catch {
      // handled silently if offline
    }
  };

  const renderIcon = (kind: PinnedItem['kind']) => {
    if (kind === 'tournament') return <Trophy className="w-4 h-4 shrink-0" />;
    if (kind === 'scrim') return <Swords className="w-4 h-4 shrink-0" />;
    if (kind === 'lineup') return <Users className="w-4 h-4 shrink-0" />;
    if (kind === 'announcement') return <Megaphone className="w-4 h-4 shrink-0" />;
    return <Sparkles className="w-4 h-4 shrink-0" />;
  };

  return (
    <section
      aria-label="Pinned Highlights"
      className="space-y-2.5"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-200">
          <Pin className="w-3.5 h-3.5 text-amber-400" />
          Pinned by Admin ({visibleItems.length})
        </div>
        <div className="flex items-center gap-2">
          {visibleItems.length > 1 && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => scrollToSlide(activeIdx - 1)}
                aria-label="Previous pinned item"
                className="rounded-lg border border-white/15 bg-white/5 p-1 text-zinc-200 hover:border-amber-400/50 hover:text-white cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => scrollToSlide(activeIdx + 1)}
                aria-label="Next pinned item"
                className="rounded-lg border border-white/15 bg-white/5 p-1 text-zinc-200 hover:border-amber-400/50 hover:text-white cursor-pointer"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
          {isAdmin && (
            <button
              type="button"
              onClick={() => onNavigate('admin')}
              className="text-[11px] font-medium text-sky-300 hover:text-sky-200 cursor-pointer"
            >
              Manage Pins →
            </button>
          )}
        </div>
      </div>

      <div
        ref={trackRef}
        onScroll={(e) => {
          const el = e.currentTarget;
          if (!el.firstElementChild) return;
          const cardW = (el.firstElementChild as HTMLElement).offsetWidth + 12;
          if (cardW > 0) {
            const idx = Math.round(el.scrollLeft / cardW);
            if (idx !== activeIdx && idx >= 0 && idx < visibleItems.length) {
              setActiveIdx(idx);
            }
          }
        }}
        className="flex gap-3 overflow-x-auto snap-x snap-mandatory scroll-smooth pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {visibleItems.map((item) => {
          const style = ACCENT_MAP[item.accentColor] || ACCENT_MAP.sky;
          return (
            <div
              key={item.id}
              className={`snap-start shrink-0 rounded-2xl border bg-gradient-to-r p-4 sm:p-5 shadow-lg backdrop-blur-md transition-transform hover:-translate-y-0.5 ${
                visibleItems.length === 1 ? 'w-full' : 'w-[88%] sm:w-[70%] md:w-[49%]'
              } ${style.card}`}
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${style.badge}`}>
                      <Pin className="w-2.5 h-2.5" />
                      {item.badgeLabel || 'PINNED'}
                    </span>
                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-zinc-300">
                      {renderIcon(item.kind)}
                      {item.kind}
                    </span>
                  </div>
                  <h3 className="text-base sm:text-lg font-extrabold text-white leading-snug truncate">
                    {item.title}
                  </h3>
                  {item.subtitle && (
                    <p className="text-xs text-zinc-300 line-clamp-2">{item.subtitle}</p>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleOpen(item)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition-colors cursor-pointer ${style.btn}`}
                  >
                    Open
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => handleUnpin(item)}
                      title="Unpin from top"
                      aria-label="Unpin from top"
                      className="rounded-lg border border-white/15 bg-black/30 p-2 text-zinc-300 hover:border-rose-400/50 hover:text-rose-200 cursor-pointer"
                    >
                      <PinOff className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {visibleItems.length > 1 && (
        <div className="flex justify-center gap-1.5">
          {visibleItems.map((it, idx) => (
            <button
              key={it.id}
              type="button"
              onClick={() => scrollToSlide(idx)}
              aria-label={`Go to pinned slide ${idx + 1}`}
              className={`h-1.5 rounded-full transition-all cursor-pointer ${
                idx === activeIdx ? 'w-5 bg-amber-400' : 'w-1.5 bg-white/25 hover:bg-white/45'
              }`}
            />
          ))}
        </div>
      )}
    </section>
  );
};
