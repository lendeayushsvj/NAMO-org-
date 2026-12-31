export type AppRoute =
  | 'home'
  | 'tournaments'
  | 'scrims'
  | 'leaderboard'
  | 'teams'
  | 'live'
  | 'premium'
  | 'rewards'
  | 'collab'
  | 'support'
  | 'profile'
  | 'moderator'
  | 'admin';

export const MODERATOR_EMAIL = 'namoesports01@gmail.com';
export const PREMIUM_INQUIRY_EMAIL = 'gamerzsk731@gmail.com';

export interface PlayerEntry {
  name: string;
  ign: string;
  inGameId: string;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  username: string;
  photoURL?: string;
  gameName?: string;
  inGameId?: string;
  primaryTeamId?: string;
  primaryTeamName?: string;
  matchesPlayed?: number;
  wins?: number;
  kills?: number;
  isBanned: boolean;
  isPremium: boolean;
  modSymbol?: string;
  referralCode?: string;
  referredByCode?: string;
  rewardPoints?: number;
  dailyStreak?: number;
  lastDailyClaimDate?: string;
  createdAt: string;
  updatedAt: string;
}

export interface UserPrivate {
  uid: string;
  email: string;
  whatsapp?: string;
  instagram?: string;
  membershipStatus: 'none' | 'pending_verification' | 'active' | 'expired';
  membershipExpiry?: string;
  paymentVerified: boolean;
  freeScrimSlotAvailable: boolean;
  updatedAt: string;
}

export interface EsportsEvent {
  id: string;
  title: string;
  eventType: 'tournament' | 'scrim';
  game: string;
  format: string;
  bannerUrl?: string;
  prizePool?: string;
  registrationFee?: string;
  eventDate: string;
  eventTime?: string;
  registrationDeadline?: string;
  totalSlots: number;
  filledSlots: number;
  status: 'draft' | 'open' | 'closed' | 'live' | 'completed' | 'inactive';
  rules?: string;
  scheduleText?: string;
  winnersSummary?: string;
  resultsPublished?: boolean;
  resultsVerified?: boolean;
  scoringSystem?: string;
  certificateTemplateId?: string;
  durationHours?: number;
  seriesDays?: number;
  autoBookEnabled?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface EventLobby {
  eventId: string;
  roomId: string;
  password?: string;
  mapName?: string;
  notes?: string;
  published: boolean;
  allowedUids: string[];
  updatedAt: string;
}

export interface Team {
  id: string;
  teamName: string;
  tag?: string;
  logoUrl?: string;
  captainUid: string;
  captainName: string;
  game: string;
  description?: string;
  players: PlayerEntry[];
  substitute?: PlayerEntry | null;
  isBanned: boolean;
  banReason?: string;
  createdAt: string;
  updatedAt: string;
}

export interface TeamPrivate {
  teamId: string;
  captainUid: string;
  teamAdminEmail: string;
  teamWhatsapp: string;
  updatedAt: string;
}

export interface Registration {
  id: string;
  registrationCode: string;
  eventId: string;
  eventTitle: string;
  eventType: 'tournament' | 'scrim';
  teamId: string;
  teamName: string;
  teamLogoUrl?: string;
  captainUid: string;
  captainName: string;
  players: PlayerEntry[];
  substitute?: PlayerEntry | null;
  status: 'pending' | 'approved' | 'rejected' | 'waitlisted';
  slotNumber?: number;
  usedFreeScrim?: boolean;
  priorityRequested?: boolean;
  agreedTerms?: boolean;
  isPremiumMember?: boolean;
  autoBookRequested?: boolean;
  createdAt: string;
  updatedAt: string;
}

export type LeaderboardPeriod = 'daily' | 'weekly' | 'monthly' | 'overall';

export interface LeaderboardEntry {
  id: string;
  teamId: string;
  teamName: string;
  teamLogoUrl?: string;
  eventId?: string;
  game?: string;
  period: LeaderboardPeriod;
  matchesPlayed: number;
  wins: number;
  kills: number;
  killPoints: number;
  placementPoints: number;
  officialTotal: number;
  premiumBonus: number;
  updatedAt: string;
}

export interface ScoreAuditLog {
  id: string;
  entryId: string;
  teamName: string;
  period: string;
  previousOfficial: number;
  newOfficial: number;
  previousBonus: number;
  newBonus: number;
  reason: string;
  adminEmail: string;
  createdAt: string;
}

export interface StreamBroadcast {
  id: string;
  title: string;
  description?: string;
  streamerName: string;
  streamerUid: string;
  eventId?: string;
  status: 'upcoming' | 'live' | 'ended';
  embedUrl?: string;
  thumbnailUrl?: string;
  viewerCount: number;
  isHighlight: boolean;
  recordingEnabled: boolean;
  allowReplay: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface StreamSecret {
  streamId: string;
  streamerUid: string;
  rtmpUrl: string;
  streamKey: string;
  updatedAt: string;
}

export interface StreamChatMessage {
  id: string;
  senderUid: string;
  senderName: string;
  text: string;
  isAdmin: boolean;
  isPremium?: boolean;
  createdAt: string;
}

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  category:
    | 'announcement'
    | 'registration'
    | 'lobby'
    | 'live'
    | 'results'
    | 'system'
    | 'certificate'
    | 'premium';
  targetAudience: 'all' | 'user' | 'team' | 'game' | 'event';
  targetId?: string;
  scheduledFor?: string;
  createdBy: string;
  createdAt: string;
}

export interface SupportTicket {
  id: string;
  userId: string;
  userName: string;
  subject: string;
  category:
    | 'registration'
    | 'tournament'
    | 'scrims'
    | 'premium'
    | 'technical'
    | 'report'
    | 'cancellation'
    | 'slots';
  status: 'open' | 'pending' | 'active' | 'resolved' | 'closed';
  assignedModerator?: string;
  lastMessage?: string;
  unreadByAdmin: boolean;
  unreadByUser: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SupportMessage {
  id: string;
  senderUid: string;
  senderName: string;
  senderRole: 'user' | 'admin' | 'moderator';
  text: string;
  screenshotUrl?: string;
  videoUrl?: string;
  linkUrl?: string;
  fileName?: string;
  createdAt: string;
}

export interface CmsSection {
  id: string;
  sectionKey: string;
  title?: string;
  subtitle?: string;
  body?: string;
  bannerUrl?: string;
  email?: string;
  contactPhone?: string;
  instagramUrl?: string;
  youtubeUrl?: string;
  discordUrl?: string;
  twitterUrl?: string;
  active: boolean;
  updatedAt: string;
}

export interface PremiumRequest {
  id: string;
  userId: string;
  userName: string;
  teamName?: string;
  contactEmail?: string;
  planName: string;
  priceInr: number;
  status: 'pending_verification' | 'active' | 'expired' | 'rejected';
  note?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ActivityLog {
  id: string;
  action: string;
  module: string;
  targetId?: string;
  targetLabel?: string;
  details: string;
  adminEmail: string;
  createdAt: string;
}

export interface BanRecord {
  id: string;
  targetType: 'user' | 'team';
  targetId: string;
  targetName: string;
  reason: string;
  active: boolean;
  bannedBy: string;
  createdAt: string;
  updatedAt: string;
}

// -------- New Advanced Types --------

export interface PointTableColumn {
  id: string;
  label: string;
  type: 'match' | 'placement' | 'kills' | 'total' | 'custom';
}

export interface PointTableRow {
  id: string;
  teamName: string;
  teamLogoUrl?: string;
  values: Record<string, number | string>;
}

export interface PointTableDoc {
  id: string;
  title: string;
  eventId?: string;
  eventTitle?: string;
  game: string;
  standingScope: 'daily' | 'weekly' | 'overall';
  scoringRuleName: string;
  columns: PointTableColumn[];
  rows: PointTableRow[];
  published: boolean;
  createdAt: string;
  updatedAt: string;
}

export type CertificateType =
  | 'Winner'
  | 'Runner-up'
  | 'Third Place'
  | 'MVP'
  | 'Participation'
  | 'Best Team'
  | 'Custom Recognition';

export interface CertificateDoc {
  id: string;
  certificateCode: string;
  certType: CertificateType;
  eventId?: string;
  tournamentName: string;
  teamName: string;
  playerName: string;
  ownerUid?: string;
  achievement: string;
  issueDate: string;
  signatureText?: string;
  bgImageUrl?: string;
  eventLogoUrl?: string;
  showNamoLogo?: boolean;
  primaryColor?: string;
  accentColor?: string;
  fontFamily?: string;
  published: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface GameDoc {
  id: string;
  name: string;
  slug?: string;
  category: string;
  logoUrl?: string;
  bannerUrl?: string;
  scoringPreset?: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface TemplateDoc {
  id: string;
  name: string;
  category: string;
  game?: string;
  status: 'draft' | 'published' | 'archived';
  content: string;
  metadata?: Record<string, string | number | boolean>;
  createdAt: string;
  updatedAt: string;
}

export interface ModeratorPermissions {
  email: string;
  canViewRegistrations: boolean;
  canApproveRegistrations: boolean;
  canManageSlots: boolean;
  canCreateEvents?: boolean;
  canViewSupport: boolean;
  canReplySupport: boolean;
  canSendNotifications: boolean;
  canReportSuspicious: boolean;
  updatedAt: string;
}

export interface ModeratorApproval {
  id: string;
  email: string;
  displayName: string;
  status: 'pending' | 'approved' | 'rejected';
  note?: string;
  approvedBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SuspiciousReport {
  id: string;
  reporterEmail: string;
  targetType: 'player' | 'team';
  targetId?: string;
  targetName: string;
  reason: string;
  status: 'open' | 'reviewed' | 'actioned' | 'dismissed';
  createdAt: string;
}

export interface ThemeConfig {
  presetId: string;
  presetName: string;
  bgColor: string;
  surfaceColor: string;
  primaryColor: string;
  secondaryColor: string;
  textColor: string;
  fontFamily: string;
  buttonRadius: 'rounded-lg' | 'rounded-full' | 'rounded-none';
  bannerUrl: string;
  headerNote: string;
  footerNote: string;
  animationsEnabled: boolean;
  expiresAt?: string;
}

export interface BrandingConfig {
  siteName: string;
  appName: string;
  homepageHeading: string;
  siteDescription?: string;
  tagline: string;
  logoUrl: string;
  faviconUrl: string;
  browserTitle: string;
  footerBranding: string;
  contactEmail: string;
  contactPhone: string;
  instagramUrl: string;
  youtubeUrl: string;
  discordUrl: string;
  twitterUrl: string;
}

export interface AutomationConfig {
  autoNotifyBotEnabled: boolean;
  autoRegisterBotEnabled: boolean;
  remindMinutesBefore: number;
  updatedAt?: string;
}

// -------- Turn 4 Expansion: Moderators, Ads, Collabs, Tasks & Referrals --------

export interface ModeratorEntry {
  id: string;
  email: string;
  displayName: string;
  symbol: string;
  symbolLabel: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CoAdminEntry {
  id: string;
  email: string;
  displayName: string;
  roleLabel?: string;
  notes?: string;
  active: boolean;
  addedBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface AdBanner {
  id: string;
  title: string;
  description: string;
  bannerUrl?: string;
  ctaText?: string;
  ctaUrl?: string;
  placement: 'home_top' | 'home_mid' | 'bottom_strip';
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AdsConfig {
  enabled: boolean;
  updatedAt?: string;
}

export interface CollabConfig {
  title: string;
  description: string;
  bannerUrl: string;
  rulesText: string;
  callbackMessage: string;
  contactEmail: string;
  updatedAt?: string;
}

export interface CollabRequest {
  id: string;
  name: string;
  organization: string;
  email: string;
  whatsapp?: string;
  proposal: string;
  bannerUrl?: string;
  agreedRules: boolean;
  status: 'pending' | 'contacted' | 'approved' | 'rejected';
  adminNote?: string;
  createdAt: string;
  updatedAt: string;
}

export interface DailyTask {
  id: string;
  title: string;
  description: string;
  targetCount: number;
  rewardPoints: number;
  category: 'lobby' | 'tournament' | 'social' | 'daily';
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface TaskClaim {
  id: string;
  taskId: string;
  taskTitle: string;
  userId: string;
  userName: string;
  teamName?: string;
  ticketRef?: string;
  proofUrl?: string;
  proofNote?: string;
  rewardPoints: number;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: string;
  updatedAt: string;
}

export interface DailyClaim {
  id: string;
  userId: string;
  claimDate: string;
  rewardPoints: number;
  streakDay: number;
  createdAt: string;
}

export interface ReferralRecord {
  id: string;
  referrerUid: string;
  referrerCode: string;
  referredUid: string;
  referredName: string;
  bonusPoints: number;
  createdAt: string;
}


