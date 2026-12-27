import type { GameKey } from '../games/shared';

export interface GameItemMeta {
  id: string;
  name: string;
  desc: string;
  price: number;
  emoji: string;
}

export interface GameMeta {
  key: GameKey;
  title: string;
  subtitle: string;
  desc: string;
  emoji: string;
  from: string;
  to: string;
  rateText: string;
  items: GameItemMeta[];
}

export const GAME_META: GameMeta[] = [
  {
    key: 'racer',
    title: 'Poyga',
    subtitle: '3D yo‘l · cheksiz',
    desc: 'Mashinani boshqarib, boshqa mashinalardan qoching. Qancha uzoq borsangiz, shuncha ko‘p coin.',
    emoji: '🏎️',
    from: '#3b1d4a',
    to: '#c2410c',
    rateText: 'Har 2 metr = 1 coin · 1 o‘yin uchun maks. 1200',
    items: [
      { id: 'shield', name: 'Himoya qalqoni', desc: 'Har o‘yinda 1 marta urilishdan saqlaydi', price: 2500, emoji: '🛡️' },
      { id: 'double', name: 'Turbo dvigatel', desc: 'O‘yin coinlari 2 barobar ko‘p', price: 6000, emoji: '⚡' },
      { id: 'gold', name: 'Oltin korpus', desc: 'Mashina oltin rangda ko‘rinadi', price: 9000, emoji: '🏆' },
    ],
  },
  {
    key: 'shooter',
    title: 'Snayper',
    subtitle: 'Nishon poligoni · 45 soniya',
    desc: 'Harakatlanuvchi nishonlarni otib tushiring. Aniq o‘q ko‘proq ball beradi, ketma-ket o‘q — combo.',
    emoji: '🎯',
    from: '#1e3a5f',
    to: '#b45309',
    rateText: 'Har 3 ball = 1 coin · 1 o‘yin uchun maks. 1200',
    items: [
      { id: 'scope', name: 'Snayper optikasi', desc: 'Nishon radiusi 1.3 barobar katta bo‘ladi', price: 2500, emoji: '🔭' },
      { id: 'double', name: 'Ikki barobar mukofot', desc: 'O‘yin coinlari 2 barobar ko‘p', price: 6000, emoji: '💎' },
      { id: 'time', name: 'Qo‘shimcha vaqt', desc: 'Har o‘yinga +10 soniya', price: 4000, emoji: '⏱️' },
    ],
  },
  {
    key: 'hoops',
    title: 'Basketbol',
    subtitle: '10 ta to‘p · savat',
    desc: 'To‘pni tortib savatga otasiz. Halqaga tegmasdan tushsa — 150 ball (swish).',
    emoji: '🏀',
    from: '#3f1d1d',
    to: '#a16207',
    rateText: 'Har 5 ball = 1 coin · 1 o‘yin uchun maks. 1000',
    items: [
      { id: 'line', name: 'Nishon chizig‘i', desc: 'To‘p uchish yo‘lini ko‘rsatadi', price: 2500, emoji: '〰️' },
      { id: 'double', name: 'Ikki barobar mukofot', desc: 'O‘yin coinlari 2 barobar ko‘p', price: 6000, emoji: '💎' },
      { id: 'balls', name: 'Qo‘shimcha to‘plar', desc: 'Har o‘yinga +3 to‘p', price: 4000, emoji: '🏀' },
    ],
  },
];

export const GAME_REWARD: Record<GameKey, { div: number; perRun: number; daily: number }> = {
  racer: { div: 2, perRun: 1200, daily: 6000 },
  shooter: { div: 3, perRun: 1200, daily: 6000 },
  hoops: { div: 5, perRun: 1000, daily: 5000 },
};

/** Server bilan bir xil hisob: taxminiy coin (kunlik limitni server tekshiradi) */
export function estimateGameCoins(game: GameKey, score: number, owned: Set<string>): number {
  const rule = GAME_REWARD[game];
  let coins = Math.floor(Math.max(0, score) / rule.div);
  if (owned.has(`game:${game}:double`)) coins *= 2;
  return Math.min(coins, rule.perRun);
}

export function gameMeta(key: GameKey): GameMeta {
  return GAME_META.find((g) => g.key === key)!;
}
