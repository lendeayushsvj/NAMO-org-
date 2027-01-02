import type {
  FestivalThemeItem,
  FestivalThemesConfig,
  SeasonConfig,
  SeasonScheduleEntry,
} from '../types';

export interface CountdownParts {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  totalMs: number;
  ended: boolean;
}

/**
 * Returns today's date string in Indian Standard Time (YYYY-MM-DD).
 */
export function getIstDateKey(nowMs = Date.now()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(nowMs));
}

export function formatIstDateTime(iso?: string): string {
  if (!iso) return 'TBD';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return (
    new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(d) + ' IST'
  );
}

export function formatIstClock(nowMs = Date.now()): string {
  return (
    new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    }).format(new Date(nowMs)) + ' IST'
  );
}

export function computeCountdown(targetIso: string, nowMs = Date.now()): CountdownParts {
  const target = new Date(targetIso).getTime();
  if (Number.isNaN(target)) {
    return { days: 0, hours: 0, minutes: 0, seconds: 0, totalMs: 0, ended: true };
  }
  const diff = Math.max(0, target - nowMs);
  const days = Math.floor(diff / 86400000);
  const hours = Math.floor((diff % 86400000) / 3600000);
  const minutes = Math.floor((diff % 3600000) / 60000);
  const seconds = Math.floor((diff % 60000) / 1000);
  return { days, hours, minutes, seconds, totalMs: diff, ended: diff <= 0 };
}

export function resolveActiveSeason(
  config: SeasonConfig,
  nowMs = Date.now()
): SeasonScheduleEntry {
  const seasons = config.seasons && config.seasons.length > 0 ? config.seasons : [];
  if (config.activeSeasonOverride && config.activeSeasonOverride !== 'auto') {
    const manual = seasons.find((s) => s.key === config.activeSeasonOverride);
    if (manual) return manual;
  }
  if (config.autoSwitchEnabled) {
    const current = seasons.find((s) => {
      const start = new Date(s.startDateIso).getTime();
      const end = new Date(s.endDateIso).getTime();
      return !Number.isNaN(start) && !Number.isNaN(end) && nowMs >= start && nowMs <= end;
    });
    if (current) return current;
  }
  // Pick upcoming season closest in time, or default Winter
  return (
    seasons.find((s) => s.key === 'winter') ||
    seasons[0]
  );
}

export function resolveActiveFestivalTheme(
  config: FestivalThemesConfig,
  nowMs = Date.now()
): FestivalThemeItem | null {
  const themes = config.themes || [];
  if (config.manualOverrideId) {
    const found = themes.find((t) => t.id === config.manualOverrideId);
    if (found) return found;
  }
  if (!config.autoScheduleEnabled) return null;
  // Prefer shorter-duration festival events (e.g., Holi / Republic Day) over multi-month Winter/Summer
  const matches = themes
    .filter((t) => {
      if (!t.autoEnabled) return false;
      const start = new Date(t.startAt).getTime();
      const end = new Date(t.endAt).getTime();
      return !Number.isNaN(start) && !Number.isNaN(end) && nowMs >= start && nowMs <= end;
    })
    .sort((a, b) => {
      const durA = new Date(a.endAt).getTime() - new Date(a.startAt).getTime();
      const durB = new Date(b.endAt).getTime() - new Date(b.startAt).getTime();
      return durA - durB;
    });
  return matches[0] || null;
}

export interface ModScanResult {
  flagged: boolean;
  reason: string;
  severity: 'low' | 'medium' | 'high';
}

const SPAM_PATTERNS = [
  /free\s*(diamond|uc|robux|hack|mod\s*apk|script)/i,
  /telegram\.me|t\.me\/.*earn|bit\.ly\/|tinyurl\./i,
  /double\s*your\s*money|instant\s*upi|otp\s*share/i,
];

const ABUSE_PATTERNS = [
  /\b(mc|bc|bkl|madarchod|behenchod|chutiya|gaandu|harami|bhenchod|fuck\s*you|bitch|bastard)\b/i,
];

export function scanMessageForModeration(
  text: string,
  opts: { spamEnabled: boolean; abuseEnabled: boolean }
): ModScanResult {
  const clean = text.trim();
  if (opts.spamEnabled) {
    for (const pat of SPAM_PATTERNS) {
      if (pat.test(clean)) {
        return {
          flagged: true,
          reason: 'Suspicious spam / scam link or hack promotion detected by AI Mini Mod.',
          severity: 'high',
        };
      }
    }
    // Excessive repetition
    if (/(.)\1{9,}/.test(clean)) {
      return {
        flagged: true,
        reason: 'Repeated character spam detected by AI Mini Mod.',
        severity: 'low',
      };
    }
    // Too many URLs in one message
    const urls = clean.match(/https?:\/\/\S+/gi) || [];
    if (urls.length >= 3) {
      return {
        flagged: true,
        reason: 'Excessive links in one message flagged by AI Mini Mod.',
        severity: 'medium',
      };
    }
  }
  if (opts.abuseEnabled) {
    for (const pat of ABUSE_PATTERNS) {
      if (pat.test(clean)) {
        return {
          flagged: true,
          reason: 'Abusive / toxic language flagged for Admin review.',
          severity: 'medium',
        };
      }
    }
  }
  return { flagged: false, reason: '', severity: 'low' };
}

export function formatIstTimeLabel(hhmm: string): string {
  const [hStr, mStr] = (hhmm || '18:00').split(':');
  const h = Number(hStr);
  const m = Number(mStr || 0);
  if (Number.isNaN(h)) return hhmm;
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${suffix} IST`;
}
