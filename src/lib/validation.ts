import DOMPurify from 'dompurify';

export const NAMO_LOGO_URL = '/assets/aistudio/IMG-20261227-WA0000_9856723f.jpg';
export const HERO_BANNER_URL = '/src/assets/images/hero_arena_banner_1798708093637.jpg';
export const TOURNAMENT_BANNER_URL = '/src/assets/images/tournament_ffmax_banner_1798708094606.jpg';
export const SCRIMS_BANNER_URL = '/src/assets/images/scrims_lobby_banner_1798708094705.jpg';
export const LIVE_THUMB_URL = '/src/assets/images/live_broadcast_thumb_1798708094571.jpg';
export const PUBLIC_SITE_ORIGIN = 'https://namo.org.in';
export const SHARE_DOMAIN_MODE_KEY = 'namo_use_custom_domain';
const SHARED_APP_FALLBACK = 'https://ais-pre-asthebzpliayaj656hpsmr-857459179745.asia-northeast1.run.app';

export function isUsingCustomDomain(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(SHARE_DOMAIN_MODE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function setUseCustomDomain(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SHARE_DOMAIN_MODE_KEY, enabled ? 'true' : 'false');
    window.dispatchEvent(new Event('namo-share-origin-changed'));
  } catch {
    // ignore storage issues
  }
}

export function getActiveShareOrigin(): string {
  if (isUsingCustomDomain()) return PUBLIC_SITE_ORIGIN;
  if (typeof window !== 'undefined') {
    const origin = window.location.origin;
    if (origin && !origin.includes('localhost') && !origin.includes('127.0.0.1')) {
      return origin;
    }
  }
  return SHARED_APP_FALLBACK;
}

export function getPublicShareUrl(path = ''): string {
  const cleanPath = path.startsWith('/') || !path ? path : `/${path}`;
  return `${getActiveShareOrigin()}${cleanPath}`;
}

export function makeSafeId(prefix = 'id'): string {
  const rand = Math.random().toString(36).slice(2, 10);
  const ts = Date.now().toString(36);
  return `${prefix}_${ts}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

export function emailToKey(email: string): string {
  return email.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '_');
}

export function generateRegistrationCode(game = 'FF'): string {
  const tag = game.replace(/[^a-zA-Z0-9]/g, '').slice(0, 2).toUpperCase() || 'NM';
  const rand = Math.random().toString(36).slice(2, 7).toUpperCase();
  return `NAMO-${tag}-${rand}`;
}

export function sanitizeExternalUrl(url?: string): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function sanitizeUrl(url?: string): string {
  return sanitizeExternalUrl(url) || '';
}

export function toSafeEmbedUrl(rawUrl?: string): string | null {
  if (!rawUrl) return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return null;
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase();

    // YouTube watch / short / live / embed
    if (host === 'youtube.com' || host === 'm.youtube.com') {
      if (parsed.pathname.startsWith('/embed/')) return parsed.toString();
      if (parsed.pathname.startsWith('/live/')) {
        const vid = parsed.pathname.split('/live/')[1]?.split('/')[0];
        return vid ? `https://www.youtube.com/embed/${encodeURIComponent(vid)}` : null;
      }
      const v = parsed.searchParams.get('v');
      return v ? `https://www.youtube.com/embed/${encodeURIComponent(v)}` : null;
    }
    if (host === 'youtu.be') {
      const vid = parsed.pathname.slice(1).split('/')[0];
      return vid ? `https://www.youtube.com/embed/${encodeURIComponent(vid)}` : null;
    }
    // Twitch channel or video
    if (host === 'twitch.tv') {
      const parent = typeof window !== 'undefined' ? window.location.hostname : 'localhost';
      const channel = parsed.pathname.slice(1).split('/')[0];
      return channel
        ? `https://player.twitch.tv/?channel=${encodeURIComponent(channel)}&parent=${encodeURIComponent(parent)}&muted=false`
        : null;
    }
    if (host === 'player.twitch.tv' || host === 'player.kick.com' || host === 'player.vimeo.com') {
      return parsed.toString();
    }
    if (host === 'kick.com') {
      const channel = parsed.pathname.slice(1).split('/')[0];
      return channel ? `https://player.kick.com/${encodeURIComponent(channel)}` : null;
    }
    return null;
  } catch {
    return null;
  }
}

export function sanitizeSvgMarkup(svg: string): string {
  return DOMPurify.sanitize(svg, { USE_PROFILES: { svg: true } });
}

export async function compressImageToDataUrl(
  file: File,
  maxDimension = 360,
  maxLength = 100000
): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please upload a valid image file (PNG, JPG, WebP, or SVG).');
  }
  if (file.type === 'image/svg+xml') {
    const raw = await file.text();
    const clean = sanitizeSvgMarkup(raw);
    const encoded = `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(clean)))}`;
    if (encoded.length > maxLength) {
      throw new Error('SVG file is too large. Please keep it under 70 KB.');
    }
    return encoded;
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDimension || height > maxDimension) {
          if (width >= height) {
            height = Math.round((height * maxDimension) / width);
            width = maxDimension;
          } else {
            width = Math.round((width * maxDimension) / height);
            height = maxDimension;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas compression unavailable.'));
          return;
        }
        ctx.fillStyle = '#09090d';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);

        let quality = 0.8;
        let dataUrl = canvas.toDataURL('image/jpeg', quality);
        while (dataUrl.length > maxLength && quality > 0.35) {
          quality -= 0.1;
          dataUrl = canvas.toDataURL('image/jpeg', quality);
        }
        if (dataUrl.length > maxLength) {
          reject(new Error('Compressed image is still too large. Please pick a smaller image.'));
          return;
        }
        resolve(dataUrl);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function formatDateTime(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function clampStr(val: string, max: number): string {
  return val.trim().slice(0, max);
}
