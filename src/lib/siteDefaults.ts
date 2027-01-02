import { HERO_BANNER_URL, NAMO_LOGO_URL } from './validation';
import winterBanner from '../assets/images/winter_esports_banner_1798791542680.jpg';
import type {
  AdsConfig,
  AiAccessConfig,
  BrandingConfig,
  CollabConfig,
  ModeratorPermissions,
  PremiumConfig,
  QualifierConfig,
  ThemeConfig,
  TournamentStage,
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

export const WINTER_THEME_BANNER_URL = winterBanner;

export const THEME_PRESETS: ThemeConfig[] = [
  {
    presetId: 'winter_wonderland',
    presetName: 'Winter Wonderland 🎄❄️☃️',
    bgColor: '#07111f',
    surfaceColor: '#0e1b30',
    primaryColor: '#38bdf8',
    secondaryColor: '#e11d48',
    textColor: '#f0f9ff',
    fontFamily: 'Outfit, Plus Jakarta Sans, sans-serif',
    buttonRadius: 'rounded-lg',
    bannerUrl: winterBanner,
    headerNote: '🎄 Winter Festival Edition 🥶☃️❄️🌬️🍷',
    footerNote: '❄️ Stay frosty & dominate — NAMO ORG Winter Edition 🎄🍷☃️',
    animationsEnabled: true,
  },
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

export const SCRIM_TIME_PRESETS = [
  { label: '3:00 PM', value: '15:00' },
  { label: '5:00 PM', value: '17:00' },
  { label: '9:00 PM', value: '21:00' },
] as const;

export const DEFAULT_TOURNAMENT_STAGES: TournamentStage[] = [
  { id: 'st_reg', name: 'Registration', description: 'Squad check-in & slot verification', rounds: 0 },
  { id: 'st_qual', name: 'Qualifier', description: 'Group stage lobbies', rounds: 3, advancingCount: 12 },
  { id: 'st_semi', name: 'Semi-Final', description: 'Top squads compete for Finals', rounds: 3, advancingCount: 12 },
  { id: 'st_final', name: 'Grand Final', description: 'Championship decider matches', rounds: 4, advancingCount: 1 },
  { id: 'st_win', name: 'Winner', description: 'Official champion crowned & certificates issued', rounds: 0 },
];

export const DEFAULT_QUALIFIER_CONFIG: QualifierConfig = {
  durationDays: 3,
  matchDays: 3,
  rounds: 3,
  groups: 2,
  teamsPerGroup: 12,
  matchesPerRound: 3,
  teamsQualifyingPerGroup: 6,
  criteria: 'Top points (Placement + Kill points) qualify from each group.',
  tieBreakerRules: '1. Total Booyah / WWCD wins · 2. Total kill points · 3. Highest single-match placement.',
};

export const TOURNAMENT_FORMAT_OPTIONS = [
  'Single-day tournament',
  'Multi-day tournament',
  'Weekly tournament',
  'League format',
  'Knockout format',
  'Group stage',
  'Qualifier stage',
  'Semi-finals',
  'Grand finals',
] as const;

export const LINEUP_ANNOUNCEMENT_CATEGORIES = [
  'New Lineup Revealed',
  'Roster Update',
  'Player Signing',
  'New Coach Announcement',
  'Team Achievement',
  'Tournament Participation',
] as const;

export const DEFAULT_PREMIUM_CONFIG: PremiumConfig = {
  monthlyPrice: 199,
  supportEmail: 'gamerzsk731@gmail.com',
  weeklyScrimsEnabled: true,
  customPlans: [
    { id: 'plan_monthly', name: 'Monthly Premium', durationDays: 30, priceInr: 199, badge: 'Popular' },
    { id: 'plan_quarterly', name: 'Quarterly Pro Pass', durationDays: 90, priceInr: 549, badge: 'Save More' },
    { id: 'plan_halfyear', name: '6-Month Elite Pass', durationDays: 180, priceInr: 999, badge: 'Best Value' },
  ],
  rewardRules:
    'Earn reward points from daily claims, approved lobby/task proofs, and verified squad referrals. Points can be redeemed when limited Premium redemption slots are open.',
  redemptionLimits:
    'Each redemption claim reserves 1 slot atomically from limited stock (e.g., 10 or 20 users). Unused membership days are always preserved on renewal.',
};

// -------- NAMO ORG 2.0 Defaults --------

export const DEFAULT_MAINTENANCE_CONFIG = {
  modules: {
    site: false,
    tournaments: false,
    scrims: false,
    chat: false,
    premium: false,
    registration: false,
    booking: false,
    coaching: false,
    updates: false,
  },
  message: 'This section is temporarily paused for upgrades. All other NAMO ORG sections remain online.',
  eta: 'Back shortly',
  history: [] as { module: string; enabled: boolean; message: string; updatedBy: string; at: string }[],
};

export const DEFAULT_SOCIAL_LINKS = {
  instagram: '',
  youtube: '',
  discord: '',
  whatsapp: '',
  facebook: '',
  x: '',
  promoPosts: [] as { id: string; platform: string; title: string; url: string; caption: string; createdAt: string }[],
};

export const ROLE_CATALOG = [
  { key: 'founder', label: 'Founder', color: 'bg-amber-500/20 text-amber-200 border-amber-500/40', desc: 'Full owner authority & AI Manager approval' },
  { key: 'co_founder', label: 'Co-Founder', color: 'bg-yellow-500/20 text-yellow-200 border-yellow-500/40', desc: 'Executive platform leadership' },
  { key: 'main_admin', label: 'Main Admin', color: 'bg-purple-500/20 text-purple-200 border-purple-500/40', desc: 'Global operations & management access' },
  { key: 'co_admin', label: 'Co-Admin', color: 'bg-violet-500/20 text-violet-200 border-violet-500/40', desc: 'Events, mods & operations delegation' },
  { key: 'moderator', label: 'Moderator', color: 'bg-emerald-500/20 text-emerald-200 border-emerald-500/40', desc: 'Moderation, chat safety & lobby support' },
  { key: 'coach', label: 'Coach', color: 'bg-cyan-500/20 text-cyan-200 border-cyan-500/40', desc: 'Training sessions & private coach channels' },
  { key: 'assistant_coach', label: 'Assistant Coach', color: 'bg-sky-500/20 text-sky-200 border-sky-500/40', desc: 'Assists team training & scrim analysis' },
  { key: 'tournament_manager', label: 'Tournament Manager', color: 'bg-indigo-500/20 text-indigo-200 border-indigo-500/40', desc: 'Brackets, qualifiers, drafts & schedules' },
  { key: 'premium_member', label: 'Premium Member', color: 'bg-fuchsia-500/20 text-fuchsia-200 border-fuchsia-500/40', desc: 'Priority access, badges & weekly scrims' },
  { key: 'player', label: 'Player', color: 'bg-zinc-500/20 text-zinc-200 border-zinc-500/40', desc: 'Standard competitive player account' },
] as const;

export const TOURNAMENT_SCOPES = ['global', 'regional', 'national', 'state', 'city', 'local'] as const;

export const COUNTRY_LOCATION_PRESETS: Record<string, Record<string, string[]>> = {
  India: {
    Maharashtra: ['Mumbai', 'Pune', 'Nagpur', 'Nashik', 'Thane', 'Aurangabad'],
    Delhi: ['New Delhi', 'Noida', 'Gurugram', 'Faridabad'],
    Karnataka: ['Bengaluru', 'Mysuru', 'Mangaluru', 'Hubballi'],
    Telangana: ['Hyderabad', 'Warangal', 'Nizamabad'],
    'Tamil Nadu': ['Chennai', 'Coimbatore', 'Madurai'],
    Gujarat: ['Ahmedabad', 'Surat', 'Vadodara', 'Rajkot'],
    'West Bengal': ['Kolkata', 'Howrah', 'Siliguri'],
    Rajasthan: ['Jaipur', 'Udaipur', 'Jodhpur'],
    'Uttar Pradesh': ['Lucknow', 'Kanpur', 'Varanasi', 'Prayagraj'],
    Kerala: ['Kochi', 'Thiruvananthapuram', 'Kozhikode'],
  },
  USA: {
    California: ['Los Angeles', 'San Francisco', 'San Diego'],
    Texas: ['Dallas', 'Houston', 'Austin'],
    'New York': ['New York City', 'Buffalo'],
  },
  UAE: {
    Dubai: ['Dubai City'],
    'Abu Dhabi': ['Abu Dhabi City'],
  },
  Singapore: {
    Central: ['Singapore'],
  },
  Global: {
    Online: ['All Regions'],
  },
};

export const DEFAULT_AI_ACCESS_CONFIG: AiAccessConfig = {
  ogEnabled: true,
  ogMaxSlots: 10,
  ogMinPremiumPriceInr: 1000,
  ogGrantedUids: [],
  ogRevokedUids: [],
  allowModsLiveAi: true,
  standardDailyLimit: 20,
  proDailyLimit: 80,
  defaultAiLanguage: 'auto',
  welcomeMessage:
    'Namaste! Main NAMO AI hoon — apni language (Hinglish, Hindi, Marathi, English) mein kuch bhi poochho!',
};
