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
  /** Sayt ichidagi iframe orqali ochiladigan 3D o‘yinlar */
  embed?: boolean;
  items: GameItemMeta[];
}

export const GAME_META: GameMeta[] = [
  {
    key: 'street',
    title: 'Ko‘cha poygasi 3D',
    subtitle: '3D poyga · 3 davra · 6 mashina',
    desc: 'Haqiqiy 3D poyga: 3 ta trek, 6 ta mashina, nitro va drift. 1-o‘ringa chiqib, vaqtni yaxshilasangiz — ko‘proq coin.',
    emoji: '🏎️',
    from: '#2b1a4d',
    to: '#c2410c',
    rateText: 'O‘rin va vaqtga qarab ball · 1 poyga uchun maks. 1500 coin',
    embed: true,
    items: [
      { id: 'double', name: 'Ikki barobar mukofot', desc: 'Poyga coinlari 2 barobar ko‘p', price: 6000, emoji: '💎' },
      { id: 'nitro', name: 'Kuchli nitro', desc: 'Nitro 2 barobar tez to‘ladi va sekin sarflanadi', price: 4000, emoji: '⚡' },
    ],
  },
  {
    key: 'chess',
    title: 'Shaxmat 3D',
    subtitle: '3D shaxmat · botga qarshi',
    desc: 'Haqiqiy 3D shaxmat taxtasi va figuralar. Botga qarshi o‘ynang: g‘alaba ko‘p coin beradi, durang ozroq.',
    emoji: '♟️',
    from: '#1e293b',
    to: '#7c5a1e',
    rateText: 'G‘alaba = 600 ball · durang = 150 ball · 1 o‘yin uchun maks. 1200 coin',
    embed: true,
    items: [
      { id: 'double', name: 'Ikki barobar mukofot', desc: 'Shaxmat coinlari 2 barobar ko‘p', price: 6000, emoji: '💎' },
      { id: 'easy', name: 'Oson bot', desc: 'Bot tezroq o‘ylaydi va kuchsizroq o‘ynaydi', price: 4000, emoji: '🤖' },
    ],
  },
];

export const GAME_REWARD: Record<GameKey, { div: number; perRun: number; daily: number }> = {
  street: { div: 4, perRun: 1500, daily: 6000 },
  chess: { div: 1, perRun: 1200, daily: 5000 },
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
