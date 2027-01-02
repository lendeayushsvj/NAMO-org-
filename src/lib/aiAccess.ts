import type { AiAccessConfig, AiTierKey, UserProfile } from '../types';

export interface NormalSettingsPrefs {
  compactMode: boolean;
  reducedMotion: boolean;
  aiReplyLanguage: 'auto' | 'hinglish' | 'en' | 'hi' | 'mr';
  showFloatingAiButton: boolean;
  notificationToasts: boolean;
}

export const DEFAULT_NORMAL_SETTINGS: NormalSettingsPrefs = {
  compactMode: false,
  reducedMotion: false,
  aiReplyLanguage: 'auto',
  showFloatingAiButton: true,
  notificationToasts: true,
};

const SETTINGS_KEY = 'namo_normal_settings_v1';
const AI_QUOTA_KEY = 'namo_ai_daily_quota_v1';

export function loadNormalSettings(): NormalSettingsPrefs {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_NORMAL_SETTINGS;
    return { ...DEFAULT_NORMAL_SETTINGS, ...(JSON.parse(raw) as Partial<NormalSettingsPrefs>) };
  } catch {
    return DEFAULT_NORMAL_SETTINGS;
  }
}

export function saveNormalSettings(prefs: NormalSettingsPrefs): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage errors
  }
}

export function getAiQuotaUsedToday(): number {
  try {
    const today = new Date().toISOString().slice(0, 10);
    const raw = localStorage.getItem(AI_QUOTA_KEY);
    if (!raw) return 0;
    const parsed = JSON.parse(raw) as { date?: string; count?: number };
    return parsed.date === today ? Number(parsed.count || 0) : 0;
  } catch {
    return 0;
  }
}

export function incrementAiQuotaToday(): number {
  try {
    const today = new Date().toISOString().slice(0, 10);
    const next = getAiQuotaUsedToday() + 1;
    localStorage.setItem(AI_QUOTA_KEY, JSON.stringify({ date: today, count: next }));
    return next;
  } catch {
    return 0;
  }
}

export interface UserAiTierInfo {
  tier: AiTierKey;
  label: string;
  reason: string;
  canUseLiveMod: boolean;
  dailyLimit: number;
  ogSeatsUsed: number;
  ogMaxSlots: number;
  ogSeatsRemaining: number;
}

export function resolveUserAiTier(params: {
  uid?: string | null;
  profile?: UserProfile | null;
  isAdmin: boolean;
  isFounderAdmin: boolean;
  isCoAdmin: boolean;
  isAuthorizedModerator: boolean;
  hasHighTierPremium: boolean;
  config: AiAccessConfig;
}): UserAiTierInfo {
  const {
    uid,
    profile,
    isAdmin,
    isFounderAdmin,
    isCoAdmin,
    isAuthorizedModerator,
    hasHighTierPremium,
    config,
  } = params;

  const grantedList = Array.isArray(config.ogGrantedUids) ? config.ogGrantedUids : [];
  const revokedList = Array.isArray(config.ogRevokedUids) ? config.ogRevokedUids : [];
  const ogMaxSlots = Math.max(0, Number(config.ogMaxSlots ?? 10));
  const ogSeatsUsed = grantedList.filter((id) => !revokedList.includes(id)).length;
  const ogSeatsRemaining = Math.max(0, ogMaxSlots - ogSeatsUsed);

  const roles = profile?.roles || [];
  const isStaffLeader =
    isFounderAdmin ||
    isCoAdmin ||
    isAdmin ||
    roles.includes('founder') ||
    roles.includes('co_founder') ||
    roles.includes('main_admin') ||
    roles.includes('co_admin');

  const isRevoked = Boolean(uid && revokedList.includes(uid) && !isFounderAdmin);
  const isManualGrant = Boolean(uid && grantedList.includes(uid) && !isRevoked);
  const isModEligible = Boolean(
    config.allowModsLiveAi &&
      !isRevoked &&
      (isAuthorizedModerator || roles.includes('moderator'))
  );

  // Phase 3 — OG Limited Access
  if (config.ogEnabled) {
    if (isFounderAdmin) {
      return {
        tier: 'og',
        label: 'Phase 3 · OG (Founder)',
        reason: 'Founder Admin — unlimited permanent OG Live AI Mod access.',
        canUseLiveMod: true,
        dailyLimit: 9999,
        ogSeatsUsed,
        ogMaxSlots,
        ogSeatsRemaining,
      };
    }
    if (isStaffLeader && !isRevoked) {
      return {
        tier: 'og',
        label: 'Phase 3 · OG (Admin / Co-Founder)',
        reason: 'Leadership role grants OG Live AI Mod access.',
        canUseLiveMod: true,
        dailyLimit: 9999,
        ogSeatsUsed,
        ogMaxSlots,
        ogSeatsRemaining,
      };
    }
    if (isModEligible) {
      return {
        tier: 'og',
        label: 'Phase 3 · OG (Moderator)',
        reason: 'Authorized Moderator access to Live AI Mod.',
        canUseLiveMod: true,
        dailyLimit: 500,
        ogSeatsUsed,
        ogMaxSlots,
        ogSeatsRemaining,
      };
    }
    if (isManualGrant && ogMaxSlots > 0) {
      return {
        tier: 'og',
        label: 'Phase 3 · OG (VIP Limited)',
        reason: 'Granted limited OG seat by Founder Admin.',
        canUseLiveMod: true,
        dailyLimit: 300,
        ogSeatsUsed,
        ogMaxSlots,
        ogSeatsRemaining,
      };
    }
    if (hasHighTierPremium && !isRevoked && ogMaxSlots > 0) {
      return {
        tier: 'og',
        label: `Phase 3 · OG (₹${config.ogMinPremiumPriceInr || 1000}+ Pass)`,
        reason: `Eligible via active ₹${config.ogMinPremiumPriceInr || 1000}+ Premium membership.`,
        canUseLiveMod: true,
        dailyLimit: 300,
        ogSeatsUsed,
        ogMaxSlots,
        ogSeatsRemaining,
      };
    }
  }

  // Phase 2 — Pro (Active Premium < ₹1000)
  if (profile?.isPremium) {
    return {
      tier: 'pro',
      label: 'Phase 2 · Pro (Premium)',
      reason: 'Active Premium unlocks deeper esports strategy, LFG writer, and higher daily quota.',
      canUseLiveMod: false,
      dailyLimit: Math.max(20, Number(config.proDailyLimit || 80)),
      ogSeatsUsed,
      ogMaxSlots,
      ogSeatsRemaining,
    };
  }

  // Phase 1 — Standard
  return {
    tier: 'standard',
    label: 'Phase 1 · Standard',
    reason: 'Free helper mode for guides, rules, events & normal settings.',
    canUseLiveMod: false,
    dailyLimit: Math.max(5, Number(config.standardDailyLimit || 20)),
    ogSeatsUsed,
    ogMaxSlots,
    ogSeatsRemaining,
  };
}
