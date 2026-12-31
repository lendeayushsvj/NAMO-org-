import React from 'react';
import { Crown } from 'lucide-react';

interface PremiumBadgeProps {
  compact?: boolean;
  label?: string;
  className?: string;
}

/**
 * Distinctive verified symbol shown beside usernames of active NAMO Premium members.
 */
export const PremiumBadge: React.FC<PremiumBadgeProps> = ({
  compact = false,
  label = 'PRO',
  className = '',
}) => {
  if (compact) {
    return (
      <span
        title="NAMO Premium Member"
        aria-label="NAMO Premium Member"
        className={`inline-flex items-center justify-center rounded-full bg-gradient-to-tr from-amber-500 to-yellow-300 text-[#09090d] h-4 w-4 shrink-0 align-middle ${className}`}
      >
        <Crown className="h-2.5 w-2.5 fill-[#09090d]" />
      </span>
    );
  }
  return (
    <span
      title="Verified NAMO Premium Member"
      className={`inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-amber-500/20 via-yellow-400/20 to-purple-500/20 border border-amber-400/50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-300 shrink-0 align-middle ${className}`}
    >
      <Crown className="h-3 w-3 text-amber-300 fill-amber-300/30" />
      <span>{label}</span>
    </span>
  );
};
