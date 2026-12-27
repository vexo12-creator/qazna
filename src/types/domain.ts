export type NavTab = 'boost' | 'tasks' | 'tap' | 'games' | 'auction' | 'profile';

export type QuizSeason = 'winter' | 'summer';

export type TaskCategory =
  | 'daily'
  | 'weekly'
  | 'special'
  | 'social'
  | 'achievement'
  | 'referral'
  | 'event';

export type TaskMetric =
  | 'taps'
  | 'coins'
  | 'referrals'
  | 'quizzes_created'
  | 'quizzes_taken'
  | 'streak'
  | 'clan'
  | 'social_visit'
  | 'bids';

export type AuctionCategory =
  | 'women'
  | 'men'
  | 'gadgets'
  | 'accessories'
  | 'digital'
  | 'special';

export type ServiceCategory =
  | 'instagram'
  | 'telegram'
  | 'tiktok'
  | 'design'
  | 'video'
  | 'digital'
  | 'other';

export interface BoostLevels {
  multitap: number;
  energyLimit: number;
  energyRecovery: number;
  autoRecharge: number;
  tempMultiplier: number;
  specialBoost: number;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  username: string;
  avatarInitial: string;
  avatarTone: string;
  frameId: string;
  coinSkinId: string;
  nickEffect: string;
  coins: number;
  lifetimeCoins: number;
  weeklyCoins: number;
  dailyCoins: number;
  energy: number;
  maxEnergy: number;
  energyRate: number;
  tapPower: number;
  multiplier: number;
  multiplierUntil: number;
  autoRechargeUntil: number;
  level: number;
  xp: number;
  streak: number;
  lastDailyClaim: string;
  totalTaps: number;
  dailyTaps: number;
  dayKey: string;
  weekKey: string;
  bidCount: number;
  referralCode: string;
  referredBy: string;
  referralCount: number;
  clanId: string;
  clanName: string;
  quizzesCreated: number;
  quizzesTaken: number;
  bestQuizPercent: number;
  achievementsCount: number;
  boostLevels: BoostLevels;
  inventory: string[];
  achievements: string[];
  hasNickname?: boolean;
  telegramId?: string;
  updatedAt?: unknown;
  createdAt?: unknown;
}

export interface UserPrivateInfo {
  uid: string;
  email: string;
  telegramId?: string;
  notificationsEnabled: boolean;
  soundEnabled: boolean;
  hapticsEnabled: boolean;
  updatedAt?: unknown;
}

export type TransactionType =
  | 'tap'
  | 'daily'
  | 'bonus'
  | 'task'
  | 'boost'
  | 'referral'
  | 'quiz'
  | 'auction_bid'
  | 'auction_refund'
  | 'service_order'
  | 'market_buy'
  | 'reward_claim'
  | 'game'
  | 'game_item'
  | 'promo'
  | 'admin_grant'
  | 'admin_deduct';

export interface Transaction {
  id?: string;
  userId: string;
  type: TransactionType;
  amount: number;
  balanceAfter: number;
  note: string;
  createdAt?: unknown;
}

export interface TaskItem {
  id: string;
  title: string;
  description: string;
  category: TaskCategory;
  reward: number;
  target: number;
  metric: TaskMetric;
  active: boolean;
  sortOrder: number;
  createdAt?: unknown;
}

export interface AuctionItem {
  id: string;
  title: string;
  description: string;
  category: AuctionCategory;
  imageUrl?: string;
  startPrice: number;
  currentBid: number;
  minStep: number;
  bidCount: number;
  highestBidderUid?: string;
  highestBidderName?: string;
  endsAt: number;
  status: 'live' | 'ended' | 'cancelled';
  createdAt?: unknown;
}

export interface AuctionBid {
  id?: string;
  auctionId: string;
  bidderUid: string;
  bidderName: string;
  amount: number;
  status: 'active' | 'outbid' | 'refunded' | 'won';
  createdAt?: unknown;
}

export interface ServiceItem {
  id: string;
  title: string;
  description: string;
  category: ServiceCategory;
  price: number;
  sellerName: string;
  sellerHandle?: string;
  rating: number;
  ratingCount: number;
  deliveryDays: number;
  active: boolean;
  createdAt?: unknown;
}

export interface MarketItem {
  id: string;
  kind: 'virtual' | 'reward';
  category: string;
  title: string;
  description: string;
  price: number;
  stock: number;
  imageUrl?: string;
  accent?: string;
  active: boolean;
  createdAt?: unknown;
}

export interface OrderItem {
  id: string;
  buyerUid: string;
  buyerName: string;
  itemType: 'service' | 'virtual' | 'reward';
  itemId: string;
  itemTitle: string;
  price: number;
  status: 'pending' | 'processing' | 'completed' | 'cancelled';
  contactInfo?: string;
  note?: string;
  rating?: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface QuizQuestion {
  text: string;
  options: [string, string, string, string];
  correctIndex: number;
}

export interface QuizItem {
  id: string;
  creatorUid: string;
  creatorName: string;
  title: string;
  season: QuizSeason;
  questionCount: 5 | 10 | 15;
  questions: QuizQuestion[];
  attemptCount: number;
  avgPercent: number;
  active: boolean;
  createdAt?: unknown;
}

export interface QuizAttempt {
  id?: string;
  quizId: string;
  takerUid: string;
  takerName: string;
  correctCount: number;
  wrongCount: number;
  totalQuestions: 5 | 10 | 15;
  percent: number;
  verdict: string;
  season: QuizSeason;
  createdAt?: unknown;
}

export interface ClanItem {
  id: string;
  name: string;
  tag: string;
  description: string;
  accent?: string;
  ownerUid: string;
  ownerName: string;
  memberCount: number;
  totalCoins: number;
  weeklyCoins: number;
  createdAt?: unknown;
}

export interface ClanMember {
  clanId: string;
  uid: string;
  displayName: string;
  role: 'leader' | 'officer' | 'member';
  contribution: number;
  joinedAt?: unknown;
}

export interface ClanMessage {
  id?: string;
  clanId: string;
  authorUid: string;
  authorName: string;
  text: string;
  createdAt?: unknown;
}

export interface PromoCodeItem {
  code: string;
  reward: number;
  maxUses: number;
  usedCount: number;
  expiresAt: number;
  active: boolean;
  description?: string;
  createdAt?: unknown;
}

export interface ReferralRecord {
  id?: string;
  referrerUid: string;
  referredUid: string;
  referredName: string;
  bonusCoins: number;
  createdAt?: unknown;
}

export interface AdminLogItem {
  id?: string;
  adminUid: string;
  adminEmail: string;
  action: string;
  target: string;
  detail: string;
  createdAt?: unknown;
}

export type BackgroundType = 'default' | 'color' | 'image';

export interface PlatformSettings {
  defaultQuizSeason: QuizSeason;
  referralBonus: number;
  dailyBonusBase: number;
  announcement?: string;
  channelGate?: boolean | number;
  channelUsername?: string;
  channelUrl?: string;
  backgroundType?: BackgroundType;
  backgroundColor?: string;
  backgroundImage?: string;
  seeded: boolean;
  updatedAt?: unknown;
}

export interface AchievementDef {
  id: string;
  title: string;
  description: string;
  reward: number;
  condition: string;
  check: (u: UserProfile, bidCount: number) => boolean;
}
