import React from 'react';

interface ModeratorBadgeProps {
  symbol?: string;
  label?: string;
  compact?: boolean;
  className?: string;
}

/**
 * Custom Moderator badge assigned by the Founder Admin.
 */
export const ModeratorBadge: React.FC<ModeratorBadgeProps> = ({
  symbol = '🛡️',
  label = 'MOD',
  compact = false,
  className = '',
}) => {
  if (compact) {
    return (
      <span
        title={`Moderator — ${label}`}
        aria-label={`Moderator ${label}`}
        className={`inline-flex items-center justify-center rounded-full bg-emerald-500/20 border border-emerald-400/50 text-[10px] leading-none h-4 min-w-4 px-0.5 shrink-0 align-middle ${className}`}
      >
        {symbol}
      </span>
    );
  }
  return (
    <span
      title={`Verified Moderator (${label})`}
      className={`inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-400/45 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-300 shrink-0 align-middle ${className}`}
    >
      <span>{symbol}</span>
      <span>{label}</span>
    </span>
  );
};
