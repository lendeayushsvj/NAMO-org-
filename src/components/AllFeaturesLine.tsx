import React, { useRef, useState } from 'react';
import {
  Bot,
  ChevronLeft,
  ChevronRight,
  Crown,
  Gamepad2,
  Gift,
  HelpCircle,
  Image as ImageIcon,
  KeyRound,
  LayoutGrid,
  Megaphone,
  MessageSquare,
  Radio,
  Shield,
  ShieldCheck,
  Sparkles,
  Trophy,
  User as UserIcon,
  Users,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import type { AppRoute } from '../types';

type FeatureTier = 'all' | 'normal' | 'pro' | 'staff';

interface FeatureEntry {
  id: string;
  label: string;
  desc: string;
  tier: 'normal' | 'pro' | 'staff';
  route?: AppRoute;
  action?: 'adminPopup';
  icon: React.ReactNode;
}

interface AllFeaturesLineProps {
  onNavigate: (route: AppRoute) => void;
  onOpenAdminPopup?: () => void;
}

export const AllFeaturesLine: React.FC<AllFeaturesLineProps> = ({
  onNavigate,
  onOpenAdminPopup,
}) => {
  const { isAdmin, isAuthorizedModerator, profile } = useAuth();
  const [tier, setTier] = useState<FeatureTier>('all');
  const [expanded, setExpanded] = useState(false);
  const railRef = useRef<HTMLDivElement>(null);

  const features: FeatureEntry[] = [
    // NORMAL (Free for everyone)
    { id: 'tournaments', label: 'Tournaments', desc: 'Join official cups', tier: 'normal', route: 'tournaments', icon: <Trophy className="w-4 h-4 text-sky-300" /> },
    { id: 'scrims', label: 'Daily & Sunday Scrims', desc: '3/5/9 PM lobbies', tier: 'normal', route: 'scrims', icon: <Sparkles className="w-4 h-4 text-cyan-300" /> },
    { id: 'miniGames', label: 'Mini Games (6 Free)', desc: 'Daily IST rankings', tier: 'normal', route: 'miniGames', icon: <Gamepad2 className="w-4 h-4 text-emerald-300" /> },
    { id: 'leaderboard', label: 'Leaderboard', desc: 'Live squad points', tier: 'normal', route: 'leaderboard', icon: <Trophy className="w-4 h-4 text-amber-300" /> },
    { id: 'teams', label: 'Squads & Teams', desc: 'Register 4-man roster', tier: 'normal', route: 'teams', icon: <Users className="w-4 h-4 text-indigo-300" /> },
    { id: 'lineup', label: 'Lineup Showcase', desc: 'Show your squad', tier: 'normal', route: 'lineup', icon: <Users className="w-4 h-4 text-sky-300" /> },
    { id: 'worldChat', label: 'World Chat & DM', desc: 'LFG & recruitment', tier: 'normal', route: 'worldChat', icon: <MessageSquare className="w-4 h-4 text-purple-300" /> },
    { id: 'rewards', label: 'Daily Tasks & Rewards', desc: 'Earn reward points', tier: 'normal', route: 'rewards', icon: <Gift className="w-4 h-4 text-pink-300" /> },
    { id: 'poster', label: 'Poster Studio', desc: 'Create event posters', tier: 'normal', route: 'poster', icon: <ImageIcon className="w-4 h-4 text-teal-300" /> },
    { id: 'live', label: 'Live Streams', desc: 'Watch match action', tier: 'normal', route: 'live', icon: <Radio className="w-4 h-4 text-rose-300" /> },
    { id: 'updates', label: 'Update Center', desc: 'Latest org news', tier: 'normal', route: 'updates', icon: <Megaphone className="w-4 h-4 text-amber-300" /> },
    { id: 'coaching', label: 'Live Coaching & Tips', desc: 'Game coaches + record', tier: 'normal', route: 'coaching', icon: <Sparkles className="w-4 h-4 text-sky-300" /> },
    { id: 'communityHub', label: 'Polls, Ads & Videos', desc: 'Scrim polls, slots, DM', tier: 'normal', route: 'communityHub', icon: <Users className="w-4 h-4 text-cyan-300" /> },
    { id: 'aiChat', label: 'AI Chat (Phase 1–2)', desc: 'Instant esports help', tier: 'normal', route: 'aiChat', icon: <Bot className="w-4 h-4 text-sky-300" /> },
    { id: 'profile', label: 'Profile & Player ID', desc: 'Share your web link', tier: 'normal', route: 'profile', icon: <UserIcon className="w-4 h-4 text-zinc-200" /> },
    { id: 'support', label: 'Support Desk', desc: '24/7 ticket help', tier: 'normal', route: 'support', icon: <HelpCircle className="w-4 h-4 text-emerald-300" /> },

    // PRO (Premium & OG perks)
    { id: 'pro_vip', label: 'PRO Premium VIP', desc: 'Priority & VIP badge', tier: 'pro', route: 'premium', icon: <Crown className="w-4 h-4 text-amber-300" /> },
    { id: 'pro_og_ai', label: 'OG Live AI Mod', desc: 'Phase 3 (₹1000+ / Staff)', tier: 'pro', route: 'aiChat', icon: <Bot className="w-4 h-4 text-amber-300" /> },
    { id: 'pro_season', label: 'Season 100K Rewards', desc: 'Grand finale prize pool', tier: 'pro', route: 'profile', icon: <Gift className="w-4 h-4 text-amber-300" /> },
    { id: 'pro_bonus_lb', label: 'Bonus Leaderboard', desc: 'Extra ranking rewards', tier: 'pro', route: 'leaderboard', icon: <Trophy className="w-4 h-4 text-amber-300" /> },
    { id: 'pro_idp', label: 'Priority Room IDP', desc: 'Instant match alerts', tier: 'pro', route: 'scrims', icon: <KeyRound className="w-4 h-4 text-amber-300" /> },

    // STAFF (Only shown to Admin, Co-Admin & Authorized Mods)
    ...(isAdmin || isAuthorizedModerator
      ? [
          { id: 'staff_popup', label: 'Admin Quick Popup', desc: 'All 48+ tools instant', tier: 'staff' as const, action: 'adminPopup' as const, icon: <Shield className="w-4 h-4 text-purple-300" /> },
          { id: 'staff_mod', label: 'Moderator Panel', desc: 'Manage lobbies & chat', tier: 'staff' as const, route: 'moderator' as const, icon: <ShieldCheck className="w-4 h-4 text-emerald-300" /> },
          { id: 'staff_hq', label: 'HQ Workspace', desc: 'Private staff room', tier: 'staff' as const, route: 'workspace' as const, icon: <LayoutGrid className="w-4 h-4 text-cyan-300" /> },
        ]
      : []),
  ];

  const visible = tier === 'all' ? features : features.filter((f) => f.tier === tier);

  const slide = (dx: number) => {
    railRef.current?.scrollBy({ left: dx, behavior: 'smooth' });
  };

  return (
    <section
      id="all-features-line"
      aria-label="All Platform Features"
      className="namo-3d-enter rounded-2xl border border-sky-400/25 bg-[#0c0e1a]/88 p-4 sm:p-5 backdrop-blur-md shadow-2xl space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2 text-sm font-extrabold text-white tracking-wide">
          <LayoutGrid className="w-4 h-4 text-sky-400" />
          <span>All Features</span>
          <span className="text-[11px] font-normal text-zinc-400">
            · {profile?.isPremium ? 'PRO Active' : 'Normal & PRO'}
          </span>
        </div>

        {/* Tier Filter Buttons */}
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: 'all' as const, label: `All (${features.length})` },
            { id: 'normal' as const, label: 'Normal (Free)' },
            { id: 'pro' as const, label: 'PRO / OG' },
            ...(isAdmin || isAuthorizedModerator ? [{ id: 'staff' as const, label: 'Staff' }] : []),
          ].map((btn) => (
            <button
              key={btn.id}
              type="button"
              onClick={() => setTier(btn.id)}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                tier === btn.id
                  ? btn.id === 'pro'
                    ? 'bg-amber-500 text-slate-950'
                    : btn.id === 'staff'
                      ? 'bg-purple-600 text-white'
                      : 'bg-sky-500 text-slate-950'
                  : 'border border-white/10 bg-white/5 text-zinc-300 hover:border-white/25'
              }`}
            >
              {btn.label}
            </button>
          ))}

          <button
            type="button"
            onClick={() => setExpanded((e) => !e)}
            className="rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] font-semibold text-zinc-200 hover:bg-white/10 cursor-pointer"
          >
            {expanded ? 'Line View' : 'View All'}
          </button>

          {!expanded && (
            <div className="hidden sm:flex items-center gap-1 ml-1">
              <button
                type="button"
                onClick={() => slide(-280)}
                aria-label="Slide features left"
                className="rounded-md border border-white/15 bg-white/5 p-1 text-zinc-200 hover:border-sky-400 cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => slide(280)}
                aria-label="Slide features right"
                className="rounded-md border border-white/15 bg-white/5 p-1 text-zinc-200 hover:border-sky-400 cursor-pointer"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Single Horizontal Slidable Line OR Expanded Grid */}
      <div
        ref={railRef}
        className={
          expanded
            ? 'grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2.5'
            : 'flex gap-2.5 overflow-x-auto snap-x snap-mandatory scroll-smooth pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden'
        }
      >
        {visible.map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => {
              if (f.action === 'adminPopup' && onOpenAdminPopup) onOpenAdminPopup();
              else if (f.route) onNavigate(f.route);
            }}
            className={`namo-3d-card snap-start flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-left transition cursor-pointer ${
              expanded ? 'w-full' : 'shrink-0 min-w-[185px]'
            } ${
              f.tier === 'pro'
                ? 'border-amber-400/40 bg-gradient-to-br from-amber-500/15 to-[#17120c] hover:border-amber-300'
                : f.tier === 'staff'
                  ? 'border-purple-400/45 bg-gradient-to-br from-purple-600/15 to-[#130f22] hover:border-purple-300'
                  : 'border-white/10 bg-[#121526]/90 hover:border-sky-400/50'
            }`}
          >
            <div className="shrink-0">{f.icon}</div>
            <div className="min-w-0">
              <div className="text-xs font-bold text-white truncate flex items-center gap-1.5">
                <span className="truncate">{f.label}</span>
                {f.tier === 'pro' && (
                  <span className="text-[9px] font-black uppercase text-amber-300 shrink-0">PRO</span>
                )}
                {f.tier === 'staff' && (
                  <span className="text-[9px] font-black uppercase text-purple-300 shrink-0">STAFF</span>
                )}
              </div>
              <div className="text-[10px] text-zinc-400 truncate">{f.desc}</div>
            </div>
          </button>
        ))}
      </div>
    </section>
  );
};
