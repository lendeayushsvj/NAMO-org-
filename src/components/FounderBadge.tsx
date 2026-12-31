import React from 'react';
import { Crown } from 'lucide-react';

interface FounderBadgeProps {
  compact?: boolean;
  label?: string;
  className?: string;
}

/**
 * Special Founder Admin symbol displayed beside the Founder Admin's name.
 * Styled distinctly from Premium and Moderator badges.
 */
export const FounderBadge: React.FC<FounderBadgeProps> = ({
  compact = false,
  label = 'FOUNDER',
  className = '',
}) => {
  if (compact) {
    return (
      <span
        title="Founder Admin — NAMO ORG Owner"
        aria-label="Founder Admin"
        className={`inline-flex items-center justify-center rounded-full bg-gradient-to-tr from-purple-600 via-fuchsia-500 to-amber-400 p-[1px] shrink-0 align-middle shadow-[0_0_10px_rgba(192,132,252,0.55)] ${className}`}
      >
        <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-[#120b20] text-amber-300">
          <Crown className="h-2.5 w-2.5 fill-amber-300" />
        </span>
      </span>
    );
  }

  return (
    <span
      title="Verified Founder Admin — NAMO ORG Owner"
      className={`inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-purple-600/30 via-fuchsia-500/25 to-amber-500/25 border border-amber-300/60 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-amber-200 shadow-[0_0_12px_rgba(168,85,247,0.35)] shrink-0 align-middle ${className}`}
    >
      <Crown className="h-3 w-3 text-amber-300 fill-amber-300" />
      <span>{label}</span>
    </span>
  );
};
