import React from 'react';
import {
  BellRing,
  Crown,
  HelpCircle,
  MessageSquare,
  Radio,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import type { AppRoute } from '../types';

interface HowItWorksModalProps {
  open: boolean;
  onClose: () => void;
  onNavigate: (route: AppRoute) => void;
}

const GUIDE_STEPS: {
  title: string;
  desc: string;
  actionLabel: string;
  route: AppRoute;
  icon: React.ReactNode;
}[] = [
  {
    title: '1. Sign In & Create Your Squad',
    desc: 'Go to Teams & Squad Registration, enter your 4 main players (plus optional substitute) with accurate In-Game IDs, and upload or design your team crest.',
    actionLabel: 'Open Teams',
    route: 'teams',
    icon: <Users className="w-5 h-5 text-purple-400" />,
  },
  {
    title: '2. Tournaments, Scrims & Live Timers',
    desc: 'Every event shows a live countdown (hours, minutes, seconds), how many hours it stays open, how many days the series runs, and total squad/player scale.',
    actionLabel: 'Browse Scrims',
    route: 'scrims',
    icon: <Trophy className="w-5 h-5 text-emerald-400" />,
  },
  {
    title: '3. Auto-Booking & Slot Rules',
    desc: 'When you register with open slots available, our Auto-Registration Bot reserves your slot number instantly and sends it for quick verification. If slots are full, NAMO Premium members can agree to request a priority slot.',
    actionLabel: 'View Tournaments',
    route: 'tournaments',
    icon: <BellRing className="w-5 h-5 text-amber-400" />,
  },
  {
    title: '4. NAMO Premium Crown Badge & Contact',
    desc: 'Members who activate NAMO Premium (₹199/mo) get a special golden Crown badge next to their username, +3 separate leaderboard bonus points per eligible match, 1 free scrim slot next month, and direct Founder/Premium contact.',
    actionLabel: 'Explore Premium',
    route: 'premium',
    icon: <Crown className="w-5 h-5 text-amber-300" />,
  },
  {
    title: '5. Live Broadcasts & Chat',
    desc: 'Watch finals and scrim highlights right inside the app and cheer in live chat — Premium members stand out with their Crown badge beside their name.',
    actionLabel: 'Watch Live',
    route: 'live',
    icon: <Radio className="w-5 h-5 text-red-400" />,
  },
  {
    title: '6. Support Desk & Certificates',
    desc: 'Need help with scrim timings, slots, or cancellations? Message the Support Desk with screenshots or short clips. Verified winners receive downloadable PNG/PDF certificates inside My Profile.',
    actionLabel: 'Open Support',
    route: 'support',
    icon: <MessageSquare className="w-5 h-5 text-sky-400" />,
  },
];

export const HowItWorksModal: React.FC<HowItWorksModalProps> = ({
  open,
  onClose,
  onNavigate,
}) => {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
      <div className="w-full max-w-3xl max-h-[88vh] overflow-y-auto rounded-2xl border border-purple-500/35 bg-[#100e18] p-6 sm:p-8 space-y-6">
        <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-4">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-purple-600/20 border border-purple-500/30 flex items-center justify-center shrink-0">
              <HelpCircle className="w-5 h-5 text-purple-300" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-white">How NAMO ORG Works</h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                Quick beginner guide — tap any section below to jump right in.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close How It Works guide"
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {GUIDE_STEPS.map((step) => (
            <div
              key={step.title}
              className="rounded-xl border border-white/10 bg-[#09090d] p-4 flex flex-col justify-between gap-3"
            >
              <div>
                <div className="flex items-center gap-2.5">
                  {step.icon}
                  <h3 className="text-sm font-semibold text-white">{step.title}</h3>
                </div>
                <p className="mt-2 text-xs text-zinc-300 leading-relaxed">{step.desc}</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  onNavigate(step.route);
                  onClose();
                }}
                className="self-start text-xs font-semibold text-purple-300 hover:text-purple-200 underline cursor-pointer"
              >
                {step.actionLabel} →
              </button>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4 text-xs text-zinc-400">
          <span>Tip: Enable browser push notifications via the bell icon to receive live scrim start reminders automatically.</span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-purple-600 px-5 py-2 text-xs font-semibold text-white hover:bg-purple-500 cursor-pointer"
          >
            Got It!
          </button>
        </div>
      </div>
    </div>
  );
};
