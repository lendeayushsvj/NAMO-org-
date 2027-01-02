import { ADMIN_EMAIL } from './firebase';

export const FOUNDER_PUBLIC_ALIAS = 'SVJ';

const HIDDEN_NAME_TOKENS = ['ayush lende', 'lende ayush', 'lendeayush', 'ayush_lende', 'ayushlende'];

export function isFounderRealName(name?: string | null): boolean {
  if (!name) return false;
  const lower = name.trim().toLowerCase();
  if (!lower) return false;
  return HIDDEN_NAME_TOKENS.some((tok) => lower.includes(tok));
}

export function isFounderIdentity(params: {
  displayName?: string | null;
  username?: string | null;
  email?: string | null;
  roles?: string[] | null;
}): boolean {
  if (params.email && params.email.trim().toLowerCase() === ADMIN_EMAIL.toLowerCase()) return true;
  if (params.roles && params.roles.includes('founder')) return true;
  if (isFounderRealName(params.displayName) || isFounderRealName(params.username)) return true;
  return false;
}

/**
 * Masks the Founder Admin's real name ("Ayush Lende") everywhere publicly and displays "SVJ" instead.
 */
export function maskPublicDisplayName(
  displayName?: string | null,
  email?: string | null,
  fallback = 'Player'
): string {
  if (email && email.trim().toLowerCase() === ADMIN_EMAIL.toLowerCase()) {
    return FOUNDER_PUBLIC_ALIAS;
  }
  const clean = (displayName || '').trim();
  if (!clean) return fallback;
  if (isFounderRealName(clean)) return FOUNDER_PUBLIC_ALIAS;
  return clean;
}

export function maskPublicUsername(username?: string | null, email?: string | null): string {
  if (email && email.trim().toLowerCase() === ADMIN_EMAIL.toLowerCase()) {
    return 'svj';
  }
  const clean = (username || '').trim();
  if (!clean) return 'player';
  if (isFounderRealName(clean)) return 'svj';
  return clean;
}
