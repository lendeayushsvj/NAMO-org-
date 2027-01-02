export type AppRoute =
  | 'home'
  | 'tournaments'
  | 'scrims'
  | 'tournamentDetail'
  | 'leaderboard'
  | 'teams'
  | 'lineup'
  | 'worldChat'
  | 'poster'
  | 'live'
  | 'premium'
  | 'rewards'
  | 'collab'
  | 'support'
  | 'updates'
  | 'coaching'
  | 'communityHub'
  | 'workspace'
  | 'aiChat'
  | 'miniGames'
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
  roles?: UserRoleKey[];
  playerCode?: string;
  achievements?: string[];
  gameIds?: Record<string, string>;
  lastLoginAt?: string;
  lastActiveAt?: string;
  totalOnlineMinutes?: number;
  loginCount?: number;
  preferredLanguage?: string;
  canTagUsers?: boolean;
  friends?: string[];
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
  activatedAt?: string;
  membershipType?: string;
  membershipDurationDays?: number;
  renewalStatus?: string;
  paymentVerified: boolean;
  freeScrimSlotAvailable: boolean;
  updatedAt: string;
}

export interface TournamentStage {
  id: string;
  name: string;
  description?: string;
  rounds?: number;
  advancingCount?: number;
  dateLabel?: string;
}

export interface QualifierConfig {
  durationDays?: number;
  matchDays?: number;
  rounds?: number;
  groups?: number;
  teamsPerGroup?: number;
  matchesPerRound?: number;
  teamsQualifyingPerGroup?: number;
  criteria?: string;
  tieBreakerRules?: string;
}

export interface EsportsEvent {
  id: string;
  title: string;
  eventType: 'tournament' | 'scrim';
  game: string;
  format: string;
  bannerUrl?: string;
  gameLogoUrl?: string;
  description?: string;
  prizePool?: string;
  registrationFee?: string;
  eventDate: string;
  endDate?: string;
  eventTime?: string;
  registrationOpenAt?: string;
  registrationDeadline?: string;
  totalSlots: number;
  filledSlots: number;
  status: 'draft' | 'open' | 'closed' | 'live' | 'completed' | 'inactive';
  isActive?: boolean;
  scrimType?: 'daily' | 'weekly' | 'special';
  dayOfWeek?: string;
  isSpecialEvent?: boolean;
  roundLabel?: string;
  formatType?: string;
  qualifierConfig?: QualifierConfig;
  stages?: TournamentStage[];
  pointSystemSummary?: string;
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
  scope?: 'global' | 'regional' | 'national' | 'state' | 'city' | 'local';
  country?: string;
  state?: string;
  city?: string;
  venue?: string;
  venueType?: 'online' | 'lan';
  isDraft?: boolean;
  scheduledPublishAt?: string;
  unlimitedSlots?: boolean;
  showSlotsPublicly?: boolean;
  entryType?: 'free' | 'paid';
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
  targetRoute?: AppRoute;
  targetEventId?: string;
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
  originalPrice?: number;
  discountAmount?: number;
  couponCode?: string;
  offerId?: string;
  planDurationDays?: number;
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

// -------- Phase 3 Types: Lineup, World Chat, Premium Economy, Poster --------

export interface LineupPlayerProfile {
  name: string;
  ign: string;
  inGameId: string;
  role: string;
  photoUrl?: string;
  instagram?: string;
  youtube?: string;
}

export interface LineupEntry {
  id: string;
  teamId?: string;
  teamName: string;
  tag?: string;
  logoUrl?: string;
  description?: string;
  game: string;
  captainName: string;
  captainUid?: string;
  players: LineupPlayerProfile[];
  isOfficial: boolean;
  approved: boolean;
  status?: 'pending' | 'approved' | 'rejected';
  socialLinks?: {
    instagram?: string;
    youtube?: string;
    discord?: string;
    twitter?: string;
  };
  createdAt: string;
  updatedAt: string;
}

export type LineupAnnouncementCategory =
  | 'New Lineup Revealed'
  | 'Roster Update'
  | 'Player Signing'
  | 'New Coach Announcement'
  | 'Team Achievement'
  | 'Tournament Participation';

export interface LineupAnnouncement {
  id: string;
  title: string;
  category: LineupAnnouncementCategory;
  body: string;
  teamName?: string;
  bannerUrl?: string;
  published: boolean;
  createdBy?: string;
  createdAt: string;
  updatedAt: string;
}

export type ChatChannelType = 'global' | 'game' | 'team' | 'tournament';

export interface WorldChatMessage {
  id: string;
  channelId: string;
  channelType: ChatChannelType;
  senderUid: string;
  senderName: string;
  senderPhoto?: string;
  senderRole?: 'user' | 'moderator' | 'admin' | 'founder';
  isPremium?: boolean;
  modSymbol?: string;
  text: string;
  imageUrl?: string;
  videoUrl?: string;
  linkUrl?: string;
  replyToId?: string;
  replyToName?: string;
  replyToText?: string;
  mentions?: string[];
  isHiddenTag?: boolean;
  createdAt: string;
}

export interface ChatReport {
  id: string;
  messageId: string;
  channelId: string;
  reporterUid: string;
  reportedUid: string;
  reportedName: string;
  messagePreview?: string;
  reason: string;
  status: 'open' | 'reviewed' | 'dismissed' | 'actioned';
  createdAt: string;
}

export interface PremiumPlanOption {
  id: string;
  name: string;
  durationDays: number;
  priceInr: number;
  badge?: string;
}

export interface PremiumConfig {
  monthlyPrice: number;
  supportEmail: string;
  weeklyScrimsEnabled: boolean;
  customPlans: PremiumPlanOption[];
  rewardRules: string;
  redemptionLimits: string;
  updatedAt?: string;
}

export interface CouponDoc {
  id: string;
  code: string;
  description?: string;
  discountPercent: number;
  active: boolean;
  startDate?: string;
  expiryDate?: string;
  maxUses: number;
  usedCount: number;
  perUserLimit: number;
  minPurchaseAmount: number;
  applicablePlans?: string[];
  createdAt: string;
  updatedAt: string;
}

export interface CouponRedemption {
  id: string;
  couponId: string;
  couponCode: string;
  userId: string;
  userName: string;
  originalAmount?: number;
  finalAmount?: number;
  discountPercent: number;
  createdAt: string;
}

export interface RewardTransaction {
  id: string;
  userId: string;
  userName?: string;
  type: 'award' | 'deduct' | 'redeem' | 'daily' | 'referral' | 'task';
  points: number;
  balanceAfter?: number;
  reason: string;
  refId?: string;
  createdBy?: string;
  createdAt: string;
}

export interface RedemptionOffer {
  id: string;
  title: string;
  description?: string;
  pointsRequired: number;
  durationDays: number;
  totalStock: number;
  claimedCount: number;
  startDate?: string;
  expiryDate?: string;
  eligibility?: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface MembershipOffer {
  id: string;
  title: string;
  description?: string;
  originalPrice: number;
  discountedPrice: number;
  durationDays: number;
  totalStock: number;
  claimedCount: number;
  expiryDate?: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ExtensionRequest {
  id: string;
  userId: string;
  userName: string;
  teamName?: string;
  contactEmail?: string;
  requestedDays: number;
  approvedDays?: number;
  currentExpiry?: string;
  newExpiry?: string;
  reason: string;
  adminNote?: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: string;
  updatedAt: string;
}

export interface PosterConfig {
  title: string;
  subtitle: string;
  badgeText: string;
  game: string;
  dateText: string;
  timeText: string;
  prizePool: string;
  entryFee: string;
  slotsText: string;
  footerText: string;
  bgImageUrl: string;
  logoUrl: string;
  primaryColor: string;
  accentColor: string;
  textColor: string;
  aspectRatio: '1:1' | '9:16' | '16:9';
  layout: 'cyber' | 'arena' | 'minimal';
}

// -------- NAMO ORG 2.0 Types --------

export type UserRoleKey =
  | 'founder'
  | 'co_founder'
  | 'main_admin'
  | 'co_admin'
  | 'moderator'
  | 'coach'
  | 'assistant_coach'
  | 'tournament_manager'
  | 'premium_member'
  | 'player';

export type MaintenanceModuleKey =
  | 'site'
  | 'tournaments'
  | 'scrims'
  | 'chat'
  | 'premium'
  | 'registration'
  | 'booking'
  | 'coaching'
  | 'updates';

export interface MaintenanceHistoryItem {
  module: string;
  enabled: boolean;
  message: string;
  updatedBy: string;
  at: string;
}

export interface MaintenanceConfig {
  modules: Record<MaintenanceModuleKey, boolean>;
  message: string;
  eta: string;
  history?: MaintenanceHistoryItem[];
  updatedAt?: string;
}

export interface IdpRecord {
  id: string;
  targetType: 'group' | 'tournament' | 'scrim' | 'lobby' | 'player' | 'team';
  targetId?: string;
  targetName: string;
  eventId?: string;
  eventTitle?: string;
  roomId: string;
  password: string;
  mapName?: string;
  notes?: string;
  status: 'pending' | 'completed';
  assignedBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface UserSessionLog {
  id: string;
  userId: string;
  userName: string;
  event: 'login' | 'heartbeat' | 'logout';
  durationMinutes?: number;
  createdAt: string;
}

export interface SlotBookingRecord {
  id: string;
  bookingCode: string;
  eventId: string;
  eventTitle: string;
  userId: string;
  userName: string;
  teamName?: string;
  slotNumber?: number;
  status: 'pending' | 'confirmed' | 'cancelled';
  supportTicketId?: string;
  note?: string;
  createdAt: string;
  updatedAt: string;
}

export interface DirectMessage {
  id: string;
  threadId: string;
  senderUid: string;
  senderName: string;
  recipientUid: string;
  recipientName: string;
  text: string;
  mediaUrls?: string[];
  mediaType?: 'image' | 'video' | 'file';
  createdAt: string;
}

export interface FriendRequest {
  id: string;
  fromUid: string;
  fromName: string;
  toUid: string;
  toName: string;
  kind: 'friend' | 'message';
  status: 'pending' | 'accepted' | 'rejected' | 'blocked';
  createdAt: string;
  updatedAt: string;
}

export interface CoachPost {
  id: string;
  channelId: string;
  channelName: string;
  title: string;
  body: string;
  scheduleTime?: string;
  materialUrl?: string;
  authorUid: string;
  authorName: string;
  isPrivate: boolean;
  allowedRoles?: string[];
  createdAt: string;
  updatedAt: string;
}

export interface WorkspaceMessage {
  id: string;
  channel: 'general' | 'planning' | 'events' | 'urgent';
  senderUid: string;
  senderName: string;
  senderRole: string;
  text: string;
  createdAt: string;
}

export interface WorkspacePoll {
  id: string;
  question: string;
  options: { id: string; label: string; votes: string[] }[];
  createdBy: string;
  closed: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface WorkspaceTask {
  id: string;
  title: string;
  description?: string;
  assigneeName: string;
  assigneeEmail?: string;
  priority: 'low' | 'medium' | 'high';
  status: 'todo' | 'in_progress' | 'done';
  dueDate?: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface UpdateAnnouncement {
  id: string;
  title: string;
  description: string;
  category: 'feature' | 'tournament' | 'maintenance' | 'premium' | 'community';
  mediaUrl?: string;
  mediaType?: 'image' | 'video';
  linkUrl?: string;
  published: boolean;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface MediaAsset {
  id: string;
  title: string;
  category: 'poster' | 'thumbnail' | 'logo' | 'gif' | 'background' | 'video' | 'photo';
  url: string;
  uploadedBy: string;
  createdAt: string;
}

export interface SavedThemePreset {
  id: string;
  name: string;
  config: ThemeConfig & { fontSize?: string; animationType?: string; customCss?: string; bgMediaUrl?: string; bgMediaType?: 'image' | 'gif' | 'video' };
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface ArchivedEventRecord {
  id: string;
  originalEventId: string;
  title: string;
  eventType: 'tournament' | 'scrim';
  game: string;
  eventDate: string;
  deletedBy: string;
  snapshotJson: string;
  archivedAt: string;
}

export interface NotificationSubscription {
  id: string;
  contactType: 'email' | 'whatsapp';
  contactValue: string;
  userId?: string;
  createdAt: string;
}

export interface SocialLinksConfig {
  instagram: string;
  youtube: string;
  discord: string;
  whatsapp: string;
  facebook: string;
  x: string;
  promoPosts?: { id: string; platform: string; title: string; url: string; caption: string; createdAt: string }[];
  updatedAt?: string;
}

export interface AiActionLog {
  id: string;
  command: string;
  intent: string;
  module: string;
  summary: string;
  status: 'previewed' | 'executed' | 'cancelled' | 'failed';
  rollbackNote?: string;
  executedBy: string;
  createdAt: string;
}

export interface AiDailyReport {
  id: string;
  periodHours: 12 | 24;
  executiveSummary: string;
  highlights: string[];
  issuesToFix: string[];
  moderatorTasks: string[];
  recommendedNextSteps: string[];
  featuresToBuild: string[];
  metricsJson: string;
  generatedBy: string;
  createdAt: string;
}

export interface EventComment {
  id: string;
  eventId: string;
  authorUid: string;
  authorName: string;
  authorPhoto?: string;
  authorRole?: 'user' | 'moderator' | 'admin' | 'founder';
  isPremium?: boolean;
  modSymbol?: string;
  tag: 'comment' | 'lfg' | 'recruit' | 'staff';
  text: string;
  createdAt: string;
}

// -------- Pin to Top & 3-Phase AI Chat / Live AI Mod --------

export type PinnedItemKind = 'tournament' | 'scrim' | 'announcement' | 'lineup' | 'custom';
export type PinnedAccentColor = 'sky' | 'amber' | 'rose' | 'emerald' | 'purple';

export interface PinnedItem {
  id: string;
  title: string;
  subtitle?: string;
  kind: PinnedItemKind;
  targetId?: string;
  targetRoute?: AppRoute;
  targetUrl?: string;
  badgeLabel: string;
  accentColor: PinnedAccentColor;
  order: number;
  active: boolean;
  expiresAt?: string;
  pinnedBy: string;
  createdAt: string;
  updatedAt: string;
}

export type AiTierKey = 'standard' | 'pro' | 'og';

export interface AiAccessConfig {
  ogEnabled: boolean;
  ogMaxSlots: number;
  ogMinPremiumPriceInr: number;
  ogGrantedUids: string[];
  ogRevokedUids: string[];
  allowModsLiveAi: boolean;
  standardDailyLimit: number;
  proDailyLimit: number;
  defaultAiLanguage: string;
  welcomeMessage: string;
  updatedAt?: string;
}

export interface AiSuggestedAction {
  actionType:
    | 'none'
    | 'pin_to_top'
    | 'create_lobby'
    | 'create_draft_tournament'
    | 'create_announcement'
    | 'create_task'
    | 'create_poll'
    | 'update_og_slots'
    | 'update_theme'
    | 'toggle_maintenance'
    | 'dev_proposal';
  summary?: string;
  payload?: Record<string, unknown>;
  executed?: boolean;
}

export interface AiChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  mode: 'chat' | 'live_mod';
  tier: AiTierKey;
  detectedLanguage?: string;
  suggestions?: string[];
  suggestedAction?: AiSuggestedAction;
  createdAt: string;
}

// -------- Seasonal Events, Festival Themes, AI Mini Mod & Mini Games --------

export type SeasonKey = 'winter' | 'summer' | 'monsoon';

export interface SeasonScheduleEntry {
  key: SeasonKey;
  name: string;
  emoji: string;
  startDateIso: string;
  endDateIso: string;
  bannerHeadline: string;
  description: string;
  accentFrom: string;
  accentTo: string;
}

export interface SeasonConfig {
  activeSeasonOverride: 'auto' | SeasonKey;
  autoSwitchEnabled: boolean;
  seasons: SeasonScheduleEntry[];
  rewardWindowStartIst: string;
  rewardWindowEndIst: string;
  minScrimsRequired: number;
  winnerCountMin: number;
  winnerCountMax: number;
  pointsPerWinner: number;
  winnersPublished: boolean;
  countdownEnabled: boolean;
  updatedAt?: string;
}

export interface SeasonWinnerRecord {
  id: string;
  seasonKey: SeasonKey;
  seasonName: string;
  userId: string;
  userName: string;
  scrimsCompleted: number;
  pointsAwarded: number;
  status: 'pending' | 'approved' | 'credited';
  approvedBy?: string;
  creditedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface FestivalThemeItem {
  id: string;
  name: string;
  scope: 'global' | 'indian' | 'custom';
  emoji: string;
  startAt: string;
  endAt: string;
  autoEnabled: boolean;
  bgColor: string;
  surfaceColor: string;
  primaryColor: string;
  secondaryColor: string;
  textColor: string;
  bannerUrl?: string;
  headerNote?: string;
  footerNote?: string;
}

export interface FestivalThemesConfig {
  autoScheduleEnabled: boolean;
  manualOverrideId: string | null;
  themes: FestivalThemeItem[];
  updatedAt?: string;
}

export interface AiMiniModConfig {
  enabled: boolean;
  autoWelcomeEnabled: boolean;
  spamDetectionEnabled: boolean;
  profanityFilterEnabled: boolean;
  supportWidgetEnabled: boolean;
  customWelcomeText: string;
  updatedAt?: string;
}

export interface AiModFlagRecord {
  id: string;
  source: 'world_chat' | 'event_comment' | 'support';
  messageText: string;
  senderUid: string;
  senderName: string;
  reason: string;
  severity: 'low' | 'medium' | 'high';
  status: 'open' | 'reviewed' | 'dismissed';
  reviewedBy?: string;
  createdAt: string;
  updatedAt?: string;
}

export type MiniGameKey = 'quiz' | 'guess' | 'rps' | 'ttt' | 'memory' | 'challenge';

export interface MiniGamesConfig {
  enabled: boolean;
  rewardCreditsEnabled: boolean;
  dailyLoginPoints: number;
  maxRewardedPlaysPerDay: number;
  gamePoints: Record<MiniGameKey, number>;
  updatedAt?: string;
}

export interface MiniGameScoreRecord {
  id: string;
  userId: string;
  userName: string;
  gameKey: MiniGameKey;
  score: number;
  won: boolean;
  pointsEarned: number;
  playDateIst: string;
  token: string;
  createdAt: string;
}

// -------- Community Hub, Scrim Polls, Live Coaching, Ads & Staff Videos --------

export interface ScrimPollVote {
  uid: string;
  userName: string;
  teamName: string;
  contactEmail?: string;
  instagram?: string;
  votedAt: string;
}

export interface ScrimPoll {
  id: string;
  title: string;
  game: string;
  slotTimeLabel: string;
  eventDate: string;
  minTeamsToConfirm: number;
  status: 'open' | 'confirmed' | 'closed';
  roomId?: string;
  roomPassword?: string;
  votes: ScrimPollVote[];
  createdByUid: string;
  createdByName: string;
  confirmedBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CoachProfile {
  id: string;
  uid: string;
  email?: string;
  username: string;
  displayName: string;
  coachTitle: string;
  gameSpecialty: string;
  bio?: string;
  upiId?: string;
  donationNote?: string;
  active: boolean;
  updatedBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface LiveSessionRecord {
  id: string;
  coachUid: string;
  coachName: string;
  coachTitle: string;
  game: string;
  title: string;
  qualityPreset: '360p' | '480p' | '720p';
  status: 'live' | 'ended';
  streamUrl?: string;
  upiId?: string;
  startedAt: string;
  endedAt?: string;
}

export interface AdContractRequest {
  id: string;
  requesterUid: string;
  requesterName: string;
  requesterEmail?: string;
  brandOrService: string;
  contractType: 'advertisement' | 'paid_work' | 'sponsorship' | 'creator_promo';
  budgetInr: number;
  durationLabel: string;
  contactInfo: string;
  proposal: string;
  bannerUrl?: string;
  status: 'pending' | 'approved' | 'rejected' | 'completed';
  adminNote?: string;
  reviewedBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface TeamInviteRecord {
  id: string;
  teamId: string;
  teamName: string;
  game: string;
  fromUid: string;
  fromName: string;
  toUid: string;
  toName: string;
  message?: string;
  status: 'pending' | 'accepted' | 'rejected';
  createdAt: string;
  updatedAt: string;
}

export interface SocialVideoPost {
  id: string;
  title: string;
  description?: string;
  game?: string;
  videoUrl: string;
  thumbnailUrl?: string;
  postedByUid: string;
  postedByName: string;
  postedByRole: 'admin' | 'moderator';
  createdAt: string;
}

export interface MatchMemberTag {
  name: string;
  uid: string;
  tag?: string;
}

export interface DisputeProofRecord {
  id: string;
  submissionType?: 'dispute' | 'match_result';
  eventTitle: string;
  matchInfo?: string;
  teamName?: string;
  memberTags?: MatchMemberTag[];
  description: string;
  screenshotDataUrl?: string;
  videoLinkUrl?: string;
  submittedByUid: string;
  submittedByName: string;
  status: 'open' | 'reviewed' | 'resolved' | 'dismissed';
  staffNote?: string;
  createdAt: string;
  updatedAt: string;
}
