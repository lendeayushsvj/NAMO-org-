import { HERO_BANNER_URL, NAMO_LOGO_URL } from './validation';
import type {
  AdsConfig,
  BrandingConfig,
  CollabConfig,
  ModeratorPermissions,
  ThemeConfig,
} from '../types';

export const DEFAULT_BRANDING: BrandingConfig = {
  siteName: 'NAMO ORG',
  appName: 'NAMO ORG',
  homepageHeading: 'PLAY. COMPETE. DOMINATE.',
  siteDescription:
    'Official esports tournament management, daily scrims, live leaderboards, broadcasts, and squad rewards.',
  tagline: 'PLAY. COMPETE. DOMINATE.',
  logoUrl: NAMO_LOGO_URL,
  faviconUrl: '/icon.svg',
  browserTitle: 'NAMO ORG — Play. Compete. Dominate.',
  footerBranding: '© 2026 NAMO ORG. Esports, Gaming & Tournament Management.',
  contactEmail: 'namoesports01@gmail.com',
  contactPhone: 'Coming soon',
  instagramUrl: '',
  youtubeUrl: '',
  discordUrl: '',
  twitterUrl: '',
};

export const THEME_PRESETS: ThemeConfig[] = [
  {
    presetId: 'default',
    presetName: 'Default NAMO Theme',
    bgColor: '#09090d',
    surfaceColor: '#100f17',
    primaryColor: '#7c3aed',
    secondaryColor: '#a855f7',
    textColor: '#f4f4f7',
    fontFamily: 'Outfit, Plus Jakarta Sans, sans-serif',
    buttonRadius: 'rounded-lg',
    bannerUrl: HERO_BANNER_URL,
    headerNote: '',
    footerNote: '',
    animationsEnabled: true,
  },
  {
    presetId: 'christmas',
    presetName: 'Christmas Theme',
    bgColor: '#090e0c',
    surfaceColor: '#101814',
    primaryColor: '#dc2626',
    secondaryColor: '#16a34a',
    textColor: '#f4f7f5',
    fontFamily: 'Outfit, Plus Jakarta Sans, sans-serif',
    buttonRadius: 'rounded-lg',
    bannerUrl: HERO_BANNER_URL,
    headerNote: 'Holiday Championship Season',
    footerNote: 'Season’s Greetings from NAMO ORG',
    animationsEnabled: true,
  },
  {
    presetId: 'newyear',
    presetName: 'New Year Theme',
    bgColor: '#0a0912',
    surfaceColor: '#141224',
    primaryColor: '#eab308',
    secondaryColor: '#8b5cf6',
    textColor: '#f8fafc',
    fontFamily: 'Outfit, Plus Jakarta Sans, sans-serif',
    buttonRadius: 'rounded-lg',
    bannerUrl: HERO_BANNER_URL,
    headerNote: 'New Year Grand Clash',
    footerNote: 'Welcome to a New Year of Competition',
    animationsEnabled: true,
  },
  {
    presetId: 'diwali',
    presetName: 'Diwali Theme',
    bgColor: '#100b08',
    surfaceColor: '#1b120c',
    primaryColor: '#f59e0b',
    secondaryColor: '#ea580c',
    textColor: '#fffbeb',
    fontFamily: 'Outfit, Plus Jakarta Sans, sans-serif',
    buttonRadius: 'rounded-lg',
    bannerUrl: HERO_BANNER_URL,
    headerNote: 'Festival of Lights Esports Cup',
    footerNote: 'Happy Diwali from NAMO ORG',
    animationsEnabled: true,
  },
  {
    presetId: 'halloween',
    presetName: 'Halloween Theme',
    bgColor: '#0b080f',
    surfaceColor: '#17101f',
    primaryColor: '#ea580c',
    secondaryColor: '#9333ea',
    textColor: '#f5f3ff',
    fontFamily: 'Outfit, Plus Jakarta Sans, sans-serif',
    buttonRadius: 'rounded-lg',
    bannerUrl: HERO_BANNER_URL,
    headerNote: 'Midnight Scrim Series',
    footerNote: 'Halloween Special Edition',
    animationsEnabled: true,
  },
  {
    presetId: 'independence',
    presetName: 'Independence Day Theme',
    bgColor: '#090d10',
    surfaceColor: '#11181e',
    primaryColor: '#f97316',
    secondaryColor: '#16a34a',
    textColor: '#f8fafc',
    fontFamily: 'Outfit, Plus Jakarta Sans, sans-serif',
    buttonRadius: 'rounded-lg',
    bannerUrl: HERO_BANNER_URL,
    headerNote: 'Independence Day Invitational',
    footerNote: 'Celebrating Competitive Spirit',
    animationsEnabled: true,
  },
  {
    presetId: 'republic',
    presetName: 'Republic Day Theme',
    bgColor: '#080b14',
    surfaceColor: '#101627',
    primaryColor: '#3b82f6',
    secondaryColor: '#f97316',
    textColor: '#f8fafc',
    fontFamily: 'Outfit, Plus Jakarta Sans, sans-serif',
    buttonRadius: 'rounded-lg',
    bannerUrl: HERO_BANNER_URL,
    headerNote: 'Republic Day Championship',
    footerNote: 'Proudly Competitive',
    animationsEnabled: true,
  },
  {
    presetId: 'custom',
    presetName: 'Custom Esports Theme',
    bgColor: '#080a0f',
    surfaceColor: '#121420',
    primaryColor: '#7c3aed',
    secondaryColor: '#06b6d4',
    textColor: '#f4f4f7',
    fontFamily: 'Outfit, Plus Jakarta Sans, sans-serif',
    buttonRadius: 'rounded-none',
    bannerUrl: HERO_BANNER_URL,
    headerNote: '',
    footerNote: '',
    animationsEnabled: true,
  },
];

export const DEFAULT_THEME: ThemeConfig = THEME_PRESETS[0];

export const SCORING_PRESETS = [
  { id: 'ffmax_standard', label: 'Free Fire MAX Standard (1 pt/kill, Booyah 12)' },
  { id: 'bgmi_standard', label: 'BGMI Official (1 pt/kill, WWCD 10)' },
  { id: 'codm_br', label: 'COD Mobile BR (1 pt/kill, 1st 15)' },
  { id: 'clash_squad', label: '4v4 Clash Squad (Win/Loss rounds)' },
  { id: 'custom', label: 'Custom Scoring System' },
];

export const TEMPLATE_CATEGORIES = [
  'Point Table Templates',
  'Winning Templates',
  'Winner Certificate Templates',
  'Tournament Templates',
  'Scrim Templates',
  'Event Announcement Templates',
  'Team Registration Templates',
  'Match Schedule Templates',
  'Result Announcement Templates',
  'Seasonal Event Templates',
] as const;

export const DEFAULT_MOD_PERMISSIONS: ModeratorPermissions = {
  email: 'namoesports01@gmail.com',
  canViewRegistrations: true,
  canApproveRegistrations: false,
  canManageSlots: false,
  canCreateEvents: true,
  canViewSupport: true,
  canReplySupport: true,
  canSendNotifications: false,
  canReportSuspicious: true,
  updatedAt: '',
};

export const NOTIFICATION_PRESETS = [
  { label: 'Registration Open', category: 'registration', title: 'Registration Now Open!' },
  { label: 'Registration Closed', category: 'registration', title: 'Registration Closed' },
  { label: 'Scrims Starting Soon', category: 'announcement', title: 'Scrims Starting Soon!' },
  { label: 'Lobby Is Open', category: 'lobby', title: 'Lobby Is Now Open!' },
  { label: 'Match Starting', category: 'announcement', title: 'Match Starting Now' },
  { label: 'Tournament Live', category: 'live', title: 'Tournament Is Live!' },
  { label: 'Match Results', category: 'results', title: 'Match Results Published!' },
  { label: 'Certificate Available', category: 'certificate', title: 'Certificate Available!' },
  { label: 'Premium Update', category: 'premium', title: 'NAMO Premium Update' },
  { label: 'Custom', category: 'announcement', title: '' },
] as const;

export const DEFAULT_GAMES = [
  { id: 'game_ffmax', name: 'Free Fire MAX', category: 'Battle Royale', scoringPreset: 'ffmax_standard', active: true },
  { id: 'game_bgmi', name: 'BGMI', category: 'Battle Royale', scoringPreset: 'bgmi_standard', active: true },
  { id: 'game_codm', name: 'COD Mobile', category: 'Battle Royale / MP', scoringPreset: 'codm_br', active: true },
  { id: 'game_valorant', name: 'Valorant', category: 'Tactical FPS', scoringPreset: 'custom', active: true },
];

export const DEFAULT_ADS_CONFIG: AdsConfig = {
  enabled: true,
};

export const DEFAULT_COLLAB_CONFIG: CollabConfig = {
  title: 'Partner & Collaborate with NAMO ORG',
  description:
    'Host sponsored tournaments, brand activations, creator showmatches, or custom community scrims with our competitive audience.',
  bannerUrl: HERO_BANNER_URL,
  rulesText:
    '1. All collaborations must follow fair-play and community safety standards.\n2. Sponsored prize pools and deliverables must be confirmed in writing before event launch.\n3. Our team reviews every proposal and calls back within 24–48 hours.\n4. Brand assets and banners must be high-resolution and free of prohibited content.',
  callbackMessage:
    'Thank you for reaching out! Our team has received your collaboration request and will call or email you back within 24–48 hours.',
  contactEmail: 'namoesports01@gmail.com',
};

export const MOD_SYMBOL_OPTIONS = [
  { symbol: '🛡️', label: 'MOD' },
  { symbol: '⚔️', label: 'ENFORCER' },
  { symbol: '⭐', label: 'STAFF' },
  { symbol: '⚡', label: 'REF' },
  { symbol: '🔰', label: 'HELPER' },
  { symbol: '🎯', label: 'SCOUT' },
  { symbol: '💎', label: 'PARTNER' },
] as const;

export const DEFAULT_DAILY_TASKS = [
  {
    id: 'task_play_3_lobbies',
    title: 'Play 3 Daily Lobbies & Submit Proof',
    description:
      'Join and complete 3 NAMO ORG daily scrim/custom lobbies. Upload screenshots or attach your Support Ticket ID to claim points toward the top leaderboard.',
    targetCount: 3,
    rewardPoints: 100,
    category: 'lobby' as const,
    active: true,
  },
  {
    id: 'task_tournament_entry',
    title: 'Register Squad in an Active Tournament',
    description: 'Confirm your 4-player roster in any official tournament and share your registration code.',
    targetCount: 1,
    rewardPoints: 75,
    category: 'tournament' as const,
    active: true,
  },
  {
    id: 'task_invite_friend',
    title: 'Invite a Squadmate with Your Referral Code',
    description: 'Share your personal referral code so a new player joins NAMO ORG and boosts your reward points.',
    targetCount: 1,
    rewardPoints: 50,
    category: 'social' as const,
    active: true,
  },
];

