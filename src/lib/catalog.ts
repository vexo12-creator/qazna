import type {
  AchievementDef,
  AuctionCategory,
  BoostLevels,
  QuizQuestion,
  ServiceCategory,
  TaskCategory,
  UserProfile,
} from '../types/domain';

export const ASSETS = {
  coin: '/coin.jpg',
  giftbox: '/img/giftbox.jpg',
} as const;

export interface BoostMeta {
  key: keyof BoostLevels;
  name: string;
  description: string;
  baseCost: number;
  maxLevel: number;
  durationMinutes?: number;
  effectLabel: (level: number) => string;
}

export const BOOST_CATALOG: BoostMeta[] = [
  {
    key: 'multitap',
    name: 'Multitap',
    description: 'Har bir bosishda olinadigan coin miqdorini oshiradi.',
    baseCost: 250,
    maxLevel: 20,
    effectLabel: (lvl) => `+${lvl} bosish kuchi`,
  },
  {
    key: 'energyLimit',
    name: 'Energiya limiti',
    description: 'Maksimal energiya zaxirasini +500 taga kengaytiradi.',
    baseCost: 300,
    maxLevel: 15,
    effectLabel: (lvl) => `${1000 + lvl * 500} max`,
  },
  {
    key: 'energyRecovery',
    name: 'Energiya tiklanishi',
    description: 'Sekundiga tiklanadigan energiya tezligini oshiradi.',
    baseCost: 450,
    maxLevel: 12,
    effectLabel: (lvl) => `${1 + lvl}/sek`,
  },
  {
    key: 'autoRecharge',
    name: 'Avto to‘ldirish',
    description: 'Energiyani bir zumda 100% ga to‘ldiradi va 20 daqiqa tezlashtiradi.',
    baseCost: 600,
    maxLevel: 99,
    durationMinutes: 20,
    effectLabel: () => 'Darhol 100%',
  },
  {
    key: 'tempMultiplier',
    name: 'Vaqtinchalik x2 / x3',
    description: '15 daqiqa davomida har bir bosish daromadini ko‘paytiradi.',
    baseCost: 900,
    maxLevel: 99,
    durationMinutes: 15,
    effectLabel: (lvl) => (lvl >= 3 ? 'x3 daromad' : 'x2 daromad'),
  },
  {
    key: 'specialBoost',
    name: 'Maxsus oltin rejim',
    description: '10 daqiqa davomida x4 super daromad va to‘liq energiya beradi.',
    baseCost: 2400,
    maxLevel: 99,
    durationMinutes: 10,
    effectLabel: () => 'x4 Oltin rejim',
  },
];

export function getBoostCost(meta: BoostMeta, currentLevel: number): number {
  if (meta.durationMinutes) {
    return Math.round(meta.baseCost * (1 + Math.min(currentLevel, 5) * 0.15));
  }
  return Math.round(meta.baseCost * Math.pow(1.65, currentLevel));
}

export const LEVEL_TITLES = [
  'Boshlang‘ich',
  'Bronza',
  'Kumush',
  'Oltin',
  'Platina',
  'Almaz',
  'Master',
  'Elita',
  'Afsona',
  'QAZNA Qiroli',
];

export function getLevelFromXp(xp: number): { level: number; title: string; progress: number; nextXp: number; currentBaseXp: number } {
  let level = 1;
  let required = 250;
  let remaining = Math.max(0, xp);
  while (remaining >= required && level < 50) {
    remaining -= required;
    level += 1;
    required = Math.round(required * 1.42);
  }
  const titleIdx = Math.min(LEVEL_TITLES.length - 1, Math.floor((level - 1) / 2));
  return {
    level,
    title: LEVEL_TITLES[titleIdx],
    progress: Math.min(100, Math.round((remaining / required) * 100)),
    nextXp: required,
    currentBaseXp: remaining,
  };
}

export const TASK_CATEGORY_LABELS: Record<'all' | TaskCategory, string> = {
  all: 'Barchasi',
  daily: 'Kunlik',
  weekly: 'Haftalik',
  special: 'Maxsus',
  social: 'Ijtimoiy',
  achievement: 'Yutuqlar',
  referral: 'Takliflar',
  event: 'Tadbirlar',
};

export const AUCTION_CATEGORY_LABELS: Record<'all' | AuctionCategory, string> = {
  all: 'Barchasi',
  women: 'Ayollar uchun',
  men: 'Erkaklar uchun',
  gadgets: 'Gadjetlar',
  accessories: 'Aksessuarlar',
  digital: 'Digital Products',
  special: 'Special Items',
};

export const SERVICE_CATEGORY_LABELS: Record<'all' | ServiceCategory, string> = {
  all: 'Barchasi',
  instagram: 'Instagram reklama',
  telegram: 'Telegram reklama',
  tiktok: 'TikTok reklama',
  design: 'Dizayn',
  video: 'Video montaj',
  digital: 'Digital Products',
  other: 'Boshqa',
};

export const COIN_SKINS: Record<string, { name: string; filter: string; ring: string }> = {
  classic_gold: { name: 'Klassik Oltin', filter: 'none', ring: 'border-[#E7B94D]/40' },
  obsidian_gold: { name: 'Obsidian Imperial', filter: 'contrast(1.12) brightness(0.92) saturate(1.15)', ring: 'border-[#F5F5F5]/30' },
  platinum_silver: { name: 'Platina Kumush', filter: 'saturate(0.18) brightness(1.08) contrast(1.05)', ring: 'border-[#D4D4D8]/40' },
  amber_royal: { name: 'Qirollik Qahrabo', filter: 'hue-rotate(-14deg) saturate(1.3) brightness(1.02)', ring: 'border-[#D97706]/50' },
};

export const PROFILE_FRAMES: Record<string, { name: string; ringClass: string }> = {
  default: { name: 'Standart', ringClass: 'ring-1 ring-[#2C2C2C]' },
  gold_halo: { name: 'Oltin gardish', ringClass: 'ring-2 ring-[#E7B94D]' },
  silver_edge: { name: 'Kumush chegara', ringClass: 'ring-2 ring-[#D4D4D8]' },
  obsidian_crest: { name: 'Obsidian muhr', ringClass: 'ring-2 ring-[#F5F5F5]/80' },
};

export const ACHIEVEMENTS_CATALOG: AchievementDef[] = [
  {
    id: 'first_click',
    title: 'Birinchi bosish',
    description: 'QAZNA coinni ilk bor bosing.',
    reward: 150,
    condition: '1 ta bosish',
    check: (u) => u.totalTaps >= 1,
  },
  {
    id: 'coins_1k',
    title: '1K Coin',
    description: 'Jami 1 000 ta coin to‘plang.',
    reward: 300,
    condition: '1 000 lifetime coin',
    check: (u) => u.lifetimeCoins >= 1000,
  },
  {
    id: 'coins_10k',
    title: '10K Coin',
    description: 'Jami 10 000 ta coin yig‘ing.',
    reward: 1200,
    condition: '10 000 lifetime coin',
    check: (u) => u.lifetimeCoins >= 10000,
  },
  {
    id: 'first_ref',
    title: 'Birinchi do‘st',
    description: 'Ilk do‘stingizni taklif qiling.',
    reward: 800,
    condition: '1 ta referral',
    check: (u) => u.referralCount >= 1,
  },
  {
    id: 'quiz_master',
    title: 'Quiz Master',
    description: 'Friend Quiz yarating yoki 80%+ natija oling.',
    reward: 700,
    condition: '1 quiz / 80%+',
    check: (u) => u.quizzesCreated >= 1 || u.bestQuizPercent >= 80,
  },
  {
    id: 'auction_bidder',
    title: 'Auksion ishtirokchisi',
    description: 'Auksionda birinchi taklifingizni bering.',
    reward: 500,
    condition: '1 ta taklif',
    check: (_u, bidCount) => bidCount >= 1,
  },
  {
    id: 'social_explorer',
    title: 'Ijtimoiy tadqiqotchi',
    description: '3 ta turli Friend Quiz testini yeching.',
    reward: 650,
    condition: '3 ta test',
    check: (u) => u.quizzesTaken >= 3,
  },
  {
    id: 'clan_member',
    title: 'Klan a’zosi',
    description: 'Biror klanga qo‘shiling yoki yangi klan yarating.',
    reward: 500,
    condition: 'Klan a’zoligi',
    check: (u) => Boolean(u.clanId),
  },
  {
    id: 'streak_7',
    title: '7 kunlik seriya',
    description: 'Ketma-ket 7 kun kunlik bonusni oling.',
    reward: 2000,
    condition: '7 kun streak',
    check: (u) => u.streak >= 7,
  },
  {
    id: 'streak_30',
    title: '30 kunlik seriya',
    description: 'Bir oy davomida har kuni QAZNA’ga qayting.',
    reward: 10000,
    condition: '30 kun streak',
    check: (u) => u.streak >= 30,
  },
];

export const READY_QUIZ_QUESTIONS: QuizQuestion[] = [
  {
    text: 'Mening sevimli rangim qaysi?',
    options: ['Qora', 'Oltin', 'Ko‘k', 'Yashil'],
    correctIndex: 0,
  },
  {
    text: 'Mening sevimli taomim nima?',
    options: ['Osh', 'Shashlik', 'Somsa', 'Pizza'],
    correctIndex: 0,
  },
  {
    text: 'Men qaysi musiqani ko‘proq yoqtiraman?',
    options: ['Pop', 'Lo-Fi / Chill', 'Hip-Hop / Rap', 'Klassik'],
    correctIndex: 1,
  },
  {
    text: 'Mening eng katta orzum nima?',
    options: ['Shaxsiy biznes', 'Dunyo bo‘ylab sayohat', 'Yangi texnologiya yaratish', 'Oilaviy baxt'],
    correctIndex: 0,
  },
  {
    text: 'Men qaysi davlatga borishni istayman?',
    options: ['Yaponiya', 'Turkiya', 'Shveysariya', 'BAA (Dubay)'],
    correctIndex: 0,
  },
  {
    text: 'Mening sevimli mashg‘ulotim nima?',
    options: ['Sport / Gym', 'Kitob o‘qish', 'O‘yinlar / Gaming', 'Foto va video'],
    correctIndex: 2,
  },
  {
    text: 'Men qanday sovg‘ani yoqtiraman?',
    options: ['Gadjet', 'Soat / Aksessuar', 'Sayohat chiptasi', 'Kutilmagan syurpriz'],
    correctIndex: 0,
  },
  {
    text: 'Men ko‘proq qaysi faslni yaxshi ko‘raman?',
    options: ['Bahor', 'Yoz', 'Kuz', 'Qish'],
    correctIndex: 3,
  },
  {
    text: 'Men o‘zimni qaysi vaqtda faolroq his qilaman?',
    options: ['Erta tongda', 'Kunduzi', 'Kechqurun', 'Tunda'],
    correctIndex: 2,
  },
  {
    text: 'Bo‘sh vaqtimda nimani afzal ko‘raman?',
    options: ['Do‘stlar bilan uchrashuv', 'Film / serial ko‘rish', 'Yangi narsa o‘rganish', 'Uyda dam olish'],
    correctIndex: 0,
  },
  {
    text: 'Sevimli ichimligim qaysi?',
    options: ['Qora choy', 'Qahva', 'Limonad', 'Tabiiy sharbat'],
    correctIndex: 1,
  },
  {
    text: 'Qaysi film janri menga ko‘proq yoqadi?',
    options: ['Fantastika', 'Triller / Detektiv', 'Komediya', 'Drama'],
    correctIndex: 0,
  },
  {
    text: 'Mening telefonda eng ko‘p ishlatadigan ilovam?',
    options: ['Telegram', 'Instagram', 'YouTube', 'TikTok'],
    correctIndex: 0,
  },
  {
    text: 'Dam olish uchun qayerga borardim?',
    options: ['Tog‘larga', 'Dengiz bo‘yiga', 'Katta megapolisga', 'Qishloq / Tabiatga'],
    correctIndex: 1,
  },
  {
    text: 'Mening eng kuchli xarakterim qaysi?',
    options: ['Sadoqat', 'Hazilkashlik', 'Qat’iyatlilik', 'Ochiqko‘ngillik'],
    correctIndex: 2,
  },
];

export const WINTER_ORNAMENT_NAMES = [
  'Oltin shar',
  'Kumush shar',
  'Yulduz',
  'Qo‘ng‘iroq',
  'Qor parchasi',
  'Sovg‘a qutisi',
  'Qizil lenta',
  'Chiroqli shar',
  'Shisha tomchi',
  'Zumrad shar',
  'Oltin yulduzcha',
  'Qishki sham',
  'Marvarid zanjir',
  'Qirollik toj',
  'Olmos yulduz',
];

export const SUMMER_ELEMENT_NAMES = [
  'Palma daraxti',
  'Kokos daraxti',
  'Plyaj soyaboni',
  'Dengiz yulduzi',
  'Hamak',
  'Plyaj uychasi',
  'Tropik gullar',
  'Kichik qayiq',
  'Tiki chiroqlar',
  'Sörf taxtasi',
  'Xazina sandig‘i',
  'Chig‘anoq',
  'Qushlar',
  'Marjon ark',
  'Mayoq',
];

export function getQuizVerdict(percent: number): string {
  if (percent <= 20) return 'Seni hali yaxshi tanimaydi.';
  if (percent <= 40) return 'Seni biroz taniydi.';
  if (percent <= 60) return 'Yomon emas!';
  if (percent <= 80) return 'Seni yaxshi biladi.';
  return 'Haqiqiy yaqin inson!';
}

export function getTaskProgress(task: { id: string; metric: string; category: string }, user: UserProfile | null, localSocialVisits: string[], bidCount: number): number {
  if (!user) return 0;
  switch (task.metric) {
    case 'taps':
      return task.category === 'daily' ? user.dailyTaps : user.totalTaps;
    case 'coins':
      return task.category === 'weekly' ? user.weeklyCoins : task.category === 'daily' ? user.dailyCoins : user.lifetimeCoins;
    case 'referrals':
      return user.referralCount;
    case 'quizzes_created':
      return user.quizzesCreated;
    case 'quizzes_taken':
      return user.quizzesTaken;
    case 'streak':
      return user.streak;
    case 'clan':
      return user.clanId ? 1 : 0;
    case 'social_visit':
      return localSocialVisits.includes(task.id) ? 1 : 0;
    case 'bids':
      return bidCount;
    default:
      return 0;
  }
}
